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
import { applyControls, buildStatus, LIVE_EVERY_MS, pushLive, wordsWritten, type ControlHandlers } from '../web/src/state/live';
import { latestSnapshot } from '../web/src/state/camera';
import { BOARD_LOCK, blocked, leftExam, REASONS } from '../web/src/state/lock';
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
    lock: (c) => void calls.push(`lock ${c.id}`),
    unlock: (c) => void calls.push(`unlock ${c.id}`),
    pause: (c) => void calls.push(`pause ${c.id}`),
    resume: (c) => void calls.push(`resume ${c.id}`),
    addTime: (c, m) => void calls.push(`add ${m} ${c.id}`),
    end: (c) => void calls.push(`end ${c.id}`),
    settings: (c, a) => void calls.push(`settings ${JSON.stringify(a)} ${c.id}`),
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
    const lock = control({ action: 'lock' });
    const mine = control({ action: 'unlock' }, { studentId: 'S7' });
    const seen = control({ action: 'add_time', minutes: 5 });
    const applied = await applyControls([late, other, mine, lock, early, otherExam, seen], me, [seen.id], h);
    expect(calls).toEqual([`pause ${early.id}`, `resume ${late.id}`, `lock ${lock.id}`, `unlock ${mine.id}`]);
    expect(applied).toEqual([early.id, late.id, lock.id, mine.id]);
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

describe('the waiting room of a centre exam', () => {
  let clock = Date.parse('2026-12-13T09:00:00Z');
  const at = (ms: number) => {
    clock += ms;
    vi.setSystemTime(clock);
    now.value = clock;
  };
  const posted: Omit<LiveStatus, 'seenAt'>[] = [];
  let reply: unknown = {};
  const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
    posted.push(JSON.parse(String(init?.body)));
    return new Response(JSON.stringify(reply), { status: 200 });
  });
  const send = () => pushLive(fetchMock as unknown as typeof fetch);

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    at(60 * 60_000);
    posted.length = 0;
    resetExamState({ keepListening: true });
  });
  afterEach(() => {
    resetExamState({ keepListening: true });
    vi.useRealTimers();
  });

  it('waits with the whole time left, then starts by the server’s start time when the invigilator starts', async () => {
    await startSession({ ...defaultSetup(), code: '', lock: true, compensatory: true, centre: { ...me } }, null, { waiting: true });
    const total = (session.value!.header.durationMin + session.value!.header.compensatoryMin) * 60_000;
    reply = { controls: [], exam: { status: 'scheduled' }, serverNow: clock };
    at(5 * 60_000);
    await send();
    expect(posted.at(-1)).toMatchObject({ state: 'waiting', secondsLeft: total / 1000 });
    expect(remainingMs.value).toBe(total);
    // Nothing said in the waiting room is written.
    expect(session.value!.waiting).toBe(true);

    // Started 10 s ago, by the server's clock, which is 3 s ahead of this computer's.
    const serverNow = clock + 3000;
    reply = { controls: [control({ action: 'pause' })], exam: { status: 'live', startedAt: new Date(serverNow - 10_000).toISOString() }, serverNow };
    await send();
    const s = session.value!;
    expect(s.waiting).toBeUndefined();
    expect(s.startedAtMs).toBe(clock - 10_000);
    expect(s.held).toBeTruthy();
    expect(s.events.filter((e) => e.type === 'invigilator_control').map((e) => e.data.action)).toEqual(['start', 'pause']);
    expect(remainingMs.value).toBe(total - 10_000);
  });

  it('a candidate who logs in after the start begins at once, with the time left', async () => {
    const startedAt = new Date(clock - 5 * 60_000).toISOString();
    await startSession({ ...defaultSetup(), code: '', compensatory: false, centre: { ...me } }, null, { startedAtMs: clock - 5 * 60_000, startedAt });
    expect(session.value!.waiting).toBeUndefined();
    expect(remainingMs.value).toBe((session.value!.header.durationMin - 5) * 60_000);
    expect(session.value!.events.find((e) => e.type === 'invigilator_control')?.data).toEqual({ action: 'start', startedAt, late: true });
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

  it('checks with the centre every second, and sends a camera picture only once', async () => {
    // Start, Lock, Unlock, Pause and End reach the computer within about a second.
    expect(LIVE_EVERY_MS).toBeLessThanOrEqual(1000);
    session.value = { ...session.value!, camera: true };
    latestSnapshot.value = 'data:image/jpeg;base64,BBBB';
    await send();
    expect(posted.at(-1)?.snapshot).toBe('data:image/jpeg;base64,BBBB');
    await send();
    expect(posted.at(-1)).not.toHaveProperty('snapshot');
    latestSnapshot.value = 'data:image/jpeg;base64,CCCC';
    await send();
    expect(posted.at(-1)?.snapshot).toBe('data:image/jpeg;base64,CCCC');
    latestSnapshot.value = null;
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

  it('an exam ended on the board ends here even when the reply that carried "end" was lost', async () => {
    // The centre took the "end" on an earlier check whose reply never arrived: now it says only "ended".
    reply = async () => new Response(JSON.stringify({ controls: [], exam: { status: 'ended', startedAt: '2026-12-13T09:00:00Z' } }), { status: 200 });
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
    expect(s.events.find((e) => e.type === 'submit')!.data).toMatchObject({ endedBy: 'invigilator' });
    expect(events('invigilator_control').map((e) => e.data.action)).toEqual(['end']);
  });

  it('a running exam carries on while the centre says it is live', async () => {
    reply = async () => new Response(JSON.stringify({ controls: [], exam: { status: 'live', startedAt: '2026-12-13T09:00:00Z' } }), { status: 200 });
    await send();
    expect(session.value!.submitted).toBe(false);
  });

  it('the invigilator can lock a computer from the board; only the board unlocks it', async () => {
    const lock = control({ action: 'lock' });
    reply = ok([lock]);
    await send();
    expect(blocked.value).toBe(true);
    expect(buildStatus(session.value!, Date.now())).toMatchObject({ state: 'locked', lockReason: BOARD_LOCK, leftWindow: 0 });
    expect(events('exam_locked')[0].data).toEqual({ reason: BOARD_LOCK, controlId: lock.id });
    // No start code: a centre exam has none.
    expect(session.value!.lockCodeHash).toBeUndefined();
    reply = ok([control({ action: 'unlock' })]);
    await send();
    expect(blocked.value).toBe(false);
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
