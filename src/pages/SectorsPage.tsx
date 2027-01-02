import { useI18n } from '../i18n/I18nContext';
import React, { lazy, Suspense, useMemo, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  ClipboardList,
  Clock,
  Coins,
  Download,
  Edit3,
  Eye,
  FileText,
  FolderKanban,
  Lock,
  LogIn,
  Megaphone,
  Newspaper,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  memberRowBg,
  memberStickyCellBg,
  memberTableActionCellClass,
  memberTableBodyClass,
  memberTableCellClass,
  memberTableCellMutedClass,
  memberTableClass,
  memberTableDeleteButtonClass,
  memberTableHeadCellClass,
  memberTableHeadClass,
  memberTableHeadNumClass,
  memberTableNumCellClass,
  memberTableScrollClass,
  memberTableScrollStyle,
} from '../components/common/memberTableStyles';
import {
  HIBRET_FAMILIES_META,
  HIBRET_NEWS_COMMITTEES_META,
  HIBRET_SECTORS_META,
} from '../data/hibretUiMetadata';
import {
  buildAuthorizedFileUrl,
  downloadAuthorizedFile,
} from '../services/apiClient';
import type {
  CommitteeMemberEntry,
  CommitteeRegistryItem,
  CoordinatorSectorId,
  FamilyId,
  HibretDocument,
  HibretNewsCategory,
  MainDocumentCategory,
  NewsCommitteeId,
  NewsCommitteeNote,
  SectorTaskStatus,
} from '../types';
import { exportFormToExcel } from '../utils/csvExport';
import {
  createSamplePdfDataUri,
  isSafeDocumentUrl,
} from '../utils/pdfGenerator';
import { notifyError, notifySuccess } from '../utils/feedback';
import { formatBirr, formatBirrAmount, withYePrefix } from '../utils/format';

interface SectorsPageProps {
  onOpenAuth: () => void;
}

const PDFViewer = lazy(() =>
  import('../components/common/PDFViewer').then((module) => ({
    default: module.PDFViewer,
  }))
);
const OrganizationFormsModule = lazy(() =>
  import('../components/sectors/OrganizationFormsModule').then((module) => ({
    default: module.OrganizationFormsModule,
  }))
);

const ModuleLoadingFallback: React.FC = () => {
  const { t: translateUi } = useI18n();
  return (
    <div
      role="status"
      aria-live="polite"
      className="min-h-20 rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-800 bg-surface-card-light dark:bg-surface-card-dark p-4 text-sm text-ink-muted-light dark:text-ink-muted-dark"
    >
      {translateUi('ገጹ በመጫን ላይ ነው...')}
    </div>
  );
};

const NEXT_STATUS: Record<SectorTaskStatus, SectorTaskStatus> = {
  'በመጠባበቅ ላይ': 'በሂደት ላይ',
  'በሂደት ላይ': 'ተጠናቋል',
  ተጠናቋል: 'በመጠባበቅ ላይ',
};

const NEXT_NOTE_STATUS: Record<
  NewsCommitteeNote['status'],
  NewsCommitteeNote['status']
> = {
  ረቂቅ: 'ለማጽደቅ የተላከ',
  'ለማጽደቅ የተላከ': 'የጸደቀ',
  የጸደቀ: 'ረቂቅ',
};

interface DraftCommitteeMember {
  id: string;
  fullNameAm: string;
  roleAm: string;
  phone: string;
}

export const SectorsPage: React.FC<SectorsPageProps> = ({ onOpenAuth }) => {
  const { t: translateUi } = useI18n();
  const {
    currentAccount,
    isSupervisor,
    documents,
    sectorTasks,
    committeeNotes,
    committees,
    newsPosts,
    members,
    familyActivities,
    familyMeetingMinutes,
    todayDate,
    uploadFileToServer,
    addDocument,
    approveDocument,
    deleteDocument,
    reviewFamilyMeetingMinute,
    deleteFamilyMeetingMinute,
    addSectorTask,
    updateSectorTaskStatus,
    addCommitteeNote,
    updateCommitteeNoteStatus,
    deleteCommitteeNote,
    addNewsPost,
    addCommitteeRegistryItem,
    updateCommitteeRegistryItem,
    deleteCommitteeRegistryItem,
  } = useApp();

  const [selectedSectorId, setSelectedSectorId] = useState<CoordinatorSectorId>(
    () =>
      currentAccount?.role === 'VICE_CHAIRPERSON' ? 'politics' : 'organization'
  );
  const [previewDoc, setPreviewDoc] = useState<HibretDocument | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Add Task Modal
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDesc, setTaskDesc] = useState('');
  const [taskDue, setTaskDue] = useState(todayDate);

  // Add Document Modal (Sector or Committee)
  const [docModalOpen, setDocModalOpen] = useState(false);
  const [docScopeMode, setDocScopeMode] = useState<'SECTOR' | 'COMMITTEE'>(
    'SECTOR'
  );
  const [docTitle, setDocTitle] = useState('');
  const [docCode, setDocCode] = useState('');
  const [docCategory, setDocCategory] =
    useState<MainDocumentCategory>('ሪፖርቶች');
  const [docSummary, setDocSummary] = useState('');
  const [docFileUrl, setDocFileUrl] = useState('');
  const [docFileName, setDocFileName] = useState('');
  const [uploadingFile, setUploadingFile] = useState(false);

  // Add News Committee Note Modal
  const [noteModalOpen, setNoteModalOpen] = useState(false);
  const [noteTitle, setNoteTitle] = useState('');
  const [noteContent, setNoteContent] = useState('');

  // Add News Committee Draft News Modal
  const [draftNewsModalOpen, setDraftNewsModalOpen] = useState(false);
  const [draftNewsTitle, setDraftNewsTitle] = useState('');
  const [draftNewsCat, setDraftNewsCat] =
    useState<HibretNewsCategory>('ዜና እና ኩነት');
  const [draftNewsSummary, setDraftNewsSummary] = useState('');
  const [draftNewsContent, setDraftNewsContent] = useState('');

  // Finance Committees Registry Modal (ኮሚቴዎች)
  const [committeeModalOpen, setCommitteeModalOpen] = useState(false);
  const [editingCommittee, setEditingCommittee] =
    useState<CommitteeRegistryItem | null>(null);
  const [comNameAm, setComNameAm] = useState('');
  const [comPurposeAm, setComPurposeAm] = useState('');
  const [comNotesAm, setComNotesAm] = useState('');
  const [comMembersDraft, setComMembersDraft] = useState<
    DraftCommitteeMember[]
  >([{ id: 'cm_init_0', fullNameAm: '', roleAm: 'ሰብሳቢ', phone: '' }]);

  // Search & Filter state for Sector Tasks & Documents
  const [taskSearch, setTaskSearch] = useState('');
  const [taskStatusFilter, setTaskStatusFilter] = useState<
    'ALL' | SectorTaskStatus
  >('ALL');
  const [docSearch, setDocSearch] = useState('');
  const [docCatFilter, setDocCatFilter] = useState<
    'ALL' | MainDocumentCategory
  >('ALL');
  const [docStatusFilter, setDocStatusFilter] = useState<
    'ALL' | 'APPROVED' | 'PENDING'
  >('ALL');

  // Organization Sector Family Reports filter
  const [orgReportFamilyFilter, setOrgReportFamilyFilter] = useState<
    'ALL' | FamilyId
  >('ALL');

  // Finance Member Payment Breakdown filters
  const [financeFamilyFilter, setFinanceFamilyFilter] = useState<
    'ALL' | FamilyId
  >('ALL');
  const [financeSearch, setFinanceSearch] = useState('');

  const isCoordinator = currentAccount?.role === 'COORDINATOR';
  const isNewsCommittee = currentAccount?.role === 'NEWS_COMMITTEE_MEMBER';
  const canAccessSectors = isSupervisor || isCoordinator || isNewsCommittee;

  const activeSectorId: CoordinatorSectorId = useMemo(() => {
    if (isCoordinator && currentAccount?.sectorId) {
      return currentAccount.sectorId;
    }
    return selectedSectorId;
  }, [isCoordinator, currentAccount, selectedSectorId]);

  const activeSectorMeta = useMemo(
    () =>
      HIBRET_SECTORS_META.find((s) => s.id === activeSectorId) ??
      HIBRET_SECTORS_META[0],
    [activeSectorId]
  );

  const activeCommitteeId: NewsCommitteeId = useMemo(() => {
    if (isNewsCommittee && currentAccount?.committeeId) {
      return currentAccount.committeeId;
    }
    return activeSectorMeta.committeeId;
  }, [isNewsCommittee, currentAccount, activeSectorMeta]);

  const activeCommitteeMeta = useMemo(
    () =>
      HIBRET_NEWS_COMMITTEES_META.find((c) => c.id === activeCommitteeId) ??
      HIBRET_NEWS_COMMITTEES_META[0],
    [activeCommitteeId]
  );

  const sectorTasksTotal = useMemo(
    () => sectorTasks.filter((t) => t.sectorId === activeSectorId),
    [sectorTasks, activeSectorId]
  );

  const visibleSectorTasks = useMemo(() => {
    const q = taskSearch.trim().toLowerCase();
    return sectorTasksTotal.filter((t) => {
      if (taskStatusFilter !== 'ALL' && t.status !== taskStatusFilter) {
        return false;
      }
      if (q) {
        const hay =
          `${t.titleAm} ${t.descriptionAm} ${t.assignedToAm} ${t.dueDate}`.toLowerCase();
        return hay.includes(q);
      }
      return true;
    });
  }, [sectorTasksTotal, taskSearch, taskStatusFilter]);

  const sectorDocsTotal = useMemo(
    () =>
      documents.filter(
        (d) => d.scope === 'SECTOR' && d.sectorId === activeSectorId
      ),
    [documents, activeSectorId]
  );

  const visibleSectorDocs = useMemo(() => {
    const q = docSearch.trim().toLowerCase();
    return sectorDocsTotal.filter((d) => {
      if (docCatFilter !== 'ALL' && d.category !== docCatFilter) return false;
      if (docStatusFilter !== 'ALL' && d.status !== docStatusFilter) {
        return false;
      }
      if (q) {
        const hay =
          `${d.titleAm} ${d.docCode} ${d.summaryAm} ${d.submittedBy} ${d.category} ${d.date}`.toLowerCase();
        return hay.includes(q);
      }
      return true;
    });
  }, [sectorDocsTotal, docSearch, docCatFilter, docStatusFilter]);

  const activeCommitteeNotes = useMemo(
    () => committeeNotes.filter((n) => n.committeeId === activeCommitteeId),
    [committeeNotes, activeCommitteeId]
  );

  const activeCommitteeDocs = useMemo(
    () =>
      documents.filter(
        (d) => d.scope === 'COMMITTEE' && d.committeeId === activeCommitteeId
      ),
    [documents, activeCommitteeId]
  );

  const activeCommitteeDraftNews = useMemo(
    () => newsPosts.filter((p) => p.committeeId === activeCommitteeId),
    [newsPosts, activeCommitteeId]
  );

  const oversightSummary = useMemo(() => {
    const totalPendingDocs = documents.filter(
      (d) => d.status === 'PENDING'
    ).length;
    const totalMembersCount = members.length;
    const totalActivitiesCount = familyActivities.length;
    const sectorBreakdown = HIBRET_SECTORS_META.map((sec) => {
      const tasks = sectorTasks.filter((t) => t.sectorId === sec.id);
      const done = tasks.filter((t) => t.status === 'ተጠናቋል').length;
      return {
        ...sec,
        totalTasks: tasks.length,
        doneTasks: done,
      };
    });
    return {
      totalPendingDocs,
      totalMembersCount,
      totalActivitiesCount,
      sectorBreakdown,
    };
  }, [documents, members, familyActivities, sectorTasks]);

  const financeContributionsByFamily = useMemo(() => {
    return HIBRET_FAMILIES_META.map((fam) => {
      const famMembers = members.filter((m) => Number(m.familyId) === fam.id);
      const totalBirr = famMembers.reduce(
        (acc, m) => acc + (Number(m.monthlyContributionBirr) || 0),
        0
      );
      return {
        ...fam,
        memberCount: famMembers.length,
        totalBirr,
      };
    });
  }, [members]);

  const totalFinanceContribution = useMemo(() => {
    const grandTotalBirr = financeContributionsByFamily.reduce(
      (sum, fam) => sum + fam.totalBirr,
      0
    );
    return {
      totalMembers: members.length,
      grandTotalBirr,
    };
  }, [financeContributionsByFamily, members.length]);

  const filteredFinanceMembers = useMemo(() => {
    const q = financeSearch.trim().toLowerCase();
    return members.filter((m) => {
      const famId = Number(m.familyId) as FamilyId;
      if (financeFamilyFilter !== 'ALL' && famId !== financeFamilyFilter) {
        return false;
      }
      if (!q) return true;
      const famName =
        HIBRET_FAMILIES_META.find((f) => f.id === famId)?.nameAm ?? '';
      return `${m.nameAm} ${m.phone ?? ''} ${famName}`
        .toLowerCase()
        .includes(q);
    });
  }, [members, financeFamilyFilter, financeSearch]);

  const filteredFinanceSubtotal = useMemo(
    () =>
      filteredFinanceMembers.reduce(
        (sum, m) => sum + (Number(m.monthlyContributionBirr) || 0),
        0
      ),
    [filteredFinanceMembers]
  );

  const handleExportFinancePaymentsExcel = async () => {
    try {
      const rows = filteredFinanceMembers.map((m, idx) => {
        const famName =
          HIBRET_FAMILIES_META.find((f) => f.id === Number(m.familyId))
            ?.nameAm ?? '-';
        const amount = (Number(m.monthlyContributionBirr) || 0).toFixed(2);
        return [
          String(idx + 1),
          m.nameAm,
          famName,
          m.phone || '-',
          amount,
        ];
      });
      rows.push([
        '',
        `ጠቅላላ ድምር (${filteredFinanceMembers.length} አባላት)`,
        financeFamilyFilter === 'ALL'
          ? translateUi("ሁሉም 4ቱ ቤተሰቦች")
          : HIBRET_FAMILIES_META.find((f) => f.id === financeFamilyFilter)
              ?.nameAm ?? '',
        '',
        filteredFinanceSubtotal.toFixed(2),
      ]);
      rows.push(['', '--- የ4ቱ ቤተሰቦች ድምር ማጠቃለያ ---', '', '', '']);
      financeContributionsByFamily.forEach((fam) => {
        rows.push([
          '',
          fam.nameAm,
          `${fam.memberCount} አባላት`,
          '',
          fam.totalBirr.toFixed(2),
        ]);
      });
      rows.push([
        '',
        `የ4ቱ ቤተሰቦች ጠቅላላ ድምር (${totalFinanceContribution.totalMembers} አባላት)`,
        'ጽናት ሕብረት',
        '',
        totalFinanceContribution.grandTotalBirr.toFixed(2),
      ]);
      await exportFormToExcel(
        {
          sheetName: 'የፋይናንስ_ክፍያ_ዝርዝር',
          title: translateUi("የጽናት ሕብረት — የፋይናንስ ክፍያ ዝርዝር በአባላት እና በቤተሰብ"),
          approvalLine: `የአራቱ ቤተሰቦች ድምር ክፍያ፦ ${formatBirr(totalFinanceContribution.grandTotalBirr)}`,
          headers: ['ተ.ቁ', 'ስም ዝርዝር', 'ቤተሰብ', 'ስልክ ቁጥር', 'ክፍያ (ብር)'],
          rows,
        },
        'tsinat_finance_payments'
      );
      notifySuccess(translateUi("የክፍያ ዝርዝሩ በተሳካ ሁኔታ በኤክሴል ተወርዷል።"));
    } catch {
      notifyError(translateUi("የክፍያ ዝርዝሩን በኤክሴል ማውረድ አልተቻለም።"));
    }
  };

  if (!canAccessSectors) {
    return (
      <div className="rounded-[var(--radius-card)] border border-slate-200 dark:border-slate-800 bg-surface-card-light dark:bg-surface-card-dark p-8 sm:p-10 text-center space-y-4 shadow-[var(--shadow-card)]">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-brand-primary-soft dark:bg-brand-primary/20 text-brand-primary dark:text-brand-primary-light">
          <Lock className="h-6 w-6" />
        </div>
        <div className="space-y-1.5 max-w-md mx-auto">
          <h1 className="font-display text-lg font-bold text-ink-light dark:text-ink-dark">
            {translateUi("የዘርፎች እና የዜና ኮሚቴ ማህደር — የተገደበ መዳረሻ")}
          </h1>
          <p className="text-xs leading-relaxed text-ink-muted-light dark:text-ink-muted-dark">
            {currentAccount
              ? translateUi("ይህ ክፍል ለሕብረቱ ዋና እና ምክትል ሰብሳቢዎች፣ ለ3ቱ ዘርፎች አስተባባሪዎች እና ለ3ቱ የዜና ኮሚቴ አባላት ብቻ የተዘጋጀ ነው።")
              : translateUi("የተመደበልዎትን የዘርፍ ወይም የዜና ኮሚቴ ገጽ ለማየት በመለያዎ ይግቡ።")}
          </p>
        </div>
        {!currentAccount && (
          <button
            type="button"
            onClick={onOpenAuth}
            className="inline-flex items-center gap-2 rounded-[var(--radius-control)] bg-brand-primary px-5 py-2.5 text-xs font-semibold text-white hover:bg-brand-primary-hover cursor-pointer"
          >
            <LogIn className="h-4 w-4" />
            <span>{translateUi("ግባ")}</span>
          </button>
        )}
      </div>
    );
  }

  const handleDownloadDocument = async (doc: HibretDocument) => {
    if (!doc.fileUrl) return;
    const fileName = doc.fileName || `${doc.docCode}.pdf`;
    const ok = await downloadAuthorizedFile(doc.fileUrl, fileName);
    if (!ok) setPreviewDoc(doc);
  };

  const handleAddTaskSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentAccount || !taskTitle.trim() || submitting) return;
    setSubmitting(true);
    try {
      await addSectorTask({
        sectorId: activeSectorId,
        titleAm: taskTitle.trim(),
        descriptionAm: taskDesc.trim() || taskTitle.trim(),
        dueDate: taskDue,
      });
      notifySuccess(translateUi("አዲሱ ተግባር በተሳካ ሁኔታ ተመዝግቧል።"));
      setTaskTitle('');
      setTaskDesc('');
      setTaskModalOpen(false);
    } catch (err) {
      notifyError(
        err instanceof Error ? err.message : translateUi("ተግባሩን መመዝገብ አልተቻለም።")
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleDocFile = async (file?: File) => {
    if (!file) return;
    setUploadingFile(true);
    try {
      const uploaded = await uploadFileToServer(file, { allowAnyType: true });
      setDocFileUrl(uploaded.url);
      setDocFileName(uploaded.fileName);
    } finally {
      setUploadingFile(false);
    }
  };

  const handleAddDocSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentAccount || !docTitle.trim() || uploadingFile || submitting) return;
    setSubmitting(true);
    try {
      const prefix = docScopeMode === 'COMMITTEE' ? translateUi("ኮሚቴ") : translateUi("ዘርፍ");
      const code =
        docCode.trim() ||
        `ወ12/${prefix}/${String(documents.length + 1).padStart(3, '0')}/2018`;
      const scopeLabel =
        docScopeMode === 'COMMITTEE'
          ? activeCommitteeMeta.nameAm
          : activeSectorMeta.nameAm;
      const resolvedUrl =
        docFileUrl && isSafeDocumentUrl(docFileUrl)
          ? docFileUrl
          : createSamplePdfDataUri(
              `${scopeLabel} - ${code}`,
              `${docTitle.trim()} | ${todayDate}`,
              [docSummary.trim() || docTitle.trim()]
            );

      await addDocument({
        docCode: code,
        titleAm: docTitle.trim(),
        category: docCategory,
        scope: docScopeMode,
        sectorId: docScopeMode === 'SECTOR' ? activeSectorId : undefined,
        committeeId:
          docScopeMode === 'COMMITTEE' ? activeCommitteeId : undefined,
        summaryAm: docSummary.trim() || docTitle.trim(),
        fileUrl: resolvedUrl,
        fileName: docFileName || `${code.replace(/\//g, '_')}.pdf`,
      });

      notifySuccess(translateUi("ሰነዱ በተሳካ ሁኔታ ተጭኗል።"));
      setDocTitle('');
      setDocCode('');
      setDocSummary('');
      setDocFileUrl('');
      setDocFileName('');
      setDocModalOpen(false);
    } catch (err) {
      notifyError(err instanceof Error ? err.message : translateUi("ሰነዱን መጫን አልተቻለም።"));
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddNoteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteTitle.trim() || !noteContent.trim() || submitting) return;
    setSubmitting(true);
    try {
      await addCommitteeNote({
        committeeId: activeCommitteeId,
        titleAm: noteTitle.trim(),
        contentAm: noteContent.trim(),
      });
      notifySuccess(translateUi("የኮሚቴ ማስታወሻው በተሳካ ሁኔታ ተመዝግቧል።"));
      setNoteTitle('');
      setNoteContent('');
      setNoteModalOpen(false);
    } catch (err) {
      notifyError(
        err instanceof Error ? err.message : translateUi("ማስታወሻውን መመዝገብ አልተቻለም።")
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddDraftNewsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftNewsTitle.trim() || !draftNewsContent.trim() || submitting) return;
    setSubmitting(true);
    try {
      await addNewsPost({
        titleAm: draftNewsTitle.trim(),
        category: draftNewsCat,
        summaryAm: draftNewsSummary.trim() || draftNewsTitle.trim(),
        contentAm: draftNewsContent.trim(),
        publishedToPublic: false,
        committeeId: activeCommitteeId,
      });
      notifySuccess(translateUi("ረቂቅ ዜናው በተሳካ ሁኔታ ተመዝግቧል።"));
      setDraftNewsTitle('');
      setDraftNewsSummary('');
      setDraftNewsContent('');
      setDraftNewsModalOpen(false);
    } catch (err) {
      notifyError(
        err instanceof Error ? err.message : translateUi("ረቂቅ ዜናውን መላክ አልተቻለም።")
      );
    } finally {
      setSubmitting(false);
    }
  };

  const openCreateCommitteeModal = () => {
    setEditingCommittee(null);
    setComNameAm('');
    setComPurposeAm('');
    setComNotesAm('');
    setComMembersDraft([
      { id: `cm_${Date.now()}`, fullNameAm: '', roleAm: 'ሰብሳቢ', phone: '' },
    ]);
    setCommitteeModalOpen(true);
  };

  const openEditCommitteeModal = (com: CommitteeRegistryItem) => {
    setEditingCommittee(com);
    setComNameAm(com.committeeNameAm);
    setComPurposeAm(com.purposeAm);
    setComNotesAm(com.notesAm);
    setComMembersDraft(
      com.members.length > 0
        ? com.members.map((m) => ({ ...m }))
        : [{ id: `cm_${Date.now()}`, fullNameAm: '', roleAm: 'ሰብሳቢ', phone: '' }]
    );
    setCommitteeModalOpen(true);
  };

  const handleCommitteeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!comNameAm.trim() || submitting) return;
    setSubmitting(true);
    try {
      const cleanMembers = comMembersDraft
        .filter((m) => m.fullNameAm.trim().length > 0)
        .map((m) => ({
          id: m.id,
          fullNameAm: m.fullNameAm.trim(),
          roleAm: m.roleAm.trim() || 'አባል',
          phone: m.phone.trim() || '-',
        }));

      if (editingCommittee) {
        await updateCommitteeRegistryItem(editingCommittee.id, {
          committeeNameAm: comNameAm.trim(),
          purposeAm: comPurposeAm.trim(),
          notesAm: comNotesAm.trim(),
          members: cleanMembers as CommitteeMemberEntry[],
        });
      } else {
        await addCommitteeRegistryItem({
          committeeNameAm: comNameAm.trim(),
          purposeAm: comPurposeAm.trim(),
          notesAm: comNotesAm.trim(),
          members: cleanMembers.map(({ fullNameAm, roleAm, phone }) => ({
            fullNameAm,
            roleAm,
            phone,
          })),
        });
      }
      notifySuccess(
        editingCommittee
          ? translateUi("የኮሚቴው መረጃ በተሳካ ሁኔታ ተዘምኗል።")
          : translateUi("አዲሱ ኮሚቴ በተሳካ ሁኔታ ተመዝግቧል።")
      );
      setCommitteeModalOpen(false);
    } catch (err) {
      notifyError(
        err instanceof Error ? err.message : translateUi("የኮሚቴውን መረጃ ማስቀመጥ አልተቻለም።")
      );
    } finally {
      setSubmitting(false);
    }
  };

  // =========================================================================
  // Isolated News Committee Workspace (for NEWS_COMMITTEE_MEMBER role)
  // =========================================================================
  if (isNewsCommittee) {
    return (
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200 dark:border-slate-800 pb-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-brand-primary dark:text-brand-primary-light">
              <Newspaper className="h-4 w-4 shrink-0" />
              <span>{translateUi("የተመደበልዎ የዜና ኮሚቴ መሥሪያ ገጽ ብቻ")}</span>
            </div>
            <h1 className="mt-1 font-display text-2xl font-bold text-ink-light dark:text-ink-dark">
              {activeCommitteeMeta.nameAm}
            </h1>
            <p className="mt-1 text-xs text-ink-muted-light dark:text-ink-muted-dark">
              {activeCommitteeMeta.descriptionAm}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setNoteModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold text-ink-light dark:text-ink-dark hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5 text-brand-primary" />
              <span>{translateUi("የኮሚቴ ዘገባ / ማስታወሻ")}</span>
            </button>
            <button
              type="button"
              onClick={() => setDraftNewsModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-[var(--radius-control)] bg-brand-primary px-3.5 py-2 text-xs font-semibold text-white hover:bg-brand-primary-hover cursor-pointer whitespace-nowrap"
            >
              <Megaphone className="h-3.5 w-3.5" />
              <span>{translateUi("የዜና ረቂቅ ላክ")}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setDocScopeMode('COMMITTEE');
                setDocModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold text-ink-light dark:text-ink-dark hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
            >
              <Upload className="h-3.5 w-3.5 text-brand-accent" />
              <span>{translateUi("የኮሚቴ ሰነድ ጫን")}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Committee Notes / Reports */}
          <section className="rounded-[var(--radius-card)] border border-slate-200 dark:border-slate-800 bg-surface-card-light dark:bg-surface-card-dark p-5 shadow-[var(--shadow-card)] space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h2 className="font-display text-sm font-bold text-ink-light dark:text-ink-dark">
                {translateUi("የኮሚቴ ማስታወሻዎች እና ዘገባዎች")}
              </h2>
              <span className="font-mono-tabular text-xs text-ink-muted-light dark:text-ink-muted-dark">
                {activeCommitteeNotes.length}
              </span>
            </div>
            {activeCommitteeNotes.length === 0 ? (
              <p className="py-6 text-center text-xs text-ink-muted-light dark:text-ink-muted-dark">
                {translateUi("እስካሁን የተመዘገበ የኮሚቴ ማስታወሻ የለም።")}
              </p>
            ) : (
              <div className="space-y-3">
                {activeCommitteeNotes.map((n) => (
                  <div
                    key={n.id}
                    className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-800 bg-surface-light dark:bg-surface-dark p-3.5 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-bold text-ink-light dark:text-ink-dark">
                        {n.titleAm}
                      </p>
                      <span className="rounded bg-brand-primary-soft dark:bg-brand-primary/20 px-2 py-0.5 text-[10px] font-semibold text-brand-primary dark:text-brand-primary-light">
                        {n.status}
                      </span>
                    </div>
                    <p className="text-xs leading-relaxed text-ink-muted-light dark:text-ink-muted-dark whitespace-pre-line">
                      {n.contentAm}
                    </p>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink-muted-light dark:text-ink-muted-dark">
                      <span>
                        {translateUi("አቅራቢ፦")} {n.authorName} · {n.createdAt}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          void deleteCommitteeNote(n.id);
                        }}
                        className="text-red-500 hover:underline cursor-pointer"
                      >
                        {translateUi("ሰርዝ")}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Draft News & Committee Docs */}
          <div className="space-y-6">
            <section className="rounded-[var(--radius-card)] border border-slate-200 dark:border-slate-800 bg-surface-card-light dark:bg-surface-card-dark p-5 shadow-[var(--shadow-card)] space-y-4">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
                <h2 className="font-display text-sm font-bold text-ink-light dark:text-ink-dark">
                  {translateUi("ለሕብረቱ ሰብሳቢ የተላኩ የዜና ረቂቆች")}
                </h2>
                <span className="font-mono-tabular text-xs text-ink-muted-light dark:text-ink-muted-dark">
                  {activeCommitteeDraftNews.length}
                </span>
              </div>
              {activeCommitteeDraftNews.length === 0 ? (
                <p className="py-4 text-center text-xs text-ink-muted-light dark:text-ink-muted-dark">
                  {translateUi("እስካሁን የተላከ የዜና ረቂቅ የለም።")}
                </p>
              ) : (
                <div className="space-y-3">
                  {activeCommitteeDraftNews.map((post) => (
                    <div
                      key={post.id}
                      className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-800 bg-surface-light dark:bg-surface-dark p-3.5 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-semibold text-brand-primary dark:text-brand-primary-light">
                          {post.category} · {post.publishedDate}
                        </span>
                        <span
                          className={`font-semibold ${
                            post.publishedToPublic
                              ? "text-emerald-700 dark:text-emerald-400"
                              : "text-amber-700 dark:text-amber-300"
                          }`}
                        >
                          {post.publishedToPublic
                            ? translateUi("✓ ለሕዝብ ይፋ ሆኗል")
                            : translateUi("በሰብሳቢ ግምገማ ላይ (ረቂቅ)")}
                        </span>
                      </div>
                      <p className="text-xs font-bold text-ink-light dark:text-ink-dark">
                        {post.titleAm}
                      </p>
                      <p className="text-xs text-ink-muted-light dark:text-ink-muted-dark">
                        {post.summaryAm}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="rounded-[var(--radius-card)] border border-slate-200 dark:border-slate-800 bg-surface-card-light dark:bg-surface-card-dark p-5 shadow-[var(--shadow-card)] space-y-4">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
                <h2 className="font-display text-sm font-bold text-ink-light dark:text-ink-dark">
                  {translateUi("የኮሚቴው ሰነዶች")}
                </h2>
                <span className="font-mono-tabular text-xs text-ink-muted-light dark:text-ink-muted-dark">
                  {activeCommitteeDocs.length}
                </span>
              </div>
              {activeCommitteeDocs.length === 0 ? (
                <p className="py-4 text-center text-xs text-ink-muted-light dark:text-ink-muted-dark">
                  {translateUi("እስካሁን የተቀመጠ የኮሚቴ ሰነድ የለም።")}
                </p>
              ) : (
                <div className="space-y-3">
                  {activeCommitteeDocs.map((doc) => (
                    <div
                      key={doc.id}
                      className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-800 bg-surface-light dark:bg-surface-dark p-3.5 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <span className="font-mono-tabular font-semibold text-brand-primary dark:text-brand-primary-light">
                          {doc.docCode} · {doc.date}
                        </span>
                        <span className="font-semibold text-ink-muted-light dark:text-ink-muted-dark">
                          {doc.status === 'APPROVED' ? translateUi("✓ የጸደቀ") : translateUi("በመጠባበቅ ላይ")}
                        </span>
                      </div>
                      <p className="text-xs font-bold text-ink-light dark:text-ink-dark">
                        {doc.titleAm}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setPreviewDoc(doc)}
                          className="inline-flex items-center gap-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-ink-light dark:text-ink-dark cursor-pointer"
                        >
                          <Eye className="h-3 w-3 text-brand-primary" />
                          <span>{translateUi("እይ")}</span>
                        </button>
                        {doc.fileUrl && (
                          <button
                            type="button"
                            onClick={() => {
                              void handleDownloadDocument(doc);
                            }}
                            className="inline-flex items-center gap-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-ink-light dark:text-ink-dark cursor-pointer"
                          >
                            <Download className="h-3 w-3" />
                            <span>{translateUi("አውርድ")}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>

        {previewDoc && (
          <Suspense fallback={<ModuleLoadingFallback />}>
            <PDFViewer
              isOpen={Boolean(previewDoc)}
              titleAm={previewDoc.titleAm}
              docCode={previewDoc.docCode}
              summaryAm={previewDoc.summaryAm}
              fileUrl={previewDoc.fileUrl}
              fileName={previewDoc.fileName}
              submittedBy={previewDoc.submittedBy}
              submittedDate={previewDoc.date}
              status={previewDoc.status}
              onClose={() => setPreviewDoc(null)}
            />
          </Suspense>
        )}

        {/* Note Modal */}
        {noteModalOpen && (
          <div
            className="phone-sheet fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4"
            role="dialog"
            aria-modal="true"
            onClick={() => setNoteModalOpen(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md overflow-hidden rounded-[var(--radius-card)] border border-slate-200 dark:border-slate-800 bg-surface-card-light dark:bg-surface-card-dark shadow-2xl"
            >
              <div className="h-1 w-full bg-gradient-to-r from-brand-gold via-brand-primary to-brand-rose" />
              <div className="flex items-start justify-between gap-2 border-b border-slate-200 dark:border-slate-800 px-4 py-3.5 sm:items-center sm:px-5 sm:py-4">
                <h3 className="font-display text-sm font-bold text-ink-light dark:text-ink-dark">
                  {withYePrefix(activeCommitteeMeta.nameAm)} {translateUi("ዘገባ / ማስታወሻ")}
                </h3>
                <button
                  type="button"
                  onClick={() => setNoteModalOpen(false)}
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  aria-label={translateUi("ዝጋ")}
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <form onSubmit={handleAddNoteSubmit} className="p-5 space-y-3.5">
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                    {translateUi("ርዕስ")}
                  </label>
                  <input
                    type="text"
                    required
                    value={noteTitle}
                    onChange={(e) => setNoteTitle(e.target.value)}
                    className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-ink-light dark:text-ink-dark"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                    {translateUi("ዝርዝር ዘገባ / ማስታወሻ")}
                  </label>
                  <textarea
                    rows={4}
                    required
                    value={noteContent}
                    onChange={(e) => setNoteContent(e.target.value)}
                    className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-ink-light dark:text-ink-dark"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setNoteModalOpen(false)}
                    className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-ink-light dark:text-ink-dark cursor-pointer"
                  >
                    {translateUi("ይቅር")}
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="rounded-[var(--radius-control)] bg-brand-primary px-4 py-2 text-xs font-semibold text-white hover:bg-brand-primary-hover disabled:opacity-60 cursor-pointer"
                  >
                    {submitting ? translateUi("በመመዝገብ ላይ...") : translateUi("መዝግብ")}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Draft News Modal */}
        {draftNewsModalOpen && (
          <div
            className="phone-sheet fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4"
            role="dialog"
            aria-modal="true"
            onClick={() => setDraftNewsModalOpen(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md overflow-hidden rounded-[var(--radius-card)] border border-slate-200 dark:border-slate-800 bg-surface-card-light dark:bg-surface-card-dark shadow-2xl"
            >
              <div className="h-1 w-full bg-gradient-to-r from-brand-gold via-brand-primary to-brand-rose" />
              <div className="flex items-start justify-between gap-2 border-b border-slate-200 dark:border-slate-800 px-4 py-3.5 sm:items-center sm:px-5 sm:py-4">
                <h3 className="font-display text-sm font-bold text-ink-light dark:text-ink-dark">
                  {translateUi("የዜና ረቂቅ ለዋና ሰብሳቢ መላኪያ")}
                </h3>
                <button
                  type="button"
                  onClick={() => setDraftNewsModalOpen(false)}
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  aria-label={translateUi("ዝጋ")}
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <form
                onSubmit={handleAddDraftNewsSubmit}
                className="p-5 space-y-3.5"
              >
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                    {translateUi("የዜናው ርዕስ")}
                  </label>
                  <input
                    type="text"
                    required
                    value={draftNewsTitle}
                    onChange={(e) => setDraftNewsTitle(e.target.value)}
                    className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-ink-light dark:text-ink-dark"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                    {translateUi("ምድብ")}
                  </label>
                  <select
                    value={draftNewsCat}
                    onChange={(e) =>
                      setDraftNewsCat(e.target.value as HibretNewsCategory)
                    }
                    className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-ink-light dark:text-ink-dark"
                  >
                    <option value="ዜና እና ኩነት">{translateUi("ዜና እና ኩነት")}</option>
                    <option value="ጥሪዎች እና ግንኙነት">{translateUi("ጥሪዎች እና ግንኙነት")}</option>
                    <option value="የተሰሩ ሥራዎች">{translateUi("የተሰሩ ሥራዎች")}</option>
                    <option value="ማስታወቂያ">{translateUi("ማስታወቂያ")}</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                    {translateUi("አጭር ማጠቃለያ")}
                  </label>
                  <input
                    type="text"
                    value={draftNewsSummary}
                    onChange={(e) => setDraftNewsSummary(e.target.value)}
                    className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-ink-light dark:text-ink-dark"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                    {translateUi("ሙሉ ዜና / ዘገባ")}
                  </label>
                  <textarea
                    rows={4}
                    required
                    value={draftNewsContent}
                    onChange={(e) => setDraftNewsContent(e.target.value)}
                    className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-ink-light dark:text-ink-dark"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setDraftNewsModalOpen(false)}
                    className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-ink-light dark:text-ink-dark cursor-pointer"
                  >
                    {translateUi("ይቅር")}
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="rounded-[var(--radius-control)] bg-brand-primary px-4 py-2 text-xs font-semibold text-white hover:bg-brand-primary-hover disabled:opacity-60 cursor-pointer"
                  >
                    {submitting ? translateUi("በመላክ ላይ...") : translateUi("ረቂቁን ላክ")}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Committee Document Modal */}
        {docModalOpen && (
          <div
            className="phone-sheet fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4"
            role="dialog"
            aria-modal="true"
            onClick={() => setDocModalOpen(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md overflow-hidden rounded-[var(--radius-card)] border border-slate-200 dark:border-slate-800 bg-surface-card-light dark:bg-surface-card-dark shadow-2xl"
            >
              <div className="h-1 w-full bg-gradient-to-r from-brand-gold via-brand-primary to-brand-rose" />
              <div className="flex items-start justify-between gap-2 border-b border-slate-200 dark:border-slate-800 px-4 py-3.5 sm:items-center sm:px-5 sm:py-4">
                <h3 className="font-display text-sm font-bold text-ink-light dark:text-ink-dark">
                  {withYePrefix(activeCommitteeMeta.nameAm)} {translateUi("ሰነድ መጫኛ")}
                </h3>
                <button
                  type="button"
                  onClick={() => setDocModalOpen(false)}
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  aria-label={translateUi("ዝጋ")}
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <form onSubmit={handleAddDocSubmit} className="p-5 space-y-3.5">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                      {translateUi("የሰነድ ኮድ")}
                    </label>
                    <input
                      type="text"
                      value={docCode}
                      onChange={(e) => setDocCode(e.target.value)}
                      placeholder={translateUi("ወ12/ኮሚቴ/001/2018")}
                      className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono-tabular text-ink-light dark:text-ink-dark"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                      {translateUi("ምድብ")}
                    </label>
                    <select
                      value={docCategory}
                      onChange={(e) =>
                        setDocCategory(e.target.value as MainDocumentCategory)
                      }
                      className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-ink-light dark:text-ink-dark"
                    >
                      <option value="ሪፖርቶች">{translateUi("ሪፖርቶች")}</option>
                      <option value="ዕቅዶች">{translateUi("ዕቅዶች")}</option>
                      <option value="ቃለ-ጉባኤዎች">{translateUi("ቃለ-ጉባኤዎች")}</option>
                      <option value="መመሪያዎችና ልሳናት">{translateUi("መመሪያዎችና ልሳናት")}</option>
                    </select>
                  </div>
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                    {translateUi("የሰነዱ ርዕስ")}
                  </label>
                  <input
                    type="text"
                    required
                    value={docTitle}
                    onChange={(e) => setDocTitle(e.target.value)}
                    className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-ink-light dark:text-ink-dark"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                    {translateUi("ማጠቃለያ")}
                  </label>
                  <textarea
                    rows={2}
                    value={docSummary}
                    onChange={(e) => setDocSummary(e.target.value)}
                    className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-ink-light dark:text-ink-dark"
                  />
                </div>
                <div className="space-y-2">
                  <div className="space-y-2">
                <label className="flex items-center justify-center gap-2 rounded-[var(--radius-control)] border border-dashed border-slate-300 dark:border-slate-700 px-3 py-2.5 text-xs font-medium text-ink-muted-light dark:text-ink-muted-dark cursor-pointer">
                  <Upload className="h-4 w-4 text-brand-primary" />
                  <span>
                    {uploadingFile
                      ? translateUi("ፋይሉ በመጫን ላይ ነው...")
                      : docFileName || 'PDF ፋይል ይምረጡ (አማራጭ)'}
                  </span>
                  <input
                    type="file"
                    accept="application/pdf,.pdf,.doc,.docx,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,.png,.jpg,.jpeg,.webp,.txt"
                    onChange={(e) => {
                      void handleDocFile(e.target.files?.[0]);
                      e.currentTarget.value = '';
                    }}
                    className="hidden"
                  />
                </label>
                {docFileName && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2">
                    <span className="min-w-0 truncate text-[11px] text-ink-muted-light dark:text-ink-muted-dark">{docFileName}</span>
                    <button
                      type="button"
                      onMouseDown={(e) => { e.preventDefault(); e.stopPropagation(); }}
                      onClick={(e) => { e.preventDefault(); e.stopPropagation(); setDocFileUrl(''); setDocFileName(''); }}
                      className="inline-flex shrink-0 items-center gap-1 rounded px-2 py-1 text-[11px] font-semibold text-red-600 hover:bg-red-50 active:bg-red-100 dark:text-red-400 dark:hover:bg-red-950/40 cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" />
                      <span>{translateUi('አንሳ')}</span>
                    </button>
                  </div>
                )}
              </div>
                  {docFileName && !uploadingFile && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2">
                      <span className="min-w-0 truncate text-[11px] text-ink-muted-light dark:text-ink-muted-dark">{docFileName}</span>
                      <button
                        type="button"
                        onMouseDown={(e) => { e.preventDefault(); e.stopPropagation(); }}
                        onClick={(e) => { e.preventDefault(); e.stopPropagation(); setDocFileUrl(''); setDocFileName(''); }}
                        className="inline-flex shrink-0 items-center gap-1 rounded px-2 py-1 text-[11px] font-semibold text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40 cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" />
                        <span>{translateUi('አንሳ')}</span>
                      </button>
                    </div>
                  )}
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setDocModalOpen(false)}
                    className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-ink-light dark:text-ink-dark cursor-pointer"
                  >
                    {translateUi("ይቅር")}
                  </button>
                  <button
                    type="submit"
                    disabled={uploadingFile || submitting}
                    className="rounded-[var(--radius-control)] bg-brand-primary px-4 py-2 text-xs font-semibold text-white hover:bg-brand-primary-hover disabled:opacity-60 cursor-pointer"
                  >
                    {submitting ? translateUi("በመጫን ላይ...") : translateUi("ሰነዱን ጫን")}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // Sector Coordinator & Supervisor Workspace (3 Sectors + Linked News Committees)
  // =========================================================================
  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200 dark:border-slate-800 pb-4">
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-bold text-ink-light dark:text-ink-dark">
            {activeSectorMeta.nameAm}
          </h1>
          <p className="mt-1 text-xs text-ink-muted-light dark:text-ink-muted-dark">
            {translateUi("አስተባባሪ፦")} {activeSectorMeta.coordinatorAm} ·{' '}
            {activeSectorMeta.committeeNameAm}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setTaskModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold text-ink-light dark:text-ink-dark hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5 text-brand-primary" />
            <span>{translateUi("ተግባር መዝግብ")}</span>
          </button>
          <button
            type="button"
            onClick={() => setNoteModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold text-ink-light dark:text-ink-dark hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            <Newspaper className="h-3.5 w-3.5 text-brand-accent" />
            <span>{translateUi("የዜና ኮሚቴ ማስታወሻ")}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setDocScopeMode('SECTOR');
              setDocModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-[var(--radius-control)] bg-brand-primary px-3.5 py-2 text-xs font-semibold text-white hover:bg-brand-primary-hover cursor-pointer whitespace-nowrap"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>{translateUi("የዘርፍ ሰነድ ጫን")}</span>
          </button>
        </div>
      </div>

      {/* Supervisor 3-Sector Switcher (Hidden for scoped Coordinators) */}
      {isSupervisor && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3" role="tablist">
          {HIBRET_SECTORS_META.map((sec) => {
            const active = sec.id === activeSectorId;
            return (
              <button
                key={sec.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedSectorId(sec.id)}
                className={`text-left rounded-[var(--radius-control)] border p-4 transition-colors cursor-pointer ${
                  active
                    ? "border-brand-primary bg-brand-primary text-white"
                    : "border-slate-200 dark:border-slate-800 bg-surface-card-light dark:bg-surface-card-dark text-ink-light dark:text-ink-dark hover:border-brand-primary/40"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <FolderKanban
                    className={`h-4 w-4 shrink-0 ${
                      active
                        ? "text-white"
                        : "text-brand-primary dark:text-brand-primary-light"
                    }`}
                  />
                  {sec.hasOfficialForms && (
                    <span
                      className={`text-[11px] font-semibold ${
                        active
                          ? "text-white/90"
                          : "text-brand-accent dark:text-brand-gold"
                      }`}
                    >
                      {translateUi("ቅጽ 1–8")}
                    </span>
                  )}
                  {sec.hasCommitteesRegistry && (
                    <span
                      className={`text-[11px] font-semibold ${
                        active
                          ? "text-white/90"
                          : "text-brand-accent dark:text-brand-gold"
                      }`}
                    >
                      {translateUi("ክፍያ እና ኮሚቴዎች")}
                    </span>
                  )}
                </div>
                <p className="mt-2 font-display text-sm font-bold leading-snug">
                  {sec.nameAm}
                </p>
                <p
                  className={`mt-0.5 text-xs ${
                    active
                      ? "text-white/85"
                      : "text-ink-muted-light dark:text-ink-muted-dark"
                  }`}
                >
                  {sec.coordinatorAm}
                </p>
              </button>
            );
          })}
        </div>
      )}

      {/* Supervisor-only Hibret-wide Overview */}
      {activeSectorId === 'politics' && isSupervisor && (
        <section className="rounded-[var(--radius-card)] border border-brand-primary/25 bg-surface-card-light dark:bg-surface-card-dark p-5 shadow-[var(--shadow-card)] space-y-4">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-brand-primary dark:text-brand-primary-light" />
              <h2 className="font-display text-base font-bold text-ink-light dark:text-ink-dark">
                {translateUi("አጠቃላይ የሕብረት እንቅስቃሴ ቅኝት")}
              </h2>
            </div>
            <span className="text-xs font-mono-tabular text-ink-muted-light dark:text-ink-muted-dark">
              {translateUi("አባላት፦")} {oversightSummary.totalMembersCount} {translateUi("· ውይይቶች፦")}{' '}
              {oversightSummary.totalActivitiesCount} {translateUi("· የሚጸድቁ ሰነዶች፦")}{' '}
              {oversightSummary.totalPendingDocs}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {oversightSummary.sectorBreakdown.map((sec) => (
              <div
                key={sec.id}
                className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-800 bg-surface-light dark:bg-surface-dark p-3.5 space-y-1"
              >
                <p className="text-xs font-bold text-ink-light dark:text-ink-dark">
                  {sec.nameAm}
                </p>
                <p className="text-[11px] text-ink-muted-light dark:text-ink-muted-dark">
                  {sec.coordinatorAm}
                </p>
                <p className="text-xs font-mono-tabular font-semibold text-brand-primary dark:text-brand-primary-light">
                  {translateUi("ተግባራት፦")} {sec.doneTasks} / {sec.totalTasks} {translateUi("ተጠናቋል")}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Organization Sector Official Forms 1 to 8 & Family Org Reports */}
      {activeSectorId === 'organization' && (
        <div className="space-y-6">
          <section className="rounded-[var(--radius-card)] border border-slate-200 dark:border-slate-800 bg-surface-card-light dark:bg-surface-card-dark p-5 shadow-[var(--shadow-card)] space-y-4">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-brand-primary dark:text-brand-primary-light" />
                <h2 className="font-display text-base font-bold text-ink-light dark:text-ink-dark">
                  {translateUi("ከ4ቱ ቤተሰቦች የቀረቡ የአደረጃጀት ሪፖርቶች")}
                </h2>
              </div>
              {orgReportFamilyFilter !== 'ALL' && (
                <button
                  type="button"
                  onClick={() => setOrgReportFamilyFilter('ALL')}
                  className="inline-flex items-center gap-1 self-start text-xs font-semibold text-brand-primary dark:text-brand-primary-light hover:underline cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>{translateUi("ሁሉንም ቤተሰቦች አሳይ")}</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {HIBRET_FAMILIES_META.map((fam) => {
                const memCount = members.filter(
                  (m) => Number(m.familyId) === fam.id
                ).length;
                const actCount = familyActivities.filter(
                  (a) => Number(a.familyId) === fam.id
                ).length;
                const selected = orgReportFamilyFilter === fam.id;
                return (
                  <button
                    key={fam.id}
                    type="button"
                    onClick={() =>
                      setOrgReportFamilyFilter((prev) =>
                        prev === fam.id ? 'ALL' : fam.id
                      )
                    }
                    className={`text-left rounded-[var(--radius-control)] border p-3.5 space-y-1 transition-colors cursor-pointer ${
                      selected
                        ? "border-brand-primary bg-brand-primary-soft/60 dark:bg-brand-primary/20"
                        : "border-slate-200 dark:border-slate-800 bg-surface-light dark:bg-surface-dark hover:border-brand-primary/40"
                    }`}
                  >
                    <p className="text-xs font-bold text-ink-light dark:text-ink-dark">
                      {fam.nameAm}
                    </p>
                    <p className="text-[11px] text-ink-muted-light dark:text-ink-muted-dark truncate">
                      {translateUi("ሰብሳቢ፦")} {fam.chairpersonAm}
                    </p>
                    <p className="text-xs font-mono-tabular font-semibold text-brand-primary dark:text-brand-primary-light">
                      {isSupervisor && memCount > 0
                        ? `${memCount} አባላት · ${actCount} ሪፖርቶች`
                        : `${actCount} የቀረቡ ሪፖርቶች`}
                    </p>
                  </button>
                );
              })}
            </div>

            {(() => {
              const visibleOrgReports = familyActivities.filter(
                (a) =>
                  orgReportFamilyFilter === 'ALL' ||
                  Number(a.familyId) === orgReportFamilyFilter
              );
              if (visibleOrgReports.length === 0) {
                return (
                  <p className="py-4 text-center text-xs text-ink-muted-light dark:text-ink-muted-dark">
                    {translateUi("እስካሁን ከቤተሰቦች የቀረበ የአደረጃጀት ሪፖርት የለም።")}
                  </p>
                );
              }
              return (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {visibleOrgReports.map((act) => {
                    const famName =
                      HIBRET_FAMILIES_META.find(
                        (f) => f.id === Number(act.familyId)
                      )?.nameAm ?? '-';
                    return (
                      <div
                        key={act.id}
                        className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-800 bg-surface-light dark:bg-surface-dark p-3.5 space-y-1.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                          <span className="font-semibold text-brand-primary dark:text-brand-primary-light">
                            {famName} · {act.activityTypeAm}
                          </span>
                          <span className="font-mono-tabular text-ink-muted-light dark:text-ink-muted-dark">
                            {act.date}
                          </span>
                        </div>
                        <p className="text-xs font-bold text-ink-light dark:text-ink-dark">
                          {act.titleAm}
                        </p>
                        <p className="text-xs text-ink-muted-light dark:text-ink-muted-dark">
                          {act.notesAm}
                        </p>
                        <p className="text-[11px] text-ink-muted-light dark:text-ink-muted-dark">
                          {translateUi("ቦታ፦")} {act.locationAm} {translateUi("· ተሳታፊዎች፦")}{' '}
                          <span className="font-mono-tabular font-semibold">
                            {act.attendeesCount}
                          </span>{' '}
                          {translateUi("· አቅራቢ፦")} {act.recordedBy}
                        </p>
                      </div>
                    );
                  })}
                </div>
              );
            })()}
          </section>

          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-ink-light dark:text-ink-dark">
                {translateUi("ኦፊሴላዊ የአደረጃጀት ቅጾች (ቅጽ 1 እስከ ቅጽ 8)")}
              </h2>
            </div>
            <Suspense fallback={<ModuleLoadingFallback />}>
              <OrganizationFormsModule />
            </Suspense>
          </section>
        </div>
      )}

      {/* Politics Sector: Family discussion minutes oversight (1-12 per family) */}
      {activeSectorId === 'politics' && (() => {
        const minutes = (familyMeetingMinutes || []).slice().sort((a:any,b:any)=> (Number(a.familyId)-Number(b.familyId)) || (Number(a.slot)-Number(b.slot)));
        const canReview = isSupervisor || (currentAccount?.role === 'COORDINATOR' && currentAccount.sectorId === 'politics');
        const canDelete = canReview;
        const deleteMinute = async (m: any) => {
          if (!window.confirm(translateUi("ይህን የቤተሰብ ውይይት መዝገብ ሰርዝ?"))) return;
          try {
            await deleteFamilyMeetingMinute(m.familyId, m.id);
            notifySuccess(translateUi("የቤተሰብ ውይይት መዝገብ ተሰርዟል።"));
          } catch (error) {
            notifyError(error instanceof Error ? error.message : translateUi("አልተሳካም።"));
          }
        };
        const familyName = (id: any) => (HIBRET_FAMILIES_META.find(f=>Number(f.id)===Number(id))?.nameAm) || ('ቤተሰብ ' + id);
        return (
          <section className="mb-6 rounded-[var(--radius-card)] border border-slate-200 dark:border-slate-800 bg-surface-card-light dark:bg-surface-card-dark p-5 shadow-sm">
            <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand-primary dark:text-brand-primary-light">{translateUi("የቤተሰብ ውይይት ቁጥጥር")}</p>
                <h2 className="mt-1 font-display text-lg font-bold text-ink-light dark:text-ink-dark">{translateUi("የቤተሰብ ውይይት መዝገቦች (1–12)")}</h2>
                <p className="mt-1 text-xs text-ink-muted-light dark:text-ink-muted-dark">{translateUi("ከአራቱ ቤተሰቦች የገቡ የውይይት ቃለ-ጉባኤ መዝገቦችን ይመልከቱ እና ይገምግሙ። የተገመገመ መዝገብ ይቆለፋል።")}</p>
              </div>
              <span className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-950/30 dark:text-emerald-300 dark:ring-emerald-900">{translateUi("የተጠበቁ")} {minutes.filter((m:any)=>m.isSecured||m.status==='secured').length}/{minutes.length || 0}</span>
            </div>
            <div className={memberTableScrollClass} style={memberTableScrollStyle}>
              <table className={memberTableClass} style={{ minWidth: 940 }}>
                <thead className={memberTableHeadClass}>
                  <tr>
                    <th scope="col" className={memberTableHeadNumClass}>
                      {translateUi("ተ.ቁ")}
                    </th>
                    <th
                      scope="col"
                      className={`min-w-[140px] ${memberTableHeadCellClass}`}
                    >
                      {translateUi("ቤተሰብ")}
                    </th>
                    <th
                      scope="col"
                      className={`min-w-[76px] ${memberTableHeadCellClass}`}
                    >
                      {translateUi("ውይይት")}
                    </th>
                    <th
                      scope="col"
                      className={`min-w-[130px] ${memberTableHeadCellClass}`}
                    >
                      {translateUi("ቀን")}
                    </th>
                    <th
                      scope="col"
                      className={`min-w-[220px] ${memberTableHeadCellClass}`}
                    >
                      {translateUi("ርዕስ")}
                    </th>
                    <th
                      scope="col"
                      className={`min-w-[120px] ${memberTableHeadCellClass}`}
                    >
                      {translateUi("ሁኔታ")}
                    </th>
                    <th
                      scope="col"
                      className={`min-w-[90px] ${memberTableHeadCellClass}`}
                    >
                      {translateUi("ፋይል")}
                    </th>
                    {(canReview || canDelete) && (
                      <th
                        scope="col"
                        className={`min-w-[210px] ${memberTableHeadCellClass} text-right`}
                      >
                        {translateUi("እርምጃ")}
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody className={memberTableBodyClass}>
                  {minutes.length === 0 ? (
                    <tr>
                      <td
                        colSpan={canReview || canDelete ? 8 : 7}
                        className="px-4 py-8 text-center text-sm text-ink-muted-light dark:text-ink-muted-dark"
                      >
                        {translateUi("ገና የተመዘገበ የቤተሰብ ውይይት የለም።")}
                      </td>
                    </tr>
                  ) : (
                    minutes.map((m: any, idx: number) => {
                      const locked = m.isSecured || m.status === 'secured';
                      return (
                        <tr
                          key={m.id}
                          className={`group ${memberRowBg(idx)} hover:bg-slate-100/80 dark:hover:bg-slate-800/60`}
                        >
                          <td
                            className={`${memberTableNumCellClass} ${memberStickyCellBg(idx)}`}
                          >
                            {idx + 1}
                          </td>
                          <td className={`min-w-[140px] px-4 py-3 font-medium text-ink-light dark:text-ink-dark whitespace-nowrap border-r border-slate-200/70 dark:border-slate-800`}>
                            {familyName(m.familyId)}
                          </td>
                          <td className={memberTableCellMutedClass}>#{m.slot}</td>
                          <td className={memberTableCellMutedClass}>{m.meetingDate}</td>
                          <td className={`min-w-[220px] px-3 py-3 text-ink-light dark:text-ink-dark whitespace-nowrap border-r border-slate-200/70 dark:border-slate-800`}>
                            <div className="font-medium">{m.discussionTopic}</div>
                            <div className="text-xs text-ink-muted-light dark:text-ink-muted-dark">
                              {translateUi("በ")} {m.uploadedByName}
                            </div>
                          </td>
                          <td className={memberTableCellClass}>
                            <span
                              className={
                                "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold " +
                                (locked
                                  ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
                                  : "bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300")
                              }
                            >
                              {locked
                                ? translateUi("የተጠበቀ")
                                : translateUi("የተመዘገበ")}
                            </span>
                          </td>
                          <td className={memberTableCellClass}>
                            <a
                              href={buildAuthorizedFileUrl(m.fileUrl)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="font-semibold text-brand-primary dark:text-brand-primary-light hover:underline"
                            >
                              {translateUi("ክፈት")}
                            </a>
                          </td>
                          {(canReview || canDelete) && (
                            <td className={memberTableActionCellClass}>
                              <div className="inline-flex items-center justify-end gap-1.5">
                                {canReview && !locked ? (
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      try {
                                        await reviewFamilyMeetingMinute(
                                          m.familyId as any,
                                          m.id
                                        );
                                        notifySuccess(
                                          translateUi("የውይይት መዝገቡ ተገምግሞ ተቆልፏል።")
                                        );
                                      } catch (e) {
                                        notifyError(
                                          e instanceof Error
                                            ? e.message
                                            : translateUi("ማጽደቅ አልተቻለም።")
                                        );
                                      }
                                    }}
                                    className="inline-flex min-h-[44px] items-center rounded-lg bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                                  >
                                    {translateUi("ገምግም እና ቆልፍ")}
                                  </button>
                                ) : locked ? (
                                  <span className="text-xs text-emerald-700 dark:text-emerald-300">
                                    {translateUi("ተቆልፏል")}
                                  </span>
                                ) : null}
                                {canDelete && (
                                  <button
                                    type="button"
                                    onClick={() => void deleteMinute(m)}
                                    className={memberTableDeleteButtonClass}
                                    aria-label={translateUi("ሰርዝ")}
                                    title={translateUi("ሰርዝ")}
                                  >
                                    <Trash2 className="h-4 w-4 shrink-0" />
                                    <span>{translateUi("ሰርዝ")}</span>
                                  </button>
                                )}
                              </div>
                            </td>
                          )}
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

          </section>
        );
      })()}

      {/* Finance Sector: Member Payment Breakdown, 4-Family Subtotals & Committees Registry */}
      {activeSectorId === 'finance' && (
        <div className="space-y-6">
          {/* Family Subtotals + Combined 4-Family Total + Member Payment Table */}
          <section className="rounded-[var(--radius-card)] border border-slate-200 dark:border-slate-800 bg-surface-card-light dark:bg-surface-card-dark p-5 shadow-[var(--shadow-card)] space-y-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200 dark:border-slate-800 pb-4">
              <div className="flex items-center gap-2">
                <Coins className="h-5 w-5 text-brand-accent dark:text-brand-gold shrink-0" />
                <h2 className="font-display text-base font-bold text-ink-light dark:text-ink-dark">
                  {translateUi("የፋይናንስ ክፍያ ዝርዝር እና የ4ቱ ቤተሰቦች ድምር")}
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div className="rounded-[var(--radius-control)] border border-brand-primary/30 bg-brand-primary-soft/60 dark:bg-brand-primary/20 px-3.5 py-2">
                  <span className="text-[11px] font-semibold text-ink-muted-light dark:text-ink-muted-dark mr-2">
                    {translateUi("የአራቱ ቤተሰቦች ድምር ክፍያ፦")}
                  </span>
                  <span className="font-mono-tabular text-sm font-bold text-brand-primary dark:text-brand-primary-light">
                    {formatBirr(totalFinanceContribution.grandTotalBirr)}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => void handleExportFinancePaymentsExcel()}
                  className="inline-flex items-center gap-1.5 rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-ink-light dark:text-ink-dark hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5 text-brand-primary dark:text-brand-primary-light" />
                  <span>{translateUi("በኤክሴል አውርድ")}</span>
                </button>
              </div>
            </div>

            {/* 4 Individual Family Subtotal Cards */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {financeContributionsByFamily.map((fam) => {
                const selected = financeFamilyFilter === fam.id;
                return (
                  <button
                    key={fam.id}
                    type="button"
                    onClick={() =>
                      setFinanceFamilyFilter((prev) =>
                        prev === fam.id ? 'ALL' : fam.id
                      )
                    }
                    className={`text-left rounded-[var(--radius-control)] border p-3.5 space-y-1 transition-colors cursor-pointer ${
                      selected
                        ? "border-brand-primary bg-brand-primary-soft/50 dark:bg-brand-primary/20"
                        : "border-slate-200 dark:border-slate-800 bg-surface-light dark:bg-surface-dark hover:border-brand-primary/40"
                    }`}
                  >
                    <p className="text-xs font-bold text-ink-light dark:text-ink-dark">
                      {fam.nameAm}
                    </p>
                    <p className="text-[11px] text-ink-muted-light dark:text-ink-muted-dark">
                      {fam.memberCount} {translateUi("አባላት")}
                    </p>
                    <p className="text-sm font-mono-tabular font-bold text-brand-primary dark:text-brand-primary-light">
                      {formatBirr(fam.totalBirr)}
                    </p>
                  </button>
                );
              })}
            </div>

            {/* Search & Family Filter Controls */}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <div className="relative flex-1 min-w-[200px] sm:max-w-xs">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={financeSearch}
                  onChange={(e) => setFinanceSearch(e.target.value)}
                  placeholder={translateUi("በስም፣ በቤተሰብ ወይም በስልክ ፈልግ...")}
                  className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-surface-light dark:bg-surface-dark py-1.5 pl-8 pr-7 text-xs text-ink-light dark:text-ink-dark focus:border-brand-primary focus:outline-none"
                />
                {financeSearch && (
                  <button
                    type="button"
                    onClick={() => setFinanceSearch('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-ink-light dark:hover:text-ink-dark cursor-pointer"
                    aria-label={translateUi("ፍለጋን አጽዳ")}
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <select
                value={financeFamilyFilter}
                onChange={(e) => {
                  const val = e.target.value;
                  setFinanceFamilyFilter(
                    val === 'ALL' ? 'ALL' : (Number(val) as FamilyId)
                  );
                }}
                aria-label={translateUi("በቤተሰብ አጣራ")}
                className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-surface-light dark:bg-surface-dark px-2.5 py-1.5 text-xs text-ink-light dark:text-ink-dark focus:border-brand-primary focus:outline-none"
              >
                <option value="ALL">{translateUi("ሁሉም 4ቱ ቤተሰቦች")}</option>
                {HIBRET_FAMILIES_META.map((fam) => (
                  <option key={fam.id} value={fam.id}>
                    {fam.nameAm}
                  </option>
                ))}
              </select>

              {(financeSearch || financeFamilyFilter !== 'ALL') && (
                <button
                  type="button"
                  onClick={() => {
                    setFinanceSearch('');
                    setFinanceFamilyFilter('ALL');
                  }}
                  className="inline-flex items-center gap-1 rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-semibold text-ink-muted-light dark:text-ink-muted-dark hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>{translateUi("አጽዳ")}</span>
                </button>
              )}
            </div>

            {/* Member-by-Member Payment Table — same horizontally-scrollable table on all viewports */}
            <div className={memberTableScrollClass} style={memberTableScrollStyle}>
              <table className={memberTableClass} style={{ minWidth: 760 }}>
                <thead className={memberTableHeadClass}>
                  <tr>
                    <th scope="col" className={memberTableHeadNumClass}>
                      {translateUi("ተ.ቁ")}
                    </th>
                    <th
                      scope="col"
                      className={`min-w-[220px] ${memberTableHeadCellClass}`}
                    >
                      {translateUi("ስም ዝርዝር")}
                    </th>
                    <th
                      scope="col"
                      className={`min-w-[150px] ${memberTableHeadCellClass}`}
                    >
                      {translateUi("ቤተሰብ")}
                    </th>
                    <th
                      scope="col"
                      className={`min-w-[156px] ${memberTableHeadCellClass}`}
                    >
                      {translateUi("ስልክ ቁጥር")}
                    </th>
                    <th
                      scope="col"
                      className={`min-w-[140px] ${memberTableHeadCellClass} text-right`}
                    >
                      {translateUi("ክፍያ (ብር)")}
                    </th>
                  </tr>
                </thead>
                <tbody className={memberTableBodyClass}>
                  {filteredFinanceMembers.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="px-4 py-8 text-center text-sm text-ink-muted-light dark:text-ink-muted-dark"
                      >
                        {translateUi("በገቡት ፍለጋ እና ማጣሪያ የተገኘ የክፍያ መረጃ የለም።")}
                      </td>
                    </tr>
                  ) : (
                    filteredFinanceMembers.map((m, idx) => {
                      const famName =
                        HIBRET_FAMILIES_META.find(
                          (f) => f.id === Number(m.familyId)
                        )?.nameAm ?? '-';
                      const birr = Number(m.monthlyContributionBirr) || 0;
                      return (
                        <tr
                          key={m.id}
                          className={`group ${memberRowBg(idx)} hover:bg-slate-100/80 dark:hover:bg-slate-800/60`}
                        >
                          <td
                            className={`${memberTableNumCellClass} ${memberStickyCellBg(idx)}`}
                          >
                            {idx + 1}
                          </td>
                          <td className={`min-w-[220px] px-4 py-3 font-medium text-ink-light dark:text-ink-dark whitespace-nowrap border-r border-slate-200/70 dark:border-slate-800`}>
                            {m.nameAm}
                          </td>
                          <td className={memberTableCellMutedClass}>{famName}</td>
                          <td className={memberTableCellMutedClass}>{m.phone || '-'}</td>
                          <td className={`${memberTableCellClass} text-right font-mono-tabular font-semibold`}>
                            {formatBirr(birr)}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
                {filteredFinanceMembers.length > 0 && (
                  <tfoot className="sticky bottom-0 z-10 bg-surface-light dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 font-bold">
                    <tr>
                      <td
                        colSpan={4}
                        className="px-3 py-3 text-ink-light dark:text-ink-dark whitespace-nowrap"
                      >
                        {financeFamilyFilter === 'ALL'
                          ? `ጠቅላላ ድምር (${filteredFinanceMembers.length} አባላት)`
                          : `${withYePrefix(
                              HIBRET_FAMILIES_META.find(
                                (f) => f.id === financeFamilyFilter
                              )?.nameAm ?? ''
                            )} ድምር (${filteredFinanceMembers.length} አባላት)`}
                      </td>
                      <td className="px-3 py-3 text-right font-mono-tabular text-brand-primary dark:text-brand-primary-light whitespace-nowrap">
                        {formatBirr(filteredFinanceSubtotal)}
                      </td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </section>

          {/* Finance Committees Registry (ኮሚቴዎች + ስልክ ቁጥሮች) */}
          <section className="rounded-[var(--radius-card)] border border-slate-200 dark:border-slate-800 bg-surface-card-light dark:bg-surface-card-dark p-5 shadow-[var(--shadow-card)] space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-brand-primary dark:text-brand-primary-light" />
                <h2 className="font-display text-base font-bold text-ink-light dark:text-ink-dark">
                  {translateUi("የፋይናንስ ዘርፍ ኮሚቴዎች መዝገብ")}
                </h2>
              </div>
              <button
                type="button"
                onClick={openCreateCommitteeModal}
                className="inline-flex items-center gap-1.5 rounded-[var(--radius-control)] bg-brand-primary px-3.5 py-2 text-xs font-semibold text-white hover:bg-brand-primary-hover cursor-pointer whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{translateUi("አዲስ ኮሚቴ መዝግብ")}</span>
              </button>
            </div>

            {committees.length === 0 ? (
              <p className="py-6 text-center text-xs text-ink-muted-light dark:text-ink-muted-dark">
                {translateUi("እስካሁን የተመዘገበ ኮሚቴ የለም።")}
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {committees.map((com) => (
                  <div
                    key={com.id}
                    className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-800 bg-surface-light dark:bg-surface-dark p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-display text-sm font-bold text-ink-light dark:text-ink-dark">
                          {com.committeeNameAm}
                        </h3>
                        {com.purposeAm && (
                          <p className="mt-0.5 text-xs text-ink-muted-light dark:text-ink-muted-dark">
                            {com.purposeAm}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditCommitteeModal(com)}
                          className="rounded p-1 text-slate-500 hover:bg-white dark:hover:bg-slate-800 hover:text-brand-primary cursor-pointer"
                          aria-label={translateUi("ኮሚቴን አስተካክል")}
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            void deleteCommitteeRegistryItem(com.id);
                          }}
                          className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 cursor-pointer"
                          aria-label={translateUi("ኮሚቴን ሰርዝ")}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {com.members.length === 0 ? (
                      <p className="text-[11px] text-ink-muted-light dark:text-ink-muted-dark">
                        {translateUi("የኮሚቴ አባላት አልተመዘገቡም።")}
                      </p>
                    ) : (
                      <div className={memberTableScrollClass} style={memberTableScrollStyle}>
                        <table className={memberTableClass} style={{ minWidth: 480 }}>
                          <thead className={memberTableHeadClass}>
                            <tr>
                              <th scope="col" className={`min-w-[180px] ${memberTableHeadCellClass}`}>
                                {translateUi("ሙሉ ስም")}
                              </th>
                              <th scope="col" className={`min-w-[150px] ${memberTableHeadCellClass}`}>
                                {translateUi("ኃላፊነት")}
                              </th>
                              <th scope="col" className="min-w-[150px] px-3 py-3 font-semibold whitespace-nowrap">
                                {translateUi("ስልክ")}
                              </th>
                            </tr>
                          </thead>
                          <tbody className={memberTableBodyClass}>
                            {com.members.map((cm, cmIdx) => (
                              <tr
                                key={cm.id}
                                className={`group ${memberRowBg(cmIdx)} hover:bg-slate-100/80 dark:hover:bg-slate-800/60`}
                              >
                                <td className={`min-w-[180px] px-4 py-3 font-medium text-ink-light dark:text-ink-dark whitespace-nowrap border-r border-slate-200/70 dark:border-slate-800`}>
                                  {cm.fullNameAm}
                                </td>
                                <td className={memberTableCellMutedClass}>{cm.roleAm}</td>
                                <td className={memberTableCellMutedClass}>{cm.phone}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}

                    {com.notesAm && (
                      <p className="text-[11px] text-ink-muted-light dark:text-ink-muted-dark">
                        {translateUi("ማስታወሻ፦")} {com.notesAm}
                      </p>
                    )}
                    <p className="text-[10px] font-mono-tabular text-ink-muted-light dark:text-ink-muted-dark">
                      {translateUi("የዘመነበት፦")} {com.updatedAt} {translateUi("· መዝጋቢ፦")} {com.recordedBy}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Sector's Linked News Committee Notes & Reports */}
      <section className="rounded-[var(--radius-card)] border border-slate-200 dark:border-slate-800 bg-surface-card-light dark:bg-surface-card-dark p-5 shadow-[var(--shadow-card)] space-y-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <Newspaper className="h-4 w-4 text-brand-primary dark:text-brand-primary-light" />
            <h3 className="font-display text-sm font-bold text-ink-light dark:text-ink-dark">
              {activeSectorMeta.committeeNameAm} {translateUi("— ማስታወሻዎች እና ዘገባዎች")}
            </h3>
          </div>
          <span className="font-mono-tabular text-xs text-ink-muted-light dark:text-ink-muted-dark">
            {activeCommitteeNotes.length}
          </span>
        </div>

        {activeCommitteeNotes.length === 0 ? (
          <p className="py-4 text-center text-xs text-ink-muted-light dark:text-ink-muted-dark">
            {translateUi("ከዚህ ዘርፍ የዜና ኮሚቴ የቀረበ ዘገባ ወይም ማስታወሻ የለም።")}
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {activeCommitteeNotes.map((n) => (
              <div
                key={n.id}
                className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-800 bg-surface-light dark:bg-surface-dark p-3.5 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-xs font-bold text-ink-light dark:text-ink-dark">
                    {n.titleAm}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      void updateCommitteeNoteStatus(
                        n.id,
                        NEXT_NOTE_STATUS[n.status]
                      );
                    }}
                    className={`rounded px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap cursor-pointer ${
                      n.status === 'የጸደቀ'
                        ? "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300"
                        : "bg-brand-primary-soft dark:bg-brand-primary/20 text-brand-primary dark:text-brand-primary-light"
                    }`}
                  >
                    {n.status}
                  </button>
                </div>
                <p className="text-xs text-ink-muted-light dark:text-ink-muted-dark whitespace-pre-line">
                  {n.contentAm}
                </p>
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink-muted-light dark:text-ink-muted-dark">
                  <span>
                    {n.authorName} · {n.createdAt}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      void deleteCommitteeNote(n.id);
                    }}
                    className="text-red-500 hover:underline cursor-pointer"
                  >
                    {translateUi("ሰርዝ")}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Sector Tasks & Documents */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Sector Tasks */}
        <section className="rounded-[var(--radius-card)] border border-slate-200 dark:border-slate-800 bg-surface-card-light dark:bg-surface-card-dark p-5 shadow-[var(--shadow-card)] space-y-4">
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <ClipboardList className="h-4 w-4 text-brand-accent dark:text-brand-gold" />
              <h3 className="font-display text-sm font-bold text-ink-light dark:text-ink-dark">
                {translateUi("የዘርፉ ተግባራት እና ክትትል")}
              </h3>
            </div>
            <span className="font-mono-tabular text-xs text-ink-muted-light dark:text-ink-muted-dark">
              {visibleSectorTasks.length} / {sectorTasksTotal.length}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[160px]">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={taskSearch}
                onChange={(e) => setTaskSearch(e.target.value)}
                placeholder={translateUi("ተግባር ፈልግ...")}
                className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-surface-light dark:bg-surface-dark py-1.5 pl-8 pr-7 text-xs text-ink-light dark:text-ink-dark focus:border-brand-primary focus:outline-none"
              />
              {taskSearch && (
                <button
                  type="button"
                  onClick={() => setTaskSearch('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-ink-light dark:hover:text-ink-dark cursor-pointer"
                  aria-label={translateUi("ፍለጋን አጽዳ")}
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            <select
              value={taskStatusFilter}
              onChange={(e) =>
                setTaskStatusFilter(e.target.value as 'ALL' | SectorTaskStatus)
              }
              aria-label={translateUi("በሁኔታ አጣራ")}
              className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-surface-light dark:bg-surface-dark px-2.5 py-1.5 text-xs text-ink-light dark:text-ink-dark focus:border-brand-primary focus:outline-none"
            >
              <option value="ALL">{translateUi("ሁሉም ሁኔታ")}</option>
              <option value="በመጠባበቅ ላይ">{translateUi("በመጠባበቅ ላይ")}</option>
              <option value="በሂደት ላይ">{translateUi("በሂደት ላይ")}</option>
              <option value="ተጠናቋል">{translateUi("ተጠናቋል")}</option>
            </select>
          </div>

          {visibleSectorTasks.length === 0 ? (
            <div className="py-6 text-center space-y-2">
              <p className="text-xs text-ink-muted-light dark:text-ink-muted-dark">
                {sectorTasksTotal.length > 0
                  ? translateUi("በተመረጠው ፍለጋ እና ሁኔታ የተገኘ ተግባር የለም።")
                  : translateUi("እስካሁን የተመዘገበ የዘርፍ ተግባር የለም።")}
              </p>
              {(taskSearch || taskStatusFilter !== 'ALL') && (
                <button
                  type="button"
                  onClick={() => {
                    setTaskSearch('');
                    setTaskStatusFilter('ALL');
                  }}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-brand-primary dark:text-brand-primary-light hover:underline cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>{translateUi("ማጣሪያን አጽዳ")}</span>
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {visibleSectorTasks.map((t) => (
                <div
                  key={t.id}
                  className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-800 bg-surface-light dark:bg-surface-dark p-3.5 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-bold text-ink-light dark:text-ink-dark">
                      {t.titleAm}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        void updateSectorTaskStatus(t.id, NEXT_STATUS[t.status]);
                      }}
                      className={`rounded-md px-2 py-1 text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                        t.status === 'ተጠናቋል'
                          ? "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300"
                          : t.status === 'በሂደት ላይ'
                            ? "bg-brand-primary-soft dark:bg-brand-primary/20 text-brand-primary dark:text-brand-primary-light"
                            : "bg-brand-accent-soft dark:bg-brand-gold/15 text-brand-accent dark:text-brand-gold"
                      }`}
                    >
                      {t.status}
                    </button>
                  </div>
                  <p className="text-xs text-ink-muted-light dark:text-ink-muted-dark">
                    {t.descriptionAm}
                  </p>
                  <p className="text-[11px] font-mono-tabular text-ink-muted-light dark:text-ink-muted-dark">
                    {translateUi("መጨረሻ ቀን፦")} {t.dueDate} {translateUi("· ኃላፊ፦")} {t.assignedToAm}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Sector Documents */}
        <section className="rounded-[var(--radius-card)] border border-slate-200 dark:border-slate-800 bg-surface-card-light dark:bg-surface-card-dark p-5 shadow-[var(--shadow-card)] space-y-4">
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-brand-primary dark:text-brand-primary-light" />
              <h3 className="font-display text-sm font-bold text-ink-light dark:text-ink-dark">
                {translateUi("የዘርፉ ሰነዶች")}
              </h3>
            </div>
            <span className="font-mono-tabular text-xs text-ink-muted-light dark:text-ink-muted-dark">
              {visibleSectorDocs.length} / {sectorDocsTotal.length}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[160px]">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={docSearch}
                onChange={(e) => setDocSearch(e.target.value)}
                placeholder={translateUi("በርዕስ፣ በኮድ ወይም በአቅራቢ ፈልግ...")}
                className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-surface-light dark:bg-surface-dark py-1.5 pl-8 pr-7 text-xs text-ink-light dark:text-ink-dark focus:border-brand-primary focus:outline-none"
              />
              {docSearch && (
                <button
                  type="button"
                  onClick={() => setDocSearch('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-ink-light dark:hover:text-ink-dark cursor-pointer"
                  aria-label={translateUi("ፍለጋን አጽዳ")}
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            <select
              value={docCatFilter}
              onChange={(e) =>
                setDocCatFilter(e.target.value as 'ALL' | MainDocumentCategory)
              }
              aria-label={translateUi("በምድብ አጣራ")}
              className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-surface-light dark:bg-surface-dark px-2.5 py-1.5 text-xs text-ink-light dark:text-ink-dark focus:border-brand-primary focus:outline-none"
            >
              <option value="ALL">{translateUi("ሁሉም ምድብ")}</option>
              <option value="ዕቅዶች">{translateUi("ዕቅዶች")}</option>
              <option value="ሪፖርቶች">{translateUi("ሪፖርቶች")}</option>
              <option value="ቃለ-ጉባኤዎች">{translateUi("ቃለ-ጉባኤዎች")}</option>
              <option value="መመሪያዎችና ልሳናት">{translateUi("መመሪያዎችና ልሳናት")}</option>
            </select>
            <select
              value={docStatusFilter}
              onChange={(e) =>
                setDocStatusFilter(
                  e.target.value as 'ALL' | 'APPROVED' | 'PENDING'
                )
              }
              aria-label={translateUi("በማጽደቅ ሁኔታ አጣራ")}
              className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-surface-light dark:bg-surface-dark px-2.5 py-1.5 text-xs text-ink-light dark:text-ink-dark focus:border-brand-primary focus:outline-none"
            >
              <option value="ALL">{translateUi("ሁሉም ሁኔታ")}</option>
              <option value="APPROVED">{translateUi("✓ የጸደቁ")}</option>
              <option value="PENDING">{translateUi("በመጠባበቅ ላይ")}</option>
            </select>
          </div>

          {visibleSectorDocs.length === 0 ? (
            <div className="py-6 text-center space-y-2">
              <p className="text-xs text-ink-muted-light dark:text-ink-muted-dark">
                {sectorDocsTotal.length > 0
                  ? translateUi("በገቡት ፍለጋ እና ማጣሪያ የተገኘ ሰነድ የለም።")
                  : translateUi("እስካሁን የተቀመጠ የዘርፍ ሰነድ የለም።")}
              </p>
              {(docSearch ||
                docCatFilter !== 'ALL' ||
                docStatusFilter !== 'ALL') && (
                <button
                  type="button"
                  onClick={() => {
                    setDocSearch('');
                    setDocCatFilter('ALL');
                    setDocStatusFilter('ALL');
                  }}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-brand-primary dark:text-brand-primary-light hover:underline cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>{translateUi("ማጣሪያን አጽዳ")}</span>
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {visibleSectorDocs.map((doc) => (
                <div
                  key={doc.id}
                  className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-800 bg-surface-light dark:bg-surface-dark p-3.5 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-mono-tabular font-semibold text-brand-primary dark:text-brand-primary-light">
                      {doc.docCode} · {doc.date}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 font-semibold ${
                        doc.status === 'APPROVED'
                          ? "text-emerald-700 dark:text-emerald-400"
                          : "text-brand-accent dark:text-brand-gold"
                      }`}
                    >
                      {doc.status === 'APPROVED' ? (
                        <>
                          <CheckCircle2 className="h-3 w-3" />
                          <span>{translateUi("የጸደቀ")}</span>
                        </>
                      ) : (
                        <>
                          <Clock className="h-3 w-3" />
                          <span>{translateUi("በመጠባበቅ ላይ")}</span>
                        </>
                      )}
                    </span>
                  </div>
                  <p className="text-xs font-bold text-ink-light dark:text-ink-dark">
                    {doc.titleAm}
                  </p>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setPreviewDoc(doc)}
                      className="inline-flex items-center gap-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-ink-light dark:text-ink-dark cursor-pointer"
                    >
                      <Eye className="h-3 w-3 text-brand-primary" />
                      <span>{translateUi("እይ")}</span>
                    </button>
                    {doc.fileUrl && (
                      <button
                        type="button"
                        onClick={() => {
                          void handleDownloadDocument(doc);
                        }}
                        className="inline-flex items-center gap-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-ink-light dark:text-ink-dark cursor-pointer"
                      >
                        <Download className="h-3 w-3" />
                        <span>{translateUi("አውርድ")}</span>
                      </button>
                    )}
                    {isSupervisor && doc.status === 'PENDING' && (
                      <button
                        type="button"
                        onClick={() => {
                          void approveDocument(doc.id);
                        }}
                        className="inline-flex items-center gap-1 rounded bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white cursor-pointer"
                      >
                        <CheckCircle2 className="h-3 w-3" />
                        <span>{translateUi("አጽድቅ")}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        void deleteDocument(doc.id);
                      }}
                      className="inline-flex items-center gap-1 rounded border border-red-200 dark:border-red-900 px-2 py-1 text-[11px] font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" />
                      <span>{translateUi("ሰርዝ")}</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {previewDoc && (
        <Suspense fallback={<ModuleLoadingFallback />}>
          <PDFViewer
            isOpen={Boolean(previewDoc)}
            titleAm={previewDoc.titleAm}
            docCode={previewDoc.docCode}
            summaryAm={previewDoc.summaryAm}
            fileUrl={previewDoc.fileUrl}
            fileName={previewDoc.fileName}
            submittedBy={previewDoc.submittedBy}
            submittedDate={previewDoc.date}
            status={previewDoc.status}
            onClose={() => setPreviewDoc(null)}
          />
        </Suspense>
      )}

      {/* Add Task Modal */}
      {taskModalOpen && (
        <div
          className="phone-sheet fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setTaskModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md overflow-hidden rounded-[var(--radius-card)] border border-slate-200 dark:border-slate-800 bg-surface-card-light dark:bg-surface-card-dark shadow-2xl"
          >
            <div className="h-1 w-full bg-gradient-to-r from-brand-gold via-brand-primary to-brand-rose" />
            <div className="flex items-start justify-between gap-2 border-b border-slate-200 dark:border-slate-800 px-4 py-3.5 sm:items-center sm:px-5 sm:py-4">
              <h3 className="font-display text-sm font-bold text-ink-light dark:text-ink-dark">
                {translateUi("አዲስ የዘርፍ ተግባር መመዝገቢያ")}
              </h3>
              <button
                type="button"
                onClick={() => setTaskModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label={translateUi("ዝጋ")}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleAddTaskSubmit} className="p-5 space-y-3.5">
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                  {translateUi("የተግባሩ ርዕስ")}
                </label>
                <input
                  type="text"
                  required
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                  className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-ink-light dark:text-ink-dark"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                  {translateUi("ዝርዝር መግለጫ")}
                </label>
                <textarea
                  rows={2}
                  value={taskDesc}
                  onChange={(e) => setTaskDesc(e.target.value)}
                  className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-ink-light dark:text-ink-dark"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                  {translateUi("መጨረሻ ቀን")}
                </label>
                <input
                  type="date"
                  value={taskDue}
                  onChange={(e) => setTaskDue(e.target.value)}
                  className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-ink-light dark:text-ink-dark"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setTaskModalOpen(false)}
                  className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-ink-light dark:text-ink-dark cursor-pointer"
                >
                  {translateUi("ይቅር")}
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-[var(--radius-control)] bg-brand-primary px-4 py-2 text-xs font-semibold text-white hover:bg-brand-primary-hover disabled:opacity-60 cursor-pointer"
                >
                  {submitting ? translateUi("በመመዝገብ ላይ...") : translateUi("መዝግብ")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add News Committee Note Modal */}
      {noteModalOpen && (
        <div
          className="phone-sheet fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setNoteModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md overflow-hidden rounded-[var(--radius-card)] border border-slate-200 dark:border-slate-800 bg-surface-card-light dark:bg-surface-card-dark shadow-2xl"
          >
            <div className="h-1 w-full bg-gradient-to-r from-brand-gold via-brand-primary to-brand-rose" />
            <div className="flex items-start justify-between gap-2 border-b border-slate-200 dark:border-slate-800 px-4 py-3.5 sm:items-center sm:px-5 sm:py-4">
              <h3 className="font-display text-sm font-bold text-ink-light dark:text-ink-dark">
                {withYePrefix(activeSectorMeta.committeeNameAm)} {translateUi("ማስታወሻ")}
              </h3>
              <button
                type="button"
                onClick={() => setNoteModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label={translateUi("ዝጋ")}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleAddNoteSubmit} className="p-5 space-y-3.5">
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                  {translateUi("ርዕስ")}
                </label>
                <input
                  type="text"
                  required
                  value={noteTitle}
                  onChange={(e) => setNoteTitle(e.target.value)}
                  className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-ink-light dark:text-ink-dark"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                  {translateUi("ዝርዝር ዘገባ / ማስታወሻ")}
                </label>
                <textarea
                  rows={4}
                  required
                  value={noteContent}
                  onChange={(e) => setNoteContent(e.target.value)}
                  className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-ink-light dark:text-ink-dark"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setNoteModalOpen(false)}
                  className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-ink-light dark:text-ink-dark cursor-pointer"
                >
                  {translateUi("ይቅር")}
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-[var(--radius-control)] bg-brand-primary px-4 py-2 text-xs font-semibold text-white hover:bg-brand-primary-hover disabled:opacity-60 cursor-pointer"
                >
                  {submitting ? translateUi("በመመዝገብ ላይ...") : translateUi("መዝግብ")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Sector Document Modal */}
      {docModalOpen && (
        <div
          className="phone-sheet fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setDocModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md overflow-hidden rounded-[var(--radius-card)] border border-slate-200 dark:border-slate-800 bg-surface-card-light dark:bg-surface-card-dark shadow-2xl"
          >
            <div className="h-1 w-full bg-gradient-to-r from-brand-gold via-brand-primary to-brand-rose" />
            <div className="flex items-start justify-between gap-2 border-b border-slate-200 dark:border-slate-800 px-4 py-3.5 sm:items-center sm:px-5 sm:py-4">
              <h3 className="font-display text-sm font-bold text-ink-light dark:text-ink-dark">
                {withYePrefix(activeSectorMeta.nameAm)} {translateUi("ሰነድ መጫኛ")}
              </h3>
              <button
                type="button"
                onClick={() => setDocModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label={translateUi("ዝጋ")}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleAddDocSubmit} className="p-5 space-y-3.5">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                    {translateUi("የሰነድ ኮድ")}
                  </label>
                  <input
                    type="text"
                    value={docCode}
                    onChange={(e) => setDocCode(e.target.value)}
                    placeholder={translateUi("ወ12/ዘርፍ/002/2018")}
                    className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono-tabular text-ink-light dark:text-ink-dark"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                    {translateUi("ምድብ")}
                  </label>
                  <select
                    value={docCategory}
                    onChange={(e) =>
                      setDocCategory(e.target.value as MainDocumentCategory)
                    }
                    className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-ink-light dark:text-ink-dark"
                  >
                    <option value="ዕቅዶች">{translateUi("ዕቅዶች")}</option>
                    <option value="ሪፖርቶች">{translateUi("ሪፖርቶች")}</option>
                    <option value="ቃለ-ጉባኤዎች">{translateUi("ቃለ-ጉባኤዎች")}</option>
                    <option value="መመሪያዎችና ልሳናት">{translateUi("መመሪያዎችና ልሳናት")}</option>
                  </select>
                </div>
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                  {translateUi("የሰነዱ ርዕስ")}
                </label>
                <input
                  type="text"
                  required
                  value={docTitle}
                  onChange={(e) => setDocTitle(e.target.value)}
                  className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-ink-light dark:text-ink-dark"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                  {translateUi("ማጠቃለያ")}
                </label>
                <textarea
                  rows={2}
                  value={docSummary}
                  onChange={(e) => setDocSummary(e.target.value)}
                  className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-ink-light dark:text-ink-dark"
                />
              </div>
              <label className="flex items-center justify-center gap-2 rounded-[var(--radius-control)] border border-dashed border-slate-300 dark:border-slate-700 px-3 py-2.5 text-xs font-medium text-ink-muted-light dark:text-ink-muted-dark cursor-pointer">
                <Upload className="h-4 w-4 text-brand-primary" />
                <span>
                  {uploadingFile
                    ? translateUi("ፋይሉን በመጫን ላይ...")
                    : docFileName || 'PDF ፋይል ምረጥ (አማራጭ)'}
                </span>
                <input
                  type="file"
                  accept="application/pdf,.pdf,.doc,.docx,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,.png,.jpg,.jpeg,.webp,.txt"
                  onChange={(e) => {
                    void handleDocFile(e.target.files?.[0]);
                  }}
                  className="hidden"
                />
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setDocModalOpen(false)}
                  className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-ink-light dark:text-ink-dark cursor-pointer"
                >
                  {translateUi("ይቅር")}
                </button>
                <button
                  type="submit"
                  disabled={uploadingFile || submitting}
                  className="rounded-[var(--radius-control)] bg-brand-primary px-4 py-2 text-xs font-semibold text-white hover:bg-brand-primary-hover disabled:opacity-60 cursor-pointer"
                >
                  {submitting ? translateUi("በመጫን ላይ...") : translateUi("ሰነዱን ጫን")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Finance Committees Registry Modal */}
      {committeeModalOpen && (
        <div
          className="phone-sheet fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setCommitteeModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg overflow-hidden rounded-[var(--radius-card)] border border-slate-200 dark:border-slate-800 bg-surface-card-light dark:bg-surface-card-dark shadow-2xl"
          >
            <div className="h-1 w-full bg-gradient-to-r from-brand-gold via-brand-primary to-brand-rose" />
            <div className="flex items-start justify-between gap-2 border-b border-slate-200 dark:border-slate-800 px-4 py-3.5 sm:items-center sm:px-5 sm:py-4">
              <h3 className="font-display text-sm font-bold text-ink-light dark:text-ink-dark">
                {editingCommittee ? translateUi("የኮሚቴ መረጃ ማስተካከያ") : translateUi("አዲስ ኮሚቴ መመዝገቢያ")}
              </h3>
              <button
                type="button"
                onClick={() => setCommitteeModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label={translateUi("ዝጋ")}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form
              onSubmit={handleCommitteeSubmit}
              className="p-5 space-y-3.5 max-h-[80vh] overflow-y-auto"
            >
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                  {translateUi("የኮሚቴው ስም")}
                </label>
                <input
                  type="text"
                  required
                  value={comNameAm}
                  onChange={(e) => setComNameAm(e.target.value)}
                  placeholder={translateUi("ለምሳሌ፦ የበጎ አድራጎትና ገቢ አሰባሳቢ ኮሚቴ")}
                  className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-ink-light dark:text-ink-dark"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                  {translateUi("ዓላማ / ኃላፊነት")}
                </label>
                <input
                  type="text"
                  value={comPurposeAm}
                  onChange={(e) => setComPurposeAm(e.target.value)}
                  className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-ink-light dark:text-ink-dark"
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-ink-light dark:text-ink-dark">
                    {translateUi("የኮሚቴ አባላት ዝርዝር")}
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setComMembersDraft((prev) => [
                        ...prev,
                        {
                          id: `cm_${Date.now()}_${prev.length}`,
                          fullNameAm: '',
                          roleAm: 'አባል',
                          phone: '',
                        },
                      ])
                    }
                    className="inline-flex items-center gap-1 text-xs font-semibold text-brand-primary dark:text-brand-primary-light hover:underline cursor-pointer"
                  >
                    <Plus className="h-3 w-3" />
                    <span>{translateUi("አባል ጨምር")}</span>
                  </button>
                </div>

                <div className={memberTableScrollClass} style={memberTableScrollStyle}>
                  <table className={memberTableClass} style={{ minWidth: 620 }}>
                    <thead className={memberTableHeadClass}>
                      <tr>
                        <th scope="col" className={memberTableHeadNumClass}>
                          {translateUi("ተ.ቁ")}
                        </th>
                        <th scope="col" className={`min-w-[220px] ${memberTableHeadCellClass}`}>
                          {translateUi("ሙሉ ስም")}
                        </th>
                        <th scope="col" className={`min-w-[150px] ${memberTableHeadCellClass}`}>
                          {translateUi("ኃላፊነት")}
                        </th>
                        <th scope="col" className={`min-w-[150px] ${memberTableHeadCellClass}`}>
                          {translateUi("ስልክ")}
                        </th>
                        <th scope="col" className="min-w-[64px] px-3 py-3 font-semibold text-right whitespace-nowrap">
                          {translateUi("እርምጃ")}
                        </th>
                      </tr>
                    </thead>
                    <tbody className={memberTableBodyClass}>
                      {comMembersDraft.map((cm, idx) => (
                        <tr
                          key={cm.id}
                          className={`group ${memberRowBg(idx)} hover:bg-slate-100/80 dark:hover:bg-slate-800/60`}
                        >
                          <td className={`${memberTableNumCellClass} ${memberStickyCellBg(idx)}`}>
                            {idx + 1}
                          </td>
                          <td className={`min-w-[220px] px-3 py-2 border-r border-slate-200/70 dark:border-slate-800`}>
                            <input
                              type="text"
                              placeholder={translateUi("ሙሉ ስም")}
                              value={cm.fullNameAm}
                              onChange={(e) =>
                                setComMembersDraft((prev) =>
                                  prev.map((item, i) =>
                                    i === idx
                                      ? { ...item, fullNameAm: e.target.value }
                                      : item
                                  )
                                )
                              }
                              className="w-full min-h-[44px] rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-sm text-ink-light dark:text-ink-dark"
                            />
                          </td>
                          <td className={`min-w-[150px] px-3 py-2 border-r border-slate-200/70 dark:border-slate-800`}>
                            <input
                              type="text"
                              placeholder={translateUi("ኃላፊነት")}
                              value={cm.roleAm}
                              onChange={(e) =>
                                setComMembersDraft((prev) =>
                                  prev.map((item, i) =>
                                    i === idx
                                      ? { ...item, roleAm: e.target.value }
                                      : item
                                  )
                                )
                              }
                              className="w-full min-h-[44px] rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-sm text-ink-light dark:text-ink-dark"
                            />
                          </td>
                          <td className={`min-w-[150px] px-3 py-2 border-r border-slate-200/70 dark:border-slate-800`}>
                            <input
                              type="text"
                              placeholder={translateUi("ስልክ")}
                              value={cm.phone}
                              onChange={(e) =>
                                setComMembersDraft((prev) =>
                                  prev.map((item, i) =>
                                    i === idx
                                      ? { ...item, phone: e.target.value }
                                      : item
                                  )
                                )
                              }
                              className="w-full min-h-[44px] rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-sm font-mono-tabular text-ink-light dark:text-ink-dark"
                            />
                          </td>
                          <td className="px-3 py-2 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() =>
                                setComMembersDraft((prev) =>
                                  prev.filter((_, i) => i !== idx)
                                )
                              }
                              className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                              aria-label={translateUi("አስወግድ")}
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                  {translateUi("ተጨማሪ ማስታወሻ")}
                </label>
                <textarea
                  rows={2}
                  value={comNotesAm}
                  onChange={(e) => setComNotesAm(e.target.value)}
                  className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-ink-light dark:text-ink-dark"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCommitteeModalOpen(false)}
                  className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-ink-light dark:text-ink-dark cursor-pointer"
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
                    : editingCommittee
                      ? translateUi("ለውጡን አስቀምጥ")
                      : translateUi("ኮሚቴውን መዝግብ")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
