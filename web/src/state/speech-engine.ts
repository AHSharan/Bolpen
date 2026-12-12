import { effect, signal } from '@preact/signals';
import { api } from '../api';
import { serverConfig } from './setup';

// Which speech engine listens: Chrome's own (the default), or ElevenLabs when the student chose
// it in Settings and this server can offer it.

export type SpeechChoice = 'chrome' | 'eleven';

const KEY = 'bolpen.speechEngine';
function saved(): SpeechChoice {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '""') === 'eleven' ? 'eleven' : 'chrome';
  } catch {
    return 'chrome';
  }
}

export const speechChoice = signal<SpeechChoice>(saved());
effect(() => {
  try {
    localStorage.setItem(KEY, JSON.stringify(speechChoice.value));
  } catch {
    /* private mode: kept until the tab closes */
  }
});

/** ElevenLabs stopped working since it was last chosen: Chrome listens until it is chosen again. */
export const elevenFailed = signal(false);

/** Settings offers the choice only when the server has a key for it. */
export const elevenOffered = () => !!serverConfig.value.elevenLabs;
export const wantsEleven = () => elevenOffered() && speechChoice.value === 'eleven' && !elevenFailed.value;

/** A single-use token for one speech session: the key itself never leaves the server. */
export const elevenToken = () => api.elevenToken();

export const FELL_BACK = 'ElevenLabs stopped working, so Chrome is listening now. Keep speaking.';
