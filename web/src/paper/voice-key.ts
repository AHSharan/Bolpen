import { sha256Hex } from '@shared/hash';
import { speechLangFor, type Lang } from '@shared/langs';
import type { Question } from '@shared/paper';
import type { PictureDescriptions } from '@shared/access';
import { sayable } from '../speech/reading';
import { questionToSpeech } from './speech';

// A question's voice made before the exam (with ElevenLabs, on the server) is stored under a name
// worked out from exactly the words it says and their language. The exam works out the same name
// from the question on screen, so it plays the made voice only when the words are the same.

/** The words a question is read with, as a voice should say them, and their language. */
export function questionVoiceText(q: Question, pictures: PictureDescriptions = 'off'): { text: string; lang: Lang } {
  const lang = speechLangFor(q.text, q.lang);
  return { text: sayable(questionToSpeech(q, pictures), lang), lang };
}

/** The made voice's file name (without ".mp3"): 64 hex characters. */
export function voiceKey(text: string, lang: Lang): Promise<string> {
  return sha256Hex(`bolpen-question-voice-1\n${lang}\n${text}`);
}

export const VOICE_KEY = /^[0-9a-f]{64}$/;
