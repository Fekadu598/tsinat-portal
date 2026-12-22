export const INSTITUTIONAL_BRANCH_AM =
  'ወረዳ 12 ብልጽግና ፓርቲ ቅርንጫፍ ጽሕፈት ቤት';

export const INSTITUTIONAL_SUBTITLE_AM =
  'አዲስ አበባ · አቃቂ ቃሊቲ ክፍለ ከተማ · ወረዳ 12 ብልጽግና ፓርቲ ቅርንጫፍ ጽሕፈት ቤት';

const ethiopianDateFormatter = (() => {
  try {
    return new Intl.DateTimeFormat('am-ET-u-ca-ethiopic', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      timeZone: 'UTC',
    });
  } catch {
    // Older browsers may not include the Ethiopic calendar in Intl.
    return null;
  }
})();

/** Convert a stored Gregorian ISO date (YYYY-MM-DD) to an Ethiopian calendar date. */
export function toEthiopianDateIso(isoDate?: string | null): string | null {
  if (!isoDate) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate);
  if (!match || !ethiopianDateFormatter) return null;
  const date = new Date(
    Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
  );
  if (Number.isNaN(date.getTime())) return null;

  const parts = ethiopianDateFormatter.formatToParts(date);
  const year = parts.find((p) => p.type === 'year')?.value;
  const month = parts.find((p) => p.type === 'month')?.value;
  const day = parts.find((p) => p.type === 'day')?.value;
  if (!year || !month || !day) return null;
  return `${year}-${month}-${day}`;
}

/** Show both the stored Gregorian date and the real Ethiopian calendar date. */
export function formatRegistrationDate(isoDate?: string | null): string {
  const gregorian = isoDate ?? '';
  const ethiopian = toEthiopianDateIso(isoDate);
  return ethiopian ? `${gregorian} / ${ethiopian} ዓ.ም.` : gregorian;
}

const birrNumberFormatter = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** Format a Birr amount with thousands separators and two decimal places. */
export function formatBirrAmount(value: number | string | undefined): string {
  const num = Number(value) || 0;
  return birrNumberFormatter.format(num);
}

/** Format a Birr amount with the Amharic currency unit. */
export function formatBirr(value: number | string | undefined): string {
  return `${formatBirrAmount(value)} ብር`;
}

/**
 * Prefix an Amharic noun phrase with "የ" without producing a doubled "የየ..."
 * when the phrase already begins with "የ" (e.g. "የበኩር ልጅ ቤተሰብ", "የፖለቲካ ሥራዎች ዘርፍ").
 */
export function withYePrefix(phrase: string): string {
  const clean = phrase.trim();
  if (!clean) return '';
  return clean.startsWith('የ') ? clean : `የ${clean}`;
}
