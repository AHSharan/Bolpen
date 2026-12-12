import type { PictureDescriptions } from '@shared/access';
import type { Question } from '@shared/paper';
import { questionToSpeech } from '../paper/speech';
import { questionVoiceText, voiceKey } from '../paper/voice-key';
import { lastSpoken, speaking, speechHooks, stopSpeaking } from '../speech/speaker';
import { speechRate } from './prefs';

// The exam plays a question's voice made before the exam (server/question-voice.ts) when the paper
// has one; otherwise the question is read with Piper as before. Only Bolpen's own server is asked,
// never ElevenLabs. While the made voice plays the microphone waits, as it does for Piper, and
// anything said aloud after it (or "stop reading") stops it.

export const voiceUrl = (key: string) => `/api/question-audio/${key}.mp3`;

/** Whether each made voice exists, asked once per page for the whole paper. */
const asked = new Map<string, Promise<boolean>>();
const paperKeys = new WeakMap<Question[], Promise<string[]>>();

let playing: { audio: HTMLAudioElement; said: object } | null = null;

/** The page can play sound files (not in unit tests or very old browsers). */
export const canPlayMadeVoice = () => typeof Audio !== 'undefined' && typeof fetch !== 'undefined';

/** A made voice is playing now (counted as sound, so listening is not given up as stuck). */
export const madeVoicePlaying = () => !!playing && !playing.audio.paused;

function keyOf(q: Question, pictures: PictureDescriptions = 'off') {
  const { text, lang } = questionVoiceText(q, pictures);
  return voiceKey(text, lang);
}

/** One request for every question not asked about yet. Offline, or on an error, the questions are read with Piper. */
function lookUp(keys: string[]) {
  const fresh = [...new Set(keys)].filter((k) => !asked.has(k));
  if (!fresh.length) return;
  const have = fetch('/api/question-audio/have', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ keys: fresh }) })
    .then((r) => (r.ok ? (r.json() as Promise<{ have?: string[] }>) : { have: [] }))
    .then((j) => new Set(j.have ?? []))
    .catch(() => {
      // Asked again next time: the connection may be back.
      for (const k of fresh) asked.delete(k);
      return new Set<string>();
    });
  for (const k of fresh)
    asked.set(
      k,
      have.then((s) => s.has(k)),
    );
}

function stopMadeVoice() {
  if (!playing) return;
  playing.audio.pause();
  playing = null;
}

/** Forgets which voices are made (they are asked about again) and stops one playing. */
export function forgetMadeVoices() {
  asked.clear();
  stopMadeVoice();
}

// speak() and stopSpeaking() do not know about the made voice: a newer reading or "stop" ends it here.
lastSpoken.subscribe((v) => {
  if (playing && v !== playing.said) stopMadeVoice();
});
speaking.subscribe((v) => {
  if (!v && playing) stopMadeVoice();
});

/**
 * Plays the question's made voice. Resolves true when it is playing, or when something newer was
 * said meanwhile (so nothing more should be said); false when the caller should read it with Piper.
 */
export async function playMadeVoice(q: Question, paper: Question[], pictures: PictureDescriptions = 'off'): Promise<boolean> {
  if (!canPlayMadeVoice()) return false;
  const before = lastSpoken.peek();
  const key = await keyOf(q, pictures);
  // The whole paper is asked about with the first question, so the next ones need no wait.
  let keys = paperKeys.get(paper);
  if (!keys) paperKeys.set(paper, (keys = Promise.all(paper.map((x) => keyOf(x)))));
  lookUp([key, ...(await keys)]);
  const made = await asked.get(key);
  // Something newer was said while this was looked up: that stands, and this is not read.
  if (lastSpoken.peek() !== before) return true;
  if (!made) return false;

  stopSpeaking();
  stopMadeVoice();
  const audio = new Audio(voiceUrl(key));
  audio.playbackRate = speechRate.peek();
  const { lang } = questionVoiceText(q, pictures);
  const said = { text: questionToSpeech(q, pictures), lang, voiced: true };
  playing = { audio, said };
  lastSpoken.value = said;
  speaking.value = true;
  speechHooks.before();
  const finish = () => {
    if (playing?.audio !== audio) return;
    playing = null;
    if (speaking.peek()) {
      speaking.value = false;
      speechHooks.after();
    }
  };
  audio.onended = finish;
  audio.onerror = finish;
  try {
    await audio.play();
    return true;
  } catch {
    // Stopped by something said after it: nothing more to say.
    if (playing?.audio !== audio) return true;
    // Sound blocked or the file is damaged: Piper reads it, and this voice is not tried again.
    finish();
    asked.set(key, Promise.resolve(false));
    return false;
  }
}
