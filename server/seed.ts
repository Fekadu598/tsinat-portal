import { FORM4_MASTER_ROWS } from '../src/data/form4MasterRows.ts';
import { HIBRET_FAMILIES_META } from '../src/data/hibretSeedData.ts';
import { buildRealUnionMembers } from '../src/data/realUnionRoster.ts';
import type { FamilyId } from '../src/types/index.ts';
import { buildLoginTargetAccount, LOGIN_TARGETS } from './authTargets.ts';
import { hashPassword } from './security.ts';
import type { PortalDatabase, ServerAccountRecord } from './types.ts';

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
  const birr = paymentDisplay
    ? String(paymentDisplay).replace(/[^0-9.]/g, '')
    : '';
  const numericBirr = Number(birr);
  const numericSalary = Number(String(salary ?? '').replace(/[^0-9.]/g, ''));
  const percent =
    Number.isFinite(numericBirr) &&
    numericBirr > 0 &&
    Number.isFinite(numericSalary) &&
    numericSalary > 0
      ? ((numericBirr / numericSalary) * 100).toFixed(2)
      : '';
  return {
    partyFeeBirr: birr,
    partyFeePercent: percent,
  };
}

export function buildForm4Rows(
  form6: Array<Record<string, unknown>>
): Array<Record<string, unknown>> {
  return FORM4_MASTER_ROWS.map((r) => {
    const fullName = normalizeForm4Name(
      [r.name, r.fatherName, r.grandfatherName]
        .filter((part) => normalizeForm4Name(part))
        .join(' ')
    );
    const matchingForm6 = form6.find(
      (m) => normalizeForm4Name(String(m.fullName)) === fullName
    );
    const payment = deriveForm4Payment(
      r.salary,
      matchingForm6 ? String(matchingForm6.paymentDisplay) : undefined
    );
    return {
      id: `f4_${normalizeForm4Name(r.index)}`,
      index: r.index,
      name: r.name,
      fatherName: r.fatherName,
      grandfatherName: r.grandfatherName,
      phone: r.phone,
      gender: r.gender,
      ethnicity: r.ethnicity,
      educationLevel: r.educationLevel,
      educationType: r.educationType,
      workplace: r.workplace,
      responsibility: r.responsibility,
      salary: r.salary,
      partyFeeBirr: payment.partyFeeBirr,
      partyFeePercent: payment.partyFeePercent,
      membershipYear: r.membershipYear,
    };
  });
}

export function buildInitialDatabase(): PortalDatabase {
  const roster = buildRealUnionMembers();
  const vaultPass = process.env.DOCS_VAULT_PASSCODE?.trim();

  const familyNameById = (fid: FamilyId) =>
    HIBRET_FAMILIES_META.find((f) => f.id === fid)?.nameAm ?? 'ሕዳሴ ቤተሰብ';

  const form5 = roster
    .filter((m) => m.isForm5UnionMember)
    .sort((a, b) => (a.form5Order ?? 999) - (b.form5Order ?? 999))
    .map((m) => {
      const fam = HIBRET_FAMILIES_META.find((f) => f.id === m.familyId);
      return {
        id: `f5_${m.id}`,
        leaderFullName: m.nameAm,
        unionResponsibility: m.form5RoleAm || m.orgResponsibilityAm || 'የሕብረቱ አመራር',
        phone: m.phone || '-',
        ethnicity: m.ethnicityAm || '-',
        meetingDayAndTime: fam
          ? `${fam.meetingDayAm} ${fam.meetingTimeAm}`
          : 'ሐሙስ 10፡00',
      };
    });

  const form6 = roster.map((m) => ({
    id: `f6_${m.id}`,
    fullName: m.nameAm,
    familyName: familyNameById(m.familyId),
    gender: m.gender ?? 'ወ',
    ethnicity: m.ethnicityAm || '-',
    membershipYear: m.joinedDate.slice(0, 4) || '2013',
    memberStatus: 'ሙሉ አባል',
    orgResponsibility: m.orgResponsibilityAm || 'አባል',
    paymentDisplay: `${m.monthlyContributionBirr ?? 54.28} ብር / ወር`,
    phone: m.phone || '-',
    rowStatus: 'APPROVED',
    approvedBy: 'ተመስጌን ተስፋዬ አየነው',
    approvedDate: '2026-11-22',
  }));

  const form4 = buildForm4Rows(form6);

  return {
    schemaVersion: 2,
    docsVaultPasswordHash: vaultPass ? hashPassword(vaultPass) : '',
    accounts: buildSeedAccounts(),
    newsPosts: [],
    callAnnouncements: [],
    documents: [
      {
        id: 'doc-form6-official',
        docCode: 'ወ12/ጽሕ/001/2018',
        titleAm: 'ይፋዊ ቅጽ 6፦ የጽናት ሕብረት የ4ቱ ቤተሰቦች አባላት መረጃ ማጠናቀሪያ',
        category: 'ሪፖርቶች',
        scope: 'MAIN',
        date: '2026-11-20',
        submittedBy: 'እቴነሽ ገመዳ ሮባ',
        summaryAm:
          'የሕዳሴ (34)፣ ብርሃን (34)፣ አብርሆት (32) እና የበኩር ልጅ (35) ቤተሰቦችን ዝርዝር መረጃ የያዘ የጸደቀ ኦፊሴላዊ ሰነድ።',
        fileUrl: '/assets/aistudio/form-6-official.pdf',
        fileName: 'form_6_official.pdf',
        status: 'APPROVED',
        isPublic: false,
        approvedBy: 'ተመስጌን ተስፋዬ አየነው',
        approvedDate: '2026-11-22',
      },
    ],
    sectorTasks: [],
    committeeNotes: [],
    committees: [],
    familyActivities: [],
    familyMeetingMinutes: [],
    members: roster as unknown as Array<Record<string, unknown>>,
    experienceMedia: [],
    forms: {
      form1: [],
      form2: [],
      form3: [],
      form4,
      form5,
      form6,
      form7: [],
      form8: [],
    },
    formApprovals: {
      form6: {
        approved: true,
        approvedBy: 'ተመስጌን ተስፋዬ አየነው',
        approvedDate: '2026-11-22',
      },
    },
    files: [],
  };
}
