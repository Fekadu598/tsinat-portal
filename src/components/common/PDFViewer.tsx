import { useI18n } from '../../i18n/I18nContext';
import React, { useMemo, useState } from 'react';
import { CheckCircle2, Download, ExternalLink, FileText, X } from 'lucide-react';
import {
  buildAuthorizedFileUrl,
  downloadAuthorizedFile,
} from '../../services/apiClient';
import { isSafeDocumentUrl } from '../../utils/pdfGenerator';

interface PDFViewerProps {
  isOpen: boolean;
  titleAm: string;
  docCode: string;
  summaryAm: string;
  fileUrl?: string;
  fileName?: string;
  submittedBy: string;
  submittedDate: string;
  status: 'PENDING' | 'APPROVED';
  onClose: () => void;
}

function isMobileViewport(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(pointer: coarse)').matches ||
    window.innerWidth < 768
  );
}

export const PDFViewer: React.FC<PDFViewerProps> = ({
  isOpen,
  titleAm,
  docCode,
  summaryAm,
  fileUrl,
  fileName,
  submittedBy,
  submittedDate,
  status,
  onClose,
}) => {
  const { t: translateUi } = useI18n();
  const [showInlineMobile, setShowInlineMobile] = useState<boolean>(false);

  const rawUrl = useMemo(
    () => (fileUrl && isSafeDocumentUrl(fileUrl) ? fileUrl.trim() : ''),
    [fileUrl]
  );

  // Direct same-origin/API URL with short-lived query token: works in iOS Safari,
  // Android Chrome, native PDF apps and desktop PDF plugins without needing an
  // Authorization header (which mobile viewers cannot attach to navigation).
  const directUrl = useMemo(
    () =>
      rawUrl.startsWith('/api/files/') ? buildAuthorizedFileUrl(rawUrl) : rawUrl,
    [rawUrl]
  );

  if (!isOpen) return null;

  const downloadName = fileName || `${docCode.replace(/\//g, '_')}.pdf`;
  const isMobile = isMobileViewport();
  const showIframe = Boolean(directUrl) && (!isMobile || showInlineMobile);

  const handleDownload = async () => {
    if (!rawUrl) return;
    const ok = await downloadAuthorizedFile(rawUrl, downloadName);
    if (!ok && directUrl) {
      window.open(directUrl, '_blank', 'noopener,noreferrer');
    }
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
        className="flex h-[92vh] sm:h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-[var(--radius-card)] border border-slate-200 dark:border-slate-800 bg-surface-card-light dark:bg-surface-card-dark text-ink-light dark:text-ink-dark shadow-2xl"
      >
        <div className="h-1 w-full bg-gradient-to-r from-brand-gold via-brand-primary to-brand-rose shrink-0" />
        <div className="flex items-start justify-between gap-2 border-b border-slate-200 dark:border-slate-800 px-4 py-3.5 sm:gap-4 sm:px-5 sm:py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-ink-muted-light dark:text-ink-muted-dark">
              <span className="font-mono-tabular font-semibold text-brand-primary dark:text-brand-primary-light">
                {docCode}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular">{submittedDate}</span>
              <span aria-hidden="true">·</span>
              <span>{submittedBy}</span>
              <span aria-hidden="true">·</span>
              <span
                className={`inline-flex items-center gap-1 font-semibold ${
                  status === 'APPROVED'
                    ? "text-emerald-700 dark:text-emerald-400"
                    : "text-brand-accent dark:text-brand-gold"
                }`}
              >
                {status === 'APPROVED' && <CheckCircle2 className="h-3.5 w-3.5" />}
                <span>{status === 'APPROVED' ? translateUi("የጸደቀ") : translateUi("በመጠባበቅ ላይ")}</span>
              </span>
            </div>
            <h3 className="mt-1 font-display text-base sm:text-lg font-bold text-ink-light dark:text-ink-dark truncate">
              {titleAm}
            </h3>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 cursor-pointer"
            aria-label={translateUi("ዝጋ")}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="border-b border-slate-200 dark:border-slate-800 bg-surface-light dark:bg-slate-950/60 px-5 py-3 text-xs leading-relaxed text-ink-muted-light dark:text-ink-muted-dark">
          {summaryAm}
        </div>

        <div className="flex-1 overflow-hidden bg-slate-100 dark:bg-slate-950 p-2 sm:p-4">
          {showIframe ? (
            <iframe
              src={directUrl}
              title={titleAm}
              className="h-full w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white"
            />
          ) : (
            <div className="flex h-full flex-col items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 bg-surface-card-light dark:bg-surface-card-dark p-6 text-center">
              <FileText className="h-12 w-12 text-brand-primary dark:text-brand-primary-light mb-3" />
              <p className="text-sm font-semibold text-ink-light dark:text-ink-dark">
                {titleAm}
              </p>
              <p className="mt-2 max-w-md text-xs leading-relaxed text-ink-muted-light dark:text-ink-muted-dark">
                {directUrl
                  ? translateUi("ሰነዱን ለማንበብ በስልክዎ የሰነድ መመልከቻ ውስጥ ይክፈቱ ወይም ያውርዱ።")
                  : loadErrorFallback(summaryAm)}
              </p>
              {directUrl && (
                <div className="mt-5 flex w-full max-w-xs flex-col gap-2.5">
                  <a
                    href={directUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[var(--radius-control)] bg-brand-primary px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-primary-hover"
                  >
                    <ExternalLink className="h-4 w-4" />
                    <span>{translateUi("ሰነዱን ክፈት / አንብብ")}</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => void handleDownload()}
                    className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 px-4 py-2.5 text-sm font-semibold text-ink-light dark:text-ink-dark hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Download className="h-4 w-4" />
                    <span>{translateUi("ሰነዱን አውርድ")}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowInlineMobile(true)}
                    className="text-xs font-medium text-brand-primary hover:underline cursor-pointer"
                  >
                    {translateUi("በገጽ ውስጥ ለማየት ሞክር")}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 dark:border-slate-800 px-4 py-3 sm:gap-3 sm:px-5 sm:py-3.5">
          <span className="text-xs text-ink-muted-light dark:text-ink-muted-dark">
            {translateUi("ወረዳ 12 ብልጽግና ፓርቲ ቅርንጫፍ ጽሕፈት ቤት · «ጽናት ሕብረት» የሰነድ ማህደር")}
          </span>

          <div className="flex flex-wrap items-center gap-2">
            {directUrl && (
              <a
                href={directUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-semibold text-ink-light dark:text-ink-dark hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <ExternalLink className="h-4 w-4" />
                <span>{translateUi("በአዲስ ትር ክፈት")}</span>
              </a>
            )}
            <button
              type="button"
              onClick={() => void handleDownload()}
              disabled={!directUrl}
              className="inline-flex items-center gap-2 rounded-[var(--radius-control)] bg-brand-primary px-4 py-2 text-xs font-semibold text-white hover:bg-brand-primary-hover whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              <Download className="h-4 w-4" />
              <span>{translateUi("ሰነዱን አውርድ")}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

function loadErrorFallback(summaryAm: string): string {
  return summaryAm || 'የሰነዱ ፋይል አልተገኘም።';
}
