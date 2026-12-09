import { signal } from '@preact/signals';
import type { Lang } from '@shared/langs';

// Sentences a voice read wrongly, noted on the Compare voices page so the reading layer or its
// fix list (web/src/speech/reading-fixes.ts) can be corrected. Kept in this browser only.

export interface Misread {
  lang: Lang;
  /** The sentence as written. */
  text: string;
  /** What the voice was given to say. */
  said: string;
  /** "piper:<id>" or the browser voice's name. */
  voice: string;
  /** The voice's name as shown. */
  voiceName: string;
  at: string;
}

const KEY = 'bolpen.misread';

function load(): Misread[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '[]') as Misread[];
  } catch {
    return [];
  }
}

export const misreads = signal<Misread[]>(load());

function save(list: Misread[]) {
  misreads.value = list;
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    /* private mode: kept for this visit only */
  }
}

/** Notes a sentence a voice read wrongly; the same sentence and voice once only. */
export function noteMisread(m: Omit<Misread, 'at'>) {
  const rest = misreads.value.filter((x) => !(x.text === m.text && x.voice === m.voice));
  save([...rest, { ...m, at: new Date().toISOString() }]);
}

export function forgetMisread(m: Misread) {
  save(misreads.value.filter((x) => x !== m));
}

/** One line per sentence, to send to whoever fixes the reading. */
export const misreadReport = (list: Misread[]) => list.map((m) => `[${m.lang}] ${m.voiceName}: "${m.text}" (said as "${m.said}")`).join('\n');
