import { signal } from '@preact/signals';
import { LANGS } from '@shared/langs';
import type { Lang } from '@shared/paper';
import { speechRate, voiceChoice } from '../state/prefs';
import { downloadBytes, downloadVoice, noticeOnce, piperProgress, piperSpeak, piperStop, piperStored, piperSupported } from './piper';
import { defaultPiperVoice, mb, piperVoiceById, piperVoicesFor, type PiperVoice } from './piper-voices';
import { sayable } from './reading';
import { hasSynthesis } from './support';
import { chooseReader, chooseVoice, rankVoices, voiceLabel, type Reader } from './voices';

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

/** The browser voices that can read this language, most natural first (for choosing one in Settings). */
export async function voicesFor(lang: Lang): Promise<SpeechSynthesisVoice[]> {
  await voicesReady();
  return rankVoices(voices, lang, isOffline());
}

/**
 * A reading voice chosen in Settings: "piper:<id>", a browser voice's name, or null (the best
 * available). Heard straight away; a Piper voice not yet on this laptop is downloaded first.
 */
export function chooseReadingVoice(lang: Lang, choice: string | null) {
  const next = { ...voiceChoice.value };
  if (choice) next[lang] = choice;
  else delete next[lang];
  voiceChoice.value = next;
  const piper = choice ? piperVoiceById(choice) : null;
  if (piper && !piperStored.value.has(piper.id)) {
    void downloadVoice(piper).then((ok) => {
      if (ok && voiceChoice.value[lang] === choice) void speak(SAMPLE[lang], lang);
    });
    return;
  }
  void speak(SAMPLE[lang], lang);
}

/** A reading speed chosen in Settings, heard straight away. */
export function chooseRate(rate: number, lang: Lang = 'en') {
  speechRate.value = rate;
  void speak(SAMPLE[lang], lang);
}

/** Who reads this language aloud now (or with this choice), and a Piper voice to download for it, if any. */
export function readerFor(lang: Lang, chosen: string | undefined = voiceChoice.value[lang]) {
  return chooseReader({
    lang,
    browser: hasSynthesis ? voices : [],
    offline: isOffline(),
    chosen,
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
  return readerLabel(readerFor(lang).reader) ?? 'Best available';
}

const readerLabel = (r: Reader) => (r.kind === 'piper' ? `${r.voice.name} (on this laptop)` : r.kind === 'browser' ? voiceLabel(r.voice) : null);

/** "Best available: Rohan (on this laptop)": who reads when the student has not chosen. */
export function bestVoiceLabel(lang: Lang): string {
  const who = readerLabel(readerFor(lang, undefined).reader);
  return who ? `Best available: ${who}` : 'Best available';
}

/** The browser voice that would read this language with no internet, or null. */
export async function offlineVoice(lang: Lang): Promise<SpeechSynthesisVoice | null> {
  await voicesReady();
  return chooseVoice(voices, lang, true);
}

export const hasHindiVoice = () => !!pickVoice('hi') || piperVoicesFor('hi').some((v) => piperStored.value.has(v.id));

/** Splits long text at sentence ends (never inside "3.5") so Chrome does not cut speech off after ~15 seconds. */
function chunks(text: string): string[] {
  const parts = text.split(/(?<=[.!?।])\s+/);
  const out: string[] = [];
  let cur = '';
  for (const p of parts) {
    if (cur.length + p.length > 180 && cur) {
      out.push(cur.trim());
      cur = '';
    }
    cur += `${p} `;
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
  // Every voice reads what should be said: "H 2 O", "x squared", "3 times 10 to the power 8".
  const said = sayable(clean, lang);
  speaking.value = true;
  speechHooks.before();
  try {
    if (reader.kind === 'browser') {
      await speakBrowser(said, reader.voice, alive);
      return true;
    }
    try {
      await piperSpeak(reader.voice, said, speechRate.value, alive);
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
      await speakBrowser(said, fallback.voice, alive);
      return true;
    }
  } finally {
    if (alive()) {
      speaking.value = false;
      speechHooks.after();
    }
  }
}

/**
 * Reads text with one voice ("piper:<id>" or a browser voice's name) and no stand-in, so voices
 * can be compared by ear. Resolves false if that voice cannot read here.
 */
export async function speakWith(text: string, lang: Lang, choice: string): Promise<boolean> {
  const clean = text.trim();
  if (!clean) return false;
  await voicesReady();
  const my = ++generation;
  const alive = () => my === generation;
  silence();
  const piper = piperVoiceById(choice);
  const browser = piper ? null : (voices.find((v) => v.name === choice) ?? null);
  if (piper ? !piperStored.value.has(piper.id) : !browser) return false;
  speaking.value = true;
  speechHooks.before();
  try {
    if (browser) await speakBrowser(sayable(clean, lang), browser, alive);
    else await piperSpeak(piper!, sayable(clean, lang), speechRate.value, alive);
    return true;
  } catch {
    return false;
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
