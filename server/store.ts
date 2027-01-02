import fs from 'fs';
import path from 'path';
import { ensureLoginTargetAccounts, LOGIN_TARGETS } from './authTargets.ts';
import { DATA_DIR, DB_FILE_PATH, UPLOADS_DIR } from './config.ts';
import { ensurePgSchema, hasPostgresConnection, sql, withPgRetry } from './pg.ts';
import { hashPasscodeCached } from './security.ts';
import { buildForm4Rows, buildInitialDatabase } from './seed.ts';
import type { PortalDatabase, UploadedFileMeta } from './types.ts';
import { applyWorkbookImport } from './workbookImport.ts';

let cachedDb: PortalDatabase | null = null;
let writeQueue: Promise<void> = Promise.resolve();
let initPromise: Promise<PortalDatabase> | null = null;

// Short-lived metadata-aware cache for Postgres reads. Within the same request
// (and bursts of requests on a warm serverless instance) ensureStoreReady() is a
// zero-round-trip memory read. After the TTL we only fetch the cheap updated_at
// marker and re-read the full JSONB document solely when another writer changed it.
const PG_STATE_CACHE_TTL_MS = 2500;
let pgStateCheckedAt = 0;
let pgKnownUpdatedAtMs = 0;
let pgKnownColumnSize = -1;
let pgLoadPromise: Promise<PortalDatabase> | null = null;
let pgCheckPromise: Promise<PortalDatabase> | null = null;
let pgStateRevision = 0;

function toEpochMs(value: unknown): number {
  if (!value) return 0;
  if (value instanceof Date) return value.getTime();
  const parsed = new Date(String(value)).getTime();
  return Number.isFinite(parsed) ? parsed : 0;
}

export function isPostgresStore(): boolean {
  return hasPostgresConnection();
}

function ensureDirectories(): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

function applyEnvOverrides(db: PortalDatabase): PortalDatabase {
  for (const target of LOGIN_TARGETS) {
    const pass = process.env[target.passcodeEnv]?.trim();
    if (!pass) continue;
    const account = db.accounts.find((a) => a.id === target.accountId);
    if (account) {
      account.passwordHash = hashPasscodeCached(pass);
    }
  }

  const vaultPass = process.env.DOCS_VAULT_PASSCODE?.trim();
  if (vaultPass) {
    db.docsVaultPasswordHash = hashPasscodeCached(vaultPass);
  }
  return db;
}

function normalizeDb(db: PortalDatabase): {
  db: PortalDatabase;
  changed: boolean;
} {
  let changed = false;
  if (!db.callAnnouncements) { db.callAnnouncements = []; changed = true; }
  if (!db.committeeNotes) { db.committeeNotes = []; changed = true; }
  if (!db.committees) { db.committees = []; changed = true; }
  if (!Array.isArray(db.files)) { db.files = []; changed = true; }
  if (!db.forms?.form8) {
    if (!db.forms) {
      db.forms = { form1: [], form2: [], form3: [], form4: [], form5: [], form6: [], form7: [], form8: [] } as any;
    }
    db.forms.form8 = [];
    changed = true;
  }
  if (!Array.isArray(db.familyMeetingMinutes)) {
    db.familyMeetingMinutes = [];
    changed = true;
  }
  // Non-destructive by design: normalization NEVER drops minute records, never
  // prunes db.files metadata and never deletes portal_files / disk blobs. Existing
  // uploaded files and minutes are preserved across reloads and POST updates.
  const seenMinuteIds = new Set<string>();
  db.familyMeetingMinutes = db.familyMeetingMinutes.filter((m) => {
    if (!m || typeof m !== 'object') return true;
    const id = String(m.id || '');
    if (!id) return true;
    if (seenMinuteIds.has(id)) return false;
    seenMinuteIds.add(id);
    return true;
  });
  if (!Array.isArray(db.familyActivities)) { db.familyActivities = []; changed = true; }
  if (!Array.isArray(db.members)) { db.members = []; changed = true; }
  if (!Array.isArray(db.experienceMedia)) { db.experienceMedia = []; changed = true; }
  if (!Array.isArray(db.newsPosts)) { db.newsPosts = []; changed = true; }
  if (!Array.isArray(db.callAnnouncements)) { db.callAnnouncements = []; changed = true; }
  if (!Array.isArray(db.documents)) { db.documents = []; changed = true; }
  if (!Array.isArray(db.sectorTasks)) { db.sectorTasks = []; changed = true; }
  if (!db.accounts) { db.accounts = []; changed = true; }
  if (!db.forms) {
    db.forms = { form1: [], form2: [], form3: [], form4: [], form5: [], form6: [], form7: [], form8: [] } as any;
    changed = true;
  }
  if (!db.formApprovals) {
    db.formApprovals = {
      form6: { approved: true, approvedBy: 'ስርዓት', approvedDate: '2026-11-22' },
    } as any;
    changed = true;
  }
  if (applyWorkbookImport(db)) changed = true;
  if (Array.isArray(db.accounts)) {
    const before = db.accounts.length;
    db.accounts = db.accounts
      .filter((a) => {
        if (/^acc-(politics_news|organization_news|finance_news)-(1|2|3|4)$/.test(a.id)) return false;
        if (a.role === 'NEWS_COMMITTEE_MEMBER') return false;
        return true;
      })
      .map((a) => {
        const next = { ...a } as any;
        if (next.id === 'acc-vchair') {
          next.role = 'VICE_CHAIRPERSON';
          next.sectorId = 'politics';
          next.hasHibretOversight = true;
          next.fullNameAm = next.fullNameAm || 'የሕብረት ም/ሊቀመንበር አቶ አብይ ስንታየሁ';
          return next;
        }
        if (next.role !== 'CHAIRPERSON' && next.role !== 'VICE_CHAIRPERSON' && next.hasHibretOversight) {
          delete next.hasHibretOversight;
        }
        return next;
      });
    if (db.accounts.length !== before) changed = true;

    if (!db.accounts.some((a) => a.id === 'acc-coord-pol')) {
      const vchairIdx = db.accounts.findIndex((a) => a.id === 'acc-vchair');
      const polAcc: any = {
        id: 'acc-coord-pol',
        fullNameAm: 'የፖለቲካ ዘርፍ ኮርዲኔተር አቶ ይድነቀቻው ካሳው',
        role: 'COORDINATOR',
        sectorId: 'politics',
        passwordHash: '',
        phone: '-',
        occupationAm: 'የፖለቲካ ኮርዲኔተር የወረዳ 12 ዕቅድ (ብሔራዊ ኢዲ አይዲ ስራ አስኪያጅ)',
        personalPlan: 'የወረዳውን የስብሰባ ተካፋይነት ዳታ በማዘጋጀት እና የፖለቲካ ኮርዲኔተር የማግኘት ግንዛቤ በማስፋፋት',
        createdAt: '2026-01-01',
      };
      if (vchairIdx >= 0) db.accounts.splice(vchairIdx + 1, 0, polAcc);
      else db.accounts.push(polAcc);
      changed = true;
    }
  }

  const legacyForms = db.forms as unknown as Record<string, unknown>;
  if ('form4A' in legacyForms || 'form4B' in legacyForms) {
    delete legacyForms.form4A;
    delete legacyForms.form4B;
    changed = true;
  }
  if (!db.forms.form4 || (db.forms.form4 as any[]).length === 0) {
    db.forms.form4 = buildForm4Rows((db.forms.form6 as any[]) ?? []) as any;
    changed = true;
  }
  if (db.formApprovals) {
    const approvals = db.formApprovals as Record<string, unknown>;
    if ('form4A' in approvals || 'form4B' in approvals) {
      delete approvals.form4A;
      delete approvals.form4B;
      changed = true;
    }
  }

  const loginChanged = ensureLoginTargetAccounts(db as any);
  if (loginChanged) changed = true;
  return { db, changed };
}

async function persistDb(db: PortalDatabase): Promise<void> {
  if (isPostgresStore()) {
    await ensurePgSchema();
    const payload = JSON.stringify(db);
    const result = await withPgRetry(() => sql`
      INSERT INTO portal_state (id, data, updated_at)
      VALUES (1, ${payload}::jsonb, NOW())
      ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, updated_at = NOW()
      RETURNING updated_at, pg_column_size(data) AS col_size
    `);
    const row = (result.rows?.[0] ?? {}) as { updated_at?: unknown; col_size?: number | string };
    pgStateRevision++;
    pgKnownUpdatedAtMs = toEpochMs(row.updated_at);
    pgKnownColumnSize = Number(row.col_size ?? -1);
    pgStateCheckedAt = Date.now();
    return;
  }

  ensureDirectories();
  const tempPath = `${DB_FILE_PATH}.${process.pid}.tmp`;
  await fs.promises.writeFile(tempPath, JSON.stringify(db, null, 2), 'utf8');
  await fs.promises.rename(tempPath, DB_FILE_PATH);
}

function readLocalDb(): PortalDatabase | null {
  try {
    return JSON.parse(fs.readFileSync(DB_FILE_PATH, 'utf8')) as PortalDatabase;
  } catch {
    return null;
  }
}

function fetchPostgresDbShared(): Promise<PortalDatabase> {
  if (!pgLoadPromise) {
    pgLoadPromise = loadPostgresDb()
      .finally(() => {
        pgLoadPromise = null;
      });
  }
  return pgLoadPromise;
}

async function loadPostgresDb(): Promise<PortalDatabase> {
  const startRevision = pgStateRevision;
  await ensurePgSchema();
  const { rows } = await withPgRetry(
    () => sql`SELECT data, updated_at, pg_column_size(data) AS col_size FROM portal_state WHERE id = 1 LIMIT 1`
  );
  let db: PortalDatabase;
  let shouldPersist = false;

  if (rows.length > 0 && rows[0]?.data) {
    const raw = rows[0].data;
    db = (typeof raw === 'string' ? JSON.parse(raw) : raw) as PortalDatabase;
    // Normalize in memory only. Persisting on every read amplifies writes and can
    // overwrite concurrent writers on other serverless instances.
    db = normalizeDb(db).db;
  } else {
    db = buildInitialDatabase() as any;
    ensureLoginTargetAccounts(db as any);
    shouldPersist = true;
  }

  db = applyEnvOverrides(db);

  // Never clobber a newer write that committed while this read was in flight.
  if (pgStateRevision !== startRevision && cachedDb) {
    return cachedDb;
  }

  pgStateRevision++;
  if (shouldPersist) {
    try {
      await persistDb(db);
    } catch (e) {
      console.error('Initial DB persist failed', e);
      pgStateCheckedAt = Date.now();
    }
  } else {
    if (rows.length > 0 && rows[0]?.data) {
      pgKnownUpdatedAtMs = toEpochMs(rows[0].updated_at);
      pgKnownColumnSize = Number((rows[0] as any).col_size ?? -1);
    }
    pgStateCheckedAt = Date.now();
  }
  cachedDb = db;
  return db;
}

async function checkPostgresUpdatedAt(): Promise<boolean> {
  await ensurePgSchema();
  const { rows } = await withPgRetry(
    () => sql`SELECT updated_at, pg_column_size(data) AS col_size FROM portal_state WHERE id = 1 LIMIT 1`
  );
  if (!rows.length) return false;
  const updatedMs = toEpochMs(rows[0].updated_at);
  const colSize = Number((rows[0] as any).col_size ?? -1);
  const unchanged =
    cachedDb !== null &&
    updatedMs > 0 &&
    updatedMs === pgKnownUpdatedAtMs &&
    colSize === pgKnownColumnSize;
  pgStateCheckedAt = Date.now();
  return unchanged;
}

export async function ensureStoreReady(options?: { forceFresh?: boolean }): Promise<PortalDatabase> {
  if (!isPostgresStore() && process.env.VERCEL === '1') {
    throw new Error('POSTGRES_URL is required for Vercel deployments. Connect Neon Postgres to this project.');
  }

  if (isPostgresStore()) {
    if (options?.forceFresh) return fetchPostgresDbShared();
    if (cachedDb && Date.now() - pgStateCheckedAt < PG_STATE_CACHE_TTL_MS) {
      return cachedDb;
    }
    if (!pgCheckPromise) {
      pgCheckPromise = (async () => {
        if (!cachedDb) return fetchPostgresDbShared();
        // Skip redundant checks when another concurrent request just refreshed.
        if (Date.now() - pgStateCheckedAt < PG_STATE_CACHE_TTL_MS && cachedDb) {
          return cachedDb;
        }
        try {
          const unchanged = await checkPostgresUpdatedAt();
          if (unchanged && cachedDb) return cachedDb;
          return await fetchPostgresDbShared();
        } catch (err) {
          if (cachedDb) return cachedDb;
          throw err;
        }
      })().finally(() => {
        pgCheckPromise = null;
      });
    }
    return pgCheckPromise;
  }

  if (cachedDb && !options?.forceFresh) return cachedDb;
  if (!initPromise) {
    initPromise = (async () => {
      ensureDirectories();
      const local = readLocalDb();
      let db: PortalDatabase;
      let shouldPersist = false;
      if (local) {
        const normalized = normalizeDb(local);
        db = normalized.db;
        shouldPersist = normalized.changed;
      } else {
        db = buildInitialDatabase() as any;
        ensureLoginTargetAccounts(db as any);
        shouldPersist = true;
      }
      db = applyEnvOverrides(db);
      if (shouldPersist) {
        try { await persistDb(db); } catch (e) { console.error('Initial DB persist failed', e); }
      }
      cachedDb = db;
      return db;
    })()
      .finally(() => {
        // Allow explicit forceFresh reloads from disk on future cold reloads.
        initPromise = null;
      })
      .catch((err) => {
        initPromise = null;
        throw err;
      });
  }
  return initPromise;
}

export function loadDatabase(): PortalDatabase {
  if (!cachedDb) {
    throw new Error('Store not initialized. Call ensureStoreReady() first.');
  }
  return cachedDb;
}

export async function mutateDatabase<T>(fn: (db: PortalDatabase) => T | Promise<T>): Promise<T> {
  const nextOp = writeQueue.then(async () => {
    // Always apply mutations against the latest persisted state (never a stale
    // cache from another serverless instance) so POST updates preserve every
    // previously committed record, minute and text field.
    if (isPostgresStore()) {
      await fetchPostgresDbShared();
    } else {
      await ensureStoreReady();
    }
    const baseDb = cachedDb!;
    const nextDb = structuredClone(baseDb);
    const result = await fn(nextDb);
    await persistDb(nextDb);
    cachedDb = nextDb;
    return result;
  });
  writeQueue = nextOp.then(() => undefined, () => undefined);
  return nextOp;
}

export function resolveSafeUploadPath(storedName: string): string | null {
  const cleanName = path.basename(storedName);
  if (!cleanName || cleanName !== storedName) return null;
  const resolved = path.resolve(UPLOADS_DIR, cleanName);
  const baseWithSep = UPLOADS_DIR.endsWith(path.sep)
    ? UPLOADS_DIR
    : UPLOADS_DIR + path.sep;
  if (!resolved.startsWith(baseWithSep)) return null;
  return resolved;
}

// File storage: Postgres blobs (public.portal_files) on Vercel, local disk during development.
// Returns true when a NEW blob was written; false when an existing row with this id
// already existed (ON CONFLICT DO NOTHING) — existing blobs are never overwritten.
export async function savePortalFile(meta: { id: string; originalName: string; storedName: string; mimeType: string; sizeBytes: number; uploadedById: string; uploadedAt: string; }, buffer: Buffer): Promise<boolean> {
  if (!isPostgresStore()) {
    const target = resolveSafeUploadPath(meta.storedName);
    if (!target) throw new Error('Invalid upload path');
    ensureDirectories();
    await fs.promises.writeFile(target, buffer);
    return true;
  }
  await ensurePgSchema();
  const contentBase64 = buffer.toString('base64');
  const result = await withPgRetry(() => sql`
    INSERT INTO portal_files (id, original_name, stored_name, mime_type, size_bytes, uploaded_by_id, uploaded_at, content_base64)
    VALUES (${meta.id}, ${meta.originalName}, ${meta.storedName}, ${meta.mimeType}, ${meta.sizeBytes}, ${meta.uploadedById}, ${meta.uploadedAt}, ${contentBase64})
    ON CONFLICT (id) DO NOTHING
    RETURNING id
  `);
  return Boolean(result.rows?.length);
}

// Lightweight metadata lookup straight from portal_files columns (never fetches
// content_base64) — used as a fallback if a blob exists without a db.files entry.
export async function getPortalFileStorageMeta(fileId: string): Promise<UploadedFileMeta | null> {
  if (!isPostgresStore()) {
    const db = await ensureStoreReady();
    return (db.files || []).find((f) => f.id === fileId) ?? null;
  }
  await ensurePgSchema();
  const { rows } = await withPgRetry(() => sql`
    SELECT id, original_name, stored_name, mime_type, size_bytes, uploaded_by_id, uploaded_at
    FROM portal_files WHERE id = ${fileId} LIMIT 1
  `);
  const row = rows[0] as Record<string, unknown> | undefined;
  if (!row) return null;
  return {
    id: String(row.id),
    originalName: String(row.original_name || 'download'),
    storedName: String(row.stored_name || ''),
    mimeType: String(row.mime_type || 'application/octet-stream'),
    sizeBytes: Number(row.size_bytes || 0),
    uploadedById: String(row.uploaded_by_id || ''),
    uploadedAt: String(row.uploaded_at || ''),
  };
}

export async function getPortalFileBuffer(fileId: string): Promise<Buffer | null> {
  if (!isPostgresStore()) {
    const db = await ensureStoreReady();
    const meta = (db.files ?? []).find((f: any) => f.id === fileId) as any;
    if (!meta) return null;
    const target = resolveSafeUploadPath(String(meta.storedName ?? ''));
    if (!target) return null;
    try {
      return await fs.promises.readFile(target);
    } catch {
      return null;
    }
  }

  // Direct single-table lookup: avoids re-reading portal_state JSON on every fetch.
  await ensurePgSchema();
  const { rows } = await withPgRetry(
    () => sql`SELECT content_base64 FROM portal_files WHERE id = ${fileId} LIMIT 1`
  );
  const row = rows[0] as { content_base64?: string } | undefined;
  if (typeof row?.content_base64 !== 'string' || row.content_base64.length === 0) return null;
  return Buffer.from(row.content_base64, 'base64');
}

export async function deletePortalFile(
  fileId: string,
  storedName?: string
): Promise<void> {
  if (!fileId) return;
  if (isPostgresStore()) {
    await ensurePgSchema();
    await withPgRetry(() => sql`DELETE FROM portal_files WHERE id = ${fileId}`);
    return;
  }
  const target = storedName ? resolveSafeUploadPath(storedName) : null;
  if (target) {
    try {
      await fs.promises.unlink(target);
    } catch (err: any) {
      if (err?.code !== 'ENOENT') console.warn('[store] file unlink failed', err);
    }
  }
}
