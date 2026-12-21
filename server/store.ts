import fs from 'fs';
import path from 'path';
import { ensureLoginTargetAccounts, LOGIN_TARGETS } from './authTargets.ts';
import { DATA_DIR, DB_FILE_PATH, UPLOADS_DIR } from './config.ts';
import { hashPassword } from './security.ts';
import { buildForm4Rows, buildInitialDatabase } from './seed.ts';
import type { PortalDatabase } from './types.ts';

let cachedDb: PortalDatabase | null = null;
let writeQueue: Promise<void> = Promise.resolve();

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
      account.passwordHash = hashPassword(pass);
    }
  }

  const vaultPass = process.env.DOCS_VAULT_PASSCODE?.trim();
  if (vaultPass) {
    db.docsVaultPasswordHash = hashPassword(vaultPass);
  }
  return db;
}

export function loadDatabase(): PortalDatabase {
  if (cachedDb) return cachedDb;
  ensureDirectories();
  const readDbFile = (filePath: string): PortalDatabase | null => {
    try {
      const raw = fs.readFileSync(filePath, 'utf8');
      return JSON.parse(raw) as PortalDatabase;
    } catch {
      return null;
    }
  };

  if (fs.existsSync(DB_FILE_PATH)) {
    const parsed = readDbFile(DB_FILE_PATH) ?? (() => {
      const backupDir = path.join(DATA_DIR, 'backups');
      if (!fs.existsSync(backupDir)) return null;
      const backups = fs.readdirSync(backupDir)
        .filter((name) => name.startsWith('portal-db-') && name.endsWith('.json'))
        .sort()
        .reverse();
      for (const name of backups) {
        const recovered = readDbFile(path.join(backupDir, name));
        if (recovered) return recovered;
      }
      return null;
    })();
    if (parsed) {
      // Ensure forward-compatible fields exist
      if (!parsed.callAnnouncements) parsed.callAnnouncements = [];
      if (!parsed.committeeNotes) parsed.committeeNotes = [];
      if (!parsed.committees) parsed.committees = [];
      if (!parsed.files) parsed.files = [];
      if (!parsed.forms.form8) parsed.forms.form8 = [];
      if (!parsed.familyMeetingMinutes) parsed.familyMeetingMinutes = [];
      if (!parsed.formApprovals) {
        parsed.formApprovals = {
          form6: {
            approved: true,
            approvedBy: 'ተመስጌን ተስፋዬ አየነው',
            approvedDate: '2026-11-22',
          },
        };
      }
      if (Array.isArray(parsed.accounts)) {
        parsed.accounts = parsed.accounts
          .filter((a) => {
            if (
              /^acc-(politics_news|organization_news|finance_news)-(1|2|3|4)$/.test(
                a.id
              )
            ) {
              return false;
            }
            if (a.role === 'NEWS_COMMITTEE_MEMBER') {
              return false;
            }
            return true;
          })
          .map((a) => {
            const next = { ...a };
            if (next.id === 'acc-vchair') {
              next.role = 'VICE_CHAIRPERSON';
              next.sectorId = 'politics';
              next.hasHibretOversight = true;
              next.fullNameAm = next.fullNameAm || 'የሕብረት ምክትል ሰብሳቢ';
              return next;
            }
            if (
              next.role !== 'CHAIRPERSON' &&
              next.role !== 'VICE_CHAIRPERSON' &&
              next.hasHibretOversight
            ) {
              delete next.hasHibretOversight;
            }
            return next;
          });

        if (!parsed.accounts.some((a) => a.id === 'acc-coord-pol')) {
          const vchairIdx = parsed.accounts.findIndex(
            (a) => a.id === 'acc-vchair'
          );
          const polAcc = {
            id: 'acc-coord-pol',
            fullNameAm: 'የፖለቲካ ሥራዎች ዘርፍ',
            role: 'COORDINATOR' as const,
            sectorId: 'politics' as const,
            passwordHash: '',
            occupationAm: 'የፖለቲካ ዘርፍ የጋራ መለያ (ኃላፊ፦ ፍቃዱ ጥጉ ቦኩ)',
            personalPlan:
              'የርዕዮተ ዓለም ሥልጠና፣ የወቅታዊ ጉዳዮች ውይይት መድረኮች እና የፖለቲካ ዘርፍ የዜና ኮሚቴ ሥራዎችን ማከናወን።',
            createdAt: '2026-01-01',
          };
          if (vchairIdx >= 0) {
            parsed.accounts.splice(vchairIdx + 1, 0, polAcc);
          } else {
            parsed.accounts.push(polAcc);
          }
        }
      }
      // Remove the retired duplicate Form 4 views and their stored references.
      let formsChanged = false;
      const legacyForms = parsed.forms as unknown as Record<string, unknown>;
      if ('form4A' in legacyForms || 'form4B' in legacyForms) {
        delete legacyForms.form4A;
        delete legacyForms.form4B;
        formsChanged = true;
      }
      if (!parsed.forms.form4 || parsed.forms.form4.length === 0) {
        parsed.forms.form4 = buildForm4Rows(parsed.forms.form6 ?? []);
        formsChanged = true;
      }
      if (parsed.formApprovals) {
        const approvals = parsed.formApprovals as Record<string, unknown>;
        if ('form4A' in approvals || 'form4B' in approvals) {
          delete approvals.form4A;
          delete approvals.form4B;
          formsChanged = true;
        }
      }

      const loginChanged = ensureLoginTargetAccounts(parsed);
      cachedDb = applyEnvOverrides(parsed);
      if (loginChanged || formsChanged) persistSync(cachedDb);
      return cachedDb;
    }
  }
  const initial = buildInitialDatabase();
  ensureLoginTargetAccounts(initial);
  cachedDb = applyEnvOverrides(initial);
  persistSync(cachedDb);
  return cachedDb;
}

async function backupDatabase(): Promise<void> {
  try {
    if (!fs.existsSync(DB_FILE_PATH)) return;
    const backupDir = path.join(DATA_DIR, 'backups');
    await fs.promises.mkdir(backupDir, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const backupPath = path.join(backupDir, `portal-db-${stamp}.json`);
    await fs.promises.copyFile(DB_FILE_PATH, backupPath);
    const entries = (await fs.promises.readdir(backupDir))
      .filter((name) => name.startsWith('portal-db-') && name.endsWith('.json'))
      .sort();
    const maxBackups = 20;
    const excess = entries.length - maxBackups;
    if (excess > 0) {
      await Promise.all(
        entries
          .slice(0, excess)
          .map((name) => fs.promises.rm(path.join(backupDir, name), { force: true }))
      );
    }
  } catch (error) {
    console.warn('Database backup failed; continuing with the primary write.', error);
  }
}

async function persist(db: PortalDatabase): Promise<void> {
  await backupDatabase();
  const tempPath = `${DB_FILE_PATH}.${process.pid}.tmp`;
  try {
    await fs.promises.writeFile(tempPath, JSON.stringify(db, null, 2), 'utf8');
    await fs.promises.rename(tempPath, DB_FILE_PATH);
  } catch (error) {
    try {
      await fs.promises.rm(tempPath, { force: true });
    } catch (cleanupError) {
      console.warn('Failed to remove a partial database write.', cleanupError);
    }
    throw error;
  }
}

function persistSync(db: PortalDatabase): void {
  ensureDirectories();
  const backupDir = path.join(DATA_DIR, 'backups');
  if (fs.existsSync(DB_FILE_PATH)) {
    try {
      fs.mkdirSync(backupDir, { recursive: true });
      const stamp = new Date().toISOString().replace(/[:.]/g, '-');
      fs.copyFileSync(
        DB_FILE_PATH,
        path.join(backupDir, `portal-db-${stamp}.json`)
      );
      const entries = fs
        .readdirSync(backupDir)
        .filter((name) => name.startsWith('portal-db-') && name.endsWith('.json'))
        .sort();
      for (const name of entries.slice(0, Math.max(0, entries.length - 20))) {
        fs.rmSync(path.join(backupDir, name), { force: true });
      }
    } catch (error) {
      console.warn('Database backup failed during startup migration.', error);
    }
  }

  const tempPath = `${DB_FILE_PATH}.${process.pid}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tempPath, DB_FILE_PATH);
}

export function mutateDatabase<T>(fn: (db: PortalDatabase) => T): Promise<T> {
  const nextOp = writeQueue.then(async () => {
    const nextDb = structuredClone(loadDatabase());
    const result = fn(nextDb);
    await persist(nextDb);
    cachedDb = nextDb;
    return result;
  });
  writeQueue = nextOp.then(
    () => undefined,
    () => undefined
  );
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
