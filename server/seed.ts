import { HIBRET_FAMILIES_META } from '../src/data/hibretSeedData.ts';
import { buildRealUnionMembers } from '../src/data/realUnionRoster.ts';
import type { FamilyId } from '../src/types/index.ts';
import { hashPassword } from './security.ts';
import type { PortalDatabase, ServerAccountRecord } from './types.ts';

function buildSeedAccounts(): ServerAccountRecord[] {
  const chairPass = process.env.CHAIRPERSON_PASSCODE?.trim();

  const base: ServerAccountRecord[] = [
    {
      id: 'acc-chair',
      fullNameAm: 'ተመስጌን ተስፋዬ አየነው',
      role: 'CHAIRPERSON',
      hasHibretOversight: true,
      passwordHash: chairPass ? hashPassword(chairPass) : '',
      phone: '+251-980-66-56-23',
      occupationAm: 'የጽናት ሕብረት ዋና ሰብሳቢ',
      personalPlan: 'የ4ቱን ቤተሰቦች፣ የ3ቱን ዘርፎች እና የ3ቱን የዜና ኮሚቴዎች እንቅስቃሴ መከታተል።',
      createdAt: '2026-01-01',
    },
    {
      id: 'acc-vchair',
      fullNameAm: 'ፍቃዱ ጥጉ ቦኩ',
      role: 'VICE_CHAIRPERSON',
      sectorId: 'politics',
      hasHibretOversight: true,
      passwordHash: '',
      phone: '+251-940-08-24-42',
      occupationAm: 'የሕብረት ምክትል ሰብሳቢ',
      personalPlan: 'ከዋና ሰብሳቢ ጋር በመቀናጀት የሕብረቱን አጠቃላይ እንቅስቃሴ፣ ሰነዶች እና የ3ቱን ዘርፎች ሥራ መከታተል።',
      createdAt: '2026-01-01',
    },
    {
      id: 'acc-coord-pol',
      fullNameAm: 'የፖለቲካ ሥራዎች ዘርፍ',
      role: 'COORDINATOR',
      sectorId: 'politics',
      passwordHash: '',
      phone: '+251-940-08-24-42',
      occupationAm: 'የፖለቲካ ዘርፍ የጋራ መለያ (ኃላፊ፦ ፍቃዱ ጥጉ ቦኩ)',
      personalPlan: 'የርዕዮተ ዓለም ሥልጠና፣ የወቅታዊ ጉዳዮች ውይይት መድረኮች እና የፖለቲካ ዘርፍ የዜና ኮሚቴ ሥራዎችን ማከናወን።',
      createdAt: '2026-01-01',
    },
    {
      id: 'acc-coord-org',
      fullNameAm: 'እቴነሽ ገመዳ ሮባ',
      role: 'COORDINATOR',
      sectorId: 'organization',
      passwordHash: '',
      phone: '+251-909-54-65-50',
      occupationAm: 'የአደረጃጀት ሥራዎች ዘርፍ (የጋራ መለያ)',
      personalPlan: 'ቅጽ 1 እስከ ቅጽ 8 ያሉ የአደረጃጀት መረጃዎችንና የ4ቱን ቤተሰቦች አደረጃጀት ሁኔታ ማጠናቀር።',
      createdAt: '2026-01-01',
    },
    {
      id: 'acc-coord-fin',
      fullNameAm: 'ደስታ ጴጥሮስ ሊራንሶ',
      role: 'COORDINATOR',
      sectorId: 'finance',
      passwordHash: '',
      phone: '+251-968-59-14-23',
      occupationAm: 'የፋይናንስ ሥራዎች ዘርፍ (የጋራ መለያ)',
      personalPlan: 'የፋይናንስ እንቅስቃሴዎችን፣ ወርሃዊ መዋጮን እና የኮሚቴዎች መዝገብን ማስተዳደር።',
      createdAt: '2026-01-01',
    },
    {
      id: 'acc-fam-1',
      fullNameAm: 'አየኋት ተስፋዬ ሰውአገኘው',
      role: 'FAMILY_CHAIR',
      familyId: 1,
      passwordHash: '',
      phone: '+251-962-77-54-15',
      occupationAm: 'የሕዳሴ ቤተሰብ ሰብሳቢ',
      createdAt: '2026-01-01',
    },
    {
      id: 'acc-fam-2',
      fullNameAm: 'ጌትነት ጉዲሳ ጎንፋ',
      role: 'FAMILY_CHAIR',
      familyId: 2,
      passwordHash: '',
      phone: '+251-952-47-88-99',
      occupationAm: 'የብርሃን ቤተሰብ ሰብሳቢ',
      createdAt: '2026-01-01',
    },
    {
      id: 'acc-fam-3',
      fullNameAm: 'ብርሃን አዲስ ቢተው',
      role: 'FAMILY_CHAIR',
      familyId: 3,
      passwordHash: '',
      phone: '+251-911-05-03-63',
      occupationAm: 'የአብርሆት ቤተሰብ ሰብሳቢ',
      createdAt: '2026-01-01',
    },
    {
      id: 'acc-fam-4',
      fullNameAm: 'ላቀው ሙሉጌታ ኪ/ማርያም',
      role: 'FAMILY_CHAIR',
      familyId: 4,
      passwordHash: '',
      phone: '+251-913-19-24-95',
      occupationAm: 'የበኩር ልጅ ቤተሰብ ሰብሳቢ',
      createdAt: '2026-01-01',
    },
  ];

  return base;
}

export function buildInitialDatabase(): PortalDatabase {
  const roster = buildRealUnionMembers();
  const vaultPass = process.env.DOCS_VAULT_PASSCODE?.trim();

  const familyNameById = (fid: FamilyId) =>
    HIBRET_FAMILIES_META.find((f) => f.id === fid)?.nameAm ?? 'ሕዳሴ ቤተሰብ';

  const form4A = roster.map((m) => ({
    id: `f4a_${m.id}`,
    fullName: m.nameAm,
    gender: m.gender ?? 'ወ',
    ethnicity: m.ethnicityAm || '-',
    educationLevel: '-',
    educationType: '-',
    workplace: '-',
    responsibility: m.orgResponsibilityAm || 'አባል',
    salary: '-',
    membershipYear: m.joinedDate.slice(0, 4) || '2013',
  }));

  const form4B = roster.map((m) => ({
    id: `f4b_${m.id}`,
    fullName: m.nameAm,
    organizedFamily: familyNameById(m.familyId),
    partyResponsibility: m.orgResponsibilityAm || 'አባል',
    netSalary: '-',
    paymentPercent: '-',
    paymentBirr: String(m.monthlyContributionBirr ?? 0),
    address: '-',
    phone: m.phone || '-',
  }));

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
      form4A,
      form4B,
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
