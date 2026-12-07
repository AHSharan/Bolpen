import type { Lang } from '@shared/langs';

// Choosing a reading voice: hi-IN for Hindi, then en-IN, en-GB, en-US for English.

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
    // stand-in: without their own voice, the "Bolpen says" panel shows the words instead.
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
