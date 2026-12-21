import { assertI18nParity, TRANSLATIONS } from './dictionary';

assertI18nParity();
console.log(
  `i18n parity ok: ${Object.keys(TRANSLATIONS.am).length} keys across am/om/en`
);
