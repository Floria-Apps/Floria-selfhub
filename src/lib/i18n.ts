import { isTauri } from './transport';
import { locale as getOsLocale, platform } from '@tauri-apps/plugin-os';

export type Locale = string;
export const isDesktop = () => isTauri() && !['android', 'ios'].includes(platform());
export const usesSystemCredentialStore = () => isTauri() && platform() !== 'android';

type Messages = Record<string, unknown>;

const localeFiles = import.meta.glob<Messages>('../locales/*.json', {
  eager: true,
  import: 'default',
});

const messages = Object.fromEntries(
  Object.entries(localeFiles).map(([file, translations]) => {
    const name = file.match(/\/([^/]+)\.json$/)?.[1];
    if (!name) throw new Error(`Invalid locale filename: ${file}`);
    return [name, translations];
  })
) as Record<string, Messages>;

if (!messages.en) throw new Error('The English locale file is required as the fallback.');

export const LOCALES = Object.keys(messages).sort() as Locale[];
const FALLBACK_LOCALE: Locale = 'en';

export function localeName(language: Locale): string {
  const name = messages[language]?.['lang.name'];
  return typeof name === 'string' ? name : language;
}

function supportedLocale(language: string | null | undefined): Locale {
  const normalizedLanguage = language?.replace('_', '-').toLowerCase();
  if (!normalizedLanguage) return FALLBACK_LOCALE;

  return (
    LOCALES.find((candidate) => candidate.toLowerCase() === normalizedLanguage) ??
    LOCALES.find(
      (candidate) => candidate.split('-')[0].toLowerCase() === normalizedLanguage.split('-')[0]
    ) ??
    FALLBACK_LOCALE
  );
}

let systemLocale = supportedLocale(
  typeof navigator === 'undefined' ? undefined : navigator.language
);
let currentLocale = systemLocale;

export async function loadSystemLocale(): Promise<Locale> {
  const browserLanguage = typeof navigator === 'undefined' ? undefined : navigator.language;
  const language = isTauri() ? await getOsLocale() : browserLanguage;
  systemLocale = supportedLocale(language ?? browserLanguage);
  return systemLocale;
}

export function getSystemLocale(): Locale {
  return systemLocale;
}

function setLocale(value: Locale) {
  currentLocale = value;
}

/** Compatibilidade para utilitários que leem e atualizam locale.value. */
export const locale: { value: Locale } = {
  get value() {
    return currentLocale;
  },
  set value(value: Locale) {
    setLocale(value);
  },
};

function messageFor(language: Locale, key: string): string | undefined {
  const translations = messages[language];
  const directValue = translations?.[key];
  if (typeof directValue === 'string') return directValue;

  const nestedValue = key.split('.').reduce<unknown>((current, segment) => {
    if (!current || typeof current !== 'object') return undefined;
    return (current as Record<string, unknown>)[segment];
  }, translations);
  return typeof nestedValue === 'string' ? nestedValue : undefined;
}

/** API global compatível com o uso anterior fora de componentes Vue. */
export const i18n = {
  global: {
    get locale() {
      return locale;
    },
    setLocaleMessage(language: Locale, translations: Messages) {
      messages[language] = translations;
    },
    t(key: string, params: Record<string, string | number> = {}): string {
      const template = messageFor(currentLocale, key) ?? messageFor(FALLBACK_LOCALE, key) ?? key;
      return template.replace(/\{([\w.-]+)\}/g, (match, name: string) =>
        Object.prototype.hasOwnProperty.call(params, name) ? String(params[name]) : match
      );
    },
  },
};

/** Traduções usadas fora de componentes, como nos adapters de serviço. */
export function t(key: string, params: Record<string, string | number> = {}): string {
  return i18n.global.t(key, params);
}
