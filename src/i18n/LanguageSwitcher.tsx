import React, { useEffect, useId, useState } from 'react';
import { useI18n } from './I18nContext';
import type { I18nLanguage } from './dictionary';

const LANGUAGE_OPTIONS: Array<{ id: I18nLanguage; label: string; short: string }> = [
  { id: 'am', label: 'አማርኛ', short: 'am' },
  { id: 'om', label: 'ኦሮምኛ (Afaan Oromoo)', short: 'om' },
  { id: 'en', label: 'English', short: 'en' },
];

interface LanguageSwitcherProps {
  compact?: boolean;
  className?: string;
}

export const LanguageSwitcher: React.FC<LanguageSwitcherProps> = ({
  compact = false,
  className = '',
}) => {
  const { language, setLanguage, t } = useI18n();
  const [expanded, setExpanded] = useState(false);
  const panelId = useId();

  const current =
    LANGUAGE_OPTIONS.find((option) => option.id === language) ?? LANGUAGE_OPTIONS[0];

  useEffect(() => {
    setExpanded(false);
  }, [language]);

  const selectLanguage = (next: I18nLanguage) => {
    setLanguage(next);
    setExpanded(false);
  };

  return (
    <div
      data-i18n-no="true"
      className={`relative ${className}`}
      style={{ lineHeight: 1.65 }}
    >
      <button
        type="button"
        onClick={() => setExpanded((open) => !open)}
        aria-expanded={expanded}
        aria-controls={panelId}
        aria-label={`${t('ቋንቋ')} — ${t(current.label)}`}
        className={`flex min-h-[44px] w-full items-center justify-between gap-3 rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-left text-ink-light dark:text-ink-dark shadow-sm transition-colors hover:border-brand-primary/50 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary ${
          compact ? 'px-2.5 py-2' : 'px-3.5 py-2.5'
        }`}
      >
        <span className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <span className="shrink-0 text-[11px] font-semibold uppercase tracking-wide text-brand-primary dark:text-brand-primary-light">
            {t('ቋንቋ')}
          </span>
          <span className="min-w-0 whitespace-normal break-words text-[13px] font-bold sm:text-sm">
            {t(current.label)}
          </span>
        </span>
        <span aria-hidden="true" className="shrink-0 text-xs font-bold text-slate-500">
          {expanded ? '▲' : '▼'}
        </span>
      </button>

      {expanded && (
        <div
          id={panelId}
          className="absolute left-0 top-full z-50 mt-1 w-full min-w-[13rem] max-w-[16rem] rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-surface-card-light dark:bg-surface-card-dark p-1.5 shadow-xl"
          style={{ lineHeight: 1.65 }}
        >
          {LANGUAGE_OPTIONS.map((option) => {
            const active = language === option.id;
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => selectLanguage(option.id)}
                aria-pressed={active}
                className={`flex min-h-[44px] w-full items-center justify-between gap-2 rounded-[var(--radius-control)] px-3 py-2 text-left text-[13px] font-semibold whitespace-normal break-words transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary ${
                  active
                    ? 'bg-brand-primary text-white'
                    : 'text-ink-light dark:text-ink-dark hover:bg-brand-primary-soft/50 dark:hover:bg-slate-800'
                }`}
              >
                <span className="min-w-0 whitespace-normal break-words">
                  {t(option.label)}{' '}
                  <span className={active ? 'text-white/80' : 'text-slate-500'}>
                    ({option.short})
                  </span>
                </span>
                {active && <span aria-hidden="true">✓</span>}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
