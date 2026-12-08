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

import { coverSummary, pauseStops } from '../shared/cover';
import type { BolpenEvent } from '../shared/events';
import { interpret } from '../web/src/interpreter';
import type { Ctx } from '../web/src/interpreter/types';
import { appendText, emptyAnswer, newParagraph, setMathLine } from '../web/src/state/editor';
import {
  chip,
  confirmPrompt,
  currentQuestion,
  engine,
  goToQuestion,
  paused,
  resetExamState,
  session,
  spelling,
  startSession,
  submitTyped,
  undoFromChip,
  whenIdle,
} from '../web/src/state/exam';
import { PAUSE_FULL_STOP_MS, PAUSE_MIN_WORDS, pauseFullStop, pauseMayEndSentence, PauseWatch, type PauseCtx } from '../web/src/state/pause-stop';
import { defaultSetup } from '../web/src/state/setup';
import { allSentences } from '../web/src/state/textedit';

const answerOf = (text: string) => appendText(emptyAnswer('Q1'), text, { utteranceIds: ['u1'] }).answer;
const textOf = (a: ReturnType<typeof answerOf>) =>
  allSentences(a)
    .map((s) => s.text)
    .join(' ');

describe('the rule: which sentence a pause ends', () => {
  it('ends an open sentence of three words or more with a full stop, and leaves the answer it was given alone', () => {
    const a = answerOf('Blue light scatters most');
    const r = pauseFullStop(a, 'en')!;
    expect(textOf(r.answer)).toBe('Blue light scatters most.');
    expect(r.mark).toBe('.');
    expect(r.after).toBe('Blue light scatters most');
    expect(allSentences(r.answer).at(-1)!.open).toBe(false);
    // The answer before the pause is unchanged, so "undo" brings it back exactly.
    expect(textOf(a)).toBe('Blue light scatters most');
  });

  it('skips a sentence that already ends with . ? ! or ।, or that goes on after a comma, colon or open bracket', () => {
    for (const t of [
      'The sky is blue.',
      'Why is the sky blue?',
      'What a blue sky!',
      'आसमान नीला है।',
      'Light scatters,',
      'The reasons are:',
      'It scatters (mostly',
      'He said “blue.”',
      'He said “the sky',
    ]) {
      expect(pauseFullStop(answerOf(t), t.includes('आसमान') ? 'hi' : 'en'), t).toBeNull();
    }
    // A closed bracket or quote ends like any other words.
    expect(textOf(pauseFullStop(answerOf('It scatters (mostly blue)'), 'en')!.answer)).toBe('It scatters (mostly blue).');
  });

  it('skips short fragments', () => {
    expect(PAUSE_MIN_WORDS).toBe(3);
    expect(pauseFullStop(answerOf('The force'), 'en')).toBeNull();
    expect(pauseFullStop(answerOf('Yes'), 'en')).toBeNull();
    expect(textOf(pauseFullStop(answerOf('The force acts'), 'en')!.answer)).toBe('The force acts.');
    // Only words count, not marks or quotes.
    expect(pauseFullStop(answerOf('The – force'), 'en')).toBeNull();
  });

  it('writes the language’s own full stop: । in Hindi, . in Marathi, . for English words on a Hindi question', () => {
    expect(textOf(pauseFullStop(answerOf('पौधे भोजन बनाते हैं'), 'hi')!.answer)).toBe('पौधे भोजन बनाते हैं।');
    expect(pauseFullStop(answerOf('वनस्पती अन्न तयार करतात'), 'mr')!.mark).toBe('.');
    expect(pauseFullStop(answerOf('plants make food'), 'hi')!.mark).toBe('.');
  });

  it('does nothing just after a new paragraph, or after maths', () => {
    expect(pauseFullStop(newParagraph(answerOf('Light bends in water')), 'en')).toBeNull();
    const maths = setMathLine(answerOf('Light bends in water'), { id: 'm1', words: 'x', latex: 'x', spoken: 'x', utteranceIds: [], ok: true }, true);
    expect(pauseFullStop(maths, 'en')).toBeNull();
    expect(pauseFullStop(emptyAnswer('Q1'), 'en')).toBeNull();
  });

  it('only in text mode, never paused, spelling, waiting for an answer or at a cursor, and only when turned on', () => {
    const ok: PauseCtx = { on: true, mode: 'text', paused: false, spelling: false, waiting: false, atCursor: false };
    expect(pauseMayEndSentence(ok)).toBe(true);
    expect(pauseMayEndSentence({ ...ok, mode: 'maths' })).toBe(false);
    expect(pauseMayEndSentence({ ...ok, mode: 'diagram' })).toBe(false);
    expect(pauseMayEndSentence({ ...ok, on: false })).toBe(false);
    expect(pauseMayEndSentence({ ...ok, paused: true })).toBe(false);
    expect(pauseMayEndSentence({ ...ok, spelling: true })).toBe(false);
    expect(pauseMayEndSentence({ ...ok, waiting: true })).toBe(false);
    expect(pauseMayEndSentence({ ...ok, atCursor: true })).toBe(false);
  });
});

describe('waiting for the pause', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('fires once after the pause, and speech heard first cancels it', () => {
    expect(PAUSE_FULL_STOP_MS).toBe(1400);
    const fired: (() => boolean)[] = [];
    const w = new PauseWatch((stillQuiet) => fired.push(stillQuiet));
    w.arm();
    vi.advanceTimersByTime(PAUSE_FULL_STOP_MS - 1);
    expect(fired).toHaveLength(0);
    vi.advanceTimersByTime(1);
    expect(fired).toHaveLength(1);
    expect(fired[0]()).toBe(true);
    vi.advanceTimersByTime(5000);
    expect(fired).toHaveLength(1);

    // Speech before the pause is over: nothing.
    w.arm();
    vi.advanceTimersByTime(1000);
    w.heard();
    vi.advanceTimersByTime(5000);
    expect(fired).toHaveLength(1);

    // Speech after it fired but before it acted: stillQuiet() says so.
    w.arm();
    vi.advanceTimersByTime(PAUSE_FULL_STOP_MS);
    w.heard();
    expect(fired[1]()).toBe(false);
  });
});

describe('the voice commands', () => {
  const ctx: Ctx = { mode: 'text', lang: 'en', paused: false, awaiting: null, spelling: false };
  const cmd = (t: string) => {
    const a = interpret(t, ctx);
    return a.type === 'command' ? `${a.id}:${a.args?.on}` : a.type;
  };

  it('turns auto punctuation off and on, by its name or the older words', () => {
    for (const t of [
      'turn off auto punctuation',
      'auto punctuation off',
      'stop adding full stops',
      'Bolpen stop adding full stops',
      'no full stops on pauses',
      "don't add full stops",
      'turn off full stops on pauses',
    ])
      expect(cmd(t), t).toBe('pause_full_stops:no');
    for (const t of ['turn on auto punctuation', 'auto punctuation on', 'add full stops on pauses', 'full stops on pauses', 'start adding full stops', 'turn on full stops on pauses'])
      expect(cmd(t), t).toBe('pause_full_stops:yes');
  });

  it('never takes the punctuation itself for the setting', () => {
    expect(cmd('full stop')).toBe('content_text');
    expect(cmd('add full stop')).toBe('content_text');
    expect(cmd('the sky is blue full stop')).toBe('content_text');
  });
});

describe('the record', () => {
  const ev = (type: BolpenEvent['type'], data: Record<string, unknown>, questionId = 'Q1') => ({ type, data, questionId }) as BolpenEvent;

  it('lists each full stop Bolpen added, and which the candidate removed again', () => {
    const events = [
      ev('content_append', { text: '.', heard: 'full stop' }),
      ev('auto_full_stop', { mark: '.', after: 'Blue light scatters most', sentenceId: 's1' }),
      ev('auto_full_stop', { mark: '.', after: 'It has a short wavelength', sentenceId: 's2' }),
      ev('edit', { op: 'undo', undid: 'auto_full_stop', sentenceId: 's2' }),
      ev('auto_full_stop', { mark: '।', after: 'पौधे भोजन बनाते हैं', sentenceId: 's3' }, 'Q2'),
      ev('edit', { op: 'undo', undid: 'auto_full_stop', sentenceId: 's3' }, 'Q2'),
      ev('edit', { op: 'redo', redid: 'auto_full_stop', sentenceId: 's3' }, 'Q2'),
    ];
    expect(pauseStops(events).map((p) => [p.questionId, p.mark, p.after, p.removed])).toEqual([
      ['Q1', '.', 'Blue light scatters most', false],
      ['Q1', '.', 'It has a short wavelength', true],
      ['Q2', '।', 'पौधे भोजन बनाते हैं', false],
    ]);
    const cover = coverSummary({ events, header: { durationMin: 60, compensatoryMin: 0 } as any });
    expect(cover.pauseFullStops).toBe(3);
    expect(cover.pauseFullStopsRemoved).toBe(1);
    // The full stop the candidate said is counted as theirs, separately.
    expect(cover.punctuationDictated).toBe(1);
  });
});

// The whole pipeline: speech in, the answer, the dock message, undo and the hash-chained record.
describe('in an exam', () => {
  const say = (text: string) => {
    const t = performance.now();
    engine.onFinal({ transcript: text, alternatives: [text], confidence: 0.95, startMs: t - 600, endMs: t, lang: engine.lang });
    return whenIdle();
  };
  const pause = async (ms = PAUSE_FULL_STOP_MS) => {
    vi.advanceTimersByTime(ms);
    await whenIdle();
  };
  const answer = () => textOf(session.value!.answers[currentQuestion.value!.id]);
  const events = (type: string) => session.value!.events.filter((e) => e.type === type);

  beforeEach(async () => {
    vi.useFakeTimers();
    resetExamState({ keepListening: true });
    await startSession(defaultSetup(), null);
  });
  afterEach(() => {
    resetExamState({ keepListening: true });
    vi.useRealTimers();
  });

  it('a pause ends the sentence, says so in the dock, logs it, and the next words start with a capital', async () => {
    await say('blue light scatters the most');
    await pause(PAUSE_FULL_STOP_MS - 1);
    expect(answer()).toBe('Blue light scatters the most');
    await pause(1);
    expect(answer()).toBe('Blue light scatters the most.');
    expect(chip.value?.text).toBe('Full stop added. Say "undo" to remove it.');
    expect(chip.value?.undoable).toBe(true);
    const [e] = events('auto_full_stop');
    expect(e.data).toMatchObject({ mark: '.', after: 'Blue light scatters the most', pauseMs: PAUSE_FULL_STOP_MS, lang: 'en' });
    expect(e.prevHash).toBe(session.value!.events[e.seq - 1].hash);
    await say('it has a short wavelength');
    expect(answer()).toBe('Blue light scatters the most. It has a short wavelength');
    expect(session.value!.events.at(-1)!.type).toBe('content_append');
  });

  it('speech resuming before the pause is over cancels it: half-heard words, or the next words', async () => {
    await say('the sky looks blue');
    await pause(1000);
    engine.interim.value = 'because';
    await pause(1000);
    engine.interim.value = '';
    await pause(1000);
    expect(answer()).toBe('The sky looks blue');
    await say('because of scattering');
    await pause(800);
    await say('by tiny molecules');
    await pause(800);
    expect(answer()).toBe('The sky looks blue because of scattering by tiny molecules');
    await pause(600);
    expect(answer()).toBe('The sky looks blue because of scattering by tiny molecules.');
    expect(events('auto_full_stop')).toHaveLength(1);
  });

  it('a spoken full stop still works and never doubles; short fragments and commas are left open', async () => {
    await say('the sky is blue full stop');
    await pause();
    expect(answer()).toBe('The sky is blue.');
    await say('it scatters');
    await pause();
    expect(answer()).toBe('The sky is blue. It scatters');
    await say('light comma');
    await pause();
    expect(answer()).toBe('The sky is blue. It scatters light,');
    expect(events('auto_full_stop')).toHaveLength(0);
    await say('mostly the blue part');
    await pause();
    expect(answer()).toBe('The sky is blue. It scatters light, mostly the blue part.');
    // Said late, after Bolpen's: still one mark.
    await say('full stop');
    expect(answer()).toBe('The sky is blue. It scatters light, mostly the blue part.');
    await say('question mark');
    expect(answer()).toBe('The sky is blue. It scatters light, mostly the blue part?');
  });

  it('never in maths or diagrams', async () => {
    await goToQuestion(3);
    expect(session.value!.ui.mode).toBe('maths');
    await say('x square plus 2 x minus 15 equals 0');
    await pause(3000);
    await goToQuestion(4);
    expect(session.value!.ui.mode).toBe('diagram');
    await say('point A at C3');
    await pause(3000);
    expect(events('auto_full_stop')).toHaveLength(0);
  });

  it('writes । on a Hindi question', async () => {
    await goToQuestion(1);
    expect(session.value!.ui.lang).toBe('hi');
    await say('प्रकाश संश्लेषण में पौधे भोजन बनाते हैं');
    await pause();
    expect(answer()).toBe('प्रकाश संश्लेषण में पौधे भोजन बनाते हैं।');
    expect(events('auto_full_stop')[0].data.mark).toBe('।');
  });

  it('"undo" removes it, the record says so, and it does not come back by itself; "redo" brings it back', async () => {
    await say('blue light scatters the most');
    await pause();
    await say('undo');
    expect(answer()).toBe('Blue light scatters the most');
    expect(chip.value?.text).toBe('Removed the automatic full stop.');
    expect(events('edit').at(-1)!.data).toMatchObject({ op: 'undo', undid: 'auto_full_stop' });
    await pause(5000);
    expect(answer()).toBe('Blue light scatters the most');
    expect(pauseStops(session.value!.events)).toMatchObject([{ removed: true }]);
    await say('redo');
    expect(answer()).toBe('Blue light scatters the most.');
    expect(events('edit').at(-1)!.data).toMatchObject({ op: 'redo', redid: 'auto_full_stop' });
    expect(pauseStops(session.value!.events)).toMatchObject([{ removed: false }]);
    // The Undo button on the dock message does the same.
    await undoFromChip();
    expect(answer()).toBe('Blue light scatters the most');
    expect(events('edit').at(-1)!.data).toMatchObject({ op: 'undo', via: 'button', undid: 'auto_full_stop' });
  });

  it('"scratch that" just after a pause removes the words and the full stop', async () => {
    await say('the sky is blue full stop');
    await say('light scatters in air');
    await pause();
    expect(answer()).toBe('The sky is blue. Light scatters in air.');
    await say('scratch that');
    expect(answer()).toBe('The sky is blue.');
    expect(events('edit').at(-1)!.data).toMatchObject({ op: 'scratch', undid: 'auto_full_stop' });
  });

  it('can be turned off and on by voice, saved with the session and logged', async () => {
    expect(session.value!.pauseFullStops).toBe(true);
    expect(events('session_start')[0].data.pauseFullStops).toBe(true);
    await say('stop adding full stops');
    expect(session.value!.pauseFullStops).toBe(false);
    expect(events('command').at(-1)!.data).toMatchObject({ command: 'pause_full_stops', on: false });
    await say('the sky is blue');
    await pause(3000);
    expect(answer()).toBe('The sky is blue');
    await say('add full stops on pauses');
    expect(session.value!.pauseFullStops).toBe(true);
    await say('because of scattering');
    await pause();
    expect(answer()).toBe('The sky is blue because of scattering.');
  });

  it('can be turned off in the invigilator’s setup, and the record says so', async () => {
    resetExamState({ keepListening: true });
    await startSession({ ...defaultSetup(), pauseFullStops: false }, null);
    expect(session.value!.pauseFullStops).toBe(false);
    expect(events('session_start')[0].data.pauseFullStops).toBe(false);
    await say('the sky is blue');
    await pause(3000);
    expect(answer()).toBe('The sky is blue');
    expect(events('auto_full_stop')).toHaveLength(0);
  });

  it('never while paused, spelling or waiting for "yes", and not for typed lines', async () => {
    await say('the sky is blue');
    paused.value = true; // the microphone button: no speech, so the wait was not cancelled
    await pause();
    paused.value = false;
    await say('because of scattering');
    spelling.value = '';
    await pause();
    spelling.value = null;
    await say('by the air');
    confirmPrompt.value = { kind: 'clear', text: 'Clear this whole answer?' };
    await pause();
    confirmPrompt.value = null;
    expect(answer()).toBe('The sky is blue because of scattering by the air');
    submitTyped('in the atmosphere');
    await whenIdle();
    await pause(3000);
    expect(answer()).toBe('The sky is blue because of scattering by the air in the atmosphere');
    expect(events('auto_full_stop')).toHaveLength(0);
  });
});
