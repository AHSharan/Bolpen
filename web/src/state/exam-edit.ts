import { signal } from '@preact/signals';
import type { Answer } from '@shared/answers';
import type { Question } from '@shared/paper';
import { choiceNumber } from '../interpreter/numbers';
import { spokenLetter } from '../interpreter/commands';
import { softKey } from '../interpreter/edit-commands';
import { commandKey } from '../interpreter/normalise';
import { formatSpoken } from '../interpreter/text';
import type { CommandId } from '../interpreter/types';
import { uncertainWords } from '../interpreter/uncertainty';
import { inRoughWork } from './exam-rough';
import { earcon } from '../speech/earcons';
import { speak } from '../speech/speaker';
import type { Utterance } from '../speech/types';
import { align, wordsOf } from './calibration';
import { appendText, atSentenceStart } from './editor';
import { currentQuestion, log, session, setAnswer, showChip } from './exam';
import {
  allSentences,
  capitalAt,
  deleteRange,
  deleteSentences,
  endPos,
  findPhrase,
  insertAt,
  nearestHit,
  numberList,
  punctuateAt,
  punctuationOnly,
  rangeText,
  replaceRange,
  sentenceAt,
  sentenceExists,
  sentenceRange,
  sentenceNumbers,
  startPos,
  TextPos,
  TextRange,
  wordKey,
  wordsNear,
} from './textedit';

// The cursor, the selection and numbered choices, like Dragon and Voice Control.
// Every change still goes through setAnswer (undo) and the signed event log.

/** Where the next dictation goes. null = the end of the answer. */
export const cursor = signal<TextPos | null>(null);
/** What "that" means in "delete that", "replace that with…", "correct that". */
export const selection = signal<TextRange | null>(null);

export interface Choice {
  prompt: string;
  /** Numbered places shown in the answer (when a phrase appears more than once). */
  ranges: TextRange[];
  /** Numbered words to choose from (for "correct that"). */
  options: string[];
  /** A question answered with a word, not a number ("x or one?"): the index the words pick, or null. */
  answer?: (said: string) => number | null;
  /** "Replace X with what?": the next thing said is the new words. "Did you mean …? Say yes or no." */
  kind?: 'replace_with' | 'yes_no';
  act: (index: number, u: Utterance) => Promise<void>;
}
/** A pending "Say a number" question. */
export const choice = signal<Choice | null>(null);

const answer = (): Answer => session.value!.answers[currentQuestion.value!.id];
const vocab = (q: Question) => q.vocab;

/** keepFirstCase: text spoken inside a command ("insert X after Y") keeps its capitals. */
function format(text: string, capital: boolean, q: Question, keepFirstCase = false): string {
  return formatSpoken(text, session.value!.ui.lang, { capitalizeFirst: capital, keepCase: vocab(q), keepFirstCase, science: true }).text;
}

/** Keeps cursor and selection valid after undo, deletes and question changes. */
function validate() {
  const a = session.value && currentQuestion.value ? answer() : null;
  if (!a) return;
  const c = cursor.value;
  if (c) {
    const s = allSentences(a).find((x) => x.id === c.sentenceId);
    cursor.value = s ? { sentenceId: s.id, offset: Math.min(c.offset, s.text.length) } : null;
  }
  const sel = selection.value;
  if (sel) {
    const s = allSentences(a).find((x) => x.id === sel.sentenceId);
    selection.value = s && sel.end <= s.text.length ? sel : null;
  }
}

/**
 * The phrase the student means: the match next to the cursor, else the nearest one in the
 * cursor's sentence, else the only one. Only when that is still unclear: "Which one? Say a number."
 */
async function withTarget(phrase: string, u: Utterance, then: (r: TextRange) => Promise<void>, sentence?: number) {
  let hits = findPhrase(answer(), phrase);
  // "… in sentence 2": only that sentence's matches count.
  if (sentence) {
    const id = allSentences(answer())[sentence - 1]?.id;
    hits = hits.filter((h) => h.sentenceId === id);
    if (!hits.length) {
      earcon('error');
      showChip(`I couldn't find "${phrase}" in sentence ${sentence}. Nothing was changed.`, 'hint');
      return;
    }
  }
  if (!hits.length) {
    earcon('error');
    showChip(`I couldn't find "${phrase}" in this answer. Nothing was changed. To write it as words, start with "literally".`, 'hint');
    return;
  }
  const pick = nearestHit(answer(), hits, cursor.value);
  if (pick) return then(pick);
  choice.value = {
    prompt: `"${phrase}" appears ${hits.length} times. Say a number, 1 to ${hits.length}.`,
    ranges: hits,
    options: [],
    act: async (i) => then(hits[i]),
  };
  showChip(choice.value.prompt, 'info');
  void speak(`Which one? Say a number from 1 to ${hits.length}.`, 'en');
}

/** Other guesses the speech engine had for a word, from the logged alternatives. */
function alternativesFor(r: TextRange): string[] {
  const a = answer();
  const s = allSentences(a).find((x) => x.id === r.sentenceId);
  if (!s) return [];
  const word = rangeText(a, r);
  const target = wordKey(word);
  const ids = new Set(s.utteranceIds);
  const out = new Set<string>();
  for (const e of session.value!.events) {
    if (e.type !== 'utterance' || !e.utteranceId || !ids.has(e.utteranceId)) continue;
    const alts = (e.data.alternatives as string[]) ?? [];
    const top = wordsOf(alts[0] ?? '');
    for (const alt of alts.slice(1)) {
      for (const [x, y] of align(top, wordsOf(alt))) if (x && y && wordKey(x) === target && wordKey(y) !== target) out.add(y);
    }
  }
  return [...out].slice(0, 5);
}

async function openCorrection(r: TextRange) {
  selection.value = r;
  const word = rangeText(answer(), r);
  const options = alternativesFor(r);
  if (!options.length) {
    showChip(`No other guesses for "${word}". Say "replace that with …", or "spell" to spell it.`, 'info');
    return;
  }
  choice.value = {
    prompt: `Correct "${word}": say a number, or "spell" to spell it.`,
    ranges: [],
    options,
    act: async (i, uu) => replaceSelection(options[i], uu, 'correct'),
  };
  showChip(`${choice.value.prompt} ${options.map((o, i) => `${i + 1}. ${o}`).join('  ')}`, 'info');
  void speak(`Other guesses: ${options.map((o, i) => `${i + 1}, ${o}`).join('. ')}.`, 'en');
}

/** Deletes several sentences in one change; nothing at all if one of them is not there. */
async function removeSentences(ns: number[], u: Utterance) {
  const q = currentQuestion.value!;
  const a = answer();
  const count = allSentences(a).length;
  const missing = ns.filter((n) => n < 1 || n > count);
  if (missing.length) {
    earcon('error');
    return showChip(`There is no sentence ${numberList(missing).replace(' and ', ' or ')}. This answer has ${count}. Nothing was changed.`, 'hint');
  }
  const res = deleteSentences(a, ns);
  if (!res) return;
  setAnswer(q.id, res.answer);
  validate();
  await log({ type: 'edit', questionId: q.id, utteranceId: u.id, data: { op: 'delete_sentences', ns, removed: res.removed } });
  showChip(ns.length === 1 ? `Deleted sentence ${ns[0]}: "${res.removed[0]}"` : `Deleted sentences ${numberList(ns)}`, 'ok', true);
}

/** Replaces one found range with the new words, logged so the answer sheet can replay it. */
async function replaceAt(r: TextRange, to: string, u: Utterance, sentence?: number) {
  const q = currentQuestion.value!;
  if (!to.trim()) return showChip('No new words were heard. Nothing was changed.', 'hint');
  const before = rangeText(answer(), r);
  const res = replaceRange(answer(), r, format(to, false, q, true), [u.id]);
  if (!res) return;
  setAnswer(q.id, res.answer);
  await log({ type: 'edit', questionId: q.id, utteranceId: u.id, data: { op: 'replace', from: before, to, ...(sentence ? { sentence } : {}) } });
  showChip(`Replaced "${before}" with "${to}"${sentence ? ` in sentence ${sentence}` : ''}`, 'ok', true);
}

async function replaceSelection(text: string, u: Utterance, op: string) {
  const q = currentQuestion.value!;
  // Nothing selected: "that" is the word just before the cursor.
  const sel = selection.value ?? wordsNear(answer(), cursor.value, 'before', 1);
  if (!sel) return showChip('Select something first, like "select blue".', 'hint');
  const a = answer();
  const before = rangeText(a, sel);
  const r = replaceRange(a, sel, format(text, false, q, true), [u.id]);
  if (!r) return;
  setAnswer(q.id, r.answer);
  selection.value = null;
  await log({ type: 'edit', questionId: q.id, utteranceId: u.id, data: { op, from: before, to: text } });
  showChip(`Replaced "${before}" with "${text}"`, 'ok', true);
}

export const editHandlers = {
  validate,

  reset() {
    cursor.value = null;
    selection.value = null;
    choice.value = null;
  },

  /** Dictated text: at the cursor if there is one, otherwise at the end. Appears immediately. */
  async write(q: Question, text: string, u: Utterance) {
    const a = session.value!.answers[q.id];
    const lang = session.value!.ui.lang;
    const pos = cursor.value && sentenceExists(a, cursor.value.sentenceId) ? cursor.value : null;
    const punct = punctuationOnly(text, lang);
    // Rough work is the student's own jotting: no word in it is marked to check.
    const uncertain = u.source === 'typed' || inRoughWork() ? [] : uncertainWords(u.transcript, u.alternatives, u.confidence, q.vocab);

    if (punct) {
      const at = pos ?? endPos(a);
      if (!at) return showChip(`Heard "${text}" → say some words first, then the punctuation.`, 'hint');
      const r = punctuateAt(a, at, punct)!;
      setAnswer(q.id, r.answer, 'content');
      if (pos) cursor.value = r.cursor;
      await log({ type: 'content_append', questionId: q.id, utteranceId: u.id, data: { text: punct, heard: text, at: pos ? 'cursor' : 'end', utteranceIds: [u.id] } });
      return showChip(`Heard "${text}" → wrote "${punct}"`, 'ok', true);
    }

    if (pos) {
      const formatted = format(text, capitalAt(a, pos), q);
      const r = insertAt(a, pos, formatted, [u.id])!;
      setAnswer(q.id, r.answer, 'content');
      cursor.value = r.cursor;
      await log({ type: 'content_append', questionId: q.id, utteranceId: u.id, data: { text: formatted, heard: text, at: 'cursor', utteranceIds: [u.id], uncertain } });
      return showChip(`Heard "${text}" → wrote "${formatted}" at the cursor. Say "go to the end" to continue at the end.`, 'ok', true);
    }

    const formatted = format(text, atSentenceStart(a), q);
    const r = appendText(a, formatted, { utteranceIds: [u.id], uncertain });
    setAnswer(q.id, r.answer, 'content');
    await log({ type: 'content_append', questionId: q.id, utteranceId: u.id, data: { text: formatted, heard: text, at: 'end', utteranceIds: [u.id], sentenceIds: r.sentenceIds, uncertain } });
    showChip(`Heard "${text}" → wrote "${formatted}"`, 'ok', true);
  },

  /** A pending numbered choice takes the next utterance if it is a number. */
  async choose(u: Utterance): Promise<boolean> {
    const c = choice.value;
    if (!c) return false;
    const key = commandKey(u.transcript);
    if (/^(?:cancel|no|never mind|nevermind|none|stop|nahin|nahi|नहीं)$/.test(key)) {
      choice.value = null;
      selection.value = null;
      showChip('Cancelled. Nothing was changed.', 'info');
      return true;
    }
    // Only its own words answer a word question; anything else is handled normally.
    if (c.answer) {
      const i = c.answer(u.transcript);
      choice.value = null;
      if (i === null) return false;
      await c.act(i, u);
      return true;
    }
    const n = choiceNumber(u.transcript);
    const count = c.ranges.length || c.options.length;
    if (n !== null) {
      if (n < 1 || n > count) {
        showChip(`Say a number from 1 to ${count}, or "cancel".`, 'hint');
        return true;
      }
      choice.value = null;
      await c.act(n - 1, u);
      return true;
    }
    // Anything else ends the question and is handled normally ("spell", other commands, dictation).
    choice.value = null;
    return false;
  },

  async run(id: CommandId, args: Record<string, string | number>, u: Utterance, explanation: string) {
    const q = currentQuestion.value!;
    const a = answer();
    const logEdit = (data: Record<string, unknown>) => log({ type: 'edit', questionId: q.id, utteranceId: u.id, data });

    switch (id) {
      case 'move': {
        if (args.where === 'end') {
          cursor.value = null;
          await log({ type: 'command', questionId: q.id, utteranceId: u.id, data: { command: 'move', where: 'end' } });
          return showChip(explanation, 'info');
        }
        if (args.where === 'start') {
          cursor.value = startPos(a);
          if (!cursor.value) return showChip('The answer is empty, so the cursor is already at the start.', 'info');
          await log({ type: 'command', questionId: q.id, utteranceId: u.id, data: { command: 'move', where: 'start' } });
          return showChip(`${explanation}. What you say next goes here.`, 'info');
        }
        if (args.where === 'this_sentence') {
          const at = cursor.value ?? endPos(a);
          const s = at && allSentences(a).find((x) => x.id === at.sentenceId);
          if (!s) return showChip('The answer is empty.', 'info');
          cursor.value = { sentenceId: s.id, offset: args.edge === 'start' ? 0 : s.text.length };
          await log({ type: 'command', questionId: q.id, utteranceId: u.id, data: { command: 'move', where: 'this_sentence', edge: args.edge } });
          return showChip(`${explanation}. What you say next goes here.`, 'info');
        }
        if (args.where === 'sentence') {
          const n = Number(args.n);
          const s = n === -1 ? allSentences(a).at(-1) : sentenceAt(a, n);
          if (!s) return showChip(`There is no sentence ${n}. This answer has ${allSentences(a).length}.`, 'hint');
          cursor.value = { sentenceId: s.id, offset: args.edge === 'start' ? 0 : s.text.length };
          await log({ type: 'command', questionId: q.id, utteranceId: u.id, data: { command: 'move', where: 'sentence', n, edge: args.edge } });
          return showChip(`${explanation}. What you say next goes here.`, 'info');
        }
        return withTarget(String(args.phrase), u, async (r) => {
          cursor.value = { sentenceId: r.sentenceId, offset: args.where === 'after' ? r.end : r.start };
          await log({ type: 'command', questionId: q.id, utteranceId: u.id, data: { command: 'move', where: args.where, phrase: args.phrase } });
          showChip(`Cursor ${args.where} "${rangeText(answer(), r)}". What you say next goes here. Say "go to the end" to go back.`, 'info');
        });
      }

      case 'insert':
        return withTarget(String(args.phrase), u, async (r) => {
          const cur = answer();
          const pos: TextPos = { sentenceId: r.sentenceId, offset: args.where === 'after' ? r.end : r.start };
          const formatted = punctuationOnly(String(args.text), session.value!.ui.lang) ?? format(String(args.text), capitalAt(cur, pos), q, true);
          const res = /^[.,?!।;:]/.test(formatted) ? punctuateAt(cur, pos, formatted) : insertAt(cur, pos, formatted, [u.id]);
          if (!res) return;
          setAnswer(q.id, res.answer, 'content');
          await logEdit({ op: 'insert', text: formatted, where: args.where, phrase: args.phrase });
          showChip(`Inserted "${formatted}" ${args.where} "${args.phrase}"`, 'ok', true);
        });

      case 'delete_phrase':
        return withTarget(String(args.phrase), u, async (r) => {
          const res = deleteRange(answer(), r);
          if (!res) return;
          setAnswer(q.id, res.answer);
          validate();
          await logEdit({ op: 'delete_phrase', removed: res.removed });
          showChip(`Deleted "${res.removed}"`, 'ok', true);
        });

      case 'delete_near':
      case 'select_near': {
        const n = Number(args.n) || 1;
        const r = wordsNear(a, cursor.value, args.dir === 'after' ? 'after' : 'before', n);
        if (!r) return showChip(args.dir === 'after' ? 'There is no word after the cursor.' : 'There is no word before the cursor.', 'hint');
        if (id === 'select_near') {
          selection.value = r;
          await log({ type: 'command', questionId: q.id, utteranceId: u.id, data: { command: 'select_near', dir: args.dir, n } });
          return showChip(`Selected "${rangeText(a, r)}". Say "delete that", "replace that with …" or "correct that".`, 'info');
        }
        const res = deleteRange(a, r);
        if (!res) return;
        setAnswer(q.id, res.answer);
        if (cursor.value) cursor.value = res.cursor;
        validate();
        await logEdit({ op: 'delete_near', dir: args.dir, n, removed: res.removed });
        return showChip(`Deleted "${res.removed}"`, 'ok', true);
      }

      case 'select_sentence': {
        const r = sentenceRange(a, Number(args.n));
        if (!r) return showChip(`There is no sentence ${args.n}. This answer has ${allSentences(a).length}.`, 'hint');
        selection.value = r;
        await log({ type: 'command', questionId: q.id, utteranceId: u.id, data: { command: 'select_sentence', n: args.n } });
        return showChip(`Selected sentence ${Number(args.n) === -1 ? 'last' : args.n}. Say "delete that" or "replace that with …".`, 'info');
      }

      case 'delete_sentence_n':
      case 'read_sentence': {
        const n = Number(args.n);
        const s = n === -1 ? allSentences(a).at(-1) : sentenceAt(a, n);
        if (!s) return showChip(`There is no sentence ${n === -1 ? '' : n}. This answer has ${allSentences(a).length}.`, 'hint');
        if (id === 'read_sentence') {
          await log({ type: 'command', questionId: q.id, utteranceId: u.id, data: { command: 'read_sentence', n } });
          showChip(explanation, 'info');
          void speak(s.text, /[ऀ-ॿ]/.test(s.text) ? 'hi' : 'en');
          return;
        }
        const res = deleteRange(a, { sentenceId: s.id, start: 0, end: s.text.length })!;
        setAnswer(q.id, res.answer);
        validate();
        await logEdit({ op: 'delete_sentence', n, removed: s.text });
        return showChip(`Deleted sentence ${n === -1 ? 'last' : n}: "${s.text}"`, 'ok', true);
      }

      // "delete sentences 4, 5 and 6", "remove sentence 4567": all in one step, so one undo brings them back.
      case 'delete_sentences': {
        const count = allSentences(a).length;
        const { ns, sure } = sentenceNumbers(String(args.list).split(' '), count);
        if (sure) return removeSentences(ns, u);
        const prompt = `Did you mean sentences ${numberList(ns)}? Say yes or no.`;
        choice.value = {
          prompt,
          ranges: [],
          options: [],
          kind: 'yes_no',
          answer: (said) => {
            const k = commandKey(said);
            return /^(?:yes|yeah|yes please|haan|हां|हाँ)$/.test(k) ? 0 : /^(?:no|nope|nahin|nahi|नहीं)$/.test(k) ? 1 : null;
          },
          act: async (i, uu) => (i === 0 ? removeSentences(ns, uu) : showChip('Nothing was changed.', 'info')),
        };
        showChip(prompt, 'info', true);
        void speak(prompt, 'en');
        return;
      }

      case 'select':
        return withTarget(String(args.phrase), u, async (r) => {
          selection.value = r;
          await log({ type: 'command', questionId: q.id, utteranceId: u.id, data: { command: 'select', phrase: args.phrase } });
          showChip(`Selected "${rangeText(answer(), r)}". Say "delete that", "replace that with …" or "correct that".`, 'info');
        });

      case 'correct':
        return withTarget(String(args.phrase), u, (r) => openCorrection(r));

      case 'that_correct': {
        const r = selection.value ?? wordsNear(a, cursor.value, 'before', 1);
        if (!r) return showChip('Select a word first, like "select blue", or say "correct blue".', 'hint');
        return openCorrection(r);
      }

      case 'that_replace':
        return replaceSelection(String(args.text), u, 'replace_selection');

      case 'that_delete': {
        const sel = selection.value!;
        const res = deleteRange(a, sel);
        selection.value = null;
        if (!res) return;
        setAnswer(q.id, res.answer);
        validate();
        await logEdit({ op: 'delete_selection', removed: res.removed });
        return showChip(`Deleted "${res.removed}"`, 'ok', true);
      }

      case 'unselect':
        selection.value = null;
        choice.value = null;
        return showChip(explanation, 'info');

      case 'replace':
        return withTarget(String(args.from), u, (r) => replaceAt(r, String(args.to), u, args.sentence ? Number(args.sentence) : undefined), args.sentence ? Number(args.sentence) : undefined);

      // "replace what in sentence 2": select it, ask "with what?", and the next thing said is the new words.
      case 'replace_ask': {
        const n = Number(args.sentence) || undefined;
        return withTarget(
          String(args.from),
          u,
          async (r) => {
            selection.value = r;
            const prompt = `Replace "${rangeText(answer(), r)}" with what? Say the new words, or "cancel".`;
            choice.value = {
              prompt,
              ranges: [],
              options: [],
              kind: 'replace_with',
              answer: () => 0,
              act: async (_, uu) => {
                selection.value = null;
                await replaceAt(r, spokenLetter(softKey(uu.transcript).replace(/^(?:with|by)\s+/i, '')), uu, n);
              },
            };
            showChip(prompt, 'info', true);
            void speak('With what?', 'en');
          },
          n,
        );
      }
    }
  },

  /** "spell" while a word is selected replaces it with the spelled word. */
  async spelledIntoSelection(word: string, u: Utterance): Promise<boolean> {
    if (!selection.value) return false;
    await replaceSelection(word, u, 'spell_selection');
    return true;
  },
};
