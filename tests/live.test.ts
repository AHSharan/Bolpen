import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The live status a centre exam sends to the invigilator's board, and the controls that come
// back. The exam state runs without a browser; the centre's server is a mocked fetch.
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

import type { Control, ControlAction, LiveStatus } from '../shared/centre';
import { coverSummary } from '../shared/cover';
import { appendText, emptyAnswer } from '../web/src/state/editor';
import { goToQuestion, now, remainingMs, resetExamState, session, startSession } from '../web/src/state/exam';
import { applyControls, buildStatus, pushLive, wordsWritten, type ControlHandlers } from '../web/src/state/live';
import { blocked, leftExam, REASONS } from '../web/src/state/lock';
import { defaultSetup } from '../web/src/state/setup';

const me = { examId: 'E1', studentId: 'S7' };
let n = 0;
const control = (d: ControlAction, extra: Partial<Control> = {}): Control => ({
  id: `c${++n}`,
  examId: 'E1',
  at: new Date(1_000_000 + n * 1000).toISOString(),
  by: 'invigilator',
  do: d,
  ...extra,
});

function recorder() {
  const calls: string[] = [];
  const h: ControlHandlers = {
    unlock: (c) => void calls.push(`unlock ${c.id}`),
    pause: (c) => void calls.push(`pause ${c.id}`),
    resume: (c) => void calls.push(`resume ${c.id}`),
    addTime: (c, m) => void calls.push(`add ${m} ${c.id}`),
    end: (c) => void calls.push(`end ${c.id}`),
  };
  return { calls, h };
}

describe('applying the invigilator’s controls', () => {
  it('applies them in the order given, each once, only for this student or for everyone', async () => {
    const { calls, h } = recorder();
    const late = control({ action: 'resume' });
    const early = control({ action: 'pause' });
    early.at = new Date(0).toISOString();
    const other = control({ action: 'unlock' }, { studentId: 'S8' });
    const otherExam = control({ action: 'unlock' }, { examId: 'E2' });
    const mine = control({ action: 'unlock' }, { studentId: 'S7' });
    const seen = control({ action: 'add_time', minutes: 5 });
    const applied = await applyControls([late, other, mine, early, otherExam, seen], me, [seen.id], h);
    expect(calls).toEqual([`pause ${early.id}`, `resume ${late.id}`, `unlock ${mine.id}`]);
    expect(applied).toEqual([early.id, late.id, mine.id]);
  });

  it('adds whole minutes only within reason, and nothing after an end', async () => {
    const { calls, h } = recorder();
    const add = control({ action: 'add_time', minutes: 10 });
    const silly = control({ action: 'add_time', minutes: -5 });
    const end = control({ action: 'end' });
    const after = control({ action: 'add_time', minutes: 5 });
    await applyControls([add, silly, end, after], me, [], h);
    expect(calls).toEqual([`add 10 ${add.id}`, `end ${end.id}`]);
  });
});

describe('the live status', () => {
  const answerWith = (text: string) => appendText(emptyAnswer('Q1'), text, { utteranceIds: ['u1'] }).answer;
  let clock = Date.parse('2026-12-13T09:00:00Z');
  const at = (ms: number) => {
    clock += ms;
    vi.setSystemTime(clock);
    now.value = clock;
  };
  const posted: Omit<LiveStatus, 'seenAt'>[] = [];
  let reply: () => Promise<Response> = async () => new Response(JSON.stringify({ controls: [] }), { status: 200 });
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    expect(url).toBe('/api/centre/live');
    expect(init?.method).toBe('POST');
    posted.push(JSON.parse(String(init?.body)));
    return reply();
  });
  const send = () => pushLive(fetchMock as unknown as typeof fetch);
  const events = (type: string) => session.value!.events.filter((e) => e.type === type);
  const ok = (controls: Control[]) => async () => new Response(JSON.stringify({ controls }), { status: 200 });

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    at(60 * 60_000);
    posted.length = 0;
    reply = ok([]);
    resetExamState({ keepListening: true });
    await startSession({ ...defaultSetup(), code: '4719', lock: true, compensatory: false, centre: { ...me } }, null);
  });
  afterEach(() => {
    resetExamState({ keepListening: true });
    vi.useRealTimers();
  });

  it('counts the words written, not rough work and not drawings', () => {
    expect(wordsWritten({ Q1: answerWith("Blue light scatters the most. It's short."), 'Q1~rough': answerWith('one two three') })).toBe(7);
  });

  it('says where the student is, how much is written and how much time is left', async () => {
    const s = session.value!;
    s.answers = { ...s.answers, [s.paper.questions[0].id]: answerWith('Plants make food from sunlight.') };
    await goToQuestion(2);
    at(90_000);
    const st = buildStatus(session.value!, Date.now())!;
    expect(st).toEqual({
      examId: 'E1',
      studentId: 'S7',
      state: 'writing',
      question: 3,
      questions: s.paper.questions.length,
      words: 5,
      secondsLeft: s.header.durationMin * 60 - 90,
      leftWindow: 0,
    });
    // Not a centre exam: nothing to send.
    expect(buildStatus({ ...session.value!, centre: undefined }, Date.now())).toBeNull();
  });

  it('a lock is sent with its reason; the camera only when the exam uses it', async () => {
    await leftExam(REASONS.tab);
    let st = buildStatus(session.value!, Date.now())!;
    expect(st).toMatchObject({ state: 'locked', lockReason: 'switched to another tab', leftWindow: 1 });
    expect(st).not.toHaveProperty('cameraOn');
    session.value = { ...session.value!, camera: true };
    st = buildStatus(session.value!, Date.now(), { on: true, snapshot: 'data:image/jpeg;base64,AAAA' })!;
    expect(st).toMatchObject({ cameraOn: true, snapshot: 'data:image/jpeg;base64,AAAA' });
  });

  it('an unlock from the board unlocks, once, and the record says the invigilator did it', async () => {
    await leftExam(REASONS.fullscreen);
    expect(await send()).toBe(true);
    expect(posted.at(-1)).toMatchObject({ state: 'locked', lockReason: 'left full screen' });
    at(30_000);
    const unlock = control({ action: 'unlock' }, { studentId: 'S7' });
    reply = ok([unlock]);
    await send();
    expect(blocked.value).toBe(false);
    expect(events('exam_unlocked')[0].data).toMatchObject({ how: 'invigilator', controlId: unlock.id, lockedMs: 30_000 });
    // The same control again (the server sent it twice): nothing happens.
    await leftExam(REASONS.window, { force: true });
    await send();
    expect(blocked.value).toBe(true);
    expect(events('exam_unlocked')).toHaveLength(1);
    expect(coverSummary(session.value!)).toMatchObject({ locks: 2, unlockedFromBoard: 1 });
  });

  it('pause stops the clock, resume restarts it, and added time is logged', async () => {
    const left = remainingMs.value;
    reply = ok([control({ action: 'pause' })]);
    await send();
    expect(posted.length).toBe(1);
    expect(session.value!.held).toBeTruthy();
    expect(buildStatus(session.value!, Date.now())!.state).toBe('paused');
    at(60_000);
    reply = ok([control({ action: 'resume' }), control({ action: 'add_time', minutes: 5 })]);
    await send();
    expect(session.value!.held).toBeUndefined();
    expect(remainingMs.value).toBe(left + 5 * 60_000);
    expect(events('invigilator_control').map((e) => e.data.action)).toEqual(['pause', 'resume', 'add_time']);
  });

  it('end submits the exam as if the student said submit', async () => {
    // The answer sheet upload has no server here: it waits in the outbox.
    const end = control({ action: 'end' });
    reply = ok([end]);
    const realFetch = globalThis.fetch;
    globalThis.fetch = (async () => {
      throw new TypeError('Failed to fetch');
    }) as typeof fetch;
    try {
      await send();
    } finally {
      globalThis.fetch = realFetch;
    }
    const s = session.value!;
    expect(s.submitted).toBe(true);
    const submit = s.events.find((e) => e.type === 'submit')!;
    expect(submit.data).toMatchObject({ auto: false, endedBy: 'invigilator' });
    expect(coverSummary(s).endedByInvigilator).toBe(true);
    expect(buildStatus(s, Date.now())!.state).toBe('submitted');
  });

  it('with no connection the exam simply carries on', async () => {
    reply = async () => {
      throw new TypeError('Failed to fetch');
    };
    expect(await send()).toBe(false);
    reply = async () => new Response('busy', { status: 503 });
    expect(await send()).toBe(false);
    expect(session.value!.submitted).toBe(false);
    expect(blocked.value).toBe(false);
  });
});
