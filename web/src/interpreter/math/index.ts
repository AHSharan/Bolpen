import type { MathNode } from './ast';
import { looksLikeChemistry, parseChemistry } from './chem';
import { parse } from './grammar.generated.js';
import { lexMath, Token } from './lexer';
import { toLatex, toMathJs, toSpoken } from './render';

export type MathParse =
  | { ok: true; latex: string; spoken: string; mathjs: string | null; ast: MathNode | null; chemistry: boolean }
  | { ok: false; hint: string };

const DEFAULT_HINT = "I couldn't build an equation from that. Try 'end root', or say 'scratch that'.";

/**
 * Spoken maths -> LaTeX + spoken read-back + math.js expression.
 * Never guesses: anything that does not fit the grammar is reported, not fixed.
 */
export function parseSpokenMath(words: string, corrections: Record<string, string> = {}): MathParse {
  if (!words.trim()) return { ok: false, hint: 'Say an equation.' };
  if (looksLikeChemistry(words)) {
    const c = parseChemistry(words);
    return c.ok ? { ok: true, latex: c.latex, spoken: c.spoken, mathjs: null, ast: null, chemistry: true } : { ok: false, hint: c.hint };
  }
  const { tokens, unknown } = lexMath(words, corrections);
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
