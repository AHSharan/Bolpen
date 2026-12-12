import { LANGS, type Lang } from '@shared/langs';
import { romanCommandKey } from '../interpreter/hinglish';
import { commandKey } from '../interpreter/normalise';
import { spokenDate, spokenRoll } from '../state/voice-match';
import { dateWords, rollWords } from './numbers';
import type { SignInWords } from './words';

// Signing in by voice, as a conversation: the roll number, read back digit by digit, "is that
// right?", then the date of birth the same way. Pure, so every turn is tested on its own. It only
// collects what was said: the centre's server checks it, and counts a wrong try as it always does.

export type Step = 'roll' | 'roll?' | 'dob' | 'dob?' | 'done' | 'off';

export interface Conversation {
  step: Step;
  roll: string;
  /** YYYY-MM-DD. */
  dob: string;
  /** Who the board says sits at this computer: then only the date of birth is asked. */
  seat?: string;
}

const YES = new Set(['yes', 'yes it is', 'yes that is right', 'yes thats right', "yes that's right", 'that is right', "that's right", 'thats right', 'right', 'correct', 'yeah', 'yep', 'ok', 'haan', 'han', 'sahi hai', 'हां', 'हाँ', 'जी हां', 'जी', 'सही है', 'सही', 'हो', 'होय', 'बरोबर', 'बरोबर आहे', 'అవును', 'సరే', 'సరైనదే', 'હા', 'બરાબર', 'બરાબર છે', 'ಹೌದು', 'ಸರಿ'].map(commandKey));
const NO = new Set(['no', 'nope', 'wrong', 'no that is wrong', 'that is wrong', 'not right', 'nahin', 'nahi', 'नहीं', 'नही', 'ना', 'गलत', 'गलत है', 'नाही', 'चूक', 'కాదు', 'లేదు', 'తప్పు', 'ના', 'નહીં', 'ખોટું', 'ಇಲ್ಲ', 'ಅಲ್ಲ', 'ತಪ್ಪು'].map(commandKey));
const STOP = new Set(['stop', 'cancel', 'stop voice sign in', 'i will type', 'type instead', 'रुको', 'बंद करो', 'थांबा', 'ఆపు', 'બંધ કરો', 'ನಿಲ್ಲಿಸು'].map(commandKey));

const ROLL_LEAD = /^(?:no |yes )?(?:it is |its |it's )?(?:my )?(?:roll (?:number|no)(?: is)?|roll is|number is)\s*/i;
const DOB_LEAD = /^(?:no |yes )?(?:it is |its |it's )?(?:my )?(?:date of birth(?: is)?|birth ?day(?: is)?|i was born on|born on)\s*/i;

/**
 * Yes or no, when nothing else was meant: "हां सही है" and "no that's not it" count by their first
 * word. A sentence with both, or with a number in it, is neither: a correction is read as one.
 */
const inSet = (set: Set<string>, k: string) => set.has(k) || set.has(romanCommandKey(k));
function answer(said: string): 'yes' | 'no' | null {
  const key = commandKey(said);
  if (inSet(YES, key)) return 'yes';
  if (inSet(NO, key)) return 'no';
  const ws = key.split(' ');
  if (/\d/.test(romanCommandKey(key)) || ws.length > 5) return null;
  if (inSet(NO, ws[0])) return 'no';
  return inSet(YES, ws[0]) && !ws.some((x) => inSet(NO, x) || x === 'not') ? 'yes' : null;
}

/** The first reading of what was said that has a number in it, or null. */
function rollIn(said: string[]): string | null {
  for (const s of said) {
    const r = spokenRoll(rollWords(s).replace(ROLL_LEAD, '').replace(/^no[,. ]+/i, ''));
    if (/\d/.test(r)) return r;
  }
  return null;
}
function dobIn(said: string[]): string | null {
  for (const s of said) {
    const d = spokenDate(dateWords(s).replace(DOB_LEAD, '').replace(/^no[,. ]+/i, ''));
    if (d) return d;
  }
  return null;
}

/** "00001" → "0, 0, 0, 0, 1": each character said on its own. */
export const digitByDigit = (roll: string) => roll.split('').join(', ');

/** "14 March 2010" in the language, for reading back. */
export const dateAloud = (iso: string, lang: Lang) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString(LANGS[lang].bcp47, { day: 'numeric', month: 'long', year: 'numeric', numberingSystem: 'latn', timeZone: 'UTC' } as Intl.DateTimeFormatOptions);

/** Where the conversation starts, and the first thing said. */
export function begin(w: SignInWords, o: { roll?: string; seat?: string } = {}): { state: Conversation; say: string } {
  if (o.seat && o.roll) return { state: { step: 'dob', roll: o.roll, dob: '', seat: o.seat }, say: w.seatDob(o.seat) };
  if (o.roll) return { state: { step: 'roll?', roll: o.roll, dob: '' }, say: w.isRoll(digitByDigit(o.roll)) };
  return { state: { step: 'roll', roll: '', dob: '' }, say: w.askRoll };
}

/** One turn: what was said (Chrome's guesses, best first) → the next state and what Bolpen answers. */
export function hear(c: Conversation, said: string[], w: SignInWords, lang: Lang): { state: Conversation; say: string } {
  if (inSet(STOP, commandKey(said[0] ?? ''))) return { state: { ...c, step: 'off' }, say: w.stopped };
  // A number said with the yes or no ("no, zero zero zero zero two") is a correction, not an answer.
  const told = answer(said[0] ?? '');
  const given = c.step === 'roll?' ? rollIn(said.slice(0, 1)) : c.step === 'dob?' ? dobIn(said.slice(0, 1)) : null;
  const yes = told === 'yes' && !given;
  const no = told === 'no' && !given;

  if (c.step === 'roll') {
    const roll = rollIn(said);
    return roll ? { state: { ...c, step: 'roll?', roll }, say: w.isRoll(digitByDigit(roll)) } : { state: c, say: w.noRoll };
  }
  if (c.step === 'roll?') {
    if (yes) return { state: { ...c, step: 'dob' }, say: w.askDob };
    if (no) return { state: { ...c, step: 'roll', roll: '' }, say: `${w.again} ${w.askRoll}` };
    // "No, 0 0 0 0 2": the new number is read back in its turn.
    const roll = rollIn(said);
    return roll ? { state: { ...c, roll }, say: w.isRoll(digitByDigit(roll)) } : { state: c, say: w.yesNo };
  }
  if (c.step === 'dob') {
    const dob = dobIn(said);
    return dob ? { state: { ...c, step: 'dob?', dob }, say: w.isDob(dateAloud(dob, lang)) } : { state: c, say: w.noDob };
  }
  if (c.step === 'dob?') {
    if (yes) return { state: { ...c, step: 'done' }, say: w.signingIn };
    if (no) return { state: { ...c, step: 'dob', dob: '' }, say: `${w.again} ${w.askDob}` };
    const dob = dobIn(said);
    return dob ? { state: { ...c, dob }, say: w.isDob(dateAloud(dob, lang)) } : { state: c, say: w.yesNo };
  }
  return { state: c, say: '' };
}

/** The server said no: from the start again (only the date of birth when the board gave the seat). */
export function retry(c: Conversation, why: string, w: SignInWords): { state: Conversation; say: string } {
  return c.seat ? { state: { ...c, step: 'dob', dob: '' }, say: `${why} ${w.askDob}` } : { state: { step: 'roll', roll: '', dob: '' }, say: `${why} ${w.askRoll}` };
}
