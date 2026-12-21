import { TRANSLATIONS, type I18nLanguage } from './dictionary';

const TOKEN_SPLIT = /(\s+|[\p{P}\p{S}]+)/u;
const HAS_LETTER = /\p{L}/u;

function nonEmpty(value: string | undefined): string | undefined {
  return value && value.trim() ? value : undefined;
}

/**
 * Translate any UI text using the centralized dictionary.
 * Exact matches are preferred; unknown composite strings fall back to
 * token-by-token lookup so no view remains stuck in a single language.
 * Missing or empty entries fall back to am/en values so raw keys and blank
 * labels never reach the screen.
 */
export function translateText(text: string, language: I18nLanguage): string {
  if (!text) return text;

  const trimmed = text.trim();
  if (!trimmed) return text;

  const exact =
    nonEmpty(TRANSLATIONS[language][trimmed]) ??
    nonEmpty(TRANSLATIONS.am[trimmed]) ??
    nonEmpty(TRANSLATIONS.en[trimmed]);
  if (exact !== undefined) return text.replace(trimmed, exact);

  let changed = false;
  const translated = text.split(TOKEN_SPLIT).map((token) => {
    if (!token || /^\s+$/.test(token) || !HAS_LETTER.test(token)) return token;
    const lookup = (key: string) =>
      nonEmpty(TRANSLATIONS[language][key]) ??
      nonEmpty(TRANSLATIONS.am[key]) ??
      nonEmpty(TRANSLATIONS.en[key]);
    const hit =
      lookup(token) ??
      lookup(token.toLocaleLowerCase()) ??
      lookup(token.toLocaleUpperCase());
    if (hit !== undefined) {
      changed = true;
      return hit;
    }
    return token;
  });

  return changed ? translated.join('') : text;
}
