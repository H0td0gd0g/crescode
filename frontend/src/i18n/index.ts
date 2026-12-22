import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from './en.json';
import ja from './ja.json';

export type Language = 'ja' | 'en';

declare module 'i18next' {
  interface CustomTypeOptions {
    resources: { translation: typeof en };
  }
}

// boot.js has already resolved the language onto <html lang>.
void i18n.use(initReactI18next).init({
  resources: { ja: { translation: ja }, en: { translation: en } },
  lng: document.documentElement.lang,
  fallbackLng: 'en',
  initAsync: false,
  interpolation: { escapeValue: false },
});

export function setLanguage(language: Language) {
  document.documentElement.lang = language;
  try {
    localStorage.setItem('crescode.lang', language);
  } catch {
    // Storage can be blocked; the choice then lasts until reload.
  }
  void i18n.changeLanguage(language);
}

export function formatDate(iso: string, language: string) {
  return new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeStyle: 'short' }).format(
    new Date(iso),
  );
}

export default i18n;
