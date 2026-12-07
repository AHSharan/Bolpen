import type { Lang } from '@shared/langs';

// Choosing a reading voice: hi-IN for Hindi, then en-IN, en-GB, en-US for English.

const tag = (v: SpeechSynthesisVoice) => v.lang.replace('_', '-').toLowerCase();

/**
 * The voice to read aloud with. With no internet, only voices on this laptop (localService)
 * are chosen: Chrome's "Google" voices and Edge's "Online" voices need the internet and would
 * stay silent. With no such voice, nothing is voiced and the words are shown on screen instead.
 */
export function chooseVoice(list: SpeechSynthesisVoice[], lang: Lang, offline: boolean): SpeechSynthesisVoice | null {
  const usable = offline ? list.filter((v) => v.localService) : list;
  if (lang !== 'en') {
    const own = usable.find((v) => tag(v).startsWith(lang));
    // A Hindi voice reads Marathi (same script) far better than none. Telugu and Gujarati have no
    // stand-in: without their own voice, the "Bolpen says" panel shows the words instead.
    return own ?? (lang === 'mr' ? (usable.find((v) => tag(v).startsWith('hi')) ?? null) : null);
  }
  for (const want of ['en-in', 'en-gb', 'en-us']) {
    const v = usable.find((x) => tag(x) === want && /google|natural|online/i.test(x.name)) ?? usable.find((x) => tag(x) === want);
    if (v) return v;
  }
  return usable.find((v) => tag(v).startsWith('en')) ?? null;
}
