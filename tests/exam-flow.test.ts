import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The exam state through whole steps a student takes, with a few page globals and no IndexedDB
// (the same way the lock and full-stop tests run it).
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

import { answerToSpeech } from '../web/src/state/editor';
import { confirmPrompt, resetExamState, session, startSession, submitTyped, whenIdle } from '../web/src/state/exam';
import { defaultSetup } from '../web/src/state/setup';
import { route } from '../web/src/router';

const say = async (...lines: string[]) => {
  for (const l of lines) submitTyped(l);
  await whenIdle();
};
const firstAnswer = () => answerToSpeech(session.value!.answers[session.value!.paper.questions[0].id]);

describe('submitting', () => {
  beforeEach(async () => {
    resetExamState({ keepListening: true });
    route.value = '/exam';
    await startSession(defaultSetup(), null);
  });
  afterEach(() => resetExamState({ keepListening: true }));

  it('going back to the exam from the review page cancels "are you sure?", so speech is written again', async () => {
    await say('submit exam');
    expect(confirmPrompt.value?.kind).toBe('submit');
    route.value = '/review';
    // The review page's "Back to the exam" button, or the browser's Back.
    route.value = '/exam';
    expect(confirmPrompt.value).toBeNull();
    await say('the sky is blue full stop');
    expect(firstAnswer()).toBe('The sky is blue.');
    expect(session.value!.submitted).toBe(false);
  });

  it('on the review page, "are you sure?" still takes only "yes submit" or "no"', async () => {
    await say('submit exam');
    route.value = '/review';
    await say('the sky is blue full stop');
    expect(firstAnswer()).toBe('');
    expect(confirmPrompt.value?.kind).toBe('submit');
    await say('no');
    expect(confirmPrompt.value).toBeNull();
  });
});
