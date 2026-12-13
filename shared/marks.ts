import type { Answer, Answers } from './answers';
import { isObjective, OPTION_LETTERS, type Paper, type QuestionMode } from './paper';

/**
 * The right answers to a paper's choice and number questions, by question id: "B", "A,C" or a
 * number ("12.5") or range ("0.16 to 0.17"). Kept apart from the paper so a student never gets it.
 */
export type AnswerKey = Record<string, string>;

const NUM = /^-?\d+(?:\.\d+)?$/;

/** The key written in a standard form, or a sentence saying what is wrong with it. */
export function readKey(mode: QuestionMode, value: string, options: number): { key: string } | { error: string } {
  const v = value.trim();
  if (!isObjective(mode)) return { error: 'a written answer is marked by the teacher, so it has no answer line.' };
  if (mode === 'nat') {
    const m = /^(-?\d+(?:\.\d+)?)(?:\s*(?:to|-|–)\s*(-?\d+(?:\.\d+)?))?$/i.exec(v);
    if (!m) return { error: 'the answer must be a number, or a range like "0.16 to 0.17".' };
    return { key: m[2] ? `${Math.min(+m[1], +m[2])} to ${Math.max(+m[1], +m[2])}` : m[1] };
  }
  const letters = v
    .toUpperCase()
    .split(/[\s,]+/)
    .filter(Boolean);
  const known = OPTION_LETTERS.slice(0, options);
  if (!letters.length || letters.some((l) => l.length !== 1 || !known.includes(l)))
    return { error: `the answer must be option letters from A to ${known.at(-1) ?? 'A'}.` };
  if (mode === 'mcq' && letters.length > 1) return { error: 'a multiple-choice question has one option as its answer.' };
  return { key: [...new Set(letters)].sort().join(',') };
}

/** Whether a student's answer is the key's. */
export function keyMatches(mode: QuestionMode, key: string, a: Answer | undefined): boolean {
  if (!a) return false;
  if (mode === 'mcq') return a.choice === key;
  if (mode === 'msq') return !!a.choices?.length && [...new Set(a.choices)].sort().join(',') === key;
  if (mode === 'nat') {
    const n = a.number?.trim() ?? '';
    if (!NUM.test(n)) return false;
    const [lo, hi] = key.split(' to ').map(Number);
    return hi === undefined ? +n === lo : +n >= lo && +n <= hi;
  }
  return false;
}

/** Whether the student gave an answer at all, right or wrong. */
export function isAnswered(mode: QuestionMode, a: Answer | undefined): boolean {
  return mode === 'mcq' ? !!a?.choice : mode === 'msq' ? !!a?.choices?.length : mode === 'nat' ? !!a?.number?.trim() : false;
}

export interface SheetMarks {
  /** Marks given by the key, less those lost for wrong answers: it can be below zero. */
  auto: number;
  /** The marks of the questions the key covers. */
  autoOutOf: number;
  /** Questions the key does not cover: the teacher marks them. */
  toMark: number;
  /** The paper's total. */
  outOf: number;
}

/** Marks the questions the key covers; GATE-style, a multiple-select answer counts only when every option is right. */
export function markSheet(paper: Paper, answers: Answers, key: AnswerKey): SheetMarks {
  const m: SheetMarks = { auto: 0, autoOutOf: 0, toMark: 0, outOf: 0 };
  for (const q of paper.questions) {
    m.outOf += q.marks;
    const k = key[q.id];
    if (!k || !isObjective(q.mode)) {
      m.toMark++;
      continue;
    }
    m.autoOutOf += q.marks;
    if (keyMatches(q.mode, k, answers[q.id])) m.auto += q.marks;
    // A wrong answer can lose marks (JEE Main, GATE); a question left alone never does.
    else if (q.negative && isAnswered(q.mode, answers[q.id])) m.auto -= q.negative;
  }
  m.auto = Math.round(m.auto * 100) / 100 || 0;
  return m;
}
