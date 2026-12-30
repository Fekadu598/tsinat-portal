import crypto from 'crypto';
import { SESSION_SECRET, SESSION_TTL_MS } from './config.ts';
import type { SanitizedAccount, ServerAccountRecord } from './types.ts';

export const MAX_PASSWORD_LENGTH = 128;
export const MIN_PASSWORD_LENGTH = 8;

export function hashPassword(plain: string): string {
  if (!plain || plain.length > MAX_PASSWORD_LENGTH) {
    throw new Error('Password length out of bounds.');
  }
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(plain, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

// Env passcodes are applied on every store load so that a password saved in the
// database never silently overrides an authoritative server passcode. Cache the
// scrypt result per passcode to keep Postgres/serverless requests fast.
const passcodeHashCache = new Map<string, string>();
export function hashPasscodeCached(plain: string): string {
  const cached = passcodeHashCache.get(plain);
  if (cached) return cached;
  const hashed = hashPassword(plain);
  if (passcodeHashCache.size >= 64) passcodeHashCache.clear();
  passcodeHashCache.set(plain, hashed);
  return hashed;
}

export function verifyPassword(plain: string, storedHash: string): boolean {
  if (!plain || plain.length > MAX_PASSWORD_LENGTH || !storedHash) return false;
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, expectedHex] = parts;
  try {
    const derived = crypto.scryptSync(plain, salt, 64);
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function verifyPasswordAsync(
  plain: string,
  storedHash: string
): Promise<boolean> {
  if (!plain || plain.length > MAX_PASSWORD_LENGTH || !storedHash) {
    return Promise.resolve(false);
  }
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') {
    return Promise.resolve(false);
  }

  const [, salt, expectedHex] = parts;
  return new Promise((resolve) => {
    crypto.scrypt(plain, salt, 64, (error, derived) => {
      if (error) {
        resolve(false);
        return;
      }

      const expected = Buffer.from(expectedHex, 'hex');
      resolve(
        derived.length === expected.length &&
          crypto.timingSafeEqual(derived, expected)
      );
    });
  });
}

export interface SessionTokenPayload {
  sub: string;
  iat: number;
  exp: number;
  // Monotonic per-account session generation. Incrementing it on logout or
  // password change invalidates every previously issued token server-side.
  sv: number;
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function base64UrlDecode(input: string): string {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLength = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLength), 'base64').toString('utf8');
}

export function createSessionToken(accountId: string, sessionVersion = 0): string {
  const now = Date.now();
  const payload: SessionTokenPayload = {
    sub: accountId,
    iat: now,
    exp: now + SESSION_TTL_MS,
    sv: sessionVersion,
  };
  const headerB64 = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'TSINAT' }));
  const payloadB64 = base64UrlEncode(JSON.stringify(payload));
  const data = `${headerB64}.${payloadB64}`;
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(data)
    .digest();
  return `${data}.${base64UrlEncode(sig)}`;
}

export function verifySessionToken(token: string): SessionTokenPayload | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [headerB64, payloadB64, sigB64] = parts;
    const data = `${headerB64}.${payloadB64}`;
    const expectedSig = crypto
      .createHmac('sha256', SESSION_SECRET)
      .update(data)
      .digest();
    const expectedB64 = base64UrlEncode(expectedSig);
    const sigBuf = Buffer.from(sigB64);
    const expBuf = Buffer.from(expectedB64);
    if (sigBuf.length !== expBuf.length) return null;
    if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;

    const payload = JSON.parse(base64UrlDecode(payloadB64)) as SessionTokenPayload;
    if (
      !payload ||
      typeof payload.sub !== 'string' ||
      typeof payload.exp !== 'number' ||
      typeof payload.iat !== 'number' ||
      !Number.isInteger(payload.sv) ||
      payload.sv < 0
    ) {
      return null;
    }
    if (Date.now() > payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}

export function sanitizeAccount(acc: ServerAccountRecord): SanitizedAccount {
  return {
    id: acc.id,
    fullNameAm: acc.fullNameAm,
    role: acc.role,
    sectorId: acc.sectorId,
    committeeId: acc.committeeId,
    familyId: acc.familyId,
    memberId: acc.memberId,
    hasHibretOversight: acc.hasHibretOversight,
    hasPassword: Boolean(acc.passwordHash),
    phone: acc.phone,
    occupationAm: acc.occupationAm,
    personalPlan: acc.personalPlan,
    avatarUrl: acc.avatarUrl,
    createdAt: acc.createdAt,
  };
}

export function isSupervisorRole(acc: Pick<ServerAccountRecord, 'role'>): boolean {
  return acc.role === 'CHAIRPERSON' || acc.role === 'VICE_CHAIRPERSON';
}

export function hasHibretWideOversight(
  acc: Pick<ServerAccountRecord, 'role' | 'hasHibretOversight'>
): boolean {
  return (
    acc.role === 'CHAIRPERSON' ||
    acc.role === 'VICE_CHAIRPERSON' ||
    Boolean(acc.hasHibretOversight)
  );
}
