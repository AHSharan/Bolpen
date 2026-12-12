import { numberToWords } from '../numbers';
import type { MathNode } from './ast';

// AST -> LaTeX, AST -> canonical spoken English, AST -> math.js expression.

const GREEK_TEX: Record<string, string> = {
  alpha: '\\alpha',
  beta: '\\beta',
  gamma: '\\gamma',
  delta: '\\delta',
  theta: '\\theta',
  lambda: '\\lambda',
  mu: '\\mu',
  pi: '\\pi',
  sigma: '\\sigma',
  omega: '\\omega',
  phi: '\\phi',
};
const FN_TEX: Record<string, string> = { sin: '\\sin', cos: '\\cos', tan: '\\tan', cot: '\\cot', sec: '\\sec', cosec: '\\csc', log: '\\log', ln: '\\ln' };
const REL_TEX: Record<string, string> = { '=': '=', '≠': '\\neq ', '<': '<', '>': '>', '≤': '\\leq ', '≥': '\\geq ', '∝': '\\propto ', '≈': '\\approx ' };
const UNIT_TEX: Record<string, string> = { 'm/s^2': '\\mathrm{m/s^{2}}', 'Ω': '\\Omega', 'km/h': '\\mathrm{km/h}', '°C': '^{\\circ}\\mathrm{C}' };

/** Joins two LaTeX pieces, adding a space only where a command name would run into a letter. */
function join(a: string, b: string): string {
  if (/\\[a-zA-Z]+$/.test(a) && /^[a-zA-Z0-9]/.test(b)) return `${a} ${b}`;
  return a + b;
}

function needsParensAsBase(n: MathNode): boolean {
  return n.t === 'bin' || n.t === 'neg' || n.t === 'pm' || n.t === 'frac' || n.t === 'chain' || n.t === 'fn';
}

function unwrap(n: MathNode): MathNode {
  return n.t === 'group' ? n.e : n;
}

export function toLatex(n: MathNode): string {
  switch (n.t) {
    case 'num':
      return n.v;
    case 'var':
      return n.greek ? (GREEK_TEX[n.name] ?? n.name) : n.name;
    case 'bin': {
      const l = toLatex(n.l);
      const r = toLatex(n.r);
      if (n.op === 'impl') {
        // 2·3 needs a dot; 4ac does not.
        if (/[0-9]$/.test(l) && /^[0-9]/.test(r)) return `${l}\\cdot ${r}`;
        return join(l, r);
      }
      const op = { '+': '+', '-': '-', '±': '\\pm ', '*': '\\times ', '/': '\\div ' }[n.op];
      return join(l + op, r);
    }
    case 'neg':
      return `-${toLatex(n.e)}`;
    case 'pm':
      return `\\pm ${toLatex(n.e)}`;
    case 'pow': {
      const base = toLatex(n.base);
      const b = needsParensAsBase(n.base) ? `\\left(${base}\\right)` : n.base.t === 'pow' || n.base.t === 'sqrt' ? `{${base}}` : base;
      return `${b}^{${toLatex(unwrap(n.exp))}}`;
    }
    case 'sqrt':
      return n.n === 3 ? `\\sqrt[3]{${toLatex(unwrap(n.e))}}` : `\\sqrt{${toLatex(unwrap(n.e))}}`;
    case 'frac':
      return `\\frac{${toLatex(unwrap(n.num))}}{${toLatex(unwrap(n.den))}}`;
    case 'group':
      return n.hidden ? toLatex(n.e) : `\\left(${toLatex(n.e)}\\right)`;
    case 'fn': {
      let f = FN_TEX[n.name] ?? `\\operatorname{${n.name}}`;
      if (n.base) f += `_{${toLatex(n.base)}}`;
      if (n.inv) f += '^{-1}';
      else if (n.power) f += `^{${toLatex(n.power)}}`;
      // \sin\theta, \sin x, \sin 2x, \sin\left(x+1\right)
      return join(f, toLatex(n.arg));
    }
    case 'sub':
      return `${toLatex(n.base)}_{${toLatex(unwrap(n.sub))}}`;
    case 'deg':
      return `${toLatex(n.e)}^{\\circ}`;
    case 'pct':
      return `${toLatex(n.e)}\\%`;
    case 'fact':
      return `${toLatex(n.e)}!`;
    case 'unit':
      return `${toLatex(n.e)}\\,${UNIT_TEX[n.unit] ?? `\\mathrm{${n.unit}}`}`;
    case 'int':
      return `\\int${n.lo && n.hi ? `_{${toLatex(n.lo)}}^{${toLatex(n.hi)}}` : ''} ${toLatex(n.e)}\\,d${n.v}`;
    case 'deriv':
      return `\\frac{d}{d${n.v}}\\left(${toLatex(unwrap(n.e))}\\right)`;
    case 'lim':
      return `\\lim_{${n.v}\\to ${toLatex(n.to)}} ${toLatex(n.e)}`;
    case 'chain':
      return n.parts.map((p, i) => (i ? REL_TEX[n.ops[i - 1]] : '') + toLatex(p)).join('');
    case 'prefix':
      return `${n.op === '∠' ? '\\angle ' : '\\triangle '}${toLatex(n.e)}`;
  }
}

// ---------- spoken ----------

const GREEK_WORD: Record<string, string> = { pi: 'pi' };
const FN_WORD: Record<string, string> = { sin: 'sine', cos: 'cos', tan: 'tan', cot: 'cot', sec: 'sec', cosec: 'cosec', log: 'log', ln: 'natural log' };
const REL_WORD: Record<string, string> = {
  '=': 'equals',
  '≠': 'is not equal to',
  '<': 'is less than',
  '>': 'is greater than',
  '≤': 'is less than or equal to',
  '≥': 'is greater than or equal to',
  '∝': 'is proportional to',
  '≈': 'is approximately',
};
const UNIT_WORD: Record<string, string> = { nm: 'nanometres', mm: 'millimetres', km: 'kilometres', Hz: 'hertz', '°C': 'degrees Celsius', mol: 'moles', g: 'grams', L: 'litres', 'm/s': 'metres per second', 'm/s^2': 'metres per second squared', m: 'metres', cm: 'centimetres', kg: 'kilograms', s: 'seconds', N: 'newtons', J: 'joules', W: 'watts', V: 'volts', A: 'amperes', 'Ω': 'ohms', K: 'kelvin', 'km/h': 'kilometres per hour' };

export function toSpoken(n: MathNode): string {
  switch (n.t) {
    case 'num':
      return numberToWords(Number(n.v));
    case 'var':
      return n.greek ? (GREEK_WORD[n.name] ?? n.name) : n.name;
    case 'bin': {
      if (n.op === 'impl') return `${toSpoken(n.l)} ${toSpoken(n.r)}`;
      const op = { '+': 'plus', '-': 'minus', '±': 'plus or minus', '*': 'times', '/': 'divided by' }[n.op];
      return `${toSpoken(n.l)} ${op} ${toSpoken(n.r)}`;
    }
    case 'neg':
      return `minus ${toSpoken(n.e)}`;
    case 'pm':
      return `plus or minus ${toSpoken(n.e)}`;
    case 'pow': {
      const e = n.exp;
      const what = e.t === 'num' && e.v === '2' ? 'squared' : e.t === 'num' && e.v === '3' ? 'cubed' : `to the power ${toSpoken(e)}`;
      if (n.base.t === 'group' && n.base.whole) return `${toSpoken(n.base.e)}, whole ${what}`;
      return `${toSpoken(n.base)} ${what}`;
    }
    case 'sqrt':
      return `${n.n === 3 ? 'the cube root of' : 'the square root of'} ${toSpoken(unwrap(n.e))}${isSimple(unwrap(n.e)) ? '' : ', end root'}`;
    case 'frac':
      if (n.allOver) return `${toSpoken(n.num)}, all over ${toSpoken(unwrap(n.den))}`;
      return isSimple(unwrap(n.num)) && isSimple(unwrap(n.den))
        ? `${toSpoken(unwrap(n.num))} over ${toSpoken(unwrap(n.den))}`
        : `the fraction ${toSpoken(unwrap(n.num))}, over ${toSpoken(unwrap(n.den))}, end fraction`;
    case 'group':
      return n.hidden ? toSpoken(n.e) : `open bracket ${toSpoken(n.e)} close bracket`;
    case 'fn': {
      const f = FN_WORD[n.name] ?? n.name;
      const p = n.inv ? ' inverse' : n.power ? (n.power.t === 'num' && n.power.v === '2' ? ' squared' : ' cubed') : '';
      return n.base ? `${f} base ${toSpoken(n.base)}${p} of ${toSpoken(n.arg)}` : `${f}${p} ${toSpoken(n.arg)}`;
    }
    case 'sub':
      return `${toSpoken(n.base)} sub ${toSpoken(n.sub)}`;
    case 'deg':
      return `${toSpoken(n.e)} degrees`;
    case 'pct':
      return `${toSpoken(n.e)} percent`;
    case 'fact':
      return `${toSpoken(n.e)} factorial`;
    case 'unit':
      return `${toSpoken(n.e)} ${UNIT_WORD[n.unit] ?? n.unit}`;
    case 'int':
      return `the integral ${n.lo && n.hi ? `from ${toSpoken(n.lo)} to ${toSpoken(n.hi)} ` : ''}of ${toSpoken(n.e)} d ${n.v}`;
    case 'deriv':
      return `d by d ${n.v} of ${toSpoken(n.e)}`;
    case 'lim':
      return `the limit as ${n.v} tends to ${toSpoken(n.to)} of ${toSpoken(n.e)}`;
    case 'chain':
      return n.parts.map((p, i) => (i ? `${REL_WORD[n.ops[i - 1]]} ` : '') + toSpoken(p)).join(' ');
    case 'prefix':
      return `${n.op === '∠' ? 'angle' : 'triangle'} ${toSpoken(n.e)}`;
  }
}

// ---------- plain text (for science inside written answers) ----------

const SUP: Record<string, string> = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '-': '⁻', '+': '⁺', n: 'ⁿ', x: 'ˣ', y: 'ʸ', i: 'ⁱ', a: 'ᵃ', b: 'ᵇ', m: 'ᵐ', k: 'ᵏ', t: 'ᵗ' };
const SUB_CH: Record<string, string> = { '0': '₀', '1': '₁', '2': '₂', '3': '₃', '4': '₄', '5': '₅', '6': '₆', '7': '₇', '8': '₈', '9': '₉', '-': '₋', '+': '₊', a: 'ₐ', e: 'ₑ', o: 'ₒ', x: 'ₓ', i: 'ᵢ', n: 'ₙ', m: 'ₘ', t: 'ₜ', r: 'ᵣ' };
const GREEK_CH: Record<string, string> = { alpha: 'α', beta: 'β', gamma: 'γ', delta: 'Δ', theta: 'θ', lambda: 'λ', mu: 'μ', pi: 'π', sigma: 'σ', omega: 'ω', phi: 'φ' };
const UNIT_CH: Record<string, string> = { 'm/s^2': 'm/s²', 'Ω': 'Ω' };

const mapAll = (s: string, table: Record<string, string>) => ([...s].every((c) => table[c]) ? [...s].map((c) => table[c]).join('') : null);

/** AST -> plain Unicode ("I ∝ 1/λ⁴", "c = 3 × 10⁸ m/s"), so science can sit inside an ordinary sentence. */
export function toUnicode(n: MathNode): string {
  const atomic = (x: MathNode) => x.t === 'num' || x.t === 'var' || x.t === 'pow' || x.t === 'sqrt' || x.t === 'fn' || (x.t === 'group' && !x.hidden);
  const wrap = (x: MathNode) => (atomic(x) || (x.t === 'bin' && x.op === 'impl') ? toUnicode(x) : `(${toUnicode(x)})`);
  switch (n.t) {
    case 'num':
      return n.v;
    case 'var':
      return n.greek ? (GREEK_CH[n.name] ?? n.name) : n.name;
    case 'bin': {
      if (n.op === 'impl') {
        const l = toUnicode(n.l);
        const r = toUnicode(n.r);
        return /\d$/.test(l) && /^\d/.test(r) ? `${l}·${r}` : l + r;
      }
      const op = { '+': ' + ', '-': ' − ', '±': ' ± ', '*': ' × ', '/': ' ÷ ' }[n.op];
      return toUnicode(n.l) + op + toUnicode(n.r);
    }
    case 'neg':
      return `−${toUnicode(n.e)}`;
    case 'pm':
      return `±${toUnicode(n.e)}`;
    case 'pow': {
      const e = unwrap(n.exp);
      const raw = e.t === 'neg' && e.e.t === 'num' ? `-${e.e.v}` : e.t === 'num' ? e.v : e.t === 'var' && !e.greek ? e.name : null;
      const sup = raw !== null ? mapAll(raw, SUP) : null;
      const base = n.base.t === 'group' ? `(${toUnicode(n.base.e)})` : wrap(n.base);
      return sup ? base + sup : `${base}^(${toUnicode(e)})`;
    }
    case 'sqrt':
      return `${n.n === 3 ? '∛' : '√'}${atomic(unwrap(n.e)) ? toUnicode(unwrap(n.e)) : `(${toUnicode(unwrap(n.e))})`}`;
    case 'frac':
      return `${wrap(unwrap(n.num))}/${wrap(unwrap(n.den))}`;
    case 'group':
      return n.hidden ? toUnicode(n.e) : `(${toUnicode(n.e)})`;
    case 'fn': {
      const p = n.inv ? '⁻¹' : n.power ? (mapAll(toUnicode(n.power), SUP) ?? `^${toUnicode(n.power)}`) : '';
      const b = n.base ? (mapAll(toUnicode(n.base), SUB_CH) ?? `_${toUnicode(n.base)}`) : '';
      return `${n.name}${b}${p} ${toUnicode(n.arg)}`;
    }
    case 'sub': {
      const s = toUnicode(unwrap(n.sub));
      return toUnicode(n.base) + (mapAll(s, SUB_CH) ?? `_${s}`);
    }
    case 'deg':
      return `${toUnicode(n.e)}°`;
    case 'pct':
      return `${toUnicode(n.e)}%`;
    case 'fact':
      return `${toUnicode(n.e)}!`;
    case 'unit':
      return n.unit === '°C' ? `${toUnicode(n.e)} °C` : `${toUnicode(n.e)} ${UNIT_CH[n.unit] ?? n.unit}`;
    case 'int':
      if (n.lo && n.hi) {
        const lo = toUnicode(n.lo);
        const hi = toUnicode(n.hi);
        return `∫${mapAll(lo, SUB_CH) ?? `_${lo}`}${mapAll(hi, SUP) ?? `^${hi}`} ${toUnicode(n.e)} d${n.v}`;
      }
      return `∫ ${toUnicode(n.e)} d${n.v}`;
    case 'deriv':
      return `d/d${n.v} (${toUnicode(n.e)})`;
    case 'lim':
      return `lim ${n.v}→${toUnicode(n.to)} ${toUnicode(n.e)}`;
    case 'chain':
      return n.parts.map((p, i) => (i ? ` ${n.ops[i - 1]} ` : '') + toUnicode(p)).join('');
    case 'prefix':
      return n.op + toUnicode(n.e);
  }
}

function isSimple(n: MathNode): boolean {
  return n.t === 'num' || n.t === 'var' || (n.t === 'bin' && n.op === 'impl' && isSimple(n.l) && isSimple(n.r)) || (n.t === 'pow' && isSimple(n.base));
}

// ---------- math.js ----------

const FN_JS: Record<string, string> = { sin: 'sin', cos: 'cos', tan: 'tan', cot: 'cot', sec: 'sec', cosec: 'csc', log: 'log10', ln: 'log' };

/** A math.js expression for plotting. Returns null for things that cannot be plotted. */
export function toMathJs(n: MathNode): string | null {
  const r = (x: MathNode): string => {
    switch (x.t) {
      case 'num':
        return x.v;
      case 'var':
        return x.name;
      case 'bin': {
        const op = x.op === 'impl' ? '*' : x.op === '±' ? null : x.op;
        if (!op) throw new Error('±');
        return `(${r(x.l)} ${op} ${r(x.r)})`;
      }
      case 'neg':
        return `(-${r(x.e)})`;
      case 'pow':
        return `(${r(x.base)})^(${r(x.exp)})`;
      case 'sqrt':
        return x.n === 3 ? `cbrt(${r(x.e)})` : `sqrt(${r(x.e)})`;
      case 'frac':
        return `((${r(x.num)}) / (${r(x.den)}))`;
      case 'group':
        return `(${r(x.e)})`;
      case 'fn': {
        const f = FN_JS[x.name] ?? x.name;
        const inner = x.base && x.name === 'log' ? `log(${r(x.arg)}, ${r(x.base)})` : `${x.inv ? 'a' : ''}${f}(${r(x.arg)})`;
        return x.power && !x.inv ? `(${inner})^(${r(x.power)})` : inner;
      }
      case 'deg':
        return `(${r(x.e)} * pi / 180)`;
      case 'pct':
        return `(${r(x.e)} / 100)`;
      default:
        throw new Error(x.t);
    }
  };
  try {
    return r(n);
  } catch {
    return null;
  }
}
