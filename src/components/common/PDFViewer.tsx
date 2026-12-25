import { useI18n } from '../../i18n/I18nContext';
import React, { useEffect, useState } from 'react';
import { CheckCircle2, Download, FileText, Loader2, X } from 'lucide-react';
import { fetchAuthorizedFileBlobUrl } from '../../services/apiClient';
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
  const [resolvedUrl, setResolvedUrl] = useState<string>('');
  const [loadingFile, setLoadingFile] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string>('');

  useEffect(() => {
    if (!isOpen) return;
    const raw = fileUrl && isSafeDocumentUrl(fileUrl) ? fileUrl : '';
    if (!raw) {
      setResolvedUrl('');
      setLoadingFile(false);
      setLoadError('');
      return;
    }

    if (!raw.startsWith('/api/files/')) {
      setResolvedUrl(raw);
      setLoadingFile(false);
      setLoadError('');
      return;
    }

    let cancelled = false;
    let createdObjectUrl = '';
    setLoadingFile(true);
    setLoadError('');

    fetchAuthorizedFileBlobUrl(raw)
      .then((blobUrl) => {
        if (cancelled) {
          if (blobUrl.startsWith('blob:')) URL.revokeObjectURL(blobUrl);
          return;
        }
        createdObjectUrl = blobUrl;
        setResolvedUrl(blobUrl);
      })
      .catch(() => {
        if (!cancelled) {
          setResolvedUrl('');
          setLoadError('የሰነዱን ፋይል ከአገልጋዩ መክፈት አልተቻለም።');
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingFile(false);
      });

    return () => {
      cancelled = true;
      if (createdObjectUrl.startsWith('blob:')) {
        URL.revokeObjectURL(createdObjectUrl);
      }
    };
  }, [isOpen, fileUrl]);

  if (!isOpen) return null;

  const handleDownload = async () => {
    if (resolvedUrl) {
      const anchor = document.createElement('a');
      anchor.href = resolvedUrl;
      anchor.download = fileName || `${docCode.replace(/\//g, '_')}.pdf`;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      return;
    }

    const raw = fileUrl && isSafeDocumentUrl(fileUrl) ? fileUrl : '';
    if (raw.startsWith('/api/files/')) {
      try {
        const blobUrl = await fetchAuthorizedFileBlobUrl(raw);
        const anchor = document.createElement('a');
        anchor.href = blobUrl;
        anchor.download = fileName || `${docCode.replace(/\//g, '_')}.pdf`;
        document.body.appendChild(anchor);
        anchor.click();
        document.body.removeChild(anchor);
        setTimeout(() => {
          if (blobUrl.startsWith('blob:')) URL.revokeObjectURL(blobUrl);
        }, 2000);
        return;
      } catch {
        // fallback to text summary download
      }
    }

    const textContent = `${titleAm}\nመለያ ቁጥር፦ ${docCode}\nቀን፦ ${submittedDate}\nአቅራቢ፦ ${submittedBy}\n\n${summaryAm}`;
    const blob = new Blob(['\uFEFF' + textContent], {
      type: 'text/plain;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${docCode.replace(/\//g, '_')}.txt`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-[var(--radius-card)] border border-slate-200 dark:border-slate-800 bg-surface-card-light dark:bg-surface-card-dark text-ink-light dark:text-ink-dark shadow-2xl"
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

        <div className="flex-1 overflow-hidden bg-slate-100 dark:bg-slate-950 p-3 sm:p-4">
          {loadingFile ? (
            <div className="flex h-full flex-col items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 bg-surface-card-light dark:bg-surface-card-dark p-6 text-center">
              <Loader2 className="h-8 w-8 animate-spin text-brand-primary mb-3" />
              <p className="text-xs font-semibold text-ink-muted-light dark:text-ink-muted-dark">
                {translateUi("ሰነዱ በመከፈት ላይ ነው...")}
              </p>
            </div>
          ) : resolvedUrl ? (
            <iframe
              src={resolvedUrl}
              title={titleAm}
              className="h-full w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white"
            />
          ) : (
            <div className="flex h-full flex-col items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 bg-surface-card-light dark:bg-surface-card-dark p-6 text-center">
              <FileText className="h-10 w-10 text-brand-primary dark:text-brand-primary-light mb-3" />
              <p className="text-sm font-semibold text-ink-light dark:text-ink-dark">
                {titleAm}
              </p>
              <p className="mt-2 max-w-lg text-xs leading-relaxed text-ink-muted-light dark:text-ink-muted-dark">
                {loadError || summaryAm}
              </p>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 dark:border-slate-800 px-4 py-3 sm:gap-3 sm:px-5 sm:py-3.5">
          <span className="text-xs text-ink-muted-light dark:text-ink-muted-dark">
            {translateUi("ወረዳ 12 ብልጽግና ፓርቲ ቅርንጫፍ ጽሕፈት ቤት · «ጽናት ሕብረት» የሰነድ ማህደር")}
          </span>

          <button
            type="button"
            onClick={() => void handleDownload()}
            className="inline-flex items-center gap-2 rounded-[var(--radius-control)] bg-brand-primary px-4 py-2 text-xs font-semibold text-white hover:bg-brand-primary-hover whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="h-4 w-4" />
            <span>{translateUi("ሰነዱን አውርድ")}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
