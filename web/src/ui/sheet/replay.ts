import { roughKey, type Answer, type Answers, type MathLine, type TextBlock } from '@shared/answers';
import type { BolpenEvent } from '@shared/events';
import { LANGS, type Lang } from '@shared/langs';
import type { Paper, Question } from '@shared/paper';
import { emptyScene } from '@shared/scene';
import type { DiagramOp } from '../../interpreter/diagram/ops';
import { applyOp } from '../../interpreter/diagram/scene-ops';
import { parseMathLine } from '../../interpreter/math';
import { formatSpoken } from '../../interpreter/text';
import {
  appendText,
  atSentenceStart,
  clearAnswer,
  deleteLastMathLine,
  deleteLastSentence,
  deleteLastWord,
  diagramBlock,
  emptyAnswer,
  lastMathLine,
  markChecked,
  markNextMathLine,
  mathLines,
  newId,
  newParagraph,
  newPoint,
  replaceLast,
  replaceMathLine,
  setMathLine,
  setScene,
  splitSentences,
} from '../../state/editor';
import { pauseFullStop } from '../../state/pause-stop';
import {
  allSentences,
  deleteRange,
  deleteSentences,
  endPos,
  findPhrase,
  insertAt,
  nearestHit,
  numberList,
  punctuateAt,
  rangeText,
  replaceRange,
  sentenceAt,
  sentenceRange,
  startPos,
  wordsNear,
  type TextPos,
  type TextRange,
} from '../../state/textedit';

// The exam replay: every answer rebuilt from the signed event log, step by step. It only reads
// the log. Each logged change is applied again with the editor's own functions, and undo and redo
// keep their own stacks, the way the exam screen does. Edits at a cursor are placed again from the
// words they name, so a step can differ from the exam where those words were ambiguous: the final
// state is compared with the signed answers, and the sheet says where they differ.

/** One step of the replay: something the student said or typed, or a change made another way. */
export interface ReplayStep {
  /** The first event of the step (its place in the hash chain). */
  seq: number;
  ts: string;
  /** The answer the step was about (a question, or its rough work), or null. */
  questionId: string | null;
  /** The words heard (or typed), when the step began with an utterance. */
  said?: string;
  typed?: boolean;
  utteranceId?: string;
  /** Fingerprint of the student's recorded voice for this utterance, when there is one. */
  audioSha256?: string;
  /** What happened, in plain words, in order. */
  did: string[];
  /** An answer changed at this step. */
  changed: boolean;
  /** The sentence written or changed last at this step, to mark it. */
  freshId: string | null;
  /** Every answer as it stood after this step. */
  answers: Answers;
}

interface State {
  answers: Answers;
  undo: Record<string, Answer[]>;
  redo: Record<string, Answer[]>;
  /** Where dictation goes in the answer `at` (null: at the end), and what "that" means. */
  at: string | null;
  cursor: TextPos | null;
  selection: TextRange | null;
  lang: Lang;
}

const str = (v: unknown) => (typeof v === 'string' ? v : v == null ? '' : String(v));
const quote = (v: unknown) => `“${str(v)}”`;
const PUNCT = /^[.,?!।;:”)(“\-–]+$/;

/** The printed question for an answer key ("Q3~rough" is Q3's rough work). */
function questionFor(paper: Paper, key: string): Question | undefined {
  return paper.questions.find((q) => q.id === key || roughKey(q.id) === key);
}

/** "Q3", "Q3 rough work", or a notebook's "Page 2". */
export function answerLabel(paper: Paper, key: string, notebook = false): string {
  const q = questionFor(paper, key);
  if (!q) return key;
  const name = notebook ? `Page ${q.number}` : `Q${q.number}`;
  return key === q.id ? name : `${name} rough work`;
}

/** A line of working rebuilt from its words. The logged LaTeX wins (calibration is not in the record). */
function mathLine(id: string, words: string, utteranceIds: string[], logged?: { latex?: unknown; ok?: unknown }): MathLine {
  const r = parseMathLine(words);
  const line: MathLine = { id, words, latex: r.ok ? r.latex : '', spoken: r.ok ? r.spoken : '', utteranceIds, ok: r.ok };
  if (r.ok && r.parts) line.parts = r.parts;
  if (logged && typeof logged.latex === 'string' && typeof logged.ok === 'boolean' && (logged.latex !== line.latex || logged.ok !== line.ok)) {
    line.latex = logged.latex;
    line.ok = logged.ok;
    delete line.parts;
  }
  return line;
}

/** The match a logged edit meant: as the exam picks it (next to the cursor), else the last one. */
function target(a: Answer, phrase: string, cursor: TextPos | null, sentence?: number): TextRange | null {
  let hits = findPhrase(a, phrase);
  if (sentence) {
    const id = allSentences(a)[sentence - 1]?.id;
    hits = hits.filter((h) => h.sentenceId === id);
  }
  if (!hits.length) return null;
  return nearestHit(a, hits, cursor) ?? hits[hits.length - 1];
}

/** The same keyboard edit as the exam's: the last text block replaced by the typed lines. */
function keyboardEdit(answer: Answer, after: string): Answer {
  const block = [...answer.blocks].reverse().find((b): b is TextBlock => b.kind === 'text');
  const old = new Map(block?.paragraphs.flatMap((p) => p.sentences.map((s) => [s.text, s] as const)) ?? []);
  const paragraphs = after
    .split('\n')
    .filter((l) => l.trim())
    .map((line) => ({
      id: newId('p'),
      sentences: splitSentences(line.trim()).map((t) => old.get(t) ?? { id: newId('s'), text: t, utteranceIds: [], uncertain: [], open: !/[.?!।]["”)]*$/.test(t) }),
    }));
  const nb: TextBlock = { kind: 'text', id: block?.id ?? newId('t'), paragraphs };
  return { ...answer, blocks: block ? answer.blocks.map((b) => (b === block ? nb : b)) : [...answer.blocks, nb] };
}

/** The sentence that is new or changed from one answer to the next (the last one), if any. */
function changedSentence(before: Answer | undefined, after: Answer): string | null {
  const was = new Map((before ? allSentences(before) : []).map((s) => [s.id, s.text]));
  const now = allSentences(after).filter((s) => was.get(s.id) !== s.text);
  return now.length ? now[now.length - 1].id : null;
}

const MODE_NAME: Record<string, string> = { text: 'writing', maths: 'maths', diagram: 'drawing' };

/**
 * Rebuilds the answers from the event log. Returns the start (every answer empty) and one step for
 * each utterance or typed line, with the changes it made; a change made without speaking (a
 * keyboard edit, a full stop after a pause, the Undo button, a keypad number) is a step of its own.
 */
export function buildReplay(paper: Paper, events: BolpenEvent[], notebook = false): ReplayStep[] {
  const st: State = {
    answers: Object.fromEntries(paper.questions.map((q) => [q.id, emptyAnswer(q.id)])),
    undo: {},
    redo: {},
    at: null,
    cursor: null,
    selection: null,
    lang: paper.questions[0]?.lang ?? 'en',
  };
  const said = new Map<string, string>();
  const label = (key: string) => answerLabel(paper, key, notebook);

  const get = (key: string) => st.answers[key] ?? emptyAnswer(key);

  /** As the exam's validate(): the cursor and selection stay inside text that still exists. */
  function validate() {
    const a = st.at ? st.answers[st.at] : undefined;
    if (!a) {
      st.cursor = st.selection = null;
      return;
    }
    const c = st.cursor;
    if (c) {
      const s = allSentences(a).find((x) => x.id === c.sentenceId);
      st.cursor = s ? { sentenceId: s.id, offset: Math.min(c.offset, s.text.length) } : null;
    }
    const sel = st.selection;
    if (sel) {
      const s = allSentences(a).find((x) => x.id === sel.sentenceId);
      st.selection = s && sel.end <= s.text.length ? sel : null;
    }
  }

  // As the exam's setAnswer, undo and redo.
  function set(key: string, next: Answer) {
    st.undo[key] = [...(st.undo[key] ?? []), get(key)].slice(-200);
    st.redo[key] = [];
    st.answers = { ...st.answers, [key]: next };
    validate();
  }
  function undo(key: string): boolean {
    const stack = st.undo[key] ?? [];
    if (!stack.length) return false;
    st.redo[key] = [...(st.redo[key] ?? []), get(key)];
    st.answers = { ...st.answers, [key]: stack[stack.length - 1] };
    st.undo[key] = stack.slice(0, -1);
    validate();
    return true;
  }
  function redo(key: string): boolean {
    const stack = st.redo[key] ?? [];
    if (!stack.length) return false;
    st.undo[key] = [...(st.undo[key] ?? []), get(key)];
    st.answers = { ...st.answers, [key]: stack[stack.length - 1] };
    st.redo[key] = stack.slice(0, -1);
    validate();
    return true;
  }

  /** Text spoken inside a command ("replace X with Y"), formatted as the exam formats it. */
  function format(text: string, key: string): string {
    return formatSpoken(text, st.lang, { capitalizeFirst: false, keepCase: questionFor(paper, key)?.vocab ?? [], keepFirstCase: true, science: true }).text;
  }

  /** Applies one event; returns what it did in plain words, or null when it is not worth a line. */
  function apply(e: BolpenEvent): string | null {
    const d = e.data ?? {};
    const key = e.questionId;
    if (e.type === 'utterance' || e.type === 'typed_input') {
      if (e.utteranceId) said.set(e.utteranceId, str(d.transcript));
      return null;
    }
    if (e.type === 'language_switch' && str(d.lang) in LANGS) {
      st.lang = d.lang as Lang;
      return `Language: ${LANGS[st.lang].name}`;
    }
    if (e.type === 'mode_switch') return `Switched to ${MODE_NAME[str(d.mode)] ?? str(d.mode)} mode`;
    if (e.type === 'blocked_request') return 'Refused: Bolpen does not give answers';
    if (e.type === 'submit') return d.endedBy === 'invigilator' ? 'The invigilator ended the exam' : d.endedBy === 'closed' ? 'Handed in when the exam was closed on this computer' : d.auto ? 'Submitted automatically (time up)' : 'Submitted';
    if (!key) return null;
    // A new question or area: the cursor and the selection belong to the answer they were made in.
    if (st.at !== key) {
      st.at = key;
      st.cursor = st.selection = null;
    }
    const a = get(key);
    const uids = e.utteranceId ? [e.utteranceId] : [];

    switch (e.type) {
      case 'content_append': {
        const text = str(d.text);
        // Checking words logs the replacement as an edit too ("check_spell"): applied there.
        if (d.replaces) return null;
        if (d.spelled) {
          const r = appendText(a, atSentenceStart(a) ? text.charAt(0).toUpperCase() + text.slice(1) : text, { utteranceIds: uids, spelled: true });
          set(key, r.answer);
          return `Spelled ${quote(text)}`;
        }
        const ids = Array.isArray(d.utteranceIds) ? (d.utteranceIds as string[]) : uids;
        const uncertain = Array.isArray(d.uncertain) ? (d.uncertain as string[]) : [];
        const pos = d.at === 'cursor' && st.cursor ? st.cursor : null;
        const punct = PUNCT.test(text) && !('sentenceIds' in d);
        if (pos) {
          const r = punct ? punctuateAt(a, pos, text) : insertAt(a, pos, text, ids);
          if (!r) return null;
          set(key, r.answer);
          st.cursor = r.cursor;
          return `Wrote ${quote(text)} at the cursor`;
        }
        if (punct) {
          const end = endPos(a);
          const r = end && punctuateAt(a, end, text);
          if (!r) return null;
          set(key, r.answer);
          return `Wrote ${quote(text)}`;
        }
        set(key, appendText(a, text, { utteranceIds: ids, uncertain }).answer);
        return `Wrote ${quote(text)}`;
      }

      case 'auto_full_stop': {
        const lang = (str(d.lang) in LANGS ? str(d.lang) : st.lang) as Lang;
        const r = pauseFullStop(a, lang);
        const end = endPos(a);
        const next = r?.answer ?? (end ? punctuateAt(a, end, str(d.mark) || '.')?.answer : null);
        if (!next) return null;
        set(key, next);
        return `Full stop ${quote(d.mark)} added after a pause (not said)`;
      }

      case 'math_append': {
        const words = str(d.line);
        const last = lastMathLine(a);
        const newLine = d.newLine !== false;
        const id = str(d.lineId) || newId('ml');
        const line = mathLine(id, words, newLine || !last ? uids : [...last.utteranceIds, ...uids], d);
        set(key, setMathLine(a, line, newLine));
        return `Maths: ${quote(words)}${line.ok ? '' : ' (not read as maths)'}`;
      }

      case 'diagram_op': {
        const op = d.op as DiagramOp | { op: 'clear' } | undefined;
        if (!d.ok || !op) return d.error ? `Nothing drawn: ${str(d.error)}` : null;
        const outline = questionFor(paper, key)?.outline;
        if (op.op === 'clear') {
          set(key, setScene(a, emptyScene(outline), { utteranceId: e.utteranceId ?? '', explanation: 'Cleared the diagram' }));
          return 'Cleared the diagram';
        }
        const r = applyOp(diagramBlock(a)?.scene ?? emptyScene(outline), op as DiagramOp);
        if (!r.ok) return null;
        const heard = e.utteranceId ? said.get(e.utteranceId) : undefined;
        set(key, setScene(a, r.scene, { utteranceId: e.utteranceId ?? '', explanation: heard ? `Heard "${heard}"` : 'Drawn' }));
        return 'Drew on the diagram';
      }

      case 'keyboard_edit':
        set(key, keyboardEdit(a, str(d.after)));
        return 'Edited with the keyboard';

      case 'edit':
        return edit(key, a, d, uids);

      case 'command':
        return command(key, a, d);
    }
    return null;
  }

  function edit(key: string, a: Answer, d: Record<string, unknown>, uids: string[]): string | null {
    const op = str(d.op);
    switch (op) {
      case 'undo':
        if (!undo(key)) return null;
        return d.undid === 'auto_full_stop' ? 'Undid the full stop added after a pause' : 'Undid the last change';
      case 'redo':
        return redo(key) ? 'Redid the change' : null;
      case 'scratch':
        // Just after a pause, the full stop Bolpen added goes too.
        if (d.undid === 'auto_full_stop') undo(key);
        return undo(key) ? 'Scratched what was just said' : null;
      case 'delete_sentence': {
        if (typeof d.n === 'number') {
          const s = d.n === -1 ? allSentences(a).at(-1) : sentenceAt(a, d.n);
          const r = s && deleteRange(a, { sentenceId: s.id, start: 0, end: s.text.length });
          if (!r) return null;
          set(key, r.answer);
        } else {
          const r = deleteLastSentence(a);
          if (r.removed === null) return null;
          set(key, r.answer);
        }
        return `Deleted the sentence ${quote(d.removed)}`;
      }
      case 'delete_sentences': {
        const ns = Array.isArray(d.ns) ? (d.ns as number[]) : [];
        const r = ns.length ? deleteSentences(a, ns) : null;
        if (!r) return null;
        set(key, r.answer);
        return `Deleted sentences ${numberList(ns)}`;
      }
      case 'delete_word': {
        const r = deleteLastWord(a);
        if (r.removed === null) return null;
        set(key, r.answer);
        return `Deleted the word ${quote(d.removed)}`;
      }
      case 'new_paragraph':
      case 'new_line': {
        const next = newParagraph(a, op === 'new_line');
        if (next === a) return null;
        set(key, next);
        return op === 'new_line' ? 'New line' : 'New paragraph';
      }
      case 'new_point': {
        const r = newPoint(a, typeof d.n === 'number' ? d.n : undefined);
        set(key, r.answer);
        return `Point ${r.n}`;
      }
      case 'clear_answer':
        set(key, clearAnswer(a));
        return 'Cleared the whole answer';
      case 'replace': {
        const r = target(a, str(d.from), st.cursor, typeof d.sentence === 'number' ? d.sentence : Number(d.sentence) || undefined);
        const res = r && replaceRange(a, r, format(str(d.to), key), uids);
        if (!res) return null;
        set(key, res.answer);
        return `Replaced ${quote(d.from)} with ${quote(d.to)}`;
      }
      case 'replace_selection':
      case 'correct':
      case 'spell_selection': {
        // "that" is the selection, else the word before the cursor; else the words it replaced.
        let r = st.selection ?? wordsNear(a, st.cursor, 'before', 1);
        if (!r || rangeText(a, r) !== str(d.from)) r = target(a, str(d.from), st.cursor);
        const res = r && replaceRange(a, r, format(str(d.to), key), uids);
        st.selection = null;
        if (!res) return null;
        set(key, res.answer);
        return `Replaced ${quote(d.from)} with ${quote(d.to)}`;
      }
      case 'insert': {
        const r = target(a, str(d.phrase), st.cursor);
        if (!r) return null;
        const text = str(d.text);
        const pos: TextPos = { sentenceId: r.sentenceId, offset: d.where === 'after' ? r.end : r.start };
        const res = /^[.,?!।;:]/.test(text) ? punctuateAt(a, pos, text) : insertAt(a, pos, text, uids);
        if (!res) return null;
        set(key, res.answer);
        return `Inserted ${quote(text)} ${d.where === 'after' ? 'after' : 'before'} ${quote(d.phrase)}`;
      }
      case 'delete_phrase':
      case 'delete_selection': {
        const sel = op === 'delete_selection' && st.selection && rangeText(a, st.selection) === str(d.removed) ? st.selection : null;
        const r = sel ?? target(a, str(d.removed), st.cursor);
        const res = r && deleteRange(a, r);
        st.selection = null;
        if (!res) return null;
        set(key, res.answer);
        return `Deleted ${quote(d.removed)}`;
      }
      case 'delete_near': {
        const r = wordsNear(a, st.cursor, d.dir === 'after' ? 'after' : 'before', Number(d.n) || 1);
        const res = r && deleteRange(a, r);
        if (!res) return null;
        const had = st.cursor;
        set(key, res.answer);
        if (had) st.cursor = res.cursor;
        return `Deleted ${quote(d.removed)}`;
      }
      case 'check_keep':
        set(key, markChecked(a, str(d.word)));
        return `Kept ${quote(d.word)} as heard`;
      case 'check_replace':
      case 'check_spell': {
        const r = replaceLast(a, str(d.from), str(d.to));
        if (!r.found) return null;
        set(key, markChecked(r.answer, str(d.from)));
        return `${op === 'check_spell' ? 'Spelled' : 'Replaced'} ${quote(d.from)} as ${quote(d.to)}`;
      }
      case 'x_or_one':
      case 'replace_math': {
        const line = mathLines(a).find((l) => l.id === d.lineId);
        if (!line) return null;
        if (d.before === d.after) return `Kept ${str(d.chose)}`;
        set(key, replaceMathLine(a, mathLine(line.id, str(d.after), [...line.utteranceIds, ...uids])));
        return op === 'x_or_one' ? `Chose ${str(d.chose)}: ${quote(d.after)}` : `Changed ${quote(d.from)} to ${quote(d.to)}: now ${quote(d.after)}`;
      }
      case 'delete_term': {
        const last = lastMathLine(a);
        if (!last) return null;
        set(key, setMathLine(a, mathLine(last.id, str(d.after), last.utteranceIds), false));
        return `Deleted the last term: now ${quote(d.after)}`;
      }
      case 'delete_math_line': {
        const r = deleteLastMathLine(a);
        if (!r.removed) return null;
        set(key, r.answer);
        return `Deleted the line ${quote(d.removed)}`;
      }
    }
    return null;
  }

  function command(key: string, a: Answer, d: Record<string, unknown>): string | null {
    const c = str(d.command);
    if (d.refused) return null;
    switch (c) {
      case 'choose':
      case 'clear_choice':
      case 'choose_many': {
        const next = { ...a };
        // Multiple select logs what is ticked after; multiple choice the one option.
        if (Array.isArray(d.after)) {
          const after = d.after as string[];
          if (after.length) next.choices = after;
          else delete next.choices;
          set(key, next);
          return after.length ? `Ticked ${after.join(', ')}` : 'Cleared the ticks';
        }
        const option = typeof d.option === 'string' ? d.option : null;
        if (option) next.choice = option;
        else delete next.choice;
        set(key, next);
        return option ? `Ticked option ${option}` : 'Cleared the tick';
      }
      case 'nat_set':
      case 'nat_clear': {
        const next = { ...a };
        const value = str(d.value);
        if (value) next.number = value;
        else delete next.number;
        set(key, next);
        return value ? `Entered ${value}` : 'Cleared the number';
      }
      case 'next_step': {
        const next = markNextMathLine(a);
        if (next !== a) set(key, next);
        return 'Next line of working';
      }
      case 'move': {
        const where = str(d.where);
        if (where === 'end') st.cursor = null;
        else if (where === 'start') st.cursor = startPos(a);
        else if (where === 'this_sentence' || where === 'sentence') {
          const n = Number(d.n);
          const at = st.cursor ?? endPos(a);
          const s = where === 'this_sentence' ? at && allSentences(a).find((x) => x.id === at.sentenceId) : n === -1 ? allSentences(a).at(-1) : sentenceAt(a, n);
          if (s) st.cursor = { sentenceId: s.id, offset: d.edge === 'start' ? 0 : s.text.length };
        } else {
          const r = target(a, str(d.phrase), st.cursor);
          if (r) st.cursor = { sentenceId: r.sentenceId, offset: where === 'after' ? r.end : r.start };
        }
        return where === 'end' ? 'Cursor to the end' : 'Moved the cursor';
      }
      case 'select':
      case 'select_near':
      case 'select_sentence': {
        const r =
          c === 'select'
            ? target(a, str(d.phrase), st.cursor)
            : c === 'select_near'
              ? wordsNear(a, st.cursor, d.dir === 'after' ? 'after' : 'before', Number(d.n) || 1)
              : sentenceRange(a, Number(d.n));
        st.selection = r;
        return r ? `Selected ${quote(rangeText(a, r))}` : null;
      }
      case 'goto': {
        // Moving to a question writes in its language from then on.
        const q = questionFor(paper, str(d.question) || key);
        if (q) st.lang = q.lang;
        return `Went to ${label(str(d.question) || key)}`;
      }
      case 'save_next':
        return `Saved ${label(key)}`;
      case 'mark_next':
        return `Marked ${label(key)} for review`;
      case 'rough_work':
        return 'Opened rough work';
      case 'back_to_answer':
        return 'Back to the answer';
      case 'new_page':
        return `New page ${str(d.page)}`;
    }
    return null;
  }

  const steps: ReplayStep[] = [
    { seq: -1, ts: events[0]?.ts ?? '', questionId: paper.questions[0]?.id ?? null, did: [], changed: false, freshId: null, answers: st.answers },
  ];
  for (const e of events) {
    const cur = steps[steps.length - 1];
    const spoken = e.type === 'utterance' || e.type === 'typed_input';
    const ownStep = !spoken && !!e.utteranceId && cur.utteranceId === e.utteranceId;
    const before = st.answers;
    let note: string | null;
    try {
      note = apply(e);
    } catch {
      // A record from another version may hold a change this one cannot apply: the replay goes on.
      note = null;
    }
    const changed = st.answers !== before;
    const key = e.questionId;
    const fresh = changed && key ? changedSentence(before[key], st.answers[key]) : null;
    if (spoken) {
      steps.push({
        seq: e.seq,
        ts: e.ts,
        questionId: key,
        said: str(e.data?.transcript),
        typed: e.type === 'typed_input',
        utteranceId: e.utteranceId,
        audioSha256: e.audioSha256,
        did: [],
        changed: false,
        freshId: null,
        answers: st.answers,
      });
    } else if (ownStep) {
      if (note) cur.did.push(note);
      if (changed) {
        cur.changed = true;
        cur.freshId = fresh ?? cur.freshId;
        // A command spoken on one question that acts on another ("go to question 3"): show that one.
        if (key) cur.questionId = key;
      } else if (key && e.type === 'command' && (e.data?.command === 'goto' || e.data?.command === 'rough_work' || e.data?.command === 'back_to_answer')) cur.questionId = key;
      cur.answers = st.answers;
    } else if (changed || e.type === 'submit') {
      steps.push({ seq: e.seq, ts: e.ts, questionId: key ?? cur.questionId, did: note ? [note] : [], changed, freshId: fresh, answers: st.answers });
    }
  }
  return steps;
}

/** What an answer shows, without ids: the words, lines of working, drawing, ticks and number. */
export function answerShape(a: Answer | undefined): string {
  if (!a) return answerShape(emptyAnswer(''));
  const blocks = a.blocks
    .map((b) =>
      b.kind === 'text'
        ? b.paragraphs.filter((p) => p.sentences.length).map((p) => [p.point ?? 0, !!p.line, p.sentences.map((s) => s.text)])
        : b.kind === 'math'
          ? b.lines.map((l) => l.words)
          : JSON.stringify(b.scene.items),
    )
    .filter((b) => b.length);
  return JSON.stringify({ choice: a.choice ?? null, choices: a.choices ?? [], number: a.number ?? null, blocks });
}

/** The answers whose replay does not end exactly as signed (their keys), so the sheet can say so. */
export function replayDiffers(steps: ReplayStep[], signed: Answers): string[] {
  const last = steps[steps.length - 1]?.answers ?? {};
  return Object.keys(signed).filter((k) => answerShape(last[k]) !== answerShape(signed[k]));
}
