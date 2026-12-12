import type { MathNode } from './ast';
import { looksLikeChemistry, parseChemistry } from './chem';
import { parse } from './grammar.generated.js';
import { lexMath, LexOptions, Token } from './lexer';
import { splitMaths } from './mixed';
import { formatSpoken } from '../text';
import { toLatex, toMathJs, toSpoken } from './render';

export type MathParse =
  | { ok: true; latex: string; spoken: string; mathjs: string | null; ast: MathNode | null; chemistry: boolean }
  | { ok: false; hint: string };

const DEFAULT_HINT = "I couldn't build an equation from that. Try 'end root', or say 'scratch that'.";

/**
 * Spoken maths -> LaTeX + spoken read-back + math.js expression.
 * Never guesses: anything that does not fit the grammar is reported, not fixed.
 */
export function parseSpokenMath(words: string, corrections: Record<string, string> = {}, opts: LexOptions = {}): MathParse {
  if (!words.trim()) return { ok: false, hint: 'Say an equation.' };
  if (looksLikeChemistry(words)) {
    const c = parseChemistry(words);
    return c.ok ? { ok: true, latex: c.latex, spoken: c.spoken, mathjs: null, ast: null, chemistry: true } : { ok: false, hint: c.hint };
  }
  const { tokens, unknown } = lexMath(words, corrections, opts);
  if (unknown.length) return { ok: false, hint: `I don't know the word "${unknown[0]}" in maths mode. Say it another way, or say "scratch that".` };
  if (!tokens.length) return { ok: false, hint: 'Say an equation.' };
  try {
    const ast = parse(tokens.map((t) => t.tok).join(' ')) as MathNode;
    return { ok: true, latex: toLatex(ast), spoken: toSpoken(ast), mathjs: toMathJs(ast), ast, chemistry: false };
  } catch {
    return { ok: false, hint: hintFor(tokens) };
  }
}

/** A specific hint when we can see what is missing. */
function hintFor(tokens: Token[]): string {
  const count = (t: string) => tokens.filter((x) => x.tok === t).length;
  if (tokens.some((t) => t.tok === 'FRAC')) return "I couldn't build the fraction. Say 'fraction a by b end fraction'.";
  if (count('LP') > count('RP')) return "A bracket is still open. Say 'close bracket'.";
  if (count('RP') > count('LP')) return "There is a 'close bracket' without an 'open bracket'.";
  const last = tokens[tokens.length - 1]?.tok;
  if (['PLUS', 'MINUS', 'TIMES', 'DIV', 'EQ', 'BY', 'POW', 'ROOT', 'ALLOVER', 'PM'].includes(last ?? '')) return 'The equation stops in the middle. Keep going, or say "scratch that".';
  if (tokens.some((t) => t.tok === 'ROOT' || t.tok === 'CBRT')) return DEFAULT_HINT;
  return DEFAULT_HINT;
}

/** For "delete last term": the words before the last +, -, = (and friends). */
export function dropLastTerm(words: string, corrections: Record<string, string> = {}): string | null {
  const { tokens } = lexMath(words, corrections);
  for (let i = tokens.length - 1; i > 0; i--) {
    if (['PLUS', 'MINUS', 'PM', 'EQ', 'NE', 'LT', 'GT', 'LE', 'GE'].includes(tokens[i].tok)) {
      return tokens
        .slice(0, i)
        .map((t) => t.src)
        .filter(Boolean)
        .join(' ');
    }
  }
  return null;
}

const RELATIONS = new Set(['EQ', 'NE', 'LT', 'GT', 'LE', 'GE', 'PROP', 'APPROX']);
// A line that starts with one of these carries on the line before ("plus 6 equals 0").
const CARRIES_ON = /^(?:PLUS|MINUS|PM|TIMES|DIV|BY|ALLOVER|SQ|CUBE|POW|WSQ|WCUBE|WPOW|ENDROOT|RP|RPH|EQ|NE|LT|GT|LE|GE|PROP|APPROX)$/;
const mathWords = (toks: Token[]) =>
  toks
    .map((t) => t.src)
    .filter(Boolean)
    .join(' ');

/**
 * Does `next` start an equation of its own after the line `prev`? Both must have their own
 * relation: "a equals 1", then "b equals 2" is a new line; "x squared plus 5 x", then
 * "plus 6 equals 0" carries on.
 */
export function startsOwnEquation(prev: string, next: string, corrections: Record<string, string> = {}): boolean {
  const a = lexMath(prev, corrections, { mark: 'notFirst' });
  const b = lexMath(next, corrections, { mark: 'notFirst' });
  if (a.unknown.length || b.unknown.length || !b.tokens.length || CARRIES_ON.test(b.tokens[0].tok)) return false;
  if (!a.tokens.some((t) => RELATIONS.has(t.tok)) || !b.tokens.some((t) => RELATIONS.has(t.tok))) return false;
  const last = a.tokens[a.tokens.length - 1].tok;
  if (CARRIES_ON.test(last) && !/^(?:SQ|CUBE|ENDROOT|RP|RPH)$/.test(last)) return false;
  return parseSpokenMath(next, corrections).ok;
}

/**
 * Equations said one after another in one breath: "a equals 1 b equals 2" is a = 1 and b = 2,
 * not a = 1b = 2. Only the clear case is split: a number, then a single letter and a relation.
 */
export function splitEquations(words: string, corrections: Record<string, string> = {}): string[] {
  const { tokens, unknown } = lexMath(words, corrections, { mark: 'notFirst' });
  if (unknown.length) return [words];
  const out: string[] = [];
  let from = 0;
  let depth = 0;
  let sawRelation = false;
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i].tok;
    if (t === 'LP' || t === 'LPH') depth++;
    else if (t === 'RP' || t === 'RPH') depth--;
    if (depth || !RELATIONS.has(t)) continue;
    if (sawRelation && i >= 2 && /^[$@]/.test(tokens[i - 1].tok) && tokens[i - 2].tok.startsWith('#')) {
      out.push(mathWords(tokens.slice(from, i - 1)));
      from = i - 1;
    }
    sawRelation = true;
  }
  if (!out.length) return [words];
  out.push(mathWords(tokens.slice(from)));
  return out;
}

/** For plotting "y equals x square minus 4": the right-hand side as math.js. */
export function plotExpression(words: string): { mathjs: string; latex: string } | { error: string } {
  const r = parseSpokenMath(words);
  if (!r.ok) return { error: r.hint };
  if (!r.ast) return { error: 'That is not something I can plot.' };
  let ast = r.ast;
  if (ast.t === 'chain') {
    if (ast.ops.length !== 1 || ast.ops[0] !== '=' || !(ast.parts[0].t === 'var' && ast.parts[0].name === 'y')) return { error: 'Say it as "plot y equals ...".' };
    ast = ast.parts[1];
  }
  const js = toMathJs(ast);
  if (!js) return { error: 'That expression cannot be plotted.' };
  return { mathjs: js, latex: r.ast.t === 'chain' ? toLatex(r.ast) : `y=${toLatex(ast)}` };
}

/** A piece of a maths line: words as said, or typeset maths. */
export type LinePart = { t: 'text'; text: string } | { t: 'math'; latex: string };

export type LineParse =
  | { ok: true; latex: string; spoken: string; parts?: LinePart[] }
  | { ok: false; hint: string };

// Words that mean the student was trying to say maths (so a line that fails is an error, not prose).
const MATHS_WORDS = /\b(?:equals?|plus|minus|squared?|cubed?|root|times|divided|multiplied|power|fraction|all over)\b/i;

// "root" meaning a solution ("the first root is 3"): a word, as in lexer.ts, not a sign of maths.
const SOLUTION_ROOT = /\b(?:(?:the|first|second|both|other) roots?|two roots|roots?(?= (?:is|are|of the equations?)\b))\b/gi;

const escText = (t: string) =>
  t
    .replace(/\\/g, '\\textbackslash ')
    .replace(/([#$%&_{}])/g, '\\$1')
    .replace(/~/g, '\\textasciitilde ')
    .replace(/\^/g, '\\textasciicircum ');

/**
 * One line of maths working, which may mix words and maths: "By Pythagoras theorem, AC² = AB² + BC²".
 * Whole-line maths first; then maths pieces inside the words; plain words are fine ("Hence proved").
 */
export function parseMathLine(words: string, corrections: Record<string, string> = {}): LineParse {
  if (!words.trim()) return { ok: false, hint: 'Say an equation.' };
  const whole = parseSpokenMath(words, corrections, { strict: true, mark: 'notFirst' });
  if (whole.ok) return { ok: true, latex: whole.latex, spoken: whole.spoken };
  // A quantity named in words, then its value: "area equals pi r square" -> Area = πr², and in
  // Hindi or Marathi "क्षेत्रफल equals pi r square" -> क्षेत्रफल = πr².
  const named = /^((?:(?:[a-z]{3,}|[ऀ-ॿ]{2,}) )*(?:[a-z]{3,}|[ऀ-ॿ]{2,})) (?:equals|is equal to|is equals to|equal to|barabar) (.+)$/i.exec(words.trim());
  // Only when the name is not maths itself ("theta equals …" is θ = …).
  if (named && !MATHS_WORDS.test(named[1]) && !parseSpokenMath(named[1], corrections, { strict: true }).ok) {
    const value = parseSpokenMath(named[2], corrections, { strict: true, mark: 'notFirst' });
    if (value.ok) {
      const name = formatSpoken(named[1], 'en', { capitalizeFirst: true }).text;
      return { ok: true, latex: `\\text{${escText(name)}}=${value.latex}`, spoken: `${named[1]} equals ${value.spoken}`, parts: [{ t: 'text', text: name }, { t: 'math', latex: `=${value.latex}` }] };
    }
  }
  const pieces = splitMaths(words, 'maths', corrections);
  if (pieces.some((p) => p.t === 'math')) {
    // Format the words once, with the maths held in placeholders, so "comma" after a piece of maths still attaches.
    const joined = pieces.map((p, k) => (p.t === 'math' ? `\uE000${k}\uE000` : p.text)).join(' ');
    const formatted = formatSpoken(joined, 'en', { capitalizeFirst: true }).text;
    const parts: LinePart[] = [];
    for (const chunk of formatted.split(/(\uE000\d+\uE000)/)) {
      const ph = /^\uE000(\d+)\uE000$/.exec(chunk);
      if (ph) parts.push({ t: 'math', latex: (pieces[Number(ph[1])] as { latex: string }).latex });
      else if (chunk.trim()) parts.push({ t: 'text', text: chunk.trim() });
    }
    const latex = parts.map((p, k) => (p.t === 'text' ? `\\text{${k && !/^[,.;:!?)]/.test(p.text) ? ' ' : ''}${escText(p.text)} }` : p.latex)).join('');
    const spoken = pieces.map((p) => (p.t === 'text' ? p.text : p.spoken)).join(' ');
    return { ok: true, latex, spoken, parts };
  }
  // The old, looser reading (e.g. "4 ac") before giving up.
  const loose = parseSpokenMath(words, corrections);
  if (loose.ok) return { ok: true, latex: loose.latex, spoken: loose.spoken };
  if (MATHS_WORDS.test(words.replace(SOLUTION_ROOT, ' '))) return { ok: false, hint: loose.hint };
  const text = formatSpoken(words, 'en', { capitalizeFirst: true }).text;
  return { ok: true, latex: `\\text{${escText(text)}}`, spoken: words, parts: [{ t: 'text', text }] };
}
