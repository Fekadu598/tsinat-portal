import fs from 'fs';
import path from 'path';
import { ensureLoginTargetAccounts, LOGIN_TARGETS } from './authTargets.ts';
import { CONTRIBUTION_SLOT_NUMBERS, DATA_DIR, DB_FILE_PATH, FAMILIES_WITH_CONTRIBUTION_SLOTS, hasFamilyDiscussions, isValidContributionSlot, UPLOADS_DIR } from './config.ts';
import { ensurePgSchema, hasPostgresConnection, sql, withPgRetry } from './pg.ts';
import { hashPasscodeCached, hashPassword } from './security.ts';
import { buildForm4Rows, buildInitialDatabase } from './seed.ts';
import type { PortalDatabase } from './types.ts';
import { applyWorkbookImport } from './workbookImport.ts';

let cachedDb: PortalDatabase | null = null;
let writeQueue: Promise<void> = Promise.resolve();
let initPromise: Promise<PortalDatabase> | null = null;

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

interface RemovedMinuteFile {
  id: string;
  storedName: string;
}

function normalizeDb(db: PortalDatabase): {
  db: PortalDatabase;
  changed: boolean;
  removedFiles: RemovedMinuteFile[];
} {
  let changed = false;
  const removedFiles: RemovedMinuteFile[] = [];
  if (!db.callAnnouncements) { db.callAnnouncements = []; changed = true; }
  if (!db.committeeNotes) { db.committeeNotes = []; changed = true; }
  if (!db.committees) { db.committees = []; changed = true; }
  if (!db.files) { db.files = []; changed = true; }
  if (!db.forms.form8) { db.forms.form8 = []; changed = true; }
  if (!db.familyMeetingMinutes) { db.familyMeetingMinutes = []; changed = true; }
  // Keep only the 2 contribution storage slots for ሕዳሴ (family 1).
  // Rebuild from a clean allow-list so no ghost or pre-populated data survives a reload.
  const previousSlots = Array.isArray(db.familyContributionSlots) ? db.familyContributionSlots : [];
  const keptSlots = previousSlots
    .filter((s) =>
      FAMILIES_WITH_CONTRIBUTION_SLOTS.includes(Number(s.familyId)) &&
      isValidContributionSlot(Number(s.slot))
    )
    .map((s) => {
      const familyId = Number(s.familyId) as 1;
      const slot = Number(s.slot);
      return {
        id: `cfs_${familyId}_${slot}`,
        familyId,
        slot,
        titleAm: typeof s.titleAm === 'string' ? s.titleAm : '',
        notesAm: typeof s.notesAm === 'string' ? s.notesAm : '',
        ...(typeof s.fileUrl === 'string' && s.fileUrl.startsWith('/api/files/')
          ? {
              fileUrl: s.fileUrl,
              fileName: typeof s.fileName === 'string' ? s.fileName : undefined,
              fileMimeType: typeof s.fileMimeType === 'string' ? s.fileMimeType : undefined,
              fileSizeBytes: typeof s.fileSizeBytes === 'number' ? s.fileSizeBytes : undefined,
              sha256: typeof s.sha256 === 'string' ? s.sha256 : undefined,
              uploadedById: typeof s.uploadedById === 'string' ? s.uploadedById : undefined,
              uploadedByName: typeof s.uploadedByName === 'string' ? s.uploadedByName : undefined,
              uploadedByRole: s.uploadedByRole,
              uploadedAt: typeof s.uploadedAt === 'string' ? s.uploadedAt : undefined,
            }
          : {}),
      };
    });
  const normalizedSlots = FAMILIES_WITH_CONTRIBUTION_SLOTS.flatMap((familyId) =>
    CONTRIBUTION_SLOT_NUMBERS.map((slot) => {
      const existing = keptSlots.find((s) => s.familyId === familyId && s.slot === slot);
      return existing ?? { id: `cfs_${familyId}_${slot}`, familyId: familyId as 1, slot, titleAm: '', notesAm: '' };
    })
  );
  if (
    previousSlots.length !== normalizedSlots.length ||
    normalizedSlots.some((s, i) => JSON.stringify(s) !== JSON.stringify(previousSlots[i]))
  ) {
    db.familyContributionSlots = normalizedSlots;
    changed = true;
  }
  // Permanently remove discussion records (and their file blobs) for families
  // without a discussion section so no stale entries survive a reload.
  if (db.familyMeetingMinutes.length > 0) {
    const removedIds = new Set<string>();
    const keptMinutes = db.familyMeetingMinutes.filter((m) => {
      if (hasFamilyDiscussions(Number(m.familyId))) return true;
      const fileUrl = String(m.fileUrl || '');
      if (fileUrl.startsWith('/api/files/')) removedIds.add(fileUrl.split('/').pop() || '');
      return false;
    });
    if (keptMinutes.length !== db.familyMeetingMinutes.length) {
      db.familyMeetingMinutes = keptMinutes;
      changed = true;
    }
    if (removedIds.size > 0) {
      const beforeFiles = db.files.length;
      for (const file of db.files) {
        if (removedIds.has(file.id)) {
          removedFiles.push({ id: file.id, storedName: file.storedName });
        }
      }
      db.files = db.files.filter((f) => !removedIds.has(f.id));
      if (db.files.length !== beforeFiles) changed = true;
    }
  }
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
  return { db, changed, removedFiles };
}

async function cleanupRemovedMinuteFiles(files: RemovedMinuteFile[]): Promise<void> {
  for (const file of files) {
    try {
      await deletePortalFile(file.id, file.storedName);
    } catch (err) {
      console.warn('[store] removed-minute file cleanup failed', file.id, err);
    }
  }
}

async function persistDb(db: PortalDatabase): Promise<void> {
  if (isPostgresStore()) {
    await ensurePgSchema();
    const payload = JSON.stringify(db);
    await withPgRetry(() => sql`
      INSERT INTO portal_state (id, data, updated_at)
      VALUES (1, ${payload}::jsonb, NOW())
      ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, updated_at = NOW()
    `);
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

async function loadPostgresDb(): Promise<PortalDatabase> {
  await ensurePgSchema();
  const { rows } = await withPgRetry(
    () => sql`SELECT data FROM portal_state WHERE id = 1 LIMIT 1`
  );
  let db: PortalDatabase;
  let shouldPersist = false;

  if (rows.length > 0 && rows[0]?.data) {
    const raw = rows[0].data;
    db = (typeof raw === 'string' ? JSON.parse(raw) : raw) as PortalDatabase;
    const normalized = normalizeDb(db);
    db = normalized.db;
    shouldPersist = normalized.changed;
    await cleanupRemovedMinuteFiles(normalized.removedFiles);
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
}

export async function ensureStoreReady(): Promise<PortalDatabase> {
  if (!isPostgresStore() && process.env.VERCEL === '1') {
    throw new Error('POSTGRES_URL is required for Vercel deployments. Connect Neon Postgres to this project.');
  }

  // On Vercel/serverless, multiple instances each keep their own module cache.
  // Always read the authoritative Postgres state so a password set on one
  // instance is immediately visible to login requests handled by another.
  if (isPostgresStore()) {
    return loadPostgresDb();
  }

  if (cachedDb) return cachedDb;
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
        await cleanupRemovedMinuteFiles(normalized.removedFiles);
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
    })().catch((err) => {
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
    await ensureStoreReady();
    const nextDb = structuredClone(cachedDb!);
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

// File storage: Postgres blobs on Vercel, local disk during development
export async function savePortalFile(meta: { id: string; originalName: string; storedName: string; mimeType: string; sizeBytes: number; uploadedById: string; uploadedAt: string; }, buffer: Buffer): Promise<void> {
  if (!isPostgresStore()) {
    const target = resolveSafeUploadPath(meta.storedName);
    if (!target) throw new Error('Invalid upload path');
    ensureDirectories();
    await fs.promises.writeFile(target, buffer);
    return;
  }
  await ensurePgSchema();
  const contentBase64 = buffer.toString('base64');
  await withPgRetry(() => sql`
    INSERT INTO portal_files (id, original_name, stored_name, mime_type, size_bytes, uploaded_by_id, uploaded_at, content_base64)
    VALUES (${meta.id}, ${meta.originalName}, ${meta.storedName}, ${meta.mimeType}, ${meta.sizeBytes}, ${meta.uploadedById}, ${meta.uploadedAt}, ${contentBase64})
    ON CONFLICT (id) DO UPDATE SET
      original_name = EXCLUDED.original_name,
      stored_name = EXCLUDED.stored_name,
      mime_type = EXCLUDED.mime_type,
      size_bytes = EXCLUDED.size_bytes,
      uploaded_by_id = EXCLUDED.uploaded_by_id,
      uploaded_at = EXCLUDED.uploaded_at,
      content_base64 = EXCLUDED.content_base64
  `);
}

export async function getPortalFileBuffer(fileId: string): Promise<Buffer | null> {
  await ensureStoreReady();
  const meta = (cachedDb!.files ?? []).find((f: any) => f.id === fileId) as any;
  if (!meta) return null;

  if (!isPostgresStore()) {
    const target = resolveSafeUploadPath(String(meta.storedName ?? ''));
    if (!target) return null;
    try {
      return await fs.promises.readFile(target);
    } catch {
      return null;
    }
  }

  await ensurePgSchema();
  const { rows } = await withPgRetry(
    () => sql`SELECT content_base64 FROM portal_files WHERE id = ${fileId} LIMIT 1`
  );
  const row = rows[0] as { content_base64?: string } | undefined;
  if (!row?.content_base64) return null;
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
