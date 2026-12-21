import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const ROOT_DIR = path.resolve(__dirname, '..');

export const PORT = Number(process.env.PORT) || 3000;
export const DATA_DIR = path.resolve(
  process.env.DATA_DIR ? process.env.DATA_DIR : path.join(ROOT_DIR, 'data')
);
export const UPLOADS_DIR = path.resolve(
  process.env.UPLOADS_DIR
    ? process.env.UPLOADS_DIR
    : path.join(DATA_DIR, 'uploads')
);
export const DB_FILE_PATH = path.join(DATA_DIR, 'portal-db.json');

function resolveSessionSecret(): string {
  const envSecret = process.env.SESSION_SECRET?.trim();
  if (envSecret) return envSecret;

  // Persist a generated secret in durable DATA_DIR so sessions survive restarts
  // when SESSION_SECRET env is not explicitly configured.
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const secretPath = path.join(DATA_DIR, '.session-secret');
    if (fs.existsSync(secretPath)) {
      const existing = fs.readFileSync(secretPath, 'utf8').trim();
      if (existing) return existing;
    }
    const generated = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(secretPath, generated, { encoding: 'utf8', mode: 0o600 });
    return generated;
  } catch {
    // Fallback (non-persistent) only if disk is unavailable.
    return crypto.randomBytes(32).toString('hex');
  }
}

// Session signing key: env first, then durable DATA_DIR secret, then ephemeral fallback.
export const SESSION_SECRET: string = resolveSessionSecret();

export const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

export const ALLOWED_ORIGINS: string[] = (process.env.ALLOWED_ORIGINS || '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);
