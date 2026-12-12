import type { Lang } from '@shared/langs';

// The Piper voices Bolpen offers: one or two per language, each with a dataset licence that
// allows free use, commercial use included (see "Credits: reading voices" in the README). A voice
// is downloaded from Hugging Face the first time it is needed, then kept on this laptop.

export const PIPER_BASE = 'https://huggingface.co/rhasspy/piper-voices/resolve/main';

export interface PiperVoice {
  /** Piper's name for the voice, e.g. "hi_IN-rohan-medium". */
  id: string;
  lang: Lang;
  /** The name shown in the menu. */
  name: string;
  /** Folder in rhasspy/piper-voices. */
  dir: string;
  /** Size of the .onnx model, from voices.json. */
  bytes: number;
  /** Which speaker of a voice trained on many people. */
  speaker: number;
}

const voice = (id: string, lang: Lang, name: string, bytes: number, speaker = 0): PiperVoice => {
  const [locale, who, quality] = id.split('-');
  return { id, lang, name, dir: `${locale.split('_')[0]}/${locale}/${who}/${quality}`, bytes, speaker };
};

/** The first voice of each language is its default. */
export const PIPER_VOICES: PiperVoice[] = [
  voice('en_GB-cori-medium', 'en', 'Cori', 63_221_984),
  voice('hi_IN-rohan-medium', 'hi', 'Rohan', 63_221_984),
  voice('mr_IN-google-medium', 'mr', 'Marathi voice', 76_768_179),
  voice('te_IN-padmavathi-medium', 'te', 'Padmavathi', 63_516_050),
  voice('te_IN-venkatesh-medium', 'te', 'Venkatesh', 63_516_050),
  voice('gu_IN-google-medium', 'gu', 'Gujarati voice', 76_821_427),
  voice('kn_IN-google-medium', 'kn', 'Kannada voice', 76_841_907),
];

export const piperVoicesFor = (lang: Lang) => PIPER_VOICES.filter((v) => v.lang === lang);
export const defaultPiperVoice = (lang: Lang): PiperVoice | null => piperVoicesFor(lang)[0] ?? null;

/** Menu choices for Piper voices are stored as "piper:<id>", browser voices by their name. */
export const PIPER_PREFIX = 'piper:';
export const piperChoice = (v: PiperVoice) => PIPER_PREFIX + v.id;
export const piperVoiceById = (id: string) => PIPER_VOICES.find((v) => v.id === id || PIPER_PREFIX + v.id === id) ?? null;

export const modelUrl = (v: PiperVoice) => `${PIPER_BASE}/${v.dir}/${v.id}.onnx`;
export const configUrl = (v: PiperVoice) => `${PIPER_BASE}/${v.dir}/${v.id}.onnx.json`;

/** 63_221_984 -> "63 MB" (megabytes as a laptop's file browser counts them). */
export const mb = (bytes: number) => `${Math.max(1, Math.round(bytes / 1_000_000))} MB`;
