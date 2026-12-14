import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  Edit3,
  FileSpreadsheet,
  FileUp,
  Layers,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  Table2,
  Trash2,
  X,
} from 'lucide-react';
import { type OfficialFormKey, useApp } from '../../context/AppContext';
import { HIBRET_FAMILIES_META } from '../../data/hibretSeedData';
import type {
  Form1Row,
  Form2Row,
  Form3Row,
  Form4ARow,
  Form4BRow,
  Form5Row,
  Form6Row,
  Form7Row,
  Form8Row,
  FormRowApprovalFields,
} from '../../types';
import {
  type ExcelSheetInput,
  exportAllFormsToExcel,
  exportFormTemplateToExcel,
  exportFormToExcel,
  exportRowsToCsv,
  parseSpreadsheetRows,
} from '../../utils/csvExport';
import { notifySuccess } from '../../utils/feedback';

interface FormTabMeta {
  key: OfficialFormKey;
  shortLabel: string;
  title: string;
  headers: string[];
  sampleRow: string[];
}

const FORM_TABS: FormTabMeta[] = [
  {
    key: 'form1',
    shortLabel: 'ቅጽ 1',
    title: 'ቅጽ 1 — የደጋፊዎች ዝርዝር መመዝገቢያ ፎርማት',
    headers: [
      'ተ.ቁ',
      'ሙሉ ስም (ከነአያት)',
      'ፆታ',
      'ብሔር',
      'የትምህርት ደረጃና ዓይነት',
      'የሚሰራበት መ/ቤት',
      'ኃላፊነት',
      'ደመወዝ',
      'ክ/ከተማ፣ ወረዳና ቤት ቁጥር',
      'ስልክ ቁጥር',
    ],
    sampleRow: [
      'አበበ ከበደ ተሰማ',
      'ወ',
      'አማራ',
      'ዲግሪ / አስተዳደር',
      'ወረዳ 12 አስተዳደር',
      'ባለሙያ',
      '9,500',
      'አቃቂ ቃሊቲ / ወረዳ 12 / ቤት 104',
      '+251-900-000001',
    ],
  },
  {
    key: 'form2',
    shortLabel: 'ቅጽ 2',
    title: 'ቅጽ 2 — የዕጩ አባላት ምልመላ መመዝገቢያ ፎርማት',
    headers: [
      'ተ.ቁ',
      'ሙሉ ስም (ከነአያት)',
      'ፆታ',
      'ብሔር',
      'የትምህርት ደረጃ',
      'የሥራ መስክ / መ/ቤት',
      'የተመደበበት ቤተሰብ',
      'የተመለመለበት ቀን',
      'ስልክ ቁጥር',
    ],
    sampleRow: [
      'ጫልቱ ገመዳ ቶሎሳ',
      'ሴ',
      'ኦሮሞ',
      'ዲግሪ',
      'የግል ንግድ',
      'ሕዳሴ ቤተሰብ',
      '2026-01-15',
      '+251-900-000002',
    ],
  },
  {
    key: 'form3',
    shortLabel: 'ቅጽ 3',
    title: 'ቅጽ 3 — የዕጩነት ፎርም የሞሉ ደጋፊዎች ማጽደቂያ ፎርማት',
    headers: [
      'ተ.ቁ',
      'ሙሉ ስም (ከነአያት)',
      'ፆታ',
      'ብሔር',
      'የትምህርት ደረጃና ዓይነት',
      'መ/ቤትና ኃላፊነት',
      'ጠንካራ ጎን',
      'ደካማ ጎን',
      'የተሰጠ ውሳኔ',
      'ውሳኔ የተሰጠበት ቀን',
    ],
    sampleRow: [
      'ተስፋዬ መኮንን በቀለ',
      'ወ',
      'አማራ',
      'ዲፕሎማ / ኢንፎርሜሽን ቴክኖሎጂ',
      'ወረዳ 12 / አስተባባሪ',
      'በሰዓት መገኘትና ተነሳሽነት',
      'ሪፖርት በወቅቱ ማቅረብ ማጠናከር',
      'ጸድቋል',
      '2026-01-20',
    ],
  },
  {
    key: 'form4A',
    shortLabel: 'ቅጽ 4ሀ',
    title: 'ቅጽ 4ሀ — የአባላት ዝርዝር መረጃ ማጠናከሪያ (የግል ሁኔታ)',
    headers: [
      'ተ.ቁ',
      'ስም፣ የአባትና የአያት ስም',
      'ፆታ',
      'ብሔር',
      'የትምህርት ደረጃ',
      'የትምህርት ዓይነት',
      'የሚሰራበት መ/ቤት',
      'ኃላፊነት',
      'ደመወዝ',
      'የአባልነት ዘመን (ዓ.ም)',
    ],
    sampleRow: [
      'መሠረት አለሙ ኃይሉ',
      'ሴ',
      'ደቡብ',
      'ዲግሪ',
      'አካውንቲንግ',
      'ወረዳ 12 ፋይናንስ',
      'አባል',
      '10,200',
      '2018',
    ],
  },
  {
    key: 'form4B',
    shortLabel: 'ቅጽ 4ለ',
    title: 'ቅጽ 4ለ — የአባላት ዝርዝር መረጃ ማጠናከሪያ (አደረጃጀትና መዋጮ)',
    headers: [
      'ተ.ቁ',
      'የአባሉ ሙሉ ስም',
      'የተደራጀበት ቤተሰብ',
      'በፓርቲው ያለው ኃላፊነት',
      'የተጣራ ደመወዝ',
      'ክፍያ በመቶኛ (%)',
      'ክፍያ በብር',
      'ክ/ከተማ፣ ወረዳና የቤት ቁጥር',
      'ስልክ ቁጥር',
    ],
    sampleRow: [
      'መሠረት አለሙ ኃይሉ',
      'ብርሃን ቤተሰብ',
      'አባል',
      '9,046',
      '0.6%',
      '54.28',
      'አቃቂ ቃሊቲ / ወረዳ 12 / ቤት 215',
      '+251-900-000003',
    ],
  },
  {
    key: 'form5',
    shortLabel: 'ቅጽ 5',
    title: 'ቅጽ 5 — የመሰረታዊ ድርጅት (ጽናት ሕብረት) መረጃ ማጠናቀሪያ ፎርም',
    headers: [
      'ተ.ቁ',
      'የአመራሩ ሙሉ ስም (ከነአያት)',
      'በሕብረቱ ያለው ኃላፊነት',
      'ስልክ ቁጥር',
      'ብሔር',
      'የግንኙነት ዕለትና ሰዓት',
    ],
    sampleRow: [
      'ተመስጌን ተስፋዬ አየነው',
      'የሕብረቱ ዋና ሰብሳቢ',
      '+251-980-66-56-23',
      'አማራ',
      'ሐሙስ 10፡00',
    ],
  },
  {
    key: 'form6',
    shortLabel: 'ቅጽ 6',
    title: 'ቅጽ 6 — የቤተሰብ መረጃ ማጠናቀሪያ ፎርም',
    headers: [
      'ተ.ቁ',
      'ስም፣ አባትና አያት',
      'ቤተሰብ',
      'ፆታ',
      'ብሔር',
      'የአባልነት ዘመን (ዓ.ም)',
      'የአባል ሁኔታ (ሙሉ/ዕጩ)',
      'በድርጅት ያለው ኃላፊነት',
      'ወርሃዊ / ዓመታዊ ክፍያ',
      'ስልክ ቁጥር',
    ],
    sampleRow: [
      'አበበ ከበደ ተሰማ',
      'ሕዳሴ ቤተሰብ',
      'ወ',
      'አማራ',
      '2018',
      'ሙሉ አባል',
      'አባል',
      '54.28 ብር / ወር',
      '+251-900-000004',
    ],
  },
  {
    key: 'form7',
    shortLabel: 'ቅጽ 7',
    title: 'ቅጽ 7 — የስብሰባ አቴንዳንስ እና የሩብ ዓመት አፈጻጸም ማጠቃለያ ፎርም',
    headers: [
      'ተ.ቁ',
      'የቤተሰብ ስም',
      'የመድረኩ ዓይነት',
      'የተካሄደበት ቀን',
      'መገኘት የነበረባቸው',
      'የተገኙ አባላት',
      'የተሳትፎ ምጣኔ (%)',
    ],
    sampleRow: ['ሕዳሴ ቤተሰብ', 'ሳምንታዊ የቤተሰብ ውይይት', '2026-01-22', '35', '32', '91.4%'],
  },
  {
    key: 'form8',
    shortLabel: 'ቅጽ 8',
    title: 'ቅጽ 8 — የሕብረት እና የቤተሰቦች የድጋፍ፣ የክትትል እና የግብረ-መልስ ማጠቃለያ ፎርም',
    headers: [
      'ተ.ቁ',
      'የታለመው ዘርፍ / ቤተሰብ',
      'የክትትል ርዕሰ ጉዳይ',
      'ቀን',
      'ኃላፊ',
      'የግብረ-መልስ ማጠቃለያ',
      'ሁኔታ',
    ],
    sampleRow: [
      'ሕዳሴ ቤተሰብ',
      'የአባላት መረጃ ማሟላትና ወርሃዊ መዋጮ ክትትል',
      '2026-01-25',
      'እቴነሽ ገመዳ ሮባ',
      'መረጃው በአግባቡ ተደራጅቶ ቀርቧል',
      'ተጠናቋል',
    ],
  },
];

interface MappedTableRow {
  id: string;
  cells: string[];
  family?: string;
  gender?: string;
  rowStatus: 'APPROVED' | 'PENDING';
  approvedBy?: string;
  approvedDate?: string;
}

function normalizeGender(val: string): 'ወ' | 'ሴ' {
  const clean = val.trim();
  return clean === 'ሴ' || clean.includes('ሴት') ? 'ሴ' : 'ወ';
}

function normalizeMemberStatus(val: string): 'ሙሉ አባል' | 'ዕጩ አባል' {
  const clean = val.trim();
  return clean.includes('ዕጩ') ? 'ዕጩ አባል' : 'ሙሉ አባል';
}

function normalizeForm8Status(
  val: string
): 'ተጠናቋል' | 'በሂደት ላይ' | 'ክትትል ያስፈልጋል' {
  const clean = val.trim();
  if (clean.includes('ተጠናቋል')) return 'ተጠናቋል';
  if (clean.includes('ክትትል')) return 'ክትትል ያስፈልጋል';
  return 'በሂደት ላይ';
}

function normalizeFamilyName(val: string): string {
  const clean = val.trim();
  const matched = HIBRET_FAMILIES_META.find((f) => clean.includes(f.nameAm.split(' ')[0]));
  return matched ? matched.nameAm : clean || HIBRET_FAMILIES_META[0].nameAm;
}

function mapCellsToRowData(
  key: OfficialFormKey,
  cells: string[],
  fallbackDate: string
): Record<string, unknown> {
  const c = (idx: number, fallback = '-') => {
    const val = (cells[idx] ?? '').trim();
    return val || fallback;
  };
  switch (key) {
    case 'form1':
      return {
        fullName: c(0, 'ያልተገለጸ'),
        gender: normalizeGender(cells[1] ?? ''),
        ethnicity: c(2),
        educationLevelAndType: c(3),
        workplace: c(4),
        responsibility: c(5),
        salary: c(6),
        address: c(7),
        phone: c(8),
      };
    case 'form2':
      return {
        fullName: c(0, 'ያልተገለጸ'),
        gender: normalizeGender(cells[1] ?? ''),
        ethnicity: c(2),
        educationLevel: c(3),
        workplace: c(4),
        assignedFamily: normalizeFamilyName(cells[5] ?? ''),
        recruitedDate: c(6, fallbackDate),
        phone: c(7),
      };
    case 'form3':
      return {
        fullName: c(0, 'ያልተገለጸ'),
        gender: normalizeGender(cells[1] ?? ''),
        ethnicity: c(2),
        educationLevelAndType: c(3),
        workplaceAndRole: c(4),
        strengths: c(5),
        weaknesses: c(6),
        decision: c(7, 'ጸድቋል'),
        decisionDate: c(8, fallbackDate),
      };
    case 'form4A':
      return {
        fullName: c(0, 'ያልተገለጸ'),
        gender: normalizeGender(cells[1] ?? ''),
        ethnicity: c(2),
        educationLevel: c(3),
        educationType: c(4),
        workplace: c(5),
        responsibility: c(6, 'አባል'),
        salary: c(7),
        membershipYear: c(8, '2018'),
      };
    case 'form4B':
      return {
        fullName: c(0, 'ያልተገለጸ'),
        organizedFamily: normalizeFamilyName(cells[1] ?? ''),
        partyResponsibility: c(2, 'አባል'),
        netSalary: c(3),
        paymentPercent: c(4, '0.6%'),
        paymentBirr: c(5, '54.28'),
        address: c(6),
        phone: c(7),
      };
    case 'form5':
      return {
        leaderFullName: c(0, 'ያልተገለጸ'),
        unionResponsibility: c(1, 'የሕብረት አመራር'),
        phone: c(2),
        ethnicity: c(3),
        meetingDayAndTime: c(4, 'ሐሙስ 10፡00'),
      };
    case 'form6':
      return {
        fullName: c(0, 'ያልተገለጸ'),
        familyName: normalizeFamilyName(cells[1] ?? ''),
        gender: normalizeGender(cells[2] ?? ''),
        ethnicity: c(3),
        membershipYear: c(4, '2018'),
        memberStatus: normalizeMemberStatus(cells[5] ?? ''),
        orgResponsibility: c(6, 'አባል'),
        paymentDisplay: c(7, '54.28 ብር / ወር'),
        phone: c(8),
      };
    case 'form7': {
      const expected = Math.max(
        0,
        Number(String(cells[3] ?? '').replace(/[^0-9.]/g, '')) || 0
      );
      const attended = Math.max(
        0,
        Number(String(cells[4] ?? '').replace(/[^0-9.]/g, '')) || 0
      );
      return {
        familyName: normalizeFamilyName(cells[0] ?? ''),
        forumType: c(1, 'ሳምንታዊ ውይይት'),
        heldDate: c(2, fallbackDate),
        expectedCount: expected,
        attendedCount: attended,
      };
    }
    case 'form8':
      return {
        targetScope: c(0, 'ጠቅላላ ሕብረት'),
        followUpTopic: c(1, 'የክትትል ጉዳይ'),
        date: c(2, fallbackDate),
        responsiblePerson: c(3),
        feedbackSummary: c(4),
        status: normalizeForm8Status(cells[5] ?? ''),
      };
  }
}

function mapFormRowsForKey(
  key: OfficialFormKey,
  forms: ReturnType<typeof useApp>['forms'],
  formApprovedByDefault?: boolean
): MappedTableRow[] {
  const build = (
    r: FormRowApprovalFields & { id: string },
    cells: string[],
    family?: string,
    gender?: string
  ): MappedTableRow => {
    const resolvedStatus: 'APPROVED' | 'PENDING' =
      r.rowStatus === 'APPROVED' || (!r.rowStatus && formApprovedByDefault)
        ? 'APPROVED'
        : 'PENDING';
    return {
      id: r.id,
      cells,
      family,
      gender,
      rowStatus: resolvedStatus,
      approvedBy: r.approvedBy,
      approvedDate: r.approvedDate,
    };
  };

  switch (key) {
    case 'form1':
      return forms.form1.map((r) =>
        build(
          r,
          [
            r.fullName,
            r.gender,
            r.ethnicity,
            r.educationLevelAndType,
            r.workplace,
            r.responsibility,
            r.salary,
            r.address,
            r.phone,
          ],
          undefined,
          r.gender
        )
      );
    case 'form2':
      return forms.form2.map((r) =>
        build(
          r,
          [
            r.fullName,
            r.gender,
            r.ethnicity,
            r.educationLevel,
            r.workplace,
            r.assignedFamily,
            r.recruitedDate,
            r.phone,
          ],
          r.assignedFamily,
          r.gender
        )
      );
    case 'form3':
      return forms.form3.map((r) =>
        build(
          r,
          [
            r.fullName,
            r.gender,
            r.ethnicity,
            r.educationLevelAndType,
            r.workplaceAndRole,
            r.strengths,
            r.weaknesses,
            r.decision,
            r.decisionDate,
          ],
          undefined,
          r.gender
        )
      );
    case 'form4A':
      return forms.form4A.map((r) =>
        build(
          r,
          [
            r.fullName,
            r.gender,
            r.ethnicity,
            r.educationLevel,
            r.educationType,
            r.workplace,
            r.responsibility,
            r.salary,
            r.membershipYear,
          ],
          undefined,
          r.gender
        )
      );
    case 'form4B':
      return forms.form4B.map((r) =>
        build(
          r,
          [
            r.fullName,
            r.organizedFamily,
            r.partyResponsibility,
            r.netSalary,
            r.paymentPercent,
            r.paymentBirr,
            r.address,
            r.phone,
          ],
          r.organizedFamily
        )
      );
    case 'form5':
      return forms.form5.map((r) =>
        build(r, [
          r.leaderFullName,
          r.unionResponsibility,
          r.phone,
          r.ethnicity,
          r.meetingDayAndTime,
        ])
      );
    case 'form6':
      return forms.form6.map((r) =>
        build(
          r,
          [
            r.fullName,
            r.familyName,
            r.gender,
            r.ethnicity,
            r.membershipYear,
            r.memberStatus,
            r.orgResponsibility,
            r.paymentDisplay,
            r.phone,
          ],
          r.familyName,
          r.gender
        )
      );
    case 'form7':
      return forms.form7.map((r) => {
        const pct =
          r.expectedCount > 0
            ? `${((r.attendedCount / r.expectedCount) * 100).toFixed(1)}%`
            : '0%';
        return build(
          r,
          [
            r.familyName,
            r.forumType,
            r.heldDate,
            String(r.expectedCount),
            String(r.attendedCount),
            pct,
          ],
          r.familyName
        );
      });
    case 'form8':
      return forms.form8.map((r) =>
        build(r, [
          r.targetScope,
          r.followUpTopic,
          r.date,
          r.responsiblePerson,
          r.feedbackSummary,
          r.status,
        ])
      );
  }
}

export const OrganizationFormsModule: React.FC = () => {
  const {
    currentAccount,
    isSupervisor,
    forms,
    formApprovals,
    todayDate,
    addFormRow,
    updateFormRow,
    approveFormRow,
    approveOfficialForm,
    bulkAddFormRows,
    batchApproveFormRows,
    batchDeleteFormRows,
    deleteFormRow,
  } = useApp();

  const canManageForms =
    isSupervisor ||
    (currentAccount?.role === 'COORDINATOR' &&
      currentAccount?.sectorId === 'organization');

  const importInputRef = useRef<HTMLInputElement | null>(null);

  const [activeKey, setActiveKey] = useState<OfficialFormKey>('form6');
  const [search, setSearch] = useState('');
  const [familyFilter, setFamilyFilter] = useState<string>('ALL');
  const [genderFilter, setGenderFilter] = useState<'ALL' | 'ወ' | 'ሴ'>('ALL');
  const [approvalFilter, setApprovalFilter] = useState<
    'ALL' | 'APPROVED' | 'PENDING'
  >('ALL');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingRowId, setEditingRowId] = useState<string | null>(null);
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Direct inline row editing inside the table
  const [inlineEditRowId, setInlineEditRowId] = useState<string | null>(null);
  const [inlineCells, setInlineCells] = useState<string[]>([]);
  const [inlineSaving, setInlineSaving] = useState(false);

  // Multi-select checkboxes & batch controls
  const [selectedRowIds, setSelectedRowIds] = useState<string[]>([]);
  const [confirmBatchDelete, setConfirmBatchDelete] = useState(false);
  const [batchBusy, setBatchBusy] = useState(false);

  // Import/export feedback banner
  const [feedbackBanner, setFeedbackBanner] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Shared draft fields for modal / quick entry
  const [fFullName, setFFullName] = useState('');
  const [fGender, setFGender] = useState<'ወ' | 'ሴ'>('ወ');
  const [fEthnicity, setFEthnicity] = useState('');
  const [fEduLevel, setFEduLevel] = useState('');
  const [fEduType, setFEduType] = useState('');
  const [fWorkplace, setFWorkplace] = useState('');
  const [fRole, setFRole] = useState('');
  const [fSalary, setFSalary] = useState('');
  const [fAddress, setFAddress] = useState('አቃቂ ቃሊቲ / ወረዳ 12');
  const [fPhone, setFPhone] = useState('');
  const [fFamily, setFFamily] = useState(HIBRET_FAMILIES_META[0].nameAm);
  const [fDate, setFDate] = useState(todayDate);
  const [fStrengths, setFStrengths] = useState('');
  const [fWeaknesses, setFWeaknesses] = useState('');
  const [fDecision, setFDecision] = useState('ጸድቋል');
  const [fYear, setFYear] = useState('2018');
  const [fPercent, setFPercent] = useState('0.6%');
  const [fPaymentBirr, setFPaymentBirr] = useState('54.28');
  const [fMeetingTime, setFMeetingTime] = useState('ሐሙስ 10፡00');
  const [fMemberStatus, setFMemberStatus] = useState<'ሙሉ አባል' | 'ዕጩ አባል'>(
    'ሙሉ አባል'
  );
  const [fForumType, setFForumType] = useState('ሳምንታዊ የቤተሰብ ውይይት');
  const [fExpected, setFExpected] = useState('35');
  const [fAttended, setFAttended] = useState('32');
  const [fTargetScope, setFTargetScope] = useState('ሕዳሴ ቤተሰብ');
  const [fFollowUpTopic, setFFollowUpTopic] = useState('');
  const [fResponsiblePerson, setFResponsiblePerson] = useState('');
  const [fFeedbackSummary, setFFeedbackSummary] = useState('');
  const [fForm8Status, setFForm8Status] = useState<
    'ተጠናቋል' | 'በሂደት ላይ' | 'ክትትል ያስፈልጋል'
  >('በሂደት ላይ');

  const activeMeta = useMemo(
    () => FORM_TABS.find((t) => t.key === activeKey) ?? FORM_TABS[0],
    [activeKey]
  );

  const activeFormApproval = formApprovals[activeKey];

  const overallOverview = useMemo(() => {
    const totalForms = FORM_TABS.length;
    const approvedForms = FORM_TABS.filter((t) =>
      Boolean(formApprovals[t.key]?.approved)
    ).length;
    const totalAllRows = FORM_TABS.reduce(
      (sum, t) => sum + forms[t.key].length,
      0
    );
    return { totalForms, approvedForms, totalAllRows };
  }, [forms, formApprovals]);

  const supportsFamilyFilter =
    activeKey === 'form2' ||
    activeKey === 'form4B' ||
    activeKey === 'form6' ||
    activeKey === 'form7';

  const supportsGenderFilter =
    activeKey === 'form1' ||
    activeKey === 'form2' ||
    activeKey === 'form3' ||
    activeKey === 'form4A' ||
    activeKey === 'form6';

  const { totalCount, approvedCount, pendingCount, tableRows } = useMemo(() => {
    const q = search.trim().toLowerCase();
    const raw = mapFormRowsForKey(
      activeKey,
      forms,
      Boolean(activeFormApproval?.approved)
    );

    const approvedTotal = raw.filter((r) => r.rowStatus === 'APPROVED').length;
    const pendingTotal = raw.length - approvedTotal;

    const filtered = raw.filter((row) => {
      if (
        supportsFamilyFilter &&
        familyFilter !== 'ALL' &&
        row.family !== familyFilter
      ) {
        return false;
      }
      if (
        supportsGenderFilter &&
        genderFilter !== 'ALL' &&
        row.gender !== genderFilter
      ) {
        return false;
      }
      if (approvalFilter !== 'ALL' && row.rowStatus !== approvalFilter) {
        return false;
      }
      if (q && !row.cells.some((c) => c.toLowerCase().includes(q))) {
        return false;
      }
      return true;
    });

    return {
      totalCount: raw.length,
      approvedCount: approvedTotal,
      pendingCount: pendingTotal,
      tableRows: filtered,
    };
  }, [
    activeKey,
    forms,
    activeFormApproval,
    search,
    familyFilter,
    genderFilter,
    approvalFilter,
    supportsFamilyFilter,
    supportsGenderFilter,
  ]);

  const selectedIdSet = useMemo(
    () => new Set(selectedRowIds),
    [selectedRowIds]
  );

  const visibleRowIds = useMemo(
    () => tableRows.map((r) => r.id),
    [tableRows]
  );

  const allVisibleSelected =
    visibleRowIds.length > 0 &&
    visibleRowIds.every((id) => selectedIdSet.has(id));

  const toggleSelectAllVisible = () => {
    setConfirmBatchDelete(false);
    if (allVisibleSelected) {
      const visibleSet = new Set(visibleRowIds);
      setSelectedRowIds((prev) => prev.filter((id) => !visibleSet.has(id)));
    } else {
      setSelectedRowIds((prev) => Array.from(new Set([...prev, ...visibleRowIds])));
    }
  };

  const toggleSelectRow = (rowId: string) => {
    setConfirmBatchDelete(false);
    setSelectedRowIds((prev) =>
      prev.includes(rowId) ? prev.filter((id) => id !== rowId) : [...prev, rowId]
    );
  };

  const resetModalFields = () => {
    setEditingRowId(null);
    setFFullName('');
    setFGender('ወ');
    setFEthnicity('');
    setFEduLevel('');
    setFEduType('');
    setFWorkplace('');
    setFRole('');
    setFSalary('');
    setFAddress('አቃቂ ቃሊቲ / ወረዳ 12');
    setFPhone('');
    setFFamily(HIBRET_FAMILIES_META[0].nameAm);
    setFDate(todayDate);
    setFStrengths('');
    setFWeaknesses('');
    setFDecision('ጸድቋል');
    setFYear('2018');
    setFPercent('0.6%');
    setFPaymentBirr('54.28');
    setFMeetingTime('ሐሙስ 10፡00');
    setFMemberStatus('ሙሉ አባል');
    setFForumType('ሳምንታዊ የቤተሰብ ውይይት');
    setFExpected('35');
    setFAttended('32');
    setFTargetScope('ሕዳሴ ቤተሰብ');
    setFFollowUpTopic('');
    setFResponsiblePerson('');
    setFFeedbackSummary('');
    setFForm8Status('በሂደት ላይ');
  };

  const populateFieldsFromRow = (rowId: string, asDuplicate: boolean) => {
    resetModalFields();
    setEditingRowId(asDuplicate ? null : rowId);

    switch (activeKey) {
      case 'form1': {
        const r = forms.form1.find((x) => x.id === rowId);
        if (!r) return;
        setFFullName(r.fullName);
        setFGender(r.gender);
        setFEthnicity(r.ethnicity);
        setFEduLevel(r.educationLevelAndType);
        setFEduType('');
        setFWorkplace(r.workplace);
        setFRole(r.responsibility);
        setFSalary(r.salary);
        setFAddress(r.address);
        setFPhone(r.phone);
        break;
      }
      case 'form2': {
        const r = forms.form2.find((x) => x.id === rowId);
        if (!r) return;
        setFFullName(r.fullName);
        setFGender(r.gender);
        setFEthnicity(r.ethnicity);
        setFEduLevel(r.educationLevel);
        setFWorkplace(r.workplace);
        setFFamily(r.assignedFamily);
        setFDate(r.recruitedDate);
        setFPhone(r.phone);
        break;
      }
      case 'form3': {
        const r = forms.form3.find((x) => x.id === rowId);
        if (!r) return;
        setFFullName(r.fullName);
        setFGender(r.gender);
        setFEthnicity(r.ethnicity);
        setFEduLevel(r.educationLevelAndType);
        setFEduType('');
        const [wp, rl] = r.workplaceAndRole.split(' / ');
        setFWorkplace(wp || r.workplaceAndRole);
        setFRole(rl || '');
        setFStrengths(r.strengths);
        setFWeaknesses(r.weaknesses);
        setFDecision(r.decision);
        setFDate(r.decisionDate);
        break;
      }
      case 'form4A': {
        const r = forms.form4A.find((x) => x.id === rowId);
        if (!r) return;
        setFFullName(r.fullName);
        setFGender(r.gender);
        setFEthnicity(r.ethnicity);
        setFEduLevel(r.educationLevel);
        setFEduType(r.educationType);
        setFWorkplace(r.workplace);
        setFRole(r.responsibility);
        setFSalary(r.salary);
        setFYear(r.membershipYear);
        break;
      }
      case 'form4B': {
        const r = forms.form4B.find((x) => x.id === rowId);
        if (!r) return;
        setFFullName(r.fullName);
        setFFamily(r.organizedFamily);
        setFRole(r.partyResponsibility);
        setFSalary(r.netSalary);
        setFPercent(r.paymentPercent);
        setFPaymentBirr(r.paymentBirr);
        setFAddress(r.address);
        setFPhone(r.phone);
        break;
      }
      case 'form5': {
        const r = forms.form5.find((x) => x.id === rowId);
        if (!r) return;
        setFFullName(r.leaderFullName);
        setFRole(r.unionResponsibility);
        setFPhone(r.phone);
        setFEthnicity(r.ethnicity);
        setFMeetingTime(r.meetingDayAndTime);
        break;
      }
      case 'form6': {
        const r = forms.form6.find((x) => x.id === rowId);
        if (!r) return;
        setFFullName(r.fullName);
        setFFamily(r.familyName);
        setFGender(r.gender);
        setFEthnicity(r.ethnicity);
        setFYear(r.membershipYear);
        setFMemberStatus(r.memberStatus);
        setFRole(r.orgResponsibility);
        setFPaymentBirr(r.paymentDisplay.replace(/[^0-9.]/g, '') || '54.28');
        setFPhone(r.phone);
        break;
      }
      case 'form7': {
        const r = forms.form7.find((x) => x.id === rowId);
        if (!r) return;
        setFFamily(r.familyName);
        setFForumType(r.forumType);
        setFDate(r.heldDate);
        setFExpected(String(r.expectedCount));
        setFAttended(String(r.attendedCount));
        break;
      }
      case 'form8': {
        const r = forms.form8.find((x) => x.id === rowId);
        if (!r) return;
        setFTargetScope(r.targetScope);
        setFFollowUpTopic(r.followUpTopic);
        setFDate(r.date);
        setFResponsiblePerson(r.responsiblePerson);
        setFFeedbackSummary(r.feedbackSummary);
        setFForm8Status(r.status);
        break;
      }
    }
    setModalOpen(true);
  };

  const openAddModal = () => {
    resetModalFields();
    setModalOpen(true);
  };

  const openEditRowModal = (rowId: string) => {
    populateFieldsFromRow(rowId, false);
  };

  const openDuplicateRowModal = (rowId: string) => {
    populateFieldsFromRow(rowId, true);
  };

  const startInlineEdit = (row: MappedTableRow) => {
    if (!canManageForms) return;
    setInlineEditRowId(row.id);
    setInlineCells([...row.cells]);
  };

  const cancelInlineEdit = () => {
    setInlineEditRowId(null);
    setInlineCells([]);
  };

  const handleSaveInlineEdit = async (rowId: string) => {
    if (inlineSaving) return;
    setInlineSaving(true);
    try {
      const updates = mapCellsToRowData(activeKey, inlineCells, todayDate);
      await updateFormRow(activeKey, rowId, updates);
      setInlineEditRowId(null);
      setInlineCells([]);
      setFeedbackBanner({
        type: 'success',
        text: `${activeMeta.shortLabel} ላይ የተስተካከለው ረድፍ በተሳካ ሁኔታ ተቀምጧል።`,
      });
    } catch (err) {
      setFeedbackBanner({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'ረድፉን ማስተካከል አልተቻለም።',
      });
    } finally {
      setInlineSaving(false);
    }
  };

  const handleAutoCalcForm4BPremium = () => {
    const sal = Number(fSalary.replace(/[^0-9.]/g, ''));
    const pct = Number(fPercent.replace(/[^0-9.]/g, ''));
    if (sal > 0 && pct > 0) {
      setFPaymentBirr(((sal * pct) / 100).toFixed(2));
    }
  };

  const buildRowPayload = () => {
    switch (activeKey) {
      case 'form1':
        return {
          key: 'form1' as const,
          data: {
            fullName: fFullName.trim(),
            gender: fGender,
            ethnicity: fEthnicity.trim() || '-',
            educationLevelAndType:
              `${fEduLevel.trim()} ${fEduType.trim()}`.trim() || '-',
            workplace: fWorkplace.trim() || '-',
            responsibility: fRole.trim() || '-',
            salary: fSalary.trim() || '-',
            address: fAddress.trim() || '-',
            phone: fPhone.trim() || '-',
          } satisfies Omit<
            Form1Row,
            'id' | 'rowStatus' | 'approvedBy' | 'approvedDate'
          >,
        };
      case 'form2':
        return {
          key: 'form2' as const,
          data: {
            fullName: fFullName.trim(),
            gender: fGender,
            ethnicity: fEthnicity.trim() || '-',
            educationLevel: fEduLevel.trim() || '-',
            workplace: fWorkplace.trim() || '-',
            assignedFamily: fFamily,
            recruitedDate: fDate,
            phone: fPhone.trim() || '-',
          } satisfies Omit<
            Form2Row,
            'id' | 'rowStatus' | 'approvedBy' | 'approvedDate'
          >,
        };
      case 'form3':
        return {
          key: 'form3' as const,
          data: {
            fullName: fFullName.trim(),
            gender: fGender,
            ethnicity: fEthnicity.trim() || '-',
            educationLevelAndType:
              `${fEduLevel.trim()} ${fEduType.trim()}`.trim() || '-',
            workplaceAndRole:
              `${fWorkplace.trim()} / ${fRole.trim()}`.trim() || '-',
            strengths: fStrengths.trim() || '-',
            weaknesses: fWeaknesses.trim() || '-',
            decision: fDecision.trim() || 'ጸድቋል',
            decisionDate: fDate,
          } satisfies Omit<
            Form3Row,
            'id' | 'rowStatus' | 'approvedBy' | 'approvedDate'
          >,
        };
      case 'form4A':
        return {
          key: 'form4A' as const,
          data: {
            fullName: fFullName.trim(),
            gender: fGender,
            ethnicity: fEthnicity.trim() || '-',
            educationLevel: fEduLevel.trim() || '-',
            educationType: fEduType.trim() || '-',
            workplace: fWorkplace.trim() || '-',
            responsibility: fRole.trim() || 'አባል',
            salary: fSalary.trim() || '-',
            membershipYear: fYear.trim() || '2018',
          } satisfies Omit<
            Form4ARow,
            'id' | 'rowStatus' | 'approvedBy' | 'approvedDate'
          >,
        };
      case 'form4B':
        return {
          key: 'form4B' as const,
          data: {
            fullName: fFullName.trim(),
            organizedFamily: fFamily,
            partyResponsibility: fRole.trim() || 'አባል',
            netSalary: fSalary.trim() || '-',
            paymentPercent: fPercent.trim() || '0.6%',
            paymentBirr: fPaymentBirr.trim() || '54.28',
            address: fAddress.trim() || '-',
            phone: fPhone.trim() || '-',
          } satisfies Omit<
            Form4BRow,
            'id' | 'rowStatus' | 'approvedBy' | 'approvedDate'
          >,
        };
      case 'form5':
        return {
          key: 'form5' as const,
          data: {
            leaderFullName: fFullName.trim(),
            unionResponsibility: fRole.trim() || 'የሕብረት አመራር',
            phone: fPhone.trim() || '-',
            ethnicity: fEthnicity.trim() || '-',
            meetingDayAndTime: fMeetingTime.trim() || 'ሐሙስ 10፡00',
          } satisfies Omit<
            Form5Row,
            'id' | 'rowStatus' | 'approvedBy' | 'approvedDate'
          >,
        };
      case 'form6':
        return {
          key: 'form6' as const,
          data: {
            fullName: fFullName.trim(),
            familyName: fFamily,
            gender: fGender,
            ethnicity: fEthnicity.trim() || '-',
            membershipYear: fYear.trim() || '2018',
            memberStatus: fMemberStatus,
            orgResponsibility: fRole.trim() || 'አባል',
            paymentDisplay: `${fPaymentBirr.trim() || '54.28'} ብር / ወር`,
            phone: fPhone.trim() || '-',
          } satisfies Omit<
            Form6Row,
            'id' | 'rowStatus' | 'approvedBy' | 'approvedDate'
          >,
        };
      case 'form7':
        return {
          key: 'form7' as const,
          data: {
            familyName: fFamily,
            forumType: fForumType.trim() || 'ሳምንታዊ ውይይት',
            heldDate: fDate,
            expectedCount: Math.max(0, Number(fExpected) || 0),
            attendedCount: Math.max(0, Number(fAttended) || 0),
          } satisfies Omit<
            Form7Row,
            'id' | 'rowStatus' | 'approvedBy' | 'approvedDate'
          >,
        };
      case 'form8':
        return {
          key: 'form8' as const,
          data: {
            targetScope: fTargetScope.trim() || 'ጠቅላላ ሕብረት',
            followUpTopic: fFollowUpTopic.trim(),
            date: fDate,
            responsiblePerson: fResponsiblePerson.trim() || '-',
            feedbackSummary: fFeedbackSummary.trim() || '-',
            status: fForm8Status,
          } satisfies Omit<
            Form8Row,
            'id' | 'rowStatus' | 'approvedBy' | 'approvedDate'
          >,
        };
    }
  };

  const handleSaveRow = async (e: React.FormEvent, fromQuickBar = false) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setFeedbackBanner(null);
    try {
      const payload = buildRowPayload();
      if (editingRowId && !fromQuickBar) {
        await updateFormRow(payload.key, editingRowId, payload.data);
        setFeedbackBanner({
          type: 'success',
          text: `${activeMeta.shortLabel} ላይ ያለው መረጃ ተስተካክሎ ተቀምጧል።`,
        });
      } else {
        await addFormRow(payload.key, payload.data);
        setFeedbackBanner({
          type: 'success',
          text: `አዲስ ረድፍ ወደ ${activeMeta.shortLabel} ተመዝግቧል።`,
        });
      }
      resetModalFields();
      if (!fromQuickBar) {
        setModalOpen(false);
      }
    } catch (err) {
      setFeedbackBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'መረጃውን ማስቀመጥ አልተቻለም።',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const buildApprovalLabel = (
    status: 'APPROVED' | 'PENDING',
    by?: string,
    date?: string
  ) => {
    if (status === 'APPROVED') {
      return by ? `✓ የጸደቀ (${by}${date ? ` · ${date}` : ''})` : '✓ የጸደቀ';
    }
    return 'በመጠባበቅ ላይ';
  };

  const handleExportExcelActive = async (onlySelected = false) => {
    const sourceRows = onlySelected
      ? tableRows.filter((r) => selectedIdSet.has(r.id))
      : tableRows;
    if (sourceRows.length === 0) return;

    const headersWithApproval = [...activeMeta.headers, 'የማጽደቅ ሁኔታ'];
    const rowsWithApproval = sourceRows.map((row, idx) => [
      String(idx + 1),
      ...row.cells,
      buildApprovalLabel(row.rowStatus, row.approvedBy, row.approvedDate),
    ]);
    const approvalBanner = activeFormApproval?.approved
      ? `✓ የጸደቀ${activeFormApproval.approvedBy ? ` (አጽዳቂ፦ ${activeFormApproval.approvedBy}${activeFormApproval.approvedDate ? ` · ${activeFormApproval.approvedDate}` : ''})` : ''}`
      : 'በመጠባበቅ ላይ';

    await exportFormToExcel(
      {
        sheetName: activeMeta.shortLabel,
        title: activeMeta.title,
        approvalLine: approvalBanner,
        headers: headersWithApproval,
        rows: rowsWithApproval,
      },
      onlySelected
        ? `tsinat_w12_${activeMeta.key}_selected`
        : `tsinat_w12_${activeMeta.key}`
    );
    notifySuccess(
      onlySelected
        ? 'የተመረጡት ረድፎች በኤክሴል ተወርደዋል።'
        : 'የዚህ ቅጽ መረጃ በኤክሴል ተወርዷል።'
    );
  };

  const handleExportAllFormsExcel = async () => {
    const sheets: ExcelSheetInput[] = FORM_TABS.map((tab) => {
      const approval = formApprovals[tab.key];
      const mapped = mapFormRowsForKey(
        tab.key,
        forms,
        Boolean(approval?.approved)
      );
      return {
        sheetName: tab.shortLabel,
        title: tab.title,
        approvalLine: approval?.approved
          ? `✓ የጸደቀ${approval.approvedBy ? ` (አጽዳቂ፦ ${approval.approvedBy})` : ''}`
          : 'በመጠባበቅ ላይ',
        headers: [...tab.headers, 'የማጽደቅ ሁኔታ'],
        rows: mapped.map((row, idx) => [
          String(idx + 1),
          ...row.cells,
          buildApprovalLabel(row.rowStatus, row.approvedBy, row.approvedDate),
        ]),
      };
    });

    await exportAllFormsToExcel(sheets, 'tsinat_w12_forms_1_to_8');
    notifySuccess('ሁሉም ቅጾች (1–8) በኤክሴል ተወርደዋል።');
  };

  const handleExportCsv = () => {
    const csvRows = tableRows.map((row, idx) => [
      String(idx + 1),
      ...row.cells,
      buildApprovalLabel(row.rowStatus, row.approvedBy, row.approvedDate),
    ]);
    exportRowsToCsv(
      [...activeMeta.headers, 'የማጽደቅ ሁኔታ'],
      csvRows,
      `tsinat_w12_${activeMeta.key}`
    );
    notifySuccess('የዚህ ቅጽ መረጃ በሰንጠረዥ ፋይል ተወርዷል።');
  };

  const handleDownloadTemplate = async () => {
    await exportFormTemplateToExcel(
      activeMeta.shortLabel,
      activeMeta.headers.slice(1),
      activeMeta.sampleRow,
      `tsinat_w12_${activeMeta.key}`
    );
    notifySuccess('የቅጹ ባዶ አብነት በኤክሴል ተወርዷል።');
  };

  const handleImportSpreadsheet = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !canManageForms) return;

    setBatchBusy(true);
    setFeedbackBanner(null);
    try {
      const parsedRows = await parseSpreadsheetRows(
        file,
        activeMeta.headers.slice(1)
      );
      if (parsedRows.length === 0) {
        setFeedbackBanner({
          type: 'error',
          text: 'ከፋይሉ ውስጥ የሚገባ ረድፍ አልተገኘም። እባክዎ ባዶ የኤክሴል ቅጽ አውርደው በተዘጋጀው አምድ መሠረት ይሙሉ።',
        });
        return;
      }
      const limited = parsedRows.slice(0, 500);
      const mappedObjects = limited.map((cells) =>
        mapCellsToRowData(activeKey, cells, todayDate)
      );
      await bulkAddFormRows(
        activeKey,
        mappedObjects as never
      );
      setFeedbackBanner({
        type: 'success',
        text: `${limited.length} ረድፎች ከ «${file.name}» ወደ ${activeMeta.shortLabel} በተሳካ ሁኔታ ገብተዋል።`,
      });
    } catch (err) {
      setFeedbackBanner({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'የኤክሴል ፋይሉን ማስገባት አልተቻለም።',
      });
    } finally {
      setBatchBusy(false);
    }
  };

  const handleBatchApprove = async (approved: boolean) => {
    if (!isSupervisor || selectedRowIds.length === 0 || batchBusy) return;
    setBatchBusy(true);
    setFeedbackBanner(null);
    try {
      await batchApproveFormRows(activeKey, selectedRowIds, approved);
      setFeedbackBanner({
        type: 'success',
        text: approved
          ? `${selectedRowIds.length} የተመረጡ ረድፎች ✓ የጸደቀ ምልክት ተሰጥቷቸዋል።`
          : `${selectedRowIds.length} የተመረጡ ረድፎች ማጽደቅ ተነስቷል።`,
      });
      setSelectedRowIds([]);
    } catch (err) {
      setFeedbackBanner({
        type: 'error',
        text:
          err instanceof Error ? err.message : 'የተመረጡትን ማጽደቅ አልተቻለም።',
      });
    } finally {
      setBatchBusy(false);
    }
  };

  const handleBatchDelete = async () => {
    if (!canManageForms || selectedRowIds.length === 0 || batchBusy) return;
    setBatchBusy(true);
    setFeedbackBanner(null);
    try {
      await batchDeleteFormRows(activeKey, selectedRowIds);
      setFeedbackBanner({
        type: 'success',
        text: `${selectedRowIds.length} የተመረጡ ረድፎች ተሰርዘዋል።`,
      });
      setSelectedRowIds([]);
      setConfirmBatchDelete(false);
    } catch (err) {
      setFeedbackBanner({
        type: 'error',
        text:
          err instanceof Error ? err.message : 'የተመረጡትን መሰረዝ አልተቻለም።',
      });
    } finally {
      setBatchBusy(false);
    }
  };

  const renderInlineEditorCell = (colIdx: number, val: string) => {
    const updateCell = (next: string) => {
      setInlineCells((prev) => {
        const copy = [...prev];
        copy[colIdx] = next;
        return copy;
      });
    };

    const inputClass =
      'w-full min-w-[96px] rounded border border-brand-primary/50 bg-white dark:bg-slate-950 px-2 py-1 text-xs text-ink-light dark:text-ink-dark focus:border-brand-primary focus:outline-none';

    // Gender dropdown cells
    const isGenderCol =
      (activeKey === 'form1' && colIdx === 1) ||
      (activeKey === 'form2' && colIdx === 1) ||
      (activeKey === 'form3' && colIdx === 1) ||
      (activeKey === 'form4A' && colIdx === 1) ||
      (activeKey === 'form6' && colIdx === 2);

    if (isGenderCol) {
      return (
        <select
          value={normalizeGender(val)}
          onChange={(e) => updateCell(e.target.value)}
          className={inputClass}
        >
          <option value="ወ">ወ</option>
          <option value="ሴ">ሴ</option>
        </select>
      );
    }

    // Family dropdown cells
    const isFamilyCol =
      (activeKey === 'form2' && colIdx === 5) ||
      (activeKey === 'form4B' && colIdx === 1) ||
      (activeKey === 'form6' && colIdx === 1) ||
      (activeKey === 'form7' && colIdx === 0);

    if (isFamilyCol) {
      return (
        <select
          value={val}
          onChange={(e) => updateCell(e.target.value)}
          className={inputClass}
        >
          {HIBRET_FAMILIES_META.map((fam) => (
            <option key={fam.id} value={fam.nameAm}>
              {fam.nameAm}
            </option>
          ))}
        </select>
      );
    }

    // Form 6 member status
    if (activeKey === 'form6' && colIdx === 5) {
      return (
        <select
          value={normalizeMemberStatus(val)}
          onChange={(e) => updateCell(e.target.value)}
          className={inputClass}
        >
          <option value="ሙሉ አባል">ሙሉ አባል</option>
          <option value="ዕጩ አባል">ዕጩ አባል</option>
        </select>
      );
    }

    // Form 8 status
    if (activeKey === 'form8' && colIdx === 5) {
      return (
        <select
          value={normalizeForm8Status(val)}
          onChange={(e) => updateCell(e.target.value)}
          className={inputClass}
        >
          <option value="በሂደት ላይ">በሂደት ላይ</option>
          <option value="ተጠናቋል">ተጠናቋል</option>
          <option value="ክትትል ያስፈልጋል">ክትትል ያስፈልጋል</option>
        </select>
      );
    }

    // Date columns
    const isDateCol =
      (activeKey === 'form2' && colIdx === 6) ||
      (activeKey === 'form3' && colIdx === 8) ||
      (activeKey === 'form7' && colIdx === 2) ||
      (activeKey === 'form8' && colIdx === 2);

    if (isDateCol) {
      return (
        <input
          type="date"
          value={val}
          onChange={(e) => updateCell(e.target.value)}
          className={inputClass}
        />
      );
    }

    // Form 7 expected/attended numeric + computed percentage
    if (activeKey === 'form7' && (colIdx === 3 || colIdx === 4)) {
      return (
        <input
          type="number"
          min={0}
          value={val}
          onChange={(e) => updateCell(e.target.value)}
          className="w-20 rounded border border-brand-primary/50 bg-white dark:bg-slate-950 px-2 py-1 text-xs font-mono-tabular text-ink-light dark:text-ink-dark focus:border-brand-primary focus:outline-none"
        />
      );
    }

    if (activeKey === 'form7' && colIdx === 5) {
      const exp = Number(inlineCells[3]) || 0;
      const att = Number(inlineCells[4]) || 0;
      const pct = exp > 0 ? `${((att / exp) * 100).toFixed(1)}%` : '0%';
      return (
        <span className="font-mono-tabular font-semibold text-brand-primary dark:text-brand-primary-light">
          {pct}
        </span>
      );
    }

    return (
      <input
        type="text"
        value={val}
        onChange={(e) => updateCell(e.target.value)}
        className={inputClass}
      />
    );
  };

  const calcForm7Pct =
    Number(fExpected) > 0
      ? `${((Number(fAttended) / Number(fExpected)) * 100).toFixed(1)}%`
      : '0%';

  const activeApprovalPct =
    totalCount > 0 ? Math.round((approvedCount / totalCount) * 100) : 0;

  return (
    <div className="space-y-4">
      {/* 8-Form Overview Strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-800 bg-surface-card-light dark:bg-surface-card-dark px-4 py-3 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold text-ink-muted-light dark:text-ink-muted-dark">
              ጠቅላላ የጸደቁ ቅጾች (1–8)
            </p>
            <p className="text-lg font-bold font-mono-tabular text-emerald-700 dark:text-emerald-400">
              {overallOverview.approvedForms} / {overallOverview.totalForms}
            </p>
          </div>
          <Layers className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
        </div>

        <div className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-800 bg-surface-card-light dark:bg-surface-card-dark px-4 py-3 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold text-ink-muted-light dark:text-ink-muted-dark">
              በሁሉም ቅጾች የተመዘገቡ ረድፎች
            </p>
            <p className="text-lg font-bold font-mono-tabular text-ink-light dark:text-ink-dark">
              {overallOverview.totalAllRows}
            </p>
          </div>
          <Table2 className="h-5 w-5 text-brand-primary dark:text-brand-primary-light" />
        </div>

        <div className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-800 bg-surface-card-light dark:bg-surface-card-dark px-4 py-3 space-y-1.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-semibold text-ink-muted-light dark:text-ink-muted-dark">
              {activeMeta.shortLabel} የማጽደቅ ሂደት
            </span>
            <span className="font-mono-tabular font-bold text-emerald-700 dark:text-emerald-400">
              {approvedCount}/{totalCount} ({activeApprovalPct}%)
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
            <div
              className="h-full rounded-full bg-emerald-600 transition-all duration-300"
              style={{ width: `${activeApprovalPct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Form Selector Tabs (ቅጽ 1 – ቅጽ 8) */}
      <div className="flex flex-wrap gap-1.5 rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-800 bg-surface-light dark:bg-surface-dark p-1.5">
        {FORM_TABS.map((t) => {
          const active = t.key === activeKey;
          const approved = Boolean(formApprovals[t.key]?.approved);
          const count = forms[t.key].length;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => {
                setActiveKey(t.key);
                setSearch('');
                setFamilyFilter('ALL');
                setGenderFilter('ALL');
                setApprovalFilter('ALL');
                setSelectedRowIds([]);
                setConfirmBatchDelete(false);
                setFeedbackBanner(null);
                cancelInlineEdit();
                resetModalFields();
              }}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'bg-brand-primary text-white'
                  : 'text-ink-muted-light dark:text-ink-muted-dark hover:bg-white dark:hover:bg-slate-800 hover:text-ink-light dark:hover:text-ink-dark'
              }`}
            >
              <span>{t.shortLabel}</span>
              <span
                className={`rounded px-1.5 py-0.5 text-[10px] font-mono-tabular ${
                  active
                    ? 'bg-white/20 text-white'
                    : 'bg-slate-200/70 dark:bg-slate-800 text-ink-muted-light dark:text-ink-muted-dark'
                }`}
              >
                {count}
              </span>
              {approved && (
                <span
                  className={
                    active
                      ? 'text-emerald-200'
                      : 'text-emerald-600 dark:text-emerald-400'
                  }
                  title="✓ የጸደቀ"
                >
                  ✓
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Form Header, Approval Banner & Excel Import/Export Actions */}
      <div className="rounded-[var(--radius-card)] border border-slate-200 dark:border-slate-800 bg-surface-card-light dark:bg-surface-card-dark p-5 shadow-[var(--shadow-card)] space-y-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <FileSpreadsheet className="h-4 w-4 text-brand-primary dark:text-brand-primary-light shrink-0" />
              <h3 className="font-display text-base font-bold text-ink-light dark:text-ink-dark">
                {activeMeta.title}
              </h3>
              {activeFormApproval?.approved ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 px-2.5 py-0.5 text-xs font-bold text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>የጸደቀ</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 px-2.5 py-0.5 text-xs font-semibold text-amber-700 dark:text-amber-300">
                  <Clock className="h-3.5 w-3.5" />
                  <span>ለማጽደቅ በመጠባበቅ ላይ</span>
                </span>
              )}
            </div>
            <p className="text-xs font-mono-tabular text-ink-muted-light dark:text-ink-muted-dark">
              የተገኙ ረድፎች፦ {tableRows.length} ከ {totalCount} · የጸደቁ፦{' '}
              {approvedCount} · በመጠባበቅ ላይ፦ {pendingCount}
              {activeFormApproval?.approved && activeFormApproval.approvedBy
                ? ` · አጽዳቂ፦ ${activeFormApproval.approvedBy} (${activeFormApproval.approvedDate ?? ''})`
                : ''}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canManageForms && (
              <>
                <button
                  type="button"
                  onClick={openAddModal}
                  className="inline-flex items-center gap-1.5 rounded-[var(--radius-control)] bg-brand-primary px-3.5 py-2 text-xs font-semibold text-white hover:bg-brand-primary-hover whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>አዲስ መዝግብ</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    resetModalFields();
                    setQuickAddOpen((v) => !v);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-[var(--radius-control)] border px-3 py-2 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                    quickAddOpen
                      ? 'border-brand-primary bg-brand-primary-soft dark:bg-brand-primary/20 text-brand-primary dark:text-brand-primary-light'
                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-ink-light dark:text-ink-dark hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <span>ፈጣን መሙያ</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void handleDownloadTemplate();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-ink-light dark:text-ink-dark hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
                  title="የተዘጋጀ ባዶ የኤክሴል ቅጽ አውርድ"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5 text-brand-primary dark:text-brand-primary-light" />
                  <span>ባዶ የኤክሴል ቅጽ</span>
                </button>
                <button
                  type="button"
                  disabled={batchBusy}
                  onClick={() => importInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-ink-light dark:text-ink-dark hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
                  title="ከኤክሴል ወይም ሰንጠረዥ ፋይል በብዛት አስገባ"
                >
                  <FileUp className="h-3.5 w-3.5 text-brand-primary dark:text-brand-primary-light" />
                  <span>ከኤክሴል አስገባ</span>
                </button>
                <input
                  ref={importInputRef}
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange={(e) => {
                    void handleImportSpreadsheet(e);
                  }}
                  className="hidden"
                />
              </>
            )}

            {isSupervisor && (
              <button
                type="button"
                onClick={() => {
                  void approveOfficialForm(
                    activeKey,
                    !activeFormApproval?.approved,
                    true
                  );
                }}
                className={`inline-flex items-center gap-1.5 rounded-[var(--radius-control)] px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                  activeFormApproval?.approved
                    ? 'border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100'
                    : 'bg-emerald-600 text-white hover:bg-emerald-700'
                }`}
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>
                  {activeFormApproval?.approved
                    ? '✓ የጸደቀ (ማጽደቁን አንሳ)'
                    : 'ቅጹን አጽድቅ (✓ የጸደቀ)'}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                void handleExportExcelActive(false);
              }}
              className="inline-flex items-center gap-1.5 rounded-[var(--radius-control)] border border-brand-primary/30 bg-brand-primary-soft dark:bg-brand-primary/20 px-3.5 py-2 text-xs font-semibold text-brand-primary dark:text-brand-primary-light hover:bg-brand-primary/15 dark:hover:bg-brand-primary/30 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              <span>በኤክሴል አውርድ</span>
            </button>

            <button
              type="button"
              onClick={() => {
                void handleExportAllFormsExcel();
              }}
              className="inline-flex items-center gap-1.5 rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-ink-light dark:text-ink-dark hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>ሁሉንም (1–8) በኤክሴል</span>
            </button>

            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1 rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 text-xs font-semibold text-ink-muted-light dark:text-ink-muted-dark hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>በሰንጠረዥ ፋይል</span>
            </button>
          </div>
        </div>

        {/* Inline Feedback Message */}
        {feedbackBanner && (
          <div
            className={`flex items-center justify-between gap-2 rounded-[var(--radius-control)] border px-3.5 py-2 text-xs font-medium ${
              feedbackBanner.type === 'success'
                ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300'
                : 'border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300'
            }`}
          >
            <span>{feedbackBanner.text}</span>
            <button
              type="button"
              onClick={() => setFeedbackBanner(null)}
              className="p-0.5 hover:opacity-70 cursor-pointer"
              aria-label="መልዕክቱን ዝጋ"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Complete Inline Quick Row Entry Bar (Every Column of Active Form) */}
        {canManageForms && quickAddOpen && (
          <form
            onSubmit={(e) => {
              void handleSaveRow(e, true);
            }}
            className="rounded-[var(--radius-control)] border border-brand-primary/30 bg-brand-primary-soft/25 dark:bg-brand-primary/10 p-4 space-y-3"
          >
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold text-brand-primary dark:text-brand-primary-light">
                {activeMeta.shortLabel} — ሙሉ የፈጣን መሙያ ረድፍ
              </p>
              <button
                type="button"
                onClick={() => setQuickAddOpen(false)}
                className="text-xs text-ink-muted-light dark:text-ink-muted-dark hover:underline cursor-pointer"
              >
                ዝጋ
              </button>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              {activeKey !== 'form7' && activeKey !== 'form8' && (
                <input
                  type="text"
                  required
                  value={fFullName}
                  onChange={(e) => setFFullName(e.target.value)}
                  placeholder="ሙሉ ስም (ከነአያት) *"
                  className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-ink-light dark:text-ink-dark"
                />
              )}

              {(activeKey === 'form1' ||
                activeKey === 'form2' ||
                activeKey === 'form3' ||
                activeKey === 'form4A' ||
                activeKey === 'form6') && (
                <select
                  value={fGender}
                  onChange={(e) => setFGender(e.target.value as 'ወ' | 'ሴ')}
                  className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-ink-light dark:text-ink-dark"
                >
                  <option value="ወ">ፆታ፦ ወ (ወንድ)</option>
                  <option value="ሴ">ፆታ፦ ሴ (ሴት)</option>
                </select>
              )}

              {(activeKey === 'form1' ||
                activeKey === 'form2' ||
                activeKey === 'form3' ||
                activeKey === 'form4A' ||
                activeKey === 'form5' ||
                activeKey === 'form6') && (
                <input
                  type="text"
                  value={fEthnicity}
                  onChange={(e) => setFEthnicity(e.target.value)}
                  placeholder="ብሔር"
                  className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-ink-light dark:text-ink-dark"
                />
              )}

              {(activeKey === 'form2' ||
                activeKey === 'form4B' ||
                activeKey === 'form6' ||
                activeKey === 'form7') && (
                <select
                  value={fFamily}
                  onChange={(e) => setFFamily(e.target.value)}
                  className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-ink-light dark:text-ink-dark"
                >
                  {HIBRET_FAMILIES_META.map((fam) => (
                    <option key={fam.id} value={fam.nameAm}>
                      {fam.nameAm}
                    </option>
                  ))}
                </select>
              )}

              {(activeKey === 'form1' ||
                activeKey === 'form2' ||
                activeKey === 'form3' ||
                activeKey === 'form4A') && (
                <input
                  type="text"
                  value={fEduLevel}
                  onChange={(e) => setFEduLevel(e.target.value)}
                  placeholder="የትምህርት ደረጃ"
                  className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-ink-light dark:text-ink-dark"
                />
              )}

              {(activeKey === 'form1' ||
                activeKey === 'form3' ||
                activeKey === 'form4A') && (
                <input
                  type="text"
                  value={fEduType}
                  onChange={(e) => setFEduType(e.target.value)}
                  placeholder="የትምህርት ዓይነት"
                  className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-ink-light dark:text-ink-dark"
                />
              )}

              {(activeKey === 'form1' ||
                activeKey === 'form2' ||
                activeKey === 'form3' ||
                activeKey === 'form4A') && (
                <input
                  type="text"
                  value={fWorkplace}
                  onChange={(e) => setFWorkplace(e.target.value)}
                  placeholder="የሚሰራበት መ/ቤት"
                  className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-ink-light dark:text-ink-dark"
                />
              )}

              {(activeKey === 'form1' ||
                activeKey === 'form3' ||
                activeKey === 'form4A' ||
                activeKey === 'form4B' ||
                activeKey === 'form5' ||
                activeKey === 'form6') && (
                <input
                  type="text"
                  value={fRole}
                  onChange={(e) => setFRole(e.target.value)}
                  placeholder="ኃላፊነት"
                  className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-ink-light dark:text-ink-dark"
                />
              )}

              {(activeKey === 'form1' ||
                activeKey === 'form4A' ||
                activeKey === 'form4B') && (
                <input
                  type="text"
                  value={fSalary}
                  onChange={(e) => setFSalary(e.target.value)}
                  placeholder={activeKey === 'form4B' ? 'የተጣራ ደመወዝ' : 'ደመወዝ'}
                  className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-ink-light dark:text-ink-dark"
                />
              )}

              {activeKey === 'form4B' && (
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={fPercent}
                    onChange={(e) => setFPercent(e.target.value)}
                    placeholder="በመቶኛ (%)"
                    className="w-24 rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-ink-light dark:text-ink-dark"
                  />
                  <input
                    type="text"
                    value={fPaymentBirr}
                    onChange={(e) => setFPaymentBirr(e.target.value)}
                    placeholder="ክፍያ በብር"
                    className="flex-1 min-w-0 rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-ink-light dark:text-ink-dark"
                  />
                  <button
                    type="button"
                    onClick={handleAutoCalcForm4BPremium}
                    className="rounded-[var(--radius-control)] border border-brand-primary/40 bg-white dark:bg-slate-900 px-2 py-1.5 text-[11px] font-semibold text-brand-primary dark:text-brand-primary-light hover:bg-brand-primary-soft cursor-pointer shrink-0"
                    title="ከደመወዝ እና ከፐርሰንት አስላ"
                  >
                    አስላ
                  </button>
                </div>
              )}

              {(activeKey === 'form4A' || activeKey === 'form6') && (
                <input
                  type="text"
                  value={fYear}
                  onChange={(e) => setFYear(e.target.value)}
                  placeholder="የአባልነት ዘመን (ለምሳሌ 2018)"
                  className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-ink-light dark:text-ink-dark"
                />
              )}

              {activeKey === 'form6' && (
                <>
                  <select
                    value={fMemberStatus}
                    onChange={(e) =>
                      setFMemberStatus(
                        e.target.value as 'ሙሉ አባል' | 'ዕጩ አባል'
                      )
                    }
                    className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-ink-light dark:text-ink-dark"
                  >
                    <option value="ሙሉ አባል">ሙሉ አባል</option>
                    <option value="ዕጩ አባል">ዕጩ አባል</option>
                  </select>
                  <input
                    type="text"
                    value={fPaymentBirr}
                    onChange={(e) => setFPaymentBirr(e.target.value)}
                    placeholder="ወርሃዊ ክፍያ (ብር)"
                    className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-ink-light dark:text-ink-dark"
                  />
                </>
              )}

              {(activeKey === 'form1' || activeKey === 'form4B') && (
                <input
                  type="text"
                  value={fAddress}
                  onChange={(e) => setFAddress(e.target.value)}
                  placeholder="ክ/ከተማ፣ ወረዳና ቤት ቁጥር"
                  className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-ink-light dark:text-ink-dark"
                />
              )}

              {(activeKey === 'form1' ||
                activeKey === 'form2' ||
                activeKey === 'form4B' ||
                activeKey === 'form5' ||
                activeKey === 'form6') && (
                <input
                  type="text"
                  value={fPhone}
                  onChange={(e) => setFPhone(e.target.value)}
                  placeholder="ስልክ (+251-9...)"
                  className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs font-mono-tabular text-ink-light dark:text-ink-dark"
                />
              )}

              {activeKey === 'form2' && (
                <input
                  type="date"
                  value={fDate}
                  onChange={(e) => setFDate(e.target.value)}
                  aria-label="የተመለመለበት ቀን"
                  className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-ink-light dark:text-ink-dark"
                />
              )}

              {activeKey === 'form3' && (
                <>
                  <input
                    type="text"
                    value={fStrengths}
                    onChange={(e) => setFStrengths(e.target.value)}
                    placeholder="ጠንካራ ጎን"
                    className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-ink-light dark:text-ink-dark"
                  />
                  <input
                    type="text"
                    value={fWeaknesses}
                    onChange={(e) => setFWeaknesses(e.target.value)}
                    placeholder="ደካማ ጎን"
                    className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-ink-light dark:text-ink-dark"
                  />
                  <input
                    type="text"
                    value={fDecision}
                    onChange={(e) => setFDecision(e.target.value)}
                    placeholder="የተሰጠ ውሳኔ"
                    className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-ink-light dark:text-ink-dark"
                  />
                  <input
                    type="date"
                    value={fDate}
                    onChange={(e) => setFDate(e.target.value)}
                    aria-label="ውሳኔ የተሰጠበት ቀን"
                    className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-ink-light dark:text-ink-dark"
                  />
                </>
              )}

              {activeKey === 'form5' && (
                <input
                  type="text"
                  value={fMeetingTime}
                  onChange={(e) => setFMeetingTime(e.target.value)}
                  placeholder="የግንኙነት ዕለትና ሰዓት"
                  className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-ink-light dark:text-ink-dark"
                />
              )}

              {activeKey === 'form7' && (
                <>
                  <input
                    type="text"
                    required
                    value={fForumType}
                    onChange={(e) => setFForumType(e.target.value)}
                    placeholder="የመድረኩ ዓይነት *"
                    className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-ink-light dark:text-ink-dark"
                  />
                  <input
                    type="date"
                    required
                    value={fDate}
                    onChange={(e) => setFDate(e.target.value)}
                    className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-ink-light dark:text-ink-dark"
                  />
                  <input
                    type="number"
                    min={1}
                    required
                    value={fExpected}
                    onChange={(e) => setFExpected(e.target.value)}
                    placeholder="መገኘት የነበረባቸው"
                    className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-ink-light dark:text-ink-dark"
                  />
                  <input
                    type="number"
                    min={0}
                    required
                    value={fAttended}
                    onChange={(e) => setFAttended(e.target.value)}
                    placeholder="የተገኙ"
                    className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-ink-light dark:text-ink-dark"
                  />
                </>
              )}

              {activeKey === 'form8' && (
                <>
                  <input
                    type="text"
                    required
                    value={fTargetScope}
                    onChange={(e) => setFTargetScope(e.target.value)}
                    placeholder="የታለመው ዘርፍ / ቤተሰብ *"
                    className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-ink-light dark:text-ink-dark"
                  />
                  <input
                    type="text"
                    required
                    value={fFollowUpTopic}
                    onChange={(e) => setFFollowUpTopic(e.target.value)}
                    placeholder="የክትትል ርዕሰ ጉዳይ *"
                    className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-ink-light dark:text-ink-dark"
                  />
                  <input
                    type="date"
                    required
                    value={fDate}
                    onChange={(e) => setFDate(e.target.value)}
                    className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-ink-light dark:text-ink-dark"
                  />
                  <input
                    type="text"
                    required
                    value={fResponsiblePerson}
                    onChange={(e) => setFResponsiblePerson(e.target.value)}
                    placeholder="ኃላፊ *"
                    className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-ink-light dark:text-ink-dark"
                  />
                  <input
                    type="text"
                    required
                    value={fFeedbackSummary}
                    onChange={(e) => setFFeedbackSummary(e.target.value)}
                    placeholder="የግብረ-መልስ ማጠቃለያ *"
                    className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-ink-light dark:text-ink-dark sm:col-span-2"
                  />
                  <select
                    value={fForm8Status}
                    onChange={(e) =>
                      setFForm8Status(
                        e.target.value as
                          | 'ተጠናቋል'
                          | 'በሂደት ላይ'
                          | 'ክትትል ያስፈልጋል'
                      )
                    }
                    className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-ink-light dark:text-ink-dark"
                  >
                    <option value="በሂደት ላይ">በሂደት ላይ</option>
                    <option value="ተጠናቋል">ተጠናቋል</option>
                    <option value="ክትትል ያስፈልጋል">ክትትል ያስፈልጋል</option>
                  </select>
                </>
              )}
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              {activeKey === 'form7' ? (
                <span className="text-xs font-mono-tabular font-semibold text-brand-primary dark:text-brand-primary-light">
                  የተሳትፎ ምጣኔ፦ {calcForm7Pct}
                </span>
              ) : (
                <span className="text-[11px] text-ink-muted-light dark:text-ink-muted-dark">
                  ከታች ባለው ሰንጠረዥ ላይ ረድፉን በቀጥታ ማስተካከልም ይችላሉ።
                </span>
              )}
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-1.5 rounded-[var(--radius-control)] bg-brand-primary px-4 py-1.5 text-xs font-semibold text-white hover:bg-brand-primary-hover disabled:opacity-60 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{submitting ? 'በማስቀመጥ ላይ...' : 'በሰንጠረዥ ጨምር'}</span>
              </button>
            </div>
          </form>
        )}

        {/* Keyword, Category & Approval Filters */}
        <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 dark:border-slate-800 pt-3">
          <div className="relative flex-1 min-w-[200px] sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="በስም፣ በስልክ ወይም በመረጃ ፈልግ..."
              className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-surface-light dark:bg-surface-dark py-1.5 pl-8 pr-7 text-xs text-ink-light dark:text-ink-dark focus:border-brand-primary focus:outline-none"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-ink-light dark:hover:text-ink-dark cursor-pointer"
                aria-label="ፍለጋን አጽዳ"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {supportsFamilyFilter && (
            <select
              value={familyFilter}
              onChange={(e) => setFamilyFilter(e.target.value)}
              aria-label="በቤተሰብ አጣራ"
              className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-surface-light dark:bg-surface-dark px-2.5 py-1.5 text-xs text-ink-light dark:text-ink-dark focus:border-brand-primary focus:outline-none"
            >
              <option value="ALL">ሁሉም ቤተሰቦች</option>
              {HIBRET_FAMILIES_META.map((fam) => (
                <option key={fam.id} value={fam.nameAm}>
                  {fam.nameAm}
                </option>
              ))}
            </select>
          )}

          {supportsGenderFilter && (
            <select
              value={genderFilter}
              onChange={(e) =>
                setGenderFilter(e.target.value as 'ALL' | 'ወ' | 'ሴ')
              }
              aria-label="በፆታ አጣራ"
              className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-surface-light dark:bg-surface-dark px-2.5 py-1.5 text-xs text-ink-light dark:text-ink-dark focus:border-brand-primary focus:outline-none"
            >
              <option value="ALL">ሁሉም ፆታ</option>
              <option value="ወ">ወ (ወንድ)</option>
              <option value="ሴ">ሴ (ሴት)</option>
            </select>
          )}

          <select
            value={approvalFilter}
            onChange={(e) =>
              setApprovalFilter(
                e.target.value as 'ALL' | 'APPROVED' | 'PENDING'
              )
            }
            aria-label="በማጽደቅ ሁኔታ አጣራ"
            className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-surface-light dark:bg-surface-dark px-2.5 py-1.5 text-xs text-ink-light dark:text-ink-dark focus:border-brand-primary focus:outline-none"
          >
            <option value="ALL">ሁሉም የማጽደቅ ሁኔታ</option>
            <option value="APPROVED">✓ የጸደቁ</option>
            <option value="PENDING">በመጠባበቅ ላይ</option>
          </select>

          {(search ||
            familyFilter !== 'ALL' ||
            genderFilter !== 'ALL' ||
            approvalFilter !== 'ALL') && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setFamilyFilter('ALL');
                setGenderFilter('ALL');
                setApprovalFilter('ALL');
              }}
              className="inline-flex items-center gap-1 rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-semibold text-ink-muted-light dark:text-ink-muted-dark hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" />
              <span>አጽዳ</span>
            </button>
          )}
        </div>

        {/* Multi-Select Batch Action Toolbar */}
        {selectedRowIds.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-control)] border border-brand-primary/30 bg-brand-primary-soft/40 dark:bg-brand-primary/15 px-3.5 py-2.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-brand-primary dark:text-brand-primary-light">
              <span className="font-mono-tabular">
                {selectedRowIds.length} ረድፎች ተመርጠዋል
              </span>
              <button
                type="button"
                onClick={() => {
                  setSelectedRowIds([]);
                  setConfirmBatchDelete(false);
                }}
                className="underline hover:opacity-80 cursor-pointer"
              >
                ምርጫ አጽዳ
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  void handleExportExcelActive(true);
                }}
                className="inline-flex items-center gap-1 rounded-[var(--radius-control)] border border-brand-primary/30 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-brand-primary dark:text-brand-primary-light hover:bg-brand-primary-soft cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>የተመረጡትን በኤክሴል</span>
              </button>

              {isSupervisor && (
                <>
                  <button
                    type="button"
                    disabled={batchBusy}
                    onClick={() => {
                      void handleBatchApprove(true);
                    }}
                    className="inline-flex items-center gap-1 rounded-[var(--radius-control)] bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>የተመረጡትን አጽድቅ</span>
                  </button>
                  <button
                    type="button"
                    disabled={batchBusy}
                    onClick={() => {
                      void handleBatchApprove(false);
                    }}
                    className="inline-flex items-center gap-1 rounded-[var(--radius-control)] border border-emerald-300 dark:border-emerald-800 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 disabled:opacity-60 cursor-pointer"
                  >
                    <span>ማጽደቁን አንሳ</span>
                  </button>
                </>
              )}

              {canManageForms &&
                (!confirmBatchDelete ? (
                  <button
                    type="button"
                    disabled={batchBusy}
                    onClick={() => setConfirmBatchDelete(true)}
                    className="inline-flex items-center gap-1 rounded-[var(--radius-control)] border border-red-200 dark:border-red-900 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 disabled:opacity-60 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>የተመረጡትን ሰርዝ</span>
                  </button>
                ) : (
                  <div className="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={batchBusy}
                      onClick={() => {
                        void handleBatchDelete();
                      }}
                      className="rounded-[var(--radius-control)] bg-red-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60 cursor-pointer"
                    >
                      እርግጠኛ ነኝ ({selectedRowIds.length}) ሰርዝ
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmBatchDelete(false)}
                      className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 text-xs text-ink-muted-light dark:text-ink-muted-dark cursor-pointer"
                    >
                      ይቅር
                    </button>
                  </div>
                ))}
            </div>
          </div>
        )}

        {/* Full Interactive Table */}
        {tableRows.length === 0 ? (
          <div className="rounded-[var(--radius-control)] border border-dashed border-slate-200 dark:border-slate-800 p-10 text-center text-xs text-ink-muted-light dark:text-ink-muted-dark">
            {totalCount > 0
              ? 'በገቡት ፍለጋ እና ማጣሪያ የተገኘ መረጃ የለም።'
              : 'እስካሁን የተመዘገበ መረጃ የለም። አዲስ ረድፍ ለመጨመር «አዲስ መዝግብ»፣ «ፈጣን መሙያ» ወይም «ከኤክሴል አስገባ» የሚለውን ይጫኑ።'}
          </div>
        ) : (
          <div className="max-h-[68vh] overflow-auto rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-800">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 z-10 bg-surface-light dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 text-ink-muted-light dark:text-ink-muted-dark">
                <tr>
                  <th className="w-9 px-3 py-2.5 text-center">
                    <input
                      type="checkbox"
                      checked={allVisibleSelected}
                      onChange={toggleSelectAllVisible}
                      aria-label="ሁሉንም የተጣሩ ረድፎች ምረጥ"
                      className="h-3.5 w-3.5 rounded border-slate-300 text-brand-primary focus:ring-brand-primary cursor-pointer"
                    />
                  </th>
                  {activeMeta.headers.map((h) => (
                    <th
                      key={h}
                      className="px-3 py-2.5 font-semibold whitespace-nowrap"
                    >
                      {h}
                    </th>
                  ))}
                  <th className="px-3 py-2.5 font-semibold whitespace-nowrap">
                    የማጽደቅ ሁኔታ
                  </th>
                  {(canManageForms || isSupervisor) && (
                    <th className="px-3 py-2.5 font-semibold text-right whitespace-nowrap">
                      እርምጃ
                    </th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {tableRows.map((row, idx) => {
                  const isInlineEditing = inlineEditRowId === row.id;
                  const isChecked = selectedIdSet.has(row.id);

                  return (
                    <tr
                      key={row.id}
                      className={
                        isInlineEditing
                          ? 'bg-brand-primary-soft/20 dark:bg-brand-primary/10'
                          : isChecked
                            ? 'bg-brand-primary-soft/10 dark:bg-brand-primary/5'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                      }
                    >
                      <td className="px-3 py-2.5 text-center">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleSelectRow(row.id)}
                          aria-label={`ረድፍ ${idx + 1} ምረጥ`}
                          className="h-3.5 w-3.5 rounded border-slate-300 text-brand-primary focus:ring-brand-primary cursor-pointer"
                        />
                      </td>
                      <td className="px-3 py-2.5 font-mono-tabular text-ink-muted-light dark:text-ink-muted-dark">
                        {idx + 1}
                      </td>
                      {row.cells.map((cell, cIdx) => (
                        <td
                          key={`${row.id}_${cIdx}`}
                          onDoubleClick={() => {
                            if (canManageForms && !isInlineEditing) {
                              startInlineEdit(row);
                            }
                          }}
                          className="px-3 py-2.5 text-ink-light dark:text-ink-dark whitespace-nowrap"
                          title={
                            canManageForms && !isInlineEditing
                              ? 'በቀጥታ ለማስተካከል ሁለት ጊዜ ይጫኑ'
                              : undefined
                          }
                        >
                          {isInlineEditing
                            ? renderInlineEditorCell(cIdx, inlineCells[cIdx] ?? '')
                            : cell}
                        </td>
                      ))}
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        {row.rowStatus === 'APPROVED' ? (
                          <span
                            className="inline-flex items-center gap-1 rounded bg-emerald-50 dark:bg-emerald-950/50 px-2 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-400"
                            title={
                              row.approvedBy
                                ? `አጽዳቂ፦ ${row.approvedBy} (${row.approvedDate ?? ''})`
                                : undefined
                            }
                          >
                            <CheckCircle2 className="h-3 w-3" />
                            <span>የጸደቀ</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded bg-amber-50 dark:bg-amber-950/40 px-2 py-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                            <Clock className="h-3 w-3" />
                            <span>በመጠባበቅ ላይ</span>
                          </span>
                        )}
                      </td>
                      {(canManageForms || isSupervisor) && (
                        <td className="px-3 py-2.5 text-right whitespace-nowrap">
                          {isInlineEditing ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                disabled={inlineSaving}
                                onClick={() => {
                                  void handleSaveInlineEdit(row.id);
                                }}
                                className="inline-flex items-center gap-1 rounded bg-brand-primary px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-brand-primary-hover disabled:opacity-60 cursor-pointer"
                              >
                                <Check className="h-3 w-3" />
                                <span>{inlineSaving ? '...' : 'አስቀምጥ'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={cancelInlineEdit}
                                className="rounded border border-slate-200 dark:border-slate-700 px-2 py-1 text-[11px] text-ink-muted-light dark:text-ink-muted-dark hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                              >
                                ይቅር
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1">
                              {isSupervisor && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    void approveFormRow(
                                      activeKey,
                                      row.id,
                                      row.rowStatus !== 'APPROVED'
                                    );
                                  }}
                                  className={`rounded px-2 py-1 text-[11px] font-semibold cursor-pointer ${
                                    row.rowStatus === 'APPROVED'
                                      ? 'border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40'
                                      : 'bg-emerald-600 text-white hover:bg-emerald-700'
                                  }`}
                                  title={
                                    row.rowStatus === 'APPROVED'
                                      ? 'ማጽደቁን አንሳ'
                                      : 'ረድፉን አጽድቅ'
                                  }
                                >
                                  {row.rowStatus === 'APPROVED' ? 'አንሳ' : '✓ አጽድቅ'}
                                </button>
                              )}
                              {canManageForms && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => startInlineEdit(row)}
                                    className="rounded px-1.5 py-1 text-[11px] font-semibold text-brand-primary dark:text-brand-primary-light hover:bg-brand-primary-soft dark:hover:bg-brand-primary/20 cursor-pointer"
                                    title="በሰንጠረዡ ውስጥ ቀጥታ አስተካክል"
                                  >
                                    ቀጥታ
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => openEditRowModal(row.id)}
                                    className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-brand-primary dark:hover:bg-slate-800 cursor-pointer"
                                    aria-label="በመስኮት አስተካክል"
                                    title="በመስኮት አስተካክል"
                                  >
                                    <Edit3 className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => openDuplicateRowModal(row.id)}
                                    className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-brand-primary dark:hover:bg-slate-800 cursor-pointer"
                                    aria-label="ረድፉን ቅዳ"
                                    title="ቅዳና አዲስ መዝግብ"
                                  >
                                    <Copy className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      void deleteFormRow(activeKey, row.id);
                                    }}
                                    className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 cursor-pointer"
                                    aria-label="ረድፉን ሰርዝ"
                                    title="ሰርዝ"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </>
                              )}
                            </div>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit / Duplicate Row Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl overflow-hidden rounded-[var(--radius-card)] border border-slate-200 dark:border-slate-800 bg-surface-card-light dark:bg-surface-card-dark shadow-2xl"
          >
            <div className="h-1 w-full bg-gradient-to-r from-brand-gold via-brand-primary to-brand-rose" />
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-5 py-4">
              <h3 className="font-display text-sm font-bold text-ink-light dark:text-ink-dark">
                {activeMeta.shortLabel} —{' '}
                {editingRowId ? 'መረጃ ማስተካከያ' : 'አዲስ መረጃ መመዝገቢያ'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label="ዝጋ"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                void handleSaveRow(e, false);
              }}
              className="p-5 space-y-3.5 max-h-[75vh] overflow-y-auto"
            >
              {activeKey !== 'form7' && activeKey !== 'form8' && (
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                    ሙሉ ስም (ከነአያት)
                  </label>
                  <input
                    type="text"
                    required
                    value={fFullName}
                    onChange={(e) => setFFullName(e.target.value)}
                    className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-ink-light dark:text-ink-dark"
                  />
                </div>
              )}

              {(activeKey === 'form1' ||
                activeKey === 'form2' ||
                activeKey === 'form3' ||
                activeKey === 'form4A' ||
                activeKey === 'form6') && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                      ፆታ
                    </label>
                    <select
                      value={fGender}
                      onChange={(e) => setFGender(e.target.value as 'ወ' | 'ሴ')}
                      className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-ink-light dark:text-ink-dark"
                    >
                      <option value="ወ">ወ (ወንድ)</option>
                      <option value="ሴ">ሴ (ሴት)</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                      ብሔር
                    </label>
                    <input
                      type="text"
                      value={fEthnicity}
                      onChange={(e) => setFEthnicity(e.target.value)}
                      className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-ink-light dark:text-ink-dark"
                    />
                  </div>
                </div>
              )}

              {activeKey === 'form5' && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                      ብሔር
                    </label>
                    <input
                      type="text"
                      value={fEthnicity}
                      onChange={(e) => setFEthnicity(e.target.value)}
                      className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-ink-light dark:text-ink-dark"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                      የግንኙነት ዕለትና ሰዓት
                    </label>
                    <input
                      type="text"
                      value={fMeetingTime}
                      onChange={(e) => setFMeetingTime(e.target.value)}
                      className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-ink-light dark:text-ink-dark"
                    />
                  </div>
                </div>
              )}

              {(activeKey === 'form1' ||
                activeKey === 'form2' ||
                activeKey === 'form3' ||
                activeKey === 'form4A') && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                      የትምህርት ደረጃ
                    </label>
                    <input
                      type="text"
                      value={fEduLevel}
                      onChange={(e) => setFEduLevel(e.target.value)}
                      placeholder="ለምሳሌ፦ ዲግሪ"
                      className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-ink-light dark:text-ink-dark"
                    />
                  </div>
                  {activeKey !== 'form2' && (
                    <div className="space-y-1">
                      <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                        የትምህርት ዓይነት
                      </label>
                      <input
                        type="text"
                        value={fEduType}
                        onChange={(e) => setFEduType(e.target.value)}
                        className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-ink-light dark:text-ink-dark"
                      />
                    </div>
                  )}
                </div>
              )}

              {(activeKey === 'form1' ||
                activeKey === 'form2' ||
                activeKey === 'form3' ||
                activeKey === 'form4A') && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                      የሚሰራበት መ/ቤት
                    </label>
                    <input
                      type="text"
                      value={fWorkplace}
                      onChange={(e) => setFWorkplace(e.target.value)}
                      className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-ink-light dark:text-ink-dark"
                    />
                  </div>
                  {activeKey !== 'form2' && (
                    <div className="space-y-1">
                      <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                        ኃላፊነት
                      </label>
                      <input
                        type="text"
                        value={fRole}
                        onChange={(e) => setFRole(e.target.value)}
                        className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-ink-light dark:text-ink-dark"
                      />
                    </div>
                  )}
                </div>
              )}

              {(activeKey === 'form4B' ||
                activeKey === 'form5' ||
                activeKey === 'form6') && (
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                    በድርጅት / በሕብረቱ ያለው ኃላፊነት
                  </label>
                  <input
                    type="text"
                    value={fRole}
                    onChange={(e) => setFRole(e.target.value)}
                    placeholder="ለምሳሌ፦ አባል / ሰብሳቢ"
                    className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-ink-light dark:text-ink-dark"
                  />
                </div>
              )}

              {(activeKey === 'form2' ||
                activeKey === 'form4B' ||
                activeKey === 'form6' ||
                activeKey === 'form7') && (
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                    ቤተሰብ
                  </label>
                  <select
                    value={fFamily}
                    onChange={(e) => setFFamily(e.target.value)}
                    className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-ink-light dark:text-ink-dark"
                  >
                    {HIBRET_FAMILIES_META.map((fam) => (
                      <option key={fam.id} value={fam.nameAm}>
                        {fam.nameAm}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {activeKey === 'form3' && (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                        ጠንካራ ጎን
                      </label>
                      <input
                        type="text"
                        value={fStrengths}
                        onChange={(e) => setFStrengths(e.target.value)}
                        className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-ink-light dark:text-ink-dark"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                        ደካማ ጎን
                      </label>
                      <input
                        type="text"
                        value={fWeaknesses}
                        onChange={(e) => setFWeaknesses(e.target.value)}
                        className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-ink-light dark:text-ink-dark"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                        የተሰጠ ውሳኔ
                      </label>
                      <input
                        type="text"
                        value={fDecision}
                        onChange={(e) => setFDecision(e.target.value)}
                        className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-ink-light dark:text-ink-dark"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                        ውሳኔ የተሰጠበት ቀን
                      </label>
                      <input
                        type="date"
                        value={fDate}
                        onChange={(e) => setFDate(e.target.value)}
                        className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-ink-light dark:text-ink-dark"
                      />
                    </div>
                  </div>
                </div>
              )}

              {(activeKey === 'form1' ||
                activeKey === 'form4A' ||
                activeKey === 'form4B') && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                      {activeKey === 'form4B' ? 'የተጣራ ደመወዝ' : 'ደመወዝ'}
                    </label>
                    <input
                      type="text"
                      value={fSalary}
                      onChange={(e) => setFSalary(e.target.value)}
                      placeholder="ለምሳሌ፦ 9,046"
                      className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-ink-light dark:text-ink-dark"
                    />
                  </div>
                  {activeKey === 'form4B' && (
                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                          በመቶኛ (%)
                        </label>
                        <input
                          type="text"
                          value={fPercent}
                          onChange={(e) => setFPercent(e.target.value)}
                          className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-ink-light dark:text-ink-dark"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="flex items-center justify-between text-xs font-semibold text-ink-light dark:text-ink-dark">
                          <span>ክፍያ በብር</span>
                          <button
                            type="button"
                            onClick={handleAutoCalcForm4BPremium}
                            className="text-[10px] font-bold text-brand-primary dark:text-brand-primary-light hover:underline cursor-pointer"
                          >
                            አስላ
                          </button>
                        </label>
                        <input
                          type="text"
                          value={fPaymentBirr}
                          onChange={(e) => setFPaymentBirr(e.target.value)}
                          className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-ink-light dark:text-ink-dark"
                        />
                      </div>
                    </div>
                  )}
                  {activeKey === 'form4A' && (
                    <div className="space-y-1">
                      <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                        የአባልነት ዘመን
                      </label>
                      <input
                        type="text"
                        value={fYear}
                        onChange={(e) => setFYear(e.target.value)}
                        className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-ink-light dark:text-ink-dark"
                      />
                    </div>
                  )}
                </div>
              )}

              {activeKey === 'form6' && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                      የአባልነት ዘመን
                    </label>
                    <input
                      type="text"
                      value={fYear}
                      onChange={(e) => setFYear(e.target.value)}
                      className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-ink-light dark:text-ink-dark"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                      የአባል ሁኔታ
                    </label>
                    <select
                      value={fMemberStatus}
                      onChange={(e) =>
                        setFMemberStatus(
                          e.target.value as 'ሙሉ አባል' | 'ዕጩ አባል'
                        )
                      }
                      className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-ink-light dark:text-ink-dark"
                    >
                      <option value="ሙሉ አባል">ሙሉ አባል</option>
                      <option value="ዕጩ አባል">ዕጩ አባል</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                      ወርሃዊ ክፍያ (ብር)
                    </label>
                    <input
                      type="text"
                      value={fPaymentBirr}
                      onChange={(e) => setFPaymentBirr(e.target.value)}
                      className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-ink-light dark:text-ink-dark"
                    />
                  </div>
                </div>
              )}

              {activeKey === 'form7' && (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                        የመድረኩ ዓይነት
                      </label>
                      <input
                        type="text"
                        required
                        value={fForumType}
                        onChange={(e) => setFForumType(e.target.value)}
                        className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-ink-light dark:text-ink-dark"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                        የተካሄደበት ቀን
                      </label>
                      <input
                        type="date"
                        required
                        value={fDate}
                        onChange={(e) => setFDate(e.target.value)}
                        className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-ink-light dark:text-ink-dark"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                        መገኘት የነበረባቸው
                      </label>
                      <input
                        type="number"
                        min={1}
                        required
                        value={fExpected}
                        onChange={(e) => setFExpected(e.target.value)}
                        className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-ink-light dark:text-ink-dark"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                        የተገኙ አባላት
                      </label>
                      <input
                        type="number"
                        min={0}
                        required
                        value={fAttended}
                        onChange={(e) => setFAttended(e.target.value)}
                        className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-ink-light dark:text-ink-dark"
                      />
                    </div>
                  </div>
                  <p className="text-xs font-mono-tabular font-semibold text-brand-primary dark:text-brand-primary-light">
                    የሚሰላው የተሳትፎ ምጣኔ፦ {calcForm7Pct}
                  </p>
                </div>
              )}

              {activeKey === 'form8' && (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                        የታለመው ዘርፍ / ቤተሰብ
                      </label>
                      <input
                        type="text"
                        required
                        value={fTargetScope}
                        onChange={(e) => setFTargetScope(e.target.value)}
                        placeholder="ለምሳሌ፦ ሕዳሴ ቤተሰብ / የአደረጃጀት ዘርፍ"
                        className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-ink-light dark:text-ink-dark"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                        ቀን
                      </label>
                      <input
                        type="date"
                        required
                        value={fDate}
                        onChange={(e) => setFDate(e.target.value)}
                        className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-ink-light dark:text-ink-dark"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                        የክትትል ርዕሰ ጉዳይ
                      </label>
                      <input
                        type="text"
                        required
                        value={fFollowUpTopic}
                        onChange={(e) => setFFollowUpTopic(e.target.value)}
                        className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-ink-light dark:text-ink-dark"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                        ኃላፊ
                      </label>
                      <input
                        type="text"
                        required
                        value={fResponsiblePerson}
                        onChange={(e) => setFResponsiblePerson(e.target.value)}
                        className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-ink-light dark:text-ink-dark"
                      />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                      የግብረ-መልስ ማጠቃለያ
                    </label>
                    <textarea
                      rows={2}
                      required
                      value={fFeedbackSummary}
                      onChange={(e) => setFFeedbackSummary(e.target.value)}
                      className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-ink-light dark:text-ink-dark"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                      ሁኔታ
                    </label>
                    <select
                      value={fForm8Status}
                      onChange={(e) =>
                        setFForm8Status(
                          e.target.value as
                            | 'ተጠናቋል'
                            | 'በሂደት ላይ'
                            | 'ክትትል ያስፈልጋል'
                        )
                      }
                      className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-ink-light dark:text-ink-dark"
                    >
                      <option value="በሂደት ላይ">በሂደት ላይ</option>
                      <option value="ተጠናቋል">ተጠናቋል</option>
                      <option value="ክትትል ያስፈልጋል">ክትትል ያስፈልጋል</option>
                    </select>
                  </div>
                </div>
              )}

              {(activeKey === 'form1' || activeKey === 'form4B') && (
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                    ክ/ከተማ፣ ወረዳና ቤት ቁጥር
                  </label>
                  <input
                    type="text"
                    value={fAddress}
                    onChange={(e) => setFAddress(e.target.value)}
                    className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-ink-light dark:text-ink-dark"
                  />
                </div>
              )}

              {(activeKey === 'form1' ||
                activeKey === 'form2' ||
                activeKey === 'form4B' ||
                activeKey === 'form5' ||
                activeKey === 'form6') && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                      ስልክ ቁጥር
                    </label>
                    <input
                      type="text"
                      value={fPhone}
                      onChange={(e) => setFPhone(e.target.value)}
                      placeholder="+251-9..."
                      className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono-tabular text-ink-light dark:text-ink-dark"
                    />
                  </div>
                  {activeKey === 'form2' && (
                    <div className="space-y-1">
                      <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                        የተመለመለበት ቀን
                      </label>
                      <input
                        type="date"
                        value={fDate}
                        onChange={(e) => setFDate(e.target.value)}
                        className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-ink-light dark:text-ink-dark"
                      />
                    </div>
                  )}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-ink-light dark:text-ink-dark hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  ይቅር
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-[var(--radius-control)] bg-brand-primary px-4 py-2 text-xs font-semibold text-white hover:bg-brand-primary-hover disabled:opacity-60 cursor-pointer"
                >
                  {submitting
                    ? 'በማስቀመጥ ላይ...'
                    : editingRowId
                      ? 'ለውጦችን አስቀምጥ'
                      : 'መዝግብ'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
