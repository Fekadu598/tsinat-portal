import type { PortalDatabase, ServerAccountRecord } from './types.ts';
import { buildLoginTargetAccount, LOGIN_TARGETS } from './authTargets.ts';
import { hashPassword } from './security.ts';
import { applyWorkbookImport } from './workbookImport.ts';

type FamilyId = 1 | 2 | 3 | 4;

const HIBRET_FAMILIES_META: Array<{ id: FamilyId; nameAm: string; meetingDayAm: string; meetingTimeAm: string }> = [
  { id: 1, nameAm: 'ህዳሴ ቤተሰብ', meetingDayAm: 'ማክሰኞ', meetingTimeAm: '10:00' },
  { id: 2, nameAm: 'ብርሃን ቤተሰብ', meetingDayAm: 'ረቡዕ', meetingTimeAm: '10:00' },
  { id: 3, nameAm: 'አብርሆት ቤተሰብ', meetingDayAm: 'ሐሙስ', meetingTimeAm: '10:00' },
  { id: 4, nameAm: 'የበኩር ልጅ ቤተሰብ', meetingDayAm: 'አርብ', meetingTimeAm: '10:00' },
];

function buildSeedAccounts(): ServerAccountRecord[] {
  return LOGIN_TARGETS.map(buildLoginTargetAccount);
}

export function normalizeForm4Name(value: string): string {
  return String(value ?? '')
    .normalize('NFC')
    .trim()
    .replace(/[\s\u00a0]+/g, ' ');
}

export function deriveForm4Payment(
  salary: string,
  paymentDisplay: string | undefined
): { partyFeeBirr: string; partyFeePercent: string } {
  const birr = paymentDisplay ? String(paymentDisplay).replace(/[^0-9.]/g, '') : '';
  const numericBirr = Number(birr);
  const numericSalary = Number(String(salary ?? '').replace(/[^0-9.]/g, ''));
  const percent =
    Number.isFinite(numericBirr) && numericBirr > 0 && Number.isFinite(numericSalary) && numericSalary > 0
      ? ((numericBirr / numericSalary) * 100).toFixed(2)
      : '';
  return { partyFeeBirr: birr, partyFeePercent: percent };
}

export function buildForm4Rows(_form6: Array<Record<string, unknown>>): Array<Record<string, unknown>> {
  return [];
}

export function buildInitialDatabase(): PortalDatabase {
  const vaultPass = process.env.DOCS_VAULT_PASSCODE?.trim();
  void HIBRET_FAMILIES_META;
  const db = {
    schemaVersion: 2,
    docsVaultPasswordHash: vaultPass ? hashPassword(vaultPass) : '',
    accounts: buildSeedAccounts(),
    newsPosts: [],
    callAnnouncements: [],
    documents: [],
    sectorTasks: [],
    familyActivities: [],
    familyMeetingMinutes: [],
    familyContributionSlots: [
      { id: 'cfs_1_1', familyId: 1, slot: 1, titleAm: '', notesAm: '' },
      { id: 'cfs_1_2', familyId: 1, slot: 2, titleAm: '', notesAm: '' },
    ],
    members: [],
    experienceMedia: [],
    committees: [],
    committeeMembers: [],
    committeeNotes: [],
    files: [],
    formApprovals: {
      form6: { approved: true, approvedBy: 'ስርዓት', approvedDate: '2026-11-22' } as any,
    } as any,
    forms: {
      form1: [],
      form2: [],
      form3: [],
      form4: [],
      form5: [],
      form6: [],
      form7: [],
      form8: [],
    } as any,
  } as unknown as PortalDatabase;
  applyWorkbookImport(db);
  return db;
}
