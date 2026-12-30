import { useI18n } from '../../i18n/I18nContext';
import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import {
  FEEDBACK_EVENT,
  type FeedbackDetail,
  type FeedbackTone,
} from '../../utils/feedback';

interface ToastItem extends FeedbackDetail {
  id: string;
}

const TONE_STYLES: Record<
  FeedbackTone,
  { shell: string; icon: React.ReactNode }
> = {
  success: {
    shell:
      'border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/95 dark:text-emerald-100',
    icon: <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />,
  },
  error: {
    shell:
      'border-red-300 bg-red-50 text-red-900 dark:border-red-900 dark:bg-red-950/95 dark:text-red-100',
    icon: <AlertCircle className="h-5 w-5 shrink-0 text-red-600 dark:text-red-400" />,
  },
  info: {
    shell:
      'border-brand-primary/30 bg-brand-primary-soft text-brand-primary dark:border-brand-primary/40 dark:bg-slate-900 dark:text-brand-primary-light',
    icon: <Info className="h-5 w-5 shrink-0" />,
  },
};

const AUTO_DISMISS_MS = 4200;

export const FeedbackToast: React.FC = () => {
  const { t: translateUi } = useI18n();
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    const handleFeedback = (event: Event) => {
      const detail = (event as CustomEvent<FeedbackDetail>).detail;
      if (!detail?.text) return;

      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-2), { ...detail, id }]);

      const timer = window.setTimeout(() => {
        setToasts((prev) => prev.filter((toast) => toast.id !== id));
      }, AUTO_DISMISS_MS);
      timersRef.current.push(timer);
    };

    window.addEventListener(FEEDBACK_EVENT, handleFeedback);
    return () => {
      window.removeEventListener(FEEDBACK_EVENT, handleFeedback);
      timersRef.current.forEach((timer) => window.clearTimeout(timer));
      timersRef.current = [];
    };
  }, []);

  if (toasts.length === 0) return null;

  return (
    <div
      className="pointer-events-none fixed inset-x-0 z-[70] flex flex-col items-center gap-2 px-4 sm:inset-x-auto sm:right-6 sm:items-end no-print"
      style={{ bottom: 'var(--toast-bottom)' }}
      role="status"
      aria-live="polite"
    >
      {toasts.map((toast) => {
        const tone = TONE_STYLES[toast.tone];
        return (
          <div
            key={toast.id}
            className={`pointer-events-auto flex w-full max-w-md items-start gap-3 rounded-[var(--radius-control)] border px-4 py-3 shadow-[0_12px_32px_-12px_rgb(15_23_42_/_0.35)] ${tone.shell}`}
          >
            <span className="mt-0.5">{tone.icon}</span>
            <p className="flex-1 text-sm font-medium leading-relaxed">
              {translateUi(toast.text)}
            </p>
            <button
              type="button"
              onClick={() =>
                setToasts((prev) => prev.filter((item) => item.id !== toast.id))
              }
              className="tap-target -mr-2 -mt-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md opacity-70 transition-opacity hover:opacity-100 cursor-pointer"
              aria-label={translateUi("ማሳወቂያውን ዝጋ")}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
