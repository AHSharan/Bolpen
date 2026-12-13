import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Moving between parts through the whole exam, not only the interpreter: other things listen
// first (rough work's "maths", the calculator, Settings), and must leave a part's name alone.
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

import { chip, resetExamState, session, startSession, submitTyped, whenIdle } from '../web/src/state/exam';
import { defaultSetup } from '../web/src/state/setup';
import { parsePaper } from '../web/src/paper/parse';
import { SAMPLE_PAPERS } from '../web/src/paper/sample';
import { route } from '../web/src/router';

const say = async (...lines: string[]) => {
  for (const l of lines) submitTyped(l);
  await whenIdle();
};
const s = () => session.value!;
const at = () => s().paper.questions[s().ui.current].id;
const start = async (source: string) => {
  resetExamState({ keepListening: true });
  route.value = '/exam';
  const { paper, errors } = parsePaper(source);
  expect(errors).toEqual([]);
  await startSession({ ...defaultSetup(), paper }, null);
};

describe('a paper in parts, through the exam', () => {
  beforeEach(() => start(SAMPLE_PAPERS.find((p) => p.id === 'jee')!.text));
  afterEach(() => resetExamState({ keepListening: true }));

  it.each([
    ['go to part B', 'Q7'],
    ['chemistry', 'Q7'],
    ['mathematics', 'Q13'],
    ['Mathematics.', 'Q13'],
    ['go to maths', 'Q13'],
    ['go to mathematics', 'Q13'],
    ['next section', 'Q5'],
    ['section B of chemistry', 'Q11'],
  ])('"%s" moves to %s', async (said, to) => {
    await say(said);
    expect(at()).toBe(to);
    expect(chip.value?.text).toContain('moved to');
    // Nothing of it is written, in the answer or the rough work.
    expect(JSON.stringify(s().answers)).not.toMatch(/mathem|chemis|section|part/i);
  });

  it('"maths" is the name on the rough work switch, so it stays here and turns maths on', async () => {
    await say('maths');
    expect(at()).toBe('Q1');
    expect(s().ui.mode).toBe('maths');
    await say('45 divided by 3 equals 15');
    expect(s().answers.Q1.blocks.some((b) => b.kind === 'math')).toBe(true);
    // From there too, the tab's own name goes to the tab.
    await say('mathematics');
    expect(at()).toBe('Q13');
  });

  it('answers are still answers on the way', async () => {
    await say('option B', 'next section', '40', 'mathematics', 'option D', 'physics');
    expect(at()).toBe('Q1');
    expect(s().answers.Q1.choice).toBe('B');
    expect(s().answers.Q5.number).toBe('40');
    expect(s().answers.Q13.choice).toBe('D');
  });
});

describe('where "mathematics" is not a tab', () => {
  afterEach(() => resetExamState({ keepListening: true }));
  it('it turns maths on in the rough work, as before', async () => {
    await start('Q1 [mode: mcq]: Pick one.\noptions: A) a | B) b');
    await say('mathematics');
    expect(s().ui.mode).toBe('maths');
  });
  it('and in a written question’s rough work, on a paper that has the tab', async () => {
    await start('part: Physics\nQ1: Why?\npart: Mathematics\nQ2: How?');
    await say('rough work', 'mathematics');
    expect([at(), s().ui.mode]).toEqual(['Q1', 'maths']);
  });
});
