import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import crypto from 'crypto';
import { TEST_PASSCODES, startTestServer, type TestServer } from './helpers.ts';

let srv: TestServer;
let tokens: Record<string, string> = {};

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
    ['family', 'abirhot'],
    ['family', 'bekur_lij'],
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

describe('Authentication: token and passcode rejection', () => {
  it('rejects missing, malformed, unsigned and tampered tokens with 401', async () => {
    for (const url of ['/api/workspace', '/api/auth/me']) {
      const missing = await srv.request(url, { method: 'GET' });
      assert.equal(missing.status, 401, `${url} must require auth`);
      assert.equal(missing.json?.code, 'AUTH_REQUIRED');
    }
    const valid = tokens['family:hidasse'];
    const [header, payload, sig] = valid.split('.');
    const forged = Buffer.from(
      JSON.stringify({ sub: 'acc-chair', iat: Date.now(), exp: Date.now() + 1e8 })
    ).toString('base64url');
    for (const bad of [
      'Bearer',
      'Basic admin:admin',
      `Bearer ${header}.${forged}.${sig}`,
      `Bearer ${header}.${payload}.${'A'.repeat(sig.length)}`,
      'Bearer not.a.token',
      'Bearer none.Undetermined.none',
    ]) {
      const res = await srv.request('/api/workspace', { headers: { Authorization: bad } });
      assert.equal(res.status, 401, `should reject ${bad.slice(0, 30)}`);
    }
  });

  it('rejects wrong passcodes with 401 and cross-account passcodes with 403', async () => {
    const wrong = await srv.request('/api/auth/login', {
      method: 'POST',
      body: { targetType: 'family', targetKey: 'hidasse', expectedRole: 'FAMILY_CHAIR', password: 'DefinitelyWrong#1' },
    });
    assert.ok([401, 403].includes(wrong.status));

    // Hidase passcode cannot open Birhan or Chairperson accounts
    for (const [type, key] of [['family', 'birhan'], ['oversight', 'chairperson']] as const) {
      const cross = await srv.request('/api/auth/login', {
        method: 'POST',
        body: {
          targetType: type,
          targetKey: key,
          expectedRole: type === 'oversight' ? 'LEADERSHIP' : 'FAMILY_CHAIR',
          password: TEST_PASSCODES.FAMILY_HIDASSE_PASSCODE,
        },
      });
      assert.ok([401, 403].includes(cross.status), `cross passcode should fail for ${type}:${key}`);
      assert.equal(cross.json?.token, undefined);
    }
  });

  it('enforces login flow basics', async () => {
    // Valid login with existing canonical account should succeed
    const valid = await srv.request('/api/auth/login', {
      method: 'POST',
      body: {
        targetType: 'family',
        targetKey: 'hidasse',
        expectedRole: 'FAMILY_CHAIR',
        password: TEST_PASSCODES.FAMILY_HIDASSE_PASSCODE,
      },
    });
    assert.equal(valid.status, 200, 'valid login with existing account should succeed');
    assert.ok(valid.json.token);
  });

  it('returns sanitized accounts on login and /me', async () => {
    const me = await srv.request('/api/auth/me', { token: tokens['family:hidasse'] });
    assert.equal(me.status, 200);
    assert.equal(me.json.account.id, 'acc-fam-1');
    assert.equal(me.json.account.role, 'FAMILY_CHAIR');
    assert.equal(me.json.account.familyId, 1);
    assert.equal('passwordHash' in me.json.account, false);
    assert.equal(JSON.stringify(me.json).includes('scrypt$'), false);
  });

  it('throttles repeated failed logins with 429', async () => {
    let got429 = false;
    for (let i = 0; i < 10; i++) {
      const res = await srv.request('/api/auth/login', {
        method: 'POST',
        body: {
          accountId: 'acc-fam-4',
          expectedRole: 'FAMILY_CHAIR',
          expectedFamilyId: 4,
          password: `bad-attempt-${i}`,
        },
      });
      if (res.status === 429) {
        assert.equal(res.json?.code, 'TOO_MANY_ATTEMPTS');
        got429 = true;
        break;
      }
      assert.equal(res.status, 401);
    }
    assert.equal(got429, true, 'expected throttling after repeated failures');
    const validAfterThrottle = await srv.request('/api/auth/login', {
      method: 'POST',
      body: {
        accountId: 'acc-fam-4',
        expectedRole: 'FAMILY_CHAIR',
        expectedFamilyId: 4,
        password: TEST_PASSCODES.FAMILY_BEKUR_LIJ_PASSCODE,
      },
    });
    assert.equal(validAfterThrottle.status, 429);
  });
});

describe('Authorization: role, sector and family scope boundaries', () => {
  it('isolates family 1 (ሕዳሴ) workspace data from other families', async () => {
    const hid = await srv.request('/api/workspace', { token: tokens['family:hidasse'] });
    assert.equal(hid.status, 200);
    assert.equal(hid.json.accounts.length, 1);
    assert.equal(hid.json.accounts[0].id, 'acc-fam-1');
    assert.ok(hid.json.members.every((m: any) => Number(m.familyId) === 1));
    assert.ok(hid.json.familyActivities.every((a: any) => Number(a.familyId) === 1));
    assert.ok(hid.json.familyMeetingMinutes.every((m: any) => Number(m.familyId) === 1));
    assert.ok(hid.json.documents.every((d: any) => !(d.scope === 'FAMILY' && d.familyId !== 1)));
    assert.deepEqual(hid.json.forms.form1, []);
    assert.deepEqual(hid.json.committees, []);

    const bir = await srv.request('/api/workspace', { token: tokens['family:birhan'] });
    assert.equal(bir.status, 200);
    assert.ok(bir.json.members.every((m: any) => Number(m.familyId) === 2));
    assert.ok(bir.json.familyMeetingMinutes.every((m: any) => Number(m.familyId) === 2));
  });

  it('blocks family chairs from writing to other families and supervisor endpoints', async () => {
    const hid = tokens['family:hidasse'];
    const forbidden = await srv.request('/api/families/2/meeting-minutes', {
      method: 'POST',
      token: hid,
      body: { slot: 1, meetingDate: '2026-12-28', discussionTopic: 'bypass' },
    });
    assert.equal(forbidden.status, 403);

    const badFamily = await srv.request('/api/families/99/meeting-minutes', {
      method: 'POST',
      token: hid,
      body: { slot: 1, meetingDate: '2026-12-28', discussionTopic: 'bypass' },
    });
    assert.equal(badFamily.status, 404);

    const docBypass = await srv.request('/api/documents', {
      method: 'POST',
      token: hid,
      body: {
        docCode: 'TEST-01',
        titleAm: 'Cross-family doc',
        category: 'ሪፖርት',
        date: '2026-12-28',
        scope: 'FAMILY',
        familyId: 2,
        status: 'PENDING',
      },
    });
    assert.equal(docBypass.status, 403);

    const accountsBypass = await srv.request('/api/accounts', {
      method: 'POST',
      token: hid,
      body: { fullNameAm: 'Hacker', role: 'CHAIRPERSON', password: 'pwned' },
    });
    assert.equal(accountsBypass.status, 403);

    const supervisorOnly = await srv.request('/api/committees', {
      method: 'POST',
      token: hid,
      body: { nameAm: 'Fake' },
    });
    assert.equal(supervisorOnly.status, 403);
  });

  it('enforces supervisor review-only boundaries on family meeting minutes', async () => {
    const pol = tokens['sector:politics'];
    const fin = tokens['sector:finance'];
    const org = tokens['sector:organization'];
    const chair = tokens['oversight:chairperson'];
    const vchair = tokens['oversight:vice_chairperson'];

    for (const t of [fin, org]) {
      const res = await srv.request('/api/families/1/meeting-minutes/1/review', {
        method: 'PATCH',
        token: t,
        body: { status: 'secured' },
      });
      assert.equal(res.status, 403, 'only politics coordinator and supervisors may review minutes');
    }
    for (const t of [pol, chair, vchair]) {
      const res = await srv.request('/api/families/1/meeting-minutes/1/review', {
        method: 'PATCH',
        token: t,
        body: { status: 'secured' },
      });
      assert.ok(res.status === 200 || res.status === 404, `unexpected ${res.status} for authorized reviewer`);
    }
  });

  it('isolates coordinator sectors and forms/committees visibility', async () => {
    const org = await srv.request('/api/workspace', { token: tokens['sector:organization'] });
    const fin = await srv.request('/api/workspace', { token: tokens['sector:finance'] });
    const pol = await srv.request('/api/workspace', { token: tokens['sector:politics'] });
    assert.equal(org.status, 200);
    assert.equal(fin.status, 200);
    assert.equal(pol.status, 200);
    assert.ok(Array.isArray(org.json.forms.form6));
    assert.deepEqual(fin.json.forms.form6, []);
    assert.ok(Array.isArray(fin.json.committees));
    assert.deepEqual(org.json.committees, []);
    assert.ok(pol.json.sectorTasks.every((t: any) => t.sectorId === 'politics'));
    assert.ok(fin.json.sectorTasks.every((t: any) => t.sectorId === 'finance'));
  });

  it('does not expose accounts or minutes on public endpoints', async () => {
    const pub = await srv.request('/api/public');
    assert.equal(pub.status, 200);
    assert.equal('accounts' in pub.json, false);
    assert.equal('familyMeetingMinutes' in pub.json, false);
    const dir = await srv.request('/api/auth/directory');
    assert.equal(dir.status, 200);
    assert.equal(JSON.stringify(dir.json).includes('scrypt$'), false);
    const dirJson = JSON.parse(JSON.stringify(dir.json));
    assert.equal('password' in dirJson, false);
  });

  it('rejects forged HMAC token signed with a wrong secret', async () => {
    const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'TSINAT' })).toString('base64url');
    const payload = Buffer.from(
      JSON.stringify({ sub: 'acc-chair', iat: Date.now(), exp: Date.now() + 60000 })
    ).toString('base64url');
    const sig = crypto
      .createHmac('sha256', 'wrong-secret')
      .update(`${header}.${payload}`)
      .digest('base64url');
    const res = await srv.request('/api/workspace', {
      headers: { Authorization: `Bearer ${header}.${payload}.${sig}` },
    });
    assert.equal(res.status, 401);
  });
});
