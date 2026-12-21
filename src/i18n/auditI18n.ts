import fs from 'node:fs';
import path from 'node:path';
import {
  assertI18nParity,
  I18N_KEYS,
  TRANSLATIONS,
  type I18nLanguage,
} from './dictionary';

const ETHIOPIC = /[\u1200-\u137F]/;
const SKIP_NAMES = new Set([
  'dictionary.ts',
  'verifyParity.ts',
  'auditI18n.ts',
  'realUnionRoster.ts',
  'form4MasterRows.ts',
]);
const SKIP_PATTERNS = [
  /^https?:\/\//,
  /^data:/,
  /^\/assets\//,
  /^\.\//,
  /^var\(/,
  /^rgb\(/,
  /^#[0-9a-fA-F]{3,8}$/,
  /^[\w-]+\.(png|jpe?g|webp|svg|js|css|json|pdf|woff2?)$/i,
  /^\d+(\.\d+)?(px|rem|em|vh|vw|%)?$/,
];
const UI_WORDS = new Set([
  'Chairperson', 'Vice Chairperson', 'Coordinator', 'Sectors', 'Families',
  'Family', 'Hibret', 'Login', 'Sign in', 'Secured', 'Draft', 'Approved',
  'Rejected', 'Pending', 'Active', 'Inactive', 'Admin', 'Chair', 'Vice',
  'Politics', 'Organization', 'Finance', 'English', 'Amharic', 'Afaan Oromoo',
  'PDF', 'Excel', 'PWA', 'Loading', 'Saving', 'Saved', 'Error', 'Success',
  'Warning', 'Info', 'Yes', 'No', 'All', 'None', 'Search', 'Filter', 'Export',
  'Import', 'Upload', 'Download', 'View', 'Edit', 'Delete', 'Cancel', 'Save',
  'Close', 'Add', 'Remove', 'Print', 'Refresh', 'Back', 'Next', 'Submit',
  'Review', 'Approve', 'Reject', 'Lock', 'Secure', 'Copy', 'Share', 'Members',
  'News', 'Documents', 'Announcements', 'Meetings', 'Forms', 'Reports',
  'Profile', 'Settings', 'Menu', 'Theme', 'Language', 'Logout', 'Home',
  'Dashboard', 'Records', 'Status', 'Date', 'Name', 'Role', 'Sector',
  'Chairperson passcode', 'Language switcher',
]);
const CODEISH = [
  /\b(?:bg|text|border|rounded|flex|grid|w|h|p|m|gap|px|py|dark|hover|focus|min|max|overflow|font|shadow|transition|cursor|absolute|relative|fixed|sticky|items|justify|truncate|underline|object|leading|sm|md|lg|xl|shrink|grow|space|opacity|z|inline|block|hidden|table|list|col|row|stroke|fill)-[\w/[\].%:-]+/,
  /\b(?:className|useApp|useI18n|MutationObserver|NodeFilter|localStorage|document|window|React|Node|Element|Text|process|require|import|export)\b/,
  /=>|`|\$\{|[{}[\]]|;\s*$/,
  /^(?:https?:|data:|\/|\.\/|#|var\(|rgb\()/,
  /\.(?:ts|tsx|js|css|json|webp|png|jpe?g|svg|pdf|woff2?)$/i,
  /_v\d+$/,
];
const LATIN_OK = new Set([
  'PDF', 'PWA', 'Excel', 'Afaan Oromoo', 'English',
  'Tsinaat Hibret', 'Hibret',
]);

function walk(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : [full];
  });
}

function addRaw(set: Set<string>, raw: string) {
  let value = String(raw).trim();
  if (!value || value.length > 240) return;
  if (value.includes('\n') || value.includes('\t')) return;
  if (SKIP_PATTERNS.some((re) => re.test(value))) return;
  if (CODEISH.some((re) => re.test(value))) return;
  if (!/[\p{L}]/u.test(value)) return;

  if (ETHIOPIC.test(value)) {
    set.add(value);
    return;
  }
  if (UI_WORDS.has(value)) {
    set.add(value);
    return;
  }
  if (
    /\s/.test(value) &&
    value.length >= 4 &&
    !/[<>=|&*^%$@]/u.test(value) &&
    /^[A-Za-z][A-Za-z0-9 ,.:()'’\-/!?]*$/.test(value)
  ) {
    set.add(value);
  }
}

function collectSourceStrings(root: string): Set<string> {
  const found = new Set<string>();
  const files = walk(root).filter(
    (file) => /\.(ts|tsx)$/.test(file) && !SKIP_NAMES.has(path.basename(file))
  );
  const serverFile = path.join(path.dirname(root), 'server.ts');
  if (fs.existsSync(serverFile)) files.push(serverFile);

  for (const file of files) {
    const source = fs.readFileSync(file, 'utf8');

    const jsxText = />([^<>{}]+)</g;
    let match: RegExpExecArray | null;
    while ((match = jsxText.exec(source))) addRaw(found, match[1]);

    const attrs = /\b(?:placeholder|title|aria-label|aria-description|alt)\s*=\s*(["'])([^"']+)\1/g;
    while ((match = attrs.exec(source))) addRaw(found, match[2]);

    const calls = /\b(?:t|translate|setError|alert|confirm|throw new Error)\(\s*(["'`])([^"'`]+)\1/g;
    while ((match = calls.exec(source))) addRaw(found, match[2]);

    const labels = /\b(?:labelAm|labelEn|labelOm|titleAm|titleEn|titleOm|nameAm|descriptionAm|textAm)\s*:\s*(["'`])([^"'`]+)\1/g;
    while ((match = labels.exec(source))) addRaw(found, match[2]);

    const literals = /'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"|`(?:[^`\\]|\\.)*`/g;
    while ((match = literals.exec(source))) {
      const literal = match[0].slice(1, -1);
      if (ETHIOPIC.test(literal)) addRaw(found, literal);
    }
  }

  for (const name of [
    'ዋና ሰብሳቢ', 'ምክትል ሰብሳቢ', 'ፖለቲካ ዘርፍ', 'አደረጃጀት ዘርፍ', 'ፋይናንስ ዘርፍ',
    'ሕዳሴ ቤተሰብ', 'ብርሃን ቤተሰብ', 'አብርሆት ቤተሰብ', 'የበኩር ልጅ ቤተሰብ',
  ]) {
    found.add(`የ${name} የይለፍ ቃል`);
  }
  for (let slot = 1; slot <= 12; slot++) {
    found.add(`የቤተሰብ ውይይት ${slot}`);
    found.add(`የቤተሰብ ውይይት ${slot} (ተመዝግቧል)`);
  }

  return found;
}

function report(label: string, items: string[]): boolean {
  if (!items.length) return false;
  console.error(`\n${label} (${items.length}):`);
  items.slice(0, 40).forEach((item) => console.error(`  - ${item}`));
  if (items.length > 40) console.error(`  ... and ${items.length - 40} more`);
  return true;
}

assertI18nParity();

const keySet = new Set<string>(I18N_KEYS);
const sourceStrings = collectSourceStrings(path.join(process.cwd(), 'src'));
const missingFromDictionary = [...sourceStrings].filter((value) => !keySet.has(value));

const rawFallbacks: string[] = [];
const mixedScript: string[] = [];
const emptyValues: string[] = [];
const languages: I18nLanguage[] = ['am', 'om', 'en'];

for (const key of I18N_KEYS) {
  for (const lang of languages) {
    const value = TRANSLATIONS[lang][key];
    if (!value || !value.trim()) {
      emptyValues.push(`${lang}:${key}`);
      continue;
    }
    if ((lang === 'om' || lang === 'en') && ETHIOPIC.test(value)) {
      mixedScript.push(`${lang}:${key} = ${value}`);
    }
    if (lang === 'am' && !ETHIOPIC.test(value) && !LATIN_OK.has(value)) {
      mixedScript.push(`${lang}:${key} = ${value}`);
    }
    if (lang === 'am' && !ETHIOPIC.test(key) && value === key && !LATIN_OK.has(key)) {
      rawFallbacks.push(`${lang}:${key}`);
    }
    if ((lang === 'om' || lang === 'en') && ETHIOPIC.test(key) && value === key) {
      rawFallbacks.push(`${lang}:${key}`);
    }
  }
}

let failed = false;
failed = report('Source strings missing from dictionary', missingFromDictionary) || failed;
failed = report('Empty translation values', emptyValues) || failed;
failed = report('Raw key fallbacks', rawFallbacks) || failed;
failed = report('Mixed-script translation values', mixedScript) || failed;

if (failed) {
  process.exitCode = 1;
} else {
  console.log(
    `i18n audit ok: ${I18N_KEYS.length} keys, ${sourceStrings.size} source strings, parity verified`
  );
}
