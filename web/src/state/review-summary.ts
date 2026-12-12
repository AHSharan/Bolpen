import type { Answer } from '@shared/answers';
import { isObjective, type Question } from '@shared/paper';
import { hasAnswer } from './editor';

// What the review page says about each answer: how much is there, and whether it looks as if the
// student stopped part way. Counting only: Bolpen never judges whether an answer is right.

export interface Wrote {
  words: number;
  steps: number;
  parts: number;
  labels: number;
  /** The ticked options or the number, as given. */
  given: string;
  /** The first words of it, to recognise it by. */
  start: string;
}

/** Words in any script: a vowel sign or a joiner is part of its word ("पौधे" is one). */
export const wordCount = (t: string) => (t.match(/[\p{L}\p{M}\p{N}\u200c\u200d]+(?:['’.][\p{L}\p{M}\p{N}]+)*/gu) ?? []).length;

export function wrote(q: Question, a: Answer | undefined): Wrote {
  const w: Wrote = { words: 0, steps: 0, parts: 0, labels: 0, given: '', start: '' };
  if (!a) return w;
  if (isObjective(q.mode)) {
    w.given = q.mode === 'mcq' ? (a.choice ?? '') : q.mode === 'msq' ? (a.choices ?? []).join(', ') : (a.number ?? '').replace(/^-/, '−');
    return w;
  }
  const text: string[] = [];
  for (const b of a.blocks) {
    if (b.kind === 'text') for (const p of b.paragraphs) for (const s of p.sentences) text.push(s.text);
    else if (b.kind === 'math') w.steps += b.lines.filter((l) => l.words.trim()).length;
    else
      for (const i of b.scene.items) {
        if (i.kind === 'label') w.labels++;
        else w.parts++;
      }
  }
  w.words = wordCount(text.join(' '));
  w.start = text.join(' ').slice(0, 90);
  return w;
}

/** The last sentence has no full stop, question mark or danda: the student may have been in the middle of it. */
function openEnded(a: Answer): boolean {
  const last = a.blocks[a.blocks.length - 1];
  if (last?.kind !== 'text') return false;
  const p = last.paragraphs[last.paragraphs.length - 1];
  const s = p?.sentences[p.sentences.length - 1];
  return !!s && !/[.!?।॥:)\]]["'”’]?\s*$/.test(s.text);
}

/**
 * An answer that may be unfinished, by its length for the marks: fewer than about five words a
 * mark, one line of working for two marks or more, a drawing of fewer than two parts, or a last
 * sentence left open. Never an empty one (that is "no answer"), a tick or a number.
 */
export function mayBeUnfinished(q: Question, a: Answer | undefined): boolean {
  if (!a || isObjective(q.mode) || !hasAnswer(q, a)) return false;
  const w = wrote(q, a);
  const drawn = w.parts + w.labels;
  if (w.steps && w.steps < 2 && q.marks >= 2 && !w.words && !drawn) return true;
  if (drawn && drawn < 2 && !w.words && !w.steps) return true;
  if (w.words && !w.steps && !drawn && w.words < Math.min(30, q.marks * 5)) return true;
  return openEnded(a);
}
