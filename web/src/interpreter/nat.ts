import { explain } from './commands';
import { romanCommandKey } from './hinglish';
import { commandKey, normalise } from './normalise';
import { readInteger } from './numbers';
import type { Action } from './types';

// Numerical answer: the answer is one number, said or typed.
//   "2.5", "minus 3.75", "the answer is 12", "two point five", "point zero five", "negative 4"
//   Hindi "दो दशमलव पांच", Marathi "दोन दशांश पाच", Telugu "రెండు పాయింట్ ఐదు", Gujarati "બે પોઇન્ટ પાંચ".
// Chrome usually writes numbers as digits in every language; number words are read too. Only a
// whole utterance that is one number is the answer: anything else said is rough work.

const MINUS = new Set(['minus', 'negative', 'माइनस', 'मायनस', 'ऋण', 'उणे', 'మైనస్', 'ఋణ', 'માઇનસ', 'માઈનસ', 'ઋણ']);
const POINT = new Set(['point', 'dot', 'decimal', 'दशमलव', 'पॉइंट', 'पॉईंट', 'पोइंट', 'दशांश', 'పాయింట్', 'దశాంశం', 'పాయింటు', 'પોઇન્ટ', 'પોઈન્ટ', 'દશાંશ'].map((p) => commandKey(p)));
// Words before the number that only introduce it, and words after it that close the sentence.
const LEAD = /^(?:(?:so |and )?(?:my |the |final )?(?:answer|value|result)(?: is| will be| comes to| comes out to)?|it is|its|it's|enter|type|write|उत्तर(?: है)?|जवाब(?: है)?|उत्तर आहे|సమాధానం|జవాబు|જવાબ(?: છે)?|ઉત્તર(?: છે)?)\s+/;
// "… है", and a full stop said after the number.
const TAIL = /\s+(?:है|आहे|છે|hai|full stop|fullstop|period|पूर्ण विराम|पूर्णविराम)$/;
const CLEAR = /^(?:clear|clear it|clear the number|clear number|clear the answer box|delete the number|साफ करो|पुसा|తుడిచివేయి|સાફ કરો)$/;
const BACKSPACE = /^(?:backspace|back space|delete last digit|delete the last digit|remove last digit|remove the last digit|आखिरी अंक हटाओ|शेवटचा अंक काढा|చివరి అంకె తొలగించు|છેલ્લો અંક કાઢો)$/;

// Zero in Telugu and Gujarati (Hindi and Marathi "शून्य" is read in numbers.ts).
const ZERO: Record<string, string> = { 'సున్నా': 'zero', 'શૂન્ય': 'zero' };

/** The longest a numerical answer can be, as on the GATE keypad's display. */
export const MAX_NUMBER_LENGTH = 12;

/** A digit said as a word ("five", "पांच", "ఐదు" read back as "five") or written ("5"). */
function digitOf(t: string): string | null {
  if (/^\d+$/.test(t)) return t;
  const n = readInteger([t], 0);
  return n && n.value < 10 ? String(n.value) : null;
}

/**
 * The number in a whole utterance, as it should be written ("-2.5", "0.05", "12"), or null when
 * the words are not one number.
 */
export function spokenNumber(said: string): string | null {
  let t = normalise(said)
    .replace(/[−–—]/g, '-')
    // "1,250" and the Indian "1,25,000".
    .replace(/(\d),(?=\d)/g, '$1')
    .replace(/(\d)\s*\.\s*(\d)/g, '$1.$2');
  t = t.replace(LEAD, '').replace(TAIL, '').trim();
  // Written as digits: "2.5", "-3", ".5", "- 4.25".
  const plain = /^(-)?\s*(\d*\.?\d+|\d+\.)$/.exec(t);
  if (plain) return tidy(`${plain[1] ?? ''}${plain[2]}`);
  // Said as words, perhaps mixed with digits: "minus two point five", "दो दशमलव पांच", "12 point 5".
  const toks = romanCommandKey(commandKey(t.replace(/(\d)\.(\d)/g, '$1 point $2'))).split(' ').filter(Boolean);
  let i = 0;
  let sign = '';
  if (MINUS.has(toks[0]) || toks[0] === '-') {
    sign = '-';
    i = 1;
  }
  let int = '';
  if (toks[i] !== undefined && !POINT.has(toks[i])) {
    const whole = readWhole(toks.map((w) => ZERO[w] ?? w), i);
    if (!whole) return null;
    int = whole.value;
    i = whole.next;
  }
  let frac = '';
  if (POINT.has(toks[i]) || toks[i] === '.') {
    i++;
    for (; i < toks.length; i++) {
      const d = digitOf(ZERO[toks[i]] ?? toks[i]);
      if (d === null) return null;
      frac += d;
    }
    if (!frac) return null;
  }
  if (i !== toks.length || (!int && !frac)) return null;
  return tidy(`${sign}${int || '0'}${frac ? `.${frac}` : ''}`);
}

/** A whole number at toks[i]: digits ("12"), or words up to the thousands ("one thousand two hundred and five"). */
function readWhole(toks: string[], i: number): { value: string; next: number } | null {
  if (/^\d+$/.test(toks[i])) return { value: toks[i], next: i + 1 };
  const first = readInteger(toks, i);
  if (!first) return null;
  let value = first.value;
  let next = first.next;
  if (toks[next] === 'thousand') {
    value *= 1000;
    next++;
    const rest = readInteger(toks, toks[next] === 'and' ? next + 1 : next);
    if (rest && rest.value < 1000) {
      value += rest.value;
      next = rest.next;
    }
  }
  return { value: String(value), next };
}

/** "-0" is "0", "007" is "7", ".5" is "0.5"; trailing zeros after the point are kept ("2.50"). */
function tidy(n: string): string | null {
  const m = /^(-)?(\d*)(?:\.(\d*))?$/.exec(n);
  if (!m) return null;
  const int = (m[2] || '0').replace(/^0+(?=\d)/, '');
  const out = `${m[1] && (int !== '0' || /[1-9]/.test(m[3] ?? '')) ? '-' : ''}${int}${m[3] !== undefined && m[3] !== '' ? `.${m[3]}` : ''}`;
  return out.length > MAX_NUMBER_LENGTH ? null : out;
}

/**
 * What a key on the on-screen keypad (or the keyboard) does to the number being entered:
 * digits and the point are added, the minus sign goes in front (or comes off), backspace removes
 * the last character, clear empties it. Returns the number unchanged when the key cannot apply.
 */
export function pressKey(value: string, key: string): string {
  if (key === 'clear') return '';
  if (key === 'backspace') return value.slice(0, -1);
  if (key === '-') return value.startsWith('-') ? value.slice(1) : `-${value}`;
  if (value.replace('-', '').length >= MAX_NUMBER_LENGTH) return value;
  if (key === '.') return value.includes('.') ? value : `${/^-?$/.test(value) ? `${value}0` : value}.`;
  if (/^\d$/.test(key)) return /^-?0$/.test(value) ? value.replace(/0$/, key) : value + key;
  return value;
}

/** Keeps only what a number can hold, for text typed or pasted into the answer box. */
export function cleanTyped(text: string): string {
  let out = '';
  for (const ch of text.replace(/[−–—]/g, '-')) out = pressKey(out, ch === '-' && out ? '' : ch);
  return out;
}

/** A numerical answer said on a numerical-answer question, or null if this is not one. */
export function matchNumber(key: string, heard: string): Action | null {
  if (CLEAR.test(key)) return { type: 'command', id: 'nat_clear', explanation: explain(heard, 'cleared the number') };
  if (BACKSPACE.test(key)) return { type: 'command', id: 'nat_backspace', explanation: explain(heard, 'removed the last digit') };
  const value = spokenNumber(heard);
  if (value === null) {
    // "2.5 ohm": the box takes only the number. Nothing is guessed: Bolpen says how to enter it.
    const unit = /^(.*\d)\s+([\p{L}\p{M}]+(?:\s+[\p{L}\p{M}]+)?)$/u.exec(heard.trim());
    const n = unit ? spokenNumber(unit[1]) : null;
    if (n !== null) return { type: 'ignored', reason: 'nat-unit', explanation: explain(heard, `nothing entered: the answer box takes only the number. Say "${n}".`) };
    return null;
  }
  return { type: 'command', id: 'nat_set', args: { value }, explanation: explain(heard, `entered ${value}`) };
}
