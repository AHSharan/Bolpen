import type { Lang } from '@shared/langs';
import { FIXES } from './reading-fixes';
import { UNIT_ATOMS, WORDS, type Words } from './reading-words';

// The reading layer: before any voice (Piper or the browser's) reads exam text aloud, it is
// turned into what should be said. H₂O -> "H 2 O", x² -> "x squared", 3 × 10⁸ m/s -> "3 times
// 10 to the power 8 metres per second", 1/2 -> "1 by 2", λ -> "lambda", and the same in Hindi,
// Marathi, Telugu, Gujarati and Kannada. Pure functions: the words on screen never change.

const LETTER = '\\p{L}\\p{M}';
const WORD = '\\p{L}\\p{M}\\p{N}';
const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
const SUB = '₀₁₂₃₄₅₆₇₈₉';
const supToDigits = (s: string) => [...s].map((c) => (SUP.includes(c) ? String(SUP.indexOf(c)) : c)).join('');
const subToDigits = (s: string) => [...s].map((c) => (SUB.includes(c) ? String(SUB.indexOf(c)) : c)).join('');
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const spaced = (s: string) => ` ${s} `;

const ELEMENTS = new Set(
  'H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr Rb Sr Y Zr Mo Ag Cd Sn Sb Te I Xe Cs Ba W Pt Au Hg Pb Bi Ra U'.split(
    ' ',
  ),
);
const FUNCTIONS = ['cosec', 'sin', 'cos', 'tan', 'cot', 'sec', 'log', 'ln'];
/** Words in capitals that are words, not letters to spell out ("NOT", "AND"). */
const CAPS_WORDS = new Set(
  'A I AM AN AS AT BE BY DO GO HE IF IN IS IT ME MY NO OF OK ON OR SO TO UP US WE ALL AND ANY ARE BUT CAN DID FOR GET GOT HAS HAD HER HIM HIS HOW ITS LET MAY NEW NOR NOT NOW OFF OLD ONE OUR OUT OWN PUT SAY SEE SET SHE THE TOO TRY TWO USE WAS WAY WHO WHY YES YET YOU'.split(
    ' ',
  ),
);
const ROMAN = /^M{0,3}(?:CM|CD|D?C{0,3})(?:XC|XL|L?X{0,3})(?:IX|IV|V?I{0,3})$/;
const ROMAN_LIST: Record<string, number> = { i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8, ix: 9, x: 10 };
const FRACTIONS: Record<string, [number, number]> = { '½': [1, 2], '⅓': [1, 3], '⅔': [2, 3], '¼': [1, 4], '¾': [3, 4], '⅕': [1, 5], '⅛': [1, 8] };

// ---------- the passes, in the order they run ----------

/** Pronunciation fixes: whole words, ignoring case. */
function fixes(t: string, lang: Lang): string {
  for (const [word, say] of Object.entries(FIXES[lang])) {
    const before = /^[\p{L}\p{N}]/u.test(word) ? `(?<![${WORD}])` : '';
    const after = /[\p{L}\p{N}]$/u.test(word) ? `(?![${WORD}])` : '';
    t = t.replace(new RegExp(`${before}${esc(word)}${after}`, 'giu'), say);
  }
  return t;
}

const LATEX_SYMBOLS: Record<string, string> = {
  times: '×',
  cdot: '×',
  div: '÷',
  pm: '±',
  leq: '≤',
  le: '≤',
  geq: '≥',
  ge: '≥',
  neq: '≠',
  ne: '≠',
  approx: '≈',
  propto: '∝',
  infty: '∞',
  rightarrow: '→',
  to: '→',
  therefore: '∴',
  because: '∵',
  angle: '∠',
  triangle: '△',
  perp: '⊥',
  parallel: '∥',
  circ: '°',
  degree: '°',
  alpha: 'α',
  beta: 'β',
  gamma: 'γ',
  delta: 'δ',
  Delta: 'Δ',
  epsilon: 'ε',
  varepsilon: 'ε',
  theta: 'θ',
  lambda: 'λ',
  mu: 'μ',
  pi: 'π',
  rho: 'ρ',
  sigma: 'σ',
  Sigma: 'Σ',
  tau: 'τ',
  phi: 'φ',
  omega: 'ω',
  Omega: 'Ω',
};

/** LaTeX (from a maths line, or typed by a teacher) as plain symbols the later passes read. */
function latex(t: string): string {
  if (!/[\\$]/.test(t)) return t;
  let s = t.replace(/\$+/g, ' ').replace(/\\[()[\]]/g, ' ');
  s = s.replace(/\\(?:text|mathrm|mathbf|mathit|operatorname)\s*\{([^{}]*)\}/g, '$1');
  s = s.replace(/\\(?:left|right)\b/g, '').replace(/\\[,;:! ]|\\q?quad\b/g, ' ');
  s = s.replace(
    /\\([A-Za-z]+)/g,
    (m, name: string) => LATEX_SYMBOLS[name] ?? (name === 'frac' || name === 'dfrac' || name === 'tfrac' || name === 'sqrt' ? m : name),
  );
  s = s.replace(/\^\s*\{\s*°\s*\}|\^\s*°/g, '°');
  for (let i = 0; i < 6; i++) {
    const before = s;
    s = s
      .replace(/\\[dt]?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, ' ($1)/($2) ')
      .replace(/\\sqrt\s*\[3\]\s*\{([^{}]*)\}/g, '∛($1)')
      .replace(/\\sqrt\s*\{([^{}]*)\}/g, '√($1)')
      .replace(/\^\s*\{([^{}]*)\}/g, '^($1)')
      .replace(/_\s*\{([^{}]*)\}/g, ' $1 ');
    if (s === before) break;
  }
  return s.replace(/_(\w)/g, ' $1').replace(/[{}]/g, ' ');
}

/** ₹50 and Rs. 50 -> "50 rupees". */
function money(t: string, w: Words): string {
  return t.replace(/(?:₹|(?<![\p{L}])Rs\.?)\s?(\d[\d,]*(?:\.\d+)?)/gu, (_, n: string) => `${n} ${w.rupees}`);
}

/** 1,50,000 (Indian grouping) -> "1 lakh 50 thousand"; 2,00,00,000 -> "2 crore". */
function indianNumbers(t: string, w: Words): string {
  return t.replace(/(?<![\d,])(\d{1,2}(?:,\d{2})+,\d{3})(?![\d,])/g, (m) => {
    let n = Number(m.replace(/,/g, ''));
    const out: string[] = [];
    const take = (size: number, word: string) => {
      const k = Math.floor(n / size);
      if (k) out.push(`${k} ${word}`);
      n -= k * size;
    };
    take(10_000_000, w.crore);
    take(100_000, w.lakh);
    take(1000, w.thousand);
    if (n) out.push(String(n));
    return out.join(' ');
  });
}

/** One chemical formula ("H₂O", "Ca(OH)₂", "SO₄²⁻"), letter by letter; null if it is not one. */
function formula(token: string, w: Words): string | null {
  const m = new RegExp(`^(\\d*)(.*?)([${SUP}]*[⁺⁻]|\\d?[+-])?$`, 'u').exec(token);
  if (!m) return null;
  const [, coefficient, body, charge] = m;
  const parts: string[] = [];
  let elements = 0;
  let twoLetter = false;
  let counts = false;
  const re = /([A-Z][a-z]?)|([₀-₉\d]+)|([()])/gy;
  let pos = 0;
  for (const x of body.matchAll(re)) {
    if (x.index !== pos) return null;
    pos += x[0].length;
    if (x[1]) {
      if (!ELEMENTS.has(x[1])) return null;
      elements++;
      if (x[1].length === 2) twoLetter = true;
      parts.push([...x[1]].map((c) => c.toUpperCase()).join(' '));
    } else if (x[2]) {
      if (!parts.length) return null;
      counts = true;
      parts.push(subToDigits(x[2]));
    } else parts.push(x[3]);
  }
  if (pos !== body.length || !elements) return null;
  if (!counts && !charge && !(elements >= 2 && twoLetter)) return null;
  let said = parts.join(' ').replace(/\( /g, '(').replace(/ \)/g, ')');
  if (coefficient) said = `${coefficient} ${said}`;
  if (charge) {
    const sign = /[⁺+]$/.test(charge) ? w.plus : w.minus;
    const size = supToDigits(charge.slice(0, -1));
    said += size ? ` ${size} ${sign}` : ` ${sign}`;
  }
  return said;
}

function formulas(t: string, w: Words): string {
  return t.replace(
    new RegExp(`(?<![${WORD}])\\d*[A-Z][A-Za-z0-9₀-₉()]*(?:[${SUP}]*[⁺⁻]|\\d?[+-](?![${WORD}]))?(?![${WORD}])`, 'gu'),
    (m) => formula(m, w) ?? m,
  );
}

const ATOM = Object.keys(UNIT_ATOMS)
  .sort((a, b) => b.length - a.length)
  .map(esc)
  .join('|');
const UNIT_POWER = '(?:[²³]|⁻[¹²³]|\\^-?[123])';
const UNIT_EXPR = `(?:${ATOM})${UNIT_POWER}?(?:(?:\\s?/\\s?|·|\\s(?=(?:${ATOM})⁻))(?:${ATOM})${UNIT_POWER}?)*`;
const NUMBER = `\\d+(?:[.,]\\d+)*(?:[⁻⁺]?[${SUP}]+)?`;

function unitWord(w: Words, atom: string, power: number, plural: boolean): string {
  const [prefix, base] = UNIT_ATOMS[atom];
  const names = w.units[base];
  const name = typeof names === 'string' ? names : names[plural ? 1 : 0];
  const pre = prefix ? w.prefixes[prefix] : '';
  const word = pre ? `${pre}${/^[aeiouAEIOUऄ-औఅ-ఔઅ-ઔಅ-ಔ]/.test(name) ? ' ' : ''}${name}` : name;
  if (power === 2) return base === 's' ? `${word} ${w.squared}` : `${w.square} ${word}`;
  if (power === 3) return `${w.cubic} ${word}`;
  return word;
}

/** "m/s²" -> "metres per second squared" (plural unless the number is 1). */
function unitExpr(expr: string, w: Words, plural: boolean): string {
  const atoms = [...expr.matchAll(new RegExp(`(/|·|\\s)?\\s?(${ATOM})(${UNIT_POWER})?`, 'gu'))];
  const top: [string, number][] = [];
  const bottom: [string, number][] = [];
  for (const [, join, atom, pow] of atoms) {
    const p = pow ? Number(supToDigits(pow.replace('⁻', '-').replace('^', '')).replace('¹', '1')) : 1;
    if (join === '/') bottom.push([atom, Math.abs(p)]);
    else if (p < 0) bottom.push([atom, -p]);
    else top.push([atom, p]);
  }
  const said = top.map(([a, p], i) => unitWord(w, a, p, plural && i === top.length - 1));
  for (const [a, p] of bottom) said.push(`${w.per} ${unitWord(w, a, p, false)}`);
  return said.join(' ');
}

function units(t: string, w: Words): string {
  const degree = (n: string) => w.degree[n === '1' ? 0 : 1];
  t = t.replace(
    new RegExp(`(${NUMBER})\\s?°\\s?([CF])(?![${LETTER}])`, 'gu'),
    (_, n: string, s: string) => `${n} ${degree(n)} ${s === 'C' ? w.celsius : w.fahrenheit}`,
  );
  t = t.replace(new RegExp(`(${NUMBER})\\s?°`, 'gu'), (_, n: string) => `${n} ${degree(n)}`);
  t = t.replace(new RegExp(`(?<![${WORD}.])(${NUMBER})( ?)(${UNIT_EXPR})(?![${WORD}])`, 'gu'), (m: string, n: string, gap: string, expr: string) =>
    // "1990s" is a decade, not seconds.
    !gap && expr === 's' ? m : `${n} ${unitExpr(expr, w, n !== '1')}`,
  );
  // Units on their own: "in m/s", "area in cm²".
  t = t.replace(new RegExp(`(?<![${WORD}/])(?!N/A)((?:${ATOM})(?:/(?:${ATOM}))+${UNIT_POWER}?|(?:mm|cm|km|m)[²³])(?![${WORD}/])`, 'gu'), (expr: string) =>
    unitExpr(expr, w, true),
  );
  // Ω as a unit: "the unit of resistance is Ω".
  return t.replace(/(?<=(?:^|[\s(])(?:in|is|of|unit|units)\s)Ω|\(Ω\)/gu, (m) =>
    m.startsWith('(') ? `(${unitWord(w, 'Ω', 1, false)})` : unitWord(w, 'Ω', 1, false),
  );
}

function percent(t: string, w: Words): string {
  return t.replace(/(\d)\s?%/g, `$1 ${w.percent}`);
}

function roots(t: string, w: Words): string {
  const operand = `(\\([^()]*\\)|\\d+(?:\\.\\d+)?|[${LETTER}][${SUP}]*)`;
  const inner = (x: string) => x.replace(/^\((.*)\)$/, '$1').trim();
  return t
    // "√3/2": the root of 3, by 2.
    .replace(new RegExp(`√\\s*${operand}\\s?/\\s?(\\d+(?:\\.\\d+)?|[${LETTER}])(?![\\p{L}\\p{N}/])`, 'gu'), (_, x: string, b: string) => spaced(`${w.sqrt(inner(x))} ${w.by} ${b}`))
    .replace(new RegExp(`∛\\s*${operand}`, 'gu'), (_, x: string) => spaced(w.cbrt(inner(x))))
    .replace(new RegExp(`√\\s*${operand}`, 'gu'), (_, x: string) => spaced(w.sqrt(inner(x))));
}

function times(t: string): string {
  return t.replace(/[✕⨯]/g, '×').replace(/(?<=\d)\s?[x*·]\s?(?=\d)/g, ' × ');
}

/** "a 3 × 3 matrix" is "a 3 by 3 matrix"; anywhere else × is "times". */
function dimensions(t: string, w: Words): string {
  return t.replace(/(\d+)\s?×\s?(\d+)(?=\s(?:real |square |zero |identity )?(?:matrix|matrices|grid|array)\b)/g, `$1 ${w.by} $2`);
}

/** A blank to fill in, "________" (or "_____"), is said "blank". */
function blanks(t: string, w: Words): string {
  return t.replace(/_{3,}|…{2,}|\.{4,}/g, ` ${w.blank} `);
}

/** "2x" -> "2 x", "2ab" -> "2 a b"; not "2nd" or "10th". */
function coefficients(t: string, lang: Lang): string {
  return t.replace(new RegExp(`(?<![${WORD}.])(\\d+)([a-z]{1,3})(?![${LETTER}])`, 'gu'), (m, n: string, letters: string) => {
    // Ordinals ("2nd"), and decades ("1990s").
    if (/^(?:st|nd|rd|th|s)$/.test(letters)) return m;
    return `${n} ${[...letters].map((c) => (lang === 'en' && c === 'a' ? 'A' : c)).join(' ')}`;
  });
}

/** sin² θ -> "sine squared theta"; sin θ -> "sine theta". */
function functions(t: string, w: Words): string {
  const fn = FUNCTIONS.join('|');
  t = t.replace(new RegExp(`(?<![${LETTER}])(${fn})([²³])`, 'gu'), (_, f: string, p: string) => ` ${w.fn[f]} ${p === '²' ? w.squared : w.cubed} `);
  return t.replace(new RegExp(`(?<![${LETTER}])(${fn})(?![a-z])(?=\\s?(?:[(\\d]|[α-ωΑ-Ω]|[a-zA-Z](?![a-zA-Z])))`, 'gu'), (_, f: string) => `${w.fn[f]} `);
}

/** The exponent as said: "2" (squared), "3" (cubed), else "8" or "minus 3". */
function exponent(raw: string, w: Words): string {
  const e = supToDigits(raw)
    .replace(/^\^\s?/, '')
    .replace(/^\((.*)\)$/, '$1')
    .trim()
    .replace(/ⁿ/g, 'n');
  return e.replace(/^[⁻−-]\s?/, `${w.minus} `).replace(/^[⁺+]\s?/, '');
}

const EXP = `(?:[⁻⁺]?[${SUP}ⁿ]+|\\^\\s?(?:\\([^()]+\\)|[−+-]?\\s?(?:\\d+(?:\\.\\d+)?|[a-z])))`;

function powers(t: string, w: Words, lang: Lang): string {
  // "πr²", "2πr": the Greek letter is a letter of its own.
  t = t.replace(/([α-ωΑ-Ω])(?=[A-Za-z])/g, '$1 ').replace(/(\d)(?=[α-ωΑ-Ω])/g, '$1 ');
  const raise = (b: string, raw: string, whole: boolean) => {
    const base = lang === 'en' && b === 'a' ? 'A' : b;
    const e = exponent(raw, w);
    if (e === '2') return whole ? w.wholeSq(base) : w.sq(base);
    if (e === '3') return whole ? w.wholeCube(base) : w.cube(base);
    return whole ? w.wholePow(base, e) : w.pow(base, e);
  };
  t = t.replace(new RegExp(`\\(([^()]+)\\)\\s?(${EXP})`, 'gu'), (_, g: string, e: string) => spaced(raise(g.trim(), e, true)));
  return t.replace(new RegExp(`(?<![${WORD}])(\\d+(?:\\.\\d+)?|[a-z]{2,3}|[${LETTER}])(${EXP})`, 'gu'), (_, b: string, e: string) => {
    if (/^[a-z]{2,3}$/.test(b)) {
      const letters = [...b].map((c) => (lang === 'en' && c === 'a' ? 'A' : c));
      return spaced(`${letters.slice(0, -1).join(' ')} ${raise(letters[letters.length - 1], e, false)}`);
    }
    return spaced(raise(b, e, false));
  });
}

function subscripts(t: string): string {
  return t.replace(new RegExp(`([${LETTER}])([${SUB}]+)`, 'gu'), (_, l: string, d: string) => `${l} ${subToDigits(d)}`);
}

function vulgarFractions(t: string, w: Words): string {
  return t.replace(/[½⅓⅔¼¾⅕⅛]/g, (c) => spaced(`${FRACTIONS[c][0]} ${w.by} ${FRACTIONS[c][1]}`));
}

function fractions(t: string, w: Words): string {
  // "(x + 1)/2": a longer top is said first, then "all by".
  t = t.replace(/\(([^()]+)\)\s?\/\s?(\(([^()]+)\)|\d+(?:\.\d+)?|[\p{L}])/gu, (_, a: string, _b: string, inner: string | undefined) => {
    const b = inner ?? _b;
    const simple = (x: string) => /^\s*(?:\d+(?:\.\d+)?|\p{L})\s*$/u.test(x);
    return spaced(simple(a) ? `${a.trim()} ${w.by} ${b.trim()}` : `${a.trim()}, ${w.allBy} ${b.trim()}`);
  });
  const op = `(\\d+(?:\\.\\d+)?|[a-zA-Z]|[α-ωΑ-Ω])`;
  return t.replace(new RegExp(`(?<![${WORD}/.])${op}\\s?/\\s?${op}(?![${WORD}/])`, 'gu'), (_, a: string, b: string) => `${a} ${w.by} ${b}`);
}

function ratios(t: string, w: Words): string {
  return t.replace(/(?<![\p{L}\p{N}.:])(\d+)(\s?):(\s?)(\d+)(?:\s?:\s?(\d+))?(?![\p{N}:])/gu, (m, a: string, s1: string, s2: string, b: string, c?: string) => {
    // 10:30 is a time, not a ratio.
    if (!c && !s1 && !s2 && b.length === 2 && Number(a) <= 23 && Number(b) <= 59) return m;
    return [a, b, c].filter(Boolean).join(` ${w.ratio} `);
  });
}

const OPS = '=+−×÷±<>≤≥≠≈∝';

/** Letters in a formula are letters: "F = ma" -> "F = m a"; in English a lone "a" is "A", never the article. */
function mathLetters(t: string, lang: Lang): string {
  const fn = new Set(FUNCTIONS);
  t = t.replace(new RegExp(`(?<![${WORD}])([a-z]{2,3})(?![${WORD}(])`, 'gu'), (m: string, _g: string, at: number, all: string) => {
    if (fn.has(m)) return m;
    const before = all.slice(Math.max(0, at - 2), at);
    const after = all.slice(at + m.length, at + m.length + 2);
    const isMath = new RegExp(`[${OPS}]\\s?$`).test(before) || new RegExp(`^\\s?[${OPS}]`).test(after);
    return isMath ? [...m].map((c) => (lang === 'en' && c === 'a' ? 'A' : c)).join(' ') : m;
  });
  if (lang === 'en') t = t.replace(new RegExp(`(?<![${WORD}])(?:(?<=[${OPS}]\\s?)a|a(?=\\s?[${OPS}]))(?![${WORD}])`, 'gu'), 'A');
  return t;
}

function operators(t: string, w: Words): string {
  const words: Record<string, string> = {
    '=': w.equals,
    '≈': w.approx,
    '∝': w.propto,
    '≤': w.le,
    '≥': w.ge,
    '≠': w.ne,
    '<': w.lt,
    '>': w.gt,
    '±': w.plusMinus,
    '+': w.plus,
    '−': w.minus,
    '×': w.times,
    '÷': w.divided,
    '∴': w.therefore,
    '∵': w.because,
    '⊥': w.perpendicular,
    '∥': w.parallel,
    '∞': w.infinity,
    '→': w.gives,
    '–': w.to,
  };
  return t
    .replace(/->/g, '→')
    .replace(/(?<=\d)\s?–\s?(?=\d)/g, '–')
    .replace(/[=≈∝≤≥≠<>±+−×÷∴∵⊥∥∞→]|(?<=\d)–(?=\d)/g, (c) => spaced(words[c]));
}

function geometry(t: string, w: Words): string {
  return t
    .replace(/(?:[△∆]|Δ(?=\s?[A-Z]{3}(?![\p{L}])))\s?([A-Z]{2,4})(?![\p{L}])/gu, (_, p: string) => spaced(`${w.triangle} ${[...p].join(' ')}`))
    .replace(/∠\s?([A-Z]{1,3})(?![\p{L}])/gu, (_, p: string) => spaced(`${w.angle} ${[...p].join(' ')}`))
    .replace(/[△∆]/g, spaced(w.triangle))
    .replace(/∠/g, spaced(w.angle));
}

function greek(t: string, w: Words): string {
  return t.replace(/µ/g, 'μ').replace(/[αβγδΔεθλμπρσΣτφωΩ]/g, (c) => spaced(w.greek[c]));
}

/** "AB" in geometry -> "A B"; words in capitals ("NOT") and Roman numerals ("XII", not "CD", a line) are kept. */
function capitals(t: string): string {
  return t.replace(/(?<![\p{L}\p{N}])([A-Z]{2,3})(?![\p{L}\p{N}])/gu, (m) =>
    CAPS_WORDS.has(m) || (/^[IVXL]+$/.test(m) && ROMAN.test(m)) ? m : [...m].join(' '),
  );
}

/** "(a)" -> "part A", "(ii)" -> "part 2", "(क)" -> "भाग क". */
function lists(t: string, w: Words): string {
  return t.replace(/(^|[\s:;.?!।])\((i{1,3}|iv|vi{0,3}|ix|x|[a-h]|[क-ह])\)(?=\s)/gu, (_, pre: string, label: string) => {
    const said = ROMAN_LIST[label] ? String(ROMAN_LIST[label]) : /[a-h]/.test(label) ? label.toUpperCase() : label;
    return `${pre}${w.part} ${said},`;
  });
}

/** 3.14 -> "3 दशमलव 1 4" in the Indian languages. */
function decimals(t: string, w: Words): string {
  if (!w.point) return t;
  return t.replace(/(?<![\d.])(\d+)\.(\d+)(?![\d.])/g, (_, a: string, b: string) => `${a} ${w.point} ${[...b].join(' ')}`);
}

/** Latin letters inside Indian-language text are said by name: "x" -> "एक्स", "DNA" -> "डी एन ए". */
function latinLetters(t: string, w: Words): string {
  const names = w.letters;
  if (!names) return t;
  return t.replace(/(?<![A-Za-z])[A-Za-z]{1,4}(?![A-Za-z])/g, (m) =>
    m === m.toUpperCase() || m.length <= 3 ? [...m].map((c) => names[c.toUpperCase().charCodeAt(0) - 65]).join(' ') : m,
  );
}

function tidy(t: string): string {
  return t
    .replace(/\s+/g, ' ')
    .replace(/\(\s+/g, '(')
    .replace(/\s+\)/g, ')')
    .replace(/\s+([,.;:?!।])/g, '$1')
    .replace(/,\s*,/g, ',')
    .replace(/([,;:])(?=\S)/g, (m, _p, at: number, all: string) => (/\d/.test(all[at - 1] ?? '') && /\d/.test(all[at + 1] ?? '') ? m : `${m} `))
    .trim();
}

/**
 * What a voice should say for this text, in this language: the text as written, with every
 * formula, power, unit, Greek letter and symbol turned into words.
 */
export function sayable(text: string, lang: Lang): string {
  const w = WORDS[lang];
  let t = ` ${text.normalize('NFC').replace(/[\u00a0\u2009\u202f]/g, ' ')} `;
  // ASCII minus: spaced, or before a number at the start of a term.
  t = t.replace(/(?<=\s)-(?=\s)/g, '−').replace(/(?<=[\s(=])-(?=\d)/g, '−');
  t = fixes(t, lang);
  t = latex(t);
  t = money(t, w);
  t = indianNumbers(t, w);
  t = units(t, w);
  t = formulas(t, w);
  t = percent(t, w);
  t = roots(t, w);
  t = times(t);
  t = dimensions(t, w);
  t = blanks(t, w);
  t = vulgarFractions(t, w);
  t = coefficients(t, lang);
  t = functions(t, w);
  t = powers(t, w, lang);
  t = subscripts(t);
  t = fractions(t, w);
  t = ratios(t, w);
  t = mathLetters(t, lang);
  t = geometry(t, w);
  t = operators(t, w);
  t = greek(t, w);
  t = capitals(t);
  t = lists(t, w);
  t = decimals(t, w);
  t = latinLetters(t, w);
  return tidy(t);
}
