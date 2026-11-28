import type { MathLine } from '@shared/answers';
import type { Question } from '@shared/paper';
import { dropLastTerm, parseMathLine } from '../interpreter/math';
import { earcon } from '../speech/earcons';
import { speak } from '../speech/speaker';
import type { Utterance } from '../speech/types';
import { deleteLastMathLine, lastMathLine, markNextMathLine, newId, setMathLine, wantsNewMathLine } from './editor';
import { calibration, log, session, setAnswer, showChip } from './exam';

// Maths mode: each utterance continues the current line until "next step" / "new line".
function corrections() {
  return calibration.value?.corrections ?? {};
}

function buildLine(id: string, words: string, utteranceIds: string[]): MathLine {
  const r = parseMathLine(words, corrections());
  const line: MathLine = { id, words, latex: r.ok ? r.latex : '', spoken: r.ok ? r.spoken : '', utteranceIds, ok: r.ok };
  if (r.ok && r.parts) line.parts = r.parts;
  return line;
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
