import type { Lang } from '@shared/paper';
import { OPTION_LETTERS } from '@shared/paper';

// "Speak the paper": a teacher dictates a whole question paper the way they would read it out,
// with Wispr Flow (which types into any text box) or Bolpen's own microphone, and Bolpen turns it
// into the paper format. Fixed rules only: the teacher's question words are kept exactly as given.
//   "Question 1, 3 marks. State Rayleigh's law. Question 2, 1 mark, multiple choice. What is the
//    formula of water? Option A, H2O. Option B, CO2."
// A question's picture can be described last: "Picture description, …. Detailed description, …."

export interface SpokenQuestion {
  marks: number;
  lang: Lang;
  mode: 'text' | 'maths' | 'diagram' | 'mcq' | 'msq' | 'nat';
  text: string;
  options: string[];
  /** The picture in words, short and detailed, as the teacher said them. */
  describe?: string;
  describeMore?: string;
}

export interface SpokenPaper {
  title: string | null;
  questions: SpokenQuestion[];
  /** Things the teacher may want to check ("no marks said for question 3"). */
  notes: string[];
  /** The paper in Bolpen's paper format, ready for the Question paper box. */
  source: string;
}

const NUMBER: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
  thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20,
  first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9, tenth: 10,
  एक: 1, दो: 2, तीन: 3, चार: 4, पांच: 5, पाँच: 5, छह: 6, सात: 7, आठ: 8, नौ: 9, दस: 10, half: 0.5,
};
const NUM = `\\d{1,2}|${Object.keys(NUMBER).join('|')}`;
const toNumber = (w: string) => (/^\d+$/.test(w) ? Number(w) : NUMBER[w.toLowerCase()]);

// Where a question starts: "Question 3", "Q3", "Q.3", "question number 3", "next question",
// "प्रश्न 3", "सवाल 3", or a numbered line "3." / "3)" at the start of a line (Wispr Flow makes lists).
const EDGE_L = '(?<![\\p{L}\\p{M}\\p{N}])';
const QUESTION = new RegExp(
  `${EDGE_L}(?:question\\s*(?:number\\s+|no\\.?\\s*)?(?:${NUM})|(?<=^|[\\n.?!]\\s*)q\\.?\\s?\\d{1,2}(?!\\d)|next question|(?:प्रश्न|सवाल)\\s*(?:नंबर\\s*|क्रमांक\\s*)?(?:${NUM}))(?![\\p{L}\\p{M}\\p{N}])|^\\s*\\d{1,2}[.)](?=\\s)`,
  'gimu',
);

const LANG_WORDS: [RegExp, Lang][] = [
  [/^(?:in\s+)?(?:hindi|हिंदी|हिन्दी)\b/i, 'hi'],
  [/^(?:in\s+)?(?:marathi|मराठी)\b/i, 'mr'],
  [/^(?:in\s+)?(?:telugu|తెలుగు)\b/i, 'te'],
  [/^(?:in\s+)?(?:gujarati|ગુજરાતી)\b/i, 'gu'],
  // No \b after Kannada script: it is not a word character to the regex.
  [/^(?:in\s+)?(?:kannada\b|ಕನ್ನಡ(?![ಀ-೿]))/i, 'kn'],
  [/^(?:in\s+)?english\b/i, 'en'],
];
const MODE_WORDS: [RegExp, SpokenQuestion['mode']][] = [
  [/^(?:a\s+)?(?:multiple[\s-]select(?:\s+question)?|multiple[\s-]correct(?:\s+question)?|more than one correct|msq)\b/i, 'msq'],
  [/^(?:a\s+)?(?:multiple[\s-]choice(?:\s+question)?|mcq|objective(?:\s+question)?)\b/i, 'mcq'],
  // Before maths: "numerical" alone is a maths question, "numerical answer" is a number to enter.
  [/^(?:a\s+)?(?:numerical[\s-]answer(?:\s+type)?(?:\s+question)?|nat)\b/i, 'nat'],
  [/^(?:a\s+)?(?:diagram|drawing)(?:\s+question)?\b/i, 'diagram'],
  [/^(?:a\s+)?(?:maths?|mathematics|numerical|calculation)(?:\s+question)?\b/i, 'maths'],
  [/^(?:a\s+)?(?:text|written|short answer|long answer)(?:\s+question)?\b/i, 'text'],
];
const MARKS = new RegExp(`^(?:for\\s+|carries\\s+|carrying\\s+|worth\\s+|of\\s+)?(${NUM})\\s*(?:marks?|अंक|मार्क्स|गुण)(?![\\p{L}\\p{M}])`, 'iu');
// Joining words between the parts of a question's header ("Question 2, 4 marks, and it is a diagram").
const FILLER = /^(?:[\s,.;:।–—()-]+|and\b|it is\b|it's\b|this is\b|type\b|the\b)/i;
const OPTION = /(?:^|[\s,.;:])option\s+([a-h])\b[\s,.:)\-–]*/gi;
const PICTURE = /(?:^|[\s,.;:])picture description\b[\s,.:–-]*/i;
const DETAIL = /(?:^|[\s,.;:])detailed description\b[\s,.:–-]*/i;

/** Cuts "… Detailed description, …" (or the picture description) off the end of the words. */
function cut(body: string, re: RegExp): [string, string] {
  const m = re.exec(body);
  return m ? [body.slice(0, m.index), body.slice(m.index + m[0].length)] : [body, ''];
}

function header(rest: string): { marks?: number; lang?: Lang; mode?: SpokenQuestion['mode']; text: string } {
  let s = rest;
  const out: { marks?: number; lang?: Lang; mode?: SpokenQuestion['mode'] } = {};
  for (let guard = 0; guard < 12; guard++) {
    const f = FILLER.exec(s);
    if (f && f[0].length) {
      s = s.slice(f[0].length);
      continue;
    }
    const m = MARKS.exec(s);
    if (m && out.marks === undefined) {
      out.marks = toNumber(m[1]);
      s = s.slice(m[0].length);
      continue;
    }
    const lang = LANG_WORDS.find(([re]) => re.test(s));
    if (lang && out.lang === undefined) {
      out.lang = lang[1];
      s = s.replace(lang[0], '');
      continue;
    }
    const mode = MODE_WORDS.find(([re]) => re.test(s));
    if (mode && out.mode === undefined) {
      out.mode = mode[1];
      s = s.replace(mode[0], '');
      continue;
    }
    break;
  }
  return { ...out, text: s.trim() };
}

/** The language a question's own words are in, when they are not in English. */
function scriptLang(text: string): Lang | null {
  if (/[ఀ-౿]/.test(text)) return 'te';
  if (/[઀-૿]/.test(text)) return 'gu';
  if (/[ಀ-೿]/.test(text)) return 'kn';
  if (/[ऀ-ॿ]/.test(text)) return 'hi';
  return null;
}

const tidyText = (t: string) => {
  const s = t.replace(/\s+/g, ' ').replace(/^[\s,.;:।–—-]+/, '').replace(/[\s,;:–—-]+$/, '').trim();
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
};

export function spokenPaper(input: string): SpokenPaper {
  const text = input.replace(/\r/g, '');
  const starts = [...text.matchAll(QUESTION)].map((m) => ({ at: m.index ?? 0, end: (m.index ?? 0) + m[0].length }));
  const notes: string[] = [];
  let title: string | null = null;
  const lead = text.slice(0, starts[0]?.at ?? text.length).trim();
  if (lead) {
    const t = lead.replace(/^(?:the\s+)?(?:paper\s+)?(?:title|name)\s*(?:is|:)?\s*|^(?:this is\s+)?(?:the\s+)?paper\s+(?:is\s+)?(?:called\s+)?/i, '');
    title = tidyText(t.replace(/[.]+$/, '')) || null;
  }
  const questions: SpokenQuestion[] = [];
  starts.forEach((s, k) => {
    const chunk = text.slice(s.end, starts[k + 1]?.at ?? text.length);
    const h = header(chunk);
    // The picture's description comes last: "Picture description, …. Detailed description, …."
    const [beforeMore, more] = cut(h.text, DETAIL);
    const [words, short] = cut(beforeMore, PICTURE);
    let body = words;
    // Options: "Option A, H2O. Option B, CO2."
    const opts: string[] = [];
    const found = [...body.matchAll(OPTION)];
    if (found.length >= 2) {
      const first = found[0].index ?? 0;
      found.forEach((m, j) => {
        const from = (m.index ?? 0) + m[0].length;
        const to = found[j + 1]?.index ?? body.length;
        opts.push(tidyText(body.slice(from, to).replace(/[.]+$/, '')));
      });
      body = body.slice(0, first);
    }
    const qText = tidyText(body);
    if (!qText) return;
    const n = questions.length + 1;
    let mode = h.mode;
    if (opts.length >= 2) mode = mode === 'msq' ? 'msq' : 'mcq';
    else if (mode === 'mcq' || mode === 'msq') {
      notes.push(`Question ${n} was called multiple ${mode === 'msq' ? 'select' : 'choice'}, but its options were not heard. Say "Option A, …, Option B, …".`);
      mode = 'text';
    }
    if (!mode) mode = /^(?:draw|sketch|label|construct)\b/i.test(qText) ? 'diagram' : /^(?:solve|simplify|evaluate|calculate|factorise|factorize|find the value)\b/i.test(qText) ? 'maths' : 'text';
    if (h.marks === undefined) notes.push(`No marks were said for question ${n}, so it is set to 1 mark.`);
    const marks = h.marks ?? 1;
    if (!Number.isInteger(marks) || marks < 1) notes.push(`Question ${n}: marks must be a whole number, so ${marks} is rounded up.`);
    if (opts.length > OPTION_LETTERS.length) notes.push(`Question ${n} has more than ${OPTION_LETTERS.length} options; only the first ${OPTION_LETTERS.length} are kept.`);
    questions.push({
      marks: Math.max(1, Math.ceil(marks)),
      lang: h.lang ?? scriptLang(qText) ?? 'en',
      mode,
      text: qText,
      options: opts.slice(0, OPTION_LETTERS.length),
      ...(tidyText(short) ? { describe: tidyText(short) } : {}),
      ...(tidyText(more) ? { describeMore: tidyText(more) } : {}),
    });
  });
  if (text.trim() && !questions.length) notes.push('No questions yet. Start each one with "Question 1", "Question 2" and so on.');
  const lines: string[] = [];
  if (title) lines.push(`title: ${title}`);
  questions.forEach((q, k) => {
    lines.push(`Q${k + 1} [${q.marks} ${q.marks === 1 ? 'mark' : 'marks'}] [lang: ${q.lang}] [mode: ${q.mode}]: ${q.text}`);
    if (q.mode === 'mcq' || q.mode === 'msq') lines.push(`options: ${q.options.map((o, j) => `${OPTION_LETTERS[j]}) ${o}`).join(' | ')}`);
    if (q.describe) lines.push(`describe: ${q.describe}`);
    if (q.describeMore) lines.push(`describe-more: ${q.describeMore}`);
  });
  return { title, questions, notes, source: lines.join('\n') };
}
