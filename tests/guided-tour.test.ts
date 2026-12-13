import { beforeEach, describe, expect, it, vi } from 'vitest';

// The tour, the demo script and the sample exam belong together: the tour's lines finish each of its
// steps on the paper the sample exam really opens with. No page: the exam's own code, with typed lines.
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
import { sampleCentre } from '../server/centre';
import { parsePaper } from '../web/src/paper/parse';
import { CLASS10_DEMO_TEXT, SAMPLE_PAPER_TEXT, SAMPLE_PAPERS } from '../web/src/paper/sample';
import { confirmPrompt, goToQuestion, resetExamState, session, startSession, submitTyped, whenIdle } from '../web/src/state/exam';
import { answerToSpeech } from '../web/src/state/editor';
import { DEMO_LINES, demoPaperOpen, STEPS } from '../web/src/state/guide';
import { defaultSetup, demoSetup, isOldSample, sampleSetup } from '../web/src/state/setup';
import { route } from '../web/src/router';
import { calc } from '../web/src/state/exam-calc';

const say = async (line: string) => {
  submitTyped(line, 'guide');
  await whenIdle();
};
const answer = (n: number) => {
  const s = session.value!;
  return s.answers[s.paper.questions[n - 1].id];
};

beforeEach(async () => {
  resetExamState({ keepListening: true });
  route.value = '/exam';
  await startSession(demoSetup(), null);
});

describe('the guided tour', () => {
  it('runs on the sample exam, and on no other paper', async () => {
    expect(demoPaperOpen()).toBe(true);
    // The demo room's exam has the same paper: the tour stays out of it.
    await startSession({ ...demoSetup(), centre: { examId: 'e-today', studentId: 's01' } }, null);
    expect(demoPaperOpen()).toBe(false);
    await startSession(defaultSetup(), null);
    expect(demoPaperOpen()).toBe(false);
  });

  const onQuestions = STEPS.filter((s) => s.question !== undefined);

  it('has one step for each question', () => {
    expect(onQuestions.map((s) => s.question)).toEqual(session.value!.paper.questions.map((_, i) => i));
  });

  it.each(onQuestions.map((s) => [s.title, s] as const))('%s: its lines finish the step', async (_title, step) => {
    goToQuestion(step.question!);
    await whenIdle();
    expect(step.done()).toBe(false);
    for (const line of step.say) await say(line);
    expect(step.done()).toBe(true);
    expect(calc.value.open).toBe(false);
  });
});

describe('the demo script', () => {
  it('answers every question of the sample exam', async () => {
    const submit = DEMO_LINES.indexOf('submit exam');
    expect(submit).toBeGreaterThan(0);
    for (const line of DEMO_LINES.slice(0, submit)) await say(line);
    expect(confirmPrompt.value).toBeNull();
    expect(answerToSpeech(answer(1))).toBe(
      'We see lightning before we hear thunder because light travels much faster than sound. Light travels at 3 × 10⁸ m/s, but sound travels at only 340 metres per second. So the sound of thunder reaches us later than the light.',
    );
    expect(answerToSpeech(answer(3))).toContain('Triangle 1 ABC. Angle ABC, 90 degrees.');
    expect(answer(4).choice).toBe('B');
    expect(answer(5).number).toBe('60');
    expect(answerToSpeech(answer(6))).toBe('Point 1. Turn off the tap while brushing your teeth. Point 2. Use a bucket and a mug instead of a shower.');
  });
});

describe('what a visitor sees', () => {
  it('no sample paper on offer, and no exam of the demo centre, has the old first question', () => {
    const shown = [...SAMPLE_PAPERS.map((p) => p.text), ...sampleCentre().papers.map((p) => JSON.stringify(p)), sampleSetup().paperText, demoSetup().paperText, ...DEMO_LINES];
    expect(shown.filter((t) => /rayleigh/i.test(t))).toEqual([]);
  });

  it('an older demo paper saved in the browser is replaced; a paper written by a person is kept', () => {
    const saved = (paperText: string) => ({ ...defaultSetup(), paperText, paper: parsePaper(paperText).paper });
    expect(isOldSample(saved(SAMPLE_PAPER_TEXT))).toBe(true);
    expect(isOldSample(saved(CLASS10_DEMO_TEXT))).toBe(false);
    for (const p of SAMPLE_PAPERS) expect(isOldSample(saved(p.text)), p.id).toBe(false);
    expect(isOldSample(saved('title: Class X Physics\nQ1 [2 marks]: State the law of reflection.'))).toBe(false);
  });
});
