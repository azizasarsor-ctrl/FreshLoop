import { he } from './he';

export type Lang = 'he' | 'ar' | 'en' | 'ru';
export const LANGS: { code: Lang; label: string; ready: boolean }[] = [
  { code: 'he', label: 'עברית', ready: true },
  { code: 'ar', label: 'العربية', ready: false },
  { code: 'en', label: 'English', ready: false },
  { code: 'ru', label: 'Русский', ready: false },
];

/** Only Hebrew ships in the MVP; other languages will plug in here with the same keys. */
export const t = he;
