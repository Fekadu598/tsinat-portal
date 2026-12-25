import type {
  LoginTargetKey,
  LoginTargetType,
} from '../src/types/index.ts';
import { hashPasscodeCached } from './security.ts';
import type {
  CoordinatorSectorId,
  FamilyId,
  HibretRole,
  PortalDatabase,
  ServerAccountRecord,
} from './types.ts';

type LoginTargetSeed = Omit<ServerAccountRecord, 'passwordHash'>;

export interface LoginTargetDescriptor {
  targetType: LoginTargetType;
  targetKey: LoginTargetKey;
  accountId: string;
  passcodeEnv: string;
  expectedRole: HibretRole;
  expectedSectorId?: CoordinatorSectorId;
  expectedFamilyId?: FamilyId;
  seed: LoginTargetSeed;
}

const createdAt = '2026-01-01';

/**
 * Canonical login targets. Passcodes are never stored here: each descriptor
 * only names the environment variable that supplies its passcode.
 */
export const LOGIN_TARGETS: LoginTargetDescriptor[] = [
  {
    targetType: 'oversight',
    targetKey: 'chairperson',
    accountId: 'acc-chair',
    passcodeEnv: 'CHAIRPERSON_PASSCODE',
    expectedRole: 'CHAIRPERSON',
    seed: {
      id: 'acc-chair',
      fullNameAm: 'የሕብረት ዋና ሰብሳቢ',
      role: 'CHAIRPERSON',
      hasHibretOversight: true,
      occupationAm: 'የጽናት ሕብረት ዋና ሰብሳቢ',
      personalPlan:
        'የ4ቱን ቤተሰቦች፣ የ3ቱን ዘርፎች እና የ3ቱን የዜና ኮሚቴዎች እንቅስቃሴ መከታተል።',
      createdAt,
    },
  },
  {
    targetType: 'oversight',
    targetKey: 'vice_chairperson',
    accountId: 'acc-vchair',
    passcodeEnv: 'VICE_CHAIRPERSON_PASSCODE',
    expectedRole: 'VICE_CHAIRPERSON',
    seed: {
      id: 'acc-vchair',
      fullNameAm: 'የሕብረት ምክትል ሰብሳቢ',
      role: 'VICE_CHAIRPERSON',
      sectorId: 'politics',
      hasHibretOversight: true,
      occupationAm: 'የሕብረት ምክትል ሰብሳቢ',
      personalPlan:
        'ከዋና ሰብሳቢ ጋር በመቀናጀት የሕብረቱን አጠቃላይ እንቅስቃሴ፣ ሰነዶች እና የ3ቱን ዘርፎች ሥራ መከታተል።',
      createdAt,
    },
  },
  {
    targetType: 'sector',
    targetKey: 'politics',
    accountId: 'acc-coord-pol',
    passcodeEnv: 'POLITICS_SECTOR_PASSCODE',
    expectedRole: 'COORDINATOR',
    expectedSectorId: 'politics',
    seed: {
      id: 'acc-coord-pol',
      fullNameAm: 'የፖለቲካ ሥራዎች ዘርፍ',
      role: 'COORDINATOR',
      sectorId: 'politics',
      occupationAm: 'የፖለቲካ ዘርፍ የጋራ መለያ',
      personalPlan:
        'የርዕዮተ ዓለም ሥልጠና፣ የወቅታዊ ጉዳዮች ውይይት መድረኮች እና የፖለቲካ ዘርፍ የዜና ኮሚቴ ሥራዎችን ማከናወን።',
      createdAt,
    },
  },
  {
    targetType: 'sector',
    targetKey: 'organization',
    accountId: 'acc-coord-org',
    passcodeEnv: 'ORGANIZATION_SECTOR_PASSCODE',
    expectedRole: 'COORDINATOR',
    expectedSectorId: 'organization',
    seed: {
      id: 'acc-coord-org',
      fullNameAm: 'እቴነሽ ገመዳ ሮባ',
      role: 'COORDINATOR',
      sectorId: 'organization',
      occupationAm: 'የአደረጃጀት ሥራዎች ዘርፍ (የጋራ መለያ)',
      personalPlan:
        'ቅጽ 1 እስከ ቅጽ 8 ያሉ የአደረጃጀት መረጃዎችንና የ4ቱን ቤተሰቦች አደረጃጀት ሁኔታ ማጠናቀር።',
      createdAt,
    },
  },
  {
    targetType: 'sector',
    targetKey: 'finance',
    accountId: 'acc-coord-fin',
    passcodeEnv: 'FINANCE_SECTOR_PASSCODE',
    expectedRole: 'COORDINATOR',
    expectedSectorId: 'finance',
    seed: {
      id: 'acc-coord-fin',
      fullNameAm: 'ደስታ ጴጥሮስ ሊራንሶ',
      role: 'COORDINATOR',
      sectorId: 'finance',
      occupationAm: 'የፋይናንስ ሥራዎች ዘርፍ (የጋራ መለያ)',
      personalPlan:
        'የፋይናንስ እንቅስቃሴዎችን፣ ወርሃዊ መዋጮን እና የኮሚቴዎች መዝገብን ማስተዳደር።',
      createdAt,
    },
  },
  {
    targetType: 'family',
    targetKey: 'hidasse',
    accountId: 'acc-fam-1',
    passcodeEnv: 'FAMILY_HIDASSE_PASSCODE',
    expectedRole: 'FAMILY_CHAIR',
    expectedFamilyId: 1,
    seed: {
      id: 'acc-fam-1',
      fullNameAm: 'የሕዳሴ ቤተሰብ ሰብሳቢ',
      role: 'FAMILY_CHAIR',
      familyId: 1,
      occupationAm: 'የሕዳሴ ቤተሰብ ሰብሳቢ',
      createdAt,
    },
  },
  {
    targetType: 'family',
    targetKey: 'birhan',
    accountId: 'acc-fam-2',
    passcodeEnv: 'FAMILY_BIRHAN_PASSCODE',
    expectedRole: 'FAMILY_CHAIR',
    expectedFamilyId: 2,
    seed: {
      id: 'acc-fam-2',
      fullNameAm: 'የብርሃን ቤተሰብ ሰብሳቢ',
      role: 'FAMILY_CHAIR',
      familyId: 2,
      occupationAm: 'የብርሃን ቤተሰብ ሰብሳቢ',
      createdAt,
    },
  },
  {
    targetType: 'family',
    targetKey: 'abirhot',
    accountId: 'acc-fam-3',
    passcodeEnv: 'FAMILY_ABIRHOT_PASSCODE',
    expectedRole: 'FAMILY_CHAIR',
    expectedFamilyId: 3,
    seed: {
      id: 'acc-fam-3',
      fullNameAm: 'የአብርሆት ቤተሰብ ሰብሳቢ',
      role: 'FAMILY_CHAIR',
      familyId: 3,
      occupationAm: 'የአብርሆት ቤተሰብ ሰብሳቢ',
      createdAt,
    },
  },
  {
    targetType: 'family',
    targetKey: 'bekur_lij',
    accountId: 'acc-fam-4',
    passcodeEnv: 'FAMILY_BEKUR_LIJ_PASSCODE',
    expectedRole: 'FAMILY_CHAIR',
    expectedFamilyId: 4,
    seed: {
      id: 'acc-fam-4',
      fullNameAm: 'የበኩር ልጅ ቤተሰብ ሰብሳቢ',
      role: 'FAMILY_CHAIR',
      familyId: 4,
      occupationAm: 'የበኩር ልጅ ቤተሰብ ሰብሳቢ',
      createdAt,
    },
  },
];

const byTargetKey = new Map<string, LoginTargetDescriptor>(
  LOGIN_TARGETS.map((target) => [
    `${target.targetType}:${target.targetKey}`,
    target,
  ])
);

const byAccountId = new Map<string, LoginTargetDescriptor>(
  LOGIN_TARGETS.map((target) => [target.accountId, target])
);

export function findLoginTarget(
  targetType: string,
  targetKey: string
): LoginTargetDescriptor | undefined {
  return byTargetKey.get(`${targetType.trim()}:${targetKey.trim()}`);
}

export function findLoginTargetByAccountId(
  accountId: string
): LoginTargetDescriptor | undefined {
  return byAccountId.get(accountId.trim());
}

export function buildLoginTargetAccount(
  target: LoginTargetDescriptor
): ServerAccountRecord {
  const passcode = process.env[target.passcodeEnv]?.trim();
  return {
    ...target.seed,
    passwordHash: passcode ? hashPasscodeCached(passcode) : '',
  };
}

function normalizeLoginTargetAccount(
  account: ServerAccountRecord,
  target: LoginTargetDescriptor
): void {
  account.role = target.seed.role;
  account.fullNameAm = account.fullNameAm || target.seed.fullNameAm;

  if (target.seed.sectorId) account.sectorId = target.seed.sectorId;
  else delete account.sectorId;

  if (target.seed.familyId) account.familyId = target.seed.familyId;
  else delete account.familyId;

  if (target.seed.hasHibretOversight) account.hasHibretOversight = true;
  else delete account.hasHibretOversight;
}

/**
 * Creates any missing canonical login accounts and repairs their scope fields.
 * Returns true when the database was changed so callers can persist it.
 */
export function ensureLoginTargetAccounts(db: PortalDatabase): boolean {
  let changed = false;

  for (const target of LOGIN_TARGETS) {
    const existing = db.accounts.find((a) => a.id === target.accountId);
    if (!existing) {
      db.accounts.push(buildLoginTargetAccount(target));
      changed = true;
      continue;
    }

    const before = JSON.stringify(existing);
    normalizeLoginTargetAccount(existing, target);
    if (JSON.stringify(existing) !== before) changed = true;
  }

  return changed;
}
