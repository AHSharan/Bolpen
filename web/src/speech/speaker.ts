import { signal } from '@preact/signals';
import { LANGS } from '@shared/langs';
import type { Lang } from '@shared/paper';
import { speechRate, voiceChoice } from '../state/prefs';
import { downloadBytes, downloadVoice, noticeOnce, piperProgress, piperSpeak, piperStop, piperStored, piperSupported } from './piper';
import { defaultPiperVoice, mb, piperChoice, piperVoiceById, piperVoicesFor, type PiperVoice } from './piper-voices';
import { hasSynthesis } from './support';
import { chooseReader, chooseVoice, nextChoice, readingChoices, voiceLabel, type Reader } from './voices';

// Reading aloud: a Piper voice saved on this laptop when there is one (natural, and it works
// with no internet), else the browser's own voice, else the words are shown on screen. Reading
// aloud never writes or changes an answer.
export const speaking = signal(false);
/** What Bolpen last said, shown on screen (essential when no voice can read the language). */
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
/** An automated browser (the end-to-end tests) never starts a voice download by itself. */
const automated = () => typeof navigator !== 'undefined' && !!(navigator as { webdriver?: boolean }).webdriver;

/** Piper voices that failed on this laptop since the page opened: not tried again until reload. */
const broken = new Set<string>();

/** The browser voice for this language. With no internet, only a voice on this laptop (see voices.ts). */
export function pickVoice(lang: Lang): SpeechSynthesisVoice | null {
  return chooseVoice(voices, lang, isOffline(), voiceChoice.value[lang]);
}

/** Who reads this language aloud now, and a Piper voice to download for it, if any. */
export function readerFor(lang: Lang) {
  return chooseReader({
    lang,
    browser: hasSynthesis ? voices : [],
    offline: isOffline(),
    chosen: voiceChoice.value[lang],
    stored: piperStored.value,
    piper: piperSupported(),
    broken,
    autoDownload: !isOffline() && !automated(),
  });
}

/** The Piper voice for this language: the student's choice, else one saved here, else the default. */
export function piperVoiceFor(lang: Lang): PiperVoice | null {
  const chosen = piperVoiceById(voiceChoice.value[lang] ?? '');
  if (chosen?.lang === lang) return chosen;
  return piperVoicesFor(lang).find((v) => piperStored.value.has(v.id)) ?? defaultPiperVoice(lang);
}

const SAMPLE: Record<Lang, string> = {
  en: 'This is how I will read your questions.',
  hi: 'मैं आपके प्रश्न इसी आवाज़ में पढ़ूँगा।',
  mr: 'मी तुमचे प्रश्न याच आवाजात वाचेन.',
  te: 'నేను మీ ప్రశ్నలను ఈ గొంతుతో చదువుతాను.',
  gu: 'હું તમારા પ્રશ્નો આ અવાજમાં વાંચીશ.',
};

const choiceOf = (r: Reader) => (r.kind === 'piper' ? piperChoice(r.voice) : r.kind === 'browser' ? r.voice.name : undefined);

/**
 * The next voice that can read this language (Piper's, then the browser's), remembered, and
 * heard straight away. A Piper voice not yet on this laptop is downloaded first, then heard.
 */
export async function nextVoice(lang: Lang): Promise<string | null> {
  await voicesReady();
  const choices = readingChoices({ lang, browser: hasSynthesis ? voices : [], offline: isOffline(), piper: piperSupported() });
  const chosen = voiceChoice.value[lang];
  // Nothing chosen yet and no Piper voice in use: the first press offers the language's Piper voice.
  const auto = readerFor(lang).reader;
  const now = chosen && choices.includes(chosen) ? chosen : auto.kind === 'piper' || !piperSupported() ? choiceOf(auto) : undefined;
  const next = nextChoice(choices, now);
  if (!next) return null;
  voiceChoice.value = { ...voiceChoice.value, [lang]: next };
  const piper = piperVoiceById(next);
  if (piper && !piperStored.value.has(piper.id)) {
    void downloadVoice(piper).then((ok) => {
      if (ok && voiceChoice.value[lang] === next) void speak(SAMPLE[lang], lang);
    });
    return next;
  }
  void speak(SAMPLE[lang], lang);
  return next;
}

/** "Rohan (on this laptop)", "Cori (downloading, 12 of 97 MB)", "Heera": the menu's reading voice. */
export function readingVoiceLabel(lang: Lang): string {
  const chosen = voiceChoice.value[lang];
  const piper = chosen ? piperVoiceById(chosen) : null;
  if (piper && piper.lang === lang && !piperStored.value.has(piper.id)) {
    const p = piperProgress.value;
    return p?.voice.id === piper.id
      ? `${piper.name} (downloading, ${Math.floor(p.loaded / 1_000_000)} of ${mb(p.total)})`
      : `${piper.name} (${mb(downloadBytes(piper))} to download)`;
  }
  const { reader } = readerFor(lang);
  if (reader.kind === 'piper') return `${reader.voice.name} (on this laptop)`;
  if (reader.kind === 'browser') return voiceLabel(reader.voice);
  return 'Best available';
}

const RATES = [1, 1.15, 1.3, 0.75, 0.9];

/** The next reading speed, heard straight away. */
export function nextRate(lang: Lang = 'en') {
  const k = RATES.findIndex((r) => Math.abs(r - speechRate.value) < 0.01);
  speechRate.value = RATES[(k + 1) % RATES.length];
  void speak(SAMPLE[lang], lang);
}

/** The browser voice that would read this language with no internet, or null. */
export async function offlineVoice(lang: Lang): Promise<SpeechSynthesisVoice | null> {
  await voicesReady();
  return chooseVoice(voices, lang, true);
}

export const hasHindiVoice = () => !!pickVoice('hi') || piperVoicesFor('hi').some((v) => piperStored.value.has(v.id));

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

async function speakBrowser(text: string, voice: SpeechSynthesisVoice, alive: () => boolean) {
  for (const part of chunks(text)) {
    if (!alive()) break;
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
}

function silence() {
  if (hasSynthesis) speechSynthesis.cancel();
  piperStop();
}

let generation = 0;

/** Speaks text. Resolves when finished. Returns false if it could not be voiced (the words are shown instead). */
export async function speak(text: string, lang: Lang = 'en'): Promise<boolean> {
  const clean = text.trim();
  if (!clean) return false;
  await voicesReady();
  const my = ++generation;
  const alive = () => my === generation;
  silence();
  const { reader, download } = readerFor(lang);
  if (download) {
    noticeOnce(
      `auto-${download.id}`,
      `Downloading the ${LANGS[lang].name} voice (${mb(downloadBytes(download))}) so Bolpen can read ${LANGS[lang].name} aloud. Until then the words are shown on screen.`,
    );
    void downloadVoice(download);
  }
  lastSpoken.value = { text: clean, lang, voiced: reader.kind !== 'none' };
  if (reader.kind === 'none') return false;
  speaking.value = true;
  speechHooks.before();
  try {
    if (reader.kind === 'browser') {
      await speakBrowser(clean, reader.voice, alive);
      return true;
    }
    try {
      await piperSpeak(reader.voice, clean, speechRate.value, alive);
      return true;
    } catch {
      // No WebAssembly, no space, a damaged download, sound blocked: the browser's voice or the
      // panel instead, said once.
      broken.add(reader.voice.id);
      if (!alive()) return true;
      const fallback = readerFor(lang).reader;
      const name = LANGS[lang].name;
      noticeOnce(
        `failed-${reader.voice.id}`,
        fallback.kind === 'browser'
          ? `The ${name} voice ${reader.voice.name} could not start on this laptop, so Bolpen reads with the browser's voice instead.`
          : `The ${name} voice ${reader.voice.name} could not start on this laptop, so Bolpen shows the words on screen instead.`,
      );
      if (fallback.kind !== 'browser') {
        lastSpoken.value = { text: clean, lang, voiced: false };
        return false;
      }
      await speakBrowser(clean, fallback.voice, alive);
      return true;
    }
  } finally {
    if (alive()) {
      speaking.value = false;
      speechHooks.after();
    }
  }
}

export function stopSpeaking() {
  generation++;
  silence();
  if (speaking.value) {
    speaking.value = false;
    speechHooks.after();
  }
}
