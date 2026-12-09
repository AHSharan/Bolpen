import { signal } from '@preact/signals';
import type { Lang } from '@shared/paper';
import { speechRate, voiceChoice } from '../state/prefs';
import { hasSynthesis } from './support';
import { chooseVoice, rankVoices } from './voices';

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

const isOffline = () => typeof navigator !== 'undefined' && navigator.onLine === false;

/** With no internet, only a voice on this laptop is chosen (see voices.ts). */
export function pickVoice(lang: Lang): SpeechSynthesisVoice | null {
  return chooseVoice(voices, lang, isOffline(), voiceChoice.value[lang]);
}

/** The voices that can read this language, most natural first (for choosing one in Settings). */
export async function voicesFor(lang: Lang): Promise<SpeechSynthesisVoice[]> {
  await voicesReady();
  return rankVoices(voices, lang, isOffline());
}

/** A reading voice chosen in Settings (null: the most natural one), heard straight away. */
export function chooseReadingVoice(lang: Lang, name: string | null) {
  const next = { ...voiceChoice.value };
  if (name) next[lang] = name;
  else delete next[lang];
  voiceChoice.value = next;
  void speak(SAMPLE[lang], lang);
}

/** A reading speed chosen in Settings, heard straight away. */
export function chooseRate(rate: number, lang: Lang = 'en') {
  speechRate.value = rate;
  void speak(SAMPLE[lang], lang);
}

const SAMPLE: Record<Lang, string> = {
  en: 'This is how I will read your questions.',
  hi: 'मैं आपके प्रश्न इसी आवाज़ में पढ़ूँगा।',
  mr: 'मी तुमचे प्रश्न याच आवाजात वाचेन.',
  te: 'నేను మీ ప్రశ్నలను ఈ గొంతుతో చదువుతాను.',
  gu: 'હું તમારા પ્રશ્નો આ અવાજમાં વાંચીશ.',
};

/** The next voice that can read this language, remembered, and heard straight away. */
export async function nextVoice(lang: Lang): Promise<SpeechSynthesisVoice | null> {
  await voicesReady();
  const list = rankVoices(voices, lang, isOffline());
  if (!list.length) return null;
  const now = pickVoice(lang);
  const next = list[(list.findIndex((v) => v === now) + 1) % list.length];
  voiceChoice.value = { ...voiceChoice.value, [lang]: next.name };
  void speak(SAMPLE[lang], lang);
  return next;
}

const RATES = [1, 1.15, 1.3, 0.75, 0.9];

/** The next reading speed, heard straight away. */
export function nextRate(lang: Lang = 'en') {
  const k = RATES.findIndex((r) => Math.abs(r - speechRate.value) < 0.01);
  speechRate.value = RATES[(k + 1) % RATES.length];
  void speak(SAMPLE[lang], lang);
}

/** The voice that would read this language with no internet, or null. */
export async function offlineVoice(lang: Lang): Promise<SpeechSynthesisVoice | null> {
  await voicesReady();
  return chooseVoice(voices, lang, true);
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
