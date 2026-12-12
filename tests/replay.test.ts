import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The exam replay on the answer sheet: each answer rebuilt from the event log, as it stood at any
// step. The exam runs here without a browser (as in the exam-flow tests), and the replay must give
// back what the exam screen showed after every line the student said.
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

import type { Answers } from '../shared/answers';
import { makeEvent, type BolpenEvent, type EventInput } from '../shared/events';
import { parsePaper } from '../web/src/paper/parse';
import { answerToSpeech } from '../web/src/state/editor';
import { engine, resetExamState, session, startSession, submitTyped, undoFromChip, whenIdle } from '../web/src/state/exam';
import { PAUSE_FULL_STOP_MS } from '../web/src/state/pause-stop';
import { defaultSetup } from '../web/src/state/setup';
import { answerLabel, answerShape, buildReplay, replayDiffers, type ReplayStep } from '../web/src/ui/sheet/replay';

/** The step showing the log up to (and including) event number `seq`. */
const stepAt = (steps: ReplayStep[], seq: number) => [...steps].reverse().find((s) => s.seq <= seq)!;

/** Says each line, keeping what every answer looked like after it and how long the log was. */
async function record(lines: (string | (() => Promise<unknown>))[]) {
  const seen: { line: string; seq: number; answers: Answers }[] = [];
  for (const l of lines) {
    if (typeof l === 'string') submitTyped(l);
    else await l();
    await whenIdle();
    const s = session.value!;
    seen.push({ line: typeof l === 'string' ? l : 'action', seq: s.events.length - 1, answers: s.answers });
  }
  return seen;
}

/** Every answer the replay rebuilt matches the one the exam had at that moment. */
function expectSameAtEveryStep(seen: Awaited<ReturnType<typeof record>>) {
  const s = session.value!;
  const steps = buildReplay(s.paper, s.events);
  for (const snap of seen) {
    const step = stepAt(steps, snap.seq);
    for (const [key, a] of Object.entries(snap.answers)) expect(answerShape(step.answers[key]), `${key} after "${snap.line}"`).toBe(answerShape(a));
  }
  expect(replayDiffers(steps, s.answers)).toEqual([]);
  return steps;
}

describe('rebuilding answers from a real exam log', () => {
  beforeEach(async () => {
    resetExamState({ keepListening: true });
    await startSession(defaultSetup(), null);
  });
  afterEach(() => resetExamState({ keepListening: true }));

  it('dictation, punctuation, fixes, undo and redo: every step as it stood', async () => {
    const seen = await record([
      'the sky is red full stop',
      'replace red with blue',
      'new paragraph',
      'light of short wavelength scatters more',
      'full stop',
      'delete last word',
      'undo',
      'redo',
      'undo',
      'it reaches our eyes from every direction full stop',
      'scratch that',
      'new line',
      'rayleigh scattering explains it full stop',
      'delete last sentence',
      'first point blue light scatters most full stop',
    ]);
    const steps = expectSameAtEveryStep(seen);
    const q1 = (i: number) => answerToSpeech(stepAt(steps, seen[i].seq).answers.Q1);
    expect(q1(0)).toBe('The sky is red.');
    expect(q1(1)).toBe('The sky is blue.');
    expect(q1(5)).toBe('The sky is blue. Light of short wavelength scatters');
    expect(q1(6)).toBe('The sky is blue. Light of short wavelength scatters more.');
  });

  it('editing in the middle: cursor, insert, select, delete and replace', async () => {
    const seen = await record([
      'the sky is blue because the planet spins full stop',
      'insert the atmosphere after because',
      'move after sky',
      'clearly',
      'go to the end',
      'select planet',
      'replace that with earth',
      'delete spins',
      'go to sentence 1',
      'delete that',
      'go to the end',
      'it is blue full stop',
      'delete sentence 1',
    ]);
    expectSameAtEveryStep(seen);
  });

  it('maths working, next step, delete term and changing a term', async () => {
    const seen = await record([
      'go to question 3',
      'a c square equals a b square plus b c square',
      'next step',
      'a c square equals 36 plus 64',
      'next step',
      'a c equals 10 plus 2',
      'delete last term',
      'replace 10 with 11',
      'delete last line',
      'undo',
    ]);
    const steps = expectSameAtEveryStep(seen);
    expect(stepAt(steps, seen[3].seq).questionId).toBe('Q3');
  });

  it('drawing on a diagram, a failed command, and clearing it', async () => {
    const seen = await record(['go to question 7', 'point A at C3', 'point B at F3', 'join A and B', 'join A and Z', 'undo', 'clear diagram', 'yes clear', 'undo']);
    const steps = expectSameAtEveryStep(seen);
    expect(stepAt(steps, seen[3].seq).did.join(' ')).toMatch(/Drew/);
  });

  it('rough work and the Undo button are replayed in their own answers', async () => {
    const seen = await record(['rough work', 'speed is distance over time full stop', 'back to answer', 'the answer is here full stop', () => undoFromChip(), 'go to question 2']);
    const steps = expectSameAtEveryStep(seen);
    expect(answerToSpeech(stepAt(steps, seen[1].seq).answers['Q1~rough'])).toBe('Speed is distance over time.');
    // The Undo button is not said: it is a step of its own, on the answer it changed.
    const button = steps.find((s) => s.did.includes('Undid the last change') && !s.said);
    expect(button?.questionId).toBe('Q1');
  });

  it('each spoken step carries its words, and its clip fingerprint when there is one', async () => {
    await record(['the sky is blue full stop']);
    const s = session.value!;
    const steps = buildReplay(s.paper, s.events);
    expect(steps[0].did).toEqual([]);
    expect(answerShape(steps[0].answers.Q1)).toBe(answerShape({ questionId: 'Q1', blocks: [] }));
    const step = steps.find((x) => x.said === 'the sky is blue full stop')!;
    expect(step.typed).toBe(true);
    // Typed lines have no recording: the replay still shows them, without sound.
    expect(step.audioSha256).toBeUndefined();
    expect(step.did).toEqual(['Wrote “The sky is blue.”']);
    expect(step.changed).toBe(true);
    expect(step.freshId).toBeTruthy();
  });
});

describe('a full stop after a pause', () => {
  const say = (text: string) => {
    const t = performance.now();
    engine.onFinal({ transcript: text, alternatives: [text], confidence: 0.95, startMs: t - 600, endMs: t, lang: engine.lang });
    return whenIdle();
  };
  const pause = async () => {
    vi.advanceTimersByTime(PAUSE_FULL_STOP_MS);
    await whenIdle();
  };
  beforeEach(async () => {
    vi.useFakeTimers();
    resetExamState({ keepListening: true });
    await startSession(defaultSetup(), null);
  });
  afterEach(() => {
    resetExamState({ keepListening: true });
    vi.useRealTimers();
  });

  it('is a step of its own, marked as not said, and "scratch that" takes it away with the words', async () => {
    const seen = await record([() => say('blue light scatters the most'), pause, () => say('it has a short wavelength'), pause, () => say('scratch that')]);
    const steps = expectSameAtEveryStep(seen);
    const stop = steps.filter((x) => x.did.some((d) => d.includes('added after a pause')));
    expect(stop.length).toBe(2);
    expect(stop[0].said).toBeUndefined();
    expect(answerToSpeech(stepAt(steps, seen[1].seq).answers.Q1)).toBe('Blue light scatters the most.');
    expect(answerToSpeech(stepAt(steps, seen[4].seq).answers.Q1)).toBe('Blue light scatters the most.');
  });
});

describe('objective questions and the keyboard', () => {
  const PAPER = `title: Replay test
Q1 [1 marks] [lang: en] [mode: mcq]: Which gas do plants take in?
options: A) Oxygen | B) Carbon dioxide | C) Nitrogen | D) Helium
Q2 [2 marks] [lang: en] [mode: msq]: Which are metals?
options: A) Iron | B) Neon | C) Copper | D) Sulphur
Q3 [1 marks] [lang: en] [mode: nat]: How many sides has a hexagon?
Q4 [2 marks] [lang: en] [mode: text]: Name one noble gas.`;

  async function events(inputs: EventInput[]): Promise<BolpenEvent[]> {
    const out: BolpenEvent[] = [];
    for (const i of inputs) out.push(await makeEvent(out[out.length - 1] ?? null, 'genesis', i));
    return out;
  }
  const paper = parsePaper(PAPER).paper;
  const said = (questionId: string, id: string, transcript: string): EventInput => ({ type: 'utterance', questionId, utteranceId: id, data: { transcript } });

  it('ticks, unticks, numbers and a keyboard edit, each at its own step', async () => {
    const log = await events([
      { type: 'session_start', questionId: null, data: {} },
      said('Q1', 'u1', 'option A'),
      { type: 'command', questionId: 'Q1', utteranceId: 'u1', data: { command: 'choose', option: 'A', before: null } },
      said('Q1', 'u2', 'option B'),
      { type: 'command', questionId: 'Q1', utteranceId: 'u2', data: { command: 'choose', option: 'B', before: 'A' } },
      said('Q1', 'u3', 'go to question 2'),
      { type: 'command', questionId: 'Q2', utteranceId: 'u3', data: { command: 'goto', question: 'Q2', via: 'voice' } },
      said('Q2', 'u4', 'options A and C'),
      { type: 'command', questionId: 'Q2', utteranceId: 'u4', data: { command: 'choose_many', op: 'set', options: ['A', 'C'], before: [], after: ['A', 'C'] } },
      { type: 'command', questionId: 'Q3', data: { command: 'goto', question: 'Q3', via: 'click' } },
      { type: 'command', questionId: 'Q3', data: { command: 'nat_set', value: '6', before: '', via: 'keypad' } },
      { type: 'command', questionId: 'Q4', data: { command: 'goto', question: 'Q4', via: 'click' } },
      said('Q4', 'u5', 'neon full stop'),
      { type: 'content_append', questionId: 'Q4', utteranceId: 'u5', data: { text: 'Neon.', heard: 'neon full stop', at: 'end', utteranceIds: ['u5'], sentenceIds: ['s1'], uncertain: [] } },
      { type: 'keyboard_edit', questionId: 'Q4', data: { before: 'Neon.', after: 'Neon.\nArgon is one too.' } },
      { type: 'submit', questionId: null, data: { answersHash: 'x', auto: false } },
    ]);
    const steps = buildReplay(paper, log);
    const at = (n: number) => steps.find((s) => s.seq === n)!;
    expect(at(1).answers.Q1.choice).toBe('A');
    expect(at(1).did).toEqual(['Ticked option A']);
    expect(at(3).answers.Q1.choice).toBe('B');
    // "go to question 2" is shown on the question it went to.
    expect(at(5).questionId).toBe('Q2');
    expect(at(5).did).toEqual(['Went to Q2']);
    expect(at(7).answers.Q2.choices).toEqual(['A', 'C']);
    // Changes made without speaking (the keypad, the keyboard, submitting) are steps too.
    expect(at(10).answers.Q3.number).toBe('6');
    expect(at(10).said).toBeUndefined();
    expect(answerToSpeech(at(12).answers.Q4)).toBe('Neon.');
    expect(answerToSpeech(at(14).answers.Q4)).toBe('Neon. Argon is one too.');
    expect(at(14).did).toEqual(['Edited with the keyboard']);
    expect(at(15).did).toEqual(['Submitted']);
    // The earlier steps are unchanged by what came later.
    expect(at(3).answers.Q4.blocks).toEqual([]);
    expect(steps.map((s) => s.seq)).toEqual([-1, 1, 3, 5, 7, 10, 12, 14, 15]);
  });

  it('says where the rebuilt answers do not end as signed, and goes on past events it does not know', async () => {
    const log = await events([
      said('Q4', 'u1', 'helium full stop'),
      { type: 'content_append', questionId: 'Q4', utteranceId: 'u1', data: { text: 'Helium.', at: 'end', utteranceIds: ['u1'], sentenceIds: ['s1'] } },
      { type: 'edit', questionId: 'Q4', data: { op: 'something_new' } },
      { type: 'diagram_op', questionId: 'Q4', data: { op: { op: 'no_such_op' }, ok: true } },
    ]);
    const steps = buildReplay(paper, log);
    const signed: Answers = {
      Q1: { questionId: 'Q1', blocks: [], choice: 'B' },
      Q4: steps[steps.length - 1].answers.Q4,
    };
    expect(replayDiffers(steps, signed)).toEqual(['Q1']);
    expect(answerToSpeech(steps[steps.length - 1].answers.Q4)).toBe('Helium.');
  });

  it('names answers the way the sheet does', () => {
    expect(answerLabel(paper, 'Q2')).toBe('Q2');
    expect(answerLabel(paper, 'Q4~rough')).toBe('Q4 rough work');
    expect(answerLabel(paper, 'Q3', true)).toBe('Page 3');
  });
});
