import { useI18n } from '../i18n/I18nContext';
import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Calendar,
  Camera,
  CheckCircle2,
  Eye,
  FileText,
  FolderKanban,
  Globe,
  Lock,
  LogIn,
  MapPin,
  Megaphone,
  Newspaper,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { PDFViewer } from '../components/common/PDFViewer';
import { useApp } from '../context/AppContext';
import { getHibretRoleLabelAm } from '../data/hibretUiMetadata';
import type {
  CallAnnouncement,
  HibretDocument,
  HibretNewsCategory,
  HibretNewsPost,
} from '../types';
import { notifySuccess } from '../utils/feedback';
import { INSTITUTIONAL_SUBTITLE_AM } from '../utils/format';

export type AppSection =
  | 'home'
  | 'main_hibret'
  | 'sectors'
  | 'families'
  | 'experience'
  | 'profile';

interface HomePageProps {
  onNavigate: (section: AppSection) => void;
  onOpenAuth: () => void;
}

const NEWS_CATEGORIES: Array<'ALL' | HibretNewsCategory> = [
  'ALL',
  'ዜና እና ኩነት',
  'ጥሪዎች እና ግንኙነት',
  'የተሰሩ ሥራዎች',
  'ማስታወቂያ',
];

export const HomePage: React.FC<HomePageProps> = ({
  onNavigate,
  onOpenAuth,
}) => {
  const { t: translateUi } = useI18n();
  const {
    currentAccount,
    isSupervisor,
    isOversight,
    publicNewsPosts,
    publicDocuments,
    publicCalls,
    newsPosts,
    callAnnouncements,
    todayDate,
    uploadFileToServer,
    addNewsPost,
    toggleNewsPublic,
    deleteNewsPost,
    addCallAnnouncement,
    toggleCallPublic,
    deleteCallAnnouncement,
  } = useApp();

  const [catFilter, setCatFilter] = useState<'ALL' | HibretNewsCategory>('ALL');
  const [search, setSearch] = useState('');
  const [docSearch, setDocSearch] = useState('');
  const [callSearch, setCallSearch] = useState('');
  const [selectedPost, setSelectedPost] = useState<HibretNewsPost | null>(null);
  const [previewDoc, setPreviewDoc] = useState<HibretDocument | null>(null);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [supervisorViewMode, setSupervisorViewMode] = useState<
    'PUBLIC' | 'ALL_DRAFTS'
  >('PUBLIC');

  // Publish News Modal
  const [newsModalOpen, setNewsModalOpen] = useState(false);
  const [titleAm, setTitleAm] = useState('');
  const [category, setCategory] =
    useState<HibretNewsCategory>('ዜና እና ኩነት');
  const [summaryAm, setSummaryAm] = useState('');
  const [contentAm, setContentAm] = useState('');
  const [newsImageFile, setNewsImageFile] = useState<File | null>(null);
  const [newsImageName, setNewsImageName] = useState('');
  const [publishNewsToPublic, setPublishNewsToPublic] = useState(true);
  const [submittingNews, setSubmittingNews] = useState(false);
  const [newsErr, setNewsErr] = useState('');

  // Publish Call Announcement Modal
  const [callModalOpen, setCallModalOpen] = useState(false);
  const [callTitleAm, setCallTitleAm] = useState('');
  const [callTypeAm, setCallTypeAm] = useState('አስቸኳይ ስብሰባ ጥሪ');
  const [callDate, setCallDate] = useState(todayDate);
  const [callTimeAm, setCallTimeAm] = useState('04፡00 ጠዋት');
  const [callLocationAm, setCallLocationAm] = useState('የወረዳ 12 መሰብሰቢያ አዳራሽ');
  const [callTargetAm, setCallTargetAm] = useState('ሁሉም የጽናት ሕብረት አባላት');
  const [callDetailsAm, setCallDetailsAm] = useState('');
  const [publishCallToPublic, setPublishCallToPublic] = useState(true);
  const [submittingCall, setSubmittingCall] = useState(false);
  const [callErr, setCallErr] = useState('');

  const canPublishNews =
    isSupervisor ||
    isOversight ||
    currentAccount?.role === 'COORDINATOR' ||
    currentAccount?.role === 'NEWS_COMMITTEE_MEMBER';

  const canPublishCalls =
    isSupervisor ||
    isOversight ||
    currentAccount?.role === 'COORDINATOR';

  const displayNewsSource = useMemo(() => {
    if (isSupervisor && supervisorViewMode === 'ALL_DRAFTS') {
      return newsPosts;
    }
    return publicNewsPosts;
  }, [isSupervisor, supervisorViewMode, newsPosts, publicNewsPosts]);

  const filteredNews = useMemo(() => {
    const q = search.trim().toLowerCase();
    return displayNewsSource.filter((p) => {
      if (catFilter !== 'ALL' && p.category !== catFilter) return false;
      if (q) {
        return `${p.titleAm} ${p.summaryAm} ${p.contentAm} ${p.authorName}`
          .toLowerCase()
          .includes(q);
      }
      return true;
    });
  }, [displayNewsSource, catFilter, search]);

  const filteredPublicDocs = useMemo(() => {
    const q = docSearch.trim().toLowerCase();
    if (!q) return publicDocuments;
    return publicDocuments.filter((d) =>
      `${d.titleAm} ${d.docCode} ${d.category} ${d.summaryAm}`
        .toLowerCase()
        .includes(q)
    );
  }, [publicDocuments, docSearch]);

  const displayCallsSource: CallAnnouncement[] = useMemo(() => {
    if (isSupervisor && supervisorViewMode === 'ALL_DRAFTS') {
      return callAnnouncements;
    }
    return publicCalls;
  }, [isSupervisor, supervisorViewMode, callAnnouncements, publicCalls]);

  const filteredCalls = useMemo(() => {
    const q = callSearch.trim().toLowerCase();
    if (!q) return displayCallsSource;
    return displayCallsSource.filter((c) =>
      `${c.titleAm} ${c.callTypeAm} ${c.locationAm} ${c.targetAudienceAm} ${c.detailsAm}`
        .toLowerCase()
        .includes(q)
    );
  }, [displayCallsSource, callSearch]);

  const handleCreateNews = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentAccount || !titleAm.trim() || !summaryAm.trim()) return;
    setNewsErr('');
    setSubmittingNews(true);
    try {
      let imageUrl: string | undefined;
      if (newsImageFile) {
        const uploaded = await uploadFileToServer(newsImageFile);
        imageUrl = uploaded.url;
      }
      await addNewsPost({
        titleAm: titleAm.trim(),
        category,
        summaryAm: summaryAm.trim(),
        contentAm: contentAm.trim() || summaryAm.trim(),
        imageUrl,
        publishedToPublic: isSupervisor ? publishNewsToPublic : false,
      });
      notifySuccess(
        isSupervisor && publishNewsToPublic
          ? translateUi("ዜናው ተለቅቆ በጋራ ገጹ ላይ ታይቷል።")
          : translateUi("ዜናው በተሳካ ሁኔታ ተመዝግቧል።")
      );
      setTitleAm('');
      setSummaryAm('');
      setContentAm('');
      setNewsImageFile(null);
      setNewsImageName('');
      setNewsModalOpen(false);
    } catch (err) {
      setNewsErr(
        err instanceof Error ? err.message : translateUi("ዜናውን መልቀቅ አልተቻለም።")
      );
    } finally {
      setSubmittingNews(false);
    }
  };

  const handleCreateCall = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentAccount || !callTitleAm.trim()) return;
    setCallErr('');
    setSubmittingCall(true);
    try {
      await addCallAnnouncement({
        titleAm: callTitleAm.trim(),
        callTypeAm: callTypeAm.trim() || 'የስብሰባ ጥሪ',
        eventDate: callDate,
        eventTimeAm: callTimeAm.trim(),
        locationAm: callLocationAm.trim(),
        targetAudienceAm: callTargetAm.trim(),
        detailsAm: callDetailsAm.trim() || callTitleAm.trim(),
        publishedToPublic: isSupervisor ? publishCallToPublic : false,
      });
      notifySuccess(
        isSupervisor && publishCallToPublic
          ? translateUi("የጥሪ ማስታወቂያው ተለቅቆ በጋራ ገጹ ላይ ታይቷል።")
          : translateUi("የጥሪ ማስታወቂያው በተሳካ ሁኔታ ተመዝግቧል።")
      );
      setCallTitleAm('');
      setCallDetailsAm('');
      setCallModalOpen(false);
    } catch (err) {
      setCallErr(
        err instanceof Error ? err.message : translateUi("የጥሪ ማስታወቂያውን መልቀቅ አልተቻለም።")
      );
    } finally {
      setSubmittingCall(false);
    }
  };

  return (
    <div className="space-y-10">
      {/* Institutional Banner */}
      <section className="overflow-hidden rounded-[var(--radius-card)] border border-slate-200 dark:border-slate-800 bg-surface-card-light dark:bg-surface-card-dark shadow-[var(--shadow-card)]">
        <div className="h-1.5 w-full bg-gradient-to-r from-brand-gold via-brand-primary to-brand-rose" />
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-8 p-6 sm:p-8 flex flex-col justify-between space-y-5">
            <div className="space-y-3">
              <p className="text-xs font-semibold text-brand-primary dark:text-brand-primary-light">
                {INSTITUTIONAL_SUBTITLE_AM}
              </p>
              <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-ink-light dark:text-ink-dark text-balance leading-tight">
                {translateUi("የጽናት ሕብረት ዲጂታል የመረጃ እና የሰነድ ማዕከል")}
              </h1>
              <p className="text-sm leading-relaxed text-ink-muted-light dark:text-ink-muted-dark max-w-2xl">
                {currentAccount
                  ? `እንኳን በደህና መጡ፣ ${currentAccount.fullNameAm} (${getHibretRoleLabelAm(
                      currentAccount.role,
                      currentAccount.sectorId,
                      currentAccount.committeeId,
                      currentAccount.familyId
                    )})።`
                  : translateUi("ለሕዝብ ይፋ የተደረጉ ዜናዎች፣ የተመረጡ ዶክመንቶች እና የጥሪ ማስታወቂያዎች።")}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              {!currentAccount ? (
                <button
                  type="button"
                  onClick={onOpenAuth}
                  className="inline-flex items-center gap-2 rounded-[var(--radius-control)] bg-brand-primary px-5 py-2.5 text-xs font-semibold text-white hover:bg-brand-primary-hover transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <LogIn className="h-4 w-4" />
                  <span>{translateUi("ግባ")}</span>
                </button>
              ) : (
                <>
                  {isSupervisor && (
                    <button
                      type="button"
                      onClick={() => onNavigate('main_hibret')}
                      className="inline-flex items-center gap-2 rounded-[var(--radius-control)] bg-brand-rose px-4 py-2.5 text-xs font-semibold text-white hover:opacity-95 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Lock className="h-4 w-4" />
                      <span>{translateUi("የሰነዶች ማህደር")}</span>
                    </button>
                  )}
                  {(isSupervisor ||
                    currentAccount.role === 'COORDINATOR' ||
                    currentAccount.role === 'NEWS_COMMITTEE_MEMBER') && (
                    <button
                      type="button"
                      onClick={() => onNavigate('sectors')}
                      className="inline-flex items-center gap-2 rounded-[var(--radius-control)] bg-brand-primary px-4 py-2.5 text-xs font-semibold text-white hover:bg-brand-primary-hover transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <FolderKanban className="h-4 w-4" />
                      <span>
                        {currentAccount.role === 'NEWS_COMMITTEE_MEMBER'
                          ? translateUi("የዜና ኮሚቴዬ ገጽ")
                          : translateUi("የዘርፎች ገጽ")}
                      </span>
                    </button>
                  )}
                  {(isSupervisor ||
                    currentAccount.role === 'FAMILY_CHAIR' ||
                    currentAccount.role === 'MEMBER') && (
                    <button
                      type="button"
                      onClick={() => onNavigate('families')}
                      className="inline-flex items-center gap-2 rounded-[var(--radius-control)] border border-brand-primary/30 bg-brand-primary-soft dark:bg-brand-primary/20 px-4 py-2.5 text-xs font-semibold text-brand-primary dark:text-brand-primary-light hover:bg-brand-primary/15 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Users className="h-4 w-4" />
                      <span>
                        {isSupervisor ? translateUi("የ4ቱ ቤተሰቦች ገጾች") : translateUi("የቤተሰቤ ገጽ")}
                      </span>
                    </button>
                  )}
                  {currentAccount.role !== 'NEWS_COMMITTEE_MEMBER' && (
                    <button
                      type="button"
                      onClick={() => onNavigate('experience')}
                      className="inline-flex items-center gap-2 rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2.5 text-xs font-semibold text-ink-light dark:text-ink-dark hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Camera className="h-4 w-4 text-brand-primary" />
                      <span>{translateUi("የተሞክሮ ማዕከል")}</span>
                    </button>
                  )}
                </>
              )}
            </div>
          </div>

          <div className="lg:col-span-4 relative min-h-[200px] bg-gradient-to-br from-brand-primary-soft via-white to-brand-accent-soft dark:from-slate-900 dark:via-slate-900 dark:to-slate-950 border-t lg:border-t-0 lg:border-l border-slate-200 dark:border-slate-800 flex flex-col items-center justify-center p-6 text-center">
            <img
              src="/pwa-512x512.png?v=20270101_2"
              alt={translateUi("ጽናት ሕብረት አርማ")}
              className="h-20 w-20 rounded-full object-cover bg-white p-1 border-2 border-brand-primary/25 shadow-sm"
              loading="eager"
              decoding="async"
            />
            <div className="mt-3 space-y-1">
              <p className="font-display text-sm font-bold text-ink-light dark:text-ink-dark">
                {translateUi("ወረዳ 12 «ጽናት ሕብረት»")}
              </p>
              <p className="text-xs text-ink-muted-light dark:text-ink-muted-dark">
                {translateUi("ይፋ የወጡ መረጃዎች ማዕከል")}
              </p>
            </div>
            <div className="mt-4 grid grid-cols-3 gap-2 w-full max-w-xs text-xs">
              <div className="rounded-[var(--radius-control)] border border-slate-200/80 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 px-2 py-2">
                <p className="font-mono-tabular font-bold text-brand-primary dark:text-brand-primary-light">
                  {publicNewsPosts.length}
                </p>
                <p className="text-[11px] text-ink-muted-light dark:text-ink-muted-dark">
                  {translateUi("ዜናዎች")}
                </p>
              </div>
              <div className="rounded-[var(--radius-control)] border border-slate-200/80 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 px-2 py-2">
                <p className="font-mono-tabular font-bold text-brand-rose dark:text-brand-rose-light">
                  {publicDocuments.length}
                </p>
                <p className="text-[11px] text-ink-muted-light dark:text-ink-muted-dark">
                  {translateUi("ዶክመንቶች")}
                </p>
              </div>
              <div className="rounded-[var(--radius-control)] border border-slate-200/80 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 px-2 py-2">
                <p className="font-mono-tabular font-bold text-brand-accent dark:text-brand-gold">
                  {publicCalls.length}
                </p>
                <p className="text-[11px] text-ink-muted-light dark:text-ink-muted-dark">
                  {translateUi("ጥሪዎች")}
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Supervisor Public/Draft Toggle & Publishing Actions */}
      {(isSupervisor || canPublishNews || canPublishCalls) && (
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-card)] border border-slate-200 dark:border-slate-800 bg-surface-card-light dark:bg-surface-card-dark px-5 py-3.5 shadow-[var(--shadow-card)]">
          <div className="flex flex-wrap items-center gap-2">
            {isSupervisor && (
              <div className="flex flex-wrap gap-1 rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-surface-light dark:bg-surface-dark p-1 text-xs">
                <button
                  type="button"
                  onClick={() => setSupervisorViewMode('PUBLIC')}
                  className={`rounded px-3 py-1.5 font-semibold cursor-pointer ${
                    supervisorViewMode === 'PUBLIC'
                      ? "bg-brand-primary text-white"
                      : "text-ink-muted-light dark:text-ink-muted-dark"
                  }`}
                >
                  {translateUi("ለሕዝብ ይፋ የሆኑ ብቻ")}
                </button>
                <button
                  type="button"
                  onClick={() => setSupervisorViewMode('ALL_DRAFTS')}
                  className={`rounded px-3 py-1.5 font-semibold cursor-pointer ${
                    supervisorViewMode === 'ALL_DRAFTS'
                      ? "bg-brand-primary text-white"
                      : "text-ink-muted-light dark:text-ink-muted-dark"
                  }`}
                >
                  {translateUi("ሁሉም ረቂቆች እና ይፋ የሆኑ (")}{newsPosts.length + callAnnouncements.length})
                </button>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canPublishNews && (
              <button
                type="button"
                onClick={() => {
                  setNewsErr('');
                  setNewsModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-[var(--radius-control)] bg-brand-primary px-3.5 py-2 text-xs font-semibold text-white hover:bg-brand-primary-hover cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{isSupervisor ? translateUi("ዜና ልቀቅ") : translateUi("የዜና ረቂቅ ላክ")}</span>
              </button>
            )}
            {canPublishCalls && (
              <button
                type="button"
                onClick={() => {
                  setCallErr('');
                  setCallModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-[var(--radius-control)] border border-brand-primary/30 bg-brand-primary-soft dark:bg-brand-primary/20 px-3.5 py-2 text-xs font-semibold text-brand-primary dark:text-brand-primary-light hover:bg-brand-primary/15 cursor-pointer"
              >
                <Megaphone className="h-3.5 w-3.5" />
                <span>{translateUi("የጥሪ ማስታወቂያ አውጣ")}</span>
              </button>
            )}
          </div>
        </section>
      )}

      {/* 1. PUBLIC SECTION: ዜናዎች (News) */}
      <section className="space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2.5">
            <Newspaper className="h-5 w-5 text-brand-primary dark:text-brand-primary-light" />
            <h2 className="font-display text-xl font-bold text-ink-light dark:text-ink-dark">
              {translateUi("ዜናዎች")}
            </h2>
          </div>

          <div className="relative w-full sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={translateUi("ዜና ፈልግ...")}
              className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-surface-card-light dark:bg-surface-card-dark py-2 pl-9 pr-3 text-xs text-ink-light dark:text-ink-dark focus:border-brand-primary focus:outline-none"
            />
          </div>
        </div>

        <div
          className="flex flex-wrap gap-1 rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-800 bg-surface-card-light dark:bg-surface-card-dark p-1"
          role="tablist"
        >
          {NEWS_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              role="tab"
              aria-selected={catFilter === cat}
              onClick={() => setCatFilter(cat)}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                catFilter === cat
                  ? "bg-brand-primary text-white"
                  : "text-ink-muted-light dark:text-ink-muted-dark hover:text-ink-light dark:hover:text-ink-dark"
              }`}
            >
              {cat === 'ALL' ? translateUi("ሁሉም") : cat}
            </button>
          ))}
        </div>

        {filteredNews.length === 0 ? (
          <div className="rounded-[var(--radius-card)] border border-slate-200 dark:border-slate-800 bg-surface-card-light dark:bg-surface-card-dark p-10 text-center space-y-2">
            <p className="text-xs text-ink-muted-light dark:text-ink-muted-dark">
              {displayNewsSource.length > 0
                ? translateUi("በገቡት ፍለጋ ወይም ምድብ የተገኘ ዜና የለም።")
                : translateUi("እስካሁን ለሕዝብ ይፋ የወጣ ዜና የለም።")}
            </p>
            {(search || catFilter !== 'ALL') && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setCatFilter('ALL');
                }}
                className="inline-flex items-center gap-1 text-xs font-semibold text-brand-primary dark:text-brand-primary-light hover:underline cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" />
                <span>{translateUi("ማጣሪያን አጽዳ")}</span>
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {filteredNews.map((post) => (
              <article
                key={post.id}
                className="flex flex-col justify-between overflow-hidden rounded-[var(--radius-card)] border border-slate-200 dark:border-slate-800 bg-surface-card-light dark:bg-surface-card-dark shadow-[var(--shadow-card)]"
              >
                <div>
                  {post.imageUrl && !failedImages[post.id] ? (
                    <div className="aspect-[16/10] overflow-hidden bg-slate-100 dark:bg-slate-950">
                      <img
                        src={post.imageUrl}
                        alt={post.titleAm}
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setFailedImages((prev) => ({
                            ...prev,
                            [post.id]: true,
                          }))
                        }
                        className="h-full w-full object-cover"
                      />
                    </div>
                  ) : (
                    <div className="aspect-[16/10] flex flex-col items-center justify-center bg-gradient-to-br from-brand-accent-soft via-brand-primary-soft to-brand-rose-soft dark:from-slate-900 dark:via-slate-800 dark:to-slate-950 p-6 text-center">
                      <Newspaper className="h-7 w-7 text-brand-primary dark:text-brand-primary-light mb-2" />
                      <p className="text-xs font-semibold text-ink-light dark:text-slate-200 line-clamp-2">
                        {post.titleAm}
                      </p>
                    </div>
                  )}

                  <div className="p-5 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-1.5 text-xs text-ink-muted-light dark:text-ink-muted-dark">
                      <div className="flex items-center gap-1.5">
                        <span className="font-semibold text-brand-primary dark:text-brand-primary-light">
                          {post.category}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-tabular">
                          {post.publishedDate}
                        </span>
                      </div>
                      {isSupervisor && (
                        <span
                          className={`text-[11px] font-semibold ${
                            post.publishedToPublic
                              ? "text-emerald-700 dark:text-emerald-400"
                              : "text-amber-700 dark:text-amber-400"
                          }`}
                        >
                          {post.publishedToPublic ? translateUi("✓ ይፋ") : translateUi("ረቂቅ")}
                        </span>
                      )}
                    </div>
                    <h3 className="font-display text-base font-bold leading-snug text-ink-light dark:text-ink-dark text-balance">
                      {post.titleAm}
                    </h3>
                    <p className="text-xs leading-relaxed text-ink-muted-light dark:text-ink-muted-dark line-clamp-3">
                      {post.summaryAm}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 dark:border-slate-800 px-4 py-3 text-xs sm:px-5">
                  <span className="min-w-0 flex-1 text-ink-muted-light dark:text-ink-muted-dark">
                    {post.authorName}
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    {isSupervisor && (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            void toggleNewsPublic(
                              post.id,
                              !post.publishedToPublic
                            )
                          }
                          className="rounded border border-slate-200 dark:border-slate-700 px-2 py-1 text-[11px] font-semibold text-ink-light dark:text-ink-dark hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          {post.publishedToPublic ? translateUi("ከሕዝብ አንሳ") : translateUi("ለሕዝብ አውጣ")}
                        </button>
                        <button
                          type="button"
                          onClick={() => void deleteNewsPost(post.id)}
                          className="text-slate-400 hover:text-red-600 cursor-pointer"
                          aria-label={translateUi("ሰርዝ")}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => setSelectedPost(post)}
                      className="inline-flex items-center gap-1 font-semibold text-brand-primary dark:text-brand-primary-light hover:underline whitespace-nowrap cursor-pointer"
                    >
                      <BookOpen className="h-3.5 w-3.5" />
                      <span>{translateUi("አንብብ")}</span>
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* 2. PUBLIC SECTION: የተመረጡ ዶክመንቶች (Selected Approved Public Documents) */}
      <section className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2.5">
            <FileText className="h-5 w-5 text-brand-rose dark:text-brand-rose-light" />
            <h2 className="font-display text-xl font-bold text-ink-light dark:text-ink-dark">
              {translateUi("የተመረጡ ዶክመንቶች")}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-0 flex-1 sm:w-64 sm:flex-none">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={docSearch}
                onChange={(e) => setDocSearch(e.target.value)}
                placeholder={translateUi("ዶክመንት በርዕስ ወይም በኮድ ፈልግ...")}
                className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-surface-card-light dark:bg-surface-card-dark py-2 pl-8 pr-3 text-xs text-ink-light dark:text-ink-dark focus:border-brand-primary focus:outline-none"
              />
            </div>
            {isSupervisor && (
              <button
                type="button"
                onClick={() => onNavigate('main_hibret')}
                className="inline-flex items-center gap-1 rounded-[var(--radius-control)] border border-brand-primary/30 bg-brand-primary-soft dark:bg-brand-primary/20 px-3 py-2 text-xs font-semibold text-brand-primary dark:text-brand-primary-light whitespace-nowrap cursor-pointer"
              >
                <span>{translateUi("ዶክመንት ምረጥ")}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {filteredPublicDocs.length === 0 ? (
          <div className="rounded-[var(--radius-card)] border border-slate-200 dark:border-slate-800 bg-surface-card-light dark:bg-surface-card-dark p-10 text-center space-y-2">
            <p className="text-xs text-ink-muted-light dark:text-ink-muted-dark">
              {publicDocuments.length > 0
                ? translateUi("በገቡት ፍለጋ የተገኘ ዶክመንት የለም።")
                : translateUi("እስካሁን ለጋራ ገጽ የተመረጠና ይፋ የወጣ ዶክመንት የለም።")}
            </p>
            {docSearch && (
              <button
                type="button"
                onClick={() => setDocSearch('')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-brand-primary dark:text-brand-primary-light hover:underline cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" />
                <span>{translateUi("ፍለጋን አጽዳ")}</span>
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {filteredPublicDocs.map((doc) => (
              <article
                key={doc.id}
                className="flex flex-col justify-between rounded-[var(--radius-card)] border border-slate-200 dark:border-slate-800 bg-surface-card-light dark:bg-surface-card-dark p-5 shadow-[var(--shadow-card)] space-y-3"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="min-w-0 font-mono-tabular font-bold text-brand-primary dark:text-brand-primary-light">
                      {doc.docCode} · {doc.category}
                    </span>
                    <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>{translateUi("የጸደቀ ይፋ ዶክመንት")}</span>
                    </span>
                  </div>
                  <h3 className="font-display text-base font-bold text-ink-light dark:text-ink-dark">
                    {doc.titleAm}
                  </h3>
                  <p className="text-xs leading-relaxed text-ink-muted-light dark:text-ink-muted-dark">
                    {doc.summaryAm}
                  </p>
                </div>

                <div className="flex items-center justify-between border-t border-slate-100 dark:border-slate-800 pt-3 text-xs">
                  <span className="font-mono-tabular text-ink-muted-light dark:text-ink-muted-dark">
                    {doc.date}
                  </span>
                  <button
                    type="button"
                    onClick={() => setPreviewDoc(doc)}
                    className="inline-flex items-center gap-1.5 rounded-[var(--radius-control)] bg-brand-primary px-3.5 py-1.5 font-semibold text-white hover:bg-brand-primary-hover cursor-pointer"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    <span>{translateUi("እይ / አውርድ")}</span>
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* 3. PUBLIC SECTION: የጥሪ ማስታወቂያዎች (Call Announcements) */}
      <section className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2.5">
            <Megaphone className="h-5 w-5 text-brand-accent dark:text-brand-gold" />
            <h2 className="font-display text-xl font-bold text-ink-light dark:text-ink-dark">
              {translateUi("የጥሪ ማስታወቂያዎች")}
            </h2>
          </div>

          <div className="relative w-full sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={callSearch}
              onChange={(e) => setCallSearch(e.target.value)}
              placeholder={translateUi("የጥሪ ማስታወቂያ ፈልግ...")}
              className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-surface-card-light dark:bg-surface-card-dark py-2 pl-8 pr-3 text-xs text-ink-light dark:text-ink-dark focus:border-brand-primary focus:outline-none"
            />
          </div>
        </div>

        {filteredCalls.length === 0 ? (
          <div className="rounded-[var(--radius-card)] border border-slate-200 dark:border-slate-800 bg-surface-card-light dark:bg-surface-card-dark p-10 text-center space-y-2">
            <p className="text-xs text-ink-muted-light dark:text-ink-muted-dark">
              {displayCallsSource.length > 0
                ? translateUi("በገቡት ፍለጋ የተገኘ የጥሪ ማስታወቂያ የለም።")
                : translateUi("እስካሁን ይፋ የወጣ የጥሪ ማስታወቂያ የለም።")}
            </p>
            {callSearch && (
              <button
                type="button"
                onClick={() => setCallSearch('')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-brand-primary dark:text-brand-primary-light hover:underline cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" />
                <span>{translateUi("ፍለጋን አጽዳ")}</span>
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {filteredCalls.map((call) => (
              <article
                key={call.id}
                className="flex flex-col justify-between rounded-[var(--radius-card)] border border-brand-gold/40 dark:border-brand-gold/30 bg-surface-card-light dark:bg-surface-card-dark p-5 shadow-[var(--shadow-card)] space-y-3"
              >
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-brand-accent dark:text-brand-gold">
                      {call.callTypeAm}
                    </span>
                    <div className="flex items-center gap-2">
                      {isSupervisor && (
                        <span
                          className={`text-[11px] font-semibold ${
                            call.publishedToPublic
                              ? "text-emerald-700 dark:text-emerald-400"
                              : "text-amber-700 dark:text-amber-400"
                          }`}
                        >
                          {call.publishedToPublic ? translateUi("✓ ይፋ") : translateUi("ረቂቅ")}
                        </span>
                      )}
                      <span className="font-mono-tabular text-ink-muted-light dark:text-ink-muted-dark">
                        {call.publishedDate}
                      </span>
                    </div>
                  </div>
                  <h3 className="font-display text-base font-bold text-ink-light dark:text-ink-dark">
                    {call.titleAm}
                  </h3>
                  <p className="text-xs leading-relaxed text-ink-muted-light dark:text-ink-muted-dark">
                    {call.detailsAm}
                  </p>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-light dark:text-slate-200 pt-1">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5 text-brand-primary" />
                      <span className="font-mono-tabular">
                        {call.eventDate} · {call.eventTimeAm}
                      </span>
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5 text-brand-rose" />
                      <span>{call.locationAm}</span>
                    </span>
                  </div>
                  <p className="text-[11px] text-ink-muted-light dark:text-ink-muted-dark">
                    {translateUi("ተጠሪዎች፦")} {call.targetAudienceAm} {translateUi("· የወጣው በ፦")} {call.issuedBy}
                  </p>
                </div>

                {isSupervisor && (
                  <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 dark:border-slate-800 pt-3">
                    <button
                      type="button"
                      onClick={() =>
                        void toggleCallPublic(call.id, !call.publishedToPublic)
                      }
                      className="inline-flex items-center gap-1 rounded border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-[11px] font-semibold text-ink-light dark:text-ink-dark hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <Globe className="h-3 w-3 text-brand-primary" />
                      <span>
                        {call.publishedToPublic ? translateUi("ከሕዝብ አንሳ") : translateUi("ለሕዝብ አውጣ")}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void deleteCallAnnouncement(call.id)}
                      className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 cursor-pointer"
                      aria-label={translateUi("ሰርዝ")}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Public Document PDF Viewer */}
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

      {/* Article Reader Modal */}
      {selectedPost && (
        <div
          className="phone-sheet fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setSelectedPost(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-[var(--radius-card)] border border-slate-200 dark:border-slate-800 bg-surface-card-light dark:bg-surface-card-dark shadow-2xl"
          >
            <div className="h-1 w-full bg-gradient-to-r from-brand-gold via-brand-primary to-brand-rose shrink-0" />
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-5 py-4">
              <div className="text-xs text-ink-muted-light dark:text-ink-muted-dark">
                <span className="font-semibold text-brand-primary dark:text-brand-primary-light">
                  {selectedPost.category}
                </span>{' '}
                ·{' '}
                <span className="font-mono-tabular">
                  {selectedPost.publishedDate}
                </span>{' '}
                · {selectedPost.authorName}
              </div>
              <button
                type="button"
                onClick={() => setSelectedPost(null)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label={translateUi("ዝጋ")}
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="overflow-y-auto p-6 space-y-4">
              {selectedPost.imageUrl && !failedImages[selectedPost.id] && (
                <div className="overflow-hidden rounded-lg border border-slate-200 dark:border-slate-800 aspect-video bg-slate-100 dark:bg-slate-950">
                  <img
                    src={selectedPost.imageUrl}
                    alt={selectedPost.titleAm}
                    className="h-full w-full object-cover"
                  />
                </div>
              )}
              <h2 className="font-display text-xl font-bold text-ink-light dark:text-ink-dark">
                {selectedPost.titleAm}
              </h2>
              <p className="text-sm font-medium text-ink-muted-light dark:text-slate-300 leading-relaxed">
                {selectedPost.summaryAm}
              </p>
              <div className="border-t border-slate-200 dark:border-slate-800 pt-4 text-sm leading-relaxed text-ink-light dark:text-slate-200 whitespace-pre-line">
                {selectedPost.contentAm}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Upload News Modal */}
      {newsModalOpen && (
        <div
          className="phone-sheet fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setNewsModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg overflow-hidden rounded-[var(--radius-card)] border border-slate-200 dark:border-slate-800 bg-surface-card-light dark:bg-surface-card-dark shadow-2xl"
          >
            <div className="h-1 w-full bg-gradient-to-r from-brand-gold via-brand-primary to-brand-rose" />
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-5 py-4">
              <h3 className="font-display text-base font-bold text-ink-light dark:text-ink-dark">
                {translateUi("አዲስ ዜና መልቀቂያ")}
              </h3>
              <button
                type="button"
                onClick={() => setNewsModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label={translateUi("ዝጋ")}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => void handleCreateNews(e)}
              className="p-5 space-y-4 max-h-[80vh] overflow-y-auto"
            >
              {newsErr && (
                <div className="rounded-[var(--radius-control)] border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
                  {newsErr}
                </div>
              )}
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                  {translateUi("ርዕስ")}
                </label>
                <input
                  type="text"
                  required
                  value={titleAm}
                  onChange={(e) => setTitleAm(e.target.value)}
                  placeholder={translateUi("የዜናው ወይም የሥራው ርዕስ...")}
                  className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-ink-light dark:text-ink-dark focus:border-brand-primary focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                  {translateUi("ምድብ")}
                </label>
                <select
                  value={category}
                  onChange={(e) =>
                    setCategory(e.target.value as HibretNewsCategory)
                  }
                  className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-ink-light dark:text-ink-dark focus:border-brand-primary focus:outline-none"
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
                <textarea
                  rows={2}
                  required
                  value={summaryAm}
                  onChange={(e) => setSummaryAm(e.target.value)}
                  className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-ink-light dark:text-ink-dark focus:border-brand-primary focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                  {translateUi("ሙሉ ዝርዝር")}
                </label>
                <textarea
                  rows={3}
                  value={contentAm}
                  onChange={(e) => setContentAm(e.target.value)}
                  className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-ink-light dark:text-ink-dark focus:border-brand-primary focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                  {translateUi("ፎቶ ከመሣሪያዎ ይምረጡ (አማራጭ)")}
                </label>
                <label className="flex items-center justify-center gap-2 rounded-[var(--radius-control)] border border-dashed border-slate-300 dark:border-slate-700 px-3 py-2.5 text-xs font-medium text-ink-muted-light dark:text-ink-muted-dark hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer">
                  <Upload className="h-4 w-4 text-brand-primary" />
                  <span>{newsImageName || 'የምስል ፋይል ምረጥ'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      const f = e.target.files?.[0] || null;
                      setNewsImageFile(f);
                      setNewsImageName(f?.name || '');
                    }}
                    className="hidden"
                  />
                </label>
              </div>

              {isSupervisor && (
                <label className="flex items-center gap-2 text-xs font-semibold text-ink-light dark:text-ink-dark cursor-pointer">
                  <input
                    type="checkbox"
                    checked={publishNewsToPublic}
                    onChange={(e) => setPublishNewsToPublic(e.target.checked)}
                  />
                  <span>{translateUi("ወዲያውኑ በጋራ ገጽ ላይ ለሕዝብ ይፋ አድርግ")}</span>
                </label>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setNewsModalOpen(false)}
                  className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-ink-light dark:text-ink-dark cursor-pointer"
                >
                  {translateUi("ይቅር")}
                </button>
                <button
                  type="submit"
                  disabled={submittingNews}
                  className="rounded-[var(--radius-control)] bg-brand-primary px-4 py-2 text-xs font-semibold text-white hover:bg-brand-primary-hover disabled:opacity-60 cursor-pointer"
                >
                  {submittingNews ? translateUi("በመላክ ላይ...") : translateUi("ዜናውን አስቀምጥ")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create Call Announcement Modal */}
      {callModalOpen && (
        <div
          className="phone-sheet fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setCallModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg overflow-hidden rounded-[var(--radius-card)] border border-slate-200 dark:border-slate-800 bg-surface-card-light dark:bg-surface-card-dark shadow-2xl"
          >
            <div className="h-1 w-full bg-gradient-to-r from-brand-gold via-brand-primary to-brand-rose" />
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-5 py-4">
              <h3 className="font-display text-base font-bold text-ink-light dark:text-ink-dark">
                {translateUi("አዲስ የጥሪ ማስታወቂያ ማውጫ")}
              </h3>
              <button
                type="button"
                onClick={() => setCallModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label={translateUi("ዝጋ")}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => void handleCreateCall(e)}
              className="p-5 space-y-3.5 max-h-[80vh] overflow-y-auto"
            >
              {callErr && (
                <div className="rounded-[var(--radius-control)] border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
                  {callErr}
                </div>
              )}
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                  {translateUi("የጥሪው ርዕስ")}
                </label>
                <input
                  type="text"
                  required
                  value={callTitleAm}
                  onChange={(e) => setCallTitleAm(e.target.value)}
                  placeholder={translateUi("ለምሳሌ፦ የወረዳ 12 ጽናት ሕብረት ጠቅላላ ጉባኤ ጥሪ")}
                  className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-ink-light dark:text-ink-dark"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                    {translateUi("የጥሪው ዓይነት")}
                  </label>
                  <input
                    type="text"
                    value={callTypeAm}
                    onChange={(e) => setCallTypeAm(e.target.value)}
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
                    value={callDate}
                    onChange={(e) => setCallDate(e.target.value)}
                    className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-ink-light dark:text-ink-dark"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                    {translateUi("ሰዓት")}
                  </label>
                  <input
                    type="text"
                    required
                    value={callTimeAm}
                    onChange={(e) => setCallTimeAm(e.target.value)}
                    className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-ink-light dark:text-ink-dark"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                    {translateUi("ቦታ")}
                  </label>
                  <input
                    type="text"
                    required
                    value={callLocationAm}
                    onChange={(e) => setCallLocationAm(e.target.value)}
                    className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-ink-light dark:text-ink-dark"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                  {translateUi("ተጠሪዎች (የሚመለከታቸው)")}
                </label>
                <input
                  type="text"
                  required
                  value={callTargetAm}
                  onChange={(e) => setCallTargetAm(e.target.value)}
                  className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-ink-light dark:text-ink-dark"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                  {translateUi("ዝርዝር መልዕክት")}
                </label>
                <textarea
                  rows={2}
                  value={callDetailsAm}
                  onChange={(e) => setCallDetailsAm(e.target.value)}
                  className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-ink-light dark:text-ink-dark"
                />
              </div>

              {isSupervisor && (
                <label className="flex items-center gap-2 text-xs font-semibold text-ink-light dark:text-ink-dark cursor-pointer">
                  <input
                    type="checkbox"
                    checked={publishCallToPublic}
                    onChange={(e) => setPublishCallToPublic(e.target.checked)}
                  />
                  <span>{translateUi("ወዲያውኑ በጋራ ገጽ ላይ ለሕዝብ ይፋ አድርግ")}</span>
                </label>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCallModalOpen(false)}
                  className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-ink-light dark:text-ink-dark cursor-pointer"
                >
                  {translateUi("ይቅር")}
                </button>
                <button
                  type="submit"
                  disabled={submittingCall}
                  className="rounded-[var(--radius-control)] bg-brand-primary px-4 py-2 text-xs font-semibold text-white hover:bg-brand-primary-hover disabled:opacity-60 cursor-pointer"
                >
                  {submittingCall ? translateUi("በመላክ ላይ...") : translateUi("ጥሪውን አስቀምጥ")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
