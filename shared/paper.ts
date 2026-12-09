export type QuestionMode = 'text' | 'maths' | 'diagram' | 'mcq' | 'msq' | 'nat';

/**
 * Questions answered by picking or by a number rather than by writing: multiple choice (one
 * option), multiple select (one or more options) and numerical answer (one number). Anything said
 * on them that is not the answer is rough work, written as text.
 */
export const isObjective = (mode: QuestionMode) => mode === 'mcq' || mode === 'msq' || mode === 'nat';

/** A question whose options are listed on the paper (multiple choice or multiple select). */
export const hasOptions = (mode: QuestionMode) => mode === 'mcq' || mode === 'msq';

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
  /** Multiple choice or multiple select: the options, in order (A, B, C …). The student ticks one (or, for multiple select, one or more); spoken working is rough work. */
  options?: string[];
}

export interface Paper {
  title: string;
  questions: Question[];
}
