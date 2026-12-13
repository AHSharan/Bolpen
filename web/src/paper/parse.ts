import { hasOptions, OPTION_LETTERS } from '@shared/paper';
import type { Lang, Paper, Question, QuestionMode } from '@shared/paper';
import { isLang, LANG_CODES } from '@shared/langs';
import { readKey, type AnswerKey } from '@shared/marks';
import { readLoss } from '@shared/parts';
import { headingLines, isBlank, isStructureLine, negativeTag, PartReader } from './parts-parse';

// Paper text format, one question per line, optional lines after it:
//   title: My paper
//   part: Physics                         (parts and sections are optional: see parts-parse.ts)
//   section: Section A, Multiple choice [4 marks] [mode: mcq] [negative: 1]
//   Q1 [3 marks] [lang: en] [mode: text|maths|diagram|mcq|msq|nat] [negative: 1/3]: question text
//   vocab: word one, word two
//   outline: heart
//   options: A) … | B) …      (mcq: one option is right; msq: one or more are)
//   describe: the question's picture in a sentence, for students who cannot see it
//   describe-more: the picture in detail
//   answer: B | A, C | 12.5 | 0.16 to 0.17   (the key, for choice and number questions; kept apart from the paper)
//   guide: what earns the marks, for the teacher marking it   (kept apart from the paper, like the key)
const Q_LINE = /^Q(\d+)\s*((?:\[[^\]]*\]\s*)*):\s*(.+)$/i;
const AFTER = ['vocab:', 'outline:', 'options:', 'describe:', 'describe-more:', 'answer:', 'guide:'];
// Lines only the teacher's screens see: the key and the marking guide (two guide lines make one).
const ANSWER_LINE = /^\s*(?:answer|guide):/i;

export interface ParseResult {
  paper: Paper;
  errors: string[];
  /** The answer lines, checked against their questions. Never part of the paper. */
  key: AnswerKey;
  /** The marking guide of each question that has guide: lines. Never part of the paper. */
  guide: Record<string, string>;
}

/** The paper's text without its answer lines: what a student's computer may be given. */
export function withoutKey(source: string): string {
  return source
    .split('\n')
    .filter((l) => !ANSWER_LINE.test(l))
    .join('\n');
}

export function parsePaper(source: string): ParseResult {
  const errors: string[] = [];
  let title = 'Untitled paper';
  const questions: Question[] = [];
  // Checked at the end, when the question's options are known.
  const answers: { q: Question; value: string; line: number }[] = [];
  const parts = new PartReader();
  const guide: Record<string, string> = {};
  const lines = source.split(/\r?\n/);
  lines.forEach((raw, i) => {
    const line = raw.trim();
    if (!line || line.startsWith('#')) return;
    const lower = line.toLowerCase();
    if (lower.startsWith('title:')) {
      title = line.slice(6).trim() || title;
      return;
    }
    if (parts.read(line, i + 1, questions.length, errors)) return;
    if (AFTER.some((p) => lower.startsWith(p))) {
      const q = questions[questions.length - 1];
      if (!q) return void errors.push(`Line ${i + 1}: "${line.split(':')[0]}" must come after a question.`);
      const value = line.slice(line.indexOf(':') + 1).trim();
      if (lower.startsWith('answer:')) answers.push({ q, value, line: i + 1 });
      else if (lower.startsWith('guide:')) guide[q.id] = [guide[q.id], value].filter(Boolean).join(' ');
      else if (lower.startsWith('describe:') || lower.startsWith('describe-more:')) {
        const key = lower.startsWith('describe:') ? 'describe' : 'describeMore';
        // Two lines of the same kind make one description.
        if (value) q[key] = q[key] ? `${q[key]} ${value}` : value;
      } else if (lower.startsWith('vocab:')) q.vocab.push(...value.split(',').map((w) => w.trim()).filter(Boolean));
      else if (lower.startsWith('options:')) {
        // "A) 2 ohm | B) 4 ohm | C) 6 ohm": the letters are optional; the order gives them.
        q.options = value
          .split('|')
          .map((o) => o.trim().replace(/^\(?[A-Ha-h1-8][).:](?=\s)\s*/, '').trim())
          .filter(Boolean);
        if (q.options.length < 2) errors.push(`Line ${i + 1}: a multiple-choice question needs at least two options, separated by "|".`);
        if (q.options.length > OPTION_LETTERS.length) errors.push(`Line ${i + 1}: at most ${OPTION_LETTERS.length} options.`);
        // An options line makes a question multiple choice, unless it is already multiple select.
        if (q.mode === 'nat') errors.push(`Line ${i + 1}: a numerical-answer question has no options; its answer is a number.`);
        else if (!hasOptions(q.mode)) q.mode = 'mcq';
      } else q.outline = value.toLowerCase();
      return;
    }
    const m = Q_LINE.exec(line);
    if (!m) return void errors.push(`Line ${i + 1}: expected "Q1 [3 marks] [lang: en] [mode: text]: question".`);
    const tags = [...m[2].matchAll(/\[([^\]]*)\]/g)].map((t) => t[1].trim().toLowerCase());
    const section = parts.defaults();
    let marks = section.marks ?? 1;
    let lang: Lang = 'en';
    let mode: QuestionMode = section.mode ?? 'text';
    let negative: number | undefined;
    for (const tag of tags) {
      const marksM = /^(\d+)\s*marks?$/.exec(tag);
      if (marksM) marks = Number(marksM[1]);
      else if (tag.startsWith('lang:')) {
        const v = tag.slice(5).trim();
        if (isLang(v)) lang = v;
        else errors.push(`Line ${i + 1}: language must be ${LANG_CODES.join(', ')}.`);
      } else if (tag.startsWith('mode:')) {
        const v = tag.slice(5).trim().replace('math', 'maths').replace('mathss', 'maths');
        if (v === 'text' || v === 'maths' || v === 'diagram' || v === 'mcq' || v === 'msq' || v === 'nat') mode = v;
        else errors.push(`Line ${i + 1}: mode must be text, maths, diagram, mcq, msq or nat.`);
      } else if (tag.startsWith('negative:')) {
        negative = readLoss(tag.slice(9)) ?? undefined;
        if (negative === undefined) errors.push(`Line ${i + 1}: negative marks must be a number, like 1 or 1/3.`);
      } else errors.push(`Line ${i + 1}: unknown tag [${tag}].`);
    }
    const number = Number(m[1]);
    if (questions.some((q) => q.number === number)) errors.push(`Line ${i + 1}: Q${number} appears twice.`);
    questions.push({ id: `Q${number}`, number, marks, lang, mode, text: m[3].trim(), vocab: [] });
    parts.add(`Q${number}`, negative);
  });
  // Questions a pattern has left to write: one message for them all, and nothing else asked of them yet.
  const blank = questions.filter((q) => isBlank(q.text));
  if (blank.length) errors.push(blank.length === 1 ? `Q${blank[0].number} is still to write.` : `${blank.length} questions are still to write.`);
  for (const q of questions) {
    if (blank.includes(q)) continue;
    if (q.mode === 'mcq' && !q.options?.length) errors.push(`Q${q.number}: a multiple-choice question needs an "options: A) … | B) …" line after it.`);
    if (q.mode === 'msq' && !q.options?.length) errors.push(`Q${q.number}: a multiple-select question needs an "options: A) … | B) …" line after it.`);
  }
  const key: AnswerKey = {};
  for (const a of answers) {
    const r = readKey(a.q.mode, a.value, a.q.options?.length ?? 0);
    if ('error' in r) errors.push(`Line ${a.line}: ${r.error}`);
    else key[a.q.id] = r.key;
  }
  if (!questions.length) errors.push('The paper has no questions.');
  questions.sort((a, b) => a.number - b.number);
  const inParts = parts.finish(questions, errors);
  return { paper: { title, questions, ...(inParts ? { parts: inParts } : {}) }, errors, key, guide };
}

export function paperToText(paper: Paper): string {
  const out = [`title: ${paper.title}`];
  for (const q of paper.questions) {
    out.push(...headingLines(paper.parts, q.id));
    out.push(`Q${q.number} [${q.marks} marks] [lang: ${q.lang}] [mode: ${q.mode}]${negativeTag(q)}: ${q.text}`);
    if (q.vocab.length) out.push(`vocab: ${q.vocab.join(', ')}`);
    if (q.outline) out.push(`outline: ${q.outline}`);
    if (q.options?.length) out.push(`options: ${q.options.map((o, i) => `${OPTION_LETTERS[i]}) ${o}`).join(' | ')}`);
    if (q.describe) out.push(`describe: ${oneLine(q.describe)}`);
    if (q.describeMore) out.push(`describe-more: ${oneLine(q.describeMore)}`);
  }
  return out.join('\n');
}

/** A description fits on its line in the paper. */
export const oneLine = (t: string) => t.replace(/\s+/g, ' ').trim();

/**
 * The paper text with one question's picture descriptions set (an empty one is removed). The
 * rest of the text is kept exactly as written. Returns the text unchanged if there is no such question.
 */
export function setDescriptions(source: string, number: number, d: { describe?: string; describeMore?: string }): string {
  const lines = source.split(/\r?\n/);
  const start = lines.findIndex((l) => {
    const m = Q_LINE.exec(l.trim());
    return !!m && Number(m[1]) === number;
  });
  if (start < 0) return source;
  let end = start + 1;
  while (end < lines.length && !Q_LINE.test(lines[end].trim()) && !isStructureLine(lines[end])) end++;
  const block = lines.slice(start + 1, end);
  const isShort = (l: string) => l.trim().toLowerCase().startsWith('describe:');
  const isMore = (l: string) => l.trim().toLowerCase().startsWith('describe-more:');
  const current = (test: (l: string) => boolean) =>
    block
      .filter(test)
      .map((l) => l.slice(l.indexOf(':') + 1).trim())
      .join(' ');
  const short = oneLine(d.describe ?? current(isShort));
  const more = oneLine(d.describeMore ?? current(isMore));
  const kept = block.filter((l) => !isShort(l) && !isMore(l));
  // After the question's own lines, before any blank lines or comments that lead to the next one.
  let at = kept.length;
  while (at > 0 && (!kept[at - 1].trim() || kept[at - 1].trim().startsWith('#'))) at--;
  const added = [...(short ? [`describe: ${short}`] : []), ...(more ? [`describe-more: ${more}`] : [])];
  return [...lines.slice(0, start + 1), ...kept.slice(0, at), ...added, ...kept.slice(at), ...lines.slice(end)].join('\n');
}

/** A question that has a picture: printed on the paper, or described for it. */
export const hasPicture = (q: Question) => !!(q.image || q.describe || q.describeMore);
