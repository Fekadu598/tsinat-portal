import { useI18n } from '../../i18n/I18nContext';
import React, { useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';

export const OfflineIndicator: React.FC = () => {
  const { t: translateUi } = useI18n();
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed inset-x-3 z-50 flex max-w-md items-center gap-2 rounded-[var(--radius-control)] border border-brand-gold/40 bg-brand-accent px-3.5 py-2 text-xs font-semibold text-white shadow-lg sm:inset-x-auto sm:left-4"
      style={{ bottom: 'var(--toast-bottom)' }}
    >
      <WifiOff className="h-3.5 w-3.5 shrink-0" />
      <span>{translateUi("ከመስመር ውጭ ሁኔታ — በመሣሪያዎ የተቀመጠ መረጃ ጥቅም ላይ ውሏል።")}</span>
    </div>
  );
};
