import type { Lang, QuestionMode } from '@shared/paper';
import { parsePaper } from './parse';
import { rulesFor } from './parts-edit';
import { isStructureLine, type SectionRules } from './parts-parse';

// More changes to a paper's text for the card builder on New paper: a question's language, moving
// a question up or down, and a copy of one. Like parts-edit.ts, every other line stays as the
// teacher wrote it, and the cards always show what the text says.

const Q = /^(\s*)Q(\d+)(\s*(?:\[[^\]]*\]\s*)*):(.*)$/i;
const split = (source: string) => (source.trim() ? source.replace(/\s+$/, '').split(/\r?\n/) : []);
const numberOf = (line: string) => Number(Q.exec(line)?.[2] ?? NaN);
const renumber = (line: string, n: number) => line.replace(/Q\d+/i, `Q${n}`);
const tagsOf = (line: string) => [...(Q.exec(line)?.[3] ?? '').matchAll(/\[([^\]]*)\]/g)].map((t) => t[1].trim());
const withTags = (line: string, tags: string[]) => {
  const m = Q.exec(line)!;
  return `${m[1]}Q${m[2]}${tags.map((t) => ` [${t}]`).join('')}:${m[4]}`;
};

/** Where a question's lines are: from its own to the one before the next question or heading. */
function block(lines: string[], number: number): [number, number] | null {
  const at = lines.findIndex((l) => numberOf(l) === number);
  if (at < 0) return null;
  let end = at + 1;
  while (end < lines.length && !Q.test(lines[end]) && !isStructureLine(lines[end])) end++;
  return [at, end];
}

/** A question's language. English is what a question has when it says nothing, so it needs no tag. */
export function setLang(source: string, number: number, lang: Lang): string {
  const lines = split(source);
  const at = lines.findIndex((l) => numberOf(l) === number);
  if (at < 0) return source;
  const tags = tagsOf(lines[at]).filter((t) => !/^lang\s*:/i.test(t));
  lines[at] = withTags(lines[at], lang === 'en' ? tags : [...tags, `lang: ${lang}`]);
  return lines.join('\n');
}

/** The question's answer line as written (not yet checked): what its answer field shows. */
export function answerLine(source: string, number: number): string {
  const lines = split(source);
  const b = block(lines, number);
  if (!b) return '';
  const line = lines.slice(b[0] + 1, b[1]).find((l) => /^\s*answer\s*:/i.test(l));
  return line ? line.slice(line.indexOf(':') + 1).trim() : '';
}

/** Its marks and type written out only where they differ from what its (new) section gives. */
function keepWorth(line: string, marks: number, mode: QuestionMode, rules: SectionRules): string {
  const kept = tagsOf(line).filter((t) => !/^\d+\s*marks?$/i.test(t) && !/^mode\s*:/i.test(t));
  return withTags(line, [...(marks !== (rules.marks ?? 1) ? [`${marks} marks`] : []), ...(mode !== (rules.mode ?? 'text') ? [`mode: ${mode}`] : []), ...kept]);
}

/**
 * Swaps a question with the one before (by -1) or after it (by 1), and their numbers, so the
 * paper still counts up. Headings stay where they are: a question moved past one goes into that
 * part or section, keeping its own marks and type.
 */
export function moveQuestion(source: string, number: number, by: -1 | 1): string {
  const other = number + by;
  const lines = split(source);
  const a = block(lines, number);
  const b = block(lines, other);
  if (!a || !b) return source;
  const was = new Map(parsePaper(source).paper.questions.map((q) => [q.number, q]));
  const [first, second] = a[0] < b[0] ? [a, b] : [b, a];
  const take = ([s, e]: [number, number]) => {
    const part = lines.slice(s, e);
    return [renumber(part[0], numberOf(part[0]) === number ? other : number), ...part.slice(1)];
  };
  let out = [...lines.slice(0, first[0]), ...take(second), ...lines.slice(first[1], second[0]), ...take(first), ...lines.slice(second[1])];
  for (const [from, to] of [
    [number, other],
    [other, number],
  ]) {
    const q = was.get(from);
    const at = out.findIndex((l) => numberOf(l) === to);
    if (q && at >= 0) out[at] = keepWorth(out[at], q.marks, q.mode, rulesFor(out.join('\n'), to));
  }
  return out.join('\n');
}

/** A copy of a question just after it, numbered one more; those after it move down one number. */
export function duplicateQuestion(source: string, number: number): string {
  const lines = split(source);
  const b = block(lines, number);
  if (!b) return source;
  const copy = lines.slice(b[0], b[1]);
  copy[0] = renumber(copy[0], number + 1);
  const out = lines.map((l) => (numberOf(l) > number ? renumber(l, numberOf(l) + 1) : l));
  return [...out.slice(0, b[1]), ...copy, ...out.slice(b[1])].join('\n');
}

/** How a question's number changes: after a move, a copy, or a delete (null: it is gone). */
export type Renumber = (n: number) => number | null;
export const afterMove =
  (number: number, by: -1 | 1): Renumber =>
  (n) =>
    n === number ? number + by : n === number + by ? number : n;
export const afterCopy =
  (number: number): Renumber =>
  (n) =>
    n > number ? n + 1 : n;
export const afterDelete =
  (number: number): Renumber =>
  (n) =>
    n === number ? null : n > number ? n - 1 : n;

/** Things kept by question id ("Q4"), renumbered; `copied` also gives the copy of a question its picture. */
export function renumberIds<T>(byId: Record<string, T>, to: Renumber, copied?: number): Record<string, T> {
  const out: Record<string, T> = {};
  for (const [id, v] of Object.entries(byId)) {
    const n = to(Number(id.slice(1)));
    if (n !== null) out[`Q${n}`] = v;
  }
  if (copied !== undefined && byId[`Q${copied}`] !== undefined) out[`Q${copied + 1}`] = byId[`Q${copied}`];
  return out;
}

/** The answer letters left when option `index` is taken out: its own goes, later ones move up a letter. */
export function keyWithout(answer: string, index: number): string {
  const letters = answer
    .toUpperCase()
    .split(/[\s,]+/)
    .filter((l) => /^[A-H]$/.test(l));
  const gone = String.fromCharCode(65 + index);
  return letters
    .filter((l) => l !== gone)
    .map((l) => (l > gone ? String.fromCharCode(l.charCodeAt(0) - 1) : l))
    .join(', ');
}
