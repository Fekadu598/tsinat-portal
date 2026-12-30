import { useI18n } from '../i18n/I18nContext';
import React, { useEffect, useMemo, useState } from 'react';
import {
  Camera,
  Film,
  Image as ImageIcon,
  LogIn,
  Play,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { fetchAuthorizedFileBlobUrl } from '../services/apiClient';
import { notifySuccess } from '../utils/feedback';
import type {
  ExperienceMediaCategory,
  ExperienceMediaItem,
} from '../types';

interface ExperiencePageProps {
  onOpenAuth: () => void;
}

const TYPE_FILTERS: Array<{ id: 'ALL' | 'photo' | 'video'; label: string }> = [
  { id: 'ALL', label: 'ሁሉም' },
  { id: 'photo', label: 'ፎቶዎች' },
  { id: 'video', label: 'ቪዲዮዎች' },
];

const CATEGORIES: Array<'ALL' | ExperienceMediaCategory> = [
  'ALL',
  'በጎ አድራጎት',
  'ኮንፈረንሶች',
  'የቤተሰብ ውይይት',
  'አረንጓዴ አሻራ',
];

function useAuthorizedMediaUrl(rawUrl: string): {
  src: string;
  failed: boolean;
} {
  const [src, setSrc] = useState<string>(() =>
    rawUrl.startsWith('/api/files/') ? '' : rawUrl
  );
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!rawUrl.startsWith('/api/files/')) {
      setSrc(rawUrl);
      setFailed(false);
      return;
    }

    let cancelled = false;
    let objectUrl = '';
    setFailed(false);

    fetchAuthorizedFileBlobUrl(rawUrl)
      .then((url) => {
        if (cancelled) {
          if (url.startsWith('blob:')) URL.revokeObjectURL(url);
          return;
        }
        objectUrl = url;
        setSrc(url);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });

    return () => {
      cancelled = true;
      if (objectUrl.startsWith('blob:')) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [rawUrl]);

  return { src, failed };
}

const MediaThumbnail: React.FC<{
  item: ExperienceMediaItem;
}> = ({ item }) => {
  const { src, failed } = useAuthorizedMediaUrl(item.url);

  if (item.mediaType === 'video') {
    return (
      <div className="relative h-full w-full">
        {src && !failed ? (
          <video
            src={src}
            className="h-full w-full object-cover"
            muted
            playsInline
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-slate-900">
            <Film className="h-7 w-7 text-brand-gold" />
          </div>
        )}
        <div className="absolute inset-0 flex items-center justify-center bg-black/35">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-brand-primary text-white shadow-lg">
            <Play className="h-5 w-5 ml-0.5" />
          </span>
        </div>
      </div>
    );
  }

  if (src && !failed) {
    return (
      <img
        src={src}
        alt={item.titleAm}
        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
      />
    );
  }

  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-brand-primary-soft to-brand-accent-soft dark:from-slate-900 dark:to-slate-950 p-4 text-center">
      <Camera className="h-7 w-7 text-brand-primary" />
      <span className="text-xs font-medium text-ink-muted-light dark:text-ink-muted-dark">
        {item.titleAm}
      </span>
    </div>
  );
};

const LightboxPlayer: React.FC<{ item: ExperienceMediaItem }> = ({ item }) => {
  const { t: translateUi } = useI18n();
  const { src } = useAuthorizedMediaUrl(item.url);
  if (!src) {
    return (
      <p className="py-12 text-xs text-slate-400">{translateUi("ፋይሉ በመጫን ላይ ነው...")}</p>
    );
  }
  return item.mediaType === 'video' ? (
    <video
      src={src}
      controls
      autoPlay
      className="max-h-[68vh] w-full rounded"
    />
  ) : (
    <img
      src={src}
      alt={item.titleAm}
      className="max-h-[68vh] w-auto max-w-full rounded object-contain"
    />
  );
};

export const ExperiencePage: React.FC<ExperiencePageProps> = ({
  onOpenAuth,
}) => {
  const { t: translateUi } = useI18n();
  const {
    currentAccount,
    isSupervisor,
    experienceMedia,
    uploadFileToServer,
    addExperienceMedia,
    deleteExperienceMedia,
  } = useApp();

  const [typeFilter, setTypeFilter] = useState<'ALL' | 'photo' | 'video'>('ALL');
  const [catFilter, setCatFilter] = useState<'ALL' | ExperienceMediaCategory>(
    'ALL'
  );
  const [search, setSearch] = useState('');
  const [lightboxItem, setLightboxItem] = useState<ExperienceMediaItem | null>(
    null
  );

  // Upload Modal
  const [uploadOpen, setUploadOpen] = useState(false);
  const [titleAm, setTitleAm] = useState('');
  const [mediaType, setMediaType] = useState<'photo' | 'video'>('photo');
  const [category, setCategory] =
    useState<ExperienceMediaCategory>('በጎ አድራጎት');
  const [captionAm, setCaptionAm] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [fileName, setFileName] = useState('');
  const [fileError, setFileError] = useState('');
  const [uploading, setUploading] = useState(false);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return experienceMedia.filter((item) => {
      if (typeFilter !== 'ALL' && item.mediaType !== typeFilter) return false;
      if (catFilter !== 'ALL' && item.category !== catFilter) return false;
      if (q) {
        return (
          item.titleAm.toLowerCase().includes(q) ||
          item.captionAm.toLowerCase().includes(q) ||
          item.authorName.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [experienceMedia, typeFilter, catFilter, search]);

  const handleMediaFile = (file?: File) => {
    if (!file) return;
    setFileError('');

    if (file.type.startsWith('image/')) {
      setMediaType('photo');
      setSelectedFile(file);
      setFileName(file.name);
      return;
    }

    if (file.type.startsWith('video/')) {
      if (file.size > 9.5 * 1024 * 1024) {
        setFileError('የቪዲዮ ፋይሉ መጠን ከ9.5 ሜጋባይት መብለጥ የለበትም።');
        return;
      }
      setMediaType('video');
      setSelectedFile(file);
      setFileName(file.name);
      return;
    }

    setFileError('እባክዎ ትክክለኛ የፎቶ ወይም የቪዲዮ ፋይል ይምረጡ።');
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentAccount || !titleAm.trim()) return;
    if (!selectedFile) {
      setFileError('እባክዎ የሚጫነውን ፎቶ ወይም ቪዲዮ ይምረጡ።');
      return;
    }
    setUploading(true);
    setFileError('');
    try {
      const uploaded = await uploadFileToServer(selectedFile);
      await addExperienceMedia({
        titleAm: titleAm.trim(),
        mediaType,
        category,
        captionAm: captionAm.trim() || titleAm.trim(),
        url: uploaded.url,
      });

      notifySuccess(
        mediaType === 'photo'
          ? translateUi("ፎቶው በተሳካ ሁኔታ ተጭኗል።")
          : translateUi("ቪዲዮው በተሳካ ሁኔታ ተጭኗል።")
      );
      setTitleAm('');
      setCaptionAm('');
      setSelectedFile(null);
      setFileName('');
      setFileError('');
      setUploadOpen(false);
    } catch (err) {
      setFileError(
        err instanceof Error ? err.message : translateUi("ፋይሉን መጫን አልተቻለም።")
      );
    } finally {
      setUploading(false);
    }
  };

  const photoCount = experienceMedia.filter(
    (m) => m.mediaType === 'photo'
  ).length;
  const videoCount = experienceMedia.filter(
    (m) => m.mediaType === 'video'
  ).length;

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200 dark:border-slate-800 pb-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-ink-light dark:text-ink-dark">
            {translateUi("የተሞክሮ ማዕከል — ፎቶዎች እና ቪዲዮዎች")}
          </h1>
          <p className="mt-0.5 text-xs text-ink-muted-light dark:text-ink-muted-dark font-mono-tabular">
            {photoCount} {translateUi("ፎቶዎች ·")} {videoCount} {translateUi("ቪዲዮዎች — በጎ አድራጎት፣ ኮንፈረንሶች፣ የቤተሰብ ውይይት እና አረንጓዴ አሻራ")}
          </p>
        </div>

        {currentAccount ? (
          <button
            type="button"
            onClick={() => {
              setFileError('');
              setUploadOpen(true);
            }}
            className="inline-flex items-center gap-2 self-start rounded-[var(--radius-control)] bg-brand-primary px-4 py-2 text-xs font-semibold text-white hover:bg-brand-primary-hover transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>{translateUi("ፎቶ ወይም ቪዲዮ ጫን")}</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onOpenAuth}
            className="inline-flex items-center gap-2 self-start rounded-[var(--radius-control)] border border-brand-primary/30 bg-brand-primary-soft dark:bg-brand-primary/20 px-4 py-2 text-xs font-semibold text-brand-primary dark:text-brand-primary-light hover:bg-brand-primary/15 cursor-pointer whitespace-nowrap shrink-0"
          >
            <LogIn className="h-4 w-4" />
            <span>{translateUi("ለመጫን ይግቡ")}</span>
          </button>
        )}
      </div>

      {/* Filters & Search */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <div
            className="flex flex-wrap gap-1 rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-800 bg-surface-card-light dark:bg-surface-card-dark p-1"
            role="tablist"
          >
            {TYPE_FILTERS.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={typeFilter === t.id}
                onClick={() => setTypeFilter(t.id)}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  typeFilter === t.id
                    ? "bg-brand-primary text-white"
                    : "text-ink-muted-light dark:text-ink-muted-dark hover:text-ink-light dark:hover:text-ink-dark"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div
            className="flex flex-wrap gap-1 rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-800 bg-surface-card-light dark:bg-surface-card-dark p-1"
            role="tablist"
          >
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                role="tab"
                aria-selected={catFilter === cat}
                onClick={() => setCatFilter(cat)}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  catFilter === cat
                    ? "bg-brand-accent text-white"
                    : "text-ink-muted-light dark:text-ink-muted-dark hover:text-ink-light dark:hover:text-ink-dark"
                }`}
              >
                {cat === 'ALL' ? translateUi("ሁሉም ምድቦች") : cat}
              </button>
            ))}
          </div>
        </div>

        <div className="relative w-full lg:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={translateUi("ተሞክሮ ወይም ፎቶ ፈልግ...")}
            className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-surface-card-light dark:bg-surface-card-dark py-2 pl-9 pr-3 text-xs text-ink-light dark:text-ink-dark focus:border-brand-primary focus:outline-none"
          />
        </div>
      </div>

      {/* Gallery Grid */}
      {filteredItems.length === 0 ? (
        <div className="rounded-[var(--radius-card)] border border-slate-200 dark:border-slate-800 bg-surface-card-light dark:bg-surface-card-dark p-12 text-center text-xs text-ink-muted-light dark:text-ink-muted-dark">
          {translateUi("እስካሁን የተቀመጠ ፎቶ ወይም ቪዲዮ የለም።")}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {filteredItems.map((item) => (
            <article
              key={item.id}
              className="flex flex-col justify-between overflow-hidden rounded-[var(--radius-card)] border border-slate-200 dark:border-slate-800 bg-surface-card-light dark:bg-surface-card-dark shadow-[var(--shadow-card)] group"
            >
              <div>
                <button
                  type="button"
                  onClick={() => setLightboxItem(item)}
                  className="relative block w-full aspect-[16/10] overflow-hidden bg-slate-100 dark:bg-slate-950 text-left cursor-pointer"
                >
                  <MediaThumbnail item={item} />

                  <span className="absolute top-2.5 left-2.5 inline-flex items-center gap-1 rounded-md bg-slate-950/75 px-2 py-1 text-[11px] font-semibold text-white">
                    {item.mediaType === 'video' ? (
                      <>
                        <Film className="h-3 w-3 text-brand-gold" />
                        <span>{translateUi("ቪዲዮ")}</span>
                      </>
                    ) : (
                      <>
                        <ImageIcon className="h-3 w-3 text-brand-gold" />
                        <span>{translateUi("ፎቶ")}</span>
                      </>
                    )}
                  </span>
                </button>

                <div className="p-4 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs text-ink-muted-light dark:text-ink-muted-dark">
                    <span className="font-semibold text-brand-primary dark:text-brand-primary-light">
                      {item.category}
                    </span>
                    <span className="font-mono-tabular">{item.date}</span>
                  </div>
                  <h2 className="font-display text-sm font-bold leading-snug text-ink-light dark:text-ink-dark">
                    {item.titleAm}
                  </h2>
                  <p className="text-xs leading-relaxed text-ink-muted-light dark:text-ink-muted-dark line-clamp-2">
                    {item.captionAm}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 dark:border-slate-800 px-4 py-2.5 text-xs">
                <span className="min-w-0 flex-1 text-ink-muted-light dark:text-ink-muted-dark">
                  {item.authorName}
                </span>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {isSupervisor && (
                    <button
                      type="button"
                      onClick={() => void deleteExperienceMedia(item.id)}
                      className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 cursor-pointer"
                      aria-label={translateUi("ሰርዝ")}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setLightboxItem(item)}
                    className="font-semibold text-brand-primary dark:text-brand-primary-light hover:underline cursor-pointer"
                  >
                    {translateUi("በሙሉ ገጽ እይ")}
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Full-Screen Lightbox Viewer */}
      {lightboxItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/90 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setLightboxItem(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-[var(--radius-card)] border border-slate-800 bg-slate-950 text-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
              <div className="min-w-0">
                <p className="truncate font-display text-sm font-bold">
                  {lightboxItem.titleAm}
                </p>
                <p className="text-[11px] text-slate-400">
                  {lightboxItem.category} ·{' '}
                  <span className="font-mono-tabular">{lightboxItem.date}</span>{' '}
                  · {lightboxItem.authorName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLightboxItem(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
                aria-label={translateUi("ዝጋ")}
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex flex-1 items-center justify-center overflow-hidden bg-black p-2 sm:p-4">
              <LightboxPlayer item={lightboxItem} />
            </div>

            <div className="border-t border-slate-800 px-5 py-3 text-xs text-slate-300">
              {lightboxItem.captionAm}
            </div>
          </div>
        </div>
      )}

      {/* Upload Media Modal */}
      {uploadOpen && (
        <div
          className="phone-sheet fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setUploadOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg overflow-hidden rounded-[var(--radius-card)] border border-slate-200 dark:border-slate-800 bg-surface-card-light dark:bg-surface-card-dark shadow-2xl"
          >
            <div className="h-1 w-full bg-gradient-to-r from-brand-gold via-brand-primary to-brand-rose" />
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-5 py-4">
              <h3 className="font-display text-base font-bold text-ink-light dark:text-ink-dark">
                {translateUi("ወደ ተሞክሮ ማዕከል ፎቶ ወይም ቪዲዮ መጫኛ")}
              </h3>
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
              {fileError && (
                <div
                  role="alert"
                  className="rounded-[var(--radius-control)] border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-xs font-semibold text-red-700 dark:text-red-300"
                >
                  {fileError}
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
                  placeholder={translateUi("የተሞክሮው ወይም የኩነቱ ርዕስ...")}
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
                    setCategory(e.target.value as ExperienceMediaCategory)
                  }
                  className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-ink-light dark:text-ink-dark focus:border-brand-primary focus:outline-none"
                >
                  <option value="በጎ አድራጎት">{translateUi("በጎ አድራጎት")}</option>
                  <option value="ኮንፈረንሶች">{translateUi("ኮንፈረንሶች")}</option>
                  <option value="የቤተሰብ ውይይት">{translateUi("የቤተሰብ ውይይት")}</option>
                  <option value="አረንጓዴ አሻራ">{translateUi("አረንጓዴ አሻራ")}</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                  {translateUi("ማብራሪያ")}
                </label>
                <textarea
                  rows={2}
                  value={captionAm}
                  onChange={(e) => setCaptionAm(e.target.value)}
                  placeholder={translateUi("ስለ ፎቶው ወይም ቪዲዮው አጭር መግለጫ...")}
                  className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-ink-light dark:text-ink-dark focus:border-brand-primary focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                  {translateUi("ፎቶ ወይም ቪዲዮ ከመሣሪያዎ ይምረጡ")}
                </label>
                <label className="flex min-w-0 items-center justify-center gap-2 rounded-[var(--radius-control)] border border-dashed border-slate-300 dark:border-slate-700 px-3 py-3 text-center text-xs font-medium text-ink-muted-light dark:text-ink-muted-dark hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer">
                  <Upload className="h-4 w-4 shrink-0 text-brand-primary" />
                  <span className="min-w-0 break-all">{fileName || 'የምስል ወይም የቪዲዮ ፋይል ምረጥ'}</span>
                  <input
                    type="file"
                    accept="image/*,video/*"
                    onChange={(e) => handleMediaFile(e.target.files?.[0])}
                    className="hidden"
                  />
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setUploadOpen(false)}
                  className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-ink-light dark:text-ink-dark cursor-pointer"
                >
                  {translateUi("ይቅር")}
                </button>
                <button
                  type="submit"
                  disabled={uploading}
                  className="rounded-[var(--radius-control)] bg-brand-primary px-4 py-2 text-xs font-semibold text-white hover:bg-brand-primary-hover disabled:opacity-60 cursor-pointer"
                >
                  {uploading ? translateUi("በመጫን ላይ...") : translateUi("ወደ ማዕከል ጫን")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
