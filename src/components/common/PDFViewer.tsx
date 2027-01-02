import { useI18n } from '../../i18n/I18nContext';
import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  FileText,
  Loader2,
  RotateCw,
  X,
} from 'lucide-react';
import {
  buildAuthorizedFileUrl,
  downloadAuthorizedFile,
  fetchAuthorizedFileBlob,
} from '../../services/apiClient';
import { isSafeDocumentUrl } from '../../utils/pdfGenerator';

interface PDFViewerProps {
  isOpen: boolean;
  titleAm: string;
  docCode: string;
  summaryAm: string;
  fileUrl?: string;
  fileName?: string;
  fileMimeType?: string;
  submittedBy: string;
  submittedDate: string;
  status: 'PENDING' | 'APPROVED';
  onClose: () => void;
}

type DocumentKind = 'pdf' | 'image' | 'text' | 'word' | 'other';

function isMobileViewport(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(pointer: coarse)').matches ||
    window.innerWidth < 768
  );
}

function detectDocumentKind(
  fileUrl: string,
  fileName: string,
  fileMimeType?: string
): { kind: DocumentKind; mime: string } {
  const mime = (fileMimeType || '').split(';')[0].trim().toLowerCase();
  const probe = `${fileName || ''} ${fileUrl || ''}`.toLowerCase().split(/[?#]/)[0];
  const nameExt = (fileName || '').toLowerCase().match(/\.[a-z0-9]{1,8}$/)?.[0] || '';
  const urlExt = (fileUrl || '').split(/[?#]/)[0].toLowerCase().match(/\.[a-z0-9]{1,8}$/)?.[0] || '';
  const ext = nameExt || urlExt;

  if (
    mime === 'application/msword' ||
    mime.includes('wordprocessingml') ||
    ext === '.doc' ||
    ext === '.docx' ||
    probe.startsWith('data:application/msword')
  ) {
    return {
      kind: 'word',
      mime: ext === '.doc' ? 'application/msword' : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    };
  }
  if (mime.startsWith('image/') || ['.png', '.jpg', '.jpeg', '.webp', '.gif'].includes(ext)) {
    return { kind: 'image', mime: mime || 'image/jpeg' };
  }
  if (
    mime === 'text/plain' ||
    mime === 'text/csv' ||
    ext === '.txt' ||
    ext === '.csv' ||
    probe.startsWith('data:text/plain')
  ) {
    return { kind: 'text', mime: mime || 'text/plain' };
  }
  if (
    mime === 'application/pdf' ||
    ext === '.pdf' ||
    (fileUrl || '').trim().startsWith('data:application/pdf')
  ) {
    return { kind: 'pdf', mime: 'application/pdf' };
  }
  return { kind: 'other', mime: mime || 'application/octet-stream' };
}

export const PDFViewer: React.FC<PDFViewerProps> = ({
  isOpen,
  titleAm,
  docCode,
  summaryAm,
  fileUrl,
  fileName,
  fileMimeType,
  submittedBy,
  submittedDate,
  status,
  onClose,
}) => {
  const { t: translateUi } = useI18n();
  const [isMobile, setIsMobile] = useState<boolean>(() => isMobileViewport());
  const [showInlinePdf, setShowInlinePdf] = useState<boolean>(() => !isMobileViewport());
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [textContent, setTextContent] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string>('');
  const [retryNonce, setRetryNonce] = useState<number>(0);

  const rawUrl = useMemo(
    () => (fileUrl && isSafeDocumentUrl(fileUrl) ? fileUrl.trim() : ''),
    [fileUrl]
  );

  const { kind, mime } = useMemo(
    () => detectDocumentKind(rawUrl, fileName || '', fileMimeType),
    [rawUrl, fileName, fileMimeType]
  );

  // Direct URL for native new-tab viewing / download (works with iOS Safari and
  // Android Chrome native viewers that cannot attach Authorization headers).
  const directUrl = useMemo(
    () => (rawUrl.startsWith('/api/files/') ? buildAuthorizedFileUrl(rawUrl) : rawUrl),
    [rawUrl]
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onResize = () => {
      const mobile = isMobileViewport();
      setIsMobile(mobile);
    };
    window.addEventListener('resize', onResize, { passive: true });
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    setShowInlinePdf(!isMobileViewport());
  }, [isOpen, rawUrl]);

  // Fetch once through an authenticated Blob and render via a local object URL.
  // This avoids broken iframes, avoids X-Frame-Options/CSP sandbox blocks and
  // dedupes/caches bytes in memory for instant repeat opens.
  useEffect(() => {
    if (!isOpen || !rawUrl) {
      setPreviewUrl('');
      setTextContent(null);
      setLoading(false);
      setLoadError('');
      return;
    }

    if (kind === 'word' || kind === 'other') {
      setPreviewUrl('');
      setTextContent(null);
      setLoading(false);
      setLoadError('');
      return;
    }

    // Direct renderable URLs (blob:, data:, public https image/pdf) need no fetch.
    if (
      rawUrl.startsWith('blob:') ||
      (rawUrl.startsWith('data:') && kind !== 'text') ||
      (!rawUrl.startsWith('/api/files/') && kind !== 'text')
    ) {
      setPreviewUrl(rawUrl);
      setTextContent(null);
      setLoading(false);
      setLoadError('');
      return;
    }

    let active = true;
    let createdObjectUrl = '';
    setLoading(true);
    setLoadError('');
    setPreviewUrl('');
    setTextContent(null);

    fetchAuthorizedFileBlob(rawUrl)
      .then(async (blob) => {
        if (!active) return;
        if (kind === 'text') {
          const text = await blob.text();
          if (!active) return;
          setTextContent(text);
        } else {
          const typedBlob =
            blob.type === mime ? blob : new Blob([blob], { type: mime });
          createdObjectUrl = URL.createObjectURL(typedBlob);
          if (!active) {
            URL.revokeObjectURL(createdObjectUrl);
            createdObjectUrl = '';
            return;
          }
          setPreviewUrl(createdObjectUrl);
        }
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setLoading(false);
        setLoadError(
          err instanceof Error && err.message
            ? err.message
            : translateUi('ሰነዱን መክፈት አልተቻለም። እባክዎ ይደገም ይሞክሩ ወይም ያውርዱ።')
        );
      });

    return () => {
      active = false;
      if (createdObjectUrl) URL.revokeObjectURL(createdObjectUrl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, rawUrl, kind, mime, retryNonce]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const downloadName =
    fileName ||
    `${(docCode || 'document').replace(/\//g, '_')}${
      kind === 'word'
        ? mime === 'application/msword' ? '.doc' : '.docx'
        : kind === 'text'
          ? '.txt'
          : kind === 'image'
            ? '.png'
            : '.pdf'
    }`;

  const handleDownload = async () => {
    if (!rawUrl) return;
    const ok = await downloadAuthorizedFile(rawUrl, downloadName);
    if (!ok && directUrl) {
      window.open(directUrl, '_blank', 'noopener,noreferrer');
    }
  };

  if (!isOpen) return null;

  const kindLabel =
    kind === 'pdf'
      ? 'PDF'
      : kind === 'word'
        ? mime === 'application/msword'
          ? 'Word (.doc)'
          : 'Word (.docx)'
        : kind === 'image'
          ? translateUi('ምስል')
          : kind === 'text'
            ? translateUi('ጽሑፍ')
            : translateUi('ፋይል');

  const openInNewTabHref =
    kind === 'pdf' && previewUrl.startsWith('blob:') && !isMobile
      ? previewUrl
      : directUrl || previewUrl;

  const renderBody = () => {
    if (!rawUrl) {
      return (
        <div className="flex h-full flex-col items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 bg-surface-card-light dark:bg-surface-card-dark p-6 text-center">
          <FileText className="h-12 w-12 text-brand-primary dark:text-brand-primary-light mb-3" />
          <p className="text-sm font-semibold text-ink-light dark:text-ink-dark">
            {titleAm}
          </p>
          <p className="mt-2 max-w-md text-xs leading-relaxed text-ink-muted-light dark:text-ink-muted-dark whitespace-pre-wrap break-words">
            {summaryAm || translateUi('የሰነዱ ፋይል አልተሰናደደም። ከላይ ያለውን ማጠቃለያ እና ማስታወሻ ያንብቡ።')}
          </p>
        </div>
      );
    }

    // Word documents & unknown binary types: never mount a dead iframe.
    if (kind === 'word' || kind === 'other') {
      return (
        <div className="flex h-full flex-col items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 bg-surface-card-light dark:bg-surface-card-dark p-5 sm:p-8 text-center overflow-y-auto">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-brand-primary/10 text-brand-primary mb-4">
            <FileText className="h-9 w-9" />
          </div>
          <span className="rounded-full bg-brand-primary/10 px-3 py-1 text-[11px] font-semibold text-brand-primary dark:text-brand-primary-light">
            {kindLabel}
          </span>
          <p className="mt-3 max-w-lg text-base font-semibold text-ink-light dark:text-ink-dark break-words leading-snug">
            {fileName || titleAm}
          </p>
          <p className="mt-2 max-w-md text-xs leading-relaxed text-ink-muted-light dark:text-ink-muted-dark">
            {kind === 'word'
              ? translateUi('የWord ሰነዶች በስልክዎ ወይም በኮምፒውተርዎ Word/WPS/LibreOffice መተግበሪያ ይከፈታሉ። ከታች ያለውን ቁልፍ በመጫን ያውርዱ ወይም በቀጥታ ይክፈቱ።')
              : translateUi('ይህን የፋይል አይነት በቀጥታ ማውረድ ወይም በመተግበሪያ ክፈት ይችላሉ።')}
          </p>
          {summaryAm && (
            <p className="mt-3 max-w-lg rounded-lg bg-slate-100 dark:bg-slate-800/60 px-3 py-2 text-xs leading-relaxed text-ink-light dark:text-ink-dark whitespace-pre-wrap break-words">
              {summaryAm}
            </p>
          )}
          <div className="mt-5 flex w-full max-w-xs flex-col gap-2.5">
            <button
              type="button"
              onClick={() => void handleDownload()}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[var(--radius-control)] bg-brand-primary px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-primary-hover cursor-pointer"
            >
              <Download className="h-4 w-4" />
              <span>{translateUi('ሰነዱን አውርድ')}</span>
            </button>
            {openInNewTabHref && (
              <a
                href={openInNewTabHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 px-4 py-2.5 text-xs font-semibold text-ink-light dark:text-ink-dark hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <ExternalLink className="h-4 w-4" />
                <span>{translateUi('በአዲስ ትር ክፈት')}</span>
              </a>
            )}
          </div>
        </div>
      );
    }

    if (loading && !previewUrl && textContent === null) {
      return (
        <div className="flex h-full flex-col items-center justify-center gap-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-surface-card-light dark:bg-surface-card-dark p-6 text-center">
          <Loader2 className="h-8 w-8 animate-spin text-brand-primary" />
          <p className="text-xs font-medium text-ink-muted-light dark:text-ink-muted-dark">
            {translateUi('ሰነዱ እየተከፈተ ነው...')}
          </p>
          {directUrl && (
            <a
              href={directUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 inline-flex min-h-[40px] items-center gap-2 rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-semibold text-brand-primary hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>{translateUi('በቀጥታ ክፈት')}</span>
            </a>
          )}
        </div>
      );
    }

    if (loadError && !previewUrl && textContent === null) {
      return (
        <div className="flex h-full flex-col items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 bg-surface-card-light dark:bg-surface-card-dark p-6 text-center">
          <FileText className="h-10 w-10 text-rose-500 mb-3" />
          <p className="text-sm font-semibold text-ink-light dark:text-ink-dark">
            {translateUi('ሰነዱን በውስጡ ማሳየት አልተቻለም')}
          </p>
          <p className="mt-2 max-w-md text-xs leading-relaxed text-ink-muted-light dark:text-ink-muted-dark break-words">
            {loadError}
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => setRetryNonce((n) => n + 1)}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-[var(--radius-control)] bg-brand-primary px-4 py-2 text-xs font-semibold text-white hover:bg-brand-primary-hover cursor-pointer"
            >
              <RotateCw className="h-3.5 w-3.5" />
              <span>{translateUi('ድጋሚ ሞክር')}</span>
            </button>
            {directUrl && (
              <a
                href={directUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[42px] items-center gap-2 rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold text-ink-light dark:text-ink-dark hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>{translateUi('ሰነዱን ክፈት / አንብብ')}</span>
              </a>
            )}
            <button
              type="button"
              onClick={() => void handleDownload()}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold text-ink-light dark:text-ink-dark hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{translateUi('ሰነዱን አውርድ')}</span>
            </button>
          </div>
        </div>
      );
    }

    if (kind === 'text') {
      return (
        <div className="h-full overflow-auto rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-6">
          <pre
            dir="auto"
            className="font-sans text-sm sm:text-base text-ink-light dark:text-ink-dark whitespace-pre-wrap break-words leading-loose"
            style={{ fontFamily: "'Noto Sans Ethiopic', 'Nyala', 'Abyssinica SIL', system-ui, sans-serif" }}
          >
            {textContent ?? ''}
          </pre>
        </div>
      );
    }

    if (kind === 'image') {
      return (
        <div className="flex h-full min-h-0 items-center justify-center overflow-auto rounded-lg bg-slate-100 dark:bg-slate-950 p-2">
          {previewUrl ? (
            <img
              src={previewUrl}
              alt={titleAm}
              className="max-h-full max-w-full object-contain rounded-md shadow-sm"
            />
          ) : null}
        </div>
      );
    }

    // PDF: clean action view on mobile by default (native viewers are faster and
    // never trap scroll), inline blob iframe on desktop or on demand.
    if (!showInlinePdf || !previewUrl) {
      return (
        <div className="flex h-full flex-col items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 bg-surface-card-light dark:bg-surface-card-dark p-5 text-center overflow-y-auto">
          <FileText className="h-12 w-12 text-brand-primary dark:text-brand-primary-light mb-3" />
          <p className="text-sm font-semibold text-ink-light dark:text-ink-dark break-words max-w-md">
            {titleAm}
          </p>
          <p className="mt-2 max-w-md text-xs leading-relaxed text-ink-muted-light dark:text-ink-muted-dark">
            {translateUi('ሰነዱን ለማንበብ በስልክዎ ዋና የPDF መመልከቻ ይክፈቱ ወይም በገጽ ውስጥ ይመልከቱ።')}
          </p>
          <div className="mt-5 flex w-full max-w-xs flex-col gap-2.5">
            {directUrl && (
              <a
                href={directUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[var(--radius-control)] bg-brand-primary px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-primary-hover"
              >
                <ExternalLink className="h-4 w-4" />
                <span>{translateUi('ሰነዱን ክፈት / አንብብ')}</span>
              </a>
            )}
            <button
              type="button"
              onClick={() => void handleDownload()}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 px-4 py-2.5 text-sm font-semibold text-ink-light dark:text-ink-dark hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Download className="h-4 w-4" />
              <span>{translateUi('ሰነዱን አውርድ')}</span>
            </button>
            {previewUrl && (
              <button
                type="button"
                onClick={() => setShowInlinePdf(true)}
                className="min-h-[40px] text-xs font-medium text-brand-primary hover:underline cursor-pointer"
              >
                {translateUi('በገጽ ውስጥ አሳይ')}
              </button>
            )}
          </div>
        </div>
      );
    }

    return (
      <div className="relative h-full w-full min-h-[45vh] overflow-hidden rounded-lg border border-slate-200 dark:border-slate-800 bg-white">
        <iframe
          src={previewUrl}
          title={titleAm}
          className="h-full w-full border-0 bg-white"
          allow="fullscreen"
        />
      </div>
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex h-[94dvh] sm:h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-[var(--radius-card)] border border-slate-200 dark:border-slate-800 bg-surface-card-light dark:bg-surface-card-dark text-ink-light dark:text-ink-dark shadow-2xl"
      >
        <div className="h-1 w-full bg-gradient-to-r from-brand-gold via-brand-primary to-brand-rose shrink-0" />
        <div className="flex shrink-0 items-start justify-between gap-2 border-b border-slate-200 dark:border-slate-800 px-4 py-3 sm:gap-4 sm:px-5 sm:py-3.5">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-muted-light dark:text-ink-muted-dark">
              <span className="font-mono-tabular font-semibold text-brand-primary dark:text-brand-primary-light break-all">
                {docCode}
              </span>
              <span aria-hidden="true">·</span>
              <span className="rounded bg-brand-primary/10 px-1.5 py-0.5 text-[10px] font-semibold text-brand-primary dark:text-brand-primary-light">
                {kindLabel}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular">{submittedDate}</span>
              <span aria-hidden="true">·</span>
              <span className="break-words">{submittedBy}</span>
              <span aria-hidden="true">·</span>
              <span
                className={`inline-flex items-center gap-1 font-semibold ${
                  status === 'APPROVED'
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-brand-accent dark:text-brand-gold'
                }`}
              >
                {status === 'APPROVED' && <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />}
                <span>{status === 'APPROVED' ? translateUi('የጸደቀ') : translateUi('በመጠባበቅ ላይ')}</span>
              </span>
            </div>
            <h3 className="mt-1 font-display text-base sm:text-lg font-bold leading-snug text-ink-light dark:text-ink-dark break-words">
              {titleAm}
            </h3>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="shrink-0 rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 cursor-pointer"
            aria-label={translateUi('ዝጋ')}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {summaryAm && (
          <div className="max-h-28 shrink-0 overflow-y-auto border-b border-slate-200 dark:border-slate-800 bg-surface-light dark:bg-slate-950/60 px-4 py-2.5 text-xs leading-relaxed text-ink-muted-light dark:text-ink-muted-dark sm:px-5 whitespace-pre-wrap break-words">
            {summaryAm}
          </div>
        )}

        <div className="min-h-0 flex-1 overflow-hidden bg-slate-100 dark:bg-slate-950 p-2 sm:p-4">
          {renderBody()}
        </div>

        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-slate-200 dark:border-slate-800 px-4 py-2.5 sm:gap-3 sm:px-5 sm:py-3">
          <span className="hidden sm:inline text-xs text-ink-muted-light dark:text-ink-muted-dark">
            {translateUi('ወረዳ 12 ብልጽግና ፓርቲ ቅርንጫፍ ጽሕፈት ቤት · «ጽናት ሕብረት» የሰነድ ማህደር')}
          </span>

          <div className="flex w-full sm:w-auto flex-wrap items-center justify-end gap-2">
            {directUrl && (
              <a
                href={openInNewTabHref || directUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[40px] flex-1 sm:flex-initial items-center justify-center gap-1.5 rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-semibold text-ink-light dark:text-ink-dark hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <ExternalLink className="h-4 w-4" />
                <span>{translateUi('በአዲስ ትር ክፈት')}</span>
              </a>
            )}
            <button
              type="button"
              onClick={() => void handleDownload()}
              disabled={!rawUrl}
              className="inline-flex min-h-[40px] flex-1 sm:flex-initial items-center justify-center gap-2 rounded-[var(--radius-control)] bg-brand-primary px-4 py-2 text-xs font-semibold text-white hover:bg-brand-primary-hover whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              <Download className="h-4 w-4" />
              <span>{translateUi('ሰነዱን አውርድ')}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
