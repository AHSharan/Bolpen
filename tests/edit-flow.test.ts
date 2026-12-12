import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The exam state runs here without a browser: a few page globals, and no IndexedDB.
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

import { chip, currentQuestion, resetExamState, session, startSession, submitTyped, whenIdle } from '../web/src/state/exam';
import { choice } from '../web/src/state/exam-edit';
import { defaultSetup } from '../web/src/state/setup';
import { allSentences } from '../web/src/state/textedit';

const answer = () =>
  allSentences(session.value!.answers[currentQuestion.value!.id])
    .map((s) => s.text)
    .join(' ');
const type = async (text: string) => {
  submitTyped(text);
  await whenIdle();
};

describe('editing sentences by number in an exam', () => {
  beforeEach(async () => {
    resetExamState({ keepListening: true });
    await startSession({ ...defaultSetup(), pauseFullStops: false }, null);
    await type('what you see is blue full stop what you hear is loud full stop');
  });
  afterEach(() => resetExamState({ keepListening: true }));

  it('"replace what in sentence 2" asks with what, and the next words replace it there only', async () => {
    expect(answer()).toBe('What you see is blue. What you hear is loud.');
    await type('replace what in sentence to');
    expect(choice.value?.prompt).toMatch(/^Replace "What" with what\?/);
    expect(answer()).toBe('What you see is blue. What you hear is loud.');
    await type('Everything');
    expect(choice.value).toBeNull();
    expect(answer()).toBe('What you see is blue. Everything you hear is loud.');
    expect(chip.value?.text).toContain('in sentence 2');
  });

  it('"cancel" leaves the answer alone', async () => {
    await type('replace you in sentence on');
    await type('cancel');
    expect(choice.value).toBeNull();
    expect(answer()).toBe('What you see is blue. What you hear is loud.');
  });

  it('an edit command it does not understand writes nothing', async () => {
    await type('change sentence 2');
    expect(answer()).toBe('What you see is blue. What you hear is loud.');
    expect(chip.value?.text).toContain('literally');
  });
});
