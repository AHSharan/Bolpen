import { lexMath, Token } from './lexer';
import { parseMathLine } from './index';

/**
 * Spoken maths that can be read two ways. Bolpen never picks silently: it writes the likelier
 * reading and asks "say 1 or 2". Two cases, from students reading the quadratic formula aloud:
 *  - a root with no "end root" followed by plus or minus: "root of b squared minus 4 a c"
 *    is √(b²) − 4ac or √(b² − 4ac);
 *  - "over" or "by" ending a line after plus or minus terms: "minus 2 plus minus root 64 by 2"
 *    is −2 ± √64/2 or (−2 ± √64)/2.
 * "under root … end root" and "all over" say exactly what they mean, so they are never asked about.
 */
export interface Ambiguity {
  kind: 'root' | 'over';
  /** Said aloud and shown: "Is the root over b squared only, or over b squared minus 4 a c? Say 1 or 2." */
  question: string;
  /** The two readings, as shown in the numbered list. */
  options: [string, string];
  /** The line's words for each reading, said so that they are no longer ambiguous. */
  words: [string, string];
}

const REL = new Set(['EQ', 'NE', 'LT', 'GT', 'LE', 'GE', 'PROP', 'APPROX']);
const ADD = new Set(['PLUS', 'MINUS', 'PM']);
const POSTFIX = new Set(['SQ', 'CUBE', 'DEG', 'PCT', 'FACT']);
const simple = (t: string | undefined) => !!t && /^[#$@]/.test(t);
// Tokens a value can end with: a binary plus or minus follows one of these.
const endsValue = (t: string | undefined) => !!t && (simple(t) || /^(?:RP|RPH|ENDROOT|SQ|CUBE|DEG|PCT|FACT|ENDFRAC)$|^U:|^DX:/.test(t));

const wordsOf = (toks: Token[]) =>
  toks
    .map((t) => t.src)
    .filter(Boolean)
    .join(' ');
const ENDROOT: Token = { tok: 'ENDROOT', src: 'end root' };

/** For each root, the index of its "end root" (or -1 when it has none). */
function rootEnds(toks: Token[]): Map<number, number> {
  const ends = new Map<number, number>();
  const open: number[] = [];
  toks.forEach((t, i) => {
    if (t.tok === 'ROOT' || t.tok === 'CBRT') {
      ends.set(i, -1);
      open.push(i);
    } else if (t.tok === 'ENDROOT' && open.length) ends.set(open.pop()!, i);
  });
  return ends;
}

/** The index just after the atom starting at i, with its powers; -1 when it is not a plain atom. */
function atomEnd(toks: Token[], i: number, ends: Map<number, number>): number {
  const t = toks[i]?.tok;
  let e: number;
  if (simple(t)) e = i + 1;
  else if (t === 'LP' || t === 'LPH') {
    const close = t === 'LP' ? 'RP' : 'RPH';
    let depth = 0;
    e = -1;
    for (let j = i; j < toks.length; j++) {
      if (toks[j].tok === t) depth++;
      else if (toks[j].tok === close && --depth === 0) {
        e = j + 1;
        break;
      }
    }
    if (e < 0) return -1;
  } else if (t === 'ROOT' || t === 'CBRT') {
    const end = ends.get(i) ?? -1;
    e = end >= 0 ? end + 1 : atomEnd(toks, i + 1, ends);
    if (e < 0) return -1;
  } else return -1;
  while (e < toks.length) {
    const p = toks[e].tok;
    if (POSTFIX.has(p) || p.startsWith('U:')) e++;
    else if (p === 'POW' || p === 'SUB') {
      const next = atomEnd(toks, toks[e + 1]?.tok === 'MINUS' ? e + 2 : e + 1, ends);
      if (next < 0) return -1;
      e = next;
    } else break;
  }
  return e;
}

/** Depth of brackets and finished roots before each token. */
function depths(toks: Token[], ends: Map<number, number>): number[] {
  const closes = new Set([...ends.values()].filter((e) => e >= 0));
  const out: number[] = [];
  let d = 0;
  toks.forEach((t, i) => {
    if (t.tok === 'RP' || t.tok === 'RPH' || closes.has(i)) d--;
    out.push(d);
    if (t.tok === 'LP' || t.tok === 'LPH' || (ends.get(i) ?? -1) >= 0) d++;
  });
  return out;
}

const latexOf = (words: string, corrections: Record<string, string>) => {
  const r = parseMathLine(words, corrections);
  return r.ok ? r.latex : null;
};

function rootAmbiguity(toks: Token[], corrections: Record<string, string>): Ambiguity | null {
  const ends = rootEnds(toks);
  const depth = depths(toks, ends);
  for (const [i, end] of ends) {
    // "root of open bracket … close bracket" already says how far the root goes.
    if (end >= 0 || toks[i + 1]?.tok === 'LP') continue;
    let e = atomEnd(toks, i + 1, ends);
    if (e < 0) continue;
    // "root 4 a c": the letters said straight after go with it.
    while (simple(toks[e]?.tok)) e = atomEnd(toks, e, ends);
    if (e < 0 || !ADD.has(toks[e]?.tok ?? '') || !toks[e + 1] || REL.has(toks[e + 1].tok)) continue;
    // The longer reading runs to the next "over", "all over", "equals" or the end of a bracket.
    let far = e;
    while (far < toks.length) {
      const t = toks[far].tok;
      if (depth[far] < depth[i] || (depth[far] === depth[i] && (t === 'BY' || t === 'ALLOVER' || REL.has(t) || t === 'ENDROOT'))) break;
      far++;
    }
    const short = wordsOf([...toks.slice(0, e), ENDROOT, ...toks.slice(e)]);
    const long = wordsOf([...toks.slice(0, far), ENDROOT, ...toks.slice(far)]);
    if (latexOf(short, corrections) === latexOf(long, corrections)) continue;
    const a = wordsOf(toks.slice(i + 1, e));
    const b = wordsOf(toks.slice(i + 1, far));
    return {
      kind: 'root',
      question: `Is the root over ${a} only, or over ${b}? Say 1 or 2.`,
      options: [`the root over ${a} only`, `the root over ${b}`],
      words: [short, long],
    };
  }
  return null;
}

function overAmbiguity(toks: Token[], corrections: Record<string, string>): Ambiguity | null {
  const ends = rootEnds(toks);
  const depth = depths(toks, ends);
  let by = -1;
  for (let i = toks.length - 1; i >= 0; i--) {
    if (depth[i] !== 0) continue;
    const t = toks[i].tok;
    if (t === 'BY') {
      by = i;
      break;
    }
    // Something after the "over" that is not part of its denominator: the line does not end with it.
    if (REL.has(t) || t === 'ALLOVER' || (ADD.has(t) && !(t === 'MINUS' && toks[i - 1]?.tok === 'BY'))) return null;
  }
  if (by < 0 || by === toks.length - 1) return null;
  let start = 0;
  for (let i = by - 1; i >= 0; i--) if (depth[i] === 0 && REL.has(toks[i].tok)) {
    start = i + 1;
    break;
  }
  let split = -1;
  for (let i = by - 1; i > start; i--) if (depth[i] === 0 && ADD.has(toks[i].tok) && endsValue(toks[i - 1].tok)) {
    split = i;
    break;
  }
  if (split < 0) return null;
  const over = toks[by].src || 'over';
  const num = wordsOf(toks.slice(split + 1, by));
  const den = wordsOf(toks.slice(by + 1));
  const lastOnly = wordsOf([...toks.slice(0, split + 1), { tok: 'FRAC', src: 'fraction' }, ...toks.slice(split + 1, by), { tok: 'BY', src: over }, ...toks.slice(by + 1), { tok: 'ENDFRAC', src: 'end fraction' }]);
  const whole = wordsOf([...toks.slice(0, by), { tok: 'ALLOVER', src: 'all over' }, ...toks.slice(by + 1)]);
  if (latexOf(lastOnly, corrections) === latexOf(whole, corrections)) return null;
  return {
    kind: 'over',
    question: `Is only ${num} ${over} ${den}, or all of it? Say 1 or 2.`,
    options: [`only ${num} ${over} ${den}`, `all of it ${over} ${den}`],
    words: [lastOnly, whole],
  };
}

/** The first thing in a line of maths that can be read two ways, or null. */
export function findAmbiguity(words: string, corrections: Record<string, string> = {}): Ambiguity | null {
  const { tokens, unknown } = lexMath(words, corrections, { mark: 'notFirst' });
  if (unknown.length || !tokens.length) return null;
  return rootAmbiguity(tokens, corrections) ?? overAmbiguity(tokens, corrections);
}

/** The line written while Bolpen asks: every question answered with its likelier reading (2). */
export function likelyReading(words: string, corrections: Record<string, string> = {}): string {
  let w = words;
  for (let k = 0; k < 6; k++) {
    const a = findAmbiguity(w, corrections);
    if (!a) break;
    w = a.words[1];
  }
  return w;
}
