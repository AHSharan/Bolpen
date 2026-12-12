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
import { chip, engine, paused, resetExamState, session, startSession, submitTyped, whenIdle } from '../web/src/state/exam';
import { ROUGH_MODES, roughStep } from '../web/src/state/exam-rough';
import { statusCounts } from '../web/src/state/palette';
import { defaultSetup } from '../web/src/state/setup';
import { parsePaper } from '../web/src/paper/parse';
import { route } from '../web/src/router';
import { stringsFor } from '../web/src/ui/i18n';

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

  it("the switches' names work when said, in every language", () => {
    for (const lang of ['en', 'hi', 'mr', 'te', 'gu', 'kn'] as const) {
      const t = stringsFor(lang);
      expect(roughStep(t.modeName.maths, 'text'), lang).toBe('maths');
      expect(roughStep(t.modeName.diagram, 'text'), lang).toBe('diagram');
      expect(roughStep(t.writingSwitch, 'maths'), lang).toBe('writing');
      // While writing, the word for writing is a word to write.
      expect(roughStep(t.writingSwitch, 'text'), lang).toBeNull();
    }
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

// Writing, Maths and Diagram work in the rough space of every kind of question, and nothing
// worked out there can change the answer.
describe('maths and diagrams in rough work, on every type of question', () => {
  const PAPER = [
    'Q1 [1 marks] [lang: en] [mode: mcq]: 45 divided by 3 is',
    'options: A) 12 | B) 15 | C) 18 | D) 5',
    'Q2 [2 marks] [lang: en] [mode: msq]: Which are vectors?',
    'options: A) force | B) mass | C) velocity | D) time',
    'Q3 [2 marks] [lang: en] [mode: nat]: A cell of 12 V drives 4 A. Find the resistance in ohm.',
    'Q4 [2 marks] [lang: en] [mode: text]: State Ohm’s law.',
  ].join('\n');
  beforeEach(async () => {
    resetExamState({ keepListening: true });
    route.value = '/exam';
    await startSession({ ...defaultSetup(), paper: parsePaper(PAPER).paper }, null);
  });
  afterEach(() => resetExamState({ keepListening: true }));

  const maths = (a: Answer) => a.blocks.flatMap((b) => (b.kind === 'math' ? b.lines.map((l) => l.latex) : []));
  const written = (a: Answer) => a.blocks.flatMap((b) => (b.kind === 'text' ? b.paragraphs.flatMap((p) => p.sentences.map((x) => x.text)) : []));
  const answered = (a: Answer) => ({ choice: a.choice, choices: a.choices, number: a.number });

  it.each([
    ['multiple choice', 1, ['option B'], { choice: 'B' }],
    ['multiple select', 2, ['options A and C'], { choices: ['A', 'C'] }],
    ['numerical', 3, ['3'], { number: '3' }],
  ] as const)('%s: a line of maths, a diagram, back to writing, and the answer stays as it was', async (_name, n, answer, want) => {
    await say(`go to question ${n}`, ...answer);
    const a = () => s().answers[`Q${n}`];
    const before = answered(a());
    expect(before).toMatchObject(want);

    await say('maths', '45 divided by 3 equals 15');
    expect(s().ui.mode).toBe('maths');
    expect(maths(a())).toHaveLength(1);
    expect(maths(a())[0].replace(/\s+/g, '')).toBe('45\\div3=15');

    await say('add a diagram', 'point A at B2', 'point B at E2', 'line from A to B');
    expect(s().ui.mode).toBe('diagram');
    expect(diagrams(a())).toHaveLength(1);
    expect(diagrams(a())[0].scene.items).toHaveLength(3);

    await say('back to writing', 'so it is fifteen full stop');
    expect(s().ui.mode).toBe('text');
    expect(written(a()).join(' ')).toMatch(/so it is fifteen\./i);

    expect(kinds(a())).toEqual(['math', 'diagram', 'text']);
    expect(answered(a())).toEqual(before);

    // In the record, all of it, and the answer still counts as given.
    const types = s().events.filter((e) => e.questionId === `Q${n}`).map((e) => e.type);
    expect(types).toEqual(expect.arrayContaining(['mode_switch', 'math_append', 'diagram_op', 'content_append']));
    expect((await verifyChain(s().header, s().events)).ok).toBe(true);
    expect(hasAnswer(s().paper.questions[n - 1], a())).toBe(true);
  });

  it('working in maths or on a diagram never ticks an option or enters a number', async () => {
    // Multiple choice: a letter on its own is algebra here.
    await say('option B', 'maths', 'b', 'next step', 'it is a');
    expect(s().answers.Q1.choice).toBe('B');
    expect(maths(s().answers.Q1).length).toBeGreaterThan(0);
    // Multiple select: "plus b" goes on with the line, and "remove a" is about the drawing.
    await say('go to question 2', 'options A and C', 'maths', 'a', 'plus b');
    expect(s().answers.Q2.choices).toEqual(['A', 'C']);
    await say('add a diagram', 'point A at B2', 'remove a');
    expect(s().answers.Q2.choices).toEqual(['A', 'C']);
    // Numerical: a number on its own is a line of working.
    await say('go to question 3', '3', 'maths', '12 divided by 4', 'next step', '15');
    expect(s().answers.Q3.number).toBe('3');
    expect(maths(s().answers.Q3)).toHaveLength(2);
  });

  it('naming the option or the answer still answers from there', async () => {
    await say('maths', '45 divided by 3 equals 15', 'option B');
    expect(s().answers.Q1.choice).toBe('B');
    await say('go to question 2', 'maths', 'a plus b', 'options A and C');
    expect(s().answers.Q2.choices).toEqual(['A', 'C']);
    await say('go to question 3', 'maths', '12 divided by 4', 'the answer is 3');
    expect(s().answers.Q3.number).toBe('3');
    expect(s().ui.mode).toBe('maths');
  });

  it('coming back to a choice or number question lands on its answer, so "b" and "15" answer it', async () => {
    await say('maths', '45 divided by 3', 'next question', 'go to question 1');
    expect(s().ui.mode).toBe('text');
    await say('b');
    expect(s().answers.Q1.choice).toBe('B');
    expect(maths(s().answers.Q1)).toHaveLength(1);
  });

  it('no word is marked to check in rough work, though it is on an answer', async () => {
    const speak = async (text: string) => {
      engine.onFinal({ transcript: text, alternatives: [text, text.replace('scattering', 'shattering')], confidence: 0.2, startMs: 0, endMs: 1, lang: 'en-IN' });
      await new Promise((r) => setTimeout(r, 20));
      await whenIdle();
    };
    const marked = (a: Answer) => a.blocks.flatMap((b) => (b.kind === 'text' ? b.paragraphs.flatMap((p) => p.sentences.flatMap((x) => x.uncertain)) : []));
    await speak('light is scattering in the air');
    expect(written(s().answers.Q1).length).toBe(1);
    expect(marked(s().answers.Q1)).toEqual([]);
    await say('go to question 4', 'rough work');
    await speak('light is scattering in the air');
    expect(marked(rough('Q4'))).toEqual([]);
    await say('back to answer');
    await speak('light is scattering in the air');
    expect(marked(s().answers.Q4).length).toBeGreaterThan(0);
  });

  it('a written question has the same three in its rough work', async () => {
    await say('go to question 4', 'rough work', 'maths', '45 divided by 3 equals 15', 'add a diagram', 'point A at B2', 'back to writing', 'done full stop');
    expect(kinds(rough('Q4'))).toEqual(['math', 'diagram', 'text']);
    expect(s().answers.Q4.blocks).toEqual([]);
  });

  it('the switches above the rough work: Diagram goes back to the last drawing, and adds no empty one', async () => {
    const tap = async (mode: 'text' | 'maths' | 'diagram') => {
      const b = ROUGH_MODES.find((x) => x.mode === mode)!;
      submitTyped(b.say, 'tap');
      await whenIdle();
      expect(s().ui.mode).toBe(mode);
    };
    await tap('diagram');
    await tap('maths');
    await tap('diagram');
    expect(s().answers.Q1.blocks).toEqual([]);
    await say('point A at B2');
    await tap('text');
    await say('a note full stop');
    await tap('diagram');
    await say('point B at C3');
    expect(diagrams(s().answers.Q1)).toHaveLength(1);
    expect(diagrams(s().answers.Q1)[0].scene.items).toHaveLength(2);
    expect(written(s().answers.Q1)).toEqual(['A note.']);
  });
});
