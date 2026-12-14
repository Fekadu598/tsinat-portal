import React, { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  compact = false,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={`inline-flex items-center justify-center gap-2 rounded-[var(--radius-control)] bg-brand-primary text-white hover:bg-brand-primary-hover transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
          compact ? 'px-2.5 py-1.5 text-xs font-semibold' : 'w-full px-3 py-2 text-xs font-semibold'
        }`}
      >
        <Download className="h-3.5 w-3.5 shrink-0" />
        <span>መተግበሪያውን ጫን</span>
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setShowGuideModal(true)}
        className={`inline-flex items-center justify-center gap-2 rounded-[var(--radius-control)] border border-brand-primary/30 bg-brand-primary-soft dark:bg-brand-primary/20 text-brand-primary dark:text-brand-primary-light hover:bg-brand-primary/15 dark:hover:bg-brand-primary/30 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
          compact ? 'px-2.5 py-1.5 text-xs font-semibold' : 'w-full px-3 py-2 text-xs font-semibold'
        }`}
      >
        <Smartphone className="h-3.5 w-3.5 shrink-0" />
        <span>ወደ ስልክ ጫን</span>
      </button>

      {showGuideModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setShowGuideModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md overflow-hidden rounded-[var(--radius-card)] border border-slate-200 dark:border-slate-800 bg-surface-card-light dark:bg-surface-card-dark shadow-2xl"
          >
            <div className="h-1 w-full bg-gradient-to-r from-brand-gold via-brand-primary to-brand-rose" />
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-5 py-4">
              <h3 className="font-display text-sm font-bold text-ink-light dark:text-ink-dark">
                መተግበሪያውን ወደ መነሻ ማያ ገጽ መጨመሪያ
              </h3>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label="ዝጋ"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs leading-relaxed text-ink-muted-light dark:text-ink-muted-dark">
              {isIOS ? (
                <div className="space-y-2">
                  <p className="font-semibold text-ink-light dark:text-ink-dark">
                    ለአይፎን እና አይፓድ ተጠቃሚዎች፦
                  </p>
                  <p>1. በታችኛው የአሳሽ አሞሌ ላይ ያለውን የማጋሪያ ምልክት ይንኩ።</p>
                  <p>2. ወደ ታች በማንሸራተት «ወደ መነሻ ማያ ገጽ ጨምር» የሚለውን ይምረጡ።</p>
                </div>
              ) : (
                <div className="space-y-2">
                  <p className="font-semibold text-ink-light dark:text-ink-dark">
                    ለአንድሮይድ እና ኮምፒውተር አሳሾች፦
                  </p>
                  <p>1. በአሳሹ የላይኛው ቀኝ ጥግ ያለውን ባለ 3 ነጥብ ሜኑ ይክፈቱ።</p>
                  <p>2. «መተግበሪያ ጫን» ወይም «ወደ መነሻ ማያ ገጽ ጨምር» የሚለውን ይንኩ።</p>
                </div>
              )}
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="mt-2 w-full rounded-[var(--radius-control)] bg-brand-primary py-2.5 text-xs font-semibold text-white hover:bg-brand-primary-hover transition-colors cursor-pointer"
              >
                ገብቶኛል
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
