import { Router } from 'express';
const HIBRET_FAMILIES_META: Array<{ id: number; nameAm: string; meetingDayAm: string; meetingTimeAm: string }> = [
  { id: 1, nameAm: 'ህዳሴ ቤተሰብ', meetingDayAm: 'ማክሰኞ', meetingTimeAm: '10:00' },
  { id: 2, nameAm: 'ብርሃን ቤተሰብ', meetingDayAm: 'ረቡዕ', meetingTimeAm: '10:00' },
  { id: 3, nameAm: 'አብርሆት ቤተሰብ', meetingDayAm: 'ሐሙስ', meetingTimeAm: '10:00' },
  { id: 4, nameAm: 'በኩር ልጅ ቤተሰብ', meetingDayAm: 'አርብ', meetingTimeAm: '10:00' },
];
const HIBRET_SECTORS_META: Array<{ id: CoordinatorSectorId; nameAm: string }> = [
  { id: 'politics', nameAm: 'ፖለቲካ ዘርፍ' },
  { id: 'organization', nameAm: 'አደረጃጀት ዘርፍ' },
  { id: 'finance', nameAm: 'ፋይናንስ ዘርፍ' },
];
import {
  ensureLoginTargetAccounts,
  findLoginTarget,
  findLoginTargetByAccountId,
} from '../authTargets.ts';
import type { AuthenticatedRequest } from '../middleware.ts';
import { requireAuth, requireSupervisor } from '../middleware.ts';
import {
  createSessionToken,
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
  hashPassword,
  isSupervisorRole,
  sanitizeAccount,
  verifyPassword,
  verifyPasswordAsync,
} from '../security.ts';
import { deletePortalFile, ensureStoreReady, mutateDatabase } from '../store.ts';
import type {
  CoordinatorSectorId,
  FamilyId,
  HibretRole,
  NewsCommitteeId,
  PublicAccountSummary,
  ServerAccountRecord,
} from '../types.ts';

export const authRoutes = Router();

// In-memory throttling of repeated failed logins per (client IP, account).
// On serverless each instance has its own map, so this is defense-in-depth
// alongside strong passcodes rather than a distributed rate limiter.
const LOGIN_FAILURES = new Map<string, number[]>();
const LOGIN_MAX_FAILURES = 8;
const LOGIN_WINDOW_MS = 10 * 60 * 1000;

function loginThrottleKey(
  req: { ip?: string; socket?: { remoteAddress?: string }; headers: any },
  accountId: string
): string {
  // Only Vercel's edge proxy is trusted to set X-Forwarded-For. On local or
  // self-hosted deployments that header is client-controlled, so trusting it
  // (including indirectly via express `req.ip` with `trust proxy`) would let an
  // attacker bypass per-IP login throttling by rotating values.
  const isVercel = process.env.VERCEL === '1';
  const forwarded =
    isVercel && typeof req.headers?.['x-forwarded-for'] === 'string'
      ? req.headers['x-forwarded-for'].split(',')[0].trim()
      : '';
  const clientIp = isVercel
    ? forwarded || req.ip || 'unknown'
    : req.socket?.remoteAddress || req.ip || 'unknown';
  return `${clientIp}:${accountId}`;
}

function isLoginThrottled(key: string): boolean {
  const cutoff = Date.now() - LOGIN_WINDOW_MS;
  const timestamps = (LOGIN_FAILURES.get(key) || []).filter((ts) => ts > cutoff);
  LOGIN_FAILURES.set(key, timestamps);
  return timestamps.length >= LOGIN_MAX_FAILURES;
}

function recordLoginFailure(key: string): void {
  const cutoff = Date.now() - LOGIN_WINDOW_MS;
  const timestamps = (LOGIN_FAILURES.get(key) || []).filter((ts) => ts > cutoff);
  timestamps.push(Date.now());
  LOGIN_FAILURES.set(key, timestamps);
}

function clearLoginFailures(key: string): void {
  LOGIN_FAILURES.delete(key);
}

function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

// Public directory for the Login selector (returns zero passwords/hashes/phones)
// Only the one shared login account for each role group is exposed:
// ሰብሳቢ, ምክትል ሰብሳቢ, the three sectors, and the four families.
authRoutes.get('/directory', async (_req, res) => {
  const db = await ensureStoreReady();
  const chair = db.accounts.find((a) => a.id === 'acc-chair');

  const sectorAccountSuffix: Record<CoordinatorSectorId, string> = {
    politics: 'pol',
    organization: 'org',
    finance: 'fin',
  };

  const selected: ServerAccountRecord[] = [];
  const pickShared = (
    matches: (account: ServerAccountRecord) => boolean,
    preferredId: string
  ) => {
    const candidates = db.accounts.filter(matches);
    if (candidates.length === 0) return;
    const chosen =
      candidates.find((a) => a.id === preferredId && Boolean(a.passwordHash)) ??
      candidates.find((a) => Boolean(a.passwordHash)) ??
      candidates.find((a) => a.id === preferredId) ??
      candidates[0];
    if (!selected.some((a) => a.id === chosen.id)) selected.push(chosen);
  };

  pickShared((a) => a.role === 'CHAIRPERSON', 'acc-chair');
  pickShared((a) => a.role === 'VICE_CHAIRPERSON', 'acc-vchair');

  for (const sector of HIBRET_SECTORS_META) {
    pickShared(
      (a) => a.role === 'COORDINATOR' && a.sectorId === sector.id,
      `acc-coord-${sectorAccountSuffix[sector.id as CoordinatorSectorId]}`
    );
  }

  for (const family of HIBRET_FAMILIES_META) {
    pickShared(
      (a) => a.role === 'FAMILY_CHAIR' && a.familyId === family.id,
      `acc-fam-${family.id}`
    );
  }

  const accounts: PublicAccountSummary[] = selected.map((a) => ({
    id: a.id,
    fullNameAm: a.fullNameAm,
    role: a.role,
    sectorId: a.sectorId,
    committeeId: a.committeeId,
    familyId: a.familyId,
    hasHibretOversight: a.hasHibretOversight,
    hasPassword: Boolean(a.passwordHash),
    occupationAm: a.occupationAm,
  }));

  res.json({
    hasChairpersonPassword: Boolean(chair?.passwordHash),
    hasDocsVaultPassword: Boolean(db.docsVaultPasswordHash),
    accounts,
  });
});

function isPasswordTaken(
  db: Awaited<ReturnType<typeof ensureStoreReady>>,
  password: string,
  excludeAccountId?: string
): boolean {
  return db.accounts.some(
    (a: ServerAccountRecord) =>
      a.id !== excludeAccountId &&
      Boolean(a.passwordHash) &&
      verifyPassword(password, a.passwordHash)
  );
}

async function isPasswordTakenAsync(
  db: Awaited<ReturnType<typeof ensureStoreReady>>,
  password: string,
  excludeAccountId?: string
): Promise<boolean> {
  for (const account of db.accounts) {
    if (
      account.id !== excludeAccountId &&
      account.passwordHash &&
      (await verifyPasswordAsync(password, account.passwordHash))
    ) {
      return true;
    }
  }
  return false;
}

// One-time first-run Chairperson password claim when CHAIRPERSON_PASSCODE is unset
authRoutes.post('/bootstrap-chair', async (req, res, next) => {
  if (process.env.CHAIRPERSON_PASSCODE?.trim()) {
    res.status(409).json({
      error: 'የዋና ሰብሳቢ የይለፍ ቃል በአገልጋዩ ቅንብር አስቀድሞ ተዘጋጅቷል።',
    });
    return;
  }

  const password =
    typeof req.body?.password === 'string' ? req.body.password.trim() : '';
  if (password.length < MIN_PASSWORD_LENGTH) {
    res.status(400).json({
      error: 'የይለፍ ቃሉ ቢያንስ 8 ቁምፊዎች መሆን አለበት።',
    });
    return;
  }
  if (password.length > MAX_PASSWORD_LENGTH) {
    res.status(400).json({
      error: 'የይለፍ ቃሉ ከ128 ቁምፊ መብለጥ የለበትም።',
    });
    return;
  }

  try {
    const result = await mutateDatabase((db) => {
      const chair = db.accounts.find((a) => a.id === 'acc-chair');
      if (!chair) {
        return { ok: false as const, status: 404, error: 'የዋና ሰብሳቢ መለያ አልተገኘም።' };
      }
      if (chair.passwordHash) {
        return {
          ok: false as const,
          status: 409,
          error: 'የዋና ሰብሳቢ የይለፍ ቃል አስቀድሞ ተዘጋጅቷል፤ በመግቢያ በኩል ይግቡ።',
        };
      }
      if (isPasswordTaken(db, password, chair.id)) {
        return {
          ok: false as const,
          status: 409,
          error: 'ይህ የመግቢያ ኮድ አስቀድሞ በሌላ መለያ ተይዟል፤ እባክዎ የተለየ ኮድ ይጠቀሙ።',
        };
      }
      chair.passwordHash = hashPassword(password);
      return {
        ok: true as const,
        account: sanitizeAccount(chair),
        token: createSessionToken(chair.id, chair.sessionVersion ?? 0),
      };
    });

    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }

    res.json({ token: result.token, account: result.account });
  } catch (err) {
    next(err);
  }
});

// Strict Login Gateway: verifies BOTH individual password AND strict role/sector/committee/family match
authRoutes.post('/login', async (req, res) => {
  const body = (req.body ?? {}) as {
    accountId?: unknown;
    password?: unknown;
    targetType?: unknown;
    targetKey?: unknown;
    expectedRole?: unknown;
    expectedSectorId?: unknown;
    expectedCommitteeId?: unknown;
    expectedFamilyId?: unknown;
  };

  let accountId = typeof body.accountId === 'string' ? body.accountId.trim() : '';
  const password = typeof body.password === 'string' ? body.password.trim() : '';
  const requestedTargetType =
    typeof body.targetType === 'string' ? body.targetType.trim() : '';
  const requestedTargetKey =
    typeof body.targetKey === 'string' ? body.targetKey.trim() : '';

  if (!password) {
    res.status(400).json({
      error: 'እባክዎ መለያዎን ይምረጡ እና የግል የይለፍ ቃልዎን ያስገቡ።',
    });
    return;
  }

  const hasTargetPair = Boolean(requestedTargetType && requestedTargetKey);
  const targetDescriptor = hasTargetPair
    ? findLoginTarget(requestedTargetType, requestedTargetKey)
    : findLoginTargetByAccountId(accountId);

  if (hasTargetPair && !targetDescriptor) {
    res.status(400).json({
      error: 'የተመረጠው የመግቢያ ዒላማ ትክክል አይደለም።',
    });
    return;
  }

  // A canonical login target must never silently override conflicting
  // client-declared role/sector/family expectations (scope-confusion guard).
  if (targetDescriptor && hasTargetPair) {
    const declaredRole =
      typeof body.expectedRole === 'string' ? body.expectedRole.trim() : '';
    const roleCompatible =
      !declaredRole ||
      declaredRole === targetDescriptor.expectedRole ||
      (declaredRole === 'LEADERSHIP' &&
        (targetDescriptor.expectedRole === 'CHAIRPERSON' ||
          targetDescriptor.expectedRole === 'VICE_CHAIRPERSON'));
    const declaredSector =
      typeof body.expectedSectorId === 'string' ? body.expectedSectorId.trim() : '';
    const declaredFamily =
      body.expectedFamilyId !== undefined &&
      body.expectedFamilyId !== null &&
      body.expectedFamilyId !== ''
        ? Number(body.expectedFamilyId)
        : undefined;
    if (
      !roleCompatible ||
      (declaredSector &&
        declaredSector !== (targetDescriptor.expectedSectorId || undefined)) ||
      (declaredFamily !== undefined &&
        declaredFamily !== targetDescriptor.expectedFamilyId)
    ) {
      res.status(403).json({
        error: 'የመረጡት መለያ ከተመረጠው የኃላፊነት፣ ዘርፍ ወይም ቤተሰብ ጋር አይዛመድም።',
      });
      return;
    }
  }

  if (targetDescriptor) {
    if (accountId && accountId !== targetDescriptor.accountId) {
      res.status(403).json({
        error: 'የመረጡት መለያ ከተመረጠው የመግቢያ ዒላማ ጋር አይዛመድም።',
      });
      return;
    }
    accountId = targetDescriptor.accountId;
  }

  if (!accountId) {
    res.status(400).json({
      error: 'እባክዎ መለያዎን ይምረጡ እና የግል የይለፍ ቃልዎን ያስገቡ።',
    });
    return;
  }

  const throttleKey = loginThrottleKey(req, accountId);
  if (isLoginThrottled(throttleKey)) {
    res.status(429).json({
      error: 'ብዙ የተሳሳቱ ሙከራዎች ተደርገዋል። እባክዎ በኋላ እንደገና ይሞክሩ።',
      code: 'TOO_MANY_ATTEMPTS',
    });
    return;
  }

  let db = await ensureStoreReady();
  let target = db.accounts.find((a) => a.id === accountId);
  if (!target && targetDescriptor) {
    await mutateDatabase((mutableDb) => {
      ensureLoginTargetAccounts(mutableDb);
    });
    db = await ensureStoreReady();
    target = db.accounts.find((a) => a.id === accountId);
  }
  if (!target) {
    res.status(401).json({
      error: 'የተመረጠው መለያ አልተገኘም።',
    });
    return;
  }

  // The target descriptor is authoritative for canonical login targets. Legacy
  // callers that only send accountId still use their explicit expectations.
  const expectedRole =
    targetDescriptor?.expectedRole ??
    (typeof body.expectedRole === 'string' ? body.expectedRole.trim() : '');
  const expectedSectorId =
    targetDescriptor?.expectedSectorId ??
    (typeof body.expectedSectorId === 'string' && body.expectedSectorId
      ? body.expectedSectorId
      : undefined);
  const expectedCommitteeId =
    typeof body.expectedCommitteeId === 'string' && body.expectedCommitteeId
      ? body.expectedCommitteeId
      : undefined;
  const expectedFamilyId =
    targetDescriptor?.expectedFamilyId ?? body.expectedFamilyId;

  // Strict Role / Sector / Committee / Family matching (mandatory on login)
  if (!expectedRole) {
    res.status(400).json({
      error: 'እባክዎ የሚገቡበትን የኃላፊነት ክፍል ይምረጡ።',
    });
    return;
  }

  if (expectedRole === 'LEADERSHIP') {
    if (
      target.role !== 'CHAIRPERSON' &&
      target.role !== 'VICE_CHAIRPERSON'
    ) {
      res.status(403).json({
        error: 'የመረጡት መለያ ከሕብረቱ ዋና ወይም ምክትል ሰብሳቢ ኃላፊነት ጋር አይዛመድም።',
      });
      return;
    }
  } else if (target.role !== expectedRole) {
    res.status(403).json({
      error: 'የመረጡት መለያ ከተመረጠው የኃላፊነት ክፍል ጋር አይዛመድም።',
    });
    return;
  }

  // A sector or family login must name its own sector/family, so the shared
  // code can never be re-used to open a different sector or family.
  if (target.role === 'COORDINATOR' && !expectedSectorId) {
    res.status(400).json({
      error: 'እባክዎ የሚገቡበትን ዘርፍ ይምረጡ።',
    });
    return;
  }

  if (
    target.role === 'FAMILY_CHAIR' &&
    (expectedFamilyId === undefined ||
      expectedFamilyId === null ||
      expectedFamilyId === '')
  ) {
    res.status(400).json({
      error: 'እባክዎ የሚገቡበትን ቤተሰብ ይምረጡ።',
    });
    return;
  }

  if (expectedSectorId && target.sectorId !== expectedSectorId) {
    res.status(403).json({
      error: 'የመረጡት መለያ ከተመረጠው ዘርፍ ጋር አይዛመድም።',
    });
    return;
  }

  if (expectedCommitteeId && target.committeeId !== expectedCommitteeId) {
    res.status(403).json({
      error: 'የመረጡት መለያ ከተመረጠው የዜና ኮሚቴ ጋር አይዛመድም።',
    });
    return;
  }

  if (expectedFamilyId !== undefined && expectedFamilyId !== null && expectedFamilyId !== '') {
    const famId = Number(expectedFamilyId);
    if (target.familyId !== famId) {
      res.status(403).json({
        error: 'የመረጡት መለያ ከተመረጠው ቤተሰብ ጋር አይዛመድም።',
      });
      return;
    }
  }

  if (!target.passwordHash) {
    const matchesAnotherAccount = await isPasswordTakenAsync(
      db,
      password,
      target.id
    );
    if (matchesAnotherAccount) {
      res.status(403).json({
        error: 'ያስገቡት የመግቢያ ኮድ ለተመረጠው ኃላፊነት፣ ዘርፍ ወይም ቤተሰብ አይደለም፤ እባክዎ የራስዎን ትክክለኛ ኮድ ያስገቡ።',
      });
      return;
    }
    res.status(401).json({
      error:
        target.id === 'acc-chair'
          ? 'ለዋና ሰብሳቢ የመጀመሪያ የይለፍ ቃል አልተዘጋጀም፤ እባክዎ የመጀመሪያ ጊዜ መግቢያ ቅጹን ይሙሉ።'
          : 'ለዚህ መለያ የግል የይለፍ ቃል ገና አልተመደበም። እባክዎ በሕብረቱ ዋና ወይም ምክትል ሰብሳቢ በኩል የይለፍ ቃል ያስመድቡ።',
    });
    return;
  }

  if (!(await verifyPasswordAsync(password, target.passwordHash))) {
    recordLoginFailure(throttleKey);
    const matchesAnotherAccount = await isPasswordTakenAsync(
      db,
      password,
      target.id
    );
    if (matchesAnotherAccount) {
      res.status(403).json({
        error: 'ያስገቡት የመግቢያ ኮድ ለተመረጠው ኃላፊነት፣ ዘርፍ ወይም ቤተሰብ አይደለም፤ የሌላ ክፍል ኮድ ስለሆነ መግባት አይችሉም።',
      });
      return;
    }
    res.status(401).json({
      error: 'ያስገቡት የግል የይለፍ ቃል ትክክል አይደለም።',
    });
    return;
  }

  clearLoginFailures(throttleKey);
  const token = createSessionToken(target.id, target.sessionVersion ?? 0);
  res.json({
    token,
    account: sanitizeAccount(target),
  });
});

// Explicit logout revokes ALL previously issued sessions for this account by
// advancing its session generation. Stateless tokens alone cannot be withdrawn,
// so store-backed invalidation is required for real logout/security response.
authRoutes.post('/logout', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    await mutateDatabase((db) => {
      const acc = db.accounts.find((a) => a.id === req.account!.id);
      if (acc) acc.sessionVersion = (acc.sessionVersion ?? 0) + 1;
    });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// Supervisor-gated member registration (scoped strictly to MEMBER role & selected family).
// Anonymous self-registration previously allowed anyone to mint a MEMBER account
// and mutate a family's member roster; all account provisioning requires oversight.
authRoutes.post('/register-member', requireSupervisor, async (req: AuthenticatedRequest, res) => {
  const body = (req.body ?? {}) as {
    fullNameAm?: unknown;
    familyId?: unknown;
    memberId?: unknown;
    phone?: unknown;
    password?: unknown;
  };

  const fullNameAm =
    typeof body.fullNameAm === 'string' ? body.fullNameAm.trim() : '';
  const password =
    typeof body.password === 'string' ? body.password.trim() : '';
  const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
  const familyId = Number(body.familyId) as FamilyId;
  const memberId =
    typeof body.memberId === 'string' ? body.memberId.trim() : undefined;

  if (!fullNameAm) {
    res.status(400).json({ error: 'እባክዎ ሙሉ ስምዎን ያስገቡ።' });
    return;
  }
  if (![1, 2, 3, 4].includes(familyId)) {
    res.status(400).json({ error: 'እባክዎ ትክክለኛ ቤተሰብ ይምረጡ።' });
    return;
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    res.status(400).json({
      error: 'የይለፍ ቃል ቢያንስ 8 ቁምፊዎች መሆን አለበት።',
    });
    return;
  }
  if (password.length > MAX_PASSWORD_LENGTH) {
    res.status(400).json({
      error: 'የይለፍ ቃል ከ128 ቁምፊ መብለጥ የለበትም።',
    });
    return;
  }

  try {
    const todayDate = getTodayIso();
    const result = await mutateDatabase((db) => {
      const normalized = fullNameAm.replace(/\s+/g, ' ').toLowerCase();
      const duplicate = db.accounts.find(
        (a) =>
          a.fullNameAm.trim().replace(/\s+/g, ' ').toLowerCase() ===
            normalized && a.role === 'MEMBER'
      );
      if (duplicate) {
        return {
          ok: false as const,
          status: 409,
          error: 'በዚህ ስም የተመዘገበ የአባል መለያ አለ፤ እባክዎ በመግቢያ ገጽ በኩል ይግቡ።',
        };
      }
      if (isPasswordTaken(db, password)) {
        return {
          ok: false as const,
          status: 409,
          error: 'ይህ የመግቢያ ኮድ አስቀድሞ በሌላ መለያ ተይዟል፤ እባክዎ የተለየ የግል ኮድ ይጠቀሙ።',
        };
      }

      let linkedMember = memberId
        ? db.members.find((m) => m.id === memberId && Number(m.familyId) === familyId)
        : undefined;
      if (!linkedMember) {
        linkedMember = db.members.find(
          (m) =>
            String(m.nameAm ?? '')
              .trim()
              .replace(/\s+/g, ' ')
              .toLowerCase() === normalized &&
            Number(m.familyId) === familyId
        );
      }

      let resolvedMemberId =
        linkedMember && typeof linkedMember.id === 'string'
          ? linkedMember.id
          : undefined;
      const resolvedPhone =
        phone ||
        (linkedMember && typeof linkedMember.phone === 'string'
          ? linkedMember.phone
          : '-');

      if (!linkedMember) {
        const famCount =
          db.members.filter((m) => Number(m.familyId) === familyId).length + 1;
        const newMemberId = `mem_${Date.now()}`;
        const newMember = {
          id: newMemberId,
          memberCode: `ወ12-F${familyId}-${String(famCount).padStart(3, '0')}`,
          nameEn: fullNameAm,
          nameAm: fullNameAm,
          email: '',
          phone: resolvedPhone,
          role: 'MEMBER',
          familyId,
          sector: 'Organization',
          occupationEn: 'አባል',
          occupationAm: 'አባል',
          joinedDate: todayDate,
          monthlyContributionBirr: 54.28,
          status: 'Active',
          stewardStatus: 'NONE',
          gender: 'ወ',
          ethnicityAm: '-',
          orgResponsibilityAm: 'አባል',
          isForm5UnionMember: false,
        };
        db.members.push(newMember);
        const famName =
          HIBRET_FAMILIES_META.find((f) => f.id === familyId)?.nameAm ??
          'ሕዳሴ ቤተሰብ';
        db.forms.form6.push({
          id: `f6_${newMemberId}`,
          fullName: fullNameAm,
          familyName: famName,
          gender: 'ወ',
          ethnicity: '-',
          membershipYear: todayDate.slice(0, 4),
          memberStatus: 'ሙሉ አባል',
          orgResponsibility: 'አባል',
          paymentDisplay: '54.28 ብር / ወር',
          phone: resolvedPhone,
          rowStatus: 'PENDING',
        });
        resolvedMemberId = newMemberId;
      }

      const newAcc: ServerAccountRecord = {
        id: `acc_${Date.now()}`,
        fullNameAm,
        role: 'MEMBER',
        familyId,
        memberId: resolvedMemberId,
        passwordHash: hashPassword(password),
        phone: resolvedPhone,
        occupationAm:
          (linkedMember && typeof linkedMember.orgResponsibilityAm === 'string'
            ? linkedMember.orgResponsibilityAm
            : undefined) || 'የሕብረት አባል',
        createdAt: todayDate,
      };
      db.accounts.push(newAcc);

      return {
        ok: true as const,
        account: sanitizeAccount(newAcc),
        token: createSessionToken(newAcc.id, 0),
      };
    });

    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }

    res.status(201).json({
      token: result.token,
      account: result.account,
    });
  } catch {
    res.status(500).json({ error: 'ምዝገባውን ማጠናቀቅ አልተቻለም።' });
  }
});

authRoutes.get('/me', requireAuth, (req: AuthenticatedRequest, res) => {
  res.json({ account: sanitizeAccount(req.account!) });
});

authRoutes.patch('/me', requireAuth, async (req: AuthenticatedRequest, res) => {
  const body = (req.body ?? {}) as {
    fullNameAm?: unknown;
    phone?: unknown;
    occupationAm?: unknown;
    personalPlan?: unknown;
    avatarUrl?: unknown;
  };

  try {
    const result = await mutateDatabase((db) => {
      const acc = db.accounts.find((a) => a.id === req.account!.id);
      if (!acc) return { ok: false as const, status: 404, error: 'መለያው አልተገኘም።' };
      const previousAvatarUrl = typeof acc.avatarUrl === 'string' ? acc.avatarUrl : '';

      if (typeof body.fullNameAm === 'string' && body.fullNameAm.trim()) {
        acc.fullNameAm = body.fullNameAm.trim();
      }
      if (typeof body.phone === 'string') {
        acc.phone = body.phone.trim() || '-';
      }
      if (typeof body.occupationAm === 'string') {
        acc.occupationAm = body.occupationAm.trim() || acc.occupationAm;
      }
      if (typeof body.personalPlan === 'string') {
        acc.personalPlan = body.personalPlan.trim() || undefined;
      }
      let deletedAvatarFileId: string | null = null;
      let deletedAvatarStoredName: string | null = null;
      if ('avatarUrl' in body) {
        if (
          typeof body.avatarUrl === 'string' &&
          (body.avatarUrl.startsWith('data:image/') ||
            body.avatarUrl.startsWith('/api/files/'))
        ) {
          acc.avatarUrl = body.avatarUrl;
        } else if (body.avatarUrl === null || body.avatarUrl === undefined) {
          delete acc.avatarUrl;
        }

        const nextAvatarUrl = typeof acc.avatarUrl === 'string' ? acc.avatarUrl : '';
        if (previousAvatarUrl && previousAvatarUrl !== nextAvatarUrl && previousAvatarUrl.startsWith('/api/files/')) {
          const oldFileId = previousAvatarUrl.split('/').pop() || '';
          const stillReferenced =
            db.accounts.some((a) => a.avatarUrl === previousAvatarUrl) ||
            db.documents.some((d) => d.fileUrl === previousAvatarUrl) ||
            db.newsPosts.some((p) => p.imageUrl === previousAvatarUrl) ||
            (db.familyMeetingMinutes || []).some((m) => m.fileUrl === previousAvatarUrl) ||
            (db.experienceMedia || []).some((m) => m.url === previousAvatarUrl);
          if (!stillReferenced && oldFileId) {
            const idx = (db.files || []).findIndex((f) => f.id === oldFileId);
            if (idx !== -1) {
              const [meta] = db.files.splice(idx, 1);
              deletedAvatarFileId = oldFileId;
              deletedAvatarStoredName = meta.storedName;
            }
          }
        }
      }
      return { ok: true as const, account: sanitizeAccount(acc), deletedAvatarFileId, deletedAvatarStoredName };
    });

    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    if (result.deletedAvatarFileId) {
      try {
        await deletePortalFile(result.deletedAvatarFileId, result.deletedAvatarStoredName ?? undefined);
      } catch (err) {
        console.warn('[auth] failed to delete old avatar blob', err);
      }
    }
    res.json({ account: result.account });
  } catch {
    res.status(500).json({ error: 'መገለጫውን ማዘመን አልተቻለም።' });
  }
});

authRoutes.post(
  '/change-password',
  requireAuth,
  async (req: AuthenticatedRequest, res, next) => {
    const currentPassword =
      typeof req.body?.currentPassword === 'string'
        ? req.body.currentPassword.trim()
        : '';
    const newPassword =
      typeof req.body?.newPassword === 'string'
        ? req.body.newPassword.trim()
        : '';

    if (newPassword.length < MIN_PASSWORD_LENGTH) {
      res.status(400).json({
        error: 'አዲሱ የይለፍ ቃል ቢያንስ 8 ቁምፊዎች መሆን አለበት።',
      });
      return;
    }
    if (newPassword.length > MAX_PASSWORD_LENGTH) {
      res.status(400).json({
        error: 'የይለፍ ቃል ከ128 ቁምፊ መብለጥ የለበትም።',
      });
      return;
    }

    const managedTarget = findLoginTargetByAccountId(req.account!.id);
    if (managedTarget && process.env[managedTarget.passcodeEnv]?.trim()) {
      res.status(409).json({
        error: 'ይህ የይለፍ ቃል በአገልጋዩ .env ቅንብር የተያዘ ስለሆነ ከዚያ ይቀየራል።',
      });
      return;
    }

    try {
      const result = await mutateDatabase((db) => {
        const acc = db.accounts.find((a) => a.id === req.account!.id);
        if (!acc) {
          return { ok: false as const, status: 404, error: 'መለያው አልተገኘም።' };
        }
        if (acc.passwordHash && !verifyPassword(currentPassword, acc.passwordHash)) {
          return {
            ok: false as const,
            status: 401,
            error: 'የአሁኑ የይለፍ ቃል ትክክል አይደለም።',
          };
        }
        if (isPasswordTaken(db, newPassword, acc.id)) {
          return {
            ok: false as const,
            status: 409,
            error: 'ይህ የመግቢያ ኮድ አስቀድሞ በሌላ መለያ ተይዟል፤ እባክዎ የተለየ የግል ኮድ ይጠቀሙ።',
          };
        }
        acc.passwordHash = hashPassword(newPassword);
        // Revoke all older sessions, then issue a fresh token for this session.
        acc.sessionVersion = (acc.sessionVersion ?? 0) + 1;
        return {
          ok: true as const,
          token: createSessionToken(acc.id, acc.sessionVersion),
        };
      });

      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.json({ ok: true, token: result.token });
    } catch (err) {
      next(err);
    }
  }
);

// Documents Vault password endpoints (strictly Chairperson & Vice Chairperson)
authRoutes.post(
  '/vault/setup',
  requireAuth,
  async (req: AuthenticatedRequest, res) => {
    if (!isSupervisorRole(req.account!)) {
      res.status(403).json({
        error: 'የሰነዶች ማህደር የይለፍ ቃል ማዘጋጀት የሚችሉት ሰብሳቢ እና ምክትል ሰብሳቢ ብቻ ናቸው።',
      });
      return;
    }
    if (process.env.DOCS_VAULT_PASSCODE?.trim()) {
      res.status(409).json({
        error: 'የሰነዶች ማህደር የይለፍ ቃል በአገልጋዩ ቅንብር አስቀድሞ ተዘጋጅቷል።',
      });
      return;
    }
    const newPassword =
      typeof req.body?.password === 'string' ? req.body.password.trim() : '';
    if (newPassword.length < MIN_PASSWORD_LENGTH) {
      res.status(400).json({
        error: 'የሰነዶች ማህደር የይለፍ ቃል ቢያንስ 8 ቁምፊዎች መሆን አለበት።',
      });
      return;
    }
    if (newPassword.length > MAX_PASSWORD_LENGTH) {
      res.status(400).json({
        error: 'የይለፍ ቃል ከ128 ቁምፊ መብለጥ የለበትም።',
      });
      return;
    }
    const result = await mutateDatabase((db) => {
      if (db.docsVaultPasswordHash) {
        return {
          ok: false as const,
          status: 409,
          error: 'የሰነዶች ማህደር የይለፍ ቃል አስቀድሞ ተዘጋጅቷል።',
        };
      }
      db.docsVaultPasswordHash = hashPassword(newPassword);
      return { ok: true as const };
    });
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({ ok: true });
  }
);

authRoutes.post(
  '/vault/verify',
  requireAuth,
  async (req: AuthenticatedRequest, res) => {
    if (!isSupervisorRole(req.account!)) {
      res.status(403).json({
        error: 'የሰነዶች ማህደር ለሕብረቱ ሰብሳቢ እና ምክትል ሰብሳቢ ብቻ የተወሰነ ነው።',
      });
      return;
    }
    const password =
      typeof req.body?.password === 'string' ? req.body.password.trim() : '';
    const db = await ensureStoreReady();
    if (!db.docsVaultPasswordHash) {
      res.status(409).json({
        needsSetup: true,
        error: 'የሰነዶች ማህደር የይለፍ ቃል ገና አልተዘጋጀም።',
      });
      return;
    }
    if (!(await verifyPasswordAsync(password, db.docsVaultPasswordHash))) {
      res.status(401).json({
        error: 'ያስገቡት የሰነዶች ማህደር የይለፍ ቃል ትክክል አይደለም።',
      });
      return;
    }
    res.json({ ok: true });
  }
);

authRoutes.post(
  '/vault/change',
  requireAuth,
  async (req: AuthenticatedRequest, res) => {
    if (!isSupervisorRole(req.account!)) {
      res.status(403).json({
        error: 'የሰነዶች ማህደር የይለፍ ቃልን መቀየር የሚችሉት የሕብረቱ ሰብሳቢ እና ምክትል ሰብሳቢ ብቻ ናቸው።',
      });
      return;
    }
    if (process.env.DOCS_VAULT_PASSCODE?.trim()) {
      res.status(409).json({
        error: 'የይለፍ ቃሉ በአገልጋዩ ሚስጥር ቅንብር የተያዘ ስለሆነ ከዚያ ይቀየራል።',
      });
      return;
    }
    const currentPassword =
      typeof req.body?.currentPassword === 'string'
        ? req.body.currentPassword.trim()
        : '';
    const newPassword =
      typeof req.body?.newPassword === 'string'
        ? req.body.newPassword.trim()
        : '';

    if (newPassword.length < MIN_PASSWORD_LENGTH) {
      res.status(400).json({
        error: 'አዲሱ የይለፍ ቃል ቢያንስ 8 ቁምፊዎች መሆን አለበት።',
      });
      return;
    }
    if (newPassword.length > MAX_PASSWORD_LENGTH) {
      res.status(400).json({
        error: 'የይለፍ ቃል ከ128 ቁምፊ መብለጥ የለበትም።',
      });
      return;
    }

    const result = await mutateDatabase((db) => {
      if (
        db.docsVaultPasswordHash &&
        !verifyPassword(currentPassword, db.docsVaultPasswordHash)
      ) {
        return {
          ok: false as const,
          status: 401,
          error: 'የአሁኑ የሰነዶች ማህደር የይለፍ ቃል ትክክል አይደለም።',
        };
      }
      db.docsVaultPasswordHash = hashPassword(newPassword);
      return { ok: true as const };
    });

    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({ ok: true });
  }
);

export type {
  CoordinatorSectorId,
  HibretRole,
  NewsCommitteeId,
};
