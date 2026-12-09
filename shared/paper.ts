export type QuestionMode = 'text' | 'maths' | 'diagram' | 'mcq';

/** Option letters for multiple-choice questions. */
export const OPTION_LETTERS = 'ABCDEFGH';
import type { Lang } from './langs';
export type { Lang };

export interface Question {
  id: string; // "Q1"
  number: number;
  marks: number;
  lang: Lang;
  mode: QuestionMode;
  text: string;
  vocab: string[];
  /** Optional blank outline the student labels (e.g. "heart"). Never an answer diagram. */
  outline?: string;
  /** Optional picture of the question as printed (a JPEG data URL cut from a photo or scan of the paper). */
  image?: string;
  /** The picture described in words by the teacher, for students who cannot see it: a short version ("describe:")… */
  describe?: string;
  /** …and a detailed one ("describe-more:"). Written by people, never generated. */
  describeMore?: string;
  /** Multiple choice: the options, in order (A, B, C …). The student ticks one; spoken working is rough work. */
  options?: string[];
}

export interface Paper {
  title: string;
  questions: Question[];
}
