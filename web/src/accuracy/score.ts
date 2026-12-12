import { interpret } from '../interpreter';
import { parseMathLine } from '../interpreter/math';
import { formatSpoken } from '../interpreter/text';
import type { Action, Ctx } from '../interpreter/types';
import { AREAS, Area, Expect, Phrase, PHRASES } from './phrases';

// Scores the accuracy phrases: each one goes through the same interpreter as the exam, and what
// Bolpen would write (or do) is compared with the right result. Pure: no screen, no microphone.

export interface Result {
  phrase: Phrase;
  /** The words given to Bolpen: the phrase itself, or what Chrome heard when it was read aloud. */
  heard: string;
  /** What Bolpen wrote or did, in words. */
  got: string;
  /** What it should have written or done. */
  want: string;
  pass: boolean;
}

export interface Score {
  passed: number;
  total: number;
  /** 0 to 100, one decimal. */
  percent: number;
  byArea: { area: Area; passed: number; total: number; percent: number }[];
}

const ctxFor = (p: Phrase): Ctx => ({ mode: p.mode ?? 'text', lang: p.lang ?? 'en', paused: false, awaiting: null, spelling: false, options: p.options ?? 0 });

/** LaTeX compared on what it shows: no spacing, no \left / \right, words without \text{}. */
export function plainLatex(latex: string): string {
  return latex
    .replace(/\\text\{([^}]*)\}/g, '$1')
    .replace(/\\(?:left|right)(?=[()[\]|.])/g, '')
    .replace(/\\[,;: ]/g, '')
    .replace(/\s+/g, '');
}

/** Every part of `want` is in `got` (objects and arrays compared part by part). */
function partial(want: unknown, got: unknown): boolean {
  if (want && typeof want === 'object') {
    if (!got || typeof got !== 'object') return false;
    if (Array.isArray(want)) return Array.isArray(got) && got.length === want.length && want.every((w, i) => partial(w, got[i]));
    return Object.entries(want).every(([k, v]) => partial(v, (got as Record<string, unknown>)[k]));
  }
  return want === got;
}

const compact = (o: unknown) => JSON.stringify(o).replace(/"/g, '').replace(/,/g, ', ');

function describeExpect(e: Expect): string {
  if ('text' in e) return e.text;
  if ('cmd' in e) return `command: ${e.cmd}${e.args ? ` ${Object.values(e.args).join(' ')}` : ''}`;
  if ('math' in e) return `maths: ${e.math}`;
  if ('diagram' in e) return `drawing: ${compact(e.diagram)}`;
  if ('blocked' in e) return 'refused';
  return e.seq.map(describeExpect).join(' | ');
}

/** What an action would write or do, in the same words as describeExpect. */
function describeAction(a: Action, lang: Ctx['lang']): string {
  switch (a.type) {
    case 'content_text':
      return formatSpoken(a.text, lang, { capitalizeFirst: true, science: true }).text;
    case 'content_math': {
      const r = parseMathLine(a.words);
      return r.ok ? `maths: ${r.latex}` : `maths not understood: ${r.hint}`;
    }
    case 'command':
      return `command: ${a.id}${a.args ? ` ${Object.values(a.args).join(' ')}` : ''}`;
    case 'diagram':
      return `drawing: ${compact(a.op)}`;
    case 'blocked':
      return 'refused';
    case 'sequence':
      return a.actions.map((x) => describeAction(x, lang)).join(' | ');
    case 'spell_letters':
      return `spelling: ${a.letters}`;
    case 'ignored':
      return `ignored: ${a.reason}`;
  }
}

function matches(e: Expect, a: Action, lang: Ctx['lang']): boolean {
  if ('seq' in e) return a.type === 'sequence' && a.actions.length === e.seq.length && e.seq.every((x, i) => matches(x, a.actions[i], lang));
  if ('text' in e) return a.type === 'content_text' && formatSpoken(a.text, lang, { capitalizeFirst: true, science: true }).text === e.text;
  if ('cmd' in e) {
    if (a.type !== 'command' || a.id !== e.cmd) return false;
    return Object.entries(e.args ?? {}).every(([k, v]) => String(a.args?.[k]) === String(v));
  }
  if ('math' in e) {
    if (a.type !== 'content_math') return false;
    const r = parseMathLine(a.words);
    return r.ok && plainLatex(r.latex) === plainLatex(e.math);
  }
  if ('diagram' in e) return a.type === 'diagram' && partial(e.diagram, a.op);
  return a.type === 'blocked';
}

/** One phrase, given the words Chrome heard (the phrase itself when not read aloud). */
export function runPhrase(p: Phrase, heard: string = p.say): Result {
  const ctx = ctxFor(p);
  let action: Action;
  try {
    action = interpret(heard, ctx);
  } catch (e) {
    return { phrase: p, heard, got: `error: ${(e as Error).message}`, want: describeExpect(p.expect), pass: false };
  }
  return { phrase: p, heard, got: describeAction(action, ctx.lang), want: describeExpect(p.expect), pass: matches(p.expect, action, ctx.lang) };
}

export function score(results: Result[]): Score {
  const pct = (a: number, b: number) => (b ? Math.round((a / b) * 1000) / 10 : 0);
  const passed = results.filter((r) => r.pass).length;
  const byArea = AREAS.map((area) => {
    const rs = results.filter((r) => r.phrase.area === area);
    const ok = rs.filter((r) => r.pass).length;
    return { area, passed: ok, total: rs.length, percent: pct(ok, rs.length) };
  }).filter((a) => a.total > 0);
  return { passed, total: results.length, percent: pct(passed, results.length), byArea };
}

/** All 150 phrases, as Chrome would write them. */
export function runAll(): Result[] {
  return PHRASES.map((p) => runPhrase(p));
}

/** Lets the browser draw and answer clicks before going on. */
const afterDrawing = (f: () => void) => void setTimeout(f, 0);

/**
 * The same results a few phrases at a time, starting after the page has been drawn: all 150 at
 * once would hold the page still for a moment on a slow laptop. Returns a function that stops it.
 */
export function runInTurns(done: (r: Result[]) => void, o: { later?: (f: () => void) => void; budgetMs?: number } = {}): () => void {
  const later = o.later ?? afterDrawing;
  const budget = o.budgetMs ?? 12;
  const out: Result[] = [];
  let stopped = false;
  const turn = () => {
    if (stopped) return;
    const from = performance.now();
    do out.push(runPhrase(PHRASES[out.length]));
    while (out.length < PHRASES.length && performance.now() - from < budget);
    if (out.length < PHRASES.length) later(turn);
    else done(out);
  };
  later(turn);
  return () => void (stopped = true);
}
