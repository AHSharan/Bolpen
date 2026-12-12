import type { QuestionMode } from '@shared/paper';
import { describeScene } from '../interpreter/diagram/scene-ops';
import type { Answer, Block, DiagramBlock, MathBlock, MathLine, Paragraph, Sentence, TextBlock } from '@shared/answers';
import { emptyScene, Scene } from '@shared/scene';

// Pure operations on one answer. Every function returns a new Answer and never mutates its input.

let seq = 0;
export function newId(prefix: string): string {
  seq = (seq + 1) % 1_000_000;
  return `${prefix}${Date.now().toString(36)}${seq.toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;
}

export function emptyAnswer(questionId: string): Answer {
  return { questionId, blocks: [] };
}

const clone = <T>(v: T): T => structuredClone(v);
const TERMINAL = /[.?!।]["”)]*$/;

function lastBlock<K extends Block['kind']>(a: Answer, kind: K): Extract<Block, { kind: K }> | undefined {
  const b = a.blocks[a.blocks.length - 1];
  return b && b.kind === kind ? (b as Extract<Block, { kind: K }>) : undefined;
}

function ensureText(a: Answer): TextBlock {
  let tb = lastBlock(a, 'text');
  if (!tb) {
    tb = { kind: 'text', id: newId('t'), paragraphs: [{ id: newId('p'), sentences: [] }] };
    a.blocks.push(tb);
  }
  if (!tb.paragraphs.length) tb.paragraphs.push({ id: newId('p'), sentences: [] });
  return tb;
}

/** "is blue. It scatters" -> ["is blue.", "It scatters"] */
export function splitSentences(text: string): string[] {
  const out: string[] = [];
  let cur = '';
  const parts = text.split(' ');
  for (const w of parts) {
    cur = cur ? `${cur} ${w}` : w;
    if (TERMINAL.test(w)) {
      out.push(cur);
      cur = '';
    }
  }
  if (cur) out.push(cur);
  return out;
}

function joinText(a: string, b: string): string {
  if (!a) return b;
  if (a.endsWith('-') || /^[,.?!।:;”)]/.test(b)) return a + b;
  return `${a} ${b}`;
}

/** Should the next dictated text start with a capital? */
export function atSentenceStart(a: Answer): boolean {
  const tb = lastBlock(a, 'text');
  if (!tb) return true;
  const para = tb.paragraphs[tb.paragraphs.length - 1];
  const last = para?.sentences[para.sentences.length - 1];
  return !last || !last.open;
}

export interface AppendMeta {
  utteranceIds: string[];
  uncertain?: string[];
  spelled?: boolean;
}

export function appendText(a0: Answer, text: string, meta: AppendMeta): { answer: Answer; sentenceIds: string[] } {
  const a = clone(a0);
  const tb = ensureText(a);
  const para = tb.paragraphs[tb.paragraphs.length - 1];
  const ids: string[] = [];
  for (const piece of splitSentences(text.trim())) {
    const last = para.sentences[para.sentences.length - 1];
    const uncertain = (meta.uncertain ?? []).filter((w) => piece.toLowerCase().includes(w.toLowerCase()));
    if (last && last.open) {
      last.text = joinText(last.text, piece);
      last.utteranceIds = [...new Set([...last.utteranceIds, ...meta.utteranceIds])];
      last.uncertain = [...new Set([...last.uncertain, ...uncertain])];
      last.open = !TERMINAL.test(last.text);
      if (meta.spelled) last.spelled = true;
      ids.push(last.id);
    } else {
      const s: Sentence = { id: newId('s'), text: piece, utteranceIds: [...meta.utteranceIds], uncertain, open: !TERMINAL.test(piece) };
      if (meta.spelled) s.spelled = true;
      para.sentences.push(s);
      ids.push(s.id);
    }
  }
  return { answer: a, sentenceIds: ids };
}

/** Removes empty trailing paragraphs and blocks so "last" always means the last visible thing. */
function tidy(a: Answer) {
  for (;;) {
    const b = a.blocks[a.blocks.length - 1];
    if (!b) return;
    if (b.kind === 'text') {
      while (b.paragraphs.length > 1 && b.paragraphs[b.paragraphs.length - 1].sentences.length === 0) b.paragraphs.pop();
      if (b.paragraphs.every((p) => p.sentences.length === 0)) {
        a.blocks.pop();
        continue;
      }
    } else if (b.kind === 'math' && b.lines.length === 0) {
      a.blocks.pop();
      continue;
    }
    return;
  }
}

function lastSentenceRef(a: Answer): { para: Paragraph; index: number } | null {
  const tb = lastBlock(a, 'text');
  if (!tb) return null;
  for (let p = tb.paragraphs.length - 1; p >= 0; p--) {
    const para = tb.paragraphs[p];
    if (para.sentences.length) return { para, index: para.sentences.length - 1 };
  }
  return null;
}

export function lastSentenceText(a: Answer): string | null {
  const ref = lastSentenceRef(a);
  return ref ? ref.para.sentences[ref.index].text : null;
}

export function deleteLastSentence(a0: Answer): { answer: Answer; removed: string | null } {
  const a = clone(a0);
  tidy(a);
  const ref = lastSentenceRef(a);
  if (!ref) return { answer: a0, removed: null };
  const [s] = ref.para.sentences.splice(ref.index, 1);
  tidy(a);
  return { answer: a, removed: s.text };
}

export function deleteLastWord(a0: Answer): { answer: Answer; removed: string | null } {
  const a = clone(a0);
  tidy(a);
  const ref = lastSentenceRef(a);
  if (!ref) return { answer: a0, removed: null };
  const s = ref.para.sentences[ref.index];
  const words = s.text.split(' ');
  const removed = words.pop() ?? '';
  if (!words.length) ref.para.sentences.splice(ref.index, 1);
  else {
    s.text = words.join(' ');
    s.open = !TERMINAL.test(s.text);
  }
  tidy(a);
  return { answer: a, removed };
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Replaces the most recent whole-word occurrence of `from`. */
export function replaceLast(a0: Answer, from: string, to: string): { answer: Answer; found: boolean } {
  const a = clone(a0);
  const re = new RegExp(`(?<=^|[\\s“(])${escapeRe(from.trim())}(?=$|[\\s.,?!।;:”)])`, 'giu');
  for (let b = a.blocks.length - 1; b >= 0; b--) {
    const block = a.blocks[b];
    if (block.kind !== 'text') continue;
    for (let p = block.paragraphs.length - 1; p >= 0; p--) {
      const sentences = block.paragraphs[p].sentences;
      for (let i = sentences.length - 1; i >= 0; i--) {
        const s = sentences[i];
        const matches = [...s.text.matchAll(re)];
        if (!matches.length) continue;
        const m = matches[matches.length - 1];
        const original = m[0];
        // Keep a capital letter if the replaced word started the sentence.
        const replacement = /^\p{Lu}/u.test(original) && !/^\p{Lu}/u.test(to) ? to.charAt(0).toUpperCase() + to.slice(1) : to;
        s.text = s.text.slice(0, m.index) + replacement + s.text.slice(m.index! + original.length);
        s.uncertain = s.uncertain.filter((w) => w.toLowerCase() !== from.trim().toLowerCase());
        return { answer: a, found: true };
      }
    }
  }
  return { answer: a0, found: false };
}

/** A numbered point: a new paragraph shown as "n." (the next number when none is said). */
export function newPoint(a0: Answer, n?: number): { answer: Answer; n: number } {
  const a = clone(a0);
  const tb = ensureText(a);
  const prev = [...tb.paragraphs].reverse().find((p) => p.point);
  const num = n ?? (prev?.point ?? 0) + 1;
  const last = tb.paragraphs[tb.paragraphs.length - 1];
  if (last.sentences.length) tb.paragraphs.push({ id: newId('p'), sentences: [], point: num });
  else last.point = num;
  return { answer: a, n: num };
}

export function newParagraph(a0: Answer, line = false): Answer {
  const a = clone(a0);
  const tb = lastBlock(a, 'text');
  if (!tb) return a0;
  const last = tb.paragraphs[tb.paragraphs.length - 1];
  if (!last.sentences.length) return a0;
  const p: Paragraph = { id: newId('p'), sentences: [] };
  if (line) p.line = true;
  tb.paragraphs.push(p);
  return a;
}

export function clearAnswer(a0: Answer): Answer {
  return { questionId: a0.questionId, blocks: [] };
}

/** Marks a word as checked (no longer uncertain) in every sentence. */
export function markChecked(a0: Answer, word: string): Answer {
  const a = clone(a0);
  for (const b of a.blocks) if (b.kind === 'text') for (const p of b.paragraphs) for (const s of p.sentences) s.uncertain = s.uncertain.filter((w) => w !== word);
  return a;
}

export function uncertainList(a: Answer): { sentenceId: string; word: string; sentence: string }[] {
  const out: { sentenceId: string; word: string; sentence: string }[] = [];
  for (const b of a.blocks) if (b.kind === 'text') for (const p of b.paragraphs) for (const s of p.sentences) for (const w of s.uncertain) out.push({ sentenceId: s.id, word: w, sentence: s.text });
  return out;
}

// ---------- maths ----------

function ensureMath(a: Answer): MathBlock {
  let mb = lastBlock(a, 'math');
  if (!mb) {
    mb = { kind: 'math', id: newId('m'), lines: [] };
    a.blocks.push(mb);
  }
  return mb;
}

/** Adds a new maths line, or replaces the current (last) line when the student keeps talking. */
export function setMathLine(a0: Answer, line: MathLine, newLine: boolean): Answer {
  const a = clone(a0);
  const mb = ensureMath(a);
  if (newLine || !mb.lines.length) mb.lines.push(line);
  else mb.lines[mb.lines.length - 1] = line;
  delete mb.newLineNext;
  return a;
}

/** "next step": the next maths utterance starts a new line. Lives in the answer so undo restores it. */
/** Replaces one line of working (by id), wherever it is; "next step" stays as it was. */
export function replaceMathLine(a0: Answer, line: MathLine): Answer {
  const a = clone(a0);
  const mb = lastBlock(a, 'math');
  const i = mb ? mb.lines.findIndex((l) => l.id === line.id) : -1;
  if (!mb || i < 0) return a0;
  mb.lines[i] = line;
  return a;
}

/** Every line of working in the answer's maths block. */
export function mathLines(a: Answer): MathLine[] {
  return lastBlock(a, 'math')?.lines ?? [];
}

export function markNextMathLine(a0: Answer): Answer {
  const mb = lastBlock(a0, 'math');
  if (!mb || !mb.lines.length) return a0;
  const a = clone(a0);
  lastBlock(a, 'math')!.newLineNext = true;
  return a;
}

export function wantsNewMathLine(a: Answer): boolean {
  const mb = lastBlock(a, 'math');
  return !mb || !mb.lines.length || !!mb.newLineNext;
}

export function lastMathLine(a: Answer): MathLine | null {
  const mb = lastBlock(a, 'math');
  return mb?.lines[mb.lines.length - 1] ?? null;
}

export function deleteLastMathLine(a0: Answer): { answer: Answer; removed: MathLine | null } {
  const a = clone(a0);
  const mb = lastBlock(a, 'math');
  if (!mb || !mb.lines.length) return { answer: a0, removed: null };
  const removed = mb.lines.pop()!;
  tidy(a);
  return { answer: a, removed };
}

// ---------- diagram ----------

/** The diagram being drawn: an answer has one, rough work can have several ("next diagram"). */
export function diagramBlock(a: Answer): DiagramBlock | undefined {
  return a.blocks.findLast((b): b is DiagramBlock => b.kind === 'diagram');
}

export function setScene(a0: Answer, scene: Scene, step?: { utteranceId: string; explanation: string }): Answer {
  const a = clone(a0);
  let db = diagramBlock(a);
  if (!db) {
    db = { kind: 'diagram', id: newId('d'), scene: emptyScene(), steps: [] };
    a.blocks.push(db);
  }
  db.scene = clone(scene);
  if (step) db.steps.push(step);
  return a;
}

// ---------- reading ----------

export function isAnswered(a: Answer | undefined): boolean {
  if (!a) return false;
  if (a.choice || a.choices?.length || /\d/.test(a.number ?? '')) return true;
  return a.blocks.some((b) =>
    b.kind === 'text' ? b.paragraphs.some((p) => p.sentences.some((s) => s.text.trim())) : b.kind === 'math' ? b.lines.length > 0 : b.scene.items.length > 0,
  );
}

/**
 * Whether a question has an answer. On multiple choice, multiple select and numerical answer
 * questions only the tick or the number counts: what is said there is rough work, and must never
 * make an unanswered question look answered in the palette or before submitting.
 */
export function hasAnswer(q: { mode: QuestionMode }, a: Answer | undefined): boolean {
  if (!a) return false;
  if (q.mode === 'mcq') return !!a.choice;
  if (q.mode === 'msq') return !!a.choices?.length;
  if (q.mode === 'nat') return /\d/.test(a.number ?? '');
  return isAnswered(a);
}

/** Plain text of the answer for reading aloud. */
export function answerToSpeech(a: Answer): string {
  const parts: string[] = [];
  for (const b of a.blocks) {
    if (b.kind === 'text') parts.push(b.paragraphs.map((p) => `${p.point ? `Point ${p.point}. ` : ''}${p.sentences.map((s) => s.text).join(' ')}`).join(' '));
    else if (b.kind === 'math') parts.push(b.lines.map((l) => (l.ok ? l.spoken : l.words)).join('. '));
    else if (b.scene.items.length) parts.push(describeScene(b.scene));
  }
  return parts.join(' ').trim();
}
