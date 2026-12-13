import { isObjective, type Paper, type PaperPart, type PaperSection, type Question } from './paper';

// A paper's parts: Paper → Part (a subject: Physics) → Section (a type of question within it:
// Section A, multiple choice) → Question. The questions stay one list, numbered through the paper;
// the parts say which belong together. A paper without parts is one part.

/** The paper's parts in order. A paper written before parts, or without them, is one part with one section. */
export function partsOf(paper: Pick<Paper, 'parts' | 'questions'>): PaperPart[] {
  return paper.parts?.length ? paper.parts : [{ title: '', sections: [{ title: '', questions: paper.questions.map((q) => q.id) }] }];
}

/** A group with a tab of its own: a part, or a section when the paper is one part in sections (CBSE's A to E). */
export interface Tab {
  title: string;
  /** The question ids in it, in order. */
  questions: string[];
}

/** The tabs over the paper: its parts, or the sections of its only part. One tab means none are needed. */
export function tabsOf(paper: Pick<Paper, 'parts' | 'questions'>): Tab[] {
  const parts = partsOf(paper);
  if (parts.length > 1) return parts.map((p, i) => ({ title: partName(p, i), questions: p.sections.flatMap((s) => s.questions) }));
  return parts[0].sections.map((s, i) => ({ title: sectionName(s, i), questions: s.questions }));
}

const letter = (i: number) => String.fromCharCode(65 + i);
export const partName = (p: PaperPart, i: number) => p.title || `Part ${letter(i)}`;
export const sectionName = (s: PaperSection, i: number) => s.title || `Section ${letter(i)}`;

export interface Place {
  part: number;
  section: number;
}

/** Which part and section a question is in. */
export function placeOf(paper: Pick<Paper, 'parts' | 'questions'>, questionId: string): Place {
  const parts = partsOf(paper);
  for (let part = 0; part < parts.length; part++) {
    const section = parts[part].sections.findIndex((s) => s.questions.includes(questionId));
    if (section >= 0) return { part, section };
  }
  return { part: 0, section: 0 };
}

/** The headings that stand before a question on the printed paper: its part's and its section's, when it is the first in them. */
export function headingsBefore(paper: Pick<Paper, 'parts' | 'questions'>, questionId: string): { kind: 'part' | 'section'; title: string; instructions?: string }[] {
  if (!paper.parts?.length) return [];
  const { part, section } = placeOf(paper, questionId);
  const p = paper.parts[part];
  const s = p.sections[section];
  if (s.questions[0] !== questionId) return [];
  return [
    ...(section === 0 && (p.title || p.instructions) ? [{ kind: 'part' as const, title: p.title, instructions: p.instructions }] : []),
    ...(s.title || s.instructions ? [{ kind: 'section' as const, title: s.title, instructions: s.instructions }] : []),
  ];
}

/** Marks lost, as printed: 1, 0.25, and thirds as GATE writes them (1/3, 2/3). */
export function lossText(n: number): string {
  const thirds = Math.round(n * 3);
  return Math.abs(n * 3 - thirds) < 0.02 && thirds % 3 !== 0 ? `${thirds}/3` : String(Math.round(n * 100) / 100);
}

/** "1", "-1", "0.25" or "1/3" → the marks lost, or null when it is not a number of marks. */
export function readLoss(v: string): number | null {
  const m = /^[-−–]?\s*(\d+(?:\.\d+)?)(?:\s*\/\s*(\d+))?$/.exec(v.trim());
  if (!m || m[2] === '0') return null;
  const n = Number(m[1]) / (m[2] ? Number(m[2]) : 1);
  return n <= 100 ? n : null;
}

/** Only choice and number questions lose marks: a written answer is marked by the teacher. */
export const canLose = (q: Pick<Question, 'mode'>) => isObjective(q.mode);
