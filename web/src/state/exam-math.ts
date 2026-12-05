import type { MathLine } from '@shared/answers';
import type { Question } from '@shared/paper';
import { dropLastTerm, parseMathLine } from '../interpreter/math';
import { earcon } from '../speech/earcons';
import { speak } from '../speech/speaker';
import type { Utterance } from '../speech/types';
import { deleteLastMathLine, lastMathLine, markNextMathLine, mathLines, newId, replaceMathLine, setMathLine, wantsNewMathLine } from './editor';
import { calibration, log, session, setAnswer, showChip } from './exam';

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
  const continuing = !!last && !wantsNewMathLine(a);
  const combined = continuing ? `${last!.words} ${words}` : words;
  return { lineId: continuing ? last!.id : null, line: buildLine(continuing ? last!.id : 'preview', combined, []) };
}

export const mathHandlers = {
  async content(q: Question, words: string, u: Utterance, _explanation: string) {
    const a = session.value!.answers[q.id];
    const last = lastMathLine(a);
    const continuing = !!last && !wantsNewMathLine(a);
    const combined = continuing ? `${last!.words} ${words}` : words;
    const line = buildLine(continuing ? last!.id : newId('ml'), combined, continuing ? [...last!.utteranceIds, u.id] : [u.id]);
    setAnswer(q.id, setMathLine(a, line, !continuing), 'content');
    const r = parseMathLine(combined, corrections());
    await log({
      type: 'math_append',
      questionId: q.id,
      utteranceId: u.id,
      data: { heard: words, line: combined, lineId: line.id, newLine: !continuing, ok: line.ok, latex: line.latex },
    });
    if (r.ok) showChip(`Heard "${words}" → ${r.parts ? (r.parts.some((p) => p.t === 'math') ? 'wrote words and maths' : 'wrote it as words') : r.spoken}`, 'ok', true);
    else showChip(`Heard "${words}" → ${r.hint}`, 'hint', true);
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
