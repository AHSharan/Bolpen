import { hasOptions, isObjective, OPTION_LETTERS, type QuestionMode } from '@shared/paper';
import { lossText } from '@shared/parts';
import { isStructureLine, readHeading, type SectionRules } from './parts-parse';

// Changing a paper's text for the teacher who uses the buttons: add a part, a section or a
// question, write one, or change a heading. Every line the teacher wrote is kept as it is,
// except the ones being changed. Parts and sections are added at the end, so no question already
// written changes its number.

const Q = /^(\s*)Q(\d+)(\s*(?:\[[^\]]*\]\s*)*):(.*)$/i;
const HEAD = /^\s*(part|section)\s*:(.*)$/i;
const split = (source: string) => (source.trim() ? source.replace(/\s+$/, '').split(/\r?\n/) : []);
const line1 = (t: string) => t.replace(/\s+/g, ' ').trim();
/** A name cannot hold the brackets its rules are written in. */
const name = (t: string) => line1(t.replace(/[[\]]/g, ' '));

const count = (lines: string[], kind: string) => lines.filter((l) => HEAD.exec(l)?.[1].toLowerCase() === kind).length;
const lastNumber = (lines: string[]) => Math.max(0, ...lines.map((l) => Number(Q.exec(l)?.[2] ?? 0)));
const letter = (n: number) => String.fromCharCode(65 + (n % 26));
const blank = (lines: string[]) => `Q${lastNumber(lines) + 1}: …`;

/** Puts a heading before the paper's first heading or question, for what was there before there were any. */
function headFirst(lines: string[], heading: string): string[] {
  const at = lines.findIndex((l) => Q.test(l) || HEAD.test(l));
  return at < 0 ? lines : [...lines.slice(0, at), heading, ...lines.slice(at)];
}

/** One more question at the end, still to write. */
export function addQuestion(source: string): string {
  const lines = split(source);
  return [...lines, blank(lines)].join('\n');
}

/** A new part at the end, with one question to write. Questions not in a part yet become Part A. */
export function addPart(source: string, title = ''): string {
  let lines = split(source);
  if (!count(lines, 'part') && lastNumber(lines)) lines = headFirst(lines, 'part: Part A');
  return [...lines, `part: ${name(title) || `Part ${letter(count(lines, 'part'))}`}`, blank(lines)].join('\n');
}

/** A new section at the end of the last part, with one question to write. Questions there without one become Section A. */
export function addSection(source: string, title = ''): string {
  let lines = split(source);
  const part = lines.findLastIndex((l) => HEAD.exec(l)?.[1].toLowerCase() === 'part');
  let inPart = lines.slice(part + 1);
  if (!count(inPart, 'section') && lastNumber(inPart)) {
    inPart = headFirst(inPart, 'section: Section A');
    lines = [...lines.slice(0, part + 1), ...inPart];
  }
  return [...lines, `section: ${name(title) || `Section ${letter(count(inPart, 'section'))}`}`, blank(lines)].join('\n');
}

export interface Heading extends SectionRules {
  kind: 'part' | 'section';
  title: string;
  instructions: string;
}

/** The paper's headings in order, as the text has them: the editor's forms start from these. */
export function headings(source: string): Heading[] {
  const out: Heading[] = [];
  for (const l of split(source)) {
    const m = HEAD.exec(l);
    if (m) {
      const { title, rules } = readHeading(m[2]);
      out.push({ kind: m[1].toLowerCase() as Heading['kind'], title, instructions: '', ...rules });
    } else if (/^\s*instructions\s*:/i.test(l) && out.length) {
      const h = out.at(-1)!;
      h.instructions = line1(`${h.instructions} ${l.slice(l.indexOf(':') + 1)}`);
    }
  }
  return out;
}

/** Changes the nth heading (counting parts and sections together, from 0). */
export function setHeading(source: string, nth: number, to: Omit<Heading, 'kind'>): string {
  const lines = split(source);
  const at = lines.map((l, i) => (HEAD.test(l) ? i : -1)).filter((i) => i >= 0)[nth];
  if (at === undefined) return source;
  const kind = HEAD.exec(lines[at])![1].toLowerCase();
  const tags = [to.marks ? `[${to.marks} marks]` : '', to.mode ? `[mode: ${to.mode}]` : '', to.negative ? `[negative: ${lossText(to.negative)}]` : ''].filter(Boolean);
  const instructions = line1(to.instructions);
  // Its instructions are the lines of that kind before the next heading or question.
  let end = at + 1;
  while (end < lines.length && !Q.test(lines[end]) && !HEAD.test(lines[end])) end++;
  const between = lines.slice(at + 1, end).filter((l) => !isStructureLine(l));
  return [
    ...lines.slice(0, at),
    [`${kind}: ${name(to.title)}`, ...tags].join(' ').trimEnd(),
    ...(instructions ? [`instructions: ${instructions}`] : []),
    ...between,
    ...lines.slice(end),
  ].join('\n');
}

export interface QuestionEdit {
  text: string;
  mode: QuestionMode;
  marks: number;
  options: string[];
  answer: string;
}

/** Where a question's lines are: from its own to the one before the next question or heading. */
function block(lines: string[], number: number): [number, number] | null {
  const at = lines.findIndex((l) => Number(Q.exec(l)?.[2]) === number);
  if (at < 0) return null;
  let end = at + 1;
  while (end < lines.length && !Q.test(lines[end]) && !isStructureLine(lines[end])) end++;
  return [at, end];
}

/**
 * Writes a question. Its other lines and tags (the words to expect, the picture's description, the
 * language) stay. Its marks and type are written only when they differ from `section`, what its
 * section gives, so changing the section later still changes it.
 */
export function setQuestion(source: string, number: number, to: QuestionEdit, section: SectionRules = {}): string {
  const lines = split(source);
  const b = block(lines, number);
  if (!b) return source;
  const [at, end] = b;
  const m = Q.exec(lines[at])!;
  const options = hasOptions(to.mode) ? to.options.map((o) => line1(o.replace(/\|/g, '∣'))).filter(Boolean) : [];
  const kept = [...m[3].matchAll(/\[([^\]]*)\]/g)].map((t) => t[1].trim()).filter((t) => !/^\d+\s*marks?$/i.test(t) && !/^mode:/i.test(t));
  const tags = [...(to.marks !== (section.marks ?? 1) ? [`${to.marks} marks`] : []), ...(to.mode !== (section.mode ?? 'text') ? [`mode: ${to.mode}`] : []), ...kept];
  const rest = lines.slice(at + 1, end).filter((l) => !/^\s*(?:options|answer)\s*:/i.test(l));
  return [
    ...lines.slice(0, at),
    `${m[1]}Q${number}${tags.map((t) => ` [${t}]`).join('')}: ${line1(to.text) || '…'}`,
    ...(options.length ? [`options: ${options.map((o, i) => `${OPTION_LETTERS[i] ?? '?'}) ${o}`).join(' | ')}`] : []),
    ...(isObjective(to.mode) && line1(to.answer) ? [`answer: ${line1(to.answer)}`] : []),
    ...rest,
    ...lines.slice(end),
  ].join('\n');
}

/**
 * Takes a question out. Those after it move up one number, and a section or part left empty goes
 * too. The caller moves anything it keeps by question id (pictures) with `shiftIds`.
 */
export function removeQuestion(source: string, number: number): string {
  const lines = split(source);
  const b = block(lines, number);
  if (!b) return source;
  let out = [...lines.slice(0, b[0]), ...lines.slice(b[1])].map((l) => {
    const m = Q.exec(l);
    return m && Number(m[2]) > number ? l.replace(/Q\d+/i, `Q${Number(m[2]) - 1}`) : l;
  });
  // A heading with no question before the next heading of its kind (or the end) has nothing under it.
  for (let again = true; again; ) {
    again = false;
    const heads = out.map((l, i) => ({ i, kind: HEAD.exec(l)?.[1].toLowerCase() })).filter((h) => h.kind);
    for (const h of heads) {
      const stop = heads.find((x) => x.i > h.i && (h.kind === 'section' || x.kind === 'part'))?.i ?? out.length;
      if (out.slice(h.i, stop).some((l) => Q.test(l))) continue;
      let to = h.i + 1;
      while (to < stop && /^\s*instructions\s*:/i.test(out[to])) to++;
      out = [...out.slice(0, h.i), ...out.slice(to)];
      again = true;
      break;
    }
  }
  return out.join('\n');
}

/** Things kept by question id ("Q4"), after question `number` was taken out. */
export function shiftIds<T>(byId: Record<string, T>, number: number): Record<string, T> {
  const out: Record<string, T> = {};
  for (const [id, v] of Object.entries(byId)) {
    const n = Number(id.slice(1));
    if (n !== number) out[`Q${n > number ? n - 1 : n}`] = v;
  }
  return out;
}

/** What the section a question is in gives its questions. */
export function rulesFor(source: string, number: number): SectionRules {
  let part: SectionRules = {};
  let now: SectionRules = {};
  for (const l of split(source)) {
    const m = HEAD.exec(l);
    if (m) {
      const { rules } = readHeading(m[2]);
      if (m[1].toLowerCase() === 'part') part = now = rules;
      else now = { ...part, ...rules };
    } else if (Number(Q.exec(l)?.[2]) === number) return now;
  }
  return {};
}
