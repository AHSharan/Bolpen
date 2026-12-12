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
import { buildReplay, replayDiffers } from '../web/src/ui/sheet/replay';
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
    expect(replayDiffers(buildReplay(session.value!.paper, session.value!.events), session.value!.answers)).toEqual([]);
  });

  it('"cancel" leaves the answer alone', async () => {
    await type('replace you in sentence on');
    await type('cancel');
    expect(choice.value).toBeNull();
    expect(answer()).toBe('What you see is blue. What you hear is loud.');
  });

  it('"delete sentences 1 and 2" removes both, and one undo brings both back', async () => {
    await type('delete sentences on and to');
    expect(answer()).toBe('');
    expect(chip.value?.text).toBe('Deleted sentences 1 and 2');
    // The answer sheet's replay rebuilds the same answer from the signed log.
    expect(replayDiffers(buildReplay(session.value!.paper, session.value!.events), session.value!.answers)).toEqual([]);
    await type('undo');
    expect(answer()).toBe('What you see is blue. What you hear is loud.');
  });

  it('"delete sentence 12" in a two-sentence answer means 1 and 2; "47" asks first', async () => {
    await type('delete sentence 12');
    expect(answer()).toBe('');
    await type('undo');
    await type('delete sentence 47');
    expect(choice.value?.prompt).toBe('Did you mean sentences 4 and 7? Say yes or no.');
    await type('yes');
    expect(choice.value).toBeNull();
    expect(answer()).toBe('What you see is blue. What you hear is loud.');
    expect(chip.value?.text).toContain('There is no sentence 4 or 7');
  });

  it('an edit command it does not understand writes nothing', async () => {
    await type('change sentence 2');
    expect(answer()).toBe('What you see is blue. What you hear is loud.');
    expect(chip.value?.text).toContain('literally');
  });
});
