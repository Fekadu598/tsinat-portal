import { useI18n } from '../../i18n/I18nContext';
import React, { useEffect, useMemo, useRef, useState } from 'react';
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
import { FORM4_CELL_HIGHLIGHTS } from './form4CellHighlights';
import { HIBRET_FAMILIES_META } from '../../data/hibretUiMetadata';
import type {
  Form1Row,
  Form2Row,
  Form3Row,
  Form4Row,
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
    key: 'form4',
    shortLabel: 'ቅጽ 4',
    title: 'ቅጽ 4 — የአባላት ዝርዝር መረጃ ማጠናከሪያ',
    headers: [
      'ተ.ቁ',
      'ስም',
      'የአባት',
      'የአያት',
      'ስልክ ቁጥር',
      'ፆታ',
      'ብሔር',
      'የትምህርት ደረጃ',
      'የትምህርት ዓይነት',
      'መ/ቤት',
      'ኃላፊነት',
      'ደመወዝ',
      'የፓርቲ ክፍያ መጠን (በብር)',
      'የፓርቲ ክፍያ መጠን (%)',
      'የአባልነት ዘመን (ዓ.ም)',
    ],
    sampleRow: Array.from({ length: 14 }, () => ''),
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
  cellHighlights?: Partial<Record<number, 'pink' | 'red'>>;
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
    case 'form4': {
      const raw = (idx: number) => String(cells[idx] ?? '');
      return {
        index: '',
        name: raw(0),
        fatherName: raw(1),
        grandfatherName: raw(2),
        phone: raw(3),
        gender: raw(4),
        ethnicity: raw(5),
        educationLevel: raw(6),
        educationType: raw(7),
        workplace: raw(8),
        responsibility: raw(9),
        salary: raw(10),
        partyFeeBirr: raw(11),
        partyFeePercent: raw(12),
        membershipYear: raw(13),
      };
    }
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

function formatForm4NumericCell(value: string, isPercent = false): string {
  const match = value.trim().match(/^([^0-9+-]*)([+-]?\d[\d,]*(?:\.\d+)?)(.*)$/);
  if (!match) return value;

  const [whole, ...fraction] = match[2].replace(/,/g, '').split('.');
  const sign = whole.startsWith('-') || whole.startsWith('+') ? whole[0] : '';
  const integer = sign ? whole.slice(1) : whole;
  const groupedInteger = integer.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const decimal = fraction.length > 0 ? `.${fraction.join('.')}` : '';
  const suffix = match[3].trimEnd();
  const percentSuffix = isPercent && !suffix.includes('%') ? '%' : '';

  return `${match[1]}${sign}${groupedInteger}${decimal}${suffix}${percentSuffix}`;
}

function formatForm4DisplayCell(value: string, colIdx: number): string {
  if (colIdx === 10 || colIdx === 11) return formatForm4NumericCell(value);
  if (colIdx === 12) return formatForm4NumericCell(value, true);
  return value;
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
    case 'form4':
      return forms.form4.map((r) => ({
        ...build(
          r,
          [
            r.name,
            r.fatherName,
            r.grandfatherName,
            r.phone,
            r.gender,
            r.ethnicity,
            r.educationLevel,
            r.educationType,
            r.workplace,
            r.responsibility,
            r.salary,
            r.partyFeeBirr,
            r.partyFeePercent,
            r.membershipYear,
          ],
          undefined,
          r.gender
        ),
        cellHighlights: FORM4_CELL_HIGHLIGHTS[r.index],
      }));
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
  const { t: translateUi } = useI18n();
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

  // Progressive disclosure keeps long stacked card lists (e.g. ቅጽ 4 with 135+
  // rows) fast and scrollable on phones while all rows stay available.
  const [mobileVisibleCount, setMobileVisibleCount] = useState(8);
  useEffect(() => {
    setMobileVisibleCount(8);
  }, [activeKey, search, familyFilter, genderFilter, approvalFilter]);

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
  const [fFatherName, setFFatherName] = useState('');
  const [fGrandfatherName, setFGrandfatherName] = useState('');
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
    activeKey === 'form2' || activeKey === 'form6' || activeKey === 'form7';

  const supportsGenderFilter =
    activeKey === 'form1' ||
    activeKey === 'form2' ||
    activeKey === 'form3' ||
    activeKey === 'form4' ||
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
    setFFatherName('');
    setFGrandfatherName('');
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
    setFPercent(activeKey === 'form4' ? '' : '0.6%');
    setFPaymentBirr(activeKey === 'form4' ? '' : '54.28');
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
      case 'form4': {
        const r = forms.form4.find((x) => x.id === rowId);
        if (!r) return;
        setFFullName(r.name);
        setFFatherName(r.fatherName);
        setFGrandfatherName(r.grandfatherName);
        setFGender(normalizeGender(r.gender));
        setFEthnicity(r.ethnicity);
        setFEduLevel(r.educationLevel);
        setFEduType(r.educationType);
        setFWorkplace(r.workplace);
        setFRole(r.responsibility);
        setFSalary(r.salary);
        setFPaymentBirr(r.partyFeeBirr);
        setFPercent(r.partyFeePercent);
        setFPhone(r.phone);
        setFYear(r.membershipYear);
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
        text: translateUi(`${activeMeta.shortLabel} ላይ የተስተካከለው ረድፍ በተሳካ ሁኔታ ተቀምጧል።`),
      });
    } catch (err) {
      setFeedbackBanner({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : translateUi("ረድፉን ማስተካከል አልተቻለም።"),
      });
    } finally {
      setInlineSaving(false);
    }
  };

  const handleAutoCalcForm4PartyFee = () => {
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
      case 'form4':
        return {
          key: 'form4' as const,
          data: {
            index:
              (editingRowId &&
                forms.form4.find((row) => row.id === editingRowId)?.index) ||
              String(
                Math.max(
                  0,
                  ...forms.form4.map((row) => Number(row.index) || 0)
                ) + 1
              ),
            name: fFullName.trim(),
            fatherName: fFatherName.trim(),
            grandfatherName: fGrandfatherName.trim(),
            phone: fPhone.trim(),
            gender: fGender,
            ethnicity: fEthnicity.trim(),
            educationLevel: fEduLevel.trim(),
            educationType: fEduType.trim(),
            workplace: fWorkplace.trim(),
            responsibility: fRole.trim(),
            salary: fSalary.trim(),
            partyFeeBirr: fPaymentBirr.trim(),
            partyFeePercent: fPercent.trim(),
            membershipYear: fYear.trim(),
          } satisfies Omit<
            Form4Row,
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
          text: translateUi(`${activeMeta.shortLabel} ላይ ያለው መረጃ ተስተካክሎ ተቀምጧል።`),
        });
      } else {
        await addFormRow(payload.key, payload.data);
        setFeedbackBanner({
          type: 'success',
          text: translateUi(`አዲስ ረድፍ ወደ ${activeMeta.shortLabel} ተመዝግቧል።`),
        });
      }
      resetModalFields();
      if (!fromQuickBar) {
        setModalOpen(false);
      }
    } catch (err) {
      setFeedbackBanner({
        type: 'error',
        text: err instanceof Error ? err.message : translateUi("መረጃውን ማስቀመጥ አልተቻለም።"),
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
      return by ? `✓ የጸደቀ (${by}${date ? ` · ${date}` : ''})` : translateUi("✓ የጸደቀ");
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
      : translateUi("በመጠባበቅ ላይ");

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
        ? translateUi("የተመረጡት ረድፎች በኤክሴል ተወርደዋል።")
        : translateUi("የዚህ ቅጽ መረጃ በኤክሴል ተወርዷል።")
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
          : translateUi("በመጠባበቅ ላይ"),
        headers: [...tab.headers, 'የማጽደቅ ሁኔታ'],
        rows: mapped.map((row, idx) => [
          String(idx + 1),
          ...row.cells,
          buildApprovalLabel(row.rowStatus, row.approvedBy, row.approvedDate),
        ]),
      };
    });

    await exportAllFormsToExcel(sheets, 'tsinat_w12_forms_1_to_8');
    notifySuccess(translateUi("ሁሉም ቅጾች (1–8) በኤክሴል ተወርደዋል።"));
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
    notifySuccess(translateUi("የዚህ ቅጽ መረጃ በሰንጠረዥ ፋይል ተወርዷል።"));
  };

  const handleDownloadTemplate = async () => {
    await exportFormTemplateToExcel(
      activeMeta.shortLabel,
      activeMeta.headers.slice(1),
      activeMeta.sampleRow,
      `tsinat_w12_${activeMeta.key}`
    );
    notifySuccess(translateUi("የቅጹ ባዶ አብነት በኤክሴል ተወርዷል።"));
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
          text: translateUi("ከፋይሉ ውስጥ የሚገባ ረድፍ አልተገኘም። እባክዎ ባዶ የኤክሴል ቅጽ አውርደው በተዘጋጀው አምድ መሠረት ይሙሉ።"),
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
        text: translateUi(`${limited.length} ረድፎች ከ «${file.name}» ወደ ${activeMeta.shortLabel} በተሳካ ሁኔታ ገብተዋል።`),
      });
    } catch (err) {
      setFeedbackBanner({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : translateUi("የኤክሴል ፋይሉን ማስገባት አልተቻለም።"),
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
          err instanceof Error ? err.message : translateUi("የተመረጡትን ማጽደቅ አልተቻለም።"),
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
        text: translateUi(`${selectedRowIds.length} የተመረጡ ረድፎች ተሰርዘዋል።`),
      });
      setSelectedRowIds([]);
      setConfirmBatchDelete(false);
    } catch (err) {
      setFeedbackBanner({
        type: 'error',
        text:
          err instanceof Error ? err.message : translateUi("የተመረጡትን መሰረዝ አልተቻለም።"),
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
        if (activeKey === 'form4') {
          const salary = Number(
            String(copy[10] ?? '').replace(/[^0-9.]/g, '')
          );
          if (colIdx === 10 && salary > 0) {
            const birr = Number(
              String(copy[11] ?? '').replace(/[^0-9.]/g, '')
            );
            const percent = Number(
              String(copy[12] ?? '').replace(/[^0-9.]/g, '')
            );
            if (birr > 0) {
              copy[12] = `${((birr / salary) * 100).toFixed(2)}%`;
            } else if (percent > 0) {
              copy[11] = ((salary * percent) / 100).toFixed(2);
            }
          }
          if (colIdx === 12) {
            const percent = Number(next.replace(/[^0-9.]/g, ''));
            copy[12] = percent > 0 ? `${percent.toFixed(2)}%` : '';
            if (salary > 0) {
              copy[11] =
                percent > 0 ? ((salary * percent) / 100).toFixed(2) : '';
            }
          }
          if (colIdx === 11 && salary > 0) {
            const birr = Number(next.replace(/[^0-9.]/g, ''));
            copy[12] = birr > 0 ? `${((birr / salary) * 100).toFixed(2)}%` : '';
          }
        }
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
      (activeKey === 'form4' && colIdx === 4) ||
      (activeKey === 'form6' && colIdx === 2);

    if (isGenderCol) {
      return (
        <select
          value={normalizeGender(val)}
          onChange={(e) => updateCell(e.target.value)}
          className={inputClass}
        >
          <option value="ወ">{translateUi("ወ")}</option>
          <option value="ሴ">{translateUi("ሴ")}</option>
        </select>
      );
    }

    // Family dropdown cells
    const isFamilyCol =
      (activeKey === 'form2' && colIdx === 5) ||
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
          <option value="ሙሉ አባል">{translateUi("ሙሉ አባል")}</option>
          <option value="ዕጩ አባል">{translateUi("ዕጩ አባል")}</option>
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
          <option value="በሂደት ላይ">{translateUi("በሂደት ላይ")}</option>
          <option value="ተጠናቋል">{translateUi("ተጠናቋል")}</option>
          <option value="ክትትል ያስፈልጋል">{translateUi("ክትትል ያስፈልጋል")}</option>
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
              {translateUi("ጠቅላላ የጸደቁ ቅጾች (1–8)")}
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
              {translateUi("በሁሉም ቅጾች የተመዘገቡ ረድፎች")}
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
              {activeMeta.shortLabel} {translateUi("የማጽደቅ ሂደት")}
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

      {/* Form Selector Tabs (ቅጽ 1 – ቅጽ 8) — 2-column grid on phones so all
          forms are visible without horizontal swiping. */}
      <div className="grid grid-cols-2 gap-1.5 rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-800 bg-surface-light dark:bg-surface-dark p-1.5 sm:flex sm:flex-wrap">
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
                  ? "bg-brand-primary text-white"
                  : "text-ink-muted-light dark:text-ink-muted-dark hover:bg-white dark:hover:bg-slate-800 hover:text-ink-light dark:hover:text-ink-dark"
              }`}
            >
              <span>{translateUi(t.shortLabel)}</span>
              <span
                className={`rounded px-1.5 py-0.5 text-[10px] font-mono-tabular ${
                  active
                    ? "bg-white/20 text-white"
                    : "bg-slate-200/70 dark:bg-slate-800 text-ink-muted-light dark:text-ink-muted-dark"
                }`}
              >
                {count}
              </span>
              {approved && (
                <span
                  className={
                    active
                      ? "text-emerald-200"
                      : "text-emerald-600 dark:text-emerald-400"
                  }
                  title={translateUi("✓ የጸደቀ")}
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
                {translateUi(activeMeta.title)}
              </h3>
              {activeFormApproval?.approved ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 px-2.5 py-0.5 text-xs font-bold text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>{translateUi("የጸደቀ")}</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 px-2.5 py-0.5 text-xs font-semibold text-amber-700 dark:text-amber-300">
                  <Clock className="h-3.5 w-3.5" />
                  <span>{translateUi("ለማጽደቅ በመጠባበቅ ላይ")}</span>
                </span>
              )}
            </div>
            <p className="text-xs font-mono-tabular text-ink-muted-light dark:text-ink-muted-dark">
              {translateUi("የተገኙ ረድፎች፦")} {tableRows.length} {translateUi("ከ")} {totalCount} {translateUi("· የጸደቁ፦")}{' '}
              {approvedCount} {translateUi("· በመጠባበቅ ላይ፦")} {pendingCount}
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
                  <span>{translateUi("አዲስ መዝግብ")}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    resetModalFields();
                    setQuickAddOpen((v) => !v);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-[var(--radius-control)] border px-3 py-2 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                    quickAddOpen
                      ? "border-brand-primary bg-brand-primary-soft dark:bg-brand-primary/20 text-brand-primary dark:text-brand-primary-light"
                      : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-ink-light dark:text-ink-dark hover:bg-slate-100 dark:hover:bg-slate-800"
                  }`}
                >
                  <span>{translateUi("ፈጣን መሙያ")}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void handleDownloadTemplate();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-ink-light dark:text-ink-dark hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
                  title={translateUi("የተዘጋጀ ባዶ የኤክሴል ቅጽ አውርድ")}
                >
                  <FileSpreadsheet className="h-3.5 w-3.5 text-brand-primary dark:text-brand-primary-light" />
                  <span>{translateUi("ባዶ የኤክሴል ቅጽ")}</span>
                </button>
                <button
                  type="button"
                  disabled={batchBusy}
                  onClick={() => importInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-ink-light dark:text-ink-dark hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
                  title={translateUi("ከኤክሴል ወይም ሰንጠረዥ ፋይል በብዛት አስገባ")}
                >
                  <FileUp className="h-3.5 w-3.5 text-brand-primary dark:text-brand-primary-light" />
                  <span>{translateUi("ከኤክሴል አስገባ")}</span>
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
                    ? "border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100"
                    : "bg-emerald-600 text-white hover:bg-emerald-700"
                }`}
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>
                  {activeFormApproval?.approved
                    ? translateUi("✓ የጸደቀ (ማጽደቁን አንሳ)")
                    : translateUi("ቅጹን አጽድቅ (✓ የጸደቀ)")}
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
              <span>{translateUi("በኤክሴል አውርድ")}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                void handleExportAllFormsExcel();
              }}
              className="inline-flex items-center gap-1.5 rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-ink-light dark:text-ink-dark hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>{translateUi("ሁሉንም (1–8) በኤክሴል")}</span>
            </button>

            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1 rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 text-xs font-semibold text-ink-muted-light dark:text-ink-muted-dark hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>{translateUi("በሰንጠረዥ ፋይል")}</span>
            </button>
          </div>
        </div>

        {/* Inline Feedback Message */}
        {feedbackBanner && (
          <div
            className={`flex items-center justify-between gap-2 rounded-[var(--radius-control)] border px-3.5 py-2 text-xs font-medium ${
              feedbackBanner.type === 'success'
                ? "border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300"
                : "border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300"
            }`}
          >
            <span>{feedbackBanner.text}</span>
            <button
              type="button"
              onClick={() => setFeedbackBanner(null)}
              className="p-0.5 hover:opacity-70 cursor-pointer"
              aria-label={translateUi("መልዕክቱን ዝጋ")}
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
                {translateUi(activeMeta.shortLabel)} {translateUi("— ሙሉ የፈጣን መሙያ ረድፍ")}
              </p>
              <button
                type="button"
                onClick={() => setQuickAddOpen(false)}
                className="text-xs text-ink-muted-light dark:text-ink-muted-dark hover:underline cursor-pointer"
              >
                {translateUi("ዝጋ")}
              </button>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              {activeKey !== 'form7' && activeKey !== 'form8' && (
                <input
                  type="text"
                  required
                  value={fFullName}
                  onChange={(e) => setFFullName(e.target.value)}
                  placeholder={translateUi(
                    activeKey === 'form4'
                      ? "ስም *"
                      : "ሙሉ ስም (ከነአያት) *"
                  )}
                  className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-ink-light dark:text-ink-dark"
                />
              )}

              {activeKey === 'form4' && (
                <>
                  <input
                    type="text"
                    value={fFatherName}
                    onChange={(e) => setFFatherName(e.target.value)}
                    placeholder={translateUi("የአባት")}
                    className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-ink-light dark:text-ink-dark"
                  />
                  <input
                    type="text"
                    value={fGrandfatherName}
                    onChange={(e) => setFGrandfatherName(e.target.value)}
                    placeholder={translateUi("የአያት")}
                    className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-ink-light dark:text-ink-dark"
                  />
                </>
              )}

              {(activeKey === 'form1' ||
                activeKey === 'form2' ||
                activeKey === 'form3' ||
                activeKey === 'form4' ||
                activeKey === 'form6') && (
                <select
                  value={fGender}
                  onChange={(e) => setFGender(e.target.value as 'ወ' | 'ሴ')}
                  className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-ink-light dark:text-ink-dark"
                >
                  <option value="ወ">{translateUi("ፆታ፦ ወ (ወንድ)")}</option>
                  <option value="ሴ">{translateUi("ፆታ፦ ሴ (ሴት)")}</option>
                </select>
              )}

              {(activeKey === 'form1' ||
                activeKey === 'form2' ||
                activeKey === 'form3' ||
                activeKey === 'form4' ||
                activeKey === 'form5' ||
                activeKey === 'form6') && (
                <input
                  type="text"
                  value={fEthnicity}
                  onChange={(e) => setFEthnicity(e.target.value)}
                  placeholder={translateUi("ብሔር")}
                  className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-ink-light dark:text-ink-dark"
                />
              )}

              {(activeKey === 'form2' ||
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
                activeKey === 'form4') && (
                <input
                  type="text"
                  value={fEduLevel}
                  onChange={(e) => setFEduLevel(e.target.value)}
                  placeholder={translateUi("የትምህርት ደረጃ")}
                  className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-ink-light dark:text-ink-dark"
                />
              )}

              {(activeKey === 'form1' ||
                activeKey === 'form3' ||
                activeKey === 'form4') && (
                <input
                  type="text"
                  value={fEduType}
                  onChange={(e) => setFEduType(e.target.value)}
                  placeholder={translateUi("የትምህርት ዓይነት")}
                  className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-ink-light dark:text-ink-dark"
                />
              )}

              {(activeKey === 'form1' ||
                activeKey === 'form2' ||
                activeKey === 'form3' ||
                activeKey === 'form4') && (
                <input
                  type="text"
                  value={fWorkplace}
                  onChange={(e) => setFWorkplace(e.target.value)}
                  placeholder={translateUi("የሚሰራበት መ/ቤት")}
                  className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-ink-light dark:text-ink-dark"
                />
              )}

              {(activeKey === 'form1' ||
                activeKey === 'form3' ||
                activeKey === 'form4' ||
                activeKey === 'form5' ||
                activeKey === 'form6') && (
                <input
                  type="text"
                  value={fRole}
                  onChange={(e) => setFRole(e.target.value)}
                  placeholder={translateUi("ኃላፊነት")}
                  className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-ink-light dark:text-ink-dark"
                />
              )}

              {(activeKey === 'form1' || activeKey === 'form4') && (
                <input
                  type="text"
                  value={fSalary}
                  onChange={(e) => setFSalary(e.target.value)}
                  placeholder={translateUi("ደመወዝ")}
                  className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-ink-light dark:text-ink-dark"
                />
              )}

              {activeKey === 'form4' && (
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={fPercent}
                    onChange={(e) => setFPercent(e.target.value)}
                    placeholder={translateUi("የፓርቲ ክፍያ መጠን (%)")}
                    className="w-24 rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-ink-light dark:text-ink-dark"
                  />
                  <input
                    type="text"
                    value={fPaymentBirr}
                    onChange={(e) => setFPaymentBirr(e.target.value)}
                    placeholder={translateUi("የፓርቲ ክፍያ መጠን (በብር)")}
                    className="flex-1 min-w-0 rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-ink-light dark:text-ink-dark"
                  />
                  <button
                    type="button"
                    onClick={handleAutoCalcForm4PartyFee}
                    className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[var(--radius-control)] border border-brand-primary/40 bg-white dark:bg-slate-900 px-2 py-1.5 text-xs font-semibold text-brand-primary dark:text-brand-primary-light hover:bg-brand-primary-soft cursor-pointer shrink-0"
                    title={translateUi("ከደመወዝ እና ከፐርሰንት አስላ")}
                  >
                    {translateUi("አስላ")}
                  </button>
                </div>
              )}

              {(activeKey === 'form4' || activeKey === 'form6') && (
                <input
                  type="text"
                  value={fYear}
                  onChange={(e) => setFYear(e.target.value)}
                  placeholder={translateUi("የአባልነት ዘመን (ለምሳሌ 2018)")}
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
                    <option value="ሙሉ አባል">{translateUi("ሙሉ አባል")}</option>
                    <option value="ዕጩ አባል">{translateUi("ዕጩ አባል")}</option>
                  </select>
                  <input
                    type="text"
                    value={fPaymentBirr}
                    onChange={(e) => setFPaymentBirr(e.target.value)}
                    placeholder={translateUi("ወርሃዊ ክፍያ (ብር)")}
                    className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-ink-light dark:text-ink-dark"
                  />
                </>
              )}

              {activeKey === 'form1' && (
                <input
                  type="text"
                  value={fAddress}
                  onChange={(e) => setFAddress(e.target.value)}
                  placeholder={translateUi("ክ/ከተማ፣ ወረዳና ቤት ቁጥር")}
                  className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-ink-light dark:text-ink-dark"
                />
              )}

              {(activeKey === 'form1' ||
                activeKey === 'form2' ||
                activeKey === 'form4' ||
                activeKey === 'form5' ||
                activeKey === 'form6') && (
                <input
                  type="text"
                  value={fPhone}
                  onChange={(e) => setFPhone(e.target.value)}
                  placeholder={translateUi("ስልክ (+251-9...)")}
                  className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs font-mono-tabular text-ink-light dark:text-ink-dark"
                />
              )}

              {activeKey === 'form2' && (
                <input
                  type="date"
                  value={fDate}
                  onChange={(e) => setFDate(e.target.value)}
                  aria-label={translateUi("የተመለመለበት ቀን")}
                  className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-ink-light dark:text-ink-dark"
                />
              )}

              {activeKey === 'form3' && (
                <>
                  <input
                    type="text"
                    value={fStrengths}
                    onChange={(e) => setFStrengths(e.target.value)}
                    placeholder={translateUi("ጠንካራ ጎን")}
                    className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-ink-light dark:text-ink-dark"
                  />
                  <input
                    type="text"
                    value={fWeaknesses}
                    onChange={(e) => setFWeaknesses(e.target.value)}
                    placeholder={translateUi("ደካማ ጎን")}
                    className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-ink-light dark:text-ink-dark"
                  />
                  <input
                    type="text"
                    value={fDecision}
                    onChange={(e) => setFDecision(e.target.value)}
                    placeholder={translateUi("የተሰጠ ውሳኔ")}
                    className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-ink-light dark:text-ink-dark"
                  />
                  <input
                    type="date"
                    value={fDate}
                    onChange={(e) => setFDate(e.target.value)}
                    aria-label={translateUi("ውሳኔ የተሰጠበት ቀን")}
                    className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-ink-light dark:text-ink-dark"
                  />
                </>
              )}

              {activeKey === 'form5' && (
                <input
                  type="text"
                  value={fMeetingTime}
                  onChange={(e) => setFMeetingTime(e.target.value)}
                  placeholder={translateUi("የግንኙነት ዕለትና ሰዓት")}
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
                    placeholder={translateUi("የመድረኩ ዓይነት *")}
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
                    placeholder={translateUi("መገኘት የነበረባቸው")}
                    className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-ink-light dark:text-ink-dark"
                  />
                  <input
                    type="number"
                    min={0}
                    required
                    value={fAttended}
                    onChange={(e) => setFAttended(e.target.value)}
                    placeholder={translateUi("የተገኙ")}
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
                    placeholder={translateUi("የታለመው ዘርፍ / ቤተሰብ *")}
                    className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-ink-light dark:text-ink-dark"
                  />
                  <input
                    type="text"
                    required
                    value={fFollowUpTopic}
                    onChange={(e) => setFFollowUpTopic(e.target.value)}
                    placeholder={translateUi("የክትትል ርዕሰ ጉዳይ *")}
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
                    placeholder={translateUi("ኃላፊ *")}
                    className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-ink-light dark:text-ink-dark"
                  />
                  <input
                    type="text"
                    required
                    value={fFeedbackSummary}
                    onChange={(e) => setFFeedbackSummary(e.target.value)}
                    placeholder={translateUi("የግብረ-መልስ ማጠቃለያ *")}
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
                    <option value="በሂደት ላይ">{translateUi("በሂደት ላይ")}</option>
                    <option value="ተጠናቋል">{translateUi("ተጠናቋል")}</option>
                    <option value="ክትትል ያስፈልጋል">{translateUi("ክትትል ያስፈልጋል")}</option>
                  </select>
                </>
              )}
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              {activeKey === 'form7' ? (
                <span className="text-xs font-mono-tabular font-semibold text-brand-primary dark:text-brand-primary-light">
                  {translateUi("የተሳትፎ ምጣኔ፦")} {calcForm7Pct}
                </span>
              ) : (
                <span className="text-[11px] text-ink-muted-light dark:text-ink-muted-dark">
                  {translateUi("ከታች ባለው ሰንጠረዥ ላይ ረድፉን በቀጥታ ማስተካከልም ይችላሉ።")}
                </span>
              )}
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-1.5 rounded-[var(--radius-control)] bg-brand-primary px-4 py-1.5 text-xs font-semibold text-white hover:bg-brand-primary-hover disabled:opacity-60 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{submitting ? translateUi("በማስቀመጥ ላይ...") : translateUi("በሰንጠረዥ ጨምር")}</span>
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
              placeholder={translateUi("በስም፣ በስልክ ወይም በመረጃ ፈልግ...")}
              className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-surface-light dark:bg-surface-dark py-1.5 pl-8 pr-7 text-xs text-ink-light dark:text-ink-dark focus:border-brand-primary focus:outline-none"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-ink-light dark:hover:text-ink-dark cursor-pointer"
                aria-label={translateUi("ፍለጋን አጽዳ")}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {supportsFamilyFilter && (
            <select
              value={familyFilter}
              onChange={(e) => setFamilyFilter(e.target.value)}
              aria-label={translateUi("በቤተሰብ አጣራ")}
              className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-surface-light dark:bg-surface-dark px-2.5 py-1.5 text-xs text-ink-light dark:text-ink-dark focus:border-brand-primary focus:outline-none"
            >
              <option value="ALL">{translateUi("ሁሉም ቤተሰቦች")}</option>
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
              aria-label={translateUi("በፆታ አጣራ")}
              className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-surface-light dark:bg-surface-dark px-2.5 py-1.5 text-xs text-ink-light dark:text-ink-dark focus:border-brand-primary focus:outline-none"
            >
              <option value="ALL">{translateUi("ሁሉም ፆታ")}</option>
              <option value="ወ">{translateUi("ወ (ወንድ)")}</option>
              <option value="ሴ">{translateUi("ሴ (ሴት)")}</option>
            </select>
          )}

          <select
            value={approvalFilter}
            onChange={(e) =>
              setApprovalFilter(
                e.target.value as 'ALL' | 'APPROVED' | 'PENDING'
              )
            }
            aria-label={translateUi("በማጽደቅ ሁኔታ አጣራ")}
            className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-surface-light dark:bg-surface-dark px-2.5 py-1.5 text-xs text-ink-light dark:text-ink-dark focus:border-brand-primary focus:outline-none"
          >
            <option value="ALL">{translateUi("ሁሉም የማጽደቅ ሁኔታ")}</option>
            <option value="APPROVED">{translateUi("✓ የጸደቁ")}</option>
            <option value="PENDING">{translateUi("በመጠባበቅ ላይ")}</option>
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
              <span>{translateUi("አጽዳ")}</span>
            </button>
          )}
        </div>

        {/* Multi-Select Batch Action Toolbar */}
        {selectedRowIds.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-control)] border border-brand-primary/30 bg-brand-primary-soft/40 dark:bg-brand-primary/15 px-3.5 py-2.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-brand-primary dark:text-brand-primary-light">
              <span className="font-mono-tabular">
                {selectedRowIds.length} {translateUi("ረድፎች ተመርጠዋል")}
              </span>
              <button
                type="button"
                onClick={() => {
                  setSelectedRowIds([]);
                  setConfirmBatchDelete(false);
                }}
                className="underline hover:opacity-80 cursor-pointer"
              >
                {translateUi("ምርጫ አጽዳ")}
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
                <span>{translateUi("የተመረጡትን በኤክሴል")}</span>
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
                    <span>{translateUi("የተመረጡትን አጽድቅ")}</span>
                  </button>
                  <button
                    type="button"
                    disabled={batchBusy}
                    onClick={() => {
                      void handleBatchApprove(false);
                    }}
                    className="inline-flex items-center gap-1 rounded-[var(--radius-control)] border border-emerald-300 dark:border-emerald-800 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 disabled:opacity-60 cursor-pointer"
                  >
                    <span>{translateUi("ማጽደቁን አንሳ")}</span>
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
                    <span>{translateUi("የተመረጡትን ሰርዝ")}</span>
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
                      {translateUi("እርግጠኛ ነኝ (")}{selectedRowIds.length}{translateUi(") ሰርዝ")}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmBatchDelete(false)}
                      className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 text-xs text-ink-muted-light dark:text-ink-muted-dark cursor-pointer"
                    >
                      {translateUi("ይቅር")}
                    </button>
                  </div>
                ))}
            </div>
          </div>
        )}

        {/* Mobile Card / Stack View (all forms including Form 4 / ቅጽ 4) */}
        {tableRows.length === 0 ? (
          <div className="rounded-[var(--radius-control)] border border-dashed border-slate-200 dark:border-slate-800 p-8 text-center text-xs text-ink-muted-light dark:text-ink-muted-dark">
            {totalCount > 0
              ? translateUi("በገቡት ፍለጋ እና ማጣሪያ የተገኘ መረጃ የለም።")
              : translateUi("እስካሁን የተመዘገበ መረጃ የለም። አዲስ ረድፍ ለመጨመር «አዲስ መዝግብ»፣ «ፈጣን መሙያ» ወይም «ከኤክሴል አስገባ» የሚለውን ይጫኑ።")}
          </div>
        ) : (
          <div className="space-y-3 md:hidden">
            <label className="flex min-h-[44px] items-center gap-2 rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-800 bg-surface-light dark:bg-slate-900/60 px-3 text-xs font-semibold text-ink-muted-light dark:text-ink-muted-dark cursor-pointer">
              <input
                type="checkbox"
                checked={allVisibleSelected}
                onChange={toggleSelectAllVisible}
                aria-label={translateUi("ሁሉንም የተጣሩ ረድፎች ምረጥ")}
                className="h-4 w-4 rounded border-slate-300 text-brand-primary focus:ring-brand-primary cursor-pointer"
              />
              <span>{translateUi("ሁሉንም የተጣሩ ረድፎች ምረጥ")} ({tableRows.length})</span>
            </label>
            {tableRows.slice(0, mobileVisibleCount).map((row, idx) => {
              const isInlineEditing = inlineEditRowId === row.id;
              const isChecked = selectedIdSet.has(row.id);
              return (
                <div
                  key={row.id}
                  className={`rounded-[var(--radius-control)] border p-3.5 space-y-3 ${
                    isInlineEditing
                      ? "border-brand-primary/40 bg-brand-primary-soft/20 dark:bg-brand-primary/10"
                      : isChecked
                        ? "border-brand-primary/30 bg-brand-primary-soft/10 dark:bg-brand-primary/5"
                        : "border-slate-200 dark:border-slate-800 bg-surface-card-light dark:bg-surface-card-dark"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-2.5">
                    <label className="flex min-h-[44px] items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => toggleSelectRow(row.id)}
                        aria-label={`ረድፍ ${idx + 1} ምረጥ`}
                        className="h-4 w-4 rounded border-slate-300 text-brand-primary focus:ring-brand-primary cursor-pointer"
                      />
                      <span className="font-mono-tabular text-xs font-bold text-ink-muted-light dark:text-ink-muted-dark">
                        #{idx + 1}
                      </span>
                    </label>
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
                        <span>{translateUi("የጸደቀ")}</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded bg-amber-50 dark:bg-amber-950/40 px-2 py-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                        <Clock className="h-3 w-3" />
                        <span>{translateUi("በመጠባበቅ ላይ")}</span>
                      </span>
                    )}
                  </div>

                  <dl className="grid grid-cols-1 gap-2">
                    {activeMeta.headers.map((h, cIdx) => {
                      const cell = row.cells[cIdx] ?? '';
                      const highlight = row.cellHighlights?.[cIdx];
                      return (
                        <div
                          key={`${row.id}_card_${cIdx}`}
                          className={`rounded-lg px-2.5 py-2 ${
                            highlight === 'pink'
                              ? "bg-rose-200 text-red-700 dark:bg-rose-950/60 dark:text-rose-300"
                              : highlight === 'red'
                                ? "bg-slate-50 dark:bg-slate-900/50 font-semibold text-red-600 dark:text-red-400"
                                : "bg-slate-50 dark:bg-slate-900/50 text-ink-light dark:text-ink-dark"
                          }`}
                        >
                          <dt className="text-[11px] font-semibold text-ink-muted-light dark:text-ink-muted-dark break-words">
                            {activeKey === 'form4' ? translateUi(h) : h}
                          </dt>
                          <dd className="mt-0.5 text-xs break-words">
                            {isInlineEditing
                              ? renderInlineEditorCell(cIdx, inlineCells[cIdx] ?? '')
                              : activeKey === 'form4'
                                ? formatForm4DisplayCell(cell, cIdx)
                                : cell || '-'}
                          </dd>
                        </div>
                      );
                    })}
                  </dl>

                  {(canManageForms || isSupervisor) && (
                    <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 dark:border-slate-800 pt-2.5">
                      {isInlineEditing ? (
                        <>
                          <button
                            type="button"
                            disabled={inlineSaving}
                            onClick={() => { void handleSaveInlineEdit(row.id); }}
                            className="inline-flex min-h-[44px] items-center gap-1 rounded-lg bg-brand-primary px-3 text-xs font-semibold text-white hover:bg-brand-primary-hover disabled:opacity-60 cursor-pointer"
                          >
                            <Check className="h-3.5 w-3.5" />
                            <span>{inlineSaving ? '...' : translateUi("አስቀምጥ")}</span>
                          </button>
                          <button
                            type="button"
                            onClick={cancelInlineEdit}
                            className="inline-flex min-h-[44px] items-center rounded-lg border border-slate-200 dark:border-slate-700 px-3 text-xs text-ink-muted-light dark:text-ink-muted-dark hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            {translateUi("ይቅር")}
                          </button>
                        </>
                      ) : (
                        <>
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
                              className={`inline-flex min-h-[44px] items-center rounded-lg px-3 text-xs font-semibold cursor-pointer ${
                                row.rowStatus === 'APPROVED'
                                  ? "border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                                  : "bg-emerald-600 text-white hover:bg-emerald-700"
                              }`}
                            >
                              {row.rowStatus === 'APPROVED' ? translateUi("አንሳ") : translateUi("✓ አጽድቅ")}
                            </button>
                          )}
                          {canManageForms && (
                            <>
                              <button
                                type="button"
                                onClick={() => startInlineEdit(row)}
                                className="inline-flex min-h-[44px] items-center rounded-lg border border-slate-200 dark:border-slate-700 px-3 text-xs font-semibold text-brand-primary dark:text-brand-primary-light hover:bg-brand-primary-soft dark:hover:bg-brand-primary/20 cursor-pointer"
                              >
                                {translateUi("ቀጥታ")}
                              </button>
                              <button
                                type="button"
                                onClick={() => openEditRowModal(row.id)}
                                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-3 text-xs font-semibold text-slate-600 hover:bg-slate-100 hover:text-brand-primary dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
                                aria-label={translateUi("በመስኮት አስተካክል")}
                                title={translateUi("በመስኮት አስተካክል")}
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => openDuplicateRowModal(row.id)}
                                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 px-3 text-slate-600 hover:bg-slate-100 hover:text-brand-primary dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
                                aria-label={translateUi("ረድፉን ቅዳ")}
                                title={translateUi("ቅዳና አዲስ መዝግብ")}
                              >
                                <Copy className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => { void deleteFormRow(activeKey, row.id); }}
                                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-red-200 dark:border-red-900/60 px-3 text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40 cursor-pointer"
                                aria-label={translateUi("ረድፉን ሰርዝ")}
                                title={translateUi("ሰርዝ")}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </>
                          )}
                        </>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
            {mobileVisibleCount < tableRows.length && (
              <div className="flex flex-col gap-2 pt-1 md:hidden">
                <button
                  type="button"
                  onClick={() => setMobileVisibleCount((n) => n + 8)}
                  className="inline-flex min-h-[44px] w-full items-center justify-center rounded-[var(--radius-control)] border border-brand-primary/30 bg-brand-primary-soft/50 px-4 text-xs font-semibold text-brand-primary dark:bg-brand-primary/20 dark:text-brand-primary-light cursor-pointer"
                >
                  {translateUi("ተጨማሪ ረድፎች አሳይ")} ({tableRows.length - mobileVisibleCount})
                </button>
                <button
                  type="button"
                  onClick={() => setMobileVisibleCount(tableRows.length)}
                  className="inline-flex min-h-[44px] w-full items-center justify-center rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 px-4 text-xs font-semibold text-ink-muted-light dark:text-ink-muted-dark cursor-pointer"
                >
                  {translateUi("ሁሉንም ረድፎች አሳይ")} ({tableRows.length})
                </button>
              </div>
            )}
          </div>
        )}

        {/* Full Interactive Table (md and up) */}
        {tableRows.length === 0 ? null : (
          <div className="hidden max-h-[68vh] overflow-x-auto overflow-y-auto rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-800 md:block">
            <table className="w-full text-left text-xs">
              <thead className="bg-surface-light dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 text-ink-muted-light dark:text-ink-muted-dark">
                <tr>
                  <th className="sticky top-0 z-10 w-9 bg-surface-light px-3 py-2.5 text-center dark:bg-slate-900">
                    <label className="tap-target inline-flex shrink-0 items-center justify-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={allVisibleSelected}
                        onChange={toggleSelectAllVisible}
                        aria-label={translateUi("ሁሉንም የተጣሩ ረድፎች ምረጥ")}
                        className="h-3.5 w-3.5 rounded border-slate-300 text-brand-primary focus:ring-brand-primary cursor-pointer"
                      />
                    </label>
                  </th>
                  {activeMeta.headers.map((h) => (
                    <th
                      key={h}
                      className="sticky top-0 z-10 bg-surface-light px-3 py-2.5 font-semibold whitespace-nowrap dark:bg-slate-900"
                    >
                      {activeKey === 'form4' ? translateUi(h) : h}
                    </th>
                  ))}
                  <th className="sticky top-0 z-10 bg-surface-light px-3 py-2.5 font-semibold whitespace-nowrap dark:bg-slate-900">
                    {translateUi("የማጽደቅ ሁኔታ")}
                  </th>
                  {(canManageForms || isSupervisor) && (
                    <th className="sticky top-0 z-10 bg-surface-light px-3 py-2.5 text-right font-semibold whitespace-nowrap dark:bg-slate-900">
                      {translateUi("እርምጃ")}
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
                          ? "bg-brand-primary-soft/20 dark:bg-brand-primary/10"
                          : isChecked
                            ? "bg-brand-primary-soft/10 dark:bg-brand-primary/5"
                            : "hover:bg-slate-50 dark:hover:bg-slate-800/40"
                      }
                    >
                      <td className="px-3 py-2.5 text-center">
                        <label className="tap-target inline-flex shrink-0 items-center justify-center cursor-pointer">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleSelectRow(row.id)}
                            aria-label={`ረድፍ ${idx + 1} ምረጥ`}
                            className="h-3.5 w-3.5 rounded border-slate-300 text-brand-primary focus:ring-brand-primary cursor-pointer"
                          />
                        </label>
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
                          className={`px-3 py-2.5 whitespace-nowrap ${
                            row.cellHighlights?.[cIdx] === 'pink'
                              ? 'bg-rose-200 text-red-700 dark:bg-rose-950/60 dark:text-rose-300'
                              : row.cellHighlights?.[cIdx] === 'red'
                                ? 'font-semibold text-red-600 dark:text-red-400'
                                : 'text-ink-light dark:text-ink-dark'
                          }`}
                          title={
                            canManageForms && !isInlineEditing
                              ? translateUi("በቀጥታ ለማስተካከል ሁለት ጊዜ ይጫኑ")
                              : undefined
                          }
                        >
                          {isInlineEditing
                            ? renderInlineEditorCell(cIdx, inlineCells[cIdx] ?? '')
                            : activeKey === 'form4'
                              ? formatForm4DisplayCell(cell, cIdx)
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
                            <span>{translateUi("የጸደቀ")}</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded bg-amber-50 dark:bg-amber-950/40 px-2 py-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                            <Clock className="h-3 w-3" />
                            <span>{translateUi("በመጠባበቅ ላይ")}</span>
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
                                <span>{inlineSaving ? '...' : translateUi("አስቀምጥ")}</span>
                              </button>
                              <button
                                type="button"
                                onClick={cancelInlineEdit}
                                className="rounded border border-slate-200 dark:border-slate-700 px-2 py-1 text-[11px] text-ink-muted-light dark:text-ink-muted-dark hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                              >
                                {translateUi("ይቅር")}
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
                                      ? "border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                                      : "bg-emerald-600 text-white hover:bg-emerald-700"
                                  }`}
                                  title={
                                    row.rowStatus === 'APPROVED'
                                      ? translateUi("ማጽደቁን አንሳ")
                                      : translateUi("ረድፉን አጽድቅ")
                                  }
                                >
                                  {row.rowStatus === 'APPROVED' ? translateUi("አንሳ") : translateUi("✓ አጽድቅ")}
                                </button>
                              )}
                              {canManageForms && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => startInlineEdit(row)}
                                    className="rounded px-1.5 py-1 text-[11px] font-semibold text-brand-primary dark:text-brand-primary-light hover:bg-brand-primary-soft dark:hover:bg-brand-primary/20 cursor-pointer"
                                    title={translateUi("በሰንጠረዡ ውስጥ ቀጥታ አስተካክል")}
                                  >
                                    {translateUi("ቀጥታ")}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => openEditRowModal(row.id)}
                                    className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-brand-primary dark:hover:bg-slate-800 cursor-pointer"
                                    aria-label={translateUi("በመስኮት አስተካክል")}
                                    title={translateUi("በመስኮት አስተካክል")}
                                  >
                                    <Edit3 className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => openDuplicateRowModal(row.id)}
                                    className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-brand-primary dark:hover:bg-slate-800 cursor-pointer"
                                    aria-label={translateUi("ረድፉን ቅዳ")}
                                    title={translateUi("ቅዳና አዲስ መዝግብ")}
                                  >
                                    <Copy className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      void deleteFormRow(activeKey, row.id);
                                    }}
                                    className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 cursor-pointer"
                                    aria-label={translateUi("ረድፉን ሰርዝ")}
                                    title={translateUi("ሰርዝ")}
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
          className="phone-sheet fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4"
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
                {translateUi(activeMeta.shortLabel)} —{' '}
                {editingRowId ? translateUi("መረጃ ማስተካከያ") : translateUi("አዲስ መረጃ መመዝገቢያ")}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label={translateUi("ዝጋ")}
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
                    {translateUi(
                      activeKey === 'form4'
                        ? "ስም"
                        : "ሙሉ ስም (ከነአያት)"
                    )}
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

              {activeKey === 'form4' && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <input
                    type="text"
                    value={fFatherName}
                    onChange={(e) => setFFatherName(e.target.value)}
                    aria-label={translateUi("የአባት")}
                    placeholder={translateUi("የአባት")}
                    className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-ink-light dark:text-ink-dark"
                  />
                  <input
                    type="text"
                    value={fGrandfatherName}
                    onChange={(e) => setFGrandfatherName(e.target.value)}
                    aria-label={translateUi("የአያት")}
                    placeholder={translateUi("የአያት")}
                    className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-ink-light dark:text-ink-dark"
                  />
                </div>
              )}

              {(activeKey === 'form1' ||
                activeKey === 'form2' ||
                activeKey === 'form3' ||
                activeKey === 'form4' ||
                activeKey === 'form6') && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                      {translateUi("ፆታ")}
                    </label>
                    <select
                      value={fGender}
                      onChange={(e) => setFGender(e.target.value as 'ወ' | 'ሴ')}
                      className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-ink-light dark:text-ink-dark"
                    >
                      <option value="ወ">{translateUi("ወ (ወንድ)")}</option>
                      <option value="ሴ">{translateUi("ሴ (ሴት)")}</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                      {translateUi("ብሔር")}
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
                      {translateUi("ብሔር")}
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
                      {translateUi("የግንኙነት ዕለትና ሰዓት")}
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
                activeKey === 'form4') && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                      {translateUi("የትምህርት ደረጃ")}
                    </label>
                    <input
                      type="text"
                      value={fEduLevel}
                      onChange={(e) => setFEduLevel(e.target.value)}
                      placeholder={translateUi("ለምሳሌ፦ ዲግሪ")}
                      className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-ink-light dark:text-ink-dark"
                    />
                  </div>
                  {activeKey !== 'form2' && (
                    <div className="space-y-1">
                      <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                        {translateUi("የትምህርት ዓይነት")}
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
                activeKey === 'form4') && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                      {translateUi("የሚሰራበት መ/ቤት")}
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
                        {translateUi("ኃላፊነት")}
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

              {(activeKey === 'form5' ||
                activeKey === 'form6') && (
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                    {translateUi("በድርጅት / በሕብረቱ ያለው ኃላፊነት")}
                  </label>
                  <input
                    type="text"
                    value={fRole}
                    onChange={(e) => setFRole(e.target.value)}
                    placeholder={translateUi("ለምሳሌ፦ አባል / ሰብሳቢ")}
                    className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-ink-light dark:text-ink-dark"
                  />
                </div>
              )}

              {(activeKey === 'form2' ||
                activeKey === 'form6' ||
                activeKey === 'form7') && (
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                    {translateUi("ቤተሰብ")}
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
                        {translateUi("ጠንካራ ጎን")}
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
                        {translateUi("ደካማ ጎን")}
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
                        {translateUi("የተሰጠ ውሳኔ")}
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
                        {translateUi("ውሳኔ የተሰጠበት ቀን")}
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

              {(activeKey === 'form1' || activeKey === 'form4') && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                      {translateUi("ደመወዝ")}
                    </label>
                    <input
                      type="text"
                      value={fSalary}
                      onChange={(e) => setFSalary(e.target.value)}
                      placeholder={translateUi("ለምሳሌ፦ 9,046")}
                      className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-ink-light dark:text-ink-dark"
                    />
                  </div>
                  {activeKey === 'form4' && (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="space-y-1">
                        <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                          {translateUi("የፓርቲ ክፍያ መጠን (%)")}
                        </label>
                        <input
                          type="text"
                          value={fPercent}
                          onChange={(e) => setFPercent(e.target.value)}
                          className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-ink-light dark:text-ink-dark"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="flex flex-wrap items-center justify-between gap-1.5 text-xs font-semibold text-ink-light dark:text-ink-dark">
                          <span>{translateUi("የፓርቲ ክፍያ መጠን (በብር)")}</span>
                          <button
                            type="button"
                            onClick={handleAutoCalcForm4PartyFee}
                            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md border border-brand-primary/30 bg-brand-primary-soft/50 px-2 text-xs font-bold text-brand-primary dark:bg-brand-primary/20 dark:text-brand-primary-light hover:underline cursor-pointer"
                          >
                            {translateUi("አስላ")}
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
                </div>
              )}

              {activeKey === 'form6' && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                      {translateUi("የአባልነት ዘመን")}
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
                      {translateUi("የአባል ሁኔታ")}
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
                      <option value="ሙሉ አባል">{translateUi("ሙሉ አባል")}</option>
                      <option value="ዕጩ አባል">{translateUi("ዕጩ አባል")}</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                      {translateUi("ወርሃዊ ክፍያ (ብር)")}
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
                        {translateUi("የመድረኩ ዓይነት")}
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
                        {translateUi("የተካሄደበት ቀን")}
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
                        {translateUi("መገኘት የነበረባቸው")}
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
                        {translateUi("የተገኙ አባላት")}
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
                    {translateUi("የሚሰላው የተሳትፎ ምጣኔ፦")} {calcForm7Pct}
                  </p>
                </div>
              )}

              {activeKey === 'form8' && (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                        {translateUi("የታለመው ዘርፍ / ቤተሰብ")}
                      </label>
                      <input
                        type="text"
                        required
                        value={fTargetScope}
                        onChange={(e) => setFTargetScope(e.target.value)}
                        placeholder={translateUi("ለምሳሌ፦ ሕዳሴ ቤተሰብ / የአደረጃጀት ዘርፍ")}
                        className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-ink-light dark:text-ink-dark"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                        {translateUi("ቀን")}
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
                        {translateUi("የክትትል ርዕሰ ጉዳይ")}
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
                        {translateUi("ኃላፊ")}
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
                      {translateUi("የግብረ-መልስ ማጠቃለያ")}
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
                      {translateUi("ሁኔታ")}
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
                      <option value="በሂደት ላይ">{translateUi("በሂደት ላይ")}</option>
                      <option value="ተጠናቋል">{translateUi("ተጠናቋል")}</option>
                      <option value="ክትትል ያስፈልጋል">{translateUi("ክትትል ያስፈልጋል")}</option>
                    </select>
                  </div>
                </div>
              )}

              {activeKey === 'form1' && (
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                    {translateUi("ክ/ከተማ፣ ወረዳና ቤት ቁጥር")}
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
                activeKey === 'form4' ||
                activeKey === 'form5' ||
                activeKey === 'form6') && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                      {translateUi("ስልክ ቁጥር")}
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
                        {translateUi("የተመለመለበት ቀን")}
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
                  {translateUi("ይቅር")}
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-[var(--radius-control)] bg-brand-primary px-4 py-2 text-xs font-semibold text-white hover:bg-brand-primary-hover disabled:opacity-60 cursor-pointer"
                >
                  {submitting
                    ? translateUi("በማስቀመጥ ላይ...")
                    : editingRowId
                      ? translateUi("ለውጦችን አስቀምጥ")
                      : translateUi("መዝግብ")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
