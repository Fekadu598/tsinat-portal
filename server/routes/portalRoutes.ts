import { Router } from 'express';
const HIBRET_FAMILIES_META: Array<{id:number; nameAm:string; meetingDayAm:string; meetingTimeAm:string}> = [
  { id: 1, nameAm: 'ህዳሴ ቤተሰብ', meetingDayAm: 'ማክሰኞ', meetingTimeAm: '10:00' },
  { id: 2, nameAm: 'ብርሃን ቤተሰብ', meetingDayAm: 'ረቡዕ', meetingTimeAm: '10:00' },
  { id: 3, nameAm: 'አብርሆት ቤተሰብ', meetingDayAm: 'ሐሙስ', meetingTimeAm: '10:00' },
  { id: 4, nameAm: 'በኩር ልጅ ቤተሰብ', meetingDayAm: 'አርብ', meetingTimeAm: '10:00' },
];
import { findLoginTargetByAccountId } from '../authTargets.ts';
import { hasFamilyContributionSlots, hasFamilyDiscussions, isValidContributionSlot } from '../config.ts';
import type { AuthenticatedRequest } from '../middleware.ts';
import { requireAuth, requireSupervisor } from '../middleware.ts';
import { deriveForm4Payment } from '../seed.ts';
import {
  hashPassword,
  isSupervisorRole,
  sanitizeAccount,
  verifyPassword,
} from '../security.ts';
import { deletePortalFile, ensureStoreReady, getPortalFileBuffer, mutateDatabase } from '../store.ts';
import type {
  CallAnnouncement,
  CommitteeMemberEntry,
  CommitteeRegistryItem,
  CoordinatorSectorId,
  FamilyContributionSlot,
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

function isSafePortalUrl(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/api/files/') || trimmed.startsWith('/assets/')) return true;
  if (trimmed.startsWith('data:application/pdf') || trimmed.startsWith('data:image/')) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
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
      if ((acc.role === 'FAMILY_CHAIR' || acc.role === 'MEMBER') && acc.familyId) {
        return m.familyId === acc.familyId;
      }
      return false;
    });

    const familyContributionSlots = (db.familyContributionSlots || []).filter((s) => {
      if (!hasFamilyContributionSlots(Number(s.familyId))) return false;
      if (supervisor) return true;
      if ((acc.role === 'FAMILY_CHAIR' || acc.role === 'MEMBER') && acc.familyId) {
        return Number(s.familyId) === acc.familyId;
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
      familyContributionSlots,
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
    if (password.length < 4) {
      res.status(400).json({
        error: 'ለእያንዳንዱ ሰው የግል የይለፍ ቃል ቢያንስ 4 ቁምፊዎች ወይም አሃዞች መሆን አለበት።',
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

    const nextPassword =
      typeof body.password === 'string' && body.password.trim().length >= 4
        ? body.password.trim()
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
      body.password.trim().length > 128
    ) {
      res.status(400).json({
        error: 'የይለፍ ቃል ከ128 ቁምፊ መብለጥ የለበትም።',
      });
      return;
    }

    if (
      typeof body.password === 'string' &&
      body.password.trim().length > 0 &&
      body.password.trim().length < 4
    ) {
      res.status(400).json({
        error: 'የይለፍ ቃል ቢያንስ 4 ቁምፊዎች ወይም አሃዞች መሆን አለበት።',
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

  await mutateDatabase((db) => {
    db.newsPosts.unshift(post);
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
    const sectorId = body.sectorId as CoordinatorSectorId | undefined;
    const committeeId = body.committeeId as NewsCommitteeId | undefined;
    const familyId = body.familyId ? (Number(body.familyId) as FamilyId) : undefined;

    // Authorization check by scope
    if (!isSupervisorRole(acc)) {
      if (scope === 'MAIN') {
        res.status(403).json({ error: 'ዋና ሕብረት ሰነዶችን መጫን የሚችሉት ሰብሳቢዎች ብቻ ናቸው።' });
        return;
      }
      if (scope === 'SECTOR' && (!sectorId || !canManageSector(acc, sectorId))) {
        res.status(403).json({ error: 'ለዚህ ዘርፍ ሰነድ የመጫን ፈቃድ የለዎትም።' });
        return;
      }
      if (
        scope === 'COMMITTEE' &&
        (!committeeId || !canAccessCommittee(acc, committeeId))
      ) {
        res.status(403).json({ error: 'ለዚህ የዜና ኮሚቴ ሰነድ የመጫን ፈቃድ የለዎትም።' });
        return;
      }
      if (scope === 'FAMILY' && (!familyId || !canManageFamily(acc, familyId))) {
        res.status(403).json({ error: 'ለዚህ ቤተሰብ ሰነድ የመጫን ፈቃድ የለዎትም።' });
        return;
      }
    }

    const supervisor = isSupervisorRole(acc);
    const todayDate = getTodayIso();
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
        fileUrl: isSafePortalUrl(body.fileUrl) ? body.fileUrl.trim() : undefined,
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
      db.sectorTasks.unshift(task);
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
      db.committeeNotes.unshift(note);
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
    const rowInput = (req.body?.row ?? req.body ?? {}) as Record<string, unknown>;
    const supervisor = isSupervisorRole(acc);
    const todayDate = getTodayIso();
    const {
      id: _ignoredId,
      rowStatus: _ignoredStatus,
      approvedBy: _ignoredBy,
      approvedDate: _ignoredDate,
      ...cleanFields
    } = rowInput;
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
    const createdRows = rowsRaw.map((raw: unknown, idx: number) => {
      const rowInput = (raw ?? {}) as Record<string, unknown>;
      const {
        id: _ignoredId,
        rowStatus: _ignoredStatus,
        approvedBy: _ignoredBy,
        approvedDate: _ignoredDate,
        ...cleanFields
      } = rowInput;
      return {
        ...cleanFields,
        id: `${formKey}_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
        rowStatus: supervisor ? 'APPROVED' : 'PENDING',
        ...(supervisor
          ? { approvedBy: acc.fullNameAm, approvedDate: todayDate }
          : {}),
      };
    });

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
    const rowInput = (req.body?.row ?? req.body ?? {}) as Record<string, unknown>;
    const {
      id: _ignoredId,
      rowStatus: _ignoredStatus,
      approvedBy: _ignoredBy,
      approvedDate: _ignoredDate,
      ...cleanUpdates
    } = rowInput;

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
    const fileName = typeof body.fileName === 'string' ? body.fileName.trim() : '';
    const fileMimeType = typeof body.fileMimeType === 'string' ? body.fileMimeType.trim() : '';
    const fileSizeBytes = Number(body.fileSizeBytes || 0);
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
      fileName: fileName || fileMeta.originalName,
      fileMimeType: fileMimeType || fileMeta.mimeType,
      fileSizeBytes: fileSizeBytes || fileMeta.sizeBytes,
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

function authorizeContributionSlot(
  acc: ServerAccountRecord,
  familyId: number,
  slot: number
): string | null {
  if (!hasFamilyContributionSlots(familyId) || !isValidContributionSlot(slot)) {
    return 'የቤተሰብ እጅት ማስቀመጫ ቦታ አይገኝም።';
  }
  if (!canManageFamily(acc, familyId as FamilyId)) {
    return 'የዚህ ቦታ የማስተዳደር ፈቃድ የለዎትም።';
  }
  return null;
}

portalRoutes.post(
  '/families/:familyId/contribution-slots/:slot',
  requireAuth,
  async (req: AuthenticatedRequest, res) => {
    const acc = req.account!;
    const familyId = Number(req.params.familyId);
    const slot = Number(req.params.slot);
    const authError = authorizeContributionSlot(acc, familyId, slot);
    if (authError) {
      res.status(403).json({ error: authError });
      return;
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    const fileUrl = typeof body.fileUrl === 'string' && body.fileUrl.startsWith('/api/files/')
      ? body.fileUrl.trim()
      : undefined;
    const record: FamilyContributionSlot = {
      id: `cfs_${familyId}_${slot}`,
      familyId: familyId as FamilyId,
      slot,
      titleAm: typeof body.titleAm === 'string' ? body.titleAm.trim() : '',
      notesAm: typeof body.notesAm === 'string' ? body.notesAm.trim() : '',
      ...(fileUrl
        ? {
            fileUrl,
            fileName: typeof body.fileName === 'string' ? body.fileName.trim() : undefined,
            fileMimeType: typeof body.fileMimeType === 'string' ? body.fileMimeType.trim() : undefined,
            fileSizeBytes: typeof body.fileSizeBytes === 'number' ? body.fileSizeBytes : undefined,
            sha256: typeof body.sha256 === 'string' ? body.sha256.trim() : undefined,
            uploadedById: acc.id,
            uploadedByName: acc.fullNameAm,
            uploadedByRole: acc.role,
            uploadedAt: new Date().toISOString(),
          }
        : {}),
    };
    await mutateDatabase((db) => {
      if (!Array.isArray(db.familyContributionSlots)) db.familyContributionSlots = [];
      const idx = db.familyContributionSlots.findIndex((s) => s.familyId === familyId && s.slot === slot);
      if (idx >= 0) db.familyContributionSlots[idx] = record;
      else db.familyContributionSlots.push(record);
    });
    res.json({ ok: true });
  }
);

portalRoutes.patch(
  '/families/:familyId/contribution-slots/:slot',
  requireAuth,
  async (req: AuthenticatedRequest, res) => {
    const acc = req.account!;
    const familyId = Number(req.params.familyId);
    const slot = Number(req.params.slot);
    const authError = authorizeContributionSlot(acc, familyId, slot);
    if (authError) {
      res.status(403).json({ error: authError });
      return;
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    await mutateDatabase((db) => {
      if (!Array.isArray(db.familyContributionSlots)) db.familyContributionSlots = [];
      const idx = db.familyContributionSlots.findIndex((s) => s.familyId === familyId && s.slot === slot);
      if (idx < 0) return;
      const target = db.familyContributionSlots[idx];
      if (typeof body.titleAm === 'string') target.titleAm = body.titleAm.trim();
      if (typeof body.notesAm === 'string') target.notesAm = body.notesAm.trim();
      if (typeof body.fileUrl === 'string' && body.fileUrl.startsWith('/api/files/')) {
        target.fileUrl = body.fileUrl.trim();
        if (typeof body.fileName === 'string') target.fileName = body.fileName.trim();
        if (typeof body.fileMimeType === 'string') target.fileMimeType = body.fileMimeType.trim();
        if (typeof body.fileSizeBytes === 'number') target.fileSizeBytes = body.fileSizeBytes;
        if (typeof body.sha256 === 'string') target.sha256 = body.sha256.trim();
        target.uploadedById = acc.id;
        target.uploadedByName = acc.fullNameAm;
        target.uploadedByRole = acc.role;
        target.uploadedAt = new Date().toISOString();
      }
    });
    res.json({ ok: true });
  }
);

portalRoutes.delete(
  '/families/:familyId/contribution-slots/:slot',
  requireAuth,
  async (req: AuthenticatedRequest, res) => {
    const acc = req.account!;
    const familyId = Number(req.params.familyId);
    const slot = Number(req.params.slot);
    const authError = authorizeContributionSlot(acc, familyId, slot);
    if (authError) {
      res.status(403).json({ error: authError });
      return;
    }
    await mutateDatabase((db) => {
      if (!Array.isArray(db.familyContributionSlots)) db.familyContributionSlots = [];
      const idx = db.familyContributionSlots.findIndex((s) => s.familyId === familyId && s.slot === slot);
      // Clear the slot in place so the 2 open slots remain empty after saving/clearing.
      if (idx >= 0) {
        db.familyContributionSlots[idx] = {
          id: `cfs_${familyId}_${slot}`,
          familyId: familyId as FamilyId,
          slot,
          titleAm: '',
          notesAm: '',
        };
      } else {
        db.familyContributionSlots.push({
          id: `cfs_${familyId}_${slot}`,
          familyId: familyId as FamilyId,
          slot,
          titleAm: '',
          notesAm: '',
        });
      }
    });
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
