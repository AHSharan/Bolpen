import type { MathLine } from '@shared/answers';
import type { Question } from '@shared/paper';
import { dropLastTerm, parseMathLine, splitEquations, startsOwnEquation } from '../interpreter/math';
import { type Ambiguity, findAmbiguity, likelyReading } from '../interpreter/math/ambiguity';
import { rereadEnd, xOrOneAnswer } from '../interpreter/math/indic';
import { earcon } from '../speech/earcons';
import { speak } from '../speech/speaker';
import type { Utterance } from '../speech/types';
import { deleteLastMathLine, lastMathLine, markNextMathLine, mathLines, newId, replaceMathLine, setMathLine, wantsNewMathLine } from './editor';
import { calibration, log, session, setAnswer, showChip } from './exam';
import { choice } from './exam-edit';

// Maths mode: each utterance continues the current line until "next step" / "new line".

/** Words compared the way they are spoken: lower case, "5x" as "5 x", no punctuation. */
const spaced = (s: string) =>
  s
    .toLowerCase()
    .replace(/(\d)([a-z])/g, '$1 $2')
    .replace(/([a-z])(\d)/g, '$1 $2')
    .replace(/[,.;:!?"“”]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

function corrections() {
  return calibration.value?.corrections ?? {};
}

export const X_OR_ONE_PROMPT = 'x or one? Say "x" or "one".';

/** Hindi recognition often writes "एक" (one) for "एक्स" (x): the likelier reading is written, then Bolpen asks. */
function askXOrOne(q: Question, lineId: string, written: string, ways: { x: string; one: string }, heard: string) {
  choice.value = {
    prompt: X_OR_ONE_PROMPT,
    ranges: [],
    options: [],
    answer: (said) => {
      const a = xOrOneAnswer(said);
      return a === 'x' ? 0 : a === 'one' ? 1 : null;
    },
    act: async (i, u) => mathHandlers.xOrOne(q, lineId, written, i === 0 ? ways.x : ways.one, i === 0 ? 'x' : 'one', u),
  };
  showChip(`${heard} ${X_OR_ONE_PROMPT}`, 'info', true);
  void speak('x or one?', 'en');
}

/**
 * Maths that can be read two ways ("root of b squared minus 4 a c", "… plus root 64 by 2"): the
 * likelier reading is written, shown amber, and Bolpen asks "say 1 or 2". The answer rewrites
 * the line so it is no longer ambiguous, then the next question (if any) is asked.
 * `written` is what is in the line now, so a line changed meanwhile is left alone.
 */
function askReading(q: Question, lineId: string, amb: Ambiguity, written: string) {
  choice.value = {
    prompt: amb.question,
    ranges: [],
    options: amb.options,
    act: async (i, u) => mathHandlers.reading(q, lineId, amb, i, written, u),
  };
  showChip(`${amb.question} 1. ${amb.options[0]}  2. ${amb.options[1]}`, 'hint', true);
  void speak(`${amb.question.replace(/ Say 1 or 2\.$/, '')} 1, ${amb.options[0]}. 2, ${amb.options[1]}. Say 1 or 2.`, 'en');
}

function buildLine(id: string, words: string, utteranceIds: string[]): MathLine {
  const r = parseMathLine(words, corrections());
  const line: MathLine = { id, words, latex: r.ok ? r.latex : '', spoken: r.ok ? r.spoken : '', utteranceIds, ok: r.ok };
  if (r.ok && r.parts) line.parts = r.parts;
  return line;
}

/**
 * What the working would look like if the words being heard now were confirmed: the current line
 * continued, or a new line. Pure: nothing is written or logged. `lineId` is the line it would
 * replace, or null for a new line.
 */
export function previewMath(q: Question, words: string): { lineId: string | null; line: MathLine } | null {
  const a = session.value?.answers[q.id];
  if (!a || !words.trim()) return null;
  const last = lastMathLine(a);
  const continuing = !!last && !wantsNewMathLine(a) && !startsOwnEquation(last.words, words, corrections());
  const combined = likelyReading(continuing ? `${last!.words} ${words}` : words, corrections());
  return { lineId: continuing ? last!.id : null, line: buildLine(continuing ? last!.id : 'preview', combined, []) };
}

/** Maths said in Hindi or Marathi: the words as said, and the line each way when "एक" may be x. */
export interface IndicSaid {
  heard?: string;
  xOrOne?: { x: string; one: string };
}

export const mathHandlers = {
  async content(q: Question, words: string, u: Utterance, _explanation: string, said: IndicSaid = {}) {
    // "next step" or "new line" said inside the maths: the words after it start a new line.
    const steps = said.xOrOne ? [words] : words.split(/\s*\b(?:next step|new line|next line)\b\s*/i);
    if (steps.length > 1) {
      for (let k = 0; k < steps.length; k++) {
        if (k) {
          const before = session.value!.answers[q.id];
          const marked = markNextMathLine(before);
          if (marked !== before) setAnswer(q.id, marked);
          await log({ type: 'command', questionId: q.id, utteranceId: u.id, data: { command: 'next_step', inside: true } });
        }
        if (steps[k].trim()) await mathHandlers.content(q, steps[k].trim(), u, _explanation, { heard: said.heard ?? words });
      }
      return;
    }
    // "a equals 1 b equals 2": each equation on its own line.
    if (!said.xOrOne) {
      const parts = splitEquations(words, corrections());
      if (parts.length > 1) {
        for (const p of parts) await mathHandlers.content(q, p, u, _explanation, { heard: said.heard ?? words });
        return;
      }
    }
    const a = session.value!.answers[q.id];
    const last = lastMathLine(a);
    // A new utterance that is an equation of its own starts a new line.
    const continuing = !!last && !wantsNewMathLine(a) && !startsOwnEquation(last.words, words, corrections());
    const full = continuing ? `${last!.words} ${words}` : words;
    const amb = said.xOrOne ? null : findAmbiguity(full, corrections());
    const combined = amb ? likelyReading(full, corrections()) : full;
    const line = buildLine(continuing ? last!.id : newId('ml'), combined, continuing ? [...last!.utteranceIds, u.id] : [u.id]);
    setAnswer(q.id, setMathLine(a, line, !continuing), 'content');
    const r = parseMathLine(combined, corrections());
    await log({
      type: 'math_append',
      questionId: q.id,
      utteranceId: u.id,
      data: { heard: words, line: combined, lineId: line.id, newLine: !continuing, ok: line.ok, latex: line.latex, ...(said.heard ? { said: said.heard } : {}), ...(said.xOrOne ? { xOrOne: said.xOrOne } : {}) },
    });
    const heard = said.heard ?? words;
    const wrote = r.ok ? (r.parts ? (r.parts.some((p) => p.t === 'math') ? 'wrote words and maths' : 'wrote it as words') : r.spoken) : r.hint;
    if (said.xOrOne) return askXOrOne(q, line.id, words, said.xOrOne, `Heard "${heard}" → ${wrote}.`);
    if (amb) return askReading(q, line.id, amb, combined);
    if (r.ok) showChip(`Heard "${heard}" → ${wrote}`, 'ok', true);
    else showChip(`Heard "${heard}" → ${wrote}`, 'hint', true);
  },

  /** The answer to "x or one?": the words just written become the line read the chosen way. */
  async xOrOne(q: Question, lineId: string, written: string, chosen: string, which: 'x' | 'one', u: Utterance) {
    const a = session.value!.answers[q.id];
    const line = mathLines(a).find((l) => l.id === lineId);
    const words = line && rereadEnd(line.words, written, chosen);
    if (!line || !words) return showChip('That line has changed since. Nothing was changed.', 'hint');
    await log({ type: 'edit', questionId: q.id, utteranceId: u.id, data: { op: 'x_or_one', lineId, chose: which, before: line.words, after: words } });
    if (words === line.words) return showChip(`Heard "${u.transcript}" → kept ${which}.`, 'ok');
    const next = buildLine(line.id, words, [...line.utteranceIds, u.id]);
    setAnswer(q.id, replaceMathLine(a, next));
    showChip(`Heard "${u.transcript}" → ${which}: now ${next.ok ? next.spoken : `"${words}"`}`, 'ok', true);
  },

  /** The answer to "say 1 or 2" about a reading: the line is rewritten that way, then the next question. */
  async reading(q: Question, lineId: string, amb: Ambiguity, i: number, written: string, u: Utterance) {
    const a = session.value!.answers[q.id];
    const line = mathLines(a).find((l) => l.id === lineId);
    if (!line || line.words !== written) return showChip('That line has changed since. Nothing was changed.', 'hint');
    const chosen = amb.words[i];
    const next = findAmbiguity(chosen, corrections());
    const words = next ? likelyReading(chosen, corrections()) : chosen;
    setAnswer(q.id, replaceMathLine(a, buildLine(line.id, words, [...line.utteranceIds, u.id])));
    await log({ type: 'edit', questionId: q.id, utteranceId: u.id, data: { op: 'math_reading', lineId, kind: amb.kind, question: amb.question, chose: i + 1, option: amb.options[i], before: line.words, after: words } });
    if (next) return askReading(q, lineId, next, words);
    const r = parseMathLine(words, corrections());
    showChip(`Heard "${u.transcript}" → ${amb.options[i]}: now ${r.ok ? r.spoken : `"${words}"`}`, 'ok', true);
  },

  async read(q: Question, u: Utterance, explanation: string) {
    const last = lastMathLine(session.value!.answers[q.id]);
    await log({ type: 'command', questionId: q.id, utteranceId: u.id, data: { command: 'read_equation' } });
    if (!last) return showChip('There is no equation yet.', 'hint');
    showChip(explanation, 'info');
    void speak(last.ok ? last.spoken : `I could not read that line. The words were: ${last.words}`, 'en');
  },

  async deleteLine(q: Question, u: Utterance, explanation: string) {
    const r = deleteLastMathLine(session.value!.answers[q.id]);
    if (!r.removed) return showChip('There is no equation line to delete.', 'hint');
    setAnswer(q.id, r.answer);
    await log({ type: 'edit', questionId: q.id, utteranceId: u.id, data: { op: 'delete_math_line', removed: r.removed.words } });
    showChip(`${explanation}: "${r.removed.words}"`, 'ok', true);
  },

  async deleteTerm(q: Question, u: Utterance, explanation: string) {
    const a = session.value!.answers[q.id];
    const last = lastMathLine(a);
    if (!last) return showChip('There is no equation yet.', 'hint');
    const shorter = dropLastTerm(last.words, corrections());
    if (shorter === null) return mathHandlers.deleteLine(q, u, 'Heard "delete last term" → deleted the line, it had only one term');
    setAnswer(q.id, setMathLine(a, buildLine(last.id, shorter, last.utteranceIds), false));
    await log({ type: 'edit', questionId: q.id, utteranceId: u.id, data: { op: 'delete_term', before: last.words, after: shorter } });
    showChip(`${explanation}: now "${shorter}"`, 'ok', true);
  },

  /** "replace 5x with 6x", "change 3 to 4": in the newest line of working that has those words. */
  async replace(q: Question, u: Utterance, fromSaid: string, toSaid: string) {
    // "change the plus to a minus": the articles are not part of the maths.
    const bareWords = (s: string) => s.replace(/^(?:the|a|an)\s+/i, '');
    const from = bareWords(fromSaid);
    const to = bareWords(toSaid);
    const a = session.value!.answers[q.id];
    const want = ` ${spaced(from)} `;
    const lines = mathLines(a);
    for (let i = lines.length - 1; i >= 0; i--) {
      const line = lines[i];
      const have = ` ${spaced(line.words)} `;
      const at = have.lastIndexOf(want);
      if (at < 0) continue;
      const words = `${have.slice(0, at)} ${spaced(to)} ${have.slice(at + want.length)}`.replace(/\s+/g, ' ').trim();
      setAnswer(q.id, replaceMathLine(a, buildLine(line.id, words, [...line.utteranceIds, u.id])));
      await log({ type: 'edit', questionId: q.id, utteranceId: u.id, data: { op: 'replace_math', lineId: line.id, from, to, before: line.words, after: words } });
      const which = i === lines.length - 1 ? 'the last line' : `line ${i + 1}`;
      return showChip(`Heard "${u.transcript}" → changed ${which}: now "${words}"`, 'ok', true);
    }
    showChip(`I couldn't find "${from}" in the working. Nothing was changed.`, 'hint');
  },

  async nextStep(q: Question, u: Utterance, explanation: string) {
    const a = session.value!.answers[q.id];
    const next = markNextMathLine(a);
    if (next === a) return showChip('Say the first line of working first.', 'hint');
    setAnswer(q.id, next);
    await log({ type: 'command', questionId: q.id, utteranceId: u.id, data: { command: 'next_step' } });
    earcon('recognised');
    showChip(`${explanation}. What you say next starts a new line.`, 'info');
  },
};
