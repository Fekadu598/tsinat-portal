import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  assertI18nParity,
  I18N_STORAGE_KEY,
  type I18nLanguage,
} from './dictionary';
import { DomTranslator } from './DomTranslator';
import { translateText } from './translate';

interface I18nContextValue {
  language: I18nLanguage;
  setLanguage: (language: I18nLanguage) => void;
  t: (text: string) => string;
  translate: (text: string) => string;
}

const I18nContext = createContext<I18nContextValue | undefined>(undefined);

const LANGUAGES: I18nLanguage[] = ['am', 'om', 'en'];

function readInitialLanguage(): I18nLanguage {
  try {
    const saved = window.localStorage.getItem(I18N_STORAGE_KEY);
    if (saved && LANGUAGES.includes(saved as I18nLanguage)) {
      return saved as I18nLanguage;
    }
  } catch {
    // localStorage may be unavailable in private browsing.
  }
  return 'am';
}

export const I18nProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [language, setLanguageState] = useState<I18nLanguage>(readInitialLanguage);

  useEffect(() => {
    assertI18nParity();
  }, []);

  useEffect(() => {
    document.documentElement.lang = language;
    try {
      window.localStorage.setItem(I18N_STORAGE_KEY, language);
    } catch {
      // ignore storage failures
    }
  }, [language]);

  const setLanguage = useCallback((next: I18nLanguage) => {
    setLanguageState(next);
  }, []);

  const t = useCallback(
    (text: string) => translateText(text, language),
    [language]
  );

  useEffect(() => {
    document.title = t('የጽናት ሕብረት ዲጂታል የመረጃ እና የሰነድ ማዕከል');
  }, [t]);

  const value = useMemo<I18nContextValue>(
    () => ({ language, setLanguage, t, translate: t }),
    [language, setLanguage, t]
  );

  return (
    <I18nContext.Provider value={value}>
      {children}
      <DomTranslator />
    </I18nContext.Provider>
  );
};

export const useI18n = (): I18nContextValue => {
  const value = useContext(I18nContext);
  if (!value) throw new Error('useI18n must be used inside I18nProvider');
  return value;
};
