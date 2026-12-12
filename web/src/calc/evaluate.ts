// The exam calculator's arithmetic, as on the GATE virtual calculator: digits, + − × ÷, brackets,
// √, x², xʸ, log, ln, sin, cos and tan in degrees or radians, π and e.
// It reads the expression itself, one symbol at a time: there is no eval and no Function, so
// anything it does not know is an error, and nothing typed or said is ever run as code.
//
//   45 ÷ 3            15          2π, 2(3 + 4), 3 sin 30   multiply without a sign
//   −2^2              −4          2^3^2                    2^9 = 512
//   sin(30)²          0.25        sin 30²                  sin(900)
//   √16 + 9           13          30° in radians           0.523598775598
// A bracket still open at the end is closed, as calculators do.

export type Angle = 'deg' | 'rad';
export type CalcResult = { ok: true; value: number; text: string } | { ok: false; error: string };

/** The longest expression the calculator takes. */
export const MAX_EXPRESSION = 200;
/** How deep brackets and signs may nest. */
const MAX_DEPTH = 40;

type Fn = 'sqrt' | 'sin' | 'cos' | 'tan' | 'log' | 'ln';
type Op = '+' | '-' | '*' | '/' | '^';
type Tok = { k: 'num'; v: number } | { k: 'const'; v: number } | { k: 'op'; v: Op } | { k: 'fn'; v: Fn } | { k: '(' } | { k: ')' } | { k: 'sq' } | { k: 'deg' };

class CalcError extends Error {}

const SYMBOLS: Record<string, Tok> = {
  '+': { k: 'op', v: '+' },
  '-': { k: 'op', v: '-' },
  '−': { k: 'op', v: '-' },
  '–': { k: 'op', v: '-' },
  '*': { k: 'op', v: '*' },
  '×': { k: 'op', v: '*' },
  '·': { k: 'op', v: '*' },
  // There are no unknowns on a calculator, so a typed x is "times".
  x: { k: 'op', v: '*' },
  '/': { k: 'op', v: '/' },
  '÷': { k: 'op', v: '/' },
  '^': { k: 'op', v: '^' },
  '(': { k: '(' },
  ')': { k: ')' },
  '√': { k: 'fn', v: 'sqrt' },
  π: { k: 'const', v: Math.PI },
  '²': { k: 'sq' },
  '°': { k: 'deg' },
};

// Longest first, so "sqrt" is not read as "s…" and "e" comes last.
const WORDS: [string, Tok][] = [
  ['sqrt', { k: 'fn', v: 'sqrt' }],
  ['sin', { k: 'fn', v: 'sin' }],
  ['cos', { k: 'fn', v: 'cos' }],
  ['tan', { k: 'fn', v: 'tan' }],
  ['log', { k: 'fn', v: 'log' }],
  ['ln', { k: 'fn', v: 'ln' }],
  ['pi', { k: 'const', v: Math.PI }],
  ['e', { k: 'const', v: Math.E }],
];

/** How each symbol is shown in a message. */
const SHOWN: Record<string, string> = { '+': '+', '-': '−', '*': '×', '/': '÷', '^': '^', sq: '²', deg: '°', ')': ')' };

function tokenise(src: string): Tok[] {
  const s = src.toLowerCase();
  const out: Tok[] = [];
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    const num = /^(?:\d+(?:\.\d*)?|\.\d+)/.exec(s.slice(i));
    if (num) {
      out.push({ k: 'num', v: Number(num[0]) });
      i += num[0].length;
      continue;
    }
    const sym = SYMBOLS[c];
    if (sym) {
      out.push(sym);
      i++;
      continue;
    }
    const word = WORDS.find(([w]) => s.startsWith(w, i));
    if (word) {
      out.push(word[1]);
      i += word[0].length;
      continue;
    }
    throw new CalcError(`The calculator does not know "${src[i]}".`);
  }
  return out;
}

/** A number too large to show is an error, not "Infinity". */
function finite(v: number): number {
  if (!Number.isFinite(v)) throw new CalcError('The answer is too large.');
  return v;
}

/** Values this close to zero are rounding left over from π (sin 180° is 0, not 1.2 × 10^−16). */
const TINY = 1e-12;

function trig(fn: 'sin' | 'cos' | 'tan', x: number, angle: Angle): number {
  if (angle === 'deg') {
    if (fn === 'tan' && ((x % 180) + 180) % 180 === 90) throw new CalcError(`tan is not defined at ${formatNumber(x)}°.`);
    x = (x * Math.PI) / 180;
  } else if (fn === 'tan' && Math.abs(Math.cos(x)) < TINY) {
    throw new CalcError('tan is not defined there.');
  }
  const v = Math[fn](x);
  return Math.abs(v) < TINY ? 0 : v;
}

function apply(fn: Fn, x: number, angle: Angle): number {
  switch (fn) {
    case 'sqrt':
      if (x < 0) throw new CalcError('There is no square root of a negative number.');
      return Math.sqrt(x);
    case 'log':
      if (x <= 0) throw new CalcError('log needs a number above 0.');
      return Math.log10(x);
    case 'ln':
      if (x <= 0) throw new CalcError('ln needs a number above 0.');
      return Math.log(x);
    default:
      return trig(fn, x, angle);
  }
}

function power(base: number, exp: number): number {
  if (base === 0 && exp < 0) throw new CalcError('Cannot divide by zero.');
  const v = base ** exp;
  if (Number.isNaN(v)) throw new CalcError('This power has no real answer.');
  return finite(v);
}

class Parser {
  i = 0;
  private depth = 0;
  constructor(
    private readonly t: Tok[],
    private readonly angle: Angle,
  ) {}

  private peek(): Tok | undefined {
    return this.t[this.i];
  }

  private nest<T>(f: () => T): T {
    if (++this.depth > MAX_DEPTH) throw new CalcError('Too many brackets or signs inside each other.');
    try {
      return f();
    } finally {
      this.depth--;
    }
  }

  /** a + b, a − b */
  expr(): number {
    let v = this.term();
    for (let p = this.peek(); p?.k === 'op' && (p.v === '+' || p.v === '-'); p = this.peek()) {
      this.i++;
      const r = this.term();
      v = finite(p.v === '+' ? v + r : v - r);
    }
    return v;
  }

  /** a × b, a ÷ b, and a b with no sign between (2π, 2(3 + 4), 3 sin 30). */
  private term(): number {
    let v = this.unary();
    for (;;) {
      const p = this.peek();
      if (p?.k === 'op' && (p.v === '*' || p.v === '/')) {
        this.i++;
        const r = this.unary();
        if (p.v === '/' && r === 0) throw new CalcError('Cannot divide by zero.');
        v = finite(p.v === '*' ? v * r : v / r);
      } else if (p && (p.k === 'fn' || p.k === 'const' || p.k === '(')) {
        v = finite(v * this.unary());
      } else {
        return v;
      }
    }
  }

  /** −a, +a: a sign binds less tightly than a power, so −2^2 is −4. */
  private unary(): number {
    const p = this.peek();
    if (p?.k === 'op' && (p.v === '-' || p.v === '+')) {
      this.i++;
      const v = this.nest(() => this.unary());
      return p.v === '-' ? -v : v;
    }
    return this.power();
  }

  /** a^b, from the right: 2^3^2 is 2^9. The power may have a sign: 2^−1. */
  private power(): number {
    const base = this.postfix();
    const p = this.peek();
    if (p?.k === 'op' && p.v === '^') {
      this.i++;
      return power(
        base,
        this.nest(() => this.unary()),
      );
    }
    return base;
  }

  /** a², and a° (an angle in degrees, in the calculator's unit). */
  private postfix(): number {
    let v = this.primary();
    for (let p = this.peek(); p?.k === 'sq' || p?.k === 'deg'; p = this.peek()) {
      this.i++;
      v = p.k === 'sq' ? finite(v * v) : this.angle === 'deg' ? v : (v * Math.PI) / 180;
    }
    return v;
  }

  private primary(): number {
    const p = this.peek();
    if (!p) throw new CalcError('The sum is not finished.');
    this.i++;
    switch (p.k) {
      case 'num':
      case 'const':
        return p.v;
      case '(':
        return this.group();
      case 'fn':
        // sin(30)² squares the sine; sin 30² takes the sine of 900.
        if (this.peek()?.k === '(') {
          this.i++;
          return apply(p.v, this.group(), this.angle);
        }
        return apply(
          p.v,
          this.nest(() => this.unary()),
          this.angle,
        );
      case ')':
        throw new CalcError(this.t[this.i - 2]?.k === '(' ? 'The brackets are empty.' : 'A number is missing before ")".');
      default:
        throw new CalcError(`A number is missing before "${SHOWN[p.k === 'op' ? p.v : p.k]}".`);
    }
  }

  /** What is inside brackets; one still open at the end is closed. */
  private group(): number {
    const v = this.nest(() => this.expr());
    const p = this.peek();
    if (p?.k === ')') this.i++;
    else if (p) throw this.stray();
    return v;
  }

  /** A symbol the expression cannot go on with. */
  stray(): CalcError {
    const p = this.peek()!;
    if (p.k === ')') return new CalcError('There is a ")" without a "(".');
    return new CalcError('Put a sign between the numbers.');
  }

  get done(): boolean {
    return this.i >= this.t.length;
  }
}

/** Works out an expression, with angles in degrees or radians. Never throws. */
export function evaluate(src: string, angle: Angle = 'deg'): CalcResult {
  try {
    if (src.length > MAX_EXPRESSION) throw new CalcError('That is too long for the calculator.');
    const toks = tokenise(src);
    if (!toks.length) throw new CalcError('Type or say a sum.');
    const p = new Parser(toks, angle);
    const v = p.expr();
    if (!p.done) throw p.stray();
    return { ok: true, value: v, text: formatNumber(finite(v)) };
  } catch (e) {
    if (e instanceof CalcError) return { ok: false, error: e.message };
    throw e;
  }
}

/**
 * A result as the calculator shows it: 12 significant figures, very large and very small numbers
 * as "1.5×10^−7", and "−" for minus. The calculator reads this text back, so an answer can be
 * carried into the next sum.
 */
export function formatNumber(v: number): string {
  if (v === 0) return '0';
  const a = Math.abs(v);
  let s: string;
  if (a >= 1e15 || a < 1e-6) {
    const [m, e] = v.toExponential(9).split('e');
    s = `${m.replace(/\.?0+$/, '')}×10^${Number(e)}`;
  } else {
    s = String(Number(v.toPrecision(12)));
  }
  return s.replace(/-/g, '−');
}
