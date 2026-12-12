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
import { interpret } from '../web/src/interpreter';
import { onReview } from '../web/src/state/exam-review';
import { stringsFor } from '../web/src/ui/i18n';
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

  it('submitting opens the review page and asks nothing; "hand in my answers" there asks "are you sure?"', async () => {
    await say('the sky is blue full stop', 'submit exam');
    expect(confirmPrompt.value).toBeNull();
    route.value = '/review';
    await say('yes submit');
    expect(session.value!.submitted).toBe(false);
    await say('hand in my answers');
    expect(confirmPrompt.value?.kind).toBe('submit');
    expect(firstAnswer()).toBe('The sky is blue.');
  });

  it('going back to the exam from the review page cancels "are you sure?", so speech is written again', async () => {
    await say('submit exam');
    route.value = '/review';
    await say('hand in my answers');
    expect(confirmPrompt.value?.kind).toBe('submit');
    // The review page's "Back to the exam" button, or the browser's Back.
    route.value = '/exam';
    expect(confirmPrompt.value).toBeNull();
    await say('the sky is blue full stop');
    expect(firstAnswer()).toBe('The sky is blue.');
    expect(session.value!.submitted).toBe(false);
  });

  it('looking over the answers asks nothing; "are you sure?" comes only after asking to submit', async () => {
    await say('the sky is blue full stop', 'review my answers');
    route.value = '/review';
    expect(confirmPrompt.value).toBeNull();
    // "Yes submit" answers no question yet, and dictation has no answer on this page to go into.
    await say('yes submit', 'the grass is green full stop');
    expect(session.value!.submitted).toBe(false);
    expect(firstAnswer()).toBe('The sky is blue.');
    expect(route.value).toBe('/review');
    await say('submit exam');
    expect(confirmPrompt.value?.kind).toBe('submit');
  });

  it('from the review page, a question or "back to the exam" goes back to writing', async () => {
    await say('review my answers');
    route.value = '/review';
    await say('back to the exam');
    expect(route.value).toBe('/exam');
    route.value = '/review';
    await say('question 2');
    expect(route.value).toBe('/exam');
    expect(session.value!.ui.current).toBe(1);
  });

  it("the review page's buttons work by voice in every language", () => {
    for (const lang of ['en', 'hi', 'mr', 'te', 'gu', 'kn'] as const) {
      const t = stringsFor(lang);
      const read = (w: string) => interpret(w, { mode: 'text', lang, paused: false, awaiting: null, spelling: false });
      expect(read(t.submitExam), lang).toMatchObject({ type: 'command', id: 'submit' });
      expect(onReview(read(t.backToExam), t.backToExam, lang), lang).toBe('back');
      expect(read(t.handIn), lang).toMatchObject({ type: 'command', id: 'submit' });
      expect(t.reviewNext.toLowerCase(), lang).toContain(t.handIn.toLowerCase());
      expect(t.reviewNext.toLowerCase(), lang).toContain(t.backToExam.toLowerCase());
    }
  });

  it('on the review page, "are you sure?" still takes only "yes submit" or "no"', async () => {
    await say('submit exam');
    route.value = '/review';
    await say('hand in my answers');
    await say('the sky is blue full stop');
    expect(firstAnswer()).toBe('');
    expect(confirmPrompt.value?.kind).toBe('submit');
    await say('no');
    expect(confirmPrompt.value).toBeNull();
  });
});
