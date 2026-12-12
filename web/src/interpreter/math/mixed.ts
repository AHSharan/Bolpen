import type { MathNode } from './ast';
import { parse } from './grammar.generated.js';
import { lexMath, Token } from './lexer';
import { toLatex, toSpoken, toUnicode } from './render';

// Maths inside words, and words inside maths: "By Pythagoras theorem, AC² = AB² + BC²",
// "Rayleigh's law says I ∝ 1/λ⁴". The utterance is cut into the longest pieces that the
// maths grammar accepts; everything else stays exactly as said. Deterministic, no guessing:
// a piece is maths only if it parses completely and contains a real maths operator.

export type Piece = { t: 'text'; text: string } | { t: 'math'; ast: MathNode; latex: string; spoken: string; unicode: string; words: string };

const FILLERS = new Set(['the', 'of', 'then', 'is', 'an', 'and', 'to', 'by', 'over', 'into', 'at', 'in']);
const RELATIONS = new Set(['EQ', 'NE', 'LT', 'GT', 'LE', 'GE', 'PROP', 'APPROX']);
const BINARY = new Set(['PLUS', 'MINUS', 'PM', 'TIMES', 'DIV', 'BY', 'ALLOVER']);
const STRONG = new Set(['POW', 'WPOW', 'ROOT', 'CBRT', 'FRAC', 'ANG', 'TRI', 'INT', 'LIM']);
const isOperand = (tok: string) => /^[#$@]/.test(tok);

/** Is this run of tokens clearly maths, not an ordinary phrase? Text mode asks for more. */
function qualifies(tokens: Token[], mode: 'text' | 'maths'): boolean {
  const toks = tokens.flatMap((t) => t.tok.split(' '));
  const operands = toks.filter(isOperand).length;
  const has = (set: Set<string>) => toks.some((t) => set.has(t));
  const rel = has(RELATIONS);
  if (toks.length < 2 || operands < 1) return false;
  if (mode === 'maths') {
    // "50 percent" on a line of working is maths (50%), even with words around it.
    // A negative number on its own ("the other root is minus 5") is maths too.
    return rel || has(STRONG) || (toks.length === 2 && toks[0] === 'MINUS' && isOperand(toks[1])) || toks.includes('PCT') || toks.some((t) => t.startsWith('F:') || t.startsWith('DDX:')) || (has(BINARY) && operands >= 2) || (toks.some((t) => t.startsWith('U:')) && toks.some((t) => t.startsWith('#')));
  }
  // Inside a sentence: a relation (=, ∝, ≈, <, >), an explicit power, a root, or "1 over λ".
  const greekOrNumber = toks.some((t) => t.startsWith('@') || t.startsWith('#'));
  return (rel && operands >= 2) || toks.includes('POW') || toks.includes('WPOW') || toks.includes('ROOT') || toks.includes('ALLOVER') || (toks.includes('BY') && operands >= 2 && greekOrNumber);
}

function tryParse(words: string[], mode: 'text' | 'maths', first: boolean, corrections: Record<string, string>): { ast: MathNode; tokens: Token[] } | null {
  const text = words.join(' ');
  const { tokens, unknown, skipped } = lexMath(text, corrections, { strict: true, prose: mode === 'text', mark: mode === 'maths' && first ? 'notFirst' : 'all' });
  // Inside a sentence every word must be part of the maths: "c is 3 × 10⁸" must not become "c3 × 10⁸".
  if (unknown.length || !tokens.length || (mode === 'text' && skipped) || !qualifies(tokens, mode)) return null;
  try {
    return { ast: parse(tokens.map((t) => t.tok).join(' ')) as MathNode, tokens };
  } catch {
    return null;
  }
}

const bare = (w: string) => w.toLowerCase().replace(/[,.;:!?"“”]+$/, '');
const SPOKEN_PUNCT = new Set(['comma', 'full', 'stop', 'fullstop', 'period', 'colon', 'semicolon', 'question', 'mark', 'exclamation']);

/** Cuts an utterance into text and maths pieces, longest maths pieces first, left to right. */
export function splitMaths(input: string, mode: 'text' | 'maths', corrections: Record<string, string> = {}): Piece[] {
  const words = input.split(/\s+/).filter(Boolean);
  const out: Piece[] = [];
  const pushText = (w: string) => {
    const last = out[out.length - 1];
    if (last?.t === 'text') last.text += ` ${w}`;
    else out.push({ t: 'text', text: w });
  };
  for (let i = 0; i < words.length; ) {
    let taken = false;
    if (!FILLERS.has(bare(words[i])) && !SPOKEN_PUNCT.has(bare(words[i]))) {
      // A piece never runs across punctuation in the middle, so cap it at the first word that ends with some.
      let limit = words.length;
      for (let k = i; k < words.length; k++) {
        if (SPOKEN_PUNCT.has(bare(words[k]))) {
          limit = k;
          break;
        }
        if (/[,.;:!?]$/.test(words[k])) {
          limit = k + 1;
          break;
        }
      }
      for (let j = Math.min(limit, i + 24); j > i + 0; j--) {
        if (FILLERS.has(bare(words[j - 1]))) continue;
        const piece = words.slice(i, j);
        const trail = piece[piece.length - 1].match(/[,.;:!?]+$/)?.[0] ?? '';
        const r = tryParse(trail ? [...piece.slice(0, -1), piece[piece.length - 1].slice(0, -trail.length)] : piece, mode, i === 0, corrections);
        if (!r) continue;
        out.push({ t: 'math', ast: r.ast, latex: toLatex(r.ast), spoken: toSpoken(r.ast), unicode: toUnicode(r.ast), words: piece.join(' ') });
        if (trail) pushText(trail);
        i = j;
        taken = true;
        break;
      }
    }
    if (!taken) {
      pushText(words[i]);
      i++;
    }
  }
  return out;
}

// ---------- chemistry inside sentences: H2O -> H₂O, "6 CO2 plus 6 H2O gives …" ----------

const ELEMENTS = new Set(
  'H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Ti V Cr Mn Fe Co Ni Cu Zn Br Ag Sn I Ba Pt Au Hg Pb U'.split(' '),
);
const SUB_DIGIT: Record<string, string> = { '0': '₀', '1': '₁', '2': '₂', '3': '₃', '4': '₄', '5': '₅', '6': '₆', '7': '₇', '8': '₈', '9': '₉' };

/** "CO2" -> "CO₂", "6H2O" -> "6H₂O". Only real formulas with at least one number after an element. */
export function formula(token: string): string | null {
  const m = /^(\d*)((?:[A-Z][a-z]?\d*)+)$/.exec(token);
  if (!m || !/[A-Za-z]\d/.test(m[2])) return null;
  const parts = [...m[2].matchAll(/([A-Z][a-z]?)(\d*)/g)];
  if (!parts.every((p) => ELEMENTS.has(p[1]))) return null;
  return m[1] + parts.map((p) => p[1] + [...p[2]].map((d) => SUB_DIGIT[d]).join('')).join('');
}

const ARROW_WORDS = new Set(['gives', 'give', 'forms', 'form', 'produces', 'produce', 'yields', 'yield', 'arrow', '→']);

/** Formulas get subscripts; between formulas, "plus" becomes + and "gives" becomes →. */
export function chemistryInText(words: string[]): string[] {
  // "H 2 O", "C 6 H 12 O 6": spaced formulas are joined first (two or more elements).
  const joined: string[] = [];
  for (let i = 0; i < words.length; ) {
    let j = i;
    let els = 0;
    while (j < words.length && (ELEMENTS.has(words[j]) || (/^\d{1,2}$/.test(words[j]) && j > i))) {
      if (ELEMENTS.has(words[j])) els++;
      j++;
    }
    if (els >= 2 && j - i >= 3 && formula(words.slice(i, j).join(''))) {
      joined.push(words.slice(i, j).join(''));
      i = j;
    } else {
      joined.push(words[i]);
      i++;
    }
  }
  const isChem = (w: string | undefined) => !!w && formula(w.replace(/[,.;:]+$/, '')) !== null;
  const out = joined.map((w) => {
    const trail = w.match(/[,.;:!?]+$/)?.[0] ?? '';
    const f = formula(trail ? w.slice(0, -trail.length) : w);
    return f ? f + trail : w;
  });
  // "6 CO₂" -> "6CO₂"; "plus" and "gives" between two formulas.
  for (let i = 0; i < out.length; i++) {
    if (/^\d+$/.test(out[i]) && isChem(joined[i + 1])) {
      out[i + 1] = out[i] + out[i + 1];
      out[i] = '';
    }
  }
  const compact = out.filter(Boolean);
  const src = joined.filter((_, i) => out[i] !== '');
  for (let i = 1; i < compact.length - 1; i++) {
    const prevChem = isChem(src[i - 1]) || /[₀-₉]/.test(compact[i - 1]);
    const nextChem = isChem(src[i + 1]) || /[₀-₉]/.test(compact[i + 1]);
    if (!prevChem || !nextChem) continue;
    const w = compact[i].toLowerCase();
    if (w === 'plus' || w === '+') compact[i] = '+';
    else if (ARROW_WORDS.has(w)) compact[i] = '→';
  }
  return compact;
}
