import { computed, signal } from '@preact/signals';
import { evaluate, formatNumber, type Angle, type CalcResult } from '../calc/evaluate';
import { putNumber, typeKey } from '../calc/keys';
import { currentQuestion, isNotebook, log, session, stopWaitingForPause } from './exam';

// The on-screen calculator, when the exam allows it (as GATE does). It only ever shows its own
// answers: nothing it does goes into the student's answer. Opening and closing it, every sum
// worked out (the expression and its answer), the memory keys and the angle unit are in the record.

export type CalcVia = 'tap' | 'keyboard' | 'voice';

export interface CalcState {
  sessionId: string;
  open: boolean;
  /** The sum being typed. */
  line: string;
  /** The last sum worked out and its answer, or what was wrong. `fresh` until the sum is changed. */
  shown: { expr: string; result: CalcResult; fresh: boolean } | null;
  angle: Angle;
  memory: number;
}

const stored = signal<CalcState | null>(null);

const blank = (sessionId: string): CalcState => ({ sessionId, open: false, line: '', shown: null, angle: 'deg', memory: 0 });

/** The calculator is allowed in this exam (never in a notebook). */
export const calcAllowed = computed(() => !!session.value?.calculator && !isNotebook.value);

/** The calculator of the exam on screen: another exam on this computer starts with a closed, empty one. */
export const calc = computed<CalcState>(() => {
  const id = session.value?.id ?? '';
  const c = stored.value;
  const mine = c && c.sessionId === id ? c : blank(id);
  return mine.open && !calcAllowed.value ? { ...mine, open: false } : mine;
});

function update(patch: Partial<CalcState>) {
  stored.value = { ...calc.value, ...patch };
}

/** Keys and sums do nothing once the exam is over, locked, paused by the invigilator or not started. */
function usable(): boolean {
  const s = session.value;
  return !!s && calcAllowed.value && !s.submitted && !s.locked && !s.held && !s.waiting;
}

function record(data: Record<string, unknown>) {
  return log({ type: 'calculator', questionId: currentQuestion.value?.id ?? null, data });
}

export async function openCalculator(via: CalcVia) {
  if (!usable() || calc.value.open) return;
  // A pause after the student's last words must not end their sentence while they calculate.
  stopWaitingForPause();
  update({ open: true });
  await record({ action: 'open', via });
}

/** Closed by the student, or because the exam screen was left ("left"). */
export async function closeCalculator(via: CalcVia | 'left') {
  if (!calc.value.open) return;
  update({ open: false });
  const s = session.value;
  if (s && !s.submitted) await record({ action: 'close', via });
}

/** The sum as typed in the calculator's own box. */
export function typeSum(line: string) {
  if (!usable()) return;
  const shown = calc.value.shown;
  update({ line, shown: shown?.fresh ? { ...shown, fresh: false } : shown });
}

/** One key: digits, operators, functions, "back", "clear", "=", "deg", "rad", "MC", "MR", "M+", "M−". */
export function calcKey(key: string, via: CalcVia = 'tap') {
  if (!usable()) return;
  if (key === '=') return void calcEquals(via);
  if (key === 'deg' || key === 'rad') return void setAngle(key, via);
  if (key === 'MC' || key === 'M+' || key === 'M−') return void memoryKey(key, via);
  const c = calc.value;
  const answer = c.shown?.fresh && c.shown.result.ok ? c.shown.result.text : null;
  const shown = c.shown?.fresh ? { ...c.shown, fresh: false } : c.shown;
  // Memory recall puts its number in, as if it were typed.
  if (key === 'MR') return update({ line: putNumber(answer === null ? c.line : '', formatNumber(c.memory)), shown });
  update({ line: typeKey(c.line, key, answer), shown });
}

/** Works out a sum (the one typed, or one said) and shows it with its answer. */
export async function calcEquals(via: CalcVia, expr = calc.value.line): Promise<CalcResult | null> {
  if (!usable()) return null;
  const c = calc.value;
  const result = evaluate(expr, c.angle);
  update({ line: expr, shown: { expr, result, fresh: result.ok } });
  // Pressing "=" with nothing typed is not a use of the calculator.
  if (expr.trim())
    await record({ action: 'evaluate', expression: expr, ...(result.ok ? { result: result.text } : { error: result.error }), angle: c.angle, via });
  return result;
}

export async function setAngle(angle: Angle, via: CalcVia) {
  if (!usable() || calc.value.angle === angle) return;
  update({ angle });
  await record({ action: 'angle', angle, via });
}

/** MC empties the memory; M+ and M− add or take away the answer on show, or the sum worked out. */
async function memoryKey(key: 'MC' | 'M+' | 'M−', via: CalcVia) {
  const c = calc.value;
  if (key === 'MC') {
    update({ memory: 0 });
    return record({ action: 'memory', key, memory: '0', via });
  }
  const r = c.shown?.fresh ? c.shown.result : evaluate(c.line, c.angle);
  if (!r.ok) {
    update({ shown: { expr: c.line, result: r, fresh: false } });
    return;
  }
  const memory = key === 'M+' ? c.memory + r.value : c.memory - r.value;
  update({ memory });
  await record({ action: 'memory', key, value: r.text, memory: formatNumber(memory), via });
}
