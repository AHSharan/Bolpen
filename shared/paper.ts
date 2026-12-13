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
  /** Marks lost for a wrong answer, on a choice or number question (1 for JEE Main's −1, 1/3 for GATE's). */
  negative?: number;
}

/** A type of question within a part ("Section A, Multiple choice"). Title "" when the part is not divided. */
export interface PaperSection {
  title: string;
  instructions?: string;
  /** The ids of its questions, in order. */
  questions: string[];
}

/** A part of the paper, usually a subject. Title "" for a paper that is only divided into sections. */
export interface PaperPart {
  title: string;
  instructions?: string;
  sections: PaperSection[];
}

export interface Paper {
  title: string;
  questions: Question[];
  /** The paper's parts (see shared/parts.ts). Left out when the paper has none: it is then one part. */
  parts?: PaperPart[];
}
