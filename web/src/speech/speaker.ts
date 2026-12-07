import { signal } from '@preact/signals';
import type { Lang } from '@shared/paper';
import { speechRate } from '../state/prefs';
import { hasSynthesis } from './support';

// Text-to-speech with careful voice choice: hi-IN for Hindi, then en-IN, en-GB, en-US.
export const speaking = signal(false);
/** What Bolpen last said, shown on screen (essential when no Hindi voice exists). */
export const lastSpoken = signal<{ text: string; lang: Lang; voiced: boolean } | null>(null);

export const speechHooks = { before: () => {}, after: () => {} };

let voices: SpeechSynthesisVoice[] = [];
function loadVoices() {
  if (hasSynthesis) voices = speechSynthesis.getVoices();
}
if (hasSynthesis) {
  loadVoices();
  speechSynthesis.addEventListener?.('voiceschanged', loadVoices);
}

export function voicesReady(timeoutMs = 1500): Promise<void> {
  if (voices.length || !hasSynthesis) return Promise.resolve();
  return new Promise((res) => {
    const t = setTimeout(res, timeoutMs);
    speechSynthesis.addEventListener('voiceschanged', () => {
      clearTimeout(t);
      loadVoices();
      res();
    });
  });
}

const tag = (v: SpeechSynthesisVoice) => v.lang.replace('_', '-').toLowerCase();

export function pickVoice(lang: Lang): SpeechSynthesisVoice | null {
  if (lang !== 'en') {
    const own = voices.find((v) => tag(v).startsWith(lang));
    // A Hindi voice reads Marathi (same script) far better than none. Telugu and Gujarati have no
    // stand-in: without their own voice, the "Bolpen says" panel shows the words instead.
    return own ?? (lang === 'mr' ? voices.find((v) => tag(v).startsWith('hi')) ?? null : null);
  }
  for (const want of ['en-in', 'en-gb', 'en-us']) {
    const v = voices.find((x) => tag(x) === want && /google|natural|online/i.test(x.name)) ?? voices.find((x) => tag(x) === want);
    if (v) return v;
  }
  return voices.find((v) => tag(v).startsWith('en')) ?? null;
}

export const hasHindiVoice = () => !!pickVoice('hi');

/** Splits long text so Chrome does not cut speech off after ~15 seconds. */
function chunks(text: string): string[] {
  const parts = text.match(/[^.!?।]+[.!?।]*/g) ?? [text];
  const out: string[] = [];
  let cur = '';
  for (const p of parts) {
    if ((cur + p).length > 180 && cur) {
      out.push(cur.trim());
      cur = '';
    }
    cur += p;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

let generation = 0;

/** Speaks text. Resolves when finished. Returns false if it could not be voiced. */
export async function speak(text: string, lang: Lang = 'en'): Promise<boolean> {
  const clean = text.trim();
  if (!clean) return false;
  await voicesReady();
  const voice = pickVoice(lang);
  lastSpoken.value = { text: clean, lang, voiced: !!voice && hasSynthesis };
  if (!hasSynthesis || !voice) return false;
  const my = ++generation;
  speechSynthesis.cancel();
  speaking.value = true;
  speechHooks.before();
  try {
    for (const part of chunks(clean)) {
      if (my !== generation) break;
      await new Promise<void>((resolve) => {
        const u = new SpeechSynthesisUtterance(part);
        u.voice = voice;
        u.lang = voice.lang;
        u.rate = speechRate.value;
        // Chrome sometimes never fires onend; a length-based safety timer keeps us from hanging.
        const safety = setTimeout(resolve, 2500 + (part.length * 90) / speechRate.value);
        u.onend = u.onerror = () => {
          clearTimeout(safety);
          resolve();
        };
        speechSynthesis.speak(u);
      });
    }
  } finally {
    if (my === generation) {
      speaking.value = false;
      speechHooks.after();
    }
  }
  return true;
}

export function stopSpeaking() {
  generation++;
  if (hasSynthesis) speechSynthesis.cancel();
  if (speaking.value) {
    speaking.value = false;
    speechHooks.after();
  }
}
