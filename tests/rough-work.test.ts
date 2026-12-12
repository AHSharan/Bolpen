import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Diagrams and maths in rough work, through the typed pipeline (the same steps as speech), with a
// few page globals and no IndexedDB, as the other exam-state tests run it.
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

import { roughKey, type Answer, type DiagramBlock } from '@shared/answers';
import { verifyChain } from '@shared/chain';
import { answerToSpeech, hasAnswer, isAnswered } from '../web/src/state/editor';
import { chip, paused, resetExamState, session, startSession, submitTyped, whenIdle } from '../web/src/state/exam';
import { roughStep } from '../web/src/state/exam-rough';
import { statusCounts } from '../web/src/state/palette';
import { defaultSetup } from '../web/src/state/setup';
import { parsePaper } from '../web/src/paper/parse';
import { route } from '../web/src/router';

const say = async (...lines: string[]) => {
  for (const l of lines) submitTyped(l);
  await whenIdle();
};
const s = () => session.value!;
const rough = (qid = 'Q1'): Answer => s().answers[roughKey(qid)];
const kinds = (a: Answer) => a.blocks.map((b) => b.kind);
const diagrams = (a: Answer) => a.blocks.filter((b): b is DiagramBlock => b.kind === 'diagram');

describe('rough-work steps (pure)', () => {
  it.each([
    ['add a diagram', 'text', 'diagram'],
    ['Add a diagram.', 'maths', 'diagram'],
    ['diagram', 'text', 'diagram'],
    ['next diagram', 'diagram', 'next_diagram'],
    ['another diagram', 'text', 'next_diagram'],
    ['back to writing', 'diagram', 'writing'],
    ['back to writing', 'maths', 'writing'],
    ['next', 'diagram', 'writing'],
    ['Next.', 'maths', 'writing'],
    ['maths', 'text', 'maths'],
    ['math', 'diagram', 'maths'],
    ['um maths', 'text', 'maths'],
    ['अगला चित्र', 'diagram', 'next_diagram'],
  ] as const)('"%s" in %s mode is %s', (said, mode, step) => {
    expect(roughStep(said, mode)).toBe(step);
  });

  it('a lone "next" or "writing" while writing, or "diagram" while drawing, is left to the interpreter', () => {
    expect(roughStep('next', 'text')).toBeNull();
    expect(roughStep('writing', 'text')).toBeNull();
    expect(roughStep('diagram', 'diagram')).toBeNull();
    // Said in full, they are steps anywhere.
    expect(roughStep('back to writing', 'text')).toBe('writing');
    expect(roughStep('add a diagram', 'diagram')).toBe('diagram');
  });

  it('words that only mention a diagram or maths are not steps', () => {
    for (const said of ['next question', 'next step', 'diagram mode', 'the diagram shows a cell', 'maths is fun', 'point A at C3', 'rough work']) {
      expect(roughStep(said, 'text'), said).toBeNull();
      expect(roughStep(said, 'diagram'), said).toBeNull();
    }
  });
});

describe('diagrams and maths in rough work', () => {
  beforeEach(async () => {
    resetExamState({ keepListening: true });
    route.value = '/exam';
    await startSession(defaultSetup(), null);
  });
  afterEach(() => resetExamState({ keepListening: true }));

  it('"add a diagram" shows a grid where diagram commands draw', async () => {
    await say('rough work', 'add a diagram');
    expect(s().ui.mode).toBe('diagram');
    expect(kinds(rough())).toEqual(['diagram']);
    await say('point A at B2', 'point B at F2', 'line AB');
    const d = diagrams(rough());
    expect(d).toHaveLength(1);
    expect(d[0].scene.items.length).toBeGreaterThanOrEqual(3);
    expect(d[0].steps).toHaveLength(3);
    expect(chip.value?.text).toContain('line AB');
  });

  it('"next diagram" adds another; commands draw on the newest one only', async () => {
    await say('rough work', 'add a diagram', 'point A at B2', 'point B at F2', 'next diagram');
    expect(diagrams(rough())).toHaveLength(2);
    expect(chip.value?.text).toContain('diagram 2');
    await say('grid 15 by 15', 'point P at C3');
    const [first, second] = diagrams(rough());
    expect(first.scene.items).toHaveLength(2);
    expect(second.scene.items).toHaveLength(1);
    expect(second.scene.frame).toMatchObject({ kind: 'grid', cols: 15, rows: 15 });
    expect(first.scene.frame).not.toMatchObject({ cols: 15 });
    // A third, and undo takes back only the last drawing step.
    await say('next diagram', 'point Q at D4', 'undo');
    expect(diagrams(rough())).toHaveLength(3);
    expect(diagrams(rough())[2].scene.items).toHaveLength(0);
    expect(diagrams(rough())[1].scene.items).toHaveLength(1);
  });

  it('"next diagram" on a grid with nothing drawn yet does not add an empty one', async () => {
    await say('rough work', 'add a diagram', 'next diagram');
    expect(diagrams(rough())).toHaveLength(1);
    expect(chip.value?.kind).toBe('hint');
  });

  it('"back to writing" or "next" returns to text; "maths" switches to maths; everything stays in order', async () => {
    await say('rough work', 'the sides are 6 and 8 full stop', 'add a diagram', 'point A at B2', 'point B at F2', 'back to writing');
    expect(s().ui.mode).toBe('text');
    await say('so the hypotenuse is 10 full stop', 'maths');
    expect(s().ui.mode).toBe('maths');
    await say('x squared equals 100');
    await say('diagram', 'point C at D5', 'next');
    expect(s().ui.mode).toBe('text');
    await say('done full stop');
    expect(kinds(rough())).toEqual(['text', 'diagram', 'text', 'math', 'diagram', 'text']);
    const text = answerToSpeech(rough());
    expect(text).toContain('The sides are 6 and 8.');
    expect(text).toContain('So the hypotenuse is 10.');
    expect(text).toContain('Done.');
    // In rough work a lone "next" while writing is a word, as before, not a move.
    expect(s().ui.current).toBe(0);
  });

  it('a grid left before anything is drawn on it is taken back, and "undo" does not have to step over it', async () => {
    await say('rough work', 'first line full stop', 'add a diagram', 'back to writing');
    expect(kinds(rough())).toEqual(['text']);
    await say('undo');
    expect(rough().blocks).toHaveLength(0);
    // The same when going back to the answer.
    await say('add a diagram', 'back to answer');
    expect(rough().blocks).toHaveLength(0);
    expect(s().ui.rough).toBe(false);
  });

  it('rough work stays unmarked, and every step is in the signed record', async () => {
    await say('rough work', 'add a diagram', 'point A at B2', 'next diagram', 'point B at C3', 'maths', 'x equals 4', 'back to answer');
    // The question itself is still not answered: rough work is never the answer.
    const q1 = s().paper.questions[0];
    expect(hasAnswer(q1, s().answers.Q1)).toBe(false);
    expect(statusCounts(s().paper.questions, s())).toMatchObject({ answered: 0 });
    // The rough work is kept, with both diagrams and the maths, for the answer sheet.
    expect(isAnswered(rough())).toBe(true);
    expect(kinds(rough())).toEqual(['diagram', 'diagram', 'math']);
    // Through the same events as before: each drawing step, each switch, on the rough-work key.
    const ev = s().events;
    const rk = roughKey('Q1');
    expect(ev.filter((e) => e.type === 'diagram_op' && e.questionId === rk && (e.data as any).ok)).toHaveLength(2);
    expect(ev.filter((e) => e.type === 'mode_switch' && e.questionId === rk).map((e) => (e.data as any).mode)).toEqual(['diagram', 'diagram', 'maths']);
    expect(ev.filter((e) => e.type === 'math_append' && e.questionId === rk)).toHaveLength(1);
    expect(ev.some((e) => e.questionId === 'Q1' && ['diagram_op', 'mode_switch', 'math_append'].includes(e.type))).toBe(false);
    expect((await verifyChain(s().header, ev)).ok).toBe(true);
  });

  it('on the answer itself these words change nothing about rough work', async () => {
    await say('add a diagram');
    expect(s().ui.rough).toBeFalsy();
    expect(s().ui.mode).toBe('text');
    expect(s().answers[roughKey('Q1')]).toBeUndefined();
  });

  it('nothing happens while listening is paused', async () => {
    await say('rough work');
    paused.value = true;
    await say('add a diagram');
    paused.value = false;
    expect(s().ui.mode).toBe('text');
    expect(diagrams(rough())).toHaveLength(0);
  });

  it('the answer diagram is unchanged: one diagram, drawn on as before', async () => {
    await say('question 5', 'point A at B2', 'point B at F2');
    const d = diagrams(s().answers.Q5);
    expect(d).toHaveLength(1);
    expect(d[0].scene.items).toHaveLength(2);
  });
});

describe('rough work under a multiple-choice question', () => {
  beforeEach(async () => {
    resetExamState({ keepListening: true });
    route.value = '/exam';
    const { paper } = parsePaper(
      'Q1 [1 marks] [lang: en] [mode: mcq]: What is sin 30°?\noptions: A) 0 | B) 1/2 | C) 1 | D) 2\nQ2 [2 marks] [lang: en] [mode: text]: State Ohm’s law.',
    );
    await startSession({ ...defaultSetup(), paper }, null);
  });
  afterEach(() => resetExamState({ keepListening: true }));

  it('a diagram drawn under the options is rough work; "next" returns to writing, then moves on', async () => {
    await say('add a diagram', 'point A at B2', 'next diagram', 'point B at C3');
    expect(diagrams(s().answers.Q1)).toHaveLength(2);
    expect(hasAnswer(s().paper.questions[0], s().answers.Q1)).toBe(false);
    await say('next');
    expect(s().ui.mode).toBe('text');
    expect(s().ui.current).toBe(0);
    await say('option B', 'next');
    expect(s().answers.Q1.choice).toBe('B');
    expect(s().ui.current).toBe(1);
  });
});
