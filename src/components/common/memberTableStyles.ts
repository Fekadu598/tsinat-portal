/**
 * Shared styling for every member roster table in the portal.
 * Mirrors the Family Members ("የቤተሰብ አባላት ዝርዝር") table so all member
 * lists stay identical on phone-first horizontal scroll and desktop viewports.
 */

export const memberTableScrollClass =
  'max-h-[65vh] overflow-x-auto overflow-y-auto rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-800';

// Keep smooth touch scrolling on iOS/Android inside the table container only.
export const memberTableScrollStyle = {
  WebkitOverflowScrolling: 'touch',
} as const;

export const memberTableClass = 'w-full text-left text-sm';

export const memberTableHeadClass =
  'sticky top-0 z-10 bg-surface-light dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 text-ink-muted-light dark:text-ink-muted-dark';

export const memberTableHeadNumClass =
  'sticky left-0 z-30 w-[52px] bg-surface-light dark:bg-slate-900 px-3 py-3 font-semibold whitespace-nowrap border-r border-slate-200 dark:border-slate-800 shadow-[2px_0_4px_-2px_rgba(15,23,42,0.14)]';

export const memberTableHeadCellClass =
  'px-3 py-3 font-semibold whitespace-nowrap border-r border-slate-200/70 dark:border-slate-800';

export const memberTableBodyClass =
  'divide-y divide-slate-200/80 dark:divide-slate-800';

export const memberTableNumCellClass =
  'sticky left-0 z-10 w-[52px] px-3 py-3 font-mono-tabular text-ink-muted-light dark:text-ink-muted-dark whitespace-nowrap border-r border-slate-200/70 dark:border-slate-800 shadow-[2px_0_4px_-2px_rgba(15,23,42,0.10)]';

export const memberTableCellClass =
  'px-3 py-3 text-ink-light dark:text-ink-dark whitespace-nowrap border-r border-slate-200/70 dark:border-slate-800';

export const memberTableCellMutedClass =
  'px-3 py-3 font-mono-tabular text-ink-muted-light dark:text-ink-muted-dark whitespace-nowrap border-r border-slate-200/70 dark:border-slate-800';

export const memberTableActionCellClass =
  'px-3 py-3 text-right whitespace-nowrap';

export const memberTableEditButtonClass =
  'inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-surface-light dark:bg-slate-900/70 px-2.5 text-xs font-semibold text-brand-primary dark:text-brand-primary-light hover:bg-brand-primary-soft dark:hover:bg-slate-800 cursor-pointer';

export const memberTableDeleteButtonClass =
  'inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-lg border border-red-200 dark:border-red-900/60 bg-surface-light dark:bg-slate-900/70 px-2.5 text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer';

export function memberRowBg(index: number, highlighted = false): string {
  if (highlighted) return 'bg-brand-primary-soft/35 dark:bg-brand-primary/15';
  return index % 2 === 1
    ? 'bg-slate-50/70 dark:bg-slate-800/30'
    : 'bg-surface-card-light dark:bg-surface-card-dark';
}

export function memberStickyCellBg(
  index: number,
  highlighted = false
): string {
  return `${memberRowBg(index, highlighted)} group-hover:bg-slate-100/80 dark:group-hover:bg-slate-800/60`;
}
