import fs from 'fs';
import path from 'path';

/**
 * Loads .env (and .env.local when present) for local development without
 * truncating passcodes that contain an unquoted '#' (dotenv treats '#' as a
 * comment delimiter, so values like MyCode#2026 silently became "MyCode" and
 * every internal login failed).
 *
 * Existing process.env values always win, so Vercel/platform secrets and
 * explicit shell overrides are never overwritten.
 */
export function loadLocalEnvFile(filePath = path.resolve(process.cwd(), '.env')): void {
  let content: string;
  try {
    content = fs.readFileSync(filePath, 'utf8');
  } catch {
    return;
  }

  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;

    const withoutExport = line.replace(/^export\s+/, '');
    const eqIndex = withoutExport.indexOf('=');
    if (eqIndex <= 0) continue;

    const key = withoutExport.slice(0, eqIndex).trim();
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) continue;
    if (process.env[key] !== undefined) continue;
    // Never auto-load production DB credentials into a test process.
    if (
      process.env.NODE_ENV === 'test' &&
      ['POSTGRES_URL', 'POSTGRES_URL_NON_POOLING', 'DATABASE_URL'].includes(key)
    ) {
      continue;
    }

    let value = withoutExport.slice(eqIndex + 1).trim();
    const quote = value[0];
    if ((quote === '"' || quote === "'") && value.endsWith(quote) && value.length >= 2) {
      value = value.slice(1, -1);
      if (quote === '"') {
        value = value.replace(/\\n/g, '\n').replace(/\\"/g, '"');
      }
    } else {
      // Preserve '#' inside passcodes; only whitespace-preceded '#' starts a comment.
      value = value.replace(/\s+#.*$/, '').trim();
    }
    process.env[key] = value;
  }
}

// Tests / isolated scripts must never re-load production secrets from .env after
// explicitly clearing them from process.env.
if (process.env.TSINAT_SKIP_ENV_FILE !== '1' && process.env.NODE_ENV !== 'test') {
  loadLocalEnvFile(path.resolve(process.cwd(), '.env'));
  loadLocalEnvFile(path.resolve(process.cwd(), '.env.local'));
}
