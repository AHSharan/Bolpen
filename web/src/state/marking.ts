import type { Answer, Answers } from '@shared/answers';
import type { Bundle } from '@shared/bundle';
import { keyMatches, type AnswerKey } from '@shared/marks';
import { isObjective, type Paper, type Question } from '@shared/paper';
import { isAnswered } from './editor';

// The teacher's marking view (ui/screens/teacher/Marking.tsx): which questions the teacher marks,
// the running total, the next answer to mark, quick comments, and the calls to the server
// (server/teacher-marks.ts). Marks live beside the answer sheet, never inside it.

export interface MarkingInfo {
  marks: Record<string, number>;
  comments: Record<string, string>;
  /** The answer key of the exam's paper (choice and number questions). */
  key: AnswerKey;
  /** The marking guide of the exam's paper, by question id (guide: lines). */
  guide: Record<string, string>;
  /** The questions the teacher marks: all the key does not. */
  teacherMarks: string[];
}

async function json<T>(res: Response): Promise<T> {
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || `Request failed (${res.status})`);
  return body as T;
}
const sheetUrl = (id: string) => `/api/submissions/${encodeURIComponent(id)}`;

export const markingApi = {
  load: (id: string) => fetch(`${sheetUrl(id)}/marking`).then((r) => json<MarkingInfo>(r)),
  save: (id: string, qid: string, body: { mark?: number | null; comment?: string | null }) =>
    fetch(`${sheetUrl(id)}/marks/${encodeURIComponent(qid)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }).then((r) => json<Pick<MarkingInfo, 'marks' | 'comments'>>(r)),
};

/** On the question strip: marked by the key, marked by the teacher, to mark, or left blank. */
export type QuestionState = 'auto' | 'marked' | 'to-mark' | 'blank';

export function questionState(q: Question, a: Answer | undefined, info: Pick<MarkingInfo, 'marks' | 'teacherMarks'>): QuestionState {
  if (!info.teacherMarks.includes(q.id)) return 'auto';
  if (typeof info.marks[q.id] === 'number') return 'marked';
  return isAnswered(a) ? 'to-mark' : 'blank';
}

/** The key's mark for a question it covers. */
export function keyMark(q: Question, a: Answer | undefined, key: AnswerKey): number {
  const k = key[q.id];
  return k && isObjective(q.mode) && keyMatches(q.mode, k, a) ? q.marks : 0;
}

/** The marks so far: the key's, and the teacher's for each written answer marked. */
export function runningTotal(paper: Pick<Paper, 'questions'>, answers: Answers, info: Pick<MarkingInfo, 'marks' | 'teacherMarks' | 'key'>) {
  let got = 0;
  let left = 0;
  for (const q of paper.questions) {
    if (!info.teacherMarks.includes(q.id)) got += keyMark(q, answers[q.id], info.key);
    else if (typeof info.marks[q.id] === 'number') got += info.marks[q.id];
    else left++;
  }
  return { got, outOf: paper.questions.reduce((n, q) => n + q.marks, 0), left };
}

/** The next question still to mark after `from` (going round), or undefined when all are marked. */
export function nextToMark(
  paper: Pick<Paper, 'questions'>,
  answers: Answers,
  info: Pick<MarkingInfo, 'marks' | 'teacherMarks'>,
  from: string,
): string | undefined {
  const qs = paper.questions;
  const at = qs.findIndex((q) => q.id === from);
  for (let i = 1; i <= qs.length; i++) {
    const q = qs[(at + i) % qs.length];
    const s = questionState(q, answers[q.id], info);
    if (s === 'to-mark' || s === 'blank') return q.id;
  }
  return undefined;
}

/** The first question to open: the one asked for, else the first to mark, else the first. */
export function firstQuestion(
  paper: Pick<Paper, 'questions'>,
  answers: Answers,
  info: Pick<MarkingInfo, 'marks' | 'teacherMarks'>,
  asked: string,
): string | undefined {
  if (paper.questions.some((q) => q.id === asked)) return asked;
  const last = paper.questions[paper.questions.length - 1]?.id;
  return (last && nextToMark(paper, answers, info, last)) ?? paper.questions[0]?.id;
}

/** A number key as a mark for a question worth `max`, or null when it is not one. */
export function markFromKey(key: string, max: number): number | null {
  if (!/^[0-9]$/.test(key)) return null;
  const n = Number(key);
  return n <= max ? n : null;
}

export const QUICK_COMMENTS = ['Well explained', 'A step is missing', 'Check the units', 'Answer every part', 'Label the diagram'];

/** Adds a quick comment to the comment, or takes it out when it is there. */
export function toggleComment(text: string, phrase: string): string {
  const parts = text
    .split(/\.\s*/)
    .map((p) => p.trim())
    .filter(Boolean);
  const i = parts.findIndex((p) => p.toLowerCase() === phrase.toLowerCase());
  if (i >= 0) parts.splice(i, 1);
  else parts.push(phrase);
  return parts.length ? `${parts.join('. ')}.` : '';
}
export const hasComment = (text: string, phrase: string) =>
  text
    .split(/\.\s*/)
    .map((p) => p.trim().toLowerCase())
    .includes(phrase.toLowerCase());

/** One thing the student said (or typed) while on a question, from the record. */
export interface SaidLine {
  id?: string;
  text: string;
  typed: boolean;
  /** Bolpen was not sure it heard this right. */
  unsure: boolean;
  audio: boolean;
}

/** Below this, the recogniser's guess is shown as unsure. */
export const UNSURE_BELOW = 0.6;

/** What the student said while on a question, in order: what the answer was written from. */
export function saidFor(bundle: Pick<Bundle, 'events'>, qid: string): SaidLine[] {
  return bundle.events
    .filter(
      (e) => (e.type === 'utterance' || e.type === 'typed_input') && e.questionId === qid && typeof e.data?.transcript === 'string' && e.data.transcript.trim(),
    )
    .map((e) => ({
      id: e.utteranceId,
      text: String(e.data.transcript).trim(),
      typed: e.type === 'typed_input',
      unsure: e.type === 'utterance' && typeof e.data.confidence === 'number' && e.data.confidence > 0 && e.data.confidence < UNSURE_BELOW,
      audio: !!e.audioSha256,
    }));
}
