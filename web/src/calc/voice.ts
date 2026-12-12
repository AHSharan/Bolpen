import { parseSpokenMath } from '../interpreter/math';
import type { MathNode } from '../interpreter/math/ast';
import { normalise } from '../interpreter/normalise';
import type { Angle } from './evaluate';

// The calculator by voice. Sums are read by the same maths engine as maths answers
// ("45 divided by 3", "square root of 16 plus 9", "sine of 30 degrees", "2 to the power 10")
// and written out for the calculator ("45 ÷ 3", "√(16) + 9", "sin(30°)", "2^10").
//
//   closed: "calculator", "open the calculator"                      opens it
//           "calculate 45 divided by 3"                               opens it and shows 15
//   open:   "calculate …", "what is …", or just the sum               shows the answer
//           "equals", "clear", "backspace", "memory plus", "memory recall", "memory clear",
//           "degrees", "radians"                                      the keys
//           "close calculator", "close"                               closes it
// While it is open, everything said is for the calculator: a line it cannot use is never
// written into the answer. While it is closed, only "calculator" and "calculate" with a sum it
// can work out are for it; "calculate the area of the triangle" is dictation as usual.

export type CalcHeard =
  | { kind: 'open' }
  | { kind: 'close' }
  | { kind: 'sum'; expr: string }
  | { kind: 'key'; key: string }
  | { kind: 'angle'; angle: Angle }
  | { kind: 'unclear'; hint: string };

export const CALC_HINT = 'The calculator is open. Say "calculate" and the sum, or "close calculator".';
export const SUM_HINT = 'I could not read that as a sum. Try "calculate 45 divided by 3".';

const OPEN = /^(?:(?:open|show|start|use|bring up)(?: the| a| my)? )?calculator(?: on)?$/;
const CLOSE = /^(?:(?:close|hide|exit|shut|quit)(?: the)? calculator|calculator (?:off|close)|close it|close|exit|done)$/;
const CALCULATE = /^(?:calculate|compute|work out)\s+(.+)$/;
const WHAT_IS = /^(?:what is|what's|whats)\s+(.+)$/;
const KEYS: [RegExp, string][] = [
  [/^(?:equals?|equal to|is equal to|enter|answer)$/, '='],
  [/^(?:clear|clear all|all clear|clear it|reset|ac)$/, 'clear'],
  [/^(?:backspace|back space|delete|delete last|rub out)$/, 'back'],
  [/^(?:memory|m) (?:clear|cancel)$|^mc$/, 'MC'],
  [/^(?:memory|m) (?:recall|read)$|^mr$/, 'MR'],
  [/^(?:memory|m) (?:plus|add)$|^add to memory$/, 'M+'],
  [/^(?:memory|m) (?:minus|subtract)$|^subtract from memory$/, 'M−'],
];
const ANGLE = /^(?:(?:use|switch to|change to|in)(?: the)? )?(degrees?|radians?)(?: mode)?$/;

/**
 * What a line said means to the calculator, or null when it is not for the calculator (only
 * possible while it is closed).
 */
export function hearCalculator(said: string, open: boolean, corrections: Record<string, string> = {}): CalcHeard | null {
  const t = normalise(said)
    .replace(/^(?:please|ok|okay) /, '')
    .replace(/ please$/, '');
  if (OPEN.test(t)) return { kind: 'open' };
  if (/calculator/.test(t) && CLOSE.test(t)) return { kind: 'close' };
  const asked = CALCULATE.exec(t)?.[1] ?? (open ? WHAT_IS.exec(t)?.[1] : undefined);
  if (asked !== undefined) {
    const expr = sumFromWords(asked, corrections);
    if (expr) return { kind: 'sum', expr };
    return open ? { kind: 'unclear', hint: SUM_HINT } : null;
  }
  if (!open) return null;
  if (CLOSE.test(t)) return { kind: 'close' };
  for (const [re, key] of KEYS) if (re.test(t)) return { kind: 'key', key };
  const angle = ANGLE.exec(t)?.[1];
  if (angle) return { kind: 'angle', angle: angle.startsWith('deg') ? 'deg' : 'rad' };
  const expr = sumFromWords(t, corrections);
  if (expr) return { kind: 'sum', expr };
  return { kind: 'unclear', hint: CALC_HINT };
}

/** A sum said in words (or written by the recogniser as "45 / 3"), in the calculator's own form, or null. */
export function sumFromWords(words: string, corrections: Record<string, string> = {}): string | null {
  const w = words.replace(/\s*(?:is equal to|equal to|equals|=)\s*$/, '').trim();
  if (!w) return null;
  const m = parseSpokenMath(w, corrections);
  if (m.ok && m.ast) {
    const out = write(m.ast);
    if (out) return out.s;
  }
  // Already a calculator sum: digits and its own symbols.
  if (/\d/.test(w) && /^[\d\s.+\-−*/×÷^()√π²]+$/.test(w)) return w;
  return null;
}

// How tightly each form binds: a part that binds less than its place needs is put in brackets.
const ADD = 1;
const MUL = 2;
const NEG = 3;
const POW = 4;
const ATOM = 5;

type Out = { s: string; p: number };
const FNS = new Set(['sin', 'cos', 'tan', 'log', 'ln']);

const at = (o: Out, p: number) => (o.p >= p ? o.s : `(${o.s})`);
/** What is inside a bracket said after sin or root: sin(π ÷ 6), not sin((π ÷ 6)). */
const inner = (n: MathNode): MathNode => (n.t === 'group' ? n.e : n);

/** The calculator's form of a maths tree, or null when the calculator has nothing for it (x, ∫, n!, …). */
function write(n: MathNode): Out | null {
  switch (n.t) {
    case 'num':
      return /^\d*\.?\d+$/.test(n.v) ? { s: n.v, p: ATOM } : null;
    case 'var':
      return n.name === 'pi' || n.name === 'π' ? { s: 'π', p: ATOM } : n.name === 'e' ? { s: 'e', p: ATOM } : null;
    case 'group': {
      const e = write(n.e);
      return e && { s: `(${e.s})`, p: ATOM };
    }
    case 'bin': {
      const l = write(n.l);
      const r = write(n.r);
      if (!l || !r) return null;
      if (n.op === '+') return { s: `${at(l, ADD)} + ${at(r, ADD)}`, p: ADD };
      if (n.op === '-') return { s: `${at(l, ADD)} − ${at(r, MUL)}`, p: ADD };
      if (n.op === '*' || n.op === 'impl') return { s: `${at(l, MUL)} × ${at(r, NEG)}`, p: MUL };
      if (n.op === '/') return { s: `${at(l, MUL)} ÷ ${at(r, NEG)}`, p: MUL };
      return null;
    }
    case 'frac': {
      const a = write(n.num);
      const b = write(n.den);
      return a && b && { s: `${at(a, MUL)} ÷ ${at(b, NEG)}`, p: MUL };
    }
    case 'neg': {
      const e = write(n.e);
      return e && { s: `−${at(e, NEG)}`, p: NEG };
    }
    case 'pow': {
      const b = write(n.base);
      const e = write(n.exp);
      if (!b || !e) return null;
      return { s: e.s === '2' ? `${at(b, ATOM)}²` : `${at(b, ATOM)}^${at(e, NEG)}`, p: POW };
    }
    case 'sqrt': {
      const e = write(inner(n.e));
      // The calculator has a square root only.
      return e && (n.n === undefined || n.n === 2) ? { s: `√(${e.s})`, p: ATOM } : null;
    }
    case 'fn': {
      if (!FNS.has(n.name) || n.inv || n.base) return null;
      const a = write(inner(n.arg));
      if (!a) return null;
      const f = { s: `${n.name}(${a.s})`, p: ATOM };
      if (!n.power) return f;
      const p = write(n.power);
      return p && { s: p.s === '2' ? `${f.s}²` : `${f.s}^${at(p, NEG)}`, p: POW };
    }
    case 'deg': {
      const e = write(n.e);
      return e && { s: `${at(e, ATOM)}°`, p: ATOM };
    }
    default:
      return null;
  }
}

/** An answer read aloud: "−4" is "minus 4", "1.5×10^−7" is "1.5 times 10 to the power minus 7". */
export function answerToSpeech(text: string): string {
  return text.replace('×10^', ' times 10 to the power ').replace(/−/g, 'minus ');
}
