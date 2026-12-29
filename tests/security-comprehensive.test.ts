import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import crypto from 'crypto';
import fs from 'node:fs';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import {
  PDF_BUFFER,
  PNG_BUFFER,
  startTestServer,
  TEST_PASSCODES,
  TEST_SESSION_SECRET,
  type TestServer,
} from './helpers.ts';

const APP_ROOT = process.cwd();
const XSS_PAYLOADS = [
  '<script>alert(1)</script>',
  '<img src=x onerror="alert(document.cookie)">',
  '"><svg/onload=alert(1)>',
  'javascript:alert(1)',
  "'; DROP TABLE portal_state;--",
  "' OR '1'='1",
  '{"$ne":null}',
  '$(whoami) `id` ; cat /etc/passwd',
];

let srv: TestServer;
let tokens: Record<string, string> = {};

function assertNoLeaks(text: string, label: string): void {
  const forbidden = [
    TEST_SESSION_SECRET,
    'scrypt$',
    'POSTGRES_URL',
    'SESSION_SECRET',
    'at Object.',
    'Error:',
    'node_modules',
    APP_ROOT,
  ];
  for (const marker of forbidden) {
    assert.equal(text.includes(marker), false, `${label} leaked "${marker}"`);
  }
}

function assertSecurityHeaders(res: { headers: Headers }, label: string): void {
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff', label);
  assert.equal(res.headers.get('referrer-policy'), 'no-referrer', label);
  assert.equal(res.headers.get('x-frame-options'), 'DENY', label);
  assert.ok(res.headers.get('permissions-policy')?.includes('camera=()'), label);
  assert.equal(res.headers.get('x-powered-by'), null, label);
  assert.match(res.headers.get('content-security-policy') || '', /default-src 'none'; sandbox/, label);
}

async function uploadPdf(opts: {
  token: string;
  fileName?: string;
  mimeType?: string;
  base64Data?: string;
  headers?: Record<string, string>;
}): Promise<{ status: number; json: any; text: string }> {
  const res = await srv.request('/api/files', {
    method: 'POST',
    token: opts.token,
    body: {
      fileName: opts.fileName ?? 'report.pdf',
      mimeType: opts.mimeType ?? 'application/pdf',
      base64Data:
        opts.base64Data ??
        `data:application/pdf;base64,${PDF_BUFFER.toString('base64')}`,
    },
    headers: opts.headers,
  });
  return { status: res.status, json: res.json, text: res.text };
}

before(async () => {
  srv = await startTestServer();
  const logins: Array<[string, string]> = [
    ['oversight', 'chairperson'],
    ['oversight', 'vice_chairperson'],
    ['sector', 'politics'],
    ['sector', 'organization'],
    ['sector', 'finance'],
    ['family', 'hidasse'],
    ['family', 'birhan'],
  ];
  for (const [type, key] of logins) {
    const res = await srv.login(type, key);
    assert.equal(res.status, 200, `login ${type}:${key} failed`);
    assert.ok(res.token);
    tokens[`${type}:${key}`] = res.token!;
  }
});

after(async () => {
  await srv.close();
});

describe('CORS, HTTP security headers and error handling', () => {
  it('allows configured origins and blocks unconfigured origins with 403', async () => {
    const allowed = await srv.request('/api/health', {
      headers: { Origin: 'https://allowed.example' },
    });
    assert.equal(allowed.status, 200);
    assert.equal(allowed.headers.get('access-control-allow-origin'), 'https://allowed.example');
    assert.equal(allowed.headers.get('access-control-allow-credentials'), 'true');
    assert.match(allowed.headers.get('vary') || '', /Origin/i);
    assert.match(allowed.headers.get('cache-control') || '', /no-store/);

    for (const origin of [
      'https://evil.example',
      'http://evil.example',
      'null',
      'https://allowed.example.evil.com',
    ]) {
      const blocked = await srv.request('/api/health', { headers: { Origin: origin } });
      assert.equal(blocked.status, 403, `origin ${origin} must be blocked`);
      assert.equal(blocked.json?.code, 'ORIGIN_NOT_ALLOWED');
      assert.equal(blocked.headers.get('access-control-allow-origin'), null);
      assertNoLeaks(blocked.text, `CORS block ${origin}`);
    }
  });

  it('does not trust spoofed X-Forwarded-Host for CORS on non-Vercel servers', async () => {
    const res = await srv.request('/api/health', {
      headers: {
        Origin: 'https://attacker.example',
        'X-Forwarded-Host': 'attacker.example',
      },
    });
    assert.equal(res.status, 403);
    assert.equal(res.headers.get('access-control-allow-origin'), null);
  });

  it('handles CORS preflight consistently', async () => {
    const ok = await srv.request('/api/workspace', {
      method: 'OPTIONS',
      headers: { Origin: 'https://allowed.example' },
    });
    assert.equal(ok.status, 204);
    assert.equal(ok.headers.get('access-control-allow-origin'), 'https://allowed.example');

    const bad = await srv.request('/api/workspace', {
      method: 'OPTIONS',
      headers: { Origin: 'https://evil.example' },
    });
    assert.equal(bad.status, 403);
    assert.equal(bad.headers.get('access-control-allow-origin'), null);
  });

  it('sets hard defense headers on all API responses including HSTS on HTTPS', async () => {
    const plain = await srv.request('/api/health');
    assertSecurityHeaders(plain, 'API health');
    assert.equal(plain.headers.get('strict-transport-security'), null);

    const https = await srv.request('/api/health', {
      headers: { 'X-Forwarded-Proto': 'https' },
    });
    assertSecurityHeaders(https, 'API HTTPS');
    assert.match(https.headers.get('strict-transport-security') || '', /max-age=/);

    const auth = await srv.request('/api/workspace', { token: tokens['family:hidasse'] });
    assertSecurityHeaders(auth, 'API workspace');
  });

  it('never returns HTML stack traces or secrets on malformed/oversized requests', async () => {
    const badJson = await srv.request('/api/auth/login', {
      method: 'POST',
      rawBody: '{"targetType": "family", bad json',
      headers: { 'Content-Type': 'application/json' },
    });
    assert.equal(badJson.status, 400);
    assert.equal(badJson.json?.code, 'INVALID_JSON');
    assert.equal(badJson.headers.get('content-type')?.includes('application/json'), true);
    assertNoLeaks(badJson.text, 'malformed JSON');

    const badJsonAuthed = await srv.request('/api/workspace', {
      token: tokens['family:hidasse'],
      method: 'POST',
      rawBody: '{not valid',
      headers: { 'Content-Type': 'application/json' },
    });
    assert.equal(badJsonAuthed.status, 400);
    assert.equal(badJsonAuthed.json?.code, 'INVALID_JSON');

    const tooLarge = await srv.request('/api/auth/login', {
      method: 'POST',
      rawBody: `{"padding":"${'A'.repeat(15 * 1024 * 1024 + 10)}"}`,
      headers: { 'Content-Type': 'application/json' },
    });
    assert.ok(tooLarge.status >= 400 && tooLarge.status < 600);
    assert.equal(tooLarge.headers.get('content-type')?.includes('application/json'), true);
    assertNoLeaks(tooLarge.text, 'oversized body');

    for (const weird of [
      { rawBody: '', headers: { 'Content-Type': 'application/json' } },
      { body: [] },
      { body: 'string-not-object' },
      { body: 12345 },
      { body: null },
    ]) {
      const res = await srv.request('/api/files', {
        method: 'POST',
        token: tokens['family:hidasse'],
        ...weird,
      });
      assert.ok(res.status >= 400 && res.status < 500, `unexpected ${res.status} for weird body`);
      assertNoLeaks(res.text, `weird body ${JSON.stringify(weird).slice(0, 40)}`);
    }
  });
});

describe('Authentication and session token handling', () => {
  it('honors query-string tokens only for file GET/HEAD, never for other API routes', async () => {
    const token = tokens['family:hidasse'];
    for (const url of ['/api/workspace', '/api/auth/me', '/api/public']) {
      const res = await srv.request(`${url}?token=${encodeURIComponent(token)}`);
      assert.equal(res.status, url === '/api/public' ? 200 : 401, `query token must not authenticate ${url}`);
      if (url !== '/api/public') assert.equal(res.json?.code, 'AUTH_REQUIRED');
    }
    const postFile = await srv.request(`/api/files?token=${encodeURIComponent(token)}`, {
      method: 'POST',
      body: { fileName: 'a.pdf', mimeType: 'application/pdf', base64Data: PDF_BUFFER.toString('base64') },
    });
    assert.equal(postFile.status, 401);
  });

  it('rejects expired, forged and algorithm-confused session tokens', async () => {
    const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
    const payload = Buffer.from(
      JSON.stringify({ sub: 'acc-chair', iat: Date.now() - 10000, exp: Date.now() - 1 })
    ).toString('base64url');
    const expiredSig = crypto
      .createHmac('sha256', TEST_SESSION_SECRET)
      .update(`${header}.${payload}`)
      .digest('base64url');
    const unsigned = `${header}.${payload}.`;
    for (const token of [expiredSig ? `${header}.${payload}.${expiredSig}` : '', unsigned]) {
      const res = await srv.request('/api/workspace', {
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(res.status, 401);
      assert.equal(res.json?.code, 'AUTH_REQUIRED');
    }
  });

  it('does not allow spoofed X-Forwarded-For to bypass login throttling', async () => {
    let saw429 = false;
    for (let i = 0; i < 12; i++) {
      const res = await srv.request('/api/auth/login', {
        method: 'POST',
        headers: { 'X-Forwarded-For': `203.0.113.${i + 1}` },
        body: {
          accountId: 'acc-fam-2',
          expectedRole: 'FAMILY_CHAIR',
          expectedFamilyId: 2,
          password: `wrong-${i}`,
        },
      });
      if (res.status === 429) {
        saw429 = true;
        break;
      }
      assert.equal(res.status, 401);
    }
    assert.equal(saw429, true, 'rotating X-Forwarded-For must not bypass brute-force throttling');
  });

  it('locks bootstrap-chair and env-managed password changes', async () => {
    const bootstrap = await srv.request('/api/auth/bootstrap-chair', {
      method: 'POST',
      body: { password: 'NewChairPass#2026' },
    });
    assert.equal(bootstrap.status, 409);

    const envManaged = await srv.request('/api/auth/change-password', {
      method: 'POST',
      token: tokens['family:hidasse'],
      body: { currentPassword: TEST_PASSCODES.FAMILY_HIDASSE_PASSCODE, newPassword: 'Another#Pass' },
    });
    assert.equal(envManaged.status, 409);
  });

  it('enforces supervisor-only vault endpoints and rejects unsafe avatar URLs', async () => {
    for (const pathname of ['/api/auth/vault/setup', '/api/auth/vault/verify', '/api/auth/vault/change']) {
      const res = await srv.request(pathname, {
        method: 'POST',
        token: tokens['family:hidasse'],
        body: { password: 'whatever', currentPassword: 'whatever', newPassword: 'whatever' },
      });
      assert.equal(res.status, 403, `${pathname} must be supervisor-only`);
    }
    const verify = await srv.request('/api/auth/vault/verify', {
      method: 'POST',
      token: tokens['oversight:chairperson'],
      body: { password: 'wrong-vault-passcode' },
    });
    assert.equal(verify.status, 401);

    for (const badAvatar of [
      'javascript:alert(1)',
      'data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==',
      'https://evil.example/track.png',
      '../../.env',
    ]) {
      const res = await srv.request('/api/auth/me', {
        method: 'PATCH',
        token: tokens['family:hidasse'],
        body: { avatarUrl: badAvatar },
      });
      assert.equal(res.status, 200);
      assert.notEqual(res.json.account.avatarUrl, badAvatar);
    }
  });
});

describe('Role, sector and family scope boundaries (including FAMILY_ID=1 ሕዳሴ)', () => {
  it('isolates family 1 (ሕዳሴ) from every other family on reads and writes', async () => {
    const hid = await srv.request('/api/workspace', { token: tokens['family:hidasse'] });
    assert.equal(hid.status, 200);
    assert.equal(hid.json.account.familyId, 1);
    assert.ok(hid.json.members.every((m: any) => Number(m.familyId) === 1));
    assert.ok(hid.json.familyActivities.every((a: any) => Number(a.familyId) === 1));
    assert.ok(hid.json.familyMeetingMinutes.every((m: any) => Number(m.familyId) === 1));
    assert.ok(hid.json.documents.every((d: any) => !(d.scope === 'FAMILY' && d.familyId !== 1)));

    for (const fam of [2, 3, 4]) {
      const res = await srv.request(`/api/families/${fam}/members`, {
        method: 'POST',
        token: tokens['family:hidasse'],
        body: { nameAm: 'Bypass', phone: '000' },
      });
      assert.equal(res.status, 403, `family 1 chair must not write to family ${fam}`);
    }

    const review = await srv.request('/api/families/1/meeting-minutes/1/review', {
      method: 'PATCH',
      token: tokens['family:hidasse'],
      body: { secure: true },
    });
    assert.equal(review.status, 403);

    const accountPatch = await srv.request('/api/accounts/acc-chair', {
      method: 'PATCH',
      token: tokens['family:hidasse'],
      body: { password: 'pwned', confirmPassword: 'pwned' },
    });
    assert.equal(accountPatch.status, 403);
  });

  it('isolates coordinator sectors and restricts CHAIRPERSON/VICE_CHAIRPERSON writes', async () => {
    const org = await srv.request('/api/workspace', { token: tokens['sector:organization'] });
    const fin = await srv.request('/api/workspace', { token: tokens['sector:finance'] });
    const pol = await srv.request('/api/workspace', { token: tokens['sector:politics'] });
    assert.ok(Array.isArray(org.json.forms.form1));
    assert.deepEqual(fin.json.forms.form1, []);
    assert.deepEqual(org.json.committees, []);
    assert.ok(Array.isArray(fin.json.committees));
    assert.ok(pol.json.sectorTasks.every((t: any) => t.sectorId === 'politics'));
    assert.ok(fin.json.sectorTasks.every((t: any) => t.sectorId === 'finance'));
    assert.equal('passwordHash' in org.json.account, false);

    const crossSector = await srv.request('/api/sector-tasks', {
      method: 'POST',
      token: tokens['sector:organization'],
      body: { sectorId: 'finance', titleAm: 'Cross-sector injection' },
    });
    assert.equal(crossSector.status, 403);

    const familyWriteBySupervisor = await srv.request('/api/families/1/meeting-minutes', {
      method: 'POST',
      token: tokens['oversight:chairperson'],
      body: { slot: 1, meetingDate: '2026-12-29', discussionTopic: 'x', fileUrl: '/api/files/nope' },
    });
    assert.equal(familyWriteBySupervisor.status, 400); // authorized role, but invalid file reference

    const viceAccounts = await srv.request('/api/accounts', {
      method: 'POST',
      token: tokens['oversight:vice_chairperson'],
      body: { fullNameAm: 'XSS', role: 'INVALID_ROLE', password: 'Abc!1234' },
    });
    assert.equal(viceAccounts.status, 400);
  });
});

describe('Input validation: XSS, injection payloads and malformed inputs', () => {
  it('neutralizes dangerous URLs and treats XSS/injection strings as inert data', async () => {
    for (const payload of XSS_PAYLOADS) {
      const res = await srv.request('/api/news', {
        method: 'POST',
        token: tokens['oversight:chairperson'],
        body: {
          titleAm: payload,
          summaryAm: payload,
          imageUrl: payload,
          publishedToPublic: true,
        },
      });
      assert.equal(res.status, 201, `payload should be stored as inert text: ${payload}`);
      if (payload.startsWith('javascript:') || payload.startsWith('data:')) {
        assert.equal(res.json.post.imageUrl, undefined, 'dangerous URL scheme must be rejected');
      }
      assertSecurityHeaders(res, 'news response');
      assertNoLeaks(res.text, 'news response');
    }

    const pub = await srv.request('/api/public');
    assert.equal(pub.status, 200);
    assertSecurityHeaders(pub, 'public endpoint');
    assertNoLeaks(pub.text, 'public endpoint');
    assert.equal(pub.json.accounts, undefined);
    assert.equal(pub.json.familyMeetingMinutes, undefined);
  });

  it('resists SQL/NoSQL/command injection without 500s or data leaks', async () => {
    const requests: Array<{ url: string; opts: any }> = [];
    for (const payload of XSS_PAYLOADS) {
      requests.push({
        url: '/api/auth/login',
        opts: {
          method: 'POST',
          body: { accountId: payload, expectedRole: 'CHAIRPERSON', password: payload },
        },
      });
      requests.push({
        url: '/api/files/' + encodeURIComponent(payload),
        opts: { token: tokens['oversight:chairperson'] },
      });
      requests.push({
        url: '/api/workspace',
        opts: { token: tokens['family:hidasse'], method: 'PATCH', body: { note: payload } },
      });
    }
    for (const req of requests) {
      const res = await srv.request(req.url, req.opts);
      assert.ok(res.status < 500, `injection payload caused 500 on ${req.url}: ${res.status}`);
      assertNoLeaks(res.text, `injection on ${req.url}`);
    }
  });
});

describe('Hardened validation: document scopes, form rows and resource URLs', () => {
  it('rejects invalid document scopes and cross-scope writes', async () => {
    for (const token of [tokens['family:hidasse'], tokens['oversight:chairperson']]) {
      const res = await srv.request('/api/documents', {
        method: 'POST',
        token,
        body: { titleAm: 'Orphan doc', scope: 'UNKNOWN_SCOPE' },
      });
      assert.equal(res.status, 400, 'unknown document scope must be rejected');
    }
    const crossFamily = await srv.request('/api/documents', {
      method: 'POST',
      token: tokens['family:hidasse'],
      body: { titleAm: 'Cross family', scope: 'FAMILY', familyId: 2 },
    });
    assert.equal(crossFamily.status, 403);
    const mainByFamily = await srv.request('/api/documents', {
      method: 'POST',
      token: tokens['family:hidasse'],
      body: { titleAm: 'Main bypass', scope: 'MAIN' },
    });
    assert.equal(mainByFamily.status, 403);
    const badScopeMeta = await srv.request('/api/documents', {
      method: 'POST',
      token: tokens['oversight:chairperson'],
      body: { titleAm: 'Bad scope id', scope: 'FAMILY', familyId: 99 },
    });
    assert.equal(badScopeMeta.status, 400);

    const generatedPdf = `data:application/pdf;base64,${PDF_BUFFER.toString('base64')}`;
    const good = await srv.request('/api/documents', {
      method: 'POST',
      token: tokens['oversight:chairperson'],
      body: { titleAm: 'Generated PDF doc', scope: 'MAIN', fileUrl: generatedPdf },
    });
    assert.equal(good.status, 201);
    assert.equal(good.json.document.fileUrl, generatedPdf);

    const badData = await srv.request('/api/documents', {
      method: 'POST',
      token: tokens['oversight:chairperson'],
      body: {
        titleAm: 'HTML data URI',
        scope: 'MAIN',
        fileUrl: 'data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==',
      },
    });
    assert.equal(badData.status, 201);
    assert.equal(badData.json.document.fileUrl, undefined);
  });

  it('blocks prototype pollution and nested mass assignment in form rows', async () => {
    const token = tokens['sector:organization'];
    const polluted = await srv.request('/api/forms/form8', {
      method: 'POST',
      token,
      body: {
        targetScope: 'Test',
        __proto__: { polluted: true },
        nested: { evil: true },
      },
    });
    assert.equal(polluted.status, 400);
    assert.equal(({} as any).polluted, undefined);

    const bulk = await srv.request('/api/forms/form8/bulk', {
      method: 'POST',
      token,
      body: { rows: [{ targetScope: 'OK' }, { constructor: { prototype: {} } }] },
    });
    assert.equal(bulk.status, 400);

    const patch = await srv.request('/api/forms/form8/some_row', {
      method: 'PATCH',
      token,
      body: { row: { targetScope: 'OK', injected: ['a', 'b'] } },
    });
    assert.equal(patch.status, 400);

    const valid = await srv.request('/api/forms/form8', {
      method: 'POST',
      token,
      body: { targetScope: 'All families', status: 'ተጠናቋል' },
    });
    assert.equal(valid.status, 201);
    assert.equal(valid.json.row.targetScope, 'All families');
  });

  it('allows only safe URL schemes for news images', async () => {
    const token = tokens['oversight:chairperson'];
    for (const bad of [
      'http://insecure.example/pixel.png',
      'data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9ImFsZXJ0KDEpIi8+',
      '/assets/../../.env',
    ]) {
      const res = await srv.request('/api/news', {
        method: 'POST',
        token,
        body: { titleAm: 'News', summaryAm: 'Summary', imageUrl: bad },
      });
      assert.equal(res.status, 201);
      assert.equal(res.json.post.imageUrl, undefined, `unsafe url must be dropped: ${bad}`);
    }
    const good = await srv.request('/api/news', {
      method: 'POST',
      token,
      body: { titleAm: 'News', summaryAm: 'Summary', imageUrl: 'https://cdn.example/ok.png' },
    });
    assert.equal(good.status, 201);
    assert.equal(good.json.post.imageUrl, 'https://cdn.example/ok.png');
  });
});

describe('File upload and storage security', () => {
  it('requires authentication for uploads', async () => {
    const res = await srv.request('/api/files', {
      method: 'POST',
      body: { fileName: 'a.pdf', mimeType: 'application/pdf', base64Data: PDF_BUFFER.toString('base64') },
    });
    assert.equal(res.status, 401);
  });

  it('sanitizes traversal filenames and generated storage names', async () => {
    const token = tokens['family:hidasse'];
    const uploaded = await uploadPdf({
      token,
      fileName: '../../../.env.local\r\nX-Injected: yes.pdf',
    });
    assert.equal(uploaded.status, 201);
    assert.match(uploaded.json.id, /^file_[A-Za-z0-9-]+$/);
    assert.equal(uploaded.json.url, `/api/files/${uploaded.json.id}`);
    assert.equal(uploaded.json.fileName.includes('/'), false);
    assert.equal(uploaded.json.fileName.includes('\\'), false);
    assert.equal(uploaded.json.fileName.includes('..'), false);
    assert.equal(uploaded.json.fileName.includes('\r'), false);
    assert.equal(uploaded.json.fileName.includes('\n'), false);
    assert.equal(uploaded.json.sha256, crypto.createHash('sha256').update(PDF_BUFFER).digest('hex'));

    const dl = await srv.request(uploaded.json.url, { token });
    assert.equal(dl.status, 200);
    assert.equal(dl.headers.get('x-content-type-options'), 'nosniff');
    const disp = dl.headers.get('content-disposition') || '';
    assert.equal(disp.includes('../'), false);
    assert.equal(disp.includes('\r'), false);
    assert.equal(disp.includes('\n'), false);
    assert.deepEqual(dl.buffer, PDF_BUFFER);
  });

  it('sanitizes raw family upload headers and rejects script-bearing header injection', async () => {
    const token = tokens['family:hidasse'];
    const encoded = await srv.request('/api/files?familyUpload=1', {
      method: 'POST',
      token,
      rawBody: Buffer.from('plain minutes text\n'),
      headers: {
        'Content-Type': 'application/octet-stream',
        'X-Upload-File-Name': '..%2F..%2F..%2F.env.txt',
      },
    });
    assert.equal(encoded.status, 201);
    assert.equal(encoded.json.fileName.includes('..'), false);
    assert.equal(encoded.json.fileName.includes('/'), false);

    const injected = await srv.request('/api/files?familyUpload=1', {
      method: 'POST',
      token,
      rawBody: Buffer.from('text'),
      headers: {
        'Content-Type': 'application/octet-stream',
        'X-Upload-File-Name': '%0D%0AX-Evil:%20true.txt',
      },
    });
    assert.equal(injected.status, 201);
    const dl = await srv.request(injected.json.url, { token });
    assert.equal(dl.status, 200);
    assert.equal(dl.headers.get('x-evil'), null);
    assert.equal((dl.headers.get('content-disposition') || '').includes('\r'), false);
  });

  it('rejects disallowed file types and content/MIME mismatches', async () => {
    const token = tokens['family:hidasse'];
    for (const mime of ['text/html', 'image/svg+xml', 'application/javascript', 'application/x-php', 'application/x-sh']) {
      const res = await srv.request('/api/files', {
        method: 'POST',
        token,
        body: { fileName: `evil.${mime.split('/')[1]}`, mimeType: mime, base64Data: Buffer.from('<script>alert(1)</script>').toString('base64') },
      });
      assert.equal(res.status, 400, `JSON upload must reject ${mime}`);
    }
    for (const name of ['evil.html', 'evil.svg', 'evil.js', 'evil.php', 'evil.exe', 'evil.sh', '.env']) {
      const res = await srv.request('/api/files?familyUpload=1', {
        method: 'POST',
        token,
        rawBody: Buffer.from('<script>alert(1)</script>'),
        headers: { 'Content-Type': 'application/octet-stream', 'X-Upload-File-Name': name },
      });
      assert.equal(res.status, 400, `raw upload must reject ${name}`);
    }

    const mismatch1 = await srv.request('/api/files', {
      method: 'POST',
      token,
      body: {
        fileName: 'fake.pdf',
        mimeType: 'application/pdf',
        base64Data: `data:application/pdf;base64,${PNG_BUFFER.toString('base64')}`,
      },
    });
    assert.equal(mismatch1.status, 400);

    const mismatch2 = await srv.request('/api/files?familyUpload=1', {
      method: 'POST',
      token,
      rawBody: PDF_BUFFER,
      headers: { 'Content-Type': 'application/octet-stream', 'X-Upload-File-Name': 'fake.png' },
    });
    assert.equal(mismatch2.status, 400);
  });

  it('enforces the 10 MB file size cap on both upload paths', async () => {
    const token = tokens['family:hidasse'];
    const oversize = Buffer.concat([PDF_BUFFER, Buffer.alloc(10 * 1024 * 1024)]);
    const raw = await srv.request('/api/files?familyUpload=1', {
      method: 'POST',
      token,
      rawBody: oversize,
      headers: { 'Content-Type': 'application/octet-stream', 'X-Upload-File-Name': 'huge.pdf' },
    });
    assert.equal(raw.status, 400);

    const json = await srv.request('/api/files', {
      method: 'POST',
      token,
      body: {
        fileName: 'huge.pdf',
        mimeType: 'application/pdf',
        base64Data: oversize.toString('base64'),
      },
    });
    assert.equal(json.status, 400);
  });

  it('protects private stored files from unauthorized access and supports safe byte ranges', async () => {
    const hid = tokens['family:hidasse'];
    const uploaded = await uploadPdf({ token: hid, fileName: 'private-minutes.pdf' });
    assert.equal(uploaded.status, 201);
    const url: string = uploaded.json.url;

    const anon = await srv.request(url);
    assert.equal(anon.status, 401);
    const otherFamily = await srv.request(url, { token: tokens['family:birhan'] });
    assert.equal(otherFamily.status, 403);
    const otherSector = await srv.request(url, { token: tokens['sector:finance'] });
    assert.equal(otherSector.status, 403);
    const uploader = await srv.request(url, { token: hid });
    assert.equal(uploader.status, 200);
    const supervisor = await srv.request(url, { token: tokens['oversight:chairperson'] });
    assert.equal(supervisor.status, 200);

    const tokenQuery = await srv.request(`${url}?token=${encodeURIComponent(hid)}`);
    assert.equal(tokenQuery.status, 200);
    assert.match(tokenQuery.headers.get('cache-control') || '', /no-store/);

    const range = await srv.request(url, { token: hid, headers: { Range: 'bytes=0-3' } });
    assert.equal(range.status, 206);
    assert.equal(range.text, '%PDF');
    const badRange = await srv.request(url, { token: hid, headers: { Range: 'bytes=99999999-' } });
    assert.equal(badRange.status, 416);
  });

  it('blocks path traversal in file download URLs', async () => {
    const trails = [
      '/api/files/..%2F.env',
      '/api/files/..%2F..%2Fpackage.json',
      '/api/files/%2e%2e%2f.env',
      '/api/files/..%5C.env',
      '/api/files/file_..%2F.env',
      '/api/files/nonexistent.pdf',
    ];
    for (const url of trails) {
      const res = await srv.request(url, { token: tokens['oversight:chairperson'] });
      assert.ok([400, 404].includes(res.status), `traversal ${url} returned ${res.status}`);
      assertNoLeaks(res.text, `traversal ${url}`);
    }
  });
});

describe('Secret hygiene and tracked-file checks', () => {
  it('keeps .env untracked, gitignored, and free of hardcoded secrets in tracked code', () => {
    const tracked = execFileSync('git', ['ls-files'], { cwd: APP_ROOT, encoding: 'utf8' })
      .split(/\r?\n/)
      .filter(Boolean);
    assert.equal(tracked.some((f) => /(^|\/)\.env($|\.)/.test(f) && !f.endsWith('.env.example')), false);
    const gitignore = fs.readFileSync(path.join(APP_ROOT, '.gitignore'), 'utf8');
    assert.match(gitignore, /\.env\*/);

    const envExample = fs.readFileSync(path.join(APP_ROOT, '.env.example'), 'utf8');
    for (const line of envExample.split(/\r?\n/)) {
      if (/^(SESSION_SECRET|[A-Z_]*PASSCODE)=/.test(line.trim())) {
        assert.equal(line.trim().split('=')[1]?.trim() || '', '', `placeholder secret must be blank: ${line}`);
      }
    }

    const secretAssign = /(?:SESSION_SECRET|[A-Z_]*PASSCODE)\s*[:=]\s*['"][^'"]{4,}['"]/;
    for (const file of tracked) {
      if (!/\.(ts|tsx|js|jsx|mjs|cjs|json|yml|yaml)$/.test(file)) continue;
      if (file.endsWith('package-lock.json') || file.startsWith('tests/')) continue;
      const content = fs.readFileSync(path.join(APP_ROOT, file), 'utf8');
      assert.equal(secretAssign.test(content), false, `hardcoded secret in tracked file ${file}`);
      assert.equal(content.includes(TEST_SESSION_SECRET), false, `test secret leaked into ${file}`);
    }
  });
});
