import { OPTION_LETTERS } from '@shared/paper';
import type { Lang, Paper, Question, QuestionMode } from '@shared/paper';
import { isLang, LANG_CODES } from '@shared/langs';

// Paper text format, one question per line, optional lines after it:
//   title: My paper
//   Q1 [3 marks] [lang: en] [mode: text|maths|diagram]: question text
//   vocab: word one, word two
//   outline: heart
const Q_LINE = /^Q(\d+)\s*((?:\[[^\]]*\]\s*)*):\s*(.+)$/i;

export interface ParseResult {
  paper: Paper;
  errors: string[];
}

export function parsePaper(source: string): ParseResult {
  const errors: string[] = [];
  let title = 'Untitled paper';
  const questions: Question[] = [];
  const lines = source.split(/\r?\n/);
  lines.forEach((raw, i) => {
    const line = raw.trim();
    if (!line || line.startsWith('#')) return;
    const lower = line.toLowerCase();
    if (lower.startsWith('title:')) {
      title = line.slice(6).trim() || title;
      return;
    }
    if (lower.startsWith('vocab:') || lower.startsWith('outline:') || lower.startsWith('options:')) {
      const q = questions[questions.length - 1];
      if (!q) return void errors.push(`Line ${i + 1}: "${line.split(':')[0]}" must come after a question.`);
      const value = line.slice(line.indexOf(':') + 1).trim();
      if (lower.startsWith('vocab:')) q.vocab.push(...value.split(',').map((w) => w.trim()).filter(Boolean));
      else if (lower.startsWith('options:')) {
        // "A) 2 ohm | B) 4 ohm | C) 6 ohm": the letters are optional; the order gives them.
        q.options = value
          .split('|')
          .map((o) => o.trim().replace(/^\(?[A-Ha-h1-8][).:](?=\s)\s*/, '').trim())
          .filter(Boolean);
        if (q.options.length < 2) errors.push(`Line ${i + 1}: a multiple-choice question needs at least two options, separated by "|".`);
        if (q.options.length > OPTION_LETTERS.length) errors.push(`Line ${i + 1}: at most ${OPTION_LETTERS.length} options.`);
        if (q.mode !== 'mcq') q.mode = 'mcq';
      } else q.outline = value.toLowerCase();
      return;
    }
    const m = Q_LINE.exec(line);
    if (!m) return void errors.push(`Line ${i + 1}: expected "Q1 [3 marks] [lang: en] [mode: text]: question".`);
    const tags = [...m[2].matchAll(/\[([^\]]*)\]/g)].map((t) => t[1].trim().toLowerCase());
    let marks = 1;
    let lang: Lang = 'en';
    let mode: QuestionMode = 'text';
    for (const tag of tags) {
      const marksM = /^(\d+)\s*marks?$/.exec(tag);
      if (marksM) marks = Number(marksM[1]);
      else if (tag.startsWith('lang:')) {
        const v = tag.slice(5).trim();
        if (isLang(v)) lang = v;
        else errors.push(`Line ${i + 1}: language must be ${LANG_CODES.join(', ')}.`);
      } else if (tag.startsWith('mode:')) {
        const v = tag.slice(5).trim().replace('math', 'maths').replace('mathss', 'maths');
        if (v === 'text' || v === 'maths' || v === 'diagram' || v === 'mcq') mode = v;
        else errors.push(`Line ${i + 1}: mode must be text, maths, diagram or mcq.`);
      } else errors.push(`Line ${i + 1}: unknown tag [${tag}].`);
    }
    const number = Number(m[1]);
    if (questions.some((q) => q.number === number)) errors.push(`Line ${i + 1}: Q${number} appears twice.`);
    questions.push({ id: `Q${number}`, number, marks, lang, mode, text: m[3].trim(), vocab: [] });
  });
  for (const q of questions) if (q.mode === 'mcq' && !q.options?.length) errors.push(`Q${q.number}: a multiple-choice question needs an "options: A) … | B) …" line after it.`);
  if (!questions.length) errors.push('The paper has no questions.');
  questions.sort((a, b) => a.number - b.number);
  return { paper: { title, questions }, errors };
}

export function paperToText(paper: Paper): string {
  const out = [`title: ${paper.title}`];
  for (const q of paper.questions) {
    out.push(`Q${q.number} [${q.marks} marks] [lang: ${q.lang}] [mode: ${q.mode}]: ${q.text}`);
    if (q.vocab.length) out.push(`vocab: ${q.vocab.join(', ')}`);
    if (q.outline) out.push(`outline: ${q.outline}`);
    if (q.options?.length) out.push(`options: ${q.options.map((o, i) => `${OPTION_LETTERS[i]}) ${o}`).join(' | ')}`);
  }
  return out.join('\n');
}
