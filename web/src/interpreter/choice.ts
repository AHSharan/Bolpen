import { OPTION_LETTERS } from '@shared/paper';
import { explain } from './commands';
import { commandKey } from './normalise';
import type { Action, Ctx } from './types';

// Multiple choice: "option B", "the answer is C", "tick A", "B", "option 2", "vikalp B".
// Speech engines write a spoken letter in many ways ("bee", "see", "sea"), so those are mapped.

const SOUNDS: Record<string, string> = {
  a: 'A', ay: 'A', eh: 'A', hey: 'A',
  b: 'B', be: 'B', bee: 'B', bi: 'B',
  c: 'C', see: 'C', sea: 'C', si: 'C', she: 'C',
  d: 'D', dee: 'D', de: 'D', di: 'D',
  e: 'E', ee: 'E',
  f: 'F', ef: 'F', eff: 'F',
  g: 'G', gee: 'G', ji: 'G',
  h: 'H', aitch: 'H', edge: 'H',
  '1': 'A', one: 'A', first: 'A',
  '2': 'B', two: 'B', second: 'B',
  '3': 'C', three: 'C', third: 'C',
  '4': 'D', four: 'D', fourth: 'D',
};

// વિકલ્પ is "option" in Gujarati; "વિકલ્પ બી છે" ends with છે ("is"). ಆಯ್ಕೆ is "option" in Kannada,
// ಉತ್ತರ "answer", and "ಆಯ್ಕೆ ಬಿ ಸರಿ" ends with ಸರಿ ("correct").
const LEAD = '(?:(?:my |the )?(?:answer|correct answer|right answer|option|choice|vikalp|विकल्प|पर्याय|ఎంపిక|વિકલ્પ|ಆಯ್ಕೆ|ಉತ್ತರ)(?: is| will be| hai| है| आहे)?|tick|mark|choose|pick|i choose|i pick|i think|i think it is|it is|its)';
const PICK = new RegExp(`^(?:${LEAD} )+(?:option |choice |letter )?(?:number |no )?([^ ]+)(?: hai| है| છે| ಸರಿ)?$`);
// "C is the answer", "option C is correct", "B is the right option".
const SAID_FIRST = /^(?:(?:the )?(?:option|choice) )?([^ ]+) (?:is|will be) (?:the )?(?:(?:correct|right) )?(?:answer|option|choice|one)$|^(?:(?:the )?(?:option|choice) )?([^ ]+) is (?:correct|right)$/;
// "the third option", "second one".
const ORDINAL = /^(?:the )?(first|second|third|fourth) (?:option|choice|one)$/;
const NUMBERED = /^(?:[1-8]|one|two|three|four|first|second|third|fourth)$/;
const ALONE = /^([a-h])$/;
const CLEAR = /^(?:clear|remove|undo|untick|cancel)(?: (?:my|the))? (?:choice|answer choice|tick|option)$|^untick$|^no option$/;

/** A choice for a multiple-choice question, or null if this is not one. */
export function matchChoice(key: string, heard: string, ctx: Ctx): Action | null {
  const n = ctx.options ?? 0;
  if (!n) return null;
  if (CLEAR.test(key)) return { type: 'command', id: 'clear_choice', explanation: explain(heard, 'cleared the ticked option') };
  const first = SAID_FIRST.exec(key);
  const ord = ORDINAL.exec(key);
  const m = PICK.exec(key) ?? ALONE.exec(key) ?? (first ? [first[0], first[1] ?? first[2]] : null) ?? (ord ? [ord[0], ord[1]] : null);
  if (!m) return null;
  // "the answer is 4" is working ("2 + 2 is 4"), not option D: numbers count only after "option".
  if (NUMBERED.test(m[1]) && !ord && !/(?:^|\s)(?:option|choice|vikalp|विकल्प|पर्याय|ఎంపిక|વિકલ્પ|ಆಯ್ಕೆ)(?:\s|$)/.test(key)) return null;
  // "4 is the answer" is working too; a letter or a sound-alike said first is an option.
  if (first && NUMBERED.test(m[1]) && !/^(?:the )?(?:option|choice) /.test(key)) return null;
  const letter = SOUNDS[m[1]] ?? (/^[a-h]$/.test(m[1]) ? m[1].toUpperCase() : null);
  if (!letter) return null;
  const last = OPTION_LETTERS[n - 1];
  if (OPTION_LETTERS.indexOf(letter) >= n) return { type: 'ignored', reason: 'no-such-option', explanation: explain(heard, `there are only options A to ${last}. Nothing was ticked.`) };
  return { type: 'command', id: 'choose', args: { option: letter }, explanation: explain(heard, `ticked option ${letter}`) };
}

// Multiple select: one or more options can be right.
//   "options A and C", "A, C and D", "the answers are B and D"  → exactly those are ticked
//   "add B", "B too", "option B"                                → B is ticked as well
//   "remove A", "untick A"                                      → A is no longer ticked
//   "clear", "clear my choices"                                 → nothing is ticked
// In Hindi, Marathi, Telugu and Gujarati the letters arrive in that script and are read back as
// English (hinglish.ts); the joining and action words are listed here as they are written.

// "end": English "and" as Chrome writes it in Devanagari and Gujarati (एंड, એન્ડ), read back as "end".
const AND = new Set(['and', 'end', 'aur', 'और', 'आणि', 'ani', 'మరియు', 'ఇంకా', 'અને', 'ane', 'ಮತ್ತು', 'ಹಾಗೂ', '&', 'comma']);
// "option", "choice" and their plurals, in every language (numbers count only after one of these).
const OPTION_WORD = new Set(['option', 'options', 'choice', 'choices', 'letter', 'letters', 'vikalp', 'विकल्प', 'पर्याय', 'ఎంపిక', 'ఎంపికలు', 'વિકલ્પ', 'વિકલ્પો', 'ಆಯ್ಕೆ', 'ಆಯ್ಕೆಗಳು']);
// Words before the letters that only introduce them ("the answers are …").
const LEAD_WORDS = new Set(['the', 'my', 'answer', 'answers', 'correct', 'right', 'is', 'are', 'will', 'be', 'tick', 'select', 'choose', 'pick', 'i', 'both']);
// Words after the letters that only close the sentence ("… है", "… आहे", "… છે", "… both",
// "… are correct", "… are the answers").
const TAIL_WORDS = new Set(['hai', 'hain', 'है', 'हैं', 'आहे', 'आहेत', 'છે', 'ಸರಿ', 'both']);
const TAIL_PHRASES = /(?: (?:are|is) (?:the )?(?:(?:correct|right) )?(?:answers?|options?|ones?)| (?:are|is) (?:correct|right))$/;
const ADD_FIRST = new Set(['add', 'plus']);
const ADD_LAST = new Set(['too', 'as well', 'bhi', 'भी', 'jodo', 'जोडो', 'जोडा', 'पण', 'జోడించు', 'జోడించండి', 'కూడా', 'ઉમેરો', 'પણ', 'ಸೇರಿಸು', 'ಸೇರಿಸಿ', 'ಕೂಡ'].map((p) => commandKey(p)));
const REMOVE_FIRST = new Set(['remove', 'untick', 'unselect', 'deselect', 'drop']);
const REMOVE_LAST = new Set(['hatao', 'हटाओ', 'निकालो', 'काढा', 'काढून टाका', 'తీసివేయి', 'తీసివేయండి', 'తొలగించు', 'કાઢો', 'હટાવો', 'ತೆಗೆ', 'ತೆಗೆಯಿರಿ', 'ತೆಗೆದುಹಾಕು', 'ತೆಗೆದುಹಾಕಿ'].map((p) => commandKey(p)));
const MULTI_CLEAR = new Set(
  [
    'clear', 'clear all', 'clear choices', 'clear my choices', 'clear the choices', 'clear options', 'clear the options', 'clear selection', 'clear my selection',
    'untick all', 'remove all', 'untick everything', 'remove all options',
    'सब हटाओ', 'सारे हटाओ', 'चयन हटाओ', 'sab hatao',
    'निवड पुसा', 'सर्व काढा', 'सगळे काढा',
    'అన్నీ తీసివేయి', 'ఎంపికలు తొలగించు', 'అన్నీ తొలగించు',
    'બધું કાઢો', 'બધા કાઢો', 'પસંદગી સાફ કરો',
    'ಎಲ್ಲಾ ತೆಗೆ', 'ಎಲ್ಲವನ್ನೂ ತೆಗೆ', 'ಎಲ್ಲಾ ತೆಗೆದುಹಾಕು', 'ಆಯ್ಕೆ ಅಳಿಸು',
  ].map((p) => commandKey(p)),
);

/** The option a word names, or null: "c" → C, "see" → C, "2" → B (numbers only after "option"). */
function letterOf(t: string, sounds: boolean, numbers: boolean): string | null {
  if (/^[a-h]$/.test(t)) return t.toUpperCase();
  if (!sounds) return null;
  const l = SOUNDS[t];
  if (!l) return null;
  return NUMBERED.test(t) && !numbers ? null : l;
}

/** Takes an action word off the front or the end: ["add", "b"] → add, ["b"]. */
function actionOf(toks: string[]): ['set' | 'add' | 'remove' | null, string[]] {
  if (ADD_FIRST.has(toks[0])) return ['add', toks.slice(1)];
  if (REMOVE_FIRST.has(toks[0])) return ['remove', toks.slice(1)];
  if (toks[0] === 'take' && toks[1] === 'off') return ['remove', toks.slice(2)];
  if (toks[0] === 'also' && toks.length > 1) return ['add', toks.slice(1)];
  for (const k of [2, 1]) {
    const end = toks.slice(-k).join(' ');
    if (toks.length > k && ADD_LAST.has(end)) return ['add', toks.slice(0, -k)];
    if (toks.length > k && REMOVE_LAST.has(end)) return ['remove', toks.slice(0, -k)];
  }
  return [null, toks];
}

/** A change to the ticked options of a multiple-select question, or null if this is not one. */
export function matchMulti(key: string, heard: string, ctx: Ctx): Action | null {
  const n = ctx.options ?? 0;
  if (!n || !ctx.multi) return null;
  if (MULTI_CLEAR.has(key) || CLEAR.test(key)) return { type: 'command', id: 'clear_choice', explanation: explain(heard, 'cleared the ticked options') };
  const tail = TAIL_PHRASES.test(key);
  let [op, toks] = actionOf(key.replace(TAIL_PHRASES, '').split(' ').filter(Boolean));
  while (toks.length > 1 && TAIL_WORDS.has(toks[toks.length - 1])) toks = toks.slice(0, -1);
  const named = toks.some((t) => OPTION_WORD.has(t));
  let lead = !!op || tail;
  // "the correct options are B and D": the words before the letters only introduce them.
  while (toks.length > 1 && (LEAD_WORDS.has(toks[0]) || (named && OPTION_WORD.has(toks[0])))) {
    lead = true;
    toks = toks.slice(1);
  }
  const letters: string[] = [];
  for (const t of toks) {
    if (AND.has(t) || OPTION_WORD.has(t)) continue;
    // Sound-alikes ("bee", "see") count only when the words say these are options.
    const l = letterOf(t, lead || named, named);
    if (!l) return null;
    if (!letters.includes(l)) letters.push(l);
  }
  if (!letters.length) return null;
  if (letters.some((l) => OPTION_LETTERS.indexOf(l) >= n)) {
    return { type: 'ignored', reason: 'no-such-option', explanation: explain(heard, `there are only options A to ${OPTION_LETTERS[n - 1]}. Nothing was changed.`) };
  }
  letters.sort((x, y) => OPTION_LETTERS.indexOf(x) - OPTION_LETTERS.indexOf(y));
  // One option said on its own is ticked as well: ticking B never unticks the others.
  op ??= letters.length > 1 ? 'set' : 'add';
  const list = listLetters(letters);
  const what = op === 'set' ? `ticked ${letters.length > 1 ? 'options' : 'option'} ${list}` : op === 'add' ? `ticked ${list} as well` : `unticked ${list}`;
  return { type: 'command', id: 'choose_many', args: { op, options: letters.join(',') }, explanation: explain(heard, what) };
}

/** "A", "A and C", "A, B and D". */
export function listLetters(letters: string[]): string {
  return letters.length <= 1 ? (letters[0] ?? '') : `${letters.slice(0, -1).join(', ')} and ${letters[letters.length - 1]}`;
}
