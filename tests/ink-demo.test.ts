import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The front page's live example shows only what Bolpen really writes: each spoken phrase goes
// through the exam's own pipeline here, and the written line must match.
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

import { goToQuestion, resetExamState, session, startSession, submitTyped, whenIdle } from '../web/src/state/exam';
import { defaultSetup } from '../web/src/state/setup';
import { INK_EXAMPLES, INK_TIMING, nextStep } from '../web/src/ui/home/InkDemo';

beforeEach(() => resetExamState({ keepListening: true }));
afterEach(() => resetExamState({ keepListening: true }));

async function written(mode: 'text' | 'maths', lang: string, said: string): Promise<string> {
  await startSession(defaultSetup(), null);
  const qs = session.value!.paper.questions;
  const at = qs.findIndex((q) => q.mode === mode && q.lang === lang);
  expect(at, `a ${mode} question in ${lang}`).toBeGreaterThanOrEqual(0);
  await goToQuestion(at);
  submitTyped(said);
  await whenIdle();
  const a = session.value!.answers[qs[at].id];
  return JSON.stringify(a.blocks);
}

describe('the live example on the front page', () => {
  it('is what Bolpen writes for each phrase', async () => {
    const [text, maths, hindi] = INK_EXAMPLES;
    expect(await written('text', 'en', text.said)).toContain(JSON.stringify(text.wrote).slice(1, -1));
    expect(await written('text', 'hi', hindi.said)).toContain(JSON.stringify(hindi.wrote).slice(1, -1));
    // Shown as x² + 2x − 15 = 0, from this:
    expect(maths.wrote).toBe('x² + 2x − 15 = 0');
    expect(await written('maths', 'en', maths.said)).toContain('"latex":"x^{2}+2x-15=0"');
  });

  it('loops three examples: heard, then inked in 600 ms and held', () => {
    expect(INK_EXAMPLES).toHaveLength(3);
    expect(INK_TIMING.ink).toBe(600);
    expect(nextStep(0, 'heard')).toEqual({ i: 0, phase: 'inked', wait: INK_TIMING.ink + INK_TIMING.hold });
    expect(nextStep(0, 'inked')).toEqual({ i: 1, phase: 'heard', wait: INK_TIMING.heard });
    expect(nextStep(2, 'inked').i).toBe(0);
  });
});
