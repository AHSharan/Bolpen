import type { Scene } from './scene';

export interface Sentence {
  id: string;
  text: string;
  utteranceIds: string[];
  /** Words the speech engine was unsure about and the student has not checked yet. */
  uncertain: string[];
  /** True until the sentence ends with . ? ! or । */
  open: boolean;
  /** Letters dictated one by one inside this sentence. */
  spelled?: boolean;
}

export interface Paragraph {
  id: string;
  sentences: Sentence[];
  /** Started with "new line" rather than "new paragraph" (no gap above). */
  line?: boolean;
  /** A numbered point the student started ("first point …", "point 2 …"), shown as "2." before it. */
  point?: number;
}

export interface TextBlock {
  kind: 'text';
  id: string;
  paragraphs: Paragraph[];
}

export interface MathLine {
  id: string;
  /** The words as heard, after clean-up. */
  words: string;
  latex: string;
  spoken: string;
  utteranceIds: string[];
  ok: boolean;
  /** A line that mixes words and maths ("By Pythagoras theorem, AC² = AB² + BC²"), in order. */
  parts?: ({ t: 'text'; text: string } | { t: 'math'; latex: string })[];
}

export interface MathBlock {
  kind: 'math';
  id: string;
  lines: MathLine[];
  /** Set by "next step": the next utterance starts a new line. */
  newLineNext?: boolean;
}

export interface DiagramStep {
  utteranceId: string;
  explanation: string;
}

export interface DiagramBlock {
  kind: 'diagram';
  id: string;
  scene: Scene;
  steps: DiagramStep[];
}

export type Block = TextBlock | MathBlock | DiagramBlock;

export interface Answer {
  questionId: string;
  blocks: Block[];
  /** Multiple choice: the ticked option's letter ("B"). Text blocks are the rough work. */
  choice?: string;
  /** Multiple select: the ticked options' letters, in order (["A", "C"]). Text blocks are the rough work. */
  choices?: string[];
  /** Numerical answer: the number entered, as written ("-2.5"). Text blocks are the rough work. */
  number?: string;
}

export type Answers = Record<string, Answer>;

/**
 * Where a question's rough work is kept in the answers ("Q3~rough"). It is part of the signed
 * record, like a rough sheet that is collected after the exam, but it is never marked.
 */
export const roughKey = (questionId: string) => `${questionId}~rough`;
