import type { Answer } from '@shared/answers';
import { LANGS, type Lang } from '@shared/langs';
import type { Mode } from '../interpreter/types';
import { punctuateAt } from './textedit';

// Full stops on pauses. A student dictating a paragraph pauses between sentences instead of
// saying "full stop". After a pause, Bolpen ends the sentence with the language's full stop,
// says so in the dock (with Undo) and logs it, so the signed record shows every full stop
// Bolpen added. A fixed rule, no AI: it only ever adds that one mark, never a word.

/** The pause that ends a sentence: this long with no words heard, not even half-heard ones. */
export const PAUSE_FULL_STOP_MS = 1400;

/** A pause ends a sentence only once it has this many words: "the force" is left as it is. */
export const PAUSE_MIN_WORDS = 3;

/** What is going on when the pause ends. */
export interface PauseCtx {
  /** Full stops on pauses are turned on for this exam or notebook. */
  on: boolean;
  mode: Mode;
  paused: boolean;
  spelling: boolean;
  /** Bolpen is waiting for an answer: "yes submit", a numbered choice, a selection, checking words. */
  waiting: boolean;
  /** The student is writing at a cursor inside the answer, not at its end. */
  atCursor: boolean;
}

/** Only plain dictation at the end of a text answer: never in maths or diagrams, paused, spelling or mid-question. */
export function pauseMayEndSentence(c: PauseCtx): boolean {
  return c.on && c.mode === 'text' && !c.paused && !c.spelling && !c.waiting && !c.atCursor;
}

export interface PauseFullStop {
  answer: Answer;
  sentenceId: string;
  mark: string;
  /** The last words before the full stop, for the record ("…light scatters most"). */
  after: string;
}

/** Already ended: . ? ! । (perhaps inside a closing quote or bracket). */
const ENDED = /[.?!।]["”)]*$/;
/** The student said to go on: a comma, colon, semicolon, dash, or an opening bracket or quote. */
const GOES_ON = /[,;:\-–“(‘]$/;

/** A bracket or quote still open: the student is in the middle of it. */
const insideBrackets = (t: string) => t.split('(').length > t.split(')').length || t.split('“').length > t.split('”').length;

/** Words with at least one letter or digit (a lone mark is not a word). */
export function wordsIn(text: string): string[] {
  return text.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w));
}

/** The full stop a pause writes: the language's own (। in Hindi), or "." for words in another script. */
export function fullStopFor(text: string, lang: Lang): string {
  const { script, fullStop } = LANGS[lang];
  return !script || script.test(text) ? fullStop : '.';
}

/**
 * The answer with its last sentence ended by a full stop, or null when a pause adds nothing:
 * the answer does not end with a sentence still open, the sentence already ends with . ? ! ।
 * or with a comma or colon, a bracket or quote is still open, it has fewer than three words,
 * or a new paragraph was just started.
 */
export function pauseFullStop(a: Answer, lang: Lang): PauseFullStop | null {
  const b = a.blocks[a.blocks.length - 1];
  if (!b || b.kind !== 'text') return null;
  const para = b.paragraphs[b.paragraphs.length - 1];
  const s = para?.sentences[para.sentences.length - 1];
  if (!s || !s.open) return null;
  const text = s.text.trimEnd();
  if (ENDED.test(text) || GOES_ON.test(text) || insideBrackets(text) || wordsIn(text).length < PAUSE_MIN_WORDS) return null;
  const mark = fullStopFor(text, lang);
  const r = punctuateAt(a, { sentenceId: s.id, offset: s.text.length }, mark);
  if (!r) return null;
  const words = text.split(/\s+/);
  return { answer: r.answer, sentenceId: s.id, mark, after: `${words.length > 6 ? '…' : ''}${words.slice(-6).join(' ')}` };
}

/**
 * Waits for a pause in speech. arm() once words are written; heard() whenever speech is heard
 * again (half-heard words or a final result), which cancels the wait. After PAUSE_FULL_STOP_MS
 * with nothing heard, onPause runs once. It is given stillQuiet(), to check again just before
 * acting that nothing was heard in the meantime.
 */
export class PauseWatch {
  private timer: ReturnType<typeof setTimeout> | null = null;
  private heardCount = 0;
  private readonly onPause: (stillQuiet: () => boolean) => void;
  private readonly ms: number;

  constructor(onPause: (stillQuiet: () => boolean) => void, ms = PAUSE_FULL_STOP_MS) {
    this.onPause = onPause;
    this.ms = ms;
  }

  arm() {
    this.cancel();
    const at = this.heardCount;
    this.timer = setTimeout(() => {
      this.timer = null;
      this.onPause(() => this.heardCount === at);
    }, this.ms);
  }

  heard() {
    this.heardCount++;
    this.cancel();
  }

  cancel() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }

  get waiting(): boolean {
    return this.timer !== null;
  }
}
