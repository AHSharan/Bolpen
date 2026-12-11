import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Lock mode without a browser: the state machine on its own, then the exam state with a few page
// globals and no IndexedDB, the same way the full-stop tests run it.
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

import { coverSummary, fmtDuration, leftWindowLine } from '../shared/cover';
import { engine, now, remainingMs, resetExamState, session, startSession, submitTyped, whenIdle } from '../web/src/state/exam';
import { buildStatus } from '../web/src/state/live';
import {
  addTime,
  backAtExam,
  blocked,
  CODE_TRIES,
  guardStep,
  holdExam,
  leftExam,
  LEAVE_DEBOUNCE_MS,
  lockMode,
  REASONS,
  releaseExam,
  startFromBoard,
  unlockWithCode,
} from '../web/src/state/lock';
import { defaultSetup, type SetupConfig } from '../web/src/state/setup';

describe('the lock state machine', () => {
  it('leaving locks once; leaving again while locked changes nothing', () => {
    const a = guardStep({}, { kind: 'left', reason: REASONS.fullscreen }, 1000);
    expect(a.state).toEqual({ locked: { at: 1000, reason: 'left full screen' } });
    expect(a.change).toEqual({ kind: 'locked', reason: 'left full screen' });
    const b = guardStep(a.state, { kind: 'left', reason: REASONS.tab }, 2000);
    expect(b.change).toBeNull();
    expect(b.state.locked).toEqual({ at: 1000, reason: 'left full screen' });
  });

  it('unlocking says how, why it was locked and for how long; unlocking an open exam does nothing', () => {
    const locked = { locked: { at: 1000, reason: REASONS.window } };
    const r = guardStep(locked, { kind: 'unlock', how: 'code' }, 71_000);
    expect(r.state).toEqual({});
    expect(r.change).toEqual({ kind: 'unlocked', how: 'code', reason: 'left the exam window', lockedMs: 70_000 });
    expect(guardStep({}, { kind: 'unlock', how: 'invigilator' }, 5).change).toBeNull();
  });

  it("the invigilator's pause is separate from the lock: both can be on, and each ends on its own", () => {
    let st = guardStep({}, { kind: 'pause' }, 0).state;
    st = guardStep(st, { kind: 'left', reason: REASONS.tab }, 10).state;
    expect(st).toEqual({ held: { at: 0 }, locked: { at: 10, reason: REASONS.tab } });
    const unlocked = guardStep(st, { kind: 'unlock', how: 'invigilator' }, 20);
    expect(unlocked.state).toEqual({ held: { at: 0 } });
    const resumed = guardStep(unlocked.state, { kind: 'resume' }, 50);
    expect(resumed.change).toEqual({ kind: 'released', heldMs: 50 });
    expect(guardStep({}, { kind: 'resume' }, 1).change).toBeNull();
    expect(guardStep({ held: { at: 0 } }, { kind: 'pause' }, 1).change).toBeNull();
  });
});

describe('the cover summary', () => {
  it('formats durations plainly', () => {
    expect(fmtDuration(0)).toBe('0 s');
    expect(fmtDuration(45_000)).toBe('45 s');
    expect(fmtDuration(70_000)).toBe('1 min 10 s');
    expect(fmtDuration(120_000)).toBe('2 min');
    expect(fmtDuration(3_720_000)).toBe('1 h 2 min');
  });

  it('says how often the candidate left and how long the exam was locked', () => {
    expect(leftWindowLine({ focusLost: 2, locks: 2, lockedMs: 70_000 })).toBe('2 times, locked for 1 min 10 s');
    expect(leftWindowLine({ focusLost: 1, locks: 0, lockedMs: 0 })).toBe('1 time');
    expect(leftWindowLine({ focusLost: 0, locks: 0, lockedMs: 0 })).toBe('0 times');
  });
});

describe('lock mode in an exam', () => {
  const lockSetup = (): SetupConfig => ({ ...defaultSetup(), code: '4719', lock: true });
  const events = (type: string) => session.value!.events.filter((e) => e.type === type);
  let clock = Date.parse('2026-12-13T09:00:00Z');
  const at = (ms: number) => {
    clock += ms;
    vi.setSystemTime(clock);
    now.value = clock;
  };

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    at(60 * 60_000);
    resetExamState({ keepListening: true });
    await startSession(lockSetup(), null);
  });
  afterEach(() => {
    resetExamState({ keepListening: true });
    vi.useRealTimers();
  });

  it('is recorded at the start, and is off unless the setup turns it on', async () => {
    expect(lockMode.value).toBe(true);
    expect(events('session_start')[0].data.lock).toBe(true);
    // The start code itself is not kept, only a fingerprint of it.
    expect(JSON.stringify(session.value)).not.toContain('4719');
    resetExamState({ keepListening: true });
    await startSession(defaultSetup(), null);
    expect(lockMode.value).toBe(false);
    expect(events('session_start')[0].data.lock).toBeUndefined();
  });

  it('leaving locks the exam at once, stops listening and records why', async () => {
    const stop = vi.spyOn(engine, 'stop');
    at(1000);
    await leftExam(REASONS.fullscreen);
    expect(blocked.value).toBe(true);
    expect(session.value!.locked).toEqual({ at: clock, reason: 'left full screen' });
    expect(stop).toHaveBeenCalled();
    expect(events('focus_lost').map((e) => e.data.why)).toEqual(['left full screen']);
    expect(events('exam_locked').map((e) => e.data.reason)).toEqual(['left full screen']);
    // Each event is chained to the one before it.
    const last = session.value!.events.at(-1)!;
    expect(last.prevHash).toBe(session.value!.events[last.seq - 1].hash);
  });

  it('a tab switch that also leaves the window and full screen counts once', async () => {
    await leftExam(REASONS.tab);
    await leftExam(REASONS.window);
    await leftExam(REASONS.fullscreen);
    expect(events('focus_lost')).toHaveLength(1);
    at(LEAVE_DEBOUNCE_MS + 1);
    await leftExam(REASONS.window);
    // Leaving again while locked is counted, and does not lock twice.
    expect(events('focus_lost')).toHaveLength(2);
    expect(events('exam_locked')).toHaveLength(1);
  });

  it('nothing said or typed is written while locked', async () => {
    await leftExam(REASONS.window);
    submitTyped('the sky is blue full stop');
    await whenIdle();
    expect(events('typed_input')).toHaveLength(0);
    expect(JSON.stringify(session.value!.answers)).not.toContain('sky');
  });

  it('only the start code unlocks; it records how and for how long, and the clock kept running', async () => {
    const before = remainingMs.value;
    await leftExam(REASONS.window);
    at(70_000);
    expect(await unlockWithCode('1234')).toBe('wrong');
    expect(blocked.value).toBe(true);
    expect(events('unlock_failed')).toHaveLength(1);
    expect(await unlockWithCode('4 7 1 9')).toBe('unlocked');
    expect(blocked.value).toBe(false);
    expect(events('exam_unlocked')[0].data).toMatchObject({ how: 'code', reason: 'left the exam window', lockedMs: 70_000 });
    // The exam clock is not stopped by a lock (as in a real hall).
    expect(before - remainingMs.value).toBe(70_000);

    const cover = coverSummary(session.value!);
    expect(cover).toMatchObject({ lockMode: true, focusLost: 1, locks: 1, lockedMs: 70_000, unlockedByCode: 1, unlockedFromBoard: 0, unlockFailures: 1 });
    expect(leftWindowLine(cover)).toBe('1 time, locked for 1 min 10 s');
  });

  it('typing the code can add time, and the time is in the record', async () => {
    const ends = session.value!.endsAtMs;
    await leftExam(REASONS.tab);
    await unlockWithCode('4719', 5);
    expect(session.value!.endsAtMs - ends).toBe(5 * 60_000);
    expect(events('invigilator_control')[0].data).toMatchObject({ action: 'add_time', minutes: 5, via: 'laptop' });
    expect(coverSummary(session.value!).timeAddedMin).toBe(5);
  });

  it('after three wrong codes in a row the lock screen waits before taking another', async () => {
    await leftExam(REASONS.tab);
    for (let i = 0; i < CODE_TRIES; i++) expect(await unlockWithCode('0000')).toBe('wrong');
    expect(await unlockWithCode('4719')).toBe('wait');
    at(30_001);
    expect(await unlockWithCode('4719')).toBe('unlocked');
  });

  it("the invigilator's pause stops the clock, and resuming gives the time back", async () => {
    await holdExam('c1');
    expect(blocked.value).toBe(true);
    const left = remainingMs.value;
    at(120_000);
    expect(remainingMs.value).toBe(left);
    await releaseExam('c2');
    expect(blocked.value).toBe(false);
    expect(remainingMs.value).toBe(left);
    const [pause, resume] = events('invigilator_control');
    expect(pause.data).toMatchObject({ action: 'pause', controlId: 'c1' });
    expect(resume.data).toMatchObject({ action: 'resume', controlId: 'c2', clockStoppedMs: 120_000 });
    expect(coverSummary(session.value!)).toMatchObject({ invigilatorPauses: 1, invigilatorPausedMs: 120_000 });
  });

  it('added time lets the time warnings sound again', async () => {
    session.value!.warned = [10, 5];
    session.value!.endsAtMs = clock + 4 * 60_000;
    await addTime(10, 'board', 'c9');
    expect(session.value!.warned).toEqual([]);
    expect(Math.round(remainingMs.value / 60_000)).toBe(14);
  });
});

describe('a centre exam started from the board', () => {
  const centreSetup = (examId: string): SetupConfig => ({ ...defaultSetup(), lock: true, centre: { examId, studentId: 's01' } });
  const events = (type: string) => session.value!.events.filter((e) => e.type === type);
  const doc = document as any;
  let clock = Date.parse('2026-12-13T09:00:00Z');
  const at = (ms: number) => {
    clock += ms;
    vi.setSystemTime(clock);
    now.value = clock;
  };
  /** Whether the exam window is in front (the invigilator's board in another window is not). */
  const inFront = (yes: boolean) => {
    doc.visibilityState = yes ? 'visible' : 'hidden';
    doc.hasFocus = () => yes;
  };

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    at(60 * 60_000);
    resetExamState({ keepListening: true });
  });
  afterEach(() => {
    resetExamState({ keepListening: true });
    inFront(true);
    vi.useRealTimers();
  });

  it('leaving the waiting room is recorded but neither locks nor counts as leaving the exam', async () => {
    await startSession(centreSetup('e1'), null, { waiting: true });
    inFront(false);
    await leftExam(REASONS.tab);
    expect(blocked.value).toBe(false);
    expect(events('focus_lost')[0].data).toMatchObject({ why: REASONS.tab, beforeStart: true });
    expect(coverSummary(session.value!).focusLost).toBe(0);
    expect(buildStatus(session.value!, clock)!.leftWindow).toBe(0);
  });

  it('a start while away does not lock until the student is back; leaving after that does', async () => {
    await startSession(centreSetup('e1'), null, { waiting: true });
    inFront(false);
    await startFromBoard(new Date(clock).toISOString(), 0);
    at(LEAVE_DEBOUNCE_MS + 1);
    await leftExam(REASONS.window);
    expect(blocked.value).toBe(false);
    inFront(true);
    backAtExam();
    at(LEAVE_DEBOUNCE_MS + 1);
    await leftExam(REASONS.window);
    expect(blocked.value).toBe(true);
    expect(coverSummary(session.value!).focusLost).toBe(1);
  });

  it('being away at the start of one exam never carries over to the next exam on this laptop', async () => {
    await startSession(centreSetup('e1'), null, { waiting: true });
    inFront(false);
    await startFromBoard(new Date(clock).toISOString(), 0);
    // Never back at the first exam (it was ended from the board); then a second exam opens here.
    resetExamState({ keepListening: true });
    inFront(true);
    await startSession({ ...defaultSetup(), code: '4719', lock: true }, null);
    at(LEAVE_DEBOUNCE_MS + 1);
    await leftExam(REASONS.window);
    expect(blocked.value).toBe(true);
  });
});
