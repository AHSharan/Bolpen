import { LANG_CODES, LANGS } from '@shared/langs';
import { hasIndic, romanCommandKey } from '../interpreter/hinglish';
import { commandKey } from '../interpreter/normalise';
import { extractDigits } from '../interpreter/numbers';

// A roll number or a date said in an Indian language, written so that the readers of English ones
// (state/voice-match.ts) understand it. The other number words come from interpreter/hinglish.ts.

/** "Zero", which only a roll number needs, and the nine of English said in another script. */
export const ZEROS: Record<string, string> = {
  शून्य: '0', जीरो: '0', ज़ीरो: '0', झिरो: '0', नाइन: '9', नाईन: '9',
  సున్నా: '0', సున్న: '0', జీరో: '0', నైన్: '9',
  શૂન્ય: '0', ઝીરો: '0', નાઇન: '9', નાઈન: '9',
  ಸೊನ್ನೆ: '0', ಶೂನ್ಯ: '0', ಝೀರೋ: '0', ಜೀರೋ: '0', ನೈನ್: '9',
};

const ENGLISH = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
/** Spellings the browser's own month names do not have. */
const OTHER: Record<string, string> = {
  सितम्बर: 'september', अक्तूबर: 'october', नवम्बर: 'november', दिसम्बर: 'december',
};

const key = (w: string) => commandKey(w);
const MONTHS = new Map<string, string>(Object.entries(OTHER).map(([w, m]) => [key(w), m]));
for (const lang of LANG_CODES)
  if (lang !== 'en')
    ENGLISH.forEach((m, i) => MONTHS.set(key(new Date(Date.UTC(2010, i, 15)).toLocaleDateString(LANGS[lang].bcp47, { month: 'long', timeZone: 'UTC' })), m));
const ZERO = new Map(Object.entries(ZEROS).map(([w, d]) => [key(w), d]));

/** "Thousand", as it is said inside a year. */
const THOUSAND = new Set(['వేల', 'వెయ్యి', 'ಸಾವಿರ', 'ಸಾವಿರದ'].map(key));

const words = (said: string) => commandKey(said).split(' ').filter(Boolean);

/** "मेरा रोल नंबर शून्य शून्य एक है" → "0 0 one": only what can be part of a roll number. English is left alone. */
export function rollWords(said: string): string {
  if (!hasIndic(said)) return said;
  return words(said)
    .map((w) => ZERO.get(w) ?? romanCommandKey(w))
    .filter((w) => /^[a-z]$/.test(w) || extractDigits(w) || w === 'double' || w === 'triple')
    .join(' ');
}

/** "मेरी जन्म तिथि 14 मार्च 2010 है" → "14 march 2010". English is left alone. */
export function dateWords(said: string): string {
  if (!hasIndic(said)) return said;
  return words(said)
    .map((w) => MONTHS.get(w) ?? (THOUSAND.has(w) ? 'thousand' : romanCommandKey(w)))
    .filter((w) => !hasIndic(w) && w !== 'number')
    .join(' ');
}
