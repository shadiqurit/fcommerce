import { ref } from 'vue';
import en from './en.js';
import bn from './bn.js';

const STORAGE_KEY = 'picof_locale';
const dictionaries = { en, bn };

const initialLocale =
  typeof window !== 'undefined' && localStorage.getItem(STORAGE_KEY) === 'bn' ? 'bn' : 'en';

export const locale = ref(initialLocale);

export function setLocale(lang) {
  if (lang === 'en' || lang === 'bn') {
    locale.value = lang;
    if (typeof window !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, lang);
    }
  }
}

export function translate(key, params = null, forcedLocale = null) {
  const lang = forcedLocale || locale.value;
  const parts = key.split('.');
  let current = dictionaries[lang];
  for (const part of parts) {
    if (current && typeof current === 'object' && part in current) {
      current = current[part];
    } else {
      current = undefined;
      break;
    }
  }

  if (current === undefined) {
    // Fallback to English
    current = dictionaries.en;
    for (const part of parts) {
      if (current && typeof current === 'object' && part in current) {
        current = current[part];
      } else {
        return key;
      }
    }
  }

  let text = String(current);
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      text = text.replace(`{${k}}`, String(v));
    }
  }
  return text;
}

export function useI18n() {
  return {
    locale,
    setLocale,
    t: (key, params = null, forcedLocale = null) => translate(key, params, forcedLocale),
  };
}
