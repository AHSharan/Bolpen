import type { Mode } from '../../interpreter/types';

// Contextual "You can say..." suggestions: show options instead of making people remember them.
// They are in the language the student is answering in, use the student's own words where they
// can, and every one is a phrase the interpreter takes in that language.

export type HintKey = Mode | 'mcq' | 'msq' | 'nat' | 'paused' | 'spelling' | 'confirm' | 'check' | 'choose' | 'x_or_one' | 'replace_with' | 'yes_no' | 'selected';

export const HINTS: Record<HintKey, string[]> = {
  mcq: ['option B', 'the answer is C', 'save and next', 'mark for review and next', 'clear response', 'how many are left', 'read the question'],
  msq: ['options A and C', 'add B', 'remove A', 'save and next', 'mark for review and next', 'clear response', 'how many are left'],
  nat: ['2.5', 'minus 3 point 7 5', 'backspace', 'save and next', 'mark for review and next', 'clear response', 'how many are left'],
  text: ['full stop', 'new paragraph', 'delete the word before', 'go to the end', 'read sentence 2', 'scratch that', 'next question', 'help'],
  // Shown on every maths question, so never a step of a question in a paper: that would be a hint to its answer.
  maths: ['y equals 3 x plus 4', 'under root ... end root', 'all over 5', 'next step', 'read equation', 'scratch that', 'text mode'],
  diagram: ['point A at C3', 'line from A to B', 'circle centre E5 radius 3', 'oval from B3 to H7', 'label line 1 as mirror', 'label it nucleus', 'grid 15 by 15', 'describe the diagram', 'draw axes', 'undo'],
  paused: ['start listening', 'suno'],
  spelling: ['P for Pune', 'H O T', 'end spell'],
  confirm: ['yes submit', 'no'],
  check: ['keep', 'replace with ...', 'spell', 'next word', 'stop checking'],
  choose: ['1', '2', 'the second one', 'cancel'],
  x_or_one: ['x', 'one', 'एक्स', 'एक'],
  replace_with: ['the new words', 'cancel'],
  yes_no: ['yes', 'no'],
  selected: ['delete that', 'replace that with …', 'correct that', 'unselect'],
};

// The same in Hindi, Marathi, Telugu and Gujarati, written as Chrome writes them while it listens
// in that language: the commands' own phrases (commands.ts, MORE_PHRASES), the breaks (breaks.ts),
// and English words Chrome writes in the script ("ऑप्शन बी", read back by hinglish.ts). Anything
// not listed here, and Kannada until Bolpen takes Kannada commands, stays English.
const LOCAL: Record<string, Partial<Record<HintKey, string[]>>> = {
  hi: {
    text: ['पूर्ण विराम', 'नया पैराग्राफ', 'आखिरी शब्द हटाओ', 'आखिरी वाक्य पढ़ो', 'मेरा उत्तर पढ़ो', 'वापस करो', 'अगला प्रश्न', 'मदद'],
    mcq: ['ऑप्शन बी', 'सेव और अगला', 'रिव्यू के लिए मार्क करो', 'उत्तर मिटाएं', 'कितने बाकी हैं', 'प्रश्न पढ़ो'],
    msq: ['ऐड बी', 'रिमूव ए', 'सेव और अगला', 'रिव्यू के लिए मार्क करो', 'उत्तर मिटाएं', 'कितने बाकी हैं'],
    nat: ['2.5', 'सेव और अगला', 'रिव्यू के लिए मार्क करो', 'उत्तर मिटाएं', 'कितने बाकी हैं'],
    paused: ['सुनो', 'start listening'],
  },
  mr: {
    text: ['पूर्णविराम', 'नवीन परिच्छेद', 'शेवटचे वाक्य काढा', 'माझे उत्तर वाचा', 'पूर्ववत करा', 'पुढचा प्रश्न', 'मदत'],
    mcq: ['ऑप्शन बी', 'जतन करा आणि पुढे', 'पुनरावलोकनासाठी चिन्हांकित करा', 'उत्तर पुसा', 'किती बाकी आहेत', 'प्रश्न वाचा'],
    msq: ['ऐड बी', 'रिमूव ए', 'जतन करा आणि पुढे', 'पुनरावलोकनासाठी चिन्हांकित करा', 'उत्तर पुसा', 'किती बाकी आहेत'],
    nat: ['2.5', 'जतन करा आणि पुढे', 'पुनरावलोकनासाठी चिन्हांकित करा', 'उत्तर पुसा', 'किती बाकी आहेत'],
    paused: ['पुन्हा ऐका', 'ऐकणे सुरू करा'],
  },
  te: {
    text: ['ఫుల్ స్టాప్', 'కొత్త పేరా', 'చివరి వాక్యం తొలగించు', 'నా సమాధానం చదువు', 'రద్దు చేయి', 'తదుపరి ప్రశ్న', 'సహాయం'],
    mcq: ['ఆప్షన్ బీ', 'సేవ్ చేసి తదుపరి', 'సమీక్ష కోసం గుర్తించు', 'సమాధానం తుడిచివేయి', 'ఎన్ని మిగిలాయి', 'ప్రశ్న చదువు'],
    msq: ['యాడ్ బీ', 'రిమూవ్ ఏ', 'సేవ్ చేసి తదుపరి', 'సమీక్ష కోసం గుర్తించు', 'సమాధానం తుడిచివేయి', 'ఎన్ని మిగిలాయి'],
    nat: ['2.5', 'సేవ్ చేసి తదుపరి', 'సమీక్ష కోసం గుర్తించు', 'సమాధానం తుడిచివేయి', 'ఎన్ని మిగిలాయి'],
    paused: ['మళ్ళీ విను', 'వినడం మొదలుపెట్టు'],
  },
  gu: {
    text: ['પૂર્ણવિરામ', 'નવો ફકરો', 'છેલ્લું વાક્ય કાઢો', 'મારો જવાબ વાંચો', 'પાછું કરો', 'પછીનો પ્રશ્ન', 'મદદ'],
    mcq: ['ઓપ્શન બી', 'સાચવો અને આગળ', 'સમીક્ષા માટે ચિહ્નિત કરો', 'જવાબ ભૂંસો', 'કેટલા બાકી છે', 'પ્રશ્ન વાંચો'],
    msq: ['એડ બી', 'રિમૂવ એ', 'સાચવો અને આગળ', 'સમીક્ષા માટે ચિહ્નિત કરો', 'જવાબ ભૂંસો', 'કેટલા બાકી છે'],
    nat: ['2.5', 'સાચવો અને આગળ', 'સમીક્ષા માટે ચિહ્નિત કરો', 'જવાબ ભૂંસો', 'કેટલા બાકી છે'],
    paused: ['ફરી સાંભળો', 'સાંભળવાનું શરૂ કરો'],
  },
};

/**
 * Words of the answer worth naming in a hint, in order: letters only, four or more, and said
 * once (a word said twice asks "which one?", a needless step in a hint).
 */
export function answerWords(text: string): string[] {
  const words = text.split(/[^\p{L}\p{M}]+/u).filter(Boolean);
  const seen = new Map<string, number>();
  for (const w of words) seen.set(w.toLowerCase(), (seen.get(w.toLowerCase()) ?? 0) + 1);
  return words.filter((w) => [...w].length >= 4 && seen.get(w.toLowerCase()) === 1);
}

/**
 * Editing hints made from the student's own answer: move after its last longer word, change and
 * delete its longest ones. Hindi has its own editing words; Marathi, Telugu and Gujarati take
 * "replace … with …" (Chrome writes "replace" and "with" in the script, read back as English).
 */
function ownWordHints(lang: string, text: string): string[] {
  const words = answerWords(text);
  if (!words.length) return [];
  const last = words[words.length - 1];
  const longest = [...words].sort((a, b) => [...b].length - [...a].length);
  const change = longest[0];
  const gone = longest.find((w) => w !== change && w !== last) ?? longest.find((w) => w !== change) ?? change;
  if (lang === 'hi') return [`${last} के बाद जाओ`, `${change} की जगह … लिखो`, `${gone} हटाओ`];
  if (lang === 'mr' || lang === 'te' || lang === 'gu') return [`replace ${change} with …`];
  return [`move after ${last}`, `change ${change} to …`, `delete ${gone}`];
}

export interface HintOptions {
  /** The language the student is answering in. */
  lang?: string;
  /** The current answer as text: its words become the editing hints. */
  answer?: string;
  /** While "are you sure?" waits: the words that answer it. */
  confirm?: { yes: string; no: string };
  /** On a paper in parts: how to move between them. */
  parts?: string[];
}

/** Every hint for this moment, before any rotation. */
export function allHints(key: HintKey, opts: HintOptions = {}): string[] {
  const lang = opts.lang ?? 'en';
  if (key === 'confirm' && opts.confirm) return [opts.confirm.yes, opts.confirm.no];
  // A language not in LOCAL (Kannada, for now) gets the English hints, never another language's.
  const words = LOCAL[lang]?.[key] ?? HINTS[key];
  // Third and fourth: in the first hints shown, after the ways to answer.
  const base = opts.parts?.length ? [...words.slice(0, 2), ...opts.parts, ...words.slice(2)] : words;
  if (key !== 'text') return base;
  const own = ownWordHints(LOCAL[lang] ? lang : 'en', opts.answer ?? '');
  return own.length ? [...own, ...base] : base;
}

/** A few hints at a time, moving on as `tick` grows. */
export function hintsFor(key: HintKey, tick: number, count = 4, opts: HintOptions = {}): string[] {
  const all = allHints(key, opts);
  if (all.length <= count) return all;
  const start = (tick * count) % all.length;
  return Array.from({ length: count }, (_, i) => all[(start + i) % all.length]);
}

/** The help overlay's sections, in order. The names are the help topics' names ("help maths"). */
export const HELP_SECTIONS = [
  'Moving around',
  'Multiple choice',
  'Multiple select',
  'Numerical answer',
  'Question palette',
  'Writing',
  'Fixing',
  'Listening and reading',
  'Modes and display',
  'Editing anywhere',
  'Maths',
  'Diagrams',
  'Notebooks',
] as const;

/**
 * The help sections worth showing: only what this paper uses. Maths and Diagrams when it has such
 * questions (or the student is writing in that mode), the test's choice, number and palette
 * phrases when it has those questions, and Notebooks only in a notebook, which shows everything
 * else too. Asking for one topic ("help maths") shows that one whatever the paper.
 */
export function helpSections(o: { modes: string[]; mode?: string; notebook: boolean; topic?: string | null }): string[] {
  if (o.topic) return HELP_SECTIONS.filter((t) => t === o.topic);
  const has = new Set(o.modes);
  if (o.mode) has.add(o.mode);
  const objective = has.has('mcq') || has.has('msq') || has.has('nat');
  const show: Record<string, boolean> = {
    'Multiple choice': !o.notebook && has.has('mcq'),
    'Multiple select': !o.notebook && has.has('msq'),
    'Numerical answer': !o.notebook && has.has('nat'),
    'Question palette': !o.notebook && objective,
    Maths: o.notebook || has.has('maths'),
    Diagrams: o.notebook || has.has('diagram'),
    Notebooks: o.notebook,
  };
  return HELP_SECTIONS.filter((t) => show[t] ?? true);
}
