import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

export const PORT = Number(process.env.PORT) || 3000;

const IS_SERVERLESS = process.env.VERCEL === '1';
const IS_PRODUCTION = process.env.NODE_ENV === 'production' || IS_SERVERLESS;

export const ROOT_DIR = process.cwd();
export const DATA_DIR = path.resolve(ROOT_DIR, process.env.DATA_DIR || 'data');
export const UPLOADS_DIR = path.resolve(
  ROOT_DIR,
  process.env.UPLOADS_DIR || 'data/uploads'
);
export const DB_FILE_PATH = path.join(DATA_DIR, 'portal-db.json');
const DEV_SESSION_SECRET_FILE = path.join(DATA_DIR, '.session-secret');

// Session signing key. On Vercel/serverless, do NOT fall back to a random secret
// per invocation (that would invalidate sessions). Require SESSION_SECRET in prod.
// In local development, persist a generated secret to disk so tokens survive
// server restarts and browser restarts (never log out unless explicitly requested).
export const SESSION_SECRET: string = (() => {
  const envSecret = process.env.SESSION_SECRET?.trim();
  if (envSecret) return envSecret;
  if (IS_PRODUCTION) {
    throw new Error('SESSION_SECRET must be set in production/Vercel.');
  }
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    if (fs.existsSync(DEV_SESSION_SECRET_FILE)) {
      const persisted = fs.readFileSync(DEV_SESSION_SECRET_FILE, 'utf8').trim();
      if (persisted) return persisted;
    }
    const generated = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(DEV_SESSION_SECRET_FILE, generated, 'utf8');
    return generated;
  } catch {
    return crypto.randomBytes(32).toString('hex');
  }
})();

export const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

/** Families that have the "የቤተሰብ ውይይት" discussion storage section. */
export const FAMILIES_WITH_DISCUSSIONS: readonly number[] = [2, 3, 4];

export function hasFamilyDiscussions(familyId: number): boolean {
  return FAMILIES_WITH_DISCUSSIONS.includes(Number(familyId));
}

/** Families with "የቤተሰብ እጅት ማስቀመጫ ቦታዎች" (2 open contribution storage slots). */
export const FAMILIES_WITH_CONTRIBUTION_SLOTS: readonly number[] = [1];
export const CONTRIBUTION_SLOT_NUMBERS: readonly number[] = [1, 2];

export function hasFamilyContributionSlots(familyId: number): boolean {
  return FAMILIES_WITH_CONTRIBUTION_SLOTS.includes(Number(familyId));
}

export function isValidContributionSlot(slot: number): boolean {
  return CONTRIBUTION_SLOT_NUMBERS.includes(Number(slot));
}

export const ALLOWED_ORIGINS: string[] = Array.from(
  new Set(
    (process.env.ALLOWED_ORIGINS || '')
      .split(',')
      .map((o) => o.trim())
      .filter(Boolean)
  )
);
