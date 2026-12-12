import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The on-screen calculator in an exam that allows it: keys and the keyboard, its answers, its
// memory and angle unit, and the record. It never changes the student's answer.
vi.hoisted(() => {
  const g = globalThis as any;
  g.location ??= { pathname: '/exam', hash: '' };
  g.history ??= { pushState() {}, replaceState() {} };
  g.addEventListener ??= () => {};
  g.removeEventListener ??= () => {};
  g.scrollTo ??= () => {};
  g.cancelAnimationFrame ??= () => {};
  g.document ??= { documentElement: { dataset: {}, style: { setProperty() {} } } };
  g.window ??= g;
});

vi.mock('../web/src/trust/db', () => ({
  saveSession: async () => {},
  loadSession: async () => null,
  clearSession: async () => {},
  putAudio: async () => {},
  getAudio: async () => undefined,
  allAudio: async () => [],
  outboxStore: { all: async () => [], has: async () => false, put: async () => {}, remove: async () => {} },
}));

import { asOperand, backspace, putNumber, typeKey } from '../web/src/calc/keys';
import { calc, calcAllowed, calcKey, closeCalculator, openCalculator, setAngle, typeSum } from '../web/src/state/exam-calc';
import { flushLog, resetExamState, session, startSession } from '../web/src/state/exam';
import { defaultSetup } from '../web/src/state/setup';

describe('the keys', () => {
  it('add to the sum, functions with their bracket', () => {
    expect(['4', '5', '÷', '3'].reduce((l, k) => typeKey(l, k), '')).toBe('45÷3');
    expect(typeKey('', 'sin')).toBe('sin(');
    expect(typeKey('2', '√')).toBe('2√(');
    expect(typeKey('5', 'x²')).toBe('5²');
    expect(typeKey('2', 'xʸ')).toBe('2^');
    expect(typeKey('45÷3', 'clear')).toBe('');
  });

  it('carry on from an answer with an operator, and start a new sum with anything else', () => {
    expect(typeKey('45÷3', '×', '15')).toBe('15×');
    expect(typeKey('45÷3', 'x²', '15')).toBe('15²');
    expect(typeKey('2−6', 'x²', '−4')).toBe('(−4)²');
    expect(typeKey('45÷3', '7', '15')).toBe('7');
    expect(typeKey('45÷3', 'sin', '15')).toBe('sin(');
  });

  it('backspace takes a function with its bracket', () => {
    expect(backspace('2+sin(')).toBe('2+');
    expect(backspace('√(')).toBe('');
    expect(backspace('2+ln(')).toBe('2+');
    expect(backspace('45÷3')).toBe('45÷');
    expect(backspace('')).toBe('');
  });

  it('a number from memory replaces the one being typed, in brackets when it needs them', () => {
    expect(putNumber('2×7', '30')).toBe('2×30');
    expect(putNumber('2×', '30')).toBe('2×30');
    expect(putNumber('2×', '−4')).toBe('2×(−4)');
    expect(asOperand('1.5×10^−7')).toBe('(1.5×10^−7)');
  });
});

describe('in an exam that allows it', () => {
  const calcEvents = () => session.value!.events.filter((e) => e.type === 'calculator').map((e) => e.data);
  const press = (...keys: string[]) => keys.forEach((k) => calcKey(k, 'tap'));
  const result = () => calc.value.shown?.result;

  beforeEach(async () => {
    resetExamState({ keepListening: true });
    await startSession({ ...defaultSetup(), calculator: true }, null);
  });
  afterEach(() => resetExamState({ keepListening: true }));

  it('opens, works out a sum and closes, and each is in the record', async () => {
    expect(calcAllowed.value).toBe(true);
    expect(session.value!.events.find((e) => e.type === 'session_start')!.data.calculator).toBe(true);
    const answers = JSON.stringify(session.value!.answers);
    await openCalculator('tap');
    expect(calc.value.open).toBe(true);
    press('4', '5', '÷', '3', '=');
    await flushLog();
    expect(result()).toEqual({ ok: true, value: 15, text: '15' });
    press('×', '2', '=');
    await flushLog();
    expect(calc.value.line).toBe('15×2');
    expect(result()).toMatchObject({ text: '30' });
    await closeCalculator('tap');
    expect(calc.value.open).toBe(false);
    expect(calcEvents()).toEqual([
      { action: 'open', via: 'tap' },
      { action: 'evaluate', expression: '45÷3', result: '15', angle: 'deg', via: 'tap' },
      { action: 'evaluate', expression: '15×2', result: '30', angle: 'deg', via: 'tap' },
      { action: 'close', via: 'tap' },
    ]);
    const q = session.value!.paper.questions[session.value!.ui.current];
    expect(session.value!.events.filter((e) => e.type === 'calculator').every((e) => e.questionId === q.id)).toBe(true);
    // Nothing went into any answer.
    expect(JSON.stringify(session.value!.answers)).toBe(answers);
  });

  it('a sum typed on the keyboard, and one that cannot be worked out', async () => {
    await openCalculator('keyboard');
    typeSum('sin(30)+2^3');
    calcKey('=', 'keyboard');
    await flushLog();
    expect(result()).toMatchObject({ ok: true, text: '8.5' });
    typeSum('5÷0');
    calcKey('=', 'keyboard');
    await flushLog();
    expect(result()).toEqual({ ok: false, error: 'Cannot divide by zero.' });
    expect(calcEvents().slice(1)).toEqual([
      { action: 'evaluate', expression: 'sin(30)+2^3', result: '8.5', angle: 'deg', via: 'keyboard' },
      { action: 'evaluate', expression: '5÷0', error: 'Cannot divide by zero.', angle: 'deg', via: 'keyboard' },
    ]);
    // "=" with nothing typed is not a use.
    calcKey('clear');
    calcKey('=');
    await flushLog();
    expect(calcEvents()).toHaveLength(3);
  });

  it('degrees or radians', async () => {
    await openCalculator('tap');
    press('sin', '3', '0', '=');
    expect(result()).toMatchObject({ text: '0.5' });
    await setAngle('rad', 'tap');
    press('sin', 'π', '÷', '6', '=');
    await flushLog();
    expect(result()).toMatchObject({ text: '0.5' });
    expect(calcEvents()).toContainEqual({ action: 'angle', angle: 'rad', via: 'tap' });
    // The bracket left open is closed when it is worked out.
    expect(calcEvents().at(-1)).toMatchObject({ expression: 'sin(π÷6', angle: 'rad' });
  });

  it('memory: add, take away, recall and clear', async () => {
    await openCalculator('tap');
    press('1', '2', '=', 'M+', '3', 'M+', 'M−');
    await flushLog();
    expect(calc.value.memory).toBe(12);
    press('clear', '2', '×', 'MR', '=');
    await flushLog();
    expect(calc.value.line).toBe('2×12');
    expect(result()).toMatchObject({ text: '24' });
    press('MC');
    await flushLog();
    expect(calc.value.memory).toBe(0);
    expect(calcEvents().filter((d) => d.action === 'memory')).toEqual([
      { action: 'memory', key: 'M+', value: '12', memory: '12', via: 'tap' },
      { action: 'memory', key: 'M+', value: '3', memory: '15', via: 'tap' },
      { action: 'memory', key: 'M−', value: '3', memory: '12', via: 'tap' },
      { action: 'memory', key: 'MC', memory: '0', via: 'tap' },
    ]);
  });

  it('does nothing while the exam is locked or paused by the invigilator', async () => {
    await openCalculator('tap');
    session.value = { ...session.value!, locked: { at: Date.now(), reason: 'left' } };
    press('7', '=');
    expect(calc.value.line).toBe('');
    session.value = { ...session.value!, locked: undefined, held: { at: Date.now() } };
    press('7');
    expect(calc.value.line).toBe('');
  });

  it('a new exam on this computer starts with a closed, empty calculator', async () => {
    await openCalculator('tap');
    press('9', 'M+');
    await startSession({ ...defaultSetup(), calculator: true }, null);
    expect(calc.value).toMatchObject({ open: false, line: '', shown: null, memory: 0, angle: 'deg' });
  });
});

describe('in an exam that does not allow it', () => {
  beforeEach(async () => {
    resetExamState({ keepListening: true });
    await startSession(defaultSetup(), null);
  });
  afterEach(() => resetExamState({ keepListening: true }));

  it('is not there: it does not open and nothing is recorded', async () => {
    expect(calcAllowed.value).toBe(false);
    await openCalculator('tap');
    calcKey('7');
    await flushLog();
    expect(calc.value.open).toBe(false);
    expect(calc.value.line).toBe('');
    expect(session.value!.events.some((e) => e.type === 'calculator')).toBe(false);
    expect(session.value!.events.find((e) => e.type === 'session_start')!.data.calculator).toBeUndefined();
  });
});
