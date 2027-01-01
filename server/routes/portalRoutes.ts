import crypto from 'crypto';
import { Router } from 'express';
const HIBRET_FAMILIES_META: Array<{id:number; nameAm:string; meetingDayAm:string; meetingTimeAm:string}> = [
  { id: 1, nameAm: 'ህዳሴ ቤተሰብ', meetingDayAm: 'ማክሰኞ', meetingTimeAm: '10:00' },
  { id: 2, nameAm: 'ብርሃን ቤተሰብ', meetingDayAm: 'ረቡዕ', meetingTimeAm: '10:00' },
  { id: 3, nameAm: 'አብርሆት ቤተሰብ', meetingDayAm: 'ሐሙስ', meetingTimeAm: '10:00' },
  { id: 4, nameAm: 'በኩር ልጅ ቤተሰብ', meetingDayAm: 'አርብ', meetingTimeAm: '10:00' },
];
import { findLoginTargetByAccountId } from '../authTargets.ts';
import { hasFamilyDiscussions } from '../config.ts';
import type { AuthenticatedRequest } from '../middleware.ts';
import { requireAuth, requireSupervisor } from '../middleware.ts';
import { deriveForm4Payment } from '../seed.ts';
import {
  hashPassword,
  isSupervisorRole,
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
  sanitizeAccount,
  verifyPassword,
} from '../security.ts';
import { deletePortalFile, ensureStoreReady, getPortalFileBuffer, mutateDatabase } from '../store.ts';
import type {
  CallAnnouncement,
  CommitteeMemberEntry,
  CommitteeRegistryItem,
  CoordinatorSectorId,
  FamilyId,
  HibretRole,
  NewsCommitteeId,
  PortalDatabase,
  ServerAccountRecord,
} from '../types.ts';

export const portalRoutes = Router();

function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function safeDisplayFileName(raw: unknown): string {
  const cleaned = String(raw || '')
    .replace(/[\x00-\x1f\x7f]/g, '')
    .replace(/[\\/]/g, '_')
    .replace(/\.\.+/g, '.')
    .replace(/["'`]/g, '')
    .trim()
    .slice(0, 120);
  return cleaned || 'upload';
}

function sectorToCommittee(sectorId?: CoordinatorSectorId): NewsCommitteeId | undefined {
  if (sectorId === 'politics') return 'politics_news';
  if (sectorId === 'organization') return 'organization_news';
  if (sectorId === 'finance') return 'finance_news';
  return undefined;
}

function canManageSector(acc: ServerAccountRecord, sectorId: CoordinatorSectorId): boolean {
  if (isSupervisorRole(acc)) return true;
  return acc.role === 'COORDINATOR' && acc.sectorId === sectorId;
}

function canAccessCommittee(acc: ServerAccountRecord, committeeId: NewsCommitteeId): boolean {
  if (isSupervisorRole(acc)) return true;
  if (acc.role === 'NEWS_COMMITTEE_MEMBER') return acc.committeeId === committeeId;
  if (acc.role === 'COORDINATOR') return sectorToCommittee(acc.sectorId) === committeeId;
  return false;
}

function canManageFamily(acc: ServerAccountRecord, familyId: FamilyId): boolean {
  if (isSupervisorRole(acc)) return true;
  return acc.role === 'FAMILY_CHAIR' && acc.familyId === familyId;
}

const MAX_DATA_PDF_LENGTH = 1_200_000;

// Only allow safe, renderable resource references. `data:` PDFs are accepted
// solely for generated document placeholders (capped to prevent store bloat);
// images/experience media must use uploaded /api/files URLs or HTTPS assets.
function isSafePortalUrl(
  raw: unknown,
  options: { allowDataPdf?: boolean } = {}
): raw is string {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > MAX_DATA_PDF_LENGTH) return false;
  if (/^\/api\/files\/[A-Za-z0-9_-]+$/.test(trimmed)) return true;
  if (/^\/assets\/[A-Za-z0-9._/-]+$/.test(trimmed) && !trimmed.includes('..')) return true;
  if (
    options.allowDataPdf &&
    /^data:application\/pdf;base64,[A-Za-z0-9+/=\s]+$/i.test(trimmed) &&
    trimmed.length <= MAX_DATA_PDF_LENGTH
  ) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

const DOCUMENT_SCOPES = ['MAIN', 'SECTOR', 'FAMILY', 'COMMITTEE'] as const;
const DANGEROUS_OBJECT_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const FORM_META_KEYS = new Set(['id', 'rowStatus', 'approvedBy', 'approvedDate']);

// Official form rows contain only flat scalar columns. Reject arbitrary nested
// objects, oversized strings and prototype-polluting keys so clients cannot
// pollute the persisted data model.
function sanitizeFormRowFields(
  input: unknown
): Record<string, string | number | boolean> | null {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  const entries = Object.entries(input as Record<string, unknown>);
  if (entries.length > 80) return null;
  const clean: Record<string, string | number | boolean> = {};
  for (const [key, value] of entries) {
    if (DANGEROUS_OBJECT_KEYS.has(key)) return null;
    if (FORM_META_KEYS.has(key)) continue;
    if (!/^[A-Za-z][A-Za-z0-9_]{0,60}$/.test(key)) return null;
    if (typeof value === 'string') {
      if (value.length > 2000) return null;
      clean[key] = value.trim();
    } else if (typeof value === 'number') {
      if (!Number.isFinite(value)) return null;
      clean[key] = value;
    } else if (typeof value === 'boolean') {
      clean[key] = value;
    } else if (value === null || value === undefined) {
      continue;
    } else {
      return null;
    }
  }
  return clean;
}

function isPublicFileReference(db: PortalDatabase, fileUrl: string): boolean {
  return (
    db.documents.some(
      (d) => d.fileUrl === fileUrl && d.status === 'APPROVED' && d.isPublic === true
    ) ||
    db.newsPosts.some((p) => p.imageUrl === fileUrl && p.publishedToPublic === true)
  );
}

// Prevent users from attaching someone else's private uploaded file ID to their
// own news/document/experience record, which would grant themselves (or the
// public) download access to a file they do not own.
function canReferencePortalFile(
  db: PortalDatabase,
  fileUrl: string | undefined,
  acc: ServerAccountRecord
): boolean {
  if (!fileUrl || !fileUrl.startsWith('/api/files/')) return true;
  const fileId = fileUrl.slice('/api/files/'.length);
  if (!/^file_[A-Za-z0-9-]+$/.test(fileId)) return false;
  if (isSupervisorRole(acc)) return true;
  const meta = (db.files || []).find((f) => f.id === fileId);
  if (!meta) return false;
  return meta.uploadedById === acc.id || isPublicFileReference(db, fileUrl);
}

const VALID_FORM_KEYS = [
  'form1',
  'form2',
  'form3',
  'form4',
  'form5',
  'form6',
  'form7',
  'form8',
] as const;

type FormKey = (typeof VALID_FORM_KEYS)[number];

function isValidFormKey(key: string): key is FormKey {
  return (VALID_FORM_KEYS as readonly string[]).includes(key);
}

// ============================================================================
// Role-Scoped Workspace Hydration (Strict Visibility Barriers)
// ============================================================================
portalRoutes.get('/workspace', requireAuth, async (req: AuthenticatedRequest, res) => {
  const acc = req.account!;
  try {
    const db: PortalDatabase = await ensureStoreReady();
    const supervisor = isSupervisorRole(acc);

    const accounts = supervisor
      ? db.accounts.map(sanitizeAccount)
      : [sanitizeAccount(acc)];

    const newsPosts = db.newsPosts.filter((p) => {
      if (supervisor) return true;
      if (p.publishedToPublic) return true;
      if (acc.role === 'NEWS_COMMITTEE_MEMBER' && p.committeeId === acc.committeeId) {
        return true;
      }
      if (
        acc.role === 'COORDINATOR' &&
        p.committeeId === sectorToCommittee(acc.sectorId)
      ) {
        return true;
      }
      return false;
    });

    const callAnnouncements = db.callAnnouncements.filter((c) => {
      if (supervisor) return true;
      if (acc.role === 'COORDINATOR') {
        return c.publishedToPublic || c.issuedBy === acc.fullNameAm;
      }
      return c.publishedToPublic;
    });

    const documents = db.documents.filter((d) => {
      if (supervisor) return true;
      if (d.status === 'APPROVED' && d.isPublic) return true;
      if (acc.role === 'COORDINATOR' && acc.sectorId) {
        if (d.scope === 'SECTOR' && d.sectorId === acc.sectorId) return true;
        if (
          d.scope === 'COMMITTEE' &&
          d.committeeId === sectorToCommittee(acc.sectorId)
        ) {
          return true;
        }
      }
      if (acc.role === 'NEWS_COMMITTEE_MEMBER' && acc.committeeId) {
        return d.scope === 'COMMITTEE' && d.committeeId === acc.committeeId;
      }
      if (acc.role === 'FAMILY_CHAIR' && acc.familyId) {
        return d.scope === 'FAMILY' && d.familyId === acc.familyId;
      }
      return false;
    });

    const sectorTasks = db.sectorTasks.filter((t) => {
      if (supervisor) return true;
      if (acc.role === 'COORDINATOR') return t.sectorId === acc.sectorId;
      return false;
    });

    const committeeNotes = db.committeeNotes.filter((n) =>
      canAccessCommittee(acc, n.committeeId)
    );

    // Committees registry belongs strictly to Supervisors and Finance Sector Coordinator
    const committees =
      supervisor || (acc.role === 'COORDINATOR' && acc.sectorId === 'finance')
        ? db.committees
        : [];

    // Members visibility:
    // - Supervisors: full roster
    // - Finance Coordinator: payment breakdown fields ONLY (name, family, phone, monthlyContributionBirr)
    // - Family Chair / Member: own familyId ONLY (Member masks peer phones)
    // - Organization / Politics Coordinators & News Committee Members: empty (strict isolation)
    const members = db.members
      .filter((m) => {
        if (supervisor || (acc.role === 'COORDINATOR' && acc.sectorId === 'finance')) {
          return true;
        }
        if (
          (acc.role === 'FAMILY_CHAIR' || acc.role === 'MEMBER') &&
          acc.familyId
        ) {
          return Number(m.familyId) === acc.familyId;
        }
        return false;
      })
      .map((m) => {
        if (acc.role === 'COORDINATOR' && acc.sectorId === 'finance') {
          return {
            id: m.id,
            nameAm: m.nameAm,
            familyId: m.familyId,
            phone: m.phone,
            monthlyContributionBirr: m.monthlyContributionBirr,
          };
        }
        if (acc.role === 'MEMBER') {
          return {
            ...m,
            phone: m.id === acc.memberId ? m.phone : '-',
          };
        }
        return m;
      });

    // Family activities: Supervisors, Organization Coordinator (family org reports), or matching Family only
    const familyActivities = db.familyActivities.filter((a) => {
      if (
        supervisor ||
        (acc.role === 'COORDINATOR' && acc.sectorId === 'organization')
      ) {
        return true;
      }
      if (
        (acc.role === 'FAMILY_CHAIR' || acc.role === 'MEMBER') &&
        acc.familyId
      ) {
        return a.familyId === acc.familyId;
      }
      return false;
    });

    // Official Organization Forms (ቅጽ 1 – ቅጽ 8): ONLY Supervisors and Organization Coordinator
    const canSeeForms =
      supervisor ||
      (acc.role === 'COORDINATOR' && acc.sectorId === 'organization');

    const forms = canSeeForms
      ? db.forms
      : {
          form1: [],
          form2: [],
          form3: [],
          form4: [],
          form5: [],
          form6: [],
          form7: [],
          form8: [],
        };

    const formApprovals = canSeeForms ? db.formApprovals ?? {} : {};

    const experienceMedia =
      acc.role === 'NEWS_COMMITTEE_MEMBER' ? [] : db.experienceMedia;

    const familyMeetingMinutes = (db.familyMeetingMinutes || []).filter((m) => {
      if (!hasFamilyDiscussions(Number(m.familyId))) return false;
      if (supervisor) return true;
      if (acc.role === 'COORDINATOR' && acc.sectorId === 'politics') return true;
      // Meeting minutes (የቤተሰብ ውይይት 1-12) are restricted to the family
      // chair, politics coordinator and supervisors — never self-registered MEMBERs.
      if (acc.role === 'FAMILY_CHAIR' && acc.familyId) {
        return m.familyId === acc.familyId;
      }
      return false;
    });

    res.json({
      account: sanitizeAccount(acc),
      hasDocsVaultPassword: Boolean(db.docsVaultPasswordHash),
      accounts,
      newsPosts,
      callAnnouncements,
      documents,
      sectorTasks,
      committeeNotes,
      committees,
      familyActivities,
      familyMeetingMinutes,
      members,
      experienceMedia,
      forms,
      formApprovals,
    });
  } catch {
    res.status(500).json({ error: 'መረጃውን ከአገልጋዩ መጫን አልተቻለም።' });
  }
});

// ============================================================================
// Leader-Managed Accounts & Individual Passwords
// ============================================================================
portalRoutes.post(
  '/accounts',
  requireSupervisor,
  async (req: AuthenticatedRequest, res) => {
    const body = (req.body ?? {}) as {
      fullNameAm?: unknown;
      role?: unknown;
      sectorId?: unknown;
      committeeId?: unknown;
      familyId?: unknown;
      phone?: unknown;
      occupationAm?: unknown;
      hasHibretOversight?: unknown;
      password?: unknown;
    };

    const fullNameAm =
      typeof body.fullNameAm === 'string' ? body.fullNameAm.trim() : '';
    const role = body.role as HibretRole;
    const password =
      typeof body.password === 'string' ? body.password.trim() : '';

    const validRoles: HibretRole[] = [
      'CHAIRPERSON',
      'VICE_CHAIRPERSON',
      'COORDINATOR',
      'NEWS_COMMITTEE_MEMBER',
      'FAMILY_CHAIR',
      'MEMBER',
    ];

    if (!fullNameAm) {
      res.status(400).json({ error: 'እባክዎ ሙሉ ስም ያስገቡ።' });
      return;
    }
    if (!validRoles.includes(role)) {
      res.status(400).json({ error: 'የተመረጠው የኃላፊነት ዓይነት ትክክል አይደለም።' });
      return;
    }
    if (password.length < MIN_PASSWORD_LENGTH || password.length > MAX_PASSWORD_LENGTH) {
      res.status(400).json({
        error: 'ለእያንዳንዱ ሰው የግል የይለፍ ቃል ቢያንስ 8 እና ከ128 ቁምፊዎች መብለጥ የለበትም።',
      });
      return;
    }

    const sectorId =
      role === 'COORDINATOR'
        ? (body.sectorId as CoordinatorSectorId)
        : undefined;
    const committeeId =
      role === 'NEWS_COMMITTEE_MEMBER'
        ? (body.committeeId as NewsCommitteeId)
        : undefined;
    const familyId =
      role === 'FAMILY_CHAIR' || role === 'MEMBER'
        ? (Number(body.familyId) as FamilyId)
        : undefined;

    if (
      role === 'COORDINATOR' &&
      !['politics', 'organization', 'finance'].includes(String(sectorId))
    ) {
      res.status(400).json({ error: 'እባክዎ የሚመደብበትን ዘርፍ ይምረጡ።' });
      return;
    }
    if (
      role === 'NEWS_COMMITTEE_MEMBER' &&
      !['politics_news', 'organization_news', 'finance_news'].includes(
        String(committeeId)
      )
    ) {
      res.status(400).json({ error: 'እባክዎ የሚመደብበትን የዜና ኮሚቴ ይምረጡ።' });
      return;
    }
    if (
      (role === 'FAMILY_CHAIR' || role === 'MEMBER') &&
      ![1, 2, 3, 4].includes(Number(familyId))
    ) {
      res.status(400).json({ error: 'እባክዎ የሚመደብበትን ቤተሰብ ይምረጡ።' });
      return;
    }

    const newAcc: ServerAccountRecord = {
      id: `acc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      fullNameAm,
      role,
      sectorId,
      committeeId,
      familyId,
      hasHibretOversight:
        role === 'CHAIRPERSON' || role === 'VICE_CHAIRPERSON',
      passwordHash: hashPassword(password),
      phone: typeof body.phone === 'string' && body.phone.trim() ? body.phone.trim() : '-',
      occupationAm:
        typeof body.occupationAm === 'string' && body.occupationAm.trim()
          ? body.occupationAm.trim()
          : undefined,
      createdAt: getTodayIso(),
    };

    const createResult = await mutateDatabase((db) => {
      const taken = db.accounts.some(
        (a) => Boolean(a.passwordHash) && verifyPassword(password, a.passwordHash)
      );
      if (taken) {
        return {
          ok: false as const,
          status: 409,
          error: 'ይህ የመግቢያ ኮድ አስቀድሞ በሌላ መለያ ተይዟል፤ እባክዎ ለእያንዳንዱ ሰው የተለየ ኮድ ይስጡ።',
        };
      }
      db.accounts.push(newAcc);
      return { ok: true as const, account: sanitizeAccount(newAcc) };
    });

    if (!createResult.ok) {
      res.status(createResult.status).json({ error: createResult.error });
      return;
    }

    res.status(201).json({ account: createResult.account });
  }
);

portalRoutes.patch(
  '/accounts/:id',
  requireSupervisor,
  async (req: AuthenticatedRequest, res) => {
    const id = String(req.params.id || '').trim();
    const body = (req.body ?? {}) as {
      fullNameAm?: unknown;
      phone?: unknown;
      occupationAm?: unknown;
      password?: unknown;
      confirmPassword?: unknown;
      hasHibretOversight?: unknown;
      sectorId?: unknown;
      committeeId?: unknown;
      familyId?: unknown;
    };

    const rawPassword =
      typeof body.password === 'string' ? body.password.trim() : '';
    const nextPassword =
      rawPassword.length >= MIN_PASSWORD_LENGTH &&
      rawPassword.length <= MAX_PASSWORD_LENGTH
        ? rawPassword
        : '';
    if (nextPassword) {
      if (
        typeof body.confirmPassword !== 'string' ||
        body.confirmPassword.trim() !== nextPassword
      ) {
        res.status(400).json({
          error: 'የይለፍ ቃሉ እና የማረጋገጫ የይለፍ ቃሉ አንድ ዓይነት መሆን አለባቸው።',
        });
        return;
      }
    }

    if (
      typeof body.password === 'string' &&
      rawPassword.length > MAX_PASSWORD_LENGTH
    ) {
      res.status(400).json({
        error: 'የይለፍ ቃል ከ128 ቁምፊ መብለጥ የለበትም።',
      });
      return;
    }

    if (
      typeof body.password === 'string' &&
      rawPassword.length > 0 &&
      rawPassword.length < MIN_PASSWORD_LENGTH
    ) {
      res.status(400).json({
        error: 'የይለፍ ቃል ቢያንስ 8 ቁምፊዎች መሆን አለበት።',
      });
      return;
    }

    if (nextPassword) {
      const managedTarget = findLoginTargetByAccountId(id);
      if (managedTarget && process.env[managedTarget.passcodeEnv]?.trim()) {
        res.status(409).json({
          error: 'ይህ የይለፍ ቃል በአገልጋዩ .env ቅንብር የተያዘ ስለሆነ ከዚያ ይቀየራል።',
        });
        return;
      }
    }

    const result = await mutateDatabase((db) => {
      const target = db.accounts.find((a) => a.id === id);
      if (!target) {
        return { ok: false as const, status: 404, error: 'መለያው አልተገኘም።' };
      }
      if (
        nextPassword &&
        target.role === 'CHAIRPERSON' &&
        req.account!.role !== 'CHAIRPERSON'
      ) {
        return {
          ok: false as const,
          status: 403,
          error: 'የዋና ሰብሳቢ የይለፍ ቃል ለመቀየር በዋና ሰብሳቢው ራሱ ይገባል።',
        };
      }
      if (nextPassword) {
        const taken = db.accounts.some(
          (a) =>
            a.id !== target.id &&
            Boolean(a.passwordHash) &&
            verifyPassword(nextPassword, a.passwordHash)
        );
        if (taken) {
          return {
            ok: false as const,
            status: 409,
            error: 'ይህ የመግቢያ ኮድ አስቀድሞ በሌላ መለያ ተይዟል፤ እባክዎ የተለየ ኮድ ይስጡ።',
          };
        }
      }
      if (typeof body.fullNameAm === 'string' && body.fullNameAm.trim()) {
        target.fullNameAm = body.fullNameAm.trim();
      }
      if (typeof body.phone === 'string') {
        target.phone = body.phone.trim() || '-';
      }
      if (typeof body.occupationAm === 'string') {
        target.occupationAm = body.occupationAm.trim() || target.occupationAm;
      }
      if (
        target.role === 'CHAIRPERSON' ||
        target.role === 'VICE_CHAIRPERSON'
      ) {
        target.hasHibretOversight = true;
      } else {
        target.hasHibretOversight = false;
      }
      if (
        target.role === 'COORDINATOR' &&
        typeof body.sectorId === 'string' &&
        ['politics', 'organization', 'finance'].includes(body.sectorId)
      ) {
        target.sectorId = body.sectorId as CoordinatorSectorId;
      }
      if (
        target.role === 'NEWS_COMMITTEE_MEMBER' &&
        typeof body.committeeId === 'string' &&
        ['politics_news', 'organization_news', 'finance_news'].includes(
          body.committeeId
        )
      ) {
        target.committeeId = body.committeeId as NewsCommitteeId;
      }
      if (
        (target.role === 'FAMILY_CHAIR' || target.role === 'MEMBER') &&
        [1, 2, 3, 4].includes(Number(body.familyId))
      ) {
        target.familyId = Number(body.familyId) as FamilyId;
      }
      if (nextPassword) {
        target.passwordHash = hashPassword(nextPassword);
        // Revoke all active sessions of this account after an admin password reset.
        target.sessionVersion = (target.sessionVersion ?? 0) + 1;
      }
      return { ok: true as const, account: sanitizeAccount(target) };
    });

    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({ account: result.account });
  }
);

portalRoutes.delete(
  '/accounts/:id',
  requireSupervisor,
  async (req: AuthenticatedRequest, res) => {
    const id = String(req.params.id || '').trim();
    if (id === 'acc-chair' || id === req.account!.id) {
      res.status(400).json({
        error: 'ዋናውን ሰብሳቢ ወይም የራስዎን መለያ ማሰር አይቻልም።',
      });
      return;
    }
    const result = await mutateDatabase((db) => {
      const idx = db.accounts.findIndex((a) => a.id === id);
      if (idx === -1) return { ok: false as const };
      const [removed] = db.accounts.splice(idx, 1);
      const deletedFileStoredNames: string[] = [];
      const deletedFileIds: string[] = [];
      const avatarUrl = typeof removed?.avatarUrl === 'string' ? removed.avatarUrl : '';
      if (avatarUrl && avatarUrl.startsWith('/api/files/')) {
        const oldFileId = avatarUrl.split('/').pop() || '';
        const stillReferenced =
          db.accounts.some((a) => a.avatarUrl === avatarUrl) ||
          db.documents.some((d) => d.fileUrl === avatarUrl) ||
          db.newsPosts.some((p) => p.imageUrl === avatarUrl) ||
          (db.familyMeetingMinutes || []).some((m) => m.fileUrl === avatarUrl) ||
          (db.experienceMedia || []).some((m) => m.url === avatarUrl);
        if (!stillReferenced && oldFileId) {
          const fIdx = (db.files || []).findIndex((f) => f.id === oldFileId);
          if (fIdx !== -1) {
            const [meta] = db.files.splice(fIdx, 1);
            deletedFileStoredNames.push(meta.storedName);
            deletedFileIds.push(oldFileId);
          }
        }
      }
      return { ok: true as const, deletedFileStoredNames, deletedFileIds };
    });
    if (!result.ok) {
      res.status(404).json({ error: 'መለያው አልተገኘም።' });
      return;
    }
    await Promise.all(
      result.deletedFileIds.map((id, idx) =>
        deletePortalFile(id, result.deletedFileStoredNames[idx]).catch((err) =>
          console.warn('[portal] failed to delete account avatar blob', err)
        )
      )
    );
    res.json({ ok: true });
  }
);

// ============================================================================
// News & Call Announcements
// ============================================================================
portalRoutes.post('/news', requireAuth, async (req: AuthenticatedRequest, res) => {
  const acc = req.account!;
  if (
    !isSupervisorRole(acc) &&
    acc.role !== 'COORDINATOR' &&
    acc.role !== 'NEWS_COMMITTEE_MEMBER'
  ) {
    res.status(403).json({
      error:
        'ዜና መልቀቅ የሚችሉት የሕብረቱ አመራር፣ የዘርፍ አስተባባሪዎች እና የዜና ኮሚቴ አባላት ብቻ ናቸው።',
    });
    return;
  }
  const body = (req.body ?? {}) as Record<string, unknown>;
  const titleAm = typeof body.titleAm === 'string' ? body.titleAm.trim() : '';
  const summaryAm =
    typeof body.summaryAm === 'string' ? body.summaryAm.trim() : '';
  const contentAm =
    typeof body.contentAm === 'string' ? body.contentAm.trim() : '';
  const category = body.category as
    | 'ዜና እና ኩነት'
    | 'ጥሪዎች እና ግንኙነት'
    | 'የተሰሩ ሥራዎች'
    | 'ማስታወቂያ';

  if (!titleAm || !summaryAm) {
    res.status(400).json({ error: 'እባክዎ የዜናውን ርዕስ እና ማጠቃለያ ያስገቡ።' });
    return;
  }

  const canPublishPublic =
    isSupervisorRole(acc) || acc.role === 'COORDINATOR';
  const publishedToPublic = canPublishPublic
    ? body.publishedToPublic !== false
    : false;

  const post = {
    id: `news_${Date.now()}`,
    titleAm,
    category: [
      'ዜና እና ኩነት',
      'ጥሪዎች እና ግንኙነት',
      'የተሰሩ ሥራዎች',
      'ማስታወቂያ',
    ].includes(String(category))
      ? category
      : 'ዜና እና ኩነት',
    summaryAm,
    contentAm: contentAm || summaryAm,
    authorName:
      typeof body.authorName === 'string' && body.authorName.trim()
        ? body.authorName.trim()
        : acc.fullNameAm,
    publishedDate: getTodayIso(),
    imageUrl: isSafePortalUrl(body.imageUrl) ? body.imageUrl.trim() : undefined,
    publishedToPublic,
    committeeId:
      acc.role === 'NEWS_COMMITTEE_MEMBER'
        ? acc.committeeId
        : sectorToCommittee(acc.sectorId),
  };

  const newsDb = await ensureStoreReady();
  if (!canReferencePortalFile(newsDb, post.imageUrl, acc)) {
    res.status(403).json({ error: 'የሌላ አባል የግል ፋይልን መጠቀም አይችሉም።' });
    return;
  }
  await mutateDatabase((db) => {
    db.newsPosts.unshift(post as any);
  });
  res.status(201).json({ post });
});

portalRoutes.patch(
  '/news/:id/publish',
  requireSupervisor,
  async (req: AuthenticatedRequest, res) => {
    const id = String(req.params.id || '');
    const publishedToPublic = Boolean(req.body?.publishedToPublic);
    const updated = await mutateDatabase((db) => {
      const target = db.newsPosts.find((p) => p.id === id);
      if (!target) return null;
      target.publishedToPublic = publishedToPublic;
      return target;
    });
    if (!updated) {
      res.status(404).json({ error: 'ዜናው አልተገኘም።' });
      return;
    }
    res.json({ post: updated });
  }
);

portalRoutes.delete('/news/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
  const acc = req.account!;
  if (!isSupervisorRole(acc) && acc.role !== 'COORDINATOR') {
    res.status(403).json({ error: 'ዜናውን የመሰረዝ ፈቃድ የለዎትም።' });
    return;
  }
  const id = String(req.params.id || '');
  const result = await mutateDatabase((db) => {
    const idx = db.newsPosts.findIndex((p) => p.id === id);
    if (idx === -1) return { ok: false as const, status: 404, error: 'ዜናው አልተገኘም።' };
    const target = db.newsPosts[idx];
    if (
      !isSupervisorRole(acc) &&
      target.committeeId !== sectorToCommittee(acc.sectorId)
    ) {
      return { ok: false as const, status: 403, error: 'ይህን ዜና የመሰረዝ ፈቃድ የለዎትም።' };
    }
    db.newsPosts.splice(idx, 1);
    return { ok: true as const };
  });
  if (!result.ok) {
    res.status(result.status).json({ error: result.error });
    return;
  }
  res.json({ ok: true });
});

portalRoutes.post('/calls', requireAuth, async (req: AuthenticatedRequest, res) => {
  const acc = req.account!;
  if (!isSupervisorRole(acc) && acc.role !== 'COORDINATOR') {
    res.status(403).json({
      error: 'የጥሪ ማስታወቂያ መልቀቅ የሚችሉት የሕብረቱ ሰብሳቢዎች እና የዘርፍ አስተባባሪዎች ናቸው።',
    });
    return;
  }
  const body = (req.body ?? {}) as Record<string, unknown>;
  const titleAm = typeof body.titleAm === 'string' ? body.titleAm.trim() : '';
  if (!titleAm) {
    res.status(400).json({ error: 'እባክዎ የጥሪ ማስታወቂያውን ርዕስ ያስገቡ።' });
    return;
  }

  const call: CallAnnouncement = {
    id: `call_${Date.now()}`,
    titleAm,
    callTypeAm:
      typeof body.callTypeAm === 'string' && body.callTypeAm.trim()
        ? body.callTypeAm.trim()
        : 'የሕብረት ጥሪ',
    eventDate:
      typeof body.eventDate === 'string' && body.eventDate.trim()
        ? body.eventDate.trim()
        : getTodayIso(),
    eventTimeAm:
      typeof body.eventTimeAm === 'string' ? body.eventTimeAm.trim() : '',
    locationAm:
      typeof body.locationAm === 'string' ? body.locationAm.trim() : '',
    targetAudienceAm:
      typeof body.targetAudienceAm === 'string'
        ? body.targetAudienceAm.trim()
        : 'ሁሉም የጽናት ሕብረት አባላት',
    detailsAm:
      typeof body.detailsAm === 'string' ? body.detailsAm.trim() : '',
    issuedBy: acc.fullNameAm,
    publishedDate: getTodayIso(),
    publishedToPublic: isSupervisorRole(acc)
      ? body.publishedToPublic !== false
      : Boolean(body.publishedToPublic),
  };

  await mutateDatabase((db) => {
    db.callAnnouncements.unshift(call);
  });
  res.status(201).json({ call });
});

portalRoutes.patch(
  '/calls/:id/publish',
  requireSupervisor,
  async (req: AuthenticatedRequest, res) => {
    const id = String(req.params.id || '');
    const publishedToPublic = Boolean(req.body?.publishedToPublic);
    const updated = await mutateDatabase((db) => {
      const target = db.callAnnouncements.find((c) => c.id === id);
      if (!target) return null;
      target.publishedToPublic = publishedToPublic;
      return target;
    });
    if (!updated) {
      res.status(404).json({ error: 'የጥሪ ማስታወቂያው አልተገኘም።' });
      return;
    }
    res.json({ call: updated });
  }
);

portalRoutes.delete(
  '/calls/:id',
  requireSupervisor,
  async (req: AuthenticatedRequest, res) => {
    const id = String(req.params.id || '');
    await mutateDatabase((db) => {
      db.callAnnouncements = db.callAnnouncements.filter((c) => c.id !== id);
    });
    res.json({ ok: true });
  }
);

// ============================================================================
// Documents (Protected & Public Selection)
// ============================================================================
portalRoutes.post(
  '/documents',
  requireAuth,
  async (req: AuthenticatedRequest, res) => {
    const acc = req.account!;
    if (acc.role === 'MEMBER') {
      res.status(403).json({ error: 'አባላት ሰነድ መጫን አይችሉም።' });
      return;
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    const titleAm = typeof body.titleAm === 'string' ? body.titleAm.trim() : '';
    if (!titleAm) {
      res.status(400).json({ error: 'እባክዎ የሰነዱን ርዕስ ያስገቡ።' });
      return;
    }

    const scope = body.scope as 'MAIN' | 'SECTOR' | 'FAMILY' | 'COMMITTEE';
    if (!(DOCUMENT_SCOPES as readonly string[]).includes(String(scope))) {
      res.status(400).json({ error: 'የሰነዱ ወሰን ትክክል አይደለም።' });
      return;
    }
    const sectorId =
      scope === 'SECTOR' ? (body.sectorId as CoordinatorSectorId | undefined) : undefined;
    const committeeId =
      scope === 'COMMITTEE' ? (body.committeeId as NewsCommitteeId | undefined) : undefined;
    const familyId =
      scope === 'FAMILY' && body.familyId
        ? (Number(body.familyId) as FamilyId)
        : undefined;

    if (
      (scope === 'SECTOR' && !['politics', 'organization', 'finance'].includes(String(sectorId))) ||
      (scope === 'COMMITTEE' &&
        !['politics_news', 'organization_news', 'finance_news'].includes(String(committeeId))) ||
      (scope === 'FAMILY' && ![1, 2, 3, 4].includes(Number(familyId)))
    ) {
      res.status(400).json({ error: 'የሰነዱ ወሰን መለያ ትክክል አይደለም።' });
      return;
    }

    // Authorization check by scope
    if (!isSupervisorRole(acc)) {
      if (scope === 'MAIN') {
        res.status(403).json({ error: 'ዋና ሕብረት ሰነዶችን መጫን የሚችሉት ሰብሳቢዎች ብቻ ናቸው።' });
        return;
      }
      if (scope === 'SECTOR' && !canManageSector(acc, sectorId!)) {
        res.status(403).json({ error: 'ለዚህ ዘርፍ ሰነድ የመጫን ፈቃድ የለዎትም።' });
        return;
      }
      if (scope === 'COMMITTEE' && !canAccessCommittee(acc, committeeId!)) {
        res.status(403).json({ error: 'ለዚህ የዜና ኮሚቴ ሰነድ የመጫን ፈቃድ የለዎትም።' });
        return;
      }
      if (scope === 'FAMILY' && !canManageFamily(acc, familyId!)) {
        res.status(403).json({ error: 'ለዚህ ቤተሰብ ሰነድ የመጫን ፈቃድ የለዎትም።' });
        return;
      }
    }

    const supervisor = isSupervisorRole(acc);
    const todayDate = getTodayIso();
    const fileUrl = isSafePortalUrl(body.fileUrl, { allowDataPdf: true })
      ? body.fileUrl.trim()
      : undefined;
    const docsDb = await ensureStoreReady();
    if (!canReferencePortalFile(docsDb, fileUrl, acc)) {
      res.status(403).json({ error: 'የሌላ አባል የግል ፋይልን መጠቀም አይችሉም።' });
      return;
    }
    const doc = await mutateDatabase((db) => {
      const generatedCode =
        typeof body.docCode === 'string' && body.docCode.trim()
          ? body.docCode.trim()
          : `ወ12/ጽሕ/${String(db.documents.length + 1).padStart(3, '0')}/2018`;
      const created = {
        id: `doc_${Date.now()}`,
        docCode: generatedCode,
        titleAm,
        category: (body.category as PortalDatabase['documents'][number]['category']) || 'ሪፖርቶች',
        scope,
        sectorId,
        committeeId,
        familyId,
        date: todayDate,
        submittedBy: acc.fullNameAm,
        summaryAm:
          typeof body.summaryAm === 'string' && body.summaryAm.trim()
            ? body.summaryAm.trim()
            : titleAm,
        fileUrl,
        fileName: typeof body.fileName === 'string' ? body.fileName : undefined,
        status: (supervisor ? 'APPROVED' : 'PENDING') as 'APPROVED' | 'PENDING',
        isPublic: supervisor ? Boolean(body.isPublic) : false,
        approvedBy: supervisor ? acc.fullNameAm : undefined,
        approvedDate: supervisor ? todayDate : undefined,
      };
      db.documents.unshift(created);
      return created;
    });

    res.status(201).json({ document: doc });
  }
);

portalRoutes.patch(
  '/documents/:id/approve',
  requireSupervisor,
  async (req: AuthenticatedRequest, res) => {
    const id = String(req.params.id || '');
    const todayDate = getTodayIso();
    const updated = await mutateDatabase((db) => {
      const target = db.documents.find((d) => d.id === id);
      if (!target) return null;
      target.status = 'APPROVED';
      target.approvedBy = req.account!.fullNameAm;
      target.approvedDate = todayDate;
      return target;
    });
    if (!updated) {
      res.status(404).json({ error: 'ሰነዱ አልተገኘም።' });
      return;
    }
    res.json({ document: updated });
  }
);

portalRoutes.patch(
  '/documents/:id/public',
  requireSupervisor,
  async (req: AuthenticatedRequest, res) => {
    const id = String(req.params.id || '');
    const isPublic = Boolean(req.body?.isPublic);
    const result = await mutateDatabase((db) => {
      const target = db.documents.find((d) => d.id === id);
      if (!target) return { ok: false as const, status: 404, error: 'ሰነዱ አልተገኘም።' };
      if (isPublic && target.status !== 'APPROVED') {
        target.status = 'APPROVED';
        target.approvedBy = req.account!.fullNameAm;
        target.approvedDate = getTodayIso();
      }
      target.isPublic = isPublic;
      return { ok: true as const, document: target };
    });
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({ document: result.document });
  }
);

portalRoutes.delete(
  '/documents/:id',
  requireAuth,
  async (req: AuthenticatedRequest, res) => {
    const acc = req.account!;
    const id = String(req.params.id || '');
    const result = await mutateDatabase((db) => {
      const idx = db.documents.findIndex((d) => d.id === id);
      if (idx === -1) return { ok: false as const, status: 404, error: 'ሰነዱ አልተገኘም።' };
      const target = db.documents[idx];
      const allowed =
        isSupervisorRole(acc) ||
        (target.scope === 'SECTOR' && target.sectorId && canManageSector(acc, target.sectorId)) ||
        (target.scope === 'COMMITTEE' &&
          target.committeeId &&
          canAccessCommittee(acc, target.committeeId)) ||
        (target.scope === 'FAMILY' && target.familyId && canManageFamily(acc, target.familyId));
      if (!allowed) {
        return { ok: false as const, status: 403, error: 'ይህን ሰነድ የማሰር ፈቃድ የለዎትም።' };
      }
      db.documents.splice(idx, 1);

      // Best-effort cleanup for a locally uploaded file when no other record references it.
      const fileUrl = typeof target.fileUrl === 'string' ? target.fileUrl : '';
      const fileId = fileUrl.startsWith('/api/files/') ? fileUrl.split('/').pop() || '' : '';
      const deletedFileStoredNames: string[] = [];
      const deletedFileIds: string[] = [];
      if (fileId) {
        const stillReferenced =
          db.documents.some((d) => d.fileUrl === fileUrl) ||
          db.newsPosts.some((p) => p.imageUrl === fileUrl) ||
          (db.familyMeetingMinutes || []).some((m) => m.fileUrl === fileUrl) ||
          (db.experienceMedia || []).some((m) => m.url === fileUrl) ||
          db.accounts.some((a) => a.avatarUrl === fileUrl);
        if (!stillReferenced) {
          const fileIdx = (db.files || []).findIndex((f) => f.id === fileId);
          if (fileIdx !== -1) {
            const [meta] = db.files.splice(fileIdx, 1);
            deletedFileStoredNames.push(meta.storedName);
            deletedFileIds.push(fileId);
          }
        }
      }

      return { ok: true as const, deletedFileStoredNames, deletedFileIds };
    });
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    await Promise.all(
      result.deletedFileIds.map((id, idx) =>
        deletePortalFile(id, result.deletedFileStoredNames[idx]).catch((err) =>
          console.warn('[portal] failed to delete document blob', err)
        )
      )
    );
    res.json({ ok: true });
  }
);

// ============================================================================
// Sector Tasks & News Committee Notes
// ============================================================================
portalRoutes.post(
  '/sector-tasks',
  requireAuth,
  async (req: AuthenticatedRequest, res) => {
    const acc = req.account!;
    const body = (req.body ?? {}) as Record<string, unknown>;
    const sectorId = body.sectorId as CoordinatorSectorId;
    if (!canManageSector(acc, sectorId)) {
      res.status(403).json({ error: 'ለዚህ ዘርፍ ተግባር የመመዝገብ ፈቃድ የለዎትም።' });
      return;
    }
    const titleAm = typeof body.titleAm === 'string' ? body.titleAm.trim() : '';
    if (!titleAm) {
      res.status(400).json({ error: 'እባክዎ የተግባሩን ርዕስ ያስገቡ።' });
      return;
    }
    const task = {
      id: `st_${Date.now()}`,
      sectorId,
      titleAm,
      descriptionAm:
        typeof body.descriptionAm === 'string' && body.descriptionAm.trim()
          ? body.descriptionAm.trim()
          : titleAm,
      dueDate:
        typeof body.dueDate === 'string' && body.dueDate.trim()
          ? body.dueDate.trim()
          : getTodayIso(),
      assignedToAm: acc.fullNameAm,
      status: 'በመጠባበቅ ላይ' as const,
    };
    await mutateDatabase((db) => {
      db.sectorTasks.unshift(task as any);
    });
    res.status(201).json({ task });
  }
);

portalRoutes.patch(
  '/sector-tasks/:id',
  requireAuth,
  async (req: AuthenticatedRequest, res) => {
    const acc = req.account!;
    const id = String(req.params.id || '');
    const status = req.body?.status;
    if (!['በመጠባበቅ ላይ', 'በሂደት ላይ', 'ተጠናቋል'].includes(String(status))) {
      res.status(400).json({ error: 'የሁኔታው ምርጫ ትክክል አይደለም።' });
      return;
    }
    const result = await mutateDatabase((db) => {
      const target = db.sectorTasks.find((t) => t.id === id);
      if (!target) return { ok: false as const, status: 404, error: 'ተግባሩ አልተገኘም።' };
      if (!canManageSector(acc, target.sectorId)) {
        return { ok: false as const, status: 403, error: 'ፈቃድ የለዎትም።' };
      }
      target.status = status;
      return { ok: true as const, task: target };
    });
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({ task: result.task });
  }
);

portalRoutes.post(
  '/committee-notes',
  requireAuth,
  async (req: AuthenticatedRequest, res) => {
    const acc = req.account!;
    const body = (req.body ?? {}) as Record<string, unknown>;
    const committeeId = body.committeeId as NewsCommitteeId;
    if (!canAccessCommittee(acc, committeeId)) {
      res.status(403).json({
        error: 'ለዚህ የዜና ኮሚቴ ጽሑፍ የመመዝገብ ፈቃድ የለዎትም።',
      });
      return;
    }
    const titleAm = typeof body.titleAm === 'string' ? body.titleAm.trim() : '';
    const contentAm =
      typeof body.contentAm === 'string' ? body.contentAm.trim() : '';
    if (!titleAm || !contentAm) {
      res.status(400).json({ error: 'እባክዎ ርዕስ እና ዝርዝር ጽሑፍ ያስገቡ።' });
      return;
    }

    const note = {
      id: `cn_${Date.now()}`,
      committeeId,
      titleAm,
      contentAm,
      authorId: acc.id,
      authorName: acc.fullNameAm,
      status: (isSupervisorRole(acc) ? 'የጸደቀ' : 'ለማጽደቅ የተላከ') as
        | 'ረቂቅ'
        | 'ለማጽደቅ የተላከ'
        | 'የጸደቀ',
      createdAt: getTodayIso(),
    };
    await mutateDatabase((db) => {
      db.committeeNotes.unshift(note as any);
    });
    res.status(201).json({ note });
  }
);

portalRoutes.patch(
  '/committee-notes/:id',
  requireAuth,
  async (req: AuthenticatedRequest, res) => {
    const acc = req.account!;
    const id = String(req.params.id || '');
    const status = req.body?.status;
    if (!['ረቂቅ', 'ለማጽደቅ የተላከ', 'የጸደቀ'].includes(String(status))) {
      res.status(400).json({ error: 'ሁኔታው ትክክል አይደለም።' });
      return;
    }
    const result = await mutateDatabase((db) => {
      const target = db.committeeNotes.find((n) => n.id === id);
      if (!target) return { ok: false as const, status: 404, error: 'ጽሑፉ አልተገኘም።' };
      if (!canAccessCommittee(acc, target.committeeId)) {
        return { ok: false as const, status: 403, error: 'ፈቃድ የለዎትም።' };
      }
      if (
        status === 'የጸደቀ' &&
        !isSupervisorRole(acc) &&
        acc.role !== 'COORDINATOR'
      ) {
        return {
          ok: false as const,
          status: 403,
          error: 'ጽሑፉን ማጽደቅ የሚችሉት የዘርፍ አስተባባሪ ወይም የሕብረቱ ሰብሳቢዎች ብቻ ናቸው።',
        };
      }
      target.status = status;
      return { ok: true as const, note: target };
    });
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({ note: result.note });
  }
);

portalRoutes.delete(
  '/committee-notes/:id',
  requireAuth,
  async (req: AuthenticatedRequest, res) => {
    const acc = req.account!;
    const id = String(req.params.id || '');
    const result = await mutateDatabase((db) => {
      const idx = db.committeeNotes.findIndex((n) => n.id === id);
      if (idx === -1) return { ok: false as const, status: 404, error: 'አልተገኘም።' };
      if (!canAccessCommittee(acc, db.committeeNotes[idx].committeeId)) {
        return { ok: false as const, status: 403, error: 'ፈቃድ የለዎትም።' };
      }
      db.committeeNotes.splice(idx, 1);
      return { ok: true as const };
    });
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({ ok: true });
  }
);

// ============================================================================
// Finance Sector: Committees Registry (ኮሚቴዎች)
// ============================================================================
function canManageFinanceCommittees(acc: ServerAccountRecord): boolean {
  return (
    isSupervisorRole(acc) ||
    (acc.role === 'COORDINATOR' && acc.sectorId === 'finance')
  );
}

portalRoutes.post(
  '/committees',
  requireAuth,
  async (req: AuthenticatedRequest, res) => {
    const acc = req.account!;
    if (!canManageFinanceCommittees(acc)) {
      res.status(403).json({
        error: 'የኮሚቴዎችን መዝገብ ማስተዳደር የሚችሉት የፋይናንስ ዘርፍ ኃላፊ እና የሕብረቱ ሰብሳቢዎች ናቸው።',
      });
      return;
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    const committeeNameAm =
      typeof body.committeeNameAm === 'string' ? body.committeeNameAm.trim() : '';
    if (!committeeNameAm) {
      res.status(400).json({ error: 'እባክዎ የኮሚቴውን ስም ያስገቡ።' });
      return;
    }
    const membersRaw = Array.isArray(body.members) ? body.members : [];
    const members: CommitteeMemberEntry[] = membersRaw
      .map((m, idx) => {
        const entry = (m ?? {}) as Record<string, unknown>;
        return {
          id:
            typeof entry.id === 'string' && entry.id
              ? entry.id
              : `cm_${Date.now()}_${idx}`,
          fullNameAm: String(entry.fullNameAm ?? '').trim(),
          roleAm: String(entry.roleAm ?? 'አባል').trim() || 'አባል',
          phone: String(entry.phone ?? '-').trim() || '-',
        };
      })
      .filter((m) => m.fullNameAm.length > 0);

    const item: CommitteeRegistryItem = {
      id: `com_${Date.now()}`,
      committeeNameAm,
      purposeAm:
        typeof body.purposeAm === 'string' ? body.purposeAm.trim() : '',
      members,
      notesAm: typeof body.notesAm === 'string' ? body.notesAm.trim() : '',
      updatedAt: getTodayIso(),
      recordedBy: acc.fullNameAm,
    };

    await mutateDatabase((db) => {
      db.committees.unshift(item);
    });
    res.status(201).json({ committee: item });
  }
);

portalRoutes.patch(
  '/committees/:id',
  requireAuth,
  async (req: AuthenticatedRequest, res) => {
    const acc = req.account!;
    if (!canManageFinanceCommittees(acc)) {
      res.status(403).json({ error: 'ፈቃድ የለዎትም።' });
      return;
    }
    const id = String(req.params.id || '');
    const body = (req.body ?? {}) as Record<string, unknown>;

    const updated = await mutateDatabase((db) => {
      const target = db.committees.find((c) => c.id === id);
      if (!target) return null;
      if (typeof body.committeeNameAm === 'string' && body.committeeNameAm.trim()) {
        target.committeeNameAm = body.committeeNameAm.trim();
      }
      if (typeof body.purposeAm === 'string') {
        target.purposeAm = body.purposeAm.trim();
      }
      if (typeof body.notesAm === 'string') {
        target.notesAm = body.notesAm.trim();
      }
      if (Array.isArray(body.members)) {
        target.members = body.members
          .map((m, idx) => {
            const entry = (m ?? {}) as Record<string, unknown>;
            return {
              id:
                typeof entry.id === 'string' && entry.id
                  ? entry.id
                  : `cm_${Date.now()}_${idx}`,
              fullNameAm: String(entry.fullNameAm ?? '').trim(),
              roleAm: String(entry.roleAm ?? 'አባል').trim() || 'አባል',
              phone: String(entry.phone ?? '-').trim() || '-',
            };
          })
          .filter((m) => m.fullNameAm.length > 0);
      }
      target.updatedAt = getTodayIso();
      return target;
    });

    if (!updated) {
      res.status(404).json({ error: 'ኮሚቴው አልተገኘም።' });
      return;
    }
    res.json({ committee: updated });
  }
);

portalRoutes.delete(
  '/committees/:id',
  requireAuth,
  async (req: AuthenticatedRequest, res) => {
    const acc = req.account!;
    if (!canManageFinanceCommittees(acc)) {
      res.status(403).json({ error: 'ፈቃድ የለዎትም።' });
      return;
    }
    const id = String(req.params.id || '');
    await mutateDatabase((db) => {
      db.committees = db.committees.filter((c) => c.id !== id);
    });
    res.json({ ok: true });
  }
);

// ============================================================================
// Organization Official Forms (ቅጽ 1 – ቅጽ 8)
// ============================================================================
function canManageOrgForms(acc: ServerAccountRecord): boolean {
  return (
    isSupervisorRole(acc) ||
    (acc.role === 'COORDINATOR' && acc.sectorId === 'organization')
  );
}

portalRoutes.post(
  '/forms/:formKey',
  requireAuth,
  async (req: AuthenticatedRequest, res) => {
    const acc = req.account!;
    if (!canManageOrgForms(acc)) {
      res.status(403).json({
        error: 'ኦፊሴላዊ ቅጾችን መመዝገብ የሚችሉት የአደረጃጀት ዘርፍ ኃላፊ እና የሕብረቱ ሰብሳቢዎች ናቸው።',
      });
      return;
    }
    const formKey = String(req.params.formKey || '');
    if (!isValidFormKey(formKey)) {
      res.status(400).json({ error: 'የቅጽ ቁጥር ትክክል አይደለም።' });
      return;
    }
    const cleanFields = sanitizeFormRowFields(req.body?.row ?? req.body);
    if (!cleanFields) {
      res.status(400).json({ error: 'የቅጹ መረጃ ትክክል አይደለም።' });
      return;
    }
    const supervisor = isSupervisorRole(acc);
    const todayDate = getTodayIso();
    const newRow = {
      ...cleanFields,
      id: `${formKey}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      rowStatus: supervisor ? 'APPROVED' : 'PENDING',
      ...(supervisor
        ? { approvedBy: acc.fullNameAm, approvedDate: todayDate }
        : {}),
    };
    await mutateDatabase((db) => {
      db.forms[formKey].push(newRow);
    });
    res.status(201).json({ row: newRow });
  }
);

portalRoutes.post(
  '/forms/:formKey/bulk',
  requireAuth,
  async (req: AuthenticatedRequest, res) => {
    const acc = req.account!;
    if (!canManageOrgForms(acc)) {
      res.status(403).json({
        error: 'ኦፊሴላዊ ቅጾችን መመዝገብ የሚችሉት የአደረጃጀት ዘርፍ ኃላፊ እና የሕብረቱ ሰብሳቢዎች ናቸው።',
      });
      return;
    }
    const formKey = String(req.params.formKey || '');
    if (!isValidFormKey(formKey)) {
      res.status(400).json({ error: 'የቅጽ ቁጥር ትክክል አይደለም።' });
      return;
    }
    const rowsRaw: unknown[] = Array.isArray(req.body?.rows)
      ? (req.body.rows as unknown[])
      : [];
    if (rowsRaw.length === 0 || rowsRaw.length > 500) {
      res.status(400).json({
        error: 'ከ1 እስከ 500 ረድፎች ብቻ በአንድ ጊዜ ማስገባት ይቻላል።',
      });
      return;
    }

    const supervisor = isSupervisorRole(acc);
    const todayDate = getTodayIso();
    const createdRows: Array<Record<string, unknown>> = [];
    for (let idx = 0; idx < rowsRaw.length; idx++) {
      const cleanFields = sanitizeFormRowFields(rowsRaw[idx]);
      if (!cleanFields) {
        res.status(400).json({ error: 'የቅጹ መረጃ ትክክል አይደለም።' });
        return;
      }
      createdRows.push({
        ...cleanFields,
        id: `${formKey}_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
        rowStatus: supervisor ? 'APPROVED' : 'PENDING',
        ...(supervisor
          ? { approvedBy: acc.fullNameAm, approvedDate: todayDate }
          : {}),
      });
    }

    await mutateDatabase((db) => {
      db.forms[formKey].push(...createdRows);
    });
    res.status(201).json({ rows: createdRows, count: createdRows.length });
  }
);

portalRoutes.patch(
  '/forms/:formKey/approve',
  requireSupervisor,
  async (req: AuthenticatedRequest, res) => {
    const acc = req.account!;
    const formKey = String(req.params.formKey || '');
    if (!isValidFormKey(formKey)) {
      res.status(400).json({ error: 'የቅጽ ቁጥር ትክክል አይደለም።' });
      return;
    }
    const approved = req.body?.approved !== false;
    const approveAllRows = req.body?.approveAllRows !== false;
    const todayDate = getTodayIso();

    const approval = await mutateDatabase((db) => {
      if (!db.formApprovals) db.formApprovals = {};
      const next = approved
        ? {
            approved: true,
            approvedBy: acc.fullNameAm,
            approvedDate: todayDate,
          }
        : { approved: false };
      db.formApprovals[formKey] = next;

      if (approved && approveAllRows) {
        db.forms[formKey] = db.forms[formKey].map((r) => ({
          ...r,
          rowStatus: 'APPROVED',
          approvedBy: acc.fullNameAm,
          approvedDate: todayDate,
        }));
      }
      return next;
    });

    res.json({ approval });
  }
);

portalRoutes.patch(
  '/forms/:formKey/batch-approve',
  requireSupervisor,
  async (req: AuthenticatedRequest, res) => {
    const acc = req.account!;
    const formKey = String(req.params.formKey || '');
    if (!isValidFormKey(formKey)) {
      res.status(400).json({ error: 'የቅጽ ቁጥር ትክክል አይደለም።' });
      return;
    }
    const rowIds = Array.isArray(req.body?.rowIds)
      ? req.body.rowIds.map(String)
      : [];
    if (rowIds.length === 0) {
      res.status(400).json({ error: 'ቢያንስ አንድ ረድፍ ይምረጡ።' });
      return;
    }
    const idSet = new Set(rowIds);
    const approved = req.body?.approved !== false;
    const todayDate = getTodayIso();

    const updatedCount = await mutateDatabase((db) => {
      let count = 0;
      db.forms[formKey] = db.forms[formKey].map((r) => {
        if (!idSet.has(String(r.id))) return r;
        count += 1;
        return {
          ...r,
          rowStatus: approved ? 'APPROVED' : 'PENDING',
          approvedBy: approved ? acc.fullNameAm : undefined,
          approvedDate: approved ? todayDate : undefined,
        };
      });
      return count;
    });

    res.json({ ok: true, updatedCount });
  }
);

portalRoutes.post(
  '/forms/:formKey/batch-delete',
  requireAuth,
  async (req: AuthenticatedRequest, res) => {
    const acc = req.account!;
    if (!canManageOrgForms(acc)) {
      res.status(403).json({ error: 'ፈቃድ የለዎትም።' });
      return;
    }
    const formKey = String(req.params.formKey || '');
    if (!isValidFormKey(formKey)) {
      res.status(400).json({ error: 'የቅጽ ቁጥር ትክክል አይደለም።' });
      return;
    }
    const rowIds = Array.isArray(req.body?.rowIds)
      ? req.body.rowIds.map(String)
      : [];
    if (rowIds.length === 0) {
      res.status(400).json({ error: 'ቢያንስ አንድ ረድፍ ይምረጡ።' });
      return;
    }
    const idSet = new Set(rowIds);
    await mutateDatabase((db) => {
      db.forms[formKey] = db.forms[formKey].filter(
        (r) => !idSet.has(String(r.id))
      );
    });
    res.json({ ok: true });
  }
);

portalRoutes.patch(
  '/forms/:formKey/:rowId',
  requireAuth,
  async (req: AuthenticatedRequest, res) => {
    const acc = req.account!;
    if (!canManageOrgForms(acc)) {
      res.status(403).json({
        error: 'ኦፊሴላዊ ቅጾችን ማስተካከል የሚችሉት የአደረጃጀት ዘርፍ ኃላፊ እና የሕብረቱ ሰብሳቢዎች ናቸው።',
      });
      return;
    }
    const formKey = String(req.params.formKey || '');
    const rowId = String(req.params.rowId || '');
    if (!isValidFormKey(formKey)) {
      res.status(400).json({ error: 'የቅጽ ቁጥር ትክክል አይደለም።' });
      return;
    }
    const cleanUpdates = sanitizeFormRowFields(req.body?.row ?? req.body);
    if (!cleanUpdates) {
      res.status(400).json({ error: 'የቅጹ መረጃ ትክክል አይደለም።' });
      return;
    }

    const supervisor = isSupervisorRole(acc);
    const todayDate = getTodayIso();

    const updated = await mutateDatabase((db) => {
      const idx = db.forms[formKey].findIndex((r) => String(r.id) === rowId);
      if (idx === -1) return null;
      const prev = db.forms[formKey][idx];
      const nextRow: Record<string, unknown> = {
        ...prev,
        ...cleanUpdates,
        id: prev.id,
        rowStatus: supervisor ? 'APPROVED' : 'PENDING',
        approvedBy: supervisor ? acc.fullNameAm : undefined,
        approvedDate: supervisor ? todayDate : undefined,
      };
      db.forms[formKey][idx] = nextRow;
      return nextRow;
    });

    if (!updated) {
      res.status(404).json({ error: 'የቅጹ ረድፍ አልተገኘም።' });
      return;
    }
    res.json({ row: updated });
  }
);

portalRoutes.patch(
  '/forms/:formKey/:rowId/approve',
  requireSupervisor,
  async (req: AuthenticatedRequest, res) => {
    const acc = req.account!;
    const formKey = String(req.params.formKey || '');
    const rowId = String(req.params.rowId || '');
    if (!isValidFormKey(formKey)) {
      res.status(400).json({ error: 'የቅጽ ቁጥር ትክክል አይደለም።' });
      return;
    }
    const approved = req.body?.approved !== false;
    const todayDate = getTodayIso();

    const updated = await mutateDatabase((db) => {
      const idx = db.forms[formKey].findIndex((r) => String(r.id) === rowId);
      if (idx === -1) return null;
      const prev = db.forms[formKey][idx];
      const nextRow: Record<string, unknown> = {
        ...prev,
        rowStatus: approved ? 'APPROVED' : 'PENDING',
        approvedBy: approved ? acc.fullNameAm : undefined,
        approvedDate: approved ? todayDate : undefined,
      };
      db.forms[formKey][idx] = nextRow;
      return nextRow;
    });

    if (!updated) {
      res.status(404).json({ error: 'የቅጹ ረድፍ አልተገኘም።' });
      return;
    }
    res.json({ row: updated });
  }
);

portalRoutes.delete(
  '/forms/:formKey/:rowId',
  requireAuth,
  async (req: AuthenticatedRequest, res) => {
    const acc = req.account!;
    if (!canManageOrgForms(acc)) {
      res.status(403).json({ error: 'ፈቃድ የለዎትም።' });
      return;
    }
    const formKey = String(req.params.formKey || '');
    const rowId = String(req.params.rowId || '');
    if (!isValidFormKey(formKey)) {
      res.status(400).json({ error: 'የቅጽ ቁጥር ትክክል አይደለም።' });
      return;
    }
    await mutateDatabase((db) => {
      db.forms[formKey] = db.forms[formKey].filter(
        (r) => String(r.id) !== rowId
      );
    });
    res.json({ ok: true });
  }
);


function canReviewFamilyMinutes(acc: ServerAccountRecord){
  return isSupervisorRole(acc) || (acc.role === 'COORDINATOR' && acc.sectorId === 'politics');
}

function canUploadFamilyMinutes(acc: ServerAccountRecord, familyId: number){
  return canManageFamily(acc, familyId as FamilyId);
}

// ============================================================================
// Family Meeting Minutes (የቤተሰብ ውይይት 1-12) - secured records
// ============================================================================
portalRoutes.post(
  '/families/:familyId/meeting-minutes',
  requireAuth,
  async (req: AuthenticatedRequest, res) => {
    const acc = req.account!;
    const familyId = Number(req.params.familyId);
    if (!hasFamilyDiscussions(familyId)) {
      res.status(404).json({ error: 'የዚህ ቤተሰብ የውይይት መዝገብ አይገኝም።' });
      return;
    }
    if (![1,2,3,4].includes(familyId) || !canUploadFamilyMinutes(acc, familyId)) {
      res.status(403).json({ error: 'የዚህ ቤተሰብ የውይይት ቃለ-ጉባኤ የመጫን ፈቃድ የለዎትም።' });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const slot = Number(body.slot);
    const meetingDate = typeof body.meetingDate === 'string' ? body.meetingDate.trim() : '';
    const discussionTopic = typeof body.discussionTopic === 'string' ? body.discussionTopic.trim() : '';
    const attendanceNotes = typeof body.attendanceNotes === 'string' ? body.attendanceNotes.trim() : '';
    const compositionNotes = typeof body.compositionNotes === 'string' ? body.compositionNotes.trim() : '';
    const fileUrl = typeof body.fileUrl === 'string' ? body.fileUrl.trim() : '';
    const sha256 = typeof body.sha256 === 'string' ? body.sha256.trim() : '';

    if (!Number.isInteger(slot) || slot < 1 || slot > 12) {
      res.status(400).json({ error: 'የውይይት ቁጥር ከ1 እስከ 12 መሆን አለበት።' });
      return;
    }
    if (!meetingDate || !discussionTopic) {
      res.status(400).json({ error: 'የቀን እና የውይይት ርዕስ ያስፈልጋሉ።' });
      return;
    }
    if (!fileUrl.startsWith('/api/files/')) {
      res.status(400).json({ error: 'ትክክለኛ የተጫነ ፋይል ያስፈልጋል።' });
      return;
    }
    const fileId = fileUrl.split('/').pop() || '';
    if (!/^file_[A-Za-z0-9-]+$/.test(fileId)) {
      res.status(400).json({ error: 'የፋይል መለያ ትክክል አይደለም።' });
      return;
    }
    if (!sha256 || !/^[a-f0-9]{64}$/i.test(sha256)) {
      res.status(400).json({ error: 'የፋይል ደህንነት ማረጋገጫ (SHA-256) ያስፈልጋል።' });
      return;
    }

    const db = await ensureStoreReady();
    const fileMeta = (db.files || []).find((f) => f.id === fileId);
    if (!fileMeta) {
      res.status(400).json({ error: 'የተጫነው ፋይል አልተገኘም።' });
      return;
    }
    if (fileMeta.uploadedById !== acc.id && !isSupervisorRole(acc)) {
      res.status(403).json({ error: 'የሌላ አባል የግል ፋይልን መጠቀም አይችሉም።' });
      return;
    }
    const fileBuffer = await getPortalFileBuffer(fileId);
    if (!fileBuffer || crypto.createHash('sha256').update(fileBuffer).digest('hex') !== sha256.toLowerCase()) {
      res.status(400).json({ error: 'የፋይል ደህንነት ማረጋገጫ (SHA-256) አይዛመድም።' });
      return;
    }
    const existing = (db.familyMeetingMinutes || []).find((m) => m.familyId === familyId && m.slot === slot);
    if (existing) {
      // Self-heal broken slot: if the referenced file blob is missing, allow replacing it.
      const existingFileId = String(existing.fileUrl || '').startsWith('/api/files/')
        ? String(existing.fileUrl).split('/').pop() || ''
        : '';
      let existingBlobMissing = false;
      if (existingFileId) {
        try {
          const buf = await getPortalFileBuffer(existingFileId);
          existingBlobMissing = !buf;
        } catch {
          existingBlobMissing = true;
        }
      } else {
        existingBlobMissing = true;
      }

      if (!existingBlobMissing) {
        if (existing.isSecured || existing.status === 'secured') {
          res.status(409).json({ error: 'ይህ የውይይት ቦታ ቀድሞ ተመዝግቧል። የተጠበቀ መዝገብ መተካት አይቻልም።' });
          return;
        }
        res.status(409).json({ error: 'ይህ የውይይት ቦታ ቀድሞ ተመዝግቧል። እባክዎ ያለውን መዝገብ ይሰርዙ ወይም ይቀይሩ።' });
        return;
      }

      // Missing blob = broken record. Remove it so the slot can be re-uploaded cleanly.
      try {
        await mutateDatabase((db2) => {
          if (!db2.familyMeetingMinutes) db2.familyMeetingMinutes = [];
          const idx = db2.familyMeetingMinutes.findIndex((m) => m.familyId === familyId && m.slot === slot);
          if (idx < 0) return;
          db2.familyMeetingMinutes.splice(idx, 1);
        });
      } catch {
        // continue; commit-time duplicate check below is authoritative
      }
    }

    const now = new Date().toISOString();
    const record = {
      id: `fmm_${familyId}_${slot}_${Date.now()}`,
      familyId,
      slot,
      meetingDate,
      discussionTopic,
      attendanceNotes,
      compositionNotes,
      fileUrl,
      // Trust the stored upload metadata rather than client-supplied values.
      fileName: safeDisplayFileName(fileMeta.originalName),
      fileMimeType: fileMeta.mimeType,
      fileSizeBytes: fileMeta.sizeBytes,
      sha256: sha256.toLowerCase(),
      uploadedById: acc.id,
      uploadedByName: acc.fullNameAm,
      uploadedByRole: acc.role,
      uploadedAt: now,
      isSecured: false,
      status: 'draft',
    };

    try {
      await mutateDatabase((db2) => {
        if (!db2.familyMeetingMinutes) db2.familyMeetingMinutes = [];
        const dup = db2.familyMeetingMinutes.find((m) => m.familyId === familyId && m.slot === slot);
        if (dup) throw new Error('DUPLICATE_SLOT');
        // Re-validate file exists at commit time
        const f = (db2.files || []).find((x) => x.id === fileId);
        if (!f) throw new Error('FILE_MISSING');
        db2.familyMeetingMinutes.push(record as any);
      });
      res.status(201).json({ record });
    } catch (err: any) {
      if (err?.message === 'DUPLICATE_SLOT') {
        res.status(409).json({ error: 'ይህ የውይይት ቦታ ቀድሞ ተመዝግቧል።' });
        return;
      }
      if (err?.message === 'FILE_MISSING') {
        res.status(400).json({ error: 'የተጫነው ፋይል አልተገኘም።' });
        return;
      }
      res.status(500).json({ error: 'የውይይት መዝገቡን ማስቀመጥ አልተቻለም።' });
    }
  }
);

portalRoutes.patch(
  '/families/:familyId/meeting-minutes/:id/review',
  requireAuth,
  async (req: AuthenticatedRequest, res) => {
    const acc = req.account!;
    const familyId = Number(req.params.familyId);
    const id = String(req.params.id || '');
    if (!hasFamilyDiscussions(familyId)) {
      res.status(404).json({ error: 'የዚህ ቤተሰብ የውይይት መዝገብ አይገኝም።' });
      return;
    }
    if (![1,2,3,4].includes(familyId)) {
      res.status(400).json({ error: 'የቤተሰብ መለያ ትክክል አይደለም።' });
      return;
    }
    if (!canReviewFamilyMinutes(acc)) {
      res.status(403).json({ error: 'ይህን ቃለ-ጉባኤ ለመገምገም/ለመቆለፍ ፈቃድ የለዎትም።' });
      return;
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    const secure = body.secure === true;
    try {
      let updated = null;
      await mutateDatabase((db) => {
        if (!db.familyMeetingMinutes) db.familyMeetingMinutes = [];
        const rec = db.familyMeetingMinutes.find((m) => m.id === id && m.familyId === familyId);
        if (!rec) throw new Error('NOT_FOUND');
        if (secure) {
          // Lock: only allow locking if not already secured
          if (rec.isSecured || rec.status === 'secured') throw new Error('ALREADY_SECURED');
          rec.isSecured = true;
          rec.status = 'secured';
        } else {
          // Unlock: always allow unlocking; reset status to draft
          rec.isSecured = false;
          rec.status = 'draft' as const;
        }
        rec.reviewedById = acc.id;
        rec.reviewedByName = acc.fullNameAm;
        rec.reviewedByRole = acc.role;
        rec.reviewedAt = new Date().toISOString();
        updated = { ...rec };
      });
      res.json({ record: updated });
    } catch (err: any) {
      if (err?.message === 'NOT_FOUND') return res.status(404).json({ error: 'ቃለ-ጉባኤ አልተገኘም።' });
      if (err?.message === 'ALREADY_SECURED') return res.status(409).json({ error: 'ቃለ-ጉባኤ ቀድሞውኑ ተቆልፏል።' });
      return res.status(500).json({ error: 'ቃለ-ጉባኤን ማዘመን አልተቻለም።' });
    }
  }
);

portalRoutes.delete(
  '/families/:familyId/meeting-minutes/:id',
  requireAuth,
  async (req: AuthenticatedRequest, res) => {
    const acc = req.account!;
    const familyId = Number(req.params.familyId);
    const id = String(req.params.id || '');
    if (!hasFamilyDiscussions(familyId)) {
      res.status(404).json({ error: 'የዚህ ቤተሰብ የውይይት መዝገብ አይገኝም።' });
      return;
    }
    if (![1,2,3,4].includes(familyId) || !(canUploadFamilyMinutes(acc, familyId) || canReviewFamilyMinutes(acc))) {
      res.status(403).json({ error: 'የዚህን የቤተሰብ ውይይት ለመሰረዝ ፈቃድ የለዎትም።' });
      return;
    }
    try {
      let deletedFileUrl = '';
      await mutateDatabase((db) => {
        if (!db.familyMeetingMinutes) db.familyMeetingMinutes = [];
        const idx = db.familyMeetingMinutes.findIndex((m) => m.id === id && m.familyId === familyId);
        if (idx < 0) throw new Error('NOT_FOUND');
        const rec = db.familyMeetingMinutes[idx];
        // Allow deletion only if the minute is NOT secured/locked
        if (rec.isSecured || rec.status === 'secured') throw new Error('ተቆልፎ ወደ ዘርፍ የገባ ቃለ-ጉባኤ መሰረዝ አይቻልም።');
        deletedFileUrl = rec.fileUrl || '';
        db.familyMeetingMinutes.splice(idx, 1);
      });

      // best-effort cleanup of the uploaded file blob if no other record references it
      if (deletedFileUrl && deletedFileUrl.startsWith('/api/files/')) {
        const fileId = deletedFileUrl.replace('/api/files/', '').trim();
        try {
          const latest = await ensureStoreReady();
          const stillUsed =
            latest.documents.some((d) => d.fileUrl === deletedFileUrl) ||
            latest.newsPosts.some((p) => p.imageUrl === deletedFileUrl) ||
            (latest.familyMeetingMinutes || []).some((m) => m.fileUrl === deletedFileUrl) ||
            latest.experienceMedia.some((m) => m.url === deletedFileUrl) ||
            latest.accounts.some((a) => a.avatarUrl === deletedFileUrl);
          if (!stillUsed && fileId) {
            const meta = latest.files.find((f) => f.id === fileId);
            await deletePortalFile(fileId, meta?.storedName);
            await mutateDatabase((db) => { db.files = db.files.filter((f) => f.id !== fileId); });
          }
        } catch (e) {
          console.warn('[portal] minute file cleanup failed', e);
        }
      }

      res.json({ ok: true });
    } catch (err: any) {
      if (err?.message === 'NOT_FOUND') return res.status(404).json({ error: 'ቃለ-ጉባኤ አልተገኘም።' });
      if (err?.message === 'ተቆልፎ ወደ ዘርፍ የገባ ቃለ-ጉባኤ መሰረዝ አይቻልም።') return res.status(409).json({ error: 'ተቆልፎ ወደ ዘርፍ የገባ ቃለ-ጉባኤ መሰረዝ አይቻልም።' });
      return res.status(500).json({ error: 'ቃለ-ጉባኤን መሰረዝ አልተቻለም።' });
    }
  }
);

// ============================================================================
// Families (Members & Activities — Strictly Isolated Per Family)
// ============================================================================
portalRoutes.post(
  '/families/:familyId/members',
  requireAuth,
  async (req: AuthenticatedRequest, res) => {
    const acc = req.account!;
    const familyId = Number(req.params.familyId) as FamilyId;
    if (![1, 2, 3, 4].includes(familyId) || !canManageFamily(acc, familyId)) {
      res.status(403).json({ error: 'ለዚህ ቤተሰብ አባል የመጨመር ፈቃድ የለዎትም።' });
      return;
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    const nameAm = typeof body.nameAm === 'string' ? body.nameAm.trim() : '';
    if (!nameAm) {
      res.status(400).json({ error: 'እባክዎ የአባሉን ሙሉ ስም ያስገቡ።' });
      return;
    }

    const rawContribution = Number(body.monthlyContributionBirr);
    const monthlyContributionBirr =
      body.monthlyContributionBirr === undefined ||
      body.monthlyContributionBirr === '' ||
      !Number.isFinite(rawContribution)
        ? 54.28
        : Math.max(0, Math.round(rawContribution * 100) / 100);
    const supervisor = isSupervisorRole(acc);
    const todayDate = getTodayIso();

    const member = await mutateDatabase((db) => {
      const famCount =
        db.members.filter((m) => Number(m.familyId) === familyId).length + 1;
      const newId = `mem_${Date.now()}`;
      const newMember = {
        id: newId,
        memberCode: `ወ12-F${familyId}-${String(famCount).padStart(3, '0')}`,
        nameEn: nameAm,
        nameAm,
        email: '',
        phone: typeof body.phone === 'string' && body.phone.trim() ? body.phone.trim() : '-',
        role: 'MEMBER',
        familyId,
        sector: 'Organization',
        occupationEn:
          typeof body.orgResponsibilityAm === 'string' && body.orgResponsibilityAm.trim()
            ? body.orgResponsibilityAm.trim()
            : 'አባል',
        occupationAm:
          typeof body.orgResponsibilityAm === 'string' && body.orgResponsibilityAm.trim()
            ? body.orgResponsibilityAm.trim()
            : 'አባል',
        joinedDate: `${String(body.joinedYear || '2018').trim()}-01-01`,
        monthlyContributionBirr,
        status: 'Active',
        stewardStatus: 'NONE',
        gender: body.gender === 'ሴ' ? 'ሴ' : 'ወ',
        ethnicityAm:
          typeof body.ethnicityAm === 'string' && body.ethnicityAm.trim()
            ? body.ethnicityAm.trim()
            : '-',
        orgResponsibilityAm:
          typeof body.orgResponsibilityAm === 'string' && body.orgResponsibilityAm.trim()
            ? body.orgResponsibilityAm.trim()
            : 'አባል',
        isForm5UnionMember: false,
      };
      db.members.push(newMember);
      const famName =
        HIBRET_FAMILIES_META.find((f) => f.id === familyId)?.nameAm ?? 'ሕዳሴ ቤተሰብ';
      const membershipYear = String(body.joinedYear || '2018').trim();
      const rowApproval = supervisor
        ? {
            rowStatus: 'APPROVED',
            approvedBy: acc.fullNameAm,
            approvedDate: todayDate,
          }
        : { rowStatus: 'PENDING' };
      db.forms.form4.push({
        id: `f4_${newId}`,
        index: String(db.forms.form4.length + 1),
        name: newMember.nameAm,
        fatherName: '',
        grandfatherName: '',
        phone: newMember.phone,
        gender: newMember.gender,
        ethnicity: newMember.ethnicityAm,
        educationLevel: '-',
        educationType: '-',
        workplace: '-',
        responsibility: newMember.orgResponsibilityAm,
        salary: '-',
        partyFeeBirr: String(newMember.monthlyContributionBirr),
        partyFeePercent: '-',
        membershipYear,
        ...rowApproval,
      });
      db.forms.form6.push({
        id: `f6_${newId}`,
        fullName: newMember.nameAm,
        familyName: famName,
        gender: newMember.gender,
        ethnicity: newMember.ethnicityAm,
        membershipYear,
        memberStatus: 'ሙሉ አባል',
        orgResponsibility: newMember.orgResponsibilityAm,
        paymentDisplay: `${newMember.monthlyContributionBirr} ብር / ወር`,
        phone: newMember.phone,
        ...rowApproval,
      });
      return newMember;
    });

    res.status(201).json({ member });
  }
);

portalRoutes.patch(
  '/members/:id',
  requireAuth,
  async (req: AuthenticatedRequest, res) => {
    const acc = req.account!;
    const id = String(req.params.id || '');
    const body = (req.body ?? {}) as Record<string, unknown>;
    const result = await mutateDatabase((db) => {
      const target = db.members.find((m) => String(m.id) === id);
      if (!target) return { ok: false as const, status: 404, error: 'አባሉ አልተገኘም።' };
      const famId = Number(target.familyId) as FamilyId;
      if (!canManageFamily(acc, famId)) {
        return { ok: false as const, status: 403, error: 'ፈቃድ የለዎትም።' };
      }
      if (typeof body.nameAm === 'string' && body.nameAm.trim()) {
        target.nameAm = body.nameAm.trim();
      }
      if (typeof body.phone === 'string') {
        target.phone = body.phone.trim() || '-';
      }
      if (typeof body.orgResponsibilityAm === 'string') {
        target.orgResponsibilityAm = body.orgResponsibilityAm.trim() || 'አባል';
        target.occupationAm = target.orgResponsibilityAm;
      }
      if (body.monthlyContributionBirr !== undefined) {
        const parsed = Number(body.monthlyContributionBirr);
        if (!Number.isFinite(parsed) || parsed < 0) {
          return {
            ok: false as const,
            status: 400,
            error: 'ወርሃዊ መዋጮ ከዜሮ ያነሰ መሆን አይችልም።',
          };
        }
        target.monthlyContributionBirr = Math.round(parsed * 100) / 100;
      }

      const f4 = db.forms.form4.find((r) => String(r.id) === `f4_${id}`);
      if (f4) {
        f4.name = target.nameAm;
        f4.responsibility = target.orgResponsibilityAm;
        f4.phone = target.phone;
        const payment = deriveForm4Payment(
          String(f4.salary ?? ''),
          String(target.monthlyContributionBirr)
        );
        f4.partyFeeBirr = payment.partyFeeBirr;
        f4.partyFeePercent = payment.partyFeePercent;
      }
      const f6 = db.forms.form6.find((r) => String(r.id) === `f6_${id}`);
      if (f6) {
        f6.fullName = target.nameAm;
        f6.orgResponsibility = target.orgResponsibilityAm;
        f6.paymentDisplay = `${target.monthlyContributionBirr} ብር / ወር`;
        f6.phone = target.phone;
      }
      return { ok: true as const, member: target };
    });
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({ member: result.member });
  }
);

portalRoutes.delete(
  '/members/:id',
  requireAuth,
  async (req: AuthenticatedRequest, res) => {
    const acc = req.account!;
    const id = String(req.params.id || '');
    const result = await mutateDatabase((db) => {
      const idx = db.members.findIndex((m) => String(m.id) === id);
      if (idx === -1) return { ok: false as const, status: 404, error: 'አባሉ አልተገኘም።' };
      const famId = Number(db.members[idx].familyId) as FamilyId;
      if (!canManageFamily(acc, famId)) {
        return { ok: false as const, status: 403, error: 'ፈቃድ የለዎትም።' };
      }
      db.members.splice(idx, 1);
      db.forms.form4 = db.forms.form4.filter((r) => String(r.id) !== `f4_${id}`);
      db.forms.form6 = db.forms.form6.filter((r) => String(r.id) !== `f6_${id}`);
      return { ok: true as const };
    });
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({ ok: true });
  }
);

portalRoutes.post(
  '/families/:familyId/activities',
  requireAuth,
  async (req: AuthenticatedRequest, res) => {
    const acc = req.account!;
    const familyId = Number(req.params.familyId) as FamilyId;
    if (![1, 2, 3, 4].includes(familyId) || !canManageFamily(acc, familyId)) {
      res.status(403).json({ error: 'ለዚህ ቤተሰብ እንቅስቃሴ የመመዝገብ ፈቃድ የለዎትም።' });
      return;
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    const titleAm = typeof body.titleAm === 'string' ? body.titleAm.trim() : '';
    if (!titleAm) {
      res.status(400).json({ error: 'እባክዎ የውይይቱን ርዕስ ያስገቡ።' });
      return;
    }
    const activity = {
      id: `fa_${Date.now()}`,
      familyId,
      titleAm,
      activityTypeAm:
        typeof body.activityTypeAm === 'string' && body.activityTypeAm.trim()
          ? body.activityTypeAm.trim()
          : 'የቤተሰብ እንቅስቃሴ',
      date:
        typeof body.date === 'string' && body.date.trim()
          ? body.date.trim()
          : getTodayIso(),
      locationAm:
        typeof body.locationAm === 'string' ? body.locationAm.trim() : '-',
      attendeesCount: Math.max(0, Number(body.attendeesCount) || 0),
      notesAm:
        typeof body.notesAm === 'string' && body.notesAm.trim()
          ? body.notesAm.trim()
          : titleAm,
      recordedBy: acc.fullNameAm,
    };
    await mutateDatabase((db) => {
      db.familyActivities.unshift(activity);
    });
    res.status(201).json({ activity });
  }
);

portalRoutes.delete(
  '/family-activities/:id',
  requireAuth,
  async (req: AuthenticatedRequest, res) => {
    const acc = req.account!;
    const id = String(req.params.id || '');
    const result = await mutateDatabase((db) => {
      const idx = db.familyActivities.findIndex((a) => a.id === id);
      if (idx === -1) return { ok: false as const, status: 404, error: 'አልተገኘም።' };
      if (!canManageFamily(acc, db.familyActivities[idx].familyId)) {
        return { ok: false as const, status: 403, error: 'ፈቃድ የለዎትም።' };
      }
      db.familyActivities.splice(idx, 1);
      return { ok: true as const };
    });
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({ ok: true });
  }
);

// ============================================================================
// Experience Media
// ============================================================================
portalRoutes.post(
  '/experience',
  requireAuth,
  async (req: AuthenticatedRequest, res) => {
    const acc = req.account!;
    const body = (req.body ?? {}) as Record<string, unknown>;
    const titleAm = typeof body.titleAm === 'string' ? body.titleAm.trim() : '';
    const url = isSafePortalUrl(body.url) ? body.url.trim() : '';
    if (!titleAm || !url) {
      res.status(400).json({ error: 'እባክዎ ርዕስ እና ትክክለኛ የሚዲያ ፋይል ያቅርቡ።' });
      return;
    }
    const expDb = await ensureStoreReady();
    if (!canReferencePortalFile(expDb, url, acc)) {
      res.status(403).json({ error: 'የሌላ አባል የግል ፋይልን መጠቀም አይችሉም።' });
      return;
    }
    const item = {
      id: `exp_${Date.now()}`,
      titleAm,
      mediaType: (body.mediaType === 'video' ? 'video' : 'photo') as 'photo' | 'video',
      category: (body.category as PortalDatabase['experienceMedia'][number]['category']) || 'በጎ አድራጎት',
      date: getTodayIso(),
      authorName: acc.fullNameAm,
      captionAm:
        typeof body.captionAm === 'string' && body.captionAm.trim()
          ? body.captionAm.trim()
          : titleAm,
      url,
    };
    await mutateDatabase((db) => {
      db.experienceMedia.unshift(item);
    });
    res.status(201).json({ item });
  }
);

portalRoutes.delete(
  '/experience/:id',
  requireSupervisor,
  async (req: AuthenticatedRequest, res) => {
    const id = String(req.params.id || '');
    await mutateDatabase((db) => {
      db.experienceMedia = db.experienceMedia.filter((m) => m.id !== id);
    });
    res.json({ ok: true });
  }
);
