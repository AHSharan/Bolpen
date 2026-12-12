import { readInteger } from '../numbers';

// Spoken maths -> canonical tokens for the Peggy grammar.
// The lexer only translates words; it never invents structure. Unknown words are errors.
//
// Token spellings:  #2.5 number · $x variable · @theta greek · F:sin function · U:m/s unit
// and operator words: PLUS MINUS PM TIMES DIV EQ NE LT GT LE GE SQ CUBE POW WSQ WCUBE WPOW
// ROOT CBRT ENDROOT BY ALLOVER LP RP LPH RPH INV SUB DEG PCT FACT INT DX:x DDX:x LIM TENDS

export interface Token {
  tok: string;
  src: string; // the words it came from
}

export interface LexResult {
  tokens: Token[];
  unknown: string[];
  /** Filler words ("the", "of", "is") that were skipped. */
  skipped: number;
}

// Multi-word phrases first (longest match wins). Values are token strings (space separated allowed).
const PHRASES: [string, string][] = [
  // proportional / approximately (science)
  ['is directly proportional to', 'PROP'],
  ['directly proportional to', 'PROP'],
  ['is proportional to', 'PROP'],
  ['proportional to', 'PROP'],
  ['varies as', 'PROP'],
  ['is inversely proportional to', 'PROP #1 BY'],
  ['inversely proportional to', 'PROP #1 BY'],
  ['is approximately equal to', 'APPROX'],
  ['approximately equal to', 'APPROX'],
  ['is approximately', 'APPROX'],
  ['approximately', 'APPROX'],
  ['is nearly', 'APPROX'],
  ['is about', 'APPROX'],
  // geometry
  ['angle', 'ANG'],
  ['triangle', 'TRI'],
  // relations
  ['is not equal to', 'NE'],
  ['not equal to', 'NE'],
  ['is equal to', 'EQ'],
  ['equal to', 'EQ'],
  ['equals to', 'EQ'],
  ['equals', 'EQ'],
  ['equal', 'EQ'],
  ['barabar', 'EQ'],
  ['बराबर', 'EQ'],
  ['is less than or equal to', 'LE'],
  ['less than or equal to', 'LE'],
  ['is greater than or equal to', 'GE'],
  ['greater than or equal to', 'GE'],
  ['is less than', 'LT'],
  ['less than', 'LT'],
  ['is greater than', 'GT'],
  ['greater than', 'GT'],
  // plus / minus
  ['plus or minus', 'PM'],
  ['plus minus', 'PM'],
  ['plus', 'PLUS'],
  ['प्लस', 'PLUS'],
  ['minus', 'MINUS'],
  ['माइनस', 'MINUS'],
  ['negative', 'MINUS'],
  // multiplication / division
  ['multiplied by', 'TIMES'],
  ['multiply by', 'TIMES'],
  ['times', 'TIMES'],
  ['into', 'TIMES'],
  ['गुणा', 'TIMES'],
  ['divided by', 'DIV'],
  ['divide by', 'DIV'],
  ['भाग', 'DIV'],
  // powers
  ['whole raised to the power of', 'WPOW'],
  ['whole raised to the power', 'WPOW'],
  ['whole raise to the power of', 'WPOW'],
  ['whole raise to the power', 'WPOW'],
  ['whole raised to', 'WPOW'],
  ['whole raise to', 'WPOW'],
  ['whole to the power of', 'WPOW'],
  ['whole to the power', 'WPOW'],
  ['whole squared', 'WSQ'],
  ['whole square', 'WSQ'],
  ['whole cubed', 'WCUBE'],
  ['whole cube', 'WCUBE'],
  ['raised to the power of', 'POW'],
  ['raised to the power', 'POW'],
  ['raise to the power of', 'POW'],
  ['raise to the power', 'POW'],
  ['raised to', 'POW'],
  ['raise to', 'POW'],
  ['to the power of', 'POW'],
  ['to the power', 'POW'],
  ['power', 'POW'],
  ['squared', 'SQ'],
  ['square', 'SQ'],
  ['वर्ग', 'SQ'],
  ['cubed', 'CUBE'],
  ['cube', 'CUBE'],
  ['घन', 'CUBE'],
  // roots
  ['square root of', 'ROOT'],
  ['square root', 'ROOT'],
  ['under root of', 'ROOT'],
  ['under root', 'ROOT'],
  ['root of', 'ROOT'],
  ['root', 'ROOT'],
  ['वर्गमूल', 'ROOT'],
  ['cube root of', 'CBRT'],
  ['cube root', 'CBRT'],
  ['end root', 'ENDROOT'],
  ['close root', 'ENDROOT'],
  ['end under root', 'ENDROOT'],
  // fractions
  ['all over', 'ALLOVER'],
  ['all by', 'ALLOVER'],
  ['all upon', 'ALLOVER'],
  ['whole by', 'ALLOVER'],
  ['whole over', 'ALLOVER'],
  ['whole upon', 'ALLOVER'],
  ['whole divided by', 'ALLOVER'],
  ['end fraction', 'ENDFRAC'],
  ['close fraction', 'ENDFRAC'],
  ['fraction', 'FRAC'],
  ['over', 'BY'],
  ['upon', 'BY'],
  ['by', 'BY'],
  // brackets
  ['open bracket', 'LP'],
  ['bracket open', 'LP'],
  ['open parenthesis', 'LP'],
  ['open brackets', 'LP'],
  ['close bracket', 'RP'],
  ['bracket close', 'RP'],
  ['close parenthesis', 'RP'],
  ['close brackets', 'RP'],
  ['end bracket', 'RP'],
  ['bracket end', 'RP'],
  // functions
  ['sine', 'F:sin'],
  ['sin', 'F:sin'],
  ['sign', 'F:sin'],
  ['cosine', 'F:cos'],
  ['cos', 'F:cos'],
  ['tangent', 'F:tan'],
  ['tan', 'F:tan'],
  ['cot', 'F:cot'],
  ['cotangent', 'F:cot'],
  ['sec', 'F:sec'],
  ['secant', 'F:sec'],
  ['cosec', 'F:cosec'],
  ['cosecant', 'F:cosec'],
  ['log', 'F:log'],
  ['ln', 'F:ln'],
  ['natural log of', 'F:ln'],
  ['natural log', 'F:ln'],
  ['inverse', 'INV'],
  // greek
  ['alpha', '@alpha'],
  ['beta', '@beta'],
  ['gamma', '@gamma'],
  ['delta', '@delta'],
  ['theta', '@theta'],
  ['lambda', '@lambda'],
  ['mu', '@mu'],
  ['pi', '@pi'],
  ['pie', '@pi'],
  ['sigma', '@sigma'],
  ['omega', '@omega'],
  ['phi', '@phi'],
  // sub / degrees / percent / factorial
  ['subscript', 'SUB'],
  ['sub', 'SUB'],
  ['degrees', 'DEG'],
  ['degree', 'DEG'],
  ['percent', 'PCT'],
  ['per cent', 'PCT'],
  ['factorial', 'FACT'],
  // units
  ['metre per second square', 'U:m/s^2'],
  ['metre per second squared', 'U:m/s^2'],
  ['meter per second square', 'U:m/s^2'],
  ['meter per second squared', 'U:m/s^2'],
  ['metre per second', 'U:m/s'],
  ['meter per second', 'U:m/s'],
  ['metres per second', 'U:m/s'],
  ['meters per second', 'U:m/s'],
  ['metres per second squared', 'U:m/s^2'],
  ['meters per second squared', 'U:m/s^2'],
  ['metres per second square', 'U:m/s^2'],
  ['kilometre per hour', 'U:km/h'],
  ['kilometer per hour', 'U:km/h'],
  ['kilometres per hour', 'U:km/h'],
  ['nanometres', 'U:nm'],
  ['nanometre', 'U:nm'],
  ['nanometers', 'U:nm'],
  ['nanometer', 'U:nm'],
  ['nm', 'U:nm'],
  ['millimetres', 'U:mm'],
  ['millimetre', 'U:mm'],
  ['millimeters', 'U:mm'],
  ['mm', 'U:mm'],
  ['kilometres', 'U:km'],
  ['kilometre', 'U:km'],
  ['kilometers', 'U:km'],
  ['km', 'U:km'],
  ['cm', 'U:cm'],
  ['kg', 'U:kg'],
  ['hertz', 'U:Hz'],
  ['degrees celsius', 'U:°C'],
  ['degree celsius', 'U:°C'],
  ['moles', 'U:mol'],
  ['mole', 'U:mol'],
  ['grams', 'U:g'],
  ['gram', 'U:g'],
  ['litres', 'U:L'],
  ['litre', 'U:L'],
  ['centimetres', 'U:cm'],
  ['centimetre', 'U:cm'],
  ['centimeters', 'U:cm'],
  ['centimeter', 'U:cm'],
  ['metres', 'U:m'],
  ['metre', 'U:m'],
  ['meters', 'U:m'],
  ['meter', 'U:m'],
  ['kilograms', 'U:kg'],
  ['kilogram', 'U:kg'],
  ['seconds', 'U:s'],
  ['second', 'U:s'],
  ['newtons', 'U:N'],
  ['newton', 'U:N'],
  ['joules', 'U:J'],
  ['joule', 'U:J'],
  ['watts', 'U:W'],
  ['watt', 'U:W'],
  ['volts', 'U:V'],
  ['volt', 'U:V'],
  ['amperes', 'U:A'],
  ['ampere', 'U:A'],
  ['amps', 'U:A'],
  ['amp', 'U:A'],
  ['ohms', 'U:Ω'],
  ['ohm', 'U:Ω'],
  ['kelvin', 'U:K'],
  // calculus (stretch)
  ['integral of', 'INT'],
  ['integral', 'INT'],
  ['integrate', 'INT'],
  ['limit', 'LIM'],
  ['limit of', 'LIM'],
  ['tends to', 'TENDS'],
  ['approaches', 'TENDS'],
  ['tending to', 'TENDS'],
];

// Words Chrome commonly mishears for maths letters and symbols.
const SOUNDALIKE: Record<string, string> = {
  ex: 'x',
  eggs: 'x',
  egg: 'x',
  axe: 'x',
  why: 'y',
  zed: 'z',
  zee: 'z',
  bee: 'b',
  be: 'b',
  see: 'c',
  sea: 'c',
  dee: 'd',
  pee: 'p',
  tee: 't',
  are: 'r',
  queue: 'q',
  cue: 'q',
  eye: 'i',
  oh: 'o',
  em: 'm',
  en: 'n',
  kay: 'k',
};

// Filler words that carry no maths.
const FILLER = new Set(['the', 'of', 'then', 'is']);

const PHRASE_TABLE = PHRASES.map(([p, t]) => ({ words: p.split(' '), tok: t })).sort((a, b) => b.words.length - a.words.length);
const KNOWN_WORDS = new Set(PHRASES.flatMap(([p]) => p.split(' ')));

// Common short English words: in "strict" lexing (finding maths inside a sentence) they are
// words, not products of variables ("so" is not s × o).
const ENGLISH_SHORT = new Set(
  ('so in on at it as an and are be for but not all any can our out who why how was has had his her its use way may say see get got let put set new now old own too few far yes yet air sun sky red day big low top end per via lab gas ice oil sea dry wet hot ray map key box cut eye fly fun job law lie lot man men mix net nor off pay run saw son sit tax tea try war win won ago age aid aim arm art ask bad bag bed bit boy bus buy car cat cow cry cup dog ear eat egg fat fit fix gap hat hit leg lip mad mud nut odd pen pet pig pin pot raw rod row rub sad sap shy sip ski sky sow spy sty tie tin tip toe ton toy tub van vet wax web wig yak zip we he me my by do go no or to up us' +
    // More words a student says between two pieces of maths: "8 if I ∝ G" must not become "8ifI".
    ' if am oh ok hi ie eg etc she him you did add sum due ion era non pro yep ate fee hen hey ill inn jam jar kid lay led lid nod oak owe pad pan pea pie pit pop rat rid rim sat sew tag tap thy tow wed wit zoo').split(' '),
);

/**
 * Capitals survive lower-casing: point and side names ("AC", "ABC") as §a §c, single capital
 * letters ("B", "V") as ¤b ¤v. Single letters are made consistent later (see lexMath).
 */
function markCapitals(input: string): string {
  return input
    .split(/(\s+)/)
    .map((tok) => {
      if (!tok.trim()) return tok;
      const m = /^([A-Z]{1,3})([²³]?)([,.;:!?]*)$/.exec(tok);
      if (!m) return tok;
      const mark = m[1].length === 1 ? '¤' : '§';
      return `${m[1]
        .split('')
        .map((c) => `${mark}${c}`)
        .join(' ')}${m[2]}${m[3]}`;
    })
    .join('');
}

/** Puts spaces around symbols Chrome may output directly, and splits "2x" into "2 x". */
export function preclean(input: string, mark?: 'all' | 'notFirst'): string {
  let t = input.normalize('NFC');
  if (mark) t = markCapitals(t);
  t = t.toLowerCase();
  t = t
    .replace(/∝/g, ' proportional to ')
    .replace(/≈/g, ' approximately ')
    .replace(/λ/g, ' lambda ')
    .replace(/μ/g, ' mu ')
    .replace(/[Δδ]/g, ' delta ')
    .replace(/ω/g, ' omega ')
    .replace(/Ω/g, ' ohms ');
  t = t.replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x0966));
  const sym: [RegExp, string][] = [
    [/≤|<=/g, ' less than or equal to '],
    [/≥|>=/g, ' greater than or equal to '],
    [/≠|!=/g, ' not equal to '],
    [/±|\+\/-|\+-/g, ' plus minus '],
    [/²/g, ' square '],
    [/³/g, ' cube '],
    [/√/g, ' root '],
    [/∛/g, ' cube root '],
    [/π/g, ' pi '],
    [/θ/g, ' theta '],
    [/α/g, ' alpha '],
    [/β/g, ' beta '],
    [/×|\*/g, ' times '],
    [/÷/g, ' divided by '],
    [/\+/g, ' plus '],
    [/[−–]/g, ' minus '],
    [/=/g, ' equals '],
    [/%/g, ' percent '],
    [/°/g, ' degrees '],
    [/\(/g, ' open bracket '],
    [/\)/g, ' close bracket '],
    [/\^/g, ' raise to '],
    [/</g, ' less than '],
    [/>/g, ' greater than '],
    [/(?<=[a-z0-9 ])\/(?=[a-z0-9 ])/g, ' by '],
  ];
  for (const [re, rep] of sym) t = t.replace(re, rep);
  // A hyphen between numbers/letters is a minus ("x-5"); a leading one too ("-5").
  t = t.replace(/(^|\s)-(?=\s*[\w.])/g, '$1 minus ');
  t = t.replace(/([a-z0-9])-([a-z0-9])/g, '$1 minus $2');
  t = t.replace(/[,;:!?"“”]/g, ' ');
  t = t.replace(/\.(?!\d)/g, ' ');
  // "2x" -> "2 x", "4ac" -> "4 ac" (letters split later), "x2" -> "x 2"
  t = t.replace(/(\d)([a-z])/g, '$1 $2').replace(/([a-z])(\d)/g, '$1 $2');
  return t.replace(/\s+/g, ' ').trim();
}

export interface LexOptions {
  /**
   * Keep capital point names ("AC", "ABC"). Single capital letters: 'all' keeps them as said
   * (science in a sentence: "I ∝ 1/λ⁴"); 'notFirst' (maths lines) makes them consistent with the
   * rest of the line, because Chrome capitalises letters unpredictably: "a square plus B square"
   * is a² + b², "V equals I R" is V = IR.
   */
  mark?: 'all' | 'notFirst';
  /** Finding maths inside a sentence: short English words are words, and no sound-alike letters. */
  strict?: boolean;
  /** Maths inside a sentence of prose (text mode): "is" stays a word. */
  prose?: boolean;
}

export function lexMath(input: string, corrections: Record<string, string> = {}, opts: LexOptions = {}): LexResult {
  let words = preclean(input, opts.mark).split(' ').filter(Boolean);
  // Personal corrections from calibration (maths mode only), e.g. "data" -> "theta".
  words = words.flatMap((w) => (corrections[w] ? corrections[w].split(' ') : [w]));
  const tokens: Token[] = [];
  const unknown: string[] = [];
  let skipped = 0;
  // In a maths line, single capitals follow the line: lower case if any single letter was said in lower case.
  const singlesUpper = opts.mark === 'all' || !words.some((w) => /^[a-z]$/.test(w) || (!opts.strict && SOUNDALIKE[w] !== undefined));

  for (let i = 0; i < words.length; ) {
    const w = words[i];
    // numbers: digits, number words, decimals ("two point five", "2.5", "point five")
    const num = readNumber(words, i);
    if (num) {
      tokens.push({ tok: `#${num.value}`, src: words.slice(i, num.next).join(' ') });
      i = num.next;
      continue;
    }
    // "d by d x" -> derivative operator; "d x" after an integral -> DX
    if (w === 'd' && words[i + 1] === 'by' && words[i + 2] === 'd' && words[i + 3]?.length === 1) {
      tokens.push({ tok: `DDX:${words[i + 3]}`, src: words.slice(i, i + 4).join(' ') });
      i += words[i + 4] === 'of' ? 5 : 4;
      continue;
    }
    if (w === 'd' && words[i + 1]?.length === 1 && /[a-z]/.test(words[i + 1]) && tokens.some((t) => t.tok === 'INT')) {
      tokens.push({ tok: `DX:${words[i + 1]}`, src: `d ${words[i + 1]}` });
      i += 2;
      continue;
    }
    if (/^d[a-z]$/.test(w) && tokens.some((t) => t.tok === 'INT')) {
      tokens.push({ tok: `DX:${w[1]}`, src: w });
      i += 1;
      continue;
    }
    // "root" meaning a solution stays a word: "the first root is 3", "both roots are real",
    // "a root of the equation". "two root 3" is still 2√3.
    if (w === 'root' || w === 'roots') {
      const before = words[i - 1];
      const solution =
        ['the', 'first', 'second', 'both', 'other'].includes(before) ||
        (w === 'roots' && before === 'two') ||
        ['is', 'are'].includes(words[i + 1]) ||
        (words[i + 1] === 'of' && words[i + 2] === 'the' && /^equations?$/.test(words[i + 3] ?? ''));
      if (solution) {
        unknown.push(w);
        tokens.push({ tok: `?${w}`, src: w });
        i++;
        continue;
      }
    }
    // "integral from 0 to 1 of …": the limits of the integral.
    if (w === 'from' && tokens[tokens.length - 1]?.tok === 'INT') {
      tokens.push({ tok: 'FROM', src: w });
      i++;
      continue;
    }
    if (w === 'to' && words[i + 1] !== 'the' && tokens.some((t) => t.tok === 'FROM') && !tokens.some((t) => t.tok === 'TO')) {
      tokens.push({ tok: 'TO', src: w });
      i++;
      continue;
    }
    // "log base 2 of 8" -> log₂ 8
    if (w === 'base' && tokens[tokens.length - 1]?.tok === 'F:log') {
      tokens.push({ tok: 'SUB', src: w });
      i++;
      continue;
    }
    // phrases
    const hit = PHRASE_TABLE.find((p) => p.words.every((pw, k) => words[i + k] === pw));
    if (hit) {
      tokens.push({ tok: hit.tok, src: hit.words.join(' ') });
      i += hit.words.length;
      continue;
    }
    // "50 percent of 80": here "of" means something and must be written, so the line is read as
    // maths and words ("50% of 80 = 40") instead of losing it.
    if (w === 'of' && tokens[tokens.length - 1]?.tok === 'PCT') {
      unknown.push(w);
      i++;
      continue;
    }
    if (FILLER.has(w)) {
      const prev = tokens[tokens.length - 1]?.tok;
      let j = i + 1;
      while (words[j] === 'the') j++;
      const nextIsMaths = j < words.length && (!!readNumber(words, j) || /^(?:[a-z]|[§¤][a-z])$/.test(words[j]) || PHRASE_TABLE.some((p) => /^(?:ROOT|CBRT|MINUS|LP|INT|LIM|ANG|TRI|FRAC|F:|@|#)/.test(p.tok) && p.words.every((pw, k) => words[j + k] === pw)));
      // "is" between maths means equals: "the square root of 64 is 8" is √64 = 8. In a sentence
      // of prose it stays a word ("c is 3 × 10⁸ m/s").
      if (w === 'is' && !opts.prose && endsValue(prev) && nextIsMaths) {
        tokens.push({ tok: 'EQ', src: 'equals' });
        i++;
        continue;
      }
      // Two numbers are never joined across a dropped word ("2 then 3" is not 23): the word stays.
      // ("log base 2 of 8" is log₂ 8: the base is already apart.)
      if (prev?.startsWith('#') && tokens[tokens.length - 2]?.tok !== 'SUB' && j < words.length && readNumber(words, j)) {
        unknown.push(w);
        tokens.push({ tok: `?${w}`, src: w });
        i++;
        continue;
      }
      skipped++;
      i++;
      continue;
    }
    // A plain "bracket", as many students say it: it opens one, or closes the one still open.
    // "bracket x plus 5 bracket" and "bracket x plus 5 close bracket bracket x minus 3 close bracket".
    if (w === 'bracket' || w === 'brackets') {
      const open = tokens.filter((t) => t.tok === 'LP').length - tokens.filter((t) => t.tok === 'RP').length;
      tokens.push({ tok: open > 0 ? 'RP' : 'LP', src: w });
      i++;
      continue;
    }
    // A capital letter the student said as a name: "AC", "angle B".
    if (/^[§¤][a-z]$/.test(w)) {
      const letter = w[0] === '§' || singlesUpper ? w[1].toUpperCase() : w[1];
      tokens.push({ tok: `$${letter}`, src: letter });
      i++;
      continue;
    }
    if (SOUNDALIKE[w]) {
      // Inside a sentence, a sound-alike ("be", "why", "see") is the letter only right next to
      // maths: "a is proportional to be" is a ∝ b, "x equals why plus see" is x = y + c, but
      // "cannot be proved" keeps its words.
      const prev = tokens[tokens.length - 1];
      const afterMaths = !!prev && !/^[$#?]/.test(prev.tok) && prev.tok !== 'RP';
      const beforeMaths = PHRASE_TABLE.some((p) => p.words.every((pw, k) => words[i + 1 + k] === pw));
      if (!opts.strict || afterMaths || beforeMaths) {
        tokens.push({ tok: `$${SOUNDALIKE[w]}`, src: w });
        i++;
        continue;
      }
      unknown.push(w);
      tokens.push({ tok: `?${w}`, src: w });
      i++;
      continue;
    }
    if (/^[a-z]$/.test(w)) {
      tokens.push({ tok: `$${w}`, src: w });
      i++;
      continue;
    }
    // Short unknown letter runs are products of variables: "ac" -> a c, "xy" -> x y.
    if (/^[a-z]{2,3}$/.test(w) && !KNOWN_WORDS.has(w) && !(opts.strict && ENGLISH_SHORT.has(w))) {
      // The word stays whole in src, so "delete last term" gives back "so", not "s o".
      [...w].forEach((ch, k) => tokens.push({ tok: `$${ch}`, src: k ? '' : w }));
      i++;
      continue;
    }
    unknown.push(w);
    tokens.push({ tok: `?${w}`, src: w });
    i++;
  }
  return { tokens: rewriteFractions(tokens), unknown, skipped };
}

// Tokens a value ends with, so a word after them can join it: "x is 5", "root 64 is 8".
const endsValue = (t: string | undefined) => !!t && (/^[#$@]/.test(t) || /^(?:RP|RPH|ENDROOT|SQ|CUBE|DEG|PCT|FACT)$|^U:|^DX:/.test(t));

const DECIMAL_WORDS: Record<string, string> = { zero: '0', oh: '0', one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9' };

function readNumber(words: string[], i: number): { value: string; next: number } | null {
  const w = words[i];
  if (/^\d+(\.\d+)?$/.test(w)) return { value: w, next: i + 1 };
  if (w === 'point' && /^\d+$|^(zero|one|two|three|four|five|six|seven|eight|nine)$/.test(words[i + 1] ?? '')) return readDecimal(words, i + 1, '0');
  // "do" is "two" in Hindi, but only when it is clearly a number (not in "d by d x").
  const int = readInteger(words, i);
  if (!int) return null;
  if (words[int.next] === 'point') {
    const dec = readDecimal(words, int.next + 1, String(int.value));
    if (dec) return dec;
  }
  return { value: String(int.value), next: int.next };
}

function readDecimal(words: string[], j: number, intPart: string): { value: string; next: number } | null {
  let digits = '';
  while (j < words.length) {
    if (/^\d+$/.test(words[j])) digits += words[j];
    else if (DECIMAL_WORDS[words[j]]) digits += DECIMAL_WORDS[words[j]];
    else break;
    j++;
  }
  return digits ? { value: `${intPart}.${digits}`, next: j } : null;
}

/** "fraction A by B end fraction" -> invisible groups so the grammar sees (A) BY (B). */
function rewriteFractions(tokens: Token[]): Token[] {
  const out: Token[] = [];
  for (let i = 0; i < tokens.length; i++) {
    if (tokens[i].tok !== 'FRAC') {
      out.push(tokens[i]);
      continue;
    }
    // find the matching BY at depth 0 and the matching ENDFRAC
    let depth = 0;
    let by = -1;
    let end = -1;
    for (let j = i + 1; j < tokens.length; j++) {
      const t = tokens[j].tok;
      if (t === 'FRAC') depth++;
      else if (t === 'ENDFRAC') {
        if (depth === 0) {
          end = j;
          break;
        }
        depth--;
      } else if (t === 'BY' && depth === 0 && by < 0) by = j;
    }
    if (by < 0 || end < 0) {
      out.push(tokens[i]); // leave it: the grammar will fail and we hint "end fraction"
      continue;
    }
    const inner = (a: number, b: number) => rewriteFractions(tokens.slice(a, b));
    out.push({ tok: 'LPH', src: 'fraction' }, ...inner(i + 1, by), { tok: 'RPH', src: '' }, tokens[by], { tok: 'LPH', src: '' }, ...inner(by + 1, end), {
      tok: 'RPH',
      src: 'end fraction',
    });
    i = end;
  }
  return out;
}
