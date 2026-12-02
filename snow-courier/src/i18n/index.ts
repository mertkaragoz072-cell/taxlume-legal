import { EN } from './en';
import { TR } from './tr';
import { DE } from './de';
import { ES } from './es';
import { FR } from './fr';
import { PT } from './pt';
import { RU } from './ru';
import { IT } from './it';

export type StrKey = keyof (typeof EN)['s'];

export interface MissionTpl {
  run: string;
  day: string;
}

/** One language. Typing every locale against `StrKey` makes a missing translation a compile error. */
export interface Locale {
  /** The language's own name, shown in the settings list. */
  name: string;
  s: Record<StrKey, string>;
  mission: Record<string, MissionTpl>;
  ach: Record<string, string>;
}

export const LOCALES = { en: EN as Locale, tr: TR, de: DE, es: ES, fr: FR, pt: PT, ru: RU, it: IT } satisfies Record<string, Locale>;
export type Lang = keyof typeof LOCALES;
export const LANGS = Object.keys(LOCALES) as Lang[];

export const isLang = (v: unknown): v is Lang => typeof v === 'string' && v in LOCALES;

/** The device language if we speak it, otherwise English. */
export function detectLang(): Lang {
  try {
    for (const raw of [...(navigator.languages ?? []), navigator.language]) {
      const code = (raw || '').toLowerCase().split('-')[0];
      if (isLang(code)) return code;
    }
  } catch {
    /* no navigator */
  }
  return 'en';
}

export const t = (lang: Lang, key: StrKey): string => LOCALES[lang].s[key] ?? EN.s[key];

const fmtNum = (n: number): string => n.toLocaleString('en-US').replace(/,/g, ' ');

export const missionText = (lang: Lang, metric: string, scope: 'run' | 'day', n: number): string =>
  (LOCALES[lang].mission[metric]?.[scope] ?? EN.mission[metric as keyof typeof EN.mission]?.[scope] ?? metric).replace('{n}', fmtNum(n));

export const achName = (lang: Lang, id: string): string => LOCALES[lang].ach[id] ?? (EN.ach as Record<string, string>)[id] ?? id;

/** Replaces `{name}` placeholders in a translated string. */
export const fill = (text: string, vars: Record<string, string | number>): string =>
  text.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
