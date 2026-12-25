import { useI18n } from '../i18n/I18nContext';
import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Download,
  Eye,
  EyeOff,
  FileText,
  Filter,
  Globe,
  KeyRound,
  Lock,
  LogIn,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  Trash2,
  Unlock,
  Upload,
  X,
} from 'lucide-react';
import { PDFViewer } from '../components/common/PDFViewer';
import { useApp } from '../context/AppContext';
import { fetchAuthorizedFileBlobUrl } from '../services/apiClient';
import type { HibretDocument, MainDocumentCategory } from '../types';
import { createSamplePdfDataUri, isSafeDocumentUrl } from '../utils/pdfGenerator';
import { notifySuccess } from '../utils/feedback';

const MAIN_CATEGORIES: Array<'ALL' | MainDocumentCategory> = [
  'ALL',
  'ዕቅዶች',
  'ኮንፈረንሶች',
  'ቃለ-ጉባኤዎች',
  'ሪፖርቶች',
  'መመሪያዎችና ልሳናት',
  'ግብረ-መልሶች',
];

type StatusFilter = 'ALL' | 'APPROVED' | 'PENDING';
type ScopeFilter = 'ALL' | 'MAIN' | 'SECTOR' | 'COMMITTEE' | 'FAMILY';
type SortOrder = 'NEWEST' | 'OLDEST' | 'TITLE';

interface MainHibretPageProps {
  onOpenAuth?: () => void;
}

export const MainHibretPage: React.FC<MainHibretPageProps> = ({
  onOpenAuth,
}) => {
  const { t: translateUi } = useI18n();
  const {
    currentAccount,
    isSupervisor,
    hasDocsVaultPassword,
    documents,
    todayDate,
    setupDocsVaultPassword,
    verifyDocsVaultPassword,
    uploadFileToServer,
    addDocument,
    approveDocument,
    toggleDocumentPublic,
    deleteDocument,
  } = useApp();

  const [vaultUnlocked, setVaultUnlocked] = useState(false);
  const [vaultPasswordInput, setVaultPasswordInput] = useState('');
  const [vaultConfirmInput, setVaultConfirmInput] = useState('');
  const [showVaultPassword, setShowVaultPassword] = useState(false);
  const [vaultError, setVaultError] = useState('');
  const [vaultChecking, setVaultChecking] = useState(false);

  const [categoryFilter, setCategoryFilter] = useState<
    'ALL' | MainDocumentCategory
  >('ALL');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [scopeFilter, setScopeFilter] = useState<ScopeFilter>('ALL');
  const [sortOrder, setSortOrder] = useState<SortOrder>('NEWEST');
  const [search, setSearch] = useState('');
  const [previewDoc, setPreviewDoc] = useState<HibretDocument | null>(null);

  // Upload Document modal
  const [uploadOpen, setUploadOpen] = useState(false);
  const [docCode, setDocCode] = useState('');
  const [titleAm, setTitleAm] = useState('');
  const [category, setCategory] = useState<MainDocumentCategory>('ዕቅዶች');
  const [summaryAm, setSummaryAm] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [fileName, setFileName] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadErr, setUploadErr] = useState('');

  const baseDocuments = useMemo(() => {
    return documents.filter((d) => {
      if (d.scope !== 'MAIN' && !isSupervisor) return false;
      if (!currentAccount && d.status !== 'APPROVED') return false;
      return true;
    });
  }, [documents, currentAccount, isSupervisor]);

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { ALL: 0 };
    for (const cat of MAIN_CATEGORIES) {
      counts[cat] = 0;
    }
    const q = search.trim().toLowerCase();
    baseDocuments.forEach((d) => {
      if (statusFilter !== 'ALL' && d.status !== statusFilter) return;
      if (isSupervisor && scopeFilter !== 'ALL' && d.scope !== scopeFilter) {
        return;
      }
      if (q) {
        const hay = [
          d.titleAm,
          d.docCode,
          d.summaryAm,
          d.submittedBy,
          d.approvedBy ?? '',
          d.category,
          d.date,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return;
      }
      counts.ALL += 1;
      counts[d.category] = (counts[d.category] ?? 0) + 1;
    });
    return counts;
  }, [baseDocuments, statusFilter, scopeFilter, isSupervisor, search]);

  const visibleDocuments = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = baseDocuments.filter((d) => {
      if (categoryFilter !== 'ALL' && d.category !== categoryFilter) {
        return false;
      }
      if (statusFilter !== 'ALL' && d.status !== statusFilter) {
        return false;
      }
      if (isSupervisor && scopeFilter !== 'ALL' && d.scope !== scopeFilter) {
        return false;
      }
      if (q) {
        const hay = [
          d.titleAm,
          d.docCode,
          d.summaryAm,
          d.submittedBy,
          d.approvedBy ?? '',
          d.category,
          d.date,
        ]
          .join(' ')
          .toLowerCase();
        return hay.includes(q);
      }
      return true;
    });

    return [...filtered].sort((a, b) => {
      if (sortOrder === 'TITLE') {
        return a.titleAm.localeCompare(b.titleAm, 'am');
      }
      if (sortOrder === 'OLDEST') {
        return a.date.localeCompare(b.date);
      }
      return b.date.localeCompare(a.date);
    });
  }, [
    baseDocuments,
    categoryFilter,
    statusFilter,
    scopeFilter,
    isSupervisor,
    search,
    sortOrder,
  ]);

  const hasActiveFilters =
    Boolean(search.trim()) ||
    categoryFilter !== 'ALL' ||
    statusFilter !== 'ALL' ||
    scopeFilter !== 'ALL' ||
    sortOrder !== 'NEWEST';

  const resetFilters = () => {
    setSearch('');
    setCategoryFilter('ALL');
    setStatusFilter('ALL');
    setScopeFilter('ALL');
    setSortOrder('NEWEST');
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentAccount || !titleAm.trim()) return;
    setUploadErr('');
    setUploading(true);
    try {
      const generatedCode =
        docCode.trim() ||
        `ወ12/ጽሕ/${String(documents.length + 1).padStart(3, '0')}/2018`;
      let resolvedUrl = '';
      if (selectedFile) {
        const uploaded = await uploadFileToServer(selectedFile);
        resolvedUrl = uploaded.url;
      } else {
        resolvedUrl = createSamplePdfDataUri(
          `ወረዳ 12 ጽናት ሕብረት - ${generatedCode}`,
          `${titleAm.trim()} | ${todayDate}`,
          [summaryAm.trim() || titleAm.trim()]
        );
      }

      await addDocument({
        docCode: generatedCode,
        titleAm: titleAm.trim(),
        category,
        scope: 'MAIN',
        summaryAm: summaryAm.trim() || titleAm.trim(),
        fileUrl: resolvedUrl,
        fileName: fileName || `${generatedCode.replace(/\//g, '_')}.pdf`,
        isPublic: false,
      });

      notifySuccess(translateUi("ሰነዱ በተሳካ ሁኔታ ወደ ማህደሩ ተጭኗል።"));
      setDocCode('');
      setTitleAm('');
      setSummaryAm('');
      setSelectedFile(null);
      setFileName('');
      setUploadOpen(false);
    } catch (err) {
      setUploadErr(
        err instanceof Error ? err.message : translateUi("ሰነዱን መጫን አልተቻለም።")
      );
    } finally {
      setUploading(false);
    }
  };

  const handleQuickDownload = async (doc: HibretDocument) => {
    if (doc.fileUrl && isSafeDocumentUrl(doc.fileUrl)) {
      if (doc.fileUrl.startsWith('/api/files/')) {
        try {
          const blobUrl = await fetchAuthorizedFileBlobUrl(doc.fileUrl);
          const a = document.createElement('a');
          a.href = blobUrl;
          a.download = doc.fileName || `${doc.docCode.replace(/\//g, '_')}.pdf`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          setTimeout(() => {
            if (blobUrl.startsWith('blob:')) URL.revokeObjectURL(blobUrl);
          }, 2000);
          return;
        } catch {
          // fallback below
        }
      } else {
        const a = document.createElement('a');
        a.href = doc.fileUrl;
        a.download = doc.fileName || `${doc.docCode.replace(/\//g, '_')}.pdf`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        return;
      }
    }
    const content = `${doc.titleAm}\nመለያ ቁጥር፦ ${doc.docCode}\nቀን፦ ${doc.date}\nአቅራቢ፦ ${doc.submittedBy}\n\n${doc.summaryAm}`;
    const blob = new Blob(['\uFEFF' + content], {
      type: 'text/plain;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${doc.docCode.replace(/\//g, '_')}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  const handleVaultSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setVaultError('');
    setVaultChecking(true);

    if (!hasDocsVaultPassword) {
      if (vaultPasswordInput.length < 4) {
        setVaultError('የሰነዶች ማህደር የይለፍ ቃል ቢያንስ 4 ቁምፊ መሆን አለበት።');
        setVaultChecking(false);
        return;
      }
      if (vaultPasswordInput !== vaultConfirmInput) {
        setVaultError('የይለፍ ቃሉ እና ማረጋገጫው አይመሳሰሉም።');
        setVaultChecking(false);
        return;
      }
      const res = await setupDocsVaultPassword(vaultPasswordInput);
      setVaultChecking(false);
      if (!res.ok) {
        setVaultError(res.error || 'የይለፍ ቃሉን ማዘጋጀት አልተቻለም።');
        return;
      }
      setVaultPasswordInput('');
      setVaultConfirmInput('');
      setVaultUnlocked(true);
      notifySuccess(translateUi("የሰነዶች ማህደር የይለፍ ቃል በተሳካ ሁኔታ ተዘጋጅቷል።"));
      return;
    }

    const res = await verifyDocsVaultPassword(vaultPasswordInput);
    setVaultChecking(false);
    if (!res.ok) {
      setVaultError(
        res.error || 'ያስገቡት የሰነዶች ማህደር የይለፍ ቃል ትክክል አይደለም።'
      );
      return;
    }
    setVaultPasswordInput('');
    setVaultUnlocked(true);
    notifySuccess(translateUi("የሰነዶች ማህደሩ ተከፍቷል።"));
  };

  if (!currentAccount || !isSupervisor) {
    return (
      <div className="rounded-[var(--radius-card)] border border-slate-200 dark:border-slate-800 bg-surface-card-light dark:bg-surface-card-dark p-8 sm:p-12 text-center space-y-4 shadow-[var(--shadow-card)]">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-brand-primary-soft dark:bg-brand-primary/20 text-brand-primary dark:text-brand-primary-light">
          <Lock className="h-6 w-6" />
        </div>
        <div className="space-y-2 max-w-md mx-auto">
          <h1 className="font-display text-lg font-bold text-ink-light dark:text-ink-dark">
            {translateUi("የሕብረት ሰነዶች ማህደር — የተገደበ መዳረሻ")}
          </h1>
          <p className="text-xs leading-relaxed text-ink-muted-light dark:text-ink-muted-dark">
            {translateUi("ሁሉም የሕብረቱ ሰነዶች የሚያዙትና የሚጸድቁት በዋና ሰብሳቢ እና ምክትል ሰብሳቢ መለያ ውስጥ በየይለፍ ቃል ጥበቃ ብቻ ነው። ለጋራ ገጽ የተመረጡ ዶክመንቶች ብቻ ለሕዝብ ይታያሉ።")}
          </p>
        </div>
        {!currentAccount && onOpenAuth && (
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

  if (!vaultUnlocked) {
    return (
      <div className="mx-auto max-w-md py-6">
        <div className="overflow-hidden rounded-[var(--radius-card)] border border-slate-200 dark:border-slate-800 bg-surface-card-light dark:bg-surface-card-dark shadow-[var(--shadow-card)]">
          <div className="h-1.5 w-full bg-gradient-to-r from-brand-gold via-brand-primary to-brand-rose" />
          <div className="p-6 sm:p-8 space-y-5">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand-primary-soft dark:bg-brand-primary/20 text-brand-primary dark:text-brand-primary-light">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div className="space-y-1">
                <h1 className="font-display text-lg font-bold text-ink-light dark:text-ink-dark">
                  {hasDocsVaultPassword
                    ? translateUi("የሰነዶች ማህደር መክፈቻ የይለፍ ቃል")
                    : translateUi("የሰነዶች ማህደር የይለፍ ቃል መጀመሪያ ያዘጋጁ")}
                </h1>
                <p className="text-xs leading-relaxed text-ink-muted-light dark:text-ink-muted-dark">
                  {hasDocsVaultPassword
                    ? translateUi("ወደ ሕብረቱ ሰነዶች ማህደር ለመግባት የመክፈቻ የይለፍ ቃል ያስገቡ።")
                    : translateUi("ገና የሰነዶች ማህደር የይለፍ ቃል ስላልተዘጋጀ ለመጀመሪያ ጊዜ እዚህ ያዘጋጁ።")}
                </p>
              </div>
            </div>

            {vaultError && (
              <div
                role="alert"
                className="rounded-[var(--radius-control)] border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/50 px-3.5 py-2.5 text-xs font-semibold text-red-700 dark:text-red-300"
              >
                {translateUi(vaultError)}
              </div>
            )}

            <form
              onSubmit={(e) => void handleVaultSubmit(e)}
              className="space-y-4"
            >
              <div className="space-y-1.5">
                <label
                  htmlFor="docs-vault-password"
                  className="block text-xs font-semibold text-ink-light dark:text-ink-dark"
                >
                  {hasDocsVaultPassword
                    ? translateUi("የሰነዶች ማህደር የይለፍ ቃል")
                    : translateUi("አዲስ የሰነዶች ማህደር የይለፍ ቃል (ቢያንስ 4 ቁምፊ)")}
                </label>
                <div className="relative">
                  <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="docs-vault-password"
                    type={showVaultPassword ? "text" : "password"}
                    required
                    autoFocus
                    value={vaultPasswordInput}
                    onChange={(e) => {
                      setVaultPasswordInput(e.target.value);
                      setVaultError('');
                    }}
                    placeholder={translateUi("የሰነዶች ማህደር የይለፍ ቃል ያስገቡ...")}
                    className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 py-2.5 pl-9 pr-10 text-sm font-mono-tabular text-ink-light dark:text-ink-dark focus:border-brand-primary focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowVaultPassword((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                    aria-label={showVaultPassword ? translateUi("ደብቅ") : translateUi("አሳይ")}
                  >
                    {showVaultPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              {!hasDocsVaultPassword && (
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                    {translateUi("የይለፍ ቃሉን ያረጋግጡ")}
                  </label>
                  <input
                    type={showVaultPassword ? "text" : "password"}
                    required
                    minLength={4}
                    value={vaultConfirmInput}
                    onChange={(e) => setVaultConfirmInput(e.target.value)}
                    placeholder={translateUi("በድጋሚ ያስገቡ...")}
                    className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm font-mono-tabular text-ink-light dark:text-ink-dark focus:border-brand-primary focus:outline-none"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={vaultChecking}
                className="inline-flex w-full items-center justify-center gap-2 rounded-[var(--radius-control)] bg-brand-primary py-2.5 text-sm font-semibold text-white hover:bg-brand-primary-hover disabled:opacity-60 transition-colors cursor-pointer"
              >
                <Unlock className="h-4 w-4" />
                <span>
                  {vaultChecking
                    ? translateUi("በማረጋገጥ ላይ...")
                    : hasDocsVaultPassword
                      ? translateUi("ሰነዶችን ክፈት")
                      : translateUi("የይለፍ ቃል አዘጋጅተው ይክፈቱ")}
                </span>
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200 dark:border-slate-800 pb-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-ink-light dark:text-ink-dark">
            {translateUi("ዋና ሕብረት — የሰነዶች ማህደር")}
          </h1>
          <p className="mt-0.5 text-xs text-ink-muted-light dark:text-ink-muted-dark">
            {translateUi("የጸደቁ ዶክመንቶችን «ለጋራ ገጽ ይፋ አድርግ» በመምረጥ በሕዝብ መነሻ ገጽ ላይ ማሳየት ይችላሉ።")}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start">
          <button
            type="button"
            onClick={() => {
              setVaultUnlocked(false);
              setPreviewDoc(null);
            }}
            className="inline-flex items-center gap-1.5 rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold text-ink-light dark:text-ink-dark hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Lock className="h-3.5 w-3.5 text-brand-rose dark:text-brand-rose-light" />
            <span>{translateUi("ማህደሩን ቆልፍ")}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setUploadErr('');
              setUploadOpen(true);
            }}
            className="inline-flex items-center gap-2 rounded-[var(--radius-control)] bg-brand-primary px-4 py-2 text-xs font-semibold text-white hover:bg-brand-primary-hover transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>{translateUi("ሰነድ ጫን")}</span>
          </button>
        </div>
      </div>

      {/* Search & Multi-Filter Toolbar */}
      <section className="rounded-[var(--radius-card)] border border-slate-200 dark:border-slate-800 bg-surface-card-light dark:bg-surface-card-dark p-4 shadow-[var(--shadow-card)] space-y-3.5">
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-12 lg:items-center">
          <div className="relative lg:col-span-5">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={translateUi("በቁልፍ ቃል፣ በርዕስ፣ በኮድ (ወ12/...) ወይም በአቅራቢ ፈልግ...")}
              className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-surface-light dark:bg-surface-dark py-2 pl-9 pr-8 text-xs text-ink-light dark:text-ink-dark focus:border-brand-primary focus:outline-none"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-ink-light dark:hover:text-ink-dark cursor-pointer"
                aria-label={translateUi("ፍለጋን አጽዳ")}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 lg:col-span-7 lg:justify-end">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
              aria-label={translateUi("በማጽደቅ ሁኔታ አጣራ")}
              className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-surface-light dark:bg-surface-dark px-3 py-2 text-xs font-medium text-ink-light dark:text-ink-dark focus:border-brand-primary focus:outline-none"
            >
              <option value="ALL">{translateUi("ሁሉም ሁኔታ")}</option>
              <option value="APPROVED">{translateUi("✓ የጸደቁ ሰነዶች")}</option>
              <option value="PENDING">{translateUi("በመጠባበቅ ላይ ያሉ")}</option>
            </select>

            <select
              value={scopeFilter}
              onChange={(e) => setScopeFilter(e.target.value as ScopeFilter)}
              aria-label={translateUi("በክፍል አጣራ")}
              className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-surface-light dark:bg-surface-dark px-3 py-2 text-xs font-medium text-ink-light dark:text-ink-dark focus:border-brand-primary focus:outline-none"
            >
              <option value="ALL">{translateUi("ሁሉም ክፍሎች")}</option>
              <option value="MAIN">{translateUi("ዋና ሕብረት")}</option>
              <option value="SECTOR">{translateUi("የዘርፎች ሰነዶች")}</option>
              <option value="COMMITTEE">{translateUi("የዜና ኮሚቴ ሰነዶች")}</option>
              <option value="FAMILY">{translateUi("የቤተሰቦች ሰነዶች")}</option>
            </select>

            <select
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value as SortOrder)}
              aria-label={translateUi("ቅደም ተከተል")}
              className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-surface-light dark:bg-surface-dark px-3 py-2 text-xs font-medium text-ink-light dark:text-ink-dark focus:border-brand-primary focus:outline-none"
            >
              <option value="NEWEST">{translateUi("በቀን (አዲሱ መጀመሪያ)")}</option>
              <option value="OLDEST">{translateUi("በቀን (ቀደም ያለው)")}</option>
              <option value="TITLE">{translateUi("በርዕስ ቅደም ተከተል")}</option>
            </select>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1 rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-semibold text-ink-muted-light dark:text-ink-muted-dark hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>{translateUi("አጽዳ")}</span>
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between border-t border-slate-100 dark:border-slate-800 pt-3">
          <div
            className="flex flex-wrap gap-1.5"
            role="tablist"
            aria-label={translateUi("የሰነድ ምድብ ማጣሪያ")}
          >
            {MAIN_CATEGORIES.map((cat) => {
              const count = categoryCounts[cat] ?? 0;
              const active = categoryFilter === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setCategoryFilter(cat)}
                  className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? "border-brand-primary bg-brand-primary text-white"
                      : "border-slate-200 dark:border-slate-700 bg-surface-light dark:bg-surface-dark text-ink-muted-light dark:text-ink-muted-dark hover:text-ink-light dark:hover:text-ink-dark"
                  }`}
                >
                  <span>{cat === 'ALL' ? translateUi("ሁሉም") : cat}</span>
                  <span
                    className={`font-mono-tabular text-[11px] ${
                      active
                        ? "text-white/90"
                        : "text-ink-muted-light dark:text-ink-muted-dark"
                    }`}
                  >
                    ({count})
                  </span>
                </button>
              );
            })}
          </div>

          <div className="inline-flex items-center gap-1.5 text-xs font-mono-tabular text-ink-muted-light dark:text-ink-muted-dark shrink-0">
            <Filter className="h-3.5 w-3.5 text-brand-primary" />
            <span>
              {translateUi("የተገኙ ሰነዶች፦")}{' '}
              <strong className="text-ink-light dark:text-ink-dark">
                {visibleDocuments.length}
              </strong>{' '}
              {translateUi("ከ")} {baseDocuments.length}
            </span>
          </div>
        </div>
      </section>

      {/* Documents List */}
      {visibleDocuments.length === 0 ? (
        <div className="rounded-[var(--radius-card)] border border-slate-200 dark:border-slate-800 bg-surface-card-light dark:bg-surface-card-dark p-12 text-center space-y-3">
          <p className="text-xs text-ink-muted-light dark:text-ink-muted-dark">
            {hasActiveFilters
              ? translateUi("በገቡት ቁልፍ ቃል እና በተመረጠው ማጣሪያ የተገኘ ሰነድ የለም።")
              : translateUi("እስካሁን የተቀመጠ ሰነድ የለም።")}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {visibleDocuments.map((doc) => (
            <article
              key={doc.id}
              className="flex flex-col justify-between rounded-[var(--radius-card)] border border-slate-200 dark:border-slate-800 bg-surface-card-light dark:bg-surface-card-dark p-5 shadow-[var(--shadow-card)] space-y-4"
            >
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap items-center gap-1.5 text-ink-muted-light dark:text-ink-muted-dark">
                    <span className="font-mono-tabular font-bold text-brand-primary dark:text-brand-primary-light">
                      {doc.docCode}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{doc.category}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-tabular">{doc.date}</span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {doc.isPublic && (
                      <span className="inline-flex items-center gap-1 rounded bg-brand-primary-soft dark:bg-brand-primary/25 px-2 py-0.5 text-[11px] font-semibold text-brand-primary dark:text-brand-primary-light">
                        <Globe className="h-3 w-3" />
                        <span>{translateUi("የጋራ ገጽ")}</span>
                      </span>
                    )}
                    <span
                      className={`inline-flex items-center gap-1 text-xs font-semibold ${
                        doc.status === 'APPROVED'
                          ? "text-emerald-700 dark:text-emerald-400"
                          : "text-brand-accent dark:text-brand-gold"
                      }`}
                    >
                      {doc.status === 'APPROVED' ? (
                        <>
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>{translateUi("የጸደቀ")}</span>
                        </>
                      ) : (
                        <>
                          <Clock className="h-3.5 w-3.5" />
                          <span>{translateUi("በመጠባበቅ ላይ")}</span>
                        </>
                      )}
                    </span>
                  </div>
                </div>

                <h2 className="font-display text-base font-bold leading-snug text-ink-light dark:text-ink-dark">
                  {doc.titleAm}
                </h2>
                <p className="text-xs leading-relaxed text-ink-muted-light dark:text-ink-muted-dark">
                  {doc.summaryAm}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 dark:border-slate-800 pt-3 text-xs">
                <span className="text-ink-muted-light dark:text-ink-muted-dark">
                  {translateUi("አቅራቢ፦")}{' '}
                  <span className="font-medium text-ink-light dark:text-ink-dark">
                    {doc.submittedBy}
                  </span>
                </span>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPreviewDoc(doc)}
                    className="inline-flex items-center gap-1 rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 px-3 py-1.5 font-semibold text-ink-light dark:text-ink-dark hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                  >
                    <Eye className="h-3.5 w-3.5 text-brand-primary dark:text-brand-primary-light" />
                    <span>{translateUi("እይ")}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleQuickDownload(doc)}
                    className="inline-flex items-center gap-1 rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 px-3 py-1.5 font-semibold text-ink-light dark:text-ink-dark hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>{translateUi("አውርድ")}</span>
                  </button>
                  {doc.status === 'PENDING' && (
                    <button
                      type="button"
                      onClick={() => void approveDocument(doc.id)}
                      className="inline-flex items-center gap-1 rounded-[var(--radius-control)] bg-emerald-600 px-3 py-1.5 font-semibold text-white hover:bg-emerald-700 cursor-pointer whitespace-nowrap"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>{translateUi("አጽድቅ")}</span>
                    </button>
                  )}
                  {doc.status === 'APPROVED' && (
                    <button
                      type="button"
                      onClick={() =>
                        void toggleDocumentPublic(doc.id, !doc.isPublic)
                      }
                      className={`inline-flex items-center gap-1 rounded-[var(--radius-control)] border px-2.5 py-1.5 font-semibold cursor-pointer whitespace-nowrap ${
                        doc.isPublic
                          ? "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
                          : "border-brand-primary/30 bg-brand-primary-soft text-brand-primary dark:bg-brand-primary/20 dark:text-brand-primary-light"
                      }`}
                    >
                      <Globe className="h-3.5 w-3.5" />
                      <span>
                        {doc.isPublic ? translateUi("ከጋራ ገጽ አንሳ") : translateUi("ለጋራ ገጽ ይፋ አድርግ")}
                      </span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void deleteDocument(doc.id)}
                    className="rounded-[var(--radius-control)] p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 cursor-pointer"
                    aria-label={translateUi("ሰነዱን ሰርዝ")}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Document Preview Modal */}
      {previewDoc && (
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
      )}

      {/* Upload Document Modal */}
      {uploadOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setUploadOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg overflow-hidden rounded-[var(--radius-card)] border border-slate-200 dark:border-slate-800 bg-surface-card-light dark:bg-surface-card-dark shadow-2xl"
          >
            <div className="h-1 w-full bg-gradient-to-r from-brand-gold via-brand-primary to-brand-rose" />
            <div className="flex items-start justify-between gap-2 border-b border-slate-200 dark:border-slate-800 px-4 py-3.5 sm:px-5 sm:py-4">
              <div className="flex min-w-0 items-center gap-2">
                <FileText className="h-4 w-4 shrink-0 text-brand-primary dark:text-brand-primary-light" />
                <h3 className="font-display text-base font-bold text-ink-light dark:text-ink-dark">
                  {translateUi("አዲስ ሰነድ ወደ ዋና ሕብረት መጫኛ")}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setUploadOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label={translateUi("ዝጋ")}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => void handleUploadSubmit(e)}
              className="p-5 space-y-4"
            >
              {uploadErr && (
                <div className="rounded-[var(--radius-control)] border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
                  {uploadErr}
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                    {translateUi("የሰነድ መለያ ቁጥር")}
                  </label>
                  <input
                    type="text"
                    value={docCode}
                    onChange={(e) => setDocCode(e.target.value)}
                    placeholder={translateUi("ወ12/ጽሕ/005/2018")}
                    className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono-tabular text-ink-light dark:text-ink-dark focus:border-brand-primary focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                    {translateUi("የሰነድ ምድብ")}
                  </label>
                  <select
                    value={category}
                    onChange={(e) =>
                      setCategory(e.target.value as MainDocumentCategory)
                    }
                    className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-ink-light dark:text-ink-dark focus:border-brand-primary focus:outline-none"
                  >
                    {MAIN_CATEGORIES.filter((c) => c !== 'ALL').map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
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
                  value={titleAm}
                  onChange={(e) => setTitleAm(e.target.value)}
                  placeholder={translateUi("የሰነዱን ሙሉ ርዕስ ያስገቡ...")}
                  className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-ink-light dark:text-ink-dark focus:border-brand-primary focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                  {translateUi("የሰነዱ አጭር መግለጫ")}
                </label>
                <textarea
                  rows={3}
                  value={summaryAm}
                  onChange={(e) => setSummaryAm(e.target.value)}
                  placeholder={translateUi("የሰነዱ ዋና ይዘትና ማጠቃለያ...")}
                  className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-ink-light dark:text-ink-dark focus:border-brand-primary focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                  {translateUi("የPDF ፋይል ይምረጡ (አማራጭ)")}
                </label>
                <div className="space-y-2">
                  <label className="flex items-center justify-center gap-2 rounded-[var(--radius-control)] border border-dashed border-slate-300 dark:border-slate-700 px-3 py-2.5 text-xs font-medium text-ink-muted-light dark:text-ink-muted-dark hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer">
                  <Upload className="h-4 w-4 text-brand-primary" />
                  <span>{fileName || 'PDF ወይም ሰነድ ምረጥ'}</span>
                  <input
                    type="file"
                    accept="application/pdf,.pdf"
                    onChange={(e) => {
                      const f = e.target.files?.[0] || null;
                      setSelectedFile(f);
                      setFileName(f?.name || '');
                      e.currentTarget.value = '';
                    }}
                    className="hidden"
                  />
                </label>
                  {fileName && (
                    <div className="flex items-center justify-between gap-2 rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2">
                      <span className="min-w-0 truncate text-[11px] text-ink-muted-light dark:text-ink-muted-dark">{fileName}</span>
                      <button
                        type="button"
                        onMouseDown={(e) => { e.preventDefault(); e.stopPropagation(); }}
                        onClick={(e) => { e.preventDefault(); e.stopPropagation(); setSelectedFile(null); setFileName(''); }}
                        className="inline-flex shrink-0 items-center gap-1 rounded px-2 py-1 text-[11px] font-semibold text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40 cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" />
                        <span>{translateUi('አንሳ')}</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setUploadOpen(false)}
                  className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-ink-light dark:text-ink-dark hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  {translateUi("ይቅር")}
                </button>
                <button
                  type="submit"
                  disabled={uploading}
                  className="rounded-[var(--radius-control)] bg-brand-primary px-4 py-2 text-xs font-semibold text-white hover:bg-brand-primary-hover disabled:opacity-60 cursor-pointer"
                >
                  {uploading ? translateUi("በመጫን ላይ...") : translateUi("ሰነዱን ጫን እና አጽድቅ")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
