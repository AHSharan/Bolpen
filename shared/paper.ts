export type QuestionMode = 'text' | 'maths' | 'diagram';
export type Lang = 'en' | 'hi';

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
}

export interface Paper {
  title: string;
  questions: Question[];
}
