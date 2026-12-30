import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import {
  createSessionToken,
  hashPasscodeCached,
  hashPassword,
  isSupervisorRole,
  hasHibretWideOversight,
  sanitizeAccount,
  verifyPassword,
  verifyPasswordAsync,
  verifySessionToken,
} from '../server/security.ts';
import { resolveSafeUploadPath } from '../server/store.ts';
import { loadLocalEnvFile } from '../server/env.ts';
import { TEST_PASSCODES, TEST_SESSION_SECRET } from './helpers.ts';

describe('Password hashing and verification', () => {
  it('uses salted scrypt and verifies matching passwords', async () => {
    const hash = hashPassword('Correct#Pass2026');
    assert.match(hash, /^scrypt\$[a-f0-9]{32}\$[a-f0-9]{128}$/);
    assert.notEqual(hash, hashPassword('Correct#Pass2026'));
    assert.equal(verifyPassword('Correct#Pass2026', hash), true);
    assert.equal(await verifyPasswordAsync('Correct#Pass2026', hash), true);
  });

  it('rejects wrong passwords and malformed hashes', async () => {
    const hash = hashPassword('Correct#Pass2026');
    assert.equal(verifyPassword('wrong', hash), false);
    assert.equal(await verifyPasswordAsync('wrong', hash), false);
    for (const bad of ['', 'md5$abc$def', 'scrypt$bad', 'scrypt$$' + '00'.repeat(64)]) {
      assert.equal(verifyPassword('x', bad), false);
      assert.equal(await verifyPasswordAsync('x', bad), false);
    }
  });

  it('caches env passcode hashes without mutating the stored passcode', () => {
    const a = hashPasscodeCached(TEST_PASSCODES.FAMILY_HIDASSE_PASSCODE);
    const b = hashPasscodeCached(TEST_PASSCODES.FAMILY_HIDASSE_PASSCODE);
    assert.equal(a, b);
    assert.equal(verifyPassword(TEST_PASSCODES.FAMILY_HIDASSE_PASSCODE, a), true);
  });
});

describe('Session token integrity', () => {
  it('issues and verifies a signed token', () => {
    const token = createSessionToken('acc-fam-1');
    const payload = verifySessionToken(token);
    assert.equal(payload?.sub, 'acc-fam-1');
    assert.equal(typeof payload?.exp, 'number');
    assert.ok(payload!.exp > Date.now());
  });

  it('rejects tampered, unsigned, wrong-secret and malformed tokens', () => {
    const token = createSessionToken('acc-chair');
    const [header, payload, sig] = token.split('.');
    const forgedPayload = Buffer.from(
      JSON.stringify({ sub: 'acc-chair', iat: Date.now(), exp: Date.now() + 1e9 })
    ).toString('base64url');
    assert.equal(verifySessionToken(`${header}.${forgedPayload}.${sig}`), null);
    assert.equal(verifySessionToken(`${header}.${payload}.`), null);
    assert.equal(verifySessionToken(`${header}.${payload}`), null);
    assert.equal(verifySessionToken('none.Undetermined.none'), null);
    assert.equal(verifySessionToken(''), null);

    // Legacy tokens without a session generation claim are never accepted.
    const legacyPayload = Buffer.from(
      JSON.stringify({ sub: 'acc-chair', iat: Date.now(), exp: Date.now() + 1e6 })
    ).toString('base64url');
    const legacySig = crypto
      .createHmac('sha256', TEST_SESSION_SECRET)
      .update(`${header}.${legacyPayload}`)
      .digest('base64url');
    assert.equal(verifySessionToken(`${header}.${legacyPayload}.${legacySig}`), null);
  });

  it('rejects expired tokens', () => {
    const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'TSINAT' })).toString('base64url');
    const payload = Buffer.from(
      JSON.stringify({ sub: 'acc-chair', iat: Date.now() - 10000, exp: Date.now() - 1, sv: 0 })
    ).toString('base64url');
    const sig = crypto
      .createHmac('sha256', TEST_SESSION_SECRET)
      .update(`${header}.${payload}`)
      .digest('base64url');
    assert.equal(verifySessionToken(`${header}.${payload}.${sig}`), null);
  });
});

describe('Account sanitization and role helpers', () => {
  it('never exposes passwordHash in sanitized accounts', () => {
    const clean = sanitizeAccount({
      id: 'acc-fam-1',
      fullNameAm: 'ሕዳሴ ቤተሰብ',
      role: 'FAMILY_CHAIR',
      familyId: 1,
      passwordHash: 'scrypt$deadbeef$secret',
    } as any);
    assert.ok(!('passwordHash' in clean));
    assert.equal(clean.hasPassword, true);
    assert.equal(JSON.stringify(clean).includes('deadbeef'), false);
  });

  it('restricts supervisor and wide oversight roles', () => {
    assert.equal(isSupervisorRole({ role: 'CHAIRPERSON' } as any), true);
    assert.equal(isSupervisorRole({ role: 'VICE_CHAIRPERSON' } as any), true);
    assert.equal(isSupervisorRole({ role: 'COORDINATOR' } as any), false);
    assert.equal(isSupervisorRole({ role: 'FAMILY_CHAIR' } as any), false);
    assert.equal(hasHibretWideOversight({ role: 'COORDINATOR', hasHibretOversight: true } as any), true);
    assert.equal(hasHibretWideOversight({ role: 'FAMILY_CHAIR', hasHibretOversight: false } as any), false);
  });
});

describe('Safe upload path resolution', () => {
  it('allows only plain filenames inside UPLOADS_DIR', () => {
    const safe = resolveSafeUploadPath('file_123.pdf');
    assert.ok(safe);
    assert.match(safe!, /uploads[\\/]file_123\.pdf$/);
    for (const bad of [
      '../.env',
      '../../server/config.ts',
      'sub/dir/file.pdf',
      '..\\.env',
      '',
      '.',
    ]) {
      assert.equal(resolveSafeUploadPath(bad), null, `should reject ${bad}`);
    }
  });
});

describe('Local env file loader', () => {
  it('preserves # in passcodes and never overrides existing env values', () => {
    const tmp = path.join(process.cwd(), 'tests', '.tmp-env-test');
    fs.mkdirSync(tmp, { recursive: true });
    const file = path.join(tmp, '.env.test');
    fs.writeFileSync(
      file,
      'TEST_HASH_PASS=Synthetic#Fixture_Only\nTEST_QUOTED="A#B"\nTEST_SKIP=existing\n# comment\n',
      'utf8'
    );
    process.env.TEST_SKIP = 'keep-me';
    try {
      loadLocalEnvFile(file);
      assert.equal(process.env.TEST_HASH_PASS, 'Synthetic#Fixture_Only');
      assert.equal(process.env.TEST_QUOTED, 'A#B');
      assert.equal(process.env.TEST_SKIP, 'keep-me');
    } finally {
      delete process.env.TEST_HASH_PASS;
      delete process.env.TEST_QUOTED;
      delete process.env.TEST_SKIP;
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});
