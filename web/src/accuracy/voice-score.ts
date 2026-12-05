import type { Lang } from '@shared/langs';

// Scoring a phrase read aloud: how many of its words Chrome heard right, and whether what Bolpen
// then wrote was right. Pure, so the replay test can use it.

/** One phrase read aloud on the Accuracy page. */
export interface Take {
  /** The phrase (matches Phrase.say). */
  say: string;
  lang?: Lang;
  /** Chrome's best guess, which Bolpen uses. */
  heard: string;
  /** Chrome's other guesses. */
  alternatives: string[];
  confidence: number;
  /** Words Chrome heard right, 0 to 100. */
  words: number;
  /** Bolpen wrote (or did) exactly the right thing. */
  pass: boolean;
  /** Bolpen would have been right with one of Chrome's other guesses. */
  altPass?: boolean;
  /** From the end of speech to the result, in ms (when Chrome reports it). */
  ms?: number;
}

/** A real-voice session, saved from the Accuracy page into tests/accuracy/recordings. */
export interface Recording {
  recordedAt: string;
  browser: string;
  /** Microphone, room, accent: whatever the person wants to note. */
  note?: string;
  takes: Take[];
}

const wordsOf = (s: string) =>
  s
    .normalize('NFC')
    .toLowerCase()
    .replace(/[.,?!।;:"“”‘’()]/g, ' ')
    .replace(/[‌‍]/g, '')
    .split(/\s+/)
    .filter(Boolean);

/** Words heard right, 0 to 100: 100 minus the word error rate (substitutions, missing and extra words). */
export function wordAccuracy(expected: string, heard: string): number {
  const a = wordsOf(expected);
  const b = wordsOf(heard);
  if (!a.length) return b.length ? 0 : 100;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  const errors = prev[b.length];
  return Math.max(0, Math.round((1 - errors / a.length) * 1000) / 10);
}

export function summarise(takes: Take[]) {
  const n = takes.length;
  const pct = (k: number) => (n ? Math.round((k / n) * 1000) / 10 : 0);
  return {
    takes: n,
    endToEnd: pct(takes.filter((t) => t.pass).length),
    words: n ? Math.round((takes.reduce((s, t) => s + t.words, 0) / n) * 10) / 10 : 0,
    altWouldFix: takes.filter((t) => !t.pass && t.altPass).length,
  };
}
