import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The calculator by voice: what each line means to it, and, through the typed pipeline, that
// while it is open nothing said reaches the answer (not a tick, not a number, not a word).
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

import { parsePaper } from '../web/src/paper/parse';
import { evaluate } from '../web/src/calc/evaluate';
import { CALC_HINT, hearCalculator, SUM_HINT, sumFromWords } from '../web/src/calc/voice';
import { calc } from '../web/src/state/exam-calc';
import { chip, goToQuestion, resetExamState, session, startSession, submitTyped, whenIdle } from '../web/src/state/exam';
import { defaultSetup } from '../web/src/state/setup';

describe('what a line means to the calculator', () => {
  it('opens it', () => {
    for (const s of ['calculator', 'Calculator.', 'open calculator', 'open the calculator', 'show the calculator', 'calculator please'])
      expect(hearCalculator(s, false), s).toEqual({ kind: 'open' });
  });

  it('closes it', () => {
    for (const s of ['close calculator', 'close the calculator', 'hide calculator', 'calculator off']) {
      expect(hearCalculator(s, true), s).toEqual({ kind: 'close' });
      expect(hearCalculator(s, false), s).toEqual({ kind: 'close' });
    }
    // Only while it is open: a bare "close" or "done" said in an answer is not for the calculator.
    for (const s of ['close', 'done', 'exit']) {
      expect(hearCalculator(s, true), s).toEqual({ kind: 'close' });
      expect(hearCalculator(s, false), s).toBeNull();
    }
  });

  it('"calculate" and a sum, said in words as for a maths answer', () => {
    const cases: [string, string, string][] = [
      ['calculate 45 divided by 3', '45 ÷ 3', '15'],
      ['Calculate 45 divided by 3 equals', '45 ÷ 3', '15'],
      ['calculate forty five divided by three', '45 ÷ 3', '15'],
      ['calculate 45 / 3', '45 ÷ 3', '15'],
      ['calculate 12 times 3 plus 4', '12 × 3 + 4', '40'],
      ['calculate 10 minus 4 minus 3', '10 − 4 − 3', '3'],
      ['calculate open bracket 2 plus 3 close bracket times 4', '(2 + 3) × 4', '20'],
      ['calculate 1 by 3 plus 1 by 6', '1 ÷ 3 + 1 ÷ 6', '0.5'],
      ['calculate square root of 16', '√(16)', '4'],
      ['calculate 5 squared', '5²', '25'],
      ['calculate 2 to the power 10', '2^10', '1024'],
      ['calculate minus 2 squared', '−2²', '−4'],
      ['calculate sine of 30 degrees', 'sin(30°)', '0.5'],
      ['calculate sin 30', 'sin(30)', '0.5'],
      ['calculate cos 60 plus tan 45', 'cos(60) + tan(45)', '1.5'],
      ['calculate sin open bracket 60 by 2 close bracket', 'sin(60 ÷ 2)', '0.5'],
      ['calculate root of open bracket 9 plus 16 close bracket', '√(9 + 16)', '5'],
      ['calculate log 1000', 'log(1000)', '3'],
      ['calculate natural log of e', 'ln(e)', '1'],
      ['calculate 2 pi', '2 × π', '6.28318530718'],
      ['calculate 2.5 times 4', '2.5 × 4', '10'],
    ];
    for (const [said, expr, answer] of cases) {
      expect(hearCalculator(said, false), said).toEqual({ kind: 'sum', expr });
      expect(evaluate(expr), said).toMatchObject({ ok: true, text: answer });
    }
  });

  it('while it is open, a sum on its own, "what is", and the keys', () => {
    expect(hearCalculator('45 divided by 3', true)).toEqual({ kind: 'sum', expr: '45 ÷ 3' });
    expect(hearCalculator("what's 2 to the power 10", true)).toEqual({ kind: 'sum', expr: '2^10' });
    expect(hearCalculator('equals', true)).toEqual({ kind: 'key', key: '=' });
    expect(hearCalculator('clear', true)).toEqual({ kind: 'key', key: 'clear' });
    expect(hearCalculator('backspace', true)).toEqual({ kind: 'key', key: 'back' });
    expect(hearCalculator('memory plus', true)).toEqual({ kind: 'key', key: 'M+' });
    expect(hearCalculator('memory minus', true)).toEqual({ kind: 'key', key: 'M−' });
    expect(hearCalculator('memory recall', true)).toEqual({ kind: 'key', key: 'MR' });
    expect(hearCalculator('memory clear', true)).toEqual({ kind: 'key', key: 'MC' });
    expect(hearCalculator('radians', true)).toEqual({ kind: 'angle', angle: 'rad' });
    expect(hearCalculator('switch to degrees', true)).toEqual({ kind: 'angle', angle: 'deg' });
  });

  it('while it is closed, these are left for the answer', () => {
    for (const s of ['45 divided by 3', 'what is 2 plus 2', 'clear', 'equals', 'degrees', 'the sky is blue', 'option B'])
      expect(hearCalculator(s, false), s).toBeNull();
    // "calculate" with something that is not a sum is dictation as usual.
    for (const s of ['calculate the area of the triangle', 'calculate x plus 2', 'calculate the current']) expect(hearCalculator(s, false), s).toBeNull();
  });

  it('while it is open, anything else is answered with a hint, never passed on', () => {
    expect(hearCalculator('the sky is blue', true)).toEqual({ kind: 'unclear', hint: CALC_HINT });
    expect(hearCalculator('option B', true)).toEqual({ kind: 'unclear', hint: CALC_HINT });
    expect(hearCalculator('next question', true)).toEqual({ kind: 'unclear', hint: CALC_HINT });
    expect(hearCalculator('calculate the area of the triangle', true)).toEqual({ kind: 'unclear', hint: SUM_HINT });
  });

  it('what the calculator has no key for is not a sum', () => {
    for (const s of ['x plus 2', 'cube root of 27', 'sin inverse of 0.5', 'log base 2 of 8', '5 factorial', 'integral of x'])
      expect(sumFromWords(s), s).toBeNull();
  });
});

const PAPER = [
  'title: GATE practice',
  'Q1 [1 marks] [mode: mcq]: The SI unit of charge is',
  'options: A) ampere | B) coulomb | C) volt | D) ohm',
  'Q2 [2 marks] [mode: msq]: Which are vectors?',
  'options: A) force | B) mass | C) velocity | D) time',
  'Q3 [2 marks] [mode: nat]: 6 V across 3 ohm drives a current, in amperes, of',
  'Q4 [2 marks] [mode: text]: State Ohm’s law.',
].join('\n');

async function exam(calculator: boolean) {
  resetExamState({ keepListening: true });
  await startSession({ ...defaultSetup(), paperText: PAPER, paper: parsePaper(PAPER).paper, calculator }, null);
}

async function say(...lines: string[]) {
  for (const line of lines) {
    submitTyped(line);
    await whenIdle();
  }
}

const answer = (qid: string) => session.value!.answers[qid];
const calcEvents = () => session.value!.events.filter((e) => e.type === 'calculator').map((e) => e.data);
const shown = () =>
  calc.value.shown && { expr: calc.value.shown.expr, result: calc.value.shown.result.ok ? calc.value.shown.result.text : calc.value.shown.result.error };

describe('by voice in an exam that allows it', () => {
  beforeEach(() => exam(true));
  afterEach(() => resetExamState({ keepListening: true }));

  it('multiple choice: the tick stays as it was while the calculator is open', async () => {
    await say('option B');
    expect(answer('Q1').choice).toBe('B');
    await say('calculator');
    expect(calc.value.open).toBe(true);
    await say('calculate 45 divided by 3');
    expect(shown()).toEqual({ expr: '45 ÷ 3', result: '15' });
    expect(chip.value?.text).toBe('45 ÷ 3 = 15');
    // Not a tick, not a move to another question, not words: all for the calculator.
    await say('option C', 'the answer is D', 'next question');
    expect(answer('Q1').choice).toBe('B');
    expect(session.value!.ui.current).toBe(0);
    expect(chip.value?.text).toBe(CALC_HINT);
    await say('close calculator');
    expect(calc.value.open).toBe(false);
    await say('option C');
    expect(answer('Q1').choice).toBe('C');
  });

  it('multiple select: the ticks stay as they were', async () => {
    await goToQuestion(1);
    await say('options A and C');
    expect(answer('Q2').choices).toEqual(['A', 'C']);
    await say('calculate 2 to the power 10', 'option B', 'clear response');
    expect(shown()).toEqual({ expr: '2^10', result: '1024' });
    expect(answer('Q2').choices).toEqual(['A', 'C']);
    await say('close calculator', 'add option B');
    expect(answer('Q2').choices).toEqual(['A', 'B', 'C']);
  });

  it('numerical answer: the number is never entered by the calculator', async () => {
    await goToQuestion(2);
    // "calculate" opens it and works the sum out at once.
    await say('calculate 6 divided by 3');
    expect(calc.value.open).toBe(true);
    expect(shown()).toEqual({ expr: '6 ÷ 3', result: '2' });
    expect(answer('Q3').number).toBeUndefined();
    // A number said while it is open is a sum for the calculator, not the answer.
    await say('2', 'the answer is 2');
    expect(answer('Q3').number).toBeUndefined();
    await say('close calculator', 'the answer is 2');
    expect(answer('Q3').number).toBe('2');
  });

  it('written answer: nothing said while it is open is written', async () => {
    await goToQuestion(3);
    await say('calculator', 'the current is proportional to the voltage', 'calculate 6 divided by 3');
    expect(JSON.stringify(answer('Q4').blocks)).not.toMatch(/current|6/);
    await say('close calculator', 'the current is proportional to the voltage');
    expect(JSON.stringify(answer('Q4').blocks)).toMatch(/current is proportional to the voltage/i);
    // Once closed, "calculate" with words that are not a sum is dictation.
    await say('calculate the resistance');
    expect(calc.value.open).toBe(false);
  });

  it('the keys by voice, and every use in the record', async () => {
    await say(
      'calculator',
      'radians',
      'calculate sin open bracket pi by 6 close bracket',
      'memory plus',
      'degrees',
      'calculate 5 divided by 0',
      'clear',
      'close calculator',
    );
    expect(calcEvents()).toEqual([
      { action: 'open', via: 'voice' },
      { action: 'angle', angle: 'rad', via: 'voice' },
      { action: 'evaluate', expression: 'sin(π ÷ 6)', result: '0.5', angle: 'rad', via: 'voice' },
      { action: 'memory', key: 'M+', value: '0.5', memory: '0.5', via: 'voice' },
      { action: 'angle', angle: 'deg', via: 'voice' },
      { action: 'evaluate', expression: '5 ÷ 0', error: 'Cannot divide by zero.', angle: 'deg', via: 'voice' },
      { action: 'close', via: 'voice' },
    ]);
    // Each line said is in the record too, just before what it did.
    const evs = session.value!.events;
    const sum = evs.findIndex((e) => e.type === 'calculator' && e.data.action === 'evaluate');
    expect(evs[sum - 1]).toMatchObject({ type: 'typed_input', data: { transcript: 'calculate sin open bracket pi by 6 close bracket' } });
  });
});

describe('by voice in an exam that does not allow it', () => {
  beforeEach(() => exam(false));
  afterEach(() => resetExamState({ keepListening: true }));

  it('"calculator" and "calculate" do not open it, and go on as they always did', async () => {
    await goToQuestion(3);
    await say('calculator', 'calculate 45 divided by 3');
    expect(calc.value.open).toBe(false);
    expect(calcEvents()).toEqual([]);
    await goToQuestion(0);
    await say('option B');
    expect(answer('Q1').choice).toBe('B');
  });
});
