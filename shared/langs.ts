// The languages an answer can be written in. One entry per language: adding one here (with its
// words for commands and punctuation in the interpreter) is all a new language needs.

export interface LangInfo {
  /** The name in English. */
  name: string;
  /** The name in its own script, shown to the student. */
  native: string;
  /** Chrome's speech recognition and voice language. */
  bcp47: string;
  /** Letters of the language's script; null for English. */
  script: RegExp | null;
  /** The mark a spoken "full stop" writes. */
  fullStop: string;
}

export const LANGS = {
  en: { name: 'English', native: 'English', bcp47: 'en-IN', script: null, fullStop: '.' },
  hi: { name: 'Hindi', native: 'हिंदी', bcp47: 'hi-IN', script: /[ऀ-ॿ]/, fullStop: '।' },
  mr: { name: 'Marathi', native: 'मराठी', bcp47: 'mr-IN', script: /[ऀ-ॿ]/, fullStop: '.' },
  te: { name: 'Telugu', native: 'తెలుగు', bcp47: 'te-IN', script: /[ఀ-౿]/, fullStop: '.' },
  // Gujarati block U+0A80–U+0AFF; Gujarati writes a full stop as ".".
  gu: { name: 'Gujarati', native: 'ગુજરાતી', bcp47: 'gu-IN', script: /[઀-૿]/, fullStop: '.' },
  // Kannada block U+0C80–U+0CFF; Kannada writes a full stop as ".".
  kn: { name: 'Kannada', native: 'ಕನ್ನಡ', bcp47: 'kn-IN', script: /[ಀ-೿]/, fullStop: '.' },
} satisfies Record<string, LangInfo>;

export type Lang = keyof typeof LANGS;

export const LANG_CODES = Object.keys(LANGS) as Lang[];

export const isLang = (v: string): v is Lang => v in LANGS;

/** Any Indian script (Devanagari to Malayalam, Gujarati included): such text keeps its own case and punctuation. */
export const INDIC = /[ऀ-ൿ]/;

/** Digits in any Indian script, as ASCII digits (every block's zero sits at xx66 or xxE6). */
export const asciiDigits = (s: string) => s.replace(/[०-९০-৯੦-੯૦-૯୦-୯௦-௯౦-౯೦-೯൦-൯]/g, (d) => String((d.charCodeAt(0) & 0xf) - 6));

/** The language to read text aloud in: the given one if the text is in its script, else English. */
export function speechLangFor(text: string, lang: Lang): Lang {
  const script = LANGS[lang].script;
  return script && script.test(text) ? lang : 'en';
}
