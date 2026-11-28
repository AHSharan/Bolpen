import type { Answer, Paragraph, Sentence } from '@shared/answers';
import { sameWord } from '../interpreter/fuzzy';
import { formatSpoken } from '../interpreter/text';
import { newId, splitSentences } from './editor';

// Editing anywhere in a text answer, the way Dragon, macOS Voice Control and Windows
// Voice Access do it: find a phrase, move a cursor before/after it, insert, delete,
// replace. Pure functions: they return a new Answer and never change their input.

/** A position inside one sentence (offset in characters). */
export interface TextPos {
  sentenceId: string;
  offset: number;
}

/** A range inside one sentence. */
export interface TextRange {
  sentenceId: string;
  start: number;
  end: number;
}

const TERMINAL = /[.?!।]["”)]*$/;
const clone = <T>(v: T): T => structuredClone(v);

/** Comparison form of a word: no punctuation, lower case, Devanagari variants evened out. */
export function wordKey(w: string): string {
  return w
    .normalize('NFC')
    .toLowerCase()
    .replace(/[.,?!।;:“”"()'’‘]/g, '')
    .replace(/़/g, '')
    .replace(/ँ/g, 'ं');
}

/** Every sentence of every text block, in reading order. */
export function allSentences(a: Answer): Sentence[] {
  const out: Sentence[] = [];
  for (const b of a.blocks) if (b.kind === 'text') for (const p of b.paragraphs) out.push(...p.sentences);
  return out;
}

function locate(a: Answer, sentenceId: string): { para: Paragraph; index: number; s: Sentence } | null {
  for (const b of a.blocks) {
    if (b.kind !== 'text') continue;
    for (const para of b.paragraphs) {
      const index = para.sentences.findIndex((s) => s.id === sentenceId);
      if (index >= 0) return { para, index, s: para.sentences[index] };
    }
  }
  return null;
}

export function sentenceExists(a: Answer, id: string): boolean {
  return !!locate(a, id);
}

interface Span {
  key: string;
  start: number; // start of the word itself (after any opening quote or bracket)
  end: number; // end of the word itself (before trailing punctuation)
}

function spans(text: string): Span[] {
  const out: Span[] = [];
  for (const m of text.matchAll(/\S+/g)) {
    const tok = m[0];
    const lead = tok.match(/^[“"(‘']*/)![0].length;
    const trail = tok.match(/[.,?!।;:”")’']*$/)![0].length;
    if (tok.length - lead - trail <= 0) continue;
    out.push({ key: wordKey(tok), start: m.index! + lead, end: m.index! + tok.length - trail });
  }
  return out;
}

/**
 * Every place the phrase occurs, as whole words, in reading order.
 * Exact matches first; if there are none, a one-letter slip in longer words is allowed.
 */
export function findPhrase(a: Answer, phrase: string): TextRange[] {
  const target = phrase.split(/\s+/).map(wordKey).filter(Boolean);
  if (!target.length) return [];
  for (const eq of [(x: string, y: string) => x === y, sameWord]) {
    const out: TextRange[] = [];
    for (const s of allSentences(a)) {
      const sp = spans(s.text);
      for (let i = 0; i + target.length <= sp.length; i++) {
        if (target.every((t, k) => eq(sp[i + k].key, t))) out.push({ sentenceId: s.id, start: sp[i].start, end: sp[i + target.length - 1].end });
      }
    }
    if (out.length) return out;
  }
  return [];
}

/** The text a range covers. */
export function rangeText(a: Answer, r: TextRange): string {
  const loc = locate(a, r.sentenceId);
  return loc ? loc.s.text.slice(r.start, r.end) : '';
}

/** Sentence number n (1-based, across the whole answer). */
export function sentenceAt(a: Answer, n: number): Sentence | null {
  return allSentences(a)[n - 1] ?? null;
}

/** Should text written at this position start with a capital? */
export function capitalAt(a: Answer, pos: TextPos): boolean {
  const loc = locate(a, pos.sentenceId);
  if (!loc) return false;
  const before = loc.s.text.slice(0, pos.offset).trimEnd();
  return !before || TERMINAL.test(before);
}

/** If a sentence now holds several sentences ("… blue. It …"), split it, keeping audio links. */
function resplit(loc: { para: Paragraph; index: number; s: Sentence }, cursorAt: number | null): TextPos | null {
  const s = loc.s;
  const pieces = splitSentences(s.text.replace(/\s+/g, ' ').trim());
  if (pieces.length <= 1) {
    s.text = s.text.replace(/\s+/g, ' ').trim();
    s.open = !TERMINAL.test(s.text);
    return cursorAt === null ? null : { sentenceId: s.id, offset: Math.min(cursorAt, s.text.length) };
  }
  const made: Sentence[] = pieces.map((t, k) => ({
    ...clone(s),
    id: k === 0 ? s.id : newId('s'),
    text: t,
    open: !TERMINAL.test(t),
    uncertain: s.uncertain.filter((w) => t.toLowerCase().includes(w.toLowerCase())),
  }));
  loc.para.sentences.splice(loc.index, 1, ...made);
  if (cursorAt === null) return null;
  let rest = cursorAt;
  for (const m of made) {
    if (rest <= m.text.length) return { sentenceId: m.id, offset: rest };
    rest -= m.text.length + 1;
  }
  const last = made[made.length - 1];
  return { sentenceId: last.id, offset: last.text.length };
}

/** Inserts already-formatted text at a position. Returns the cursor just after it. */
export function insertAt(a0: Answer, pos: TextPos, text: string, utteranceIds: string[]): { answer: Answer; cursor: TextPos } | null {
  const a = clone(a0);
  const loc = locate(a, pos.sentenceId);
  if (!loc) return null;
  const s = loc.s;
  const before = s.text.slice(0, pos.offset);
  const after = s.text.slice(pos.offset);
  const isPunct = /^[,.?!।;:”)]/.test(text);
  const spaceBefore = before && !/\s$/.test(before) && !isPunct ? ' ' : '';
  const spaceAfter = after && !/^\s/.test(after) && !/^[,.?!।;:”)]/.test(after) ? ' ' : '';
  s.text = before + spaceBefore + text + spaceAfter + after;
  s.utteranceIds = [...new Set([...s.utteranceIds, ...utteranceIds])];
  const cursorAt = before.length + spaceBefore.length + text.length;
  const cursor = resplit(loc, cursorAt)!;
  return { answer: a, cursor };
}

/** Deletes a range (and one neighbouring space). Removes the sentence if nothing is left. */
export function deleteRange(a0: Answer, r: TextRange): { answer: Answer; cursor: TextPos | null; removed: string } | null {
  const a = clone(a0);
  const loc = locate(a, r.sentenceId);
  if (!loc) return null;
  const s = loc.s;
  const removed = s.text.slice(r.start, r.end);
  let start = r.start;
  let end = r.end;
  if (start > 0 && s.text[start - 1] === ' ') start--;
  else if (s.text[end] === ' ') end++;
  s.text = s.text.slice(0, start) + s.text.slice(end);
  if (!s.text.replace(/[\s.,?!।;:“”"()]/g, '')) {
    loc.para.sentences.splice(loc.index, 1);
    return { answer: a, cursor: null, removed };
  }
  // A sentence that lost its first word still starts with a capital.
  if (start === 0 && /^[a-z]/.test(s.text) && /^[A-Z]/.test(removed)) s.text = s.text[0].toUpperCase() + s.text.slice(1);
  s.text = s.text.replace(/\s+([,.?!।;:])/g, '$1').replace(/[,;:]([.?!।])/g, '$1');
  s.open = !TERMINAL.test(s.text);
  s.uncertain = s.uncertain.filter((w) => wordKey(w) !== wordKey(removed));
  return { answer: a, cursor: { sentenceId: s.id, offset: Math.min(start, s.text.length) }, removed };
}

/** Replaces a range with new (already formatted) text. */
export function replaceRange(a0: Answer, r: TextRange, text: string, utteranceIds: string[] = []): { answer: Answer; cursor: TextPos; removed: string } | null {
  const a = clone(a0);
  const loc = locate(a, r.sentenceId);
  if (!loc) return null;
  const s = loc.s;
  const removed = s.text.slice(r.start, r.end);
  const keepCap = /^\p{Lu}/u.test(removed) && /^\p{Ll}/u.test(text) && (r.start === 0 || TERMINAL.test(s.text.slice(0, r.start).trimEnd()));
  const piece = keepCap ? text[0].toUpperCase() + text.slice(1) : text;
  s.text = s.text.slice(0, r.start) + piece + s.text.slice(r.end);
  s.uncertain = s.uncertain.filter((w) => wordKey(w) !== wordKey(removed));
  s.utteranceIds = [...new Set([...s.utteranceIds, ...utteranceIds])];
  const cursor = resplit(loc, r.start + piece.length)!;
  return { answer: a, cursor, removed };
}

/** "comma", "full stop" said on their own: the punctuation mark, or null if it is not only punctuation. */
export function punctuationOnly(raw: string, lang: 'en' | 'hi'): string | null {
  const probe = formatSpoken(`x ${raw}`, lang, { capitalizeFirst: false }).text;
  if (!probe.startsWith('x')) return null;
  const rest = probe.slice(1).trim();
  return rest && /^[.,?!।;:”)(“\-–\s]+$/.test(rest) ? rest.replace(/\s+/g, '') : null;
}

/** Puts a punctuation mark at a position (or the end), replacing a mark that is already there. */
export function punctuateAt(a0: Answer, pos: TextPos, mark: string): { answer: Answer; cursor: TextPos } | null {
  const a = clone(a0);
  const loc = locate(a, pos.sentenceId);
  if (!loc) return null;
  const s = loc.s;
  let before = s.text.slice(0, pos.offset).replace(/\s+$/, '');
  const after = s.text.slice(pos.offset).replace(/^\s+/, '');
  if (/[.,?!।;:]$/.test(before) && /^[.,?!।;:]/.test(mark)) before = before.slice(0, -1);
  s.text = before + mark + (after ? ` ${after}` : '');
  const cursorAt = before.length + mark.length;
  const cursor = resplit(loc, cursorAt)!;
  return { answer: a, cursor };
}

/** The end of the last sentence, used when no cursor is set. */
export function endPos(a: Answer): TextPos | null {
  const all = allSentences(a);
  const last = all[all.length - 1];
  return last ? { sentenceId: last.id, offset: last.text.length } : null;
}

export function startPos(a: Answer): TextPos | null {
  const first = allSentences(a)[0];
  return first ? { sentenceId: first.id, offset: 0 } : null;
}
