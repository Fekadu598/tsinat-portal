import crypto from 'crypto';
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

// Session signing key: read from process.env with a secure random per-boot fallback
export const SESSION_SECRET: string =
  process.env.SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');

export const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

export const ALLOWED_ORIGINS: string[] = (process.env.ALLOWED_ORIGINS || '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);
