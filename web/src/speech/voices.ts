import type { Lang } from '@shared/langs';
import { piperChoice, piperVoiceById, piperVoicesFor, type PiperVoice } from './piper-voices';

// Choosing a reading voice: a Piper voice saved on this laptop, or the browser's: hi-IN for
// Hindi, then en-IN, en-GB, en-US for English.

const tag = (v: SpeechSynthesisVoice) => v.lang.replace('_', '-').toLowerCase();

/**
 * How natural a voice sounds, judged from its name: neural voices ("Natural", Edge's "Online"),
 * then Google's voices in Chrome, then the computer's own older voices, which sound robotic.
 */
export function naturalness(v: SpeechSynthesisVoice): number {
  const n = v.name.toLowerCase();
  let score = 0;
  if (/natural|neural/.test(n)) score += 100;
  if (/online/.test(n)) score += 40;
  if (/google/.test(n)) score += 60;
  if (/premium|enhanced|siri/.test(n)) score += 50;
  if (/espeak/.test(n)) score -= 50;
  return score;
}

const ENGLISH_PREFERENCE: Record<string, number> = { 'en-in': 30, 'en-gb': 20, 'en-us': 10 };

/** Voices that can read this language, most natural first. With no internet, only voices on this laptop. */
export function rankVoices(list: SpeechSynthesisVoice[], lang: Lang, offline: boolean): SpeechSynthesisVoice[] {
  const usable = offline ? list.filter((v) => v.localService) : list;
  const fit = (v: SpeechSynthesisVoice): number | null => {
    const t = tag(v);
    if (lang === 'en') return t.startsWith('en') ? (ENGLISH_PREFERENCE[t] ?? 0) : null;
    if (t.startsWith(lang)) return 30;
    // A Hindi voice reads Marathi (same script) far better than none. Telugu and Gujarati have no
    // stand-in in the browser: their Piper voice reads them (see chooseReader), and until it is
    // on this laptop, the "Bolpen says" panel shows the words instead.
    if (lang === 'mr' && t.startsWith('hi')) return 0;
    return null;
  };
  return usable
    .map((v, k) => ({ v, k, f: fit(v) }))
    .filter((x) => x.f !== null)
    .sort((a, b) => naturalness(b.v) + b.f! - (naturalness(a.v) + a.f!) || a.k - b.k)
    .map((x) => x.v);
}

/**
 * The voice to read aloud with: the one the student chose, if it can read this language here, else
 * the most natural one. With no internet, only voices on this laptop (localService) are chosen:
 * Chrome's "Google" voices and Edge's "Online" voices need the internet and would stay silent.
 */
export function chooseVoice(list: SpeechSynthesisVoice[], lang: Lang, offline: boolean, chosen?: string): SpeechSynthesisVoice | null {
  const ranked = rankVoices(list, lang, offline);
  return (chosen && ranked.find((v) => v.name === chosen)) || ranked[0] || null;
}

/** "Neerja (natural)", "UK English Female": a voice's name without the vendor and language. */
export function voiceLabel(v: SpeechSynthesisVoice | null): string {
  if (!v) return 'None';
  const natural = /natural|neural/i.test(v.name);
  const short = v.name
    .replace(/^(?:microsoft|google|apple)\s+/i, '')
    .replace(/\s*online\s*\((?:natural|neural)\)/i, '')
    .replace(/\s+-\s+.*$/, '')
    .trim();
  return natural ? `${short} (natural)` : short;
}

/** What reads a text aloud: a Piper voice on this laptop, the browser's voice, or nothing (the words are shown). */
export type Reader = { kind: 'piper'; voice: PiperVoice } | { kind: 'browser'; voice: SpeechSynthesisVoice } | { kind: 'none' };

export interface ReaderInput {
  lang: Lang;
  /** Every voice the browser has. */
  browser: SpeechSynthesisVoice[];
  offline: boolean;
  /** The student's choice for this language: "piper:<id>" or a browser voice's name. */
  chosen?: string;
  /** Piper voices saved on this laptop. */
  stored: ReadonlySet<string>;
  /** Piper can run in this browser. */
  piper: boolean;
  /** Piper voices that failed on this laptop since the page opened. */
  broken?: ReadonlySet<string>;
  /** A voice may be downloaded without being asked (online, and a real student's browser). */
  autoDownload?: boolean;
}

/**
 * Which voice reads aloud. The student's choice when it can read here; else a Piper voice saved
 * on this laptop (natural, and it works offline); else the browser's most natural voice; else
 * none, and the words are shown. With no voice at all (Telugu and Gujarati in Chrome), the
 * language's Piper voice is downloaded for next time.
 */
export function chooseReader(i: ReaderInput): { reader: Reader; download: PiperVoice | null } {
  const ranked = rankVoices(i.browser, i.lang, i.offline);
  const ok = (v: PiperVoice) => i.piper && i.stored.has(v.id) && !i.broken?.has(v.id);
  const own = piperVoicesFor(i.lang);
  const chosenPiper = i.chosen ? piperVoiceById(i.chosen) : null;
  if (chosenPiper && chosenPiper.lang === i.lang && ok(chosenPiper)) return { reader: { kind: 'piper', voice: chosenPiper }, download: null };
  const chosenBrowser = !chosenPiper && i.chosen ? ranked.find((v) => v.name === i.chosen) : undefined;
  if (chosenBrowser) return { reader: { kind: 'browser', voice: chosenBrowser }, download: null };
  const saved = own.find(ok);
  if (saved) return { reader: { kind: 'piper', voice: saved }, download: null };
  if (ranked[0]) return { reader: { kind: 'browser', voice: ranked[0] }, download: null };
  // After a Piper voice failed here, another one would most likely fail too: no more downloads.
  const wanted = chosenPiper?.lang === i.lang ? [chosenPiper, ...own] : own;
  const fetchable = i.broken?.size ? undefined : wanted.find((v) => !i.stored.has(v.id));
  return { reader: { kind: 'none' }, download: i.piper && i.autoDownload && !i.offline && fetchable ? fetchable : null };
}

/** The voices "Reading voice" goes through for a language: Piper's, then the browser's. */
export function readingChoices(i: Pick<ReaderInput, 'lang' | 'browser' | 'offline' | 'piper'>): string[] {
  return [...(i.piper ? piperVoicesFor(i.lang).map(piperChoice) : []), ...rankVoices(i.browser, i.lang, i.offline).map((v) => v.name)];
}

/** The choice after the one in use now, going round. */
export function nextChoice(choices: string[], now: string | undefined): string | null {
  if (!choices.length) return null;
  return choices[(choices.indexOf(now ?? '') + 1) % choices.length];
}
