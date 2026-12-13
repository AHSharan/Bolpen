import { editDistance } from '../interpreter/fuzzy';
import { lexMath } from '../interpreter/math/lexer';
import { commandKey } from '../interpreter/normalise';

// Pure helpers for calibration: scoring, alignment and the settings they lead to.

/** Three short sentences to read aloud: two in ordinary words, one in maths. */
export const SENTENCES = [
  { kind: 'english' as const, show: 'We see lightning before we hear thunder.', say: 'We see lightning before we hear thunder.' },
  { kind: 'english' as const, show: 'Light travels much faster than sound.', say: 'Light travels much faster than sound.' },
  { kind: 'maths' as const, show: 'x square plus 2 x equals 15', say: 'x square plus 2 x equals 15' },
];

const NUM_WORD: Record<string, string> = { zero: '0', one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9', ten: '10', fifteen: '15' };

/** Words for comparing: lower case, no punctuation, number words as digits. */
export function wordsOf(s: string): string[] {
  return commandKey(s)
    .split(' ')
    .filter(Boolean)
    .map((w) => NUM_WORD[w] ?? w);
}

/** Word error rate (0 = perfect, 1 = everything wrong), capped at 1. */
export function wer(expected: string[], heard: string[]): number {
  if (!expected.length) return heard.length ? 1 : 0;
  return Math.min(1, editDistance(expected, heard) / expected.length);
}

/** Maths is compared on grammar tokens, so "x²" and "x square" count as the same. */
export function mathsWer(expected: string, heard: string): number {
  const a = lexMath(expected).tokens.map((t) => t.tok);
  const b = lexMath(heard).tokens.map((t) => t.tok);
  return wer(a, b);
}

/** Word alignment (Levenshtein backtrace): pairs of [expected, heard], null for gaps. */
export function align(expected: string[], heard: string[]): [string | null, string | null][] {
  const n = expected.length;
  const m = heard.length;
  const d = Array.from({ length: n + 1 }, (_, i) => Array.from({ length: m + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
  for (let i = 1; i <= n; i++)
    for (let j = 1; j <= m; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (expected[i - 1] === heard[j - 1] ? 0 : 1));
  const out: [string | null, string | null][] = [];
  let i = n;
  let j = m;
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && d[i][j] === d[i - 1][j - 1] + (expected[i - 1] === heard[j - 1] ? 0 : 1)) {
      out.push([expected[i - 1], heard[j - 1]]);
      i--;
      j--;
    } else if (i > 0 && d[i][j] === d[i - 1][j] + 1) {
      out.push([expected[i - 1], null]);
      i--;
    } else {
      out.push([null, heard[j - 1]]);
      j--;
    }
  }
  return out.reverse();
}

/**
 * Personal corrections: when a maths or command word was heard as a different word
 * (e.g. "theta" heard as "data"). Used ONLY in maths mode, never on answer text.
 * A heard word the maths grammar already understands is never remapped.
 */
export function deriveCorrections(expectedText: string, heardText: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [e, h] of align(wordsOf(expectedText), wordsOf(heardText))) {
    if (!e || !h || e === h) continue;
    if (/^\d+$/.test(h) || /^\d+$/.test(e)) continue;
    const heardKnown = lexMath(h).unknown.length === 0;
    const expectedKnown = lexMath(e).unknown.length === 0;
    if (!heardKnown && expectedKnown) out[h] = e;
  }
  return out;
}

/**
 * Pause tolerance from speaking rate: the slower someone speaks, the longer Bolpen
 * waits before treating a pause as the end of what they said. 600 to 2500 ms.
 */
export function pauseWindow(totalWords: number, totalSpeechMs: number): number {
  if (!totalWords || totalSpeechMs <= 0) return 1000;
  const wps = totalWords / (totalSpeechMs / 1000);
  // About 2.6 words a second -> 900 ms; 1.5 -> 1600 ms; very slow -> 2500 ms.
  const ms = 900 + (2.6 - wps) * 650;
  return Math.round(Math.max(600, Math.min(2500, ms)) / 50) * 50;
}

export function snrDb(speechRms: number, noiseRms: number): number | null {
  if (!speechRms || !noiseRms) return null;
  return Math.round(20 * Math.log10(speechRms / noiseRms) * 10) / 10;
}

/** How much of a sentence was heard right, 0 to 1. Maths is compared as maths: "x²" is "x square". */
export function heardRight(sentence: { kind: 'english' | 'maths'; say: string }, heard: string): number {
  return 1 - (sentence.kind === 'maths' ? mathsWer(sentence.say, heard) : wer(wordsOf(sentence.say), wordsOf(heard)));
}

export interface Misheard {
  /** The word that was read. */
  word: string;
  /** What the speech engine made of it. */
  heard: string;
}

/**
 * Words that came back as a different, similar word ("faster" as "fester"). Bolpen then tells the
 * speech engine to listen for the right one. It never changes a word in an answer by itself.
 */
export function misheard(expectedText: string, heardText: string): Misheard[] {
  const out: Misheard[] = [];
  for (const [word, heard] of align(wordsOf(expectedText), wordsOf(heardText))) {
    if (!word || !heard || word === heard || /\d/.test(word + heard) || word.length < 3) continue;
    // A quite different word is a gap or a guess, not this word said in the student's way.
    if (editDistance([...word], [...heard]) > Math.ceil(word.length / 2)) continue;
    if (!out.some((m) => m.word === word)) out.push({ word, heard });
  }
  return out;
}
