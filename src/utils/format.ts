export const INSTITUTIONAL_BRANCH_AM =
  'ወረዳ 12 ብልጽግና ፓርቲ ቅርንጫፍ ጽሕፈት ቤት';

export const INSTITUTIONAL_SUBTITLE_AM =
  'አዲስ አበባ · አቃቂ ቃሊቲ ክፍለ ከተማ · ወረዳ 12 ብልጽግና ፓርቲ ቅርንጫፍ ጽሕፈት ቤት';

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
