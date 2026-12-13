import { isObjective, type PaperPart, type Question, type QuestionMode } from '@shared/paper';
import { lossText, partName, readLoss, sectionName } from '@shared/parts';

// The lines that put a paper's questions in parts and sections:
//   part: Physics
//   instructions: Attempt every question.                       (optional, for the part or section above it)
//   section: Section A, Multiple choice [4 marks] [mode: mcq] [negative: 1]
// A section's marks, mode and negative marks are for all its questions; a question's own tags win.

const STRUCTURE = /^\s*(part|section|instructions)\s*:\s*(.*)$/i;
export const isStructureLine = (line: string) => STRUCTURE.test(line);

const MODES: QuestionMode[] = ['text', 'maths', 'diagram', 'mcq', 'msq', 'nat'];

export interface SectionRules {
  marks?: number;
  mode?: QuestionMode;
  negative?: number;
}

/** A heading line's name and its rules. Unknown tags are reported by `wrong`. */
export function readHeading(value: string, wrong: (message: string) => void = () => {}): { title: string; rules: SectionRules } {
  const rules: SectionRules = {};
  for (const [, raw] of value.matchAll(/\[([^\]]*)\]/g)) {
    const tag = raw.trim().toLowerCase();
    const marks = /^(\d+)\s*marks?$/.exec(tag);
    const mode = /^mode:\s*(\w+)$/.exec(tag)?.[1] as QuestionMode | undefined;
    const loss = /^negative:\s*(.+)$/.exec(tag)?.[1];
    if (marks) rules.marks = Number(marks[1]);
    else if (mode && MODES.includes(mode)) rules.mode = mode;
    else if (loss !== undefined && readLoss(loss) !== null) rules.negative = readLoss(loss)!;
    else wrong(`unknown tag [${raw.trim()}].`);
  }
  return { title: value.replace(/\[[^\]]*\]/g, '').trim(), rules };
}

/** Reads the parts while parsePaper (parse.ts) reads the questions. */
export class PartReader {
  private parts: PaperPart[] = [];
  private rules: SectionRules = {};
  private partRules: SectionRules = {};
  private losses = new Map<string, number>();
  private early = false;

  /** Takes a part, section or instructions line. False when it is something else. */
  read(line: string, n: number, questions: number, errors: string[]): boolean {
    const m = STRUCTURE.exec(line);
    if (!m) return false;
    const kind = m[1].toLowerCase();
    const part = this.parts.at(-1);
    if (kind === 'instructions') {
      const at = part?.sections.at(-1) ?? part;
      if (!at) errors.push(`Line ${n}: "instructions" must come after a part or a section.`);
      else if (m[2].trim()) at.instructions = at.instructions ? `${at.instructions} ${m[2].trim()}` : m[2].trim();
      return true;
    }
    // Every question belongs somewhere: the first heading comes before the first question.
    if (!part && questions && !this.early) {
      this.early = true;
      errors.push(`Line ${n}: put the first "${kind}:" line before the first question.`);
    }
    const { title, rules } = readHeading(m[2], (msg) => errors.push(`Line ${n}: ${msg}`));
    if (kind === 'part') {
      this.parts.push({ title: title || `Part ${String.fromCharCode(65 + this.parts.length)}`, sections: [] });
      this.partRules = rules;
      this.rules = rules;
    } else {
      if (!part) this.parts.push({ title: '', sections: [] });
      const p = this.parts.at(-1)!;
      p.sections.push({ title: title || `Section ${String.fromCharCode(65 + p.sections.length)}`, questions: [] });
      this.rules = { ...this.partRules, ...rules };
    }
    return true;
  }

  /** What the next question takes from its section, unless its own tags say otherwise. */
  defaults(): SectionRules {
    return this.rules;
  }

  /** Puts the question just read in the current section. `negative` is its own tag, if it has one. */
  add(id: string, negative: number | undefined) {
    const loss = negative ?? this.rules.negative;
    if (loss) this.losses.set(id, loss);
    const part = this.parts.at(-1);
    if (!part) return;
    if (!part.sections.length) part.sections.push({ title: '', questions: [] });
    part.sections.at(-1)!.questions.push(id);
  }

  /** Once every question is read and sorted: the marks each loses, and the paper's parts (none for a paper without). */
  finish(questions: Question[], errors: string[]): PaperPart[] | undefined {
    for (const q of questions) {
      const loss = this.losses.get(q.id);
      // A written question in a section with negative marks loses none: the teacher marks it.
      if (loss && isObjective(q.mode)) q.negative = loss;
    }
    if (!this.parts.length) return undefined;
    this.parts.forEach((p, i) => {
      if (!p.sections.length) errors.push(`${partName(p, i)} has no questions.`);
      p.sections.forEach((s, k) => {
        if (!s.questions.length) errors.push(`${p.title ? `${p.title}, ` : ''}${sectionName(s, k)} has no questions.`);
      });
    });
    // "Next question" goes by number, so the numbers must run through the parts in order.
    const order = this.parts.flatMap((p) => p.sections.flatMap((s) => s.questions));
    const at = order.findIndex((id, i) => id !== questions[i]?.id);
    if (at >= 0 && !this.early && order.length === questions.length) errors.push(`Number the questions in the order of the parts: ${order[at]} comes before ${questions[at].id}.`);
    return this.parts;
  }
}

/** The heading lines before a question, for writing a paper back as text. */
export function headingLines(parts: PaperPart[] | undefined, questionId: string): string[] {
  const out: string[] = [];
  parts?.forEach((p) =>
    p.sections.forEach((s, k) => {
      if (s.questions[0] !== questionId) return;
      if (k === 0 && p.title) {
        out.push(`part: ${p.title}`);
        if (p.instructions) out.push(`instructions: ${p.instructions}`);
      }
      if (s.title) {
        out.push(`section: ${s.title}`);
        if (s.instructions) out.push(`instructions: ${s.instructions}`);
      }
    }),
  );
  return out;
}

/** A question still to be written: its text is only dots, as a pattern leaves it. */
export const isBlank = (text: string) => /^[….\s]+$/.test(text);
export const negativeTag = (q: Question) => (q.negative ? ` [negative: ${lossText(q.negative)}]` : '');
