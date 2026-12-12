import { beforeEach, describe, expect, it, vi } from 'vitest';

// Whose exam is open on a shared computer, what may be done with it, and whose name a sample
// exam carries. Page globals and a small stand-in for the browser's storage, as in exam-flow.
const h = vi.hoisted(() => {
  const g = globalThis as any;
  g.location ??= { pathname: '/student', hash: '' };
  g.history ??= { pushState() {}, replaceState() {} };
  g.addEventListener ??= () => {};
  g.removeEventListener ??= () => {};
  g.scrollTo ??= () => {};
  g.cancelAnimationFrame ??= () => {};
  g.document ??= { documentElement: { dataset: {}, style: { setProperty() {} } } };
  g.window ??= g;
  return { saved: null as any, outbox: [] as any[], room: true };
});

vi.mock('../web/src/trust/db', () => ({
  saveSession: async (s: unknown) => void (h.saved = s),
  loadSession: async () => h.saved,
  clearSession: async () => void (h.saved = null),
  putAudio: async () => {},
  getAudio: async () => undefined,
  allAudio: async () => [],
  outboxStore: {
    all: async () => h.outbox,
    has: async () => false,
    put: async (e: unknown) => {
      if (!h.room) throw new Error('no room');
      h.outbox.push(e);
    },
    remove: async () => {},
  },
}));

import { accounts, type Account } from '../web/src/state/account';
import { resetExamState, session, startSession, submitTyped, whenIdle } from '../web/src/state/exam';
import { leaveExam, openExam } from '../web/src/state/open-exam';
import { asSignedIn, defaultSetup, type SetupConfig } from '../web/src/state/setup';
import { route } from '../web/src/router';

const kabir: Account = { role: 'student', name: 'Kabir Singh', studentId: 's-kabir', roll: '12' };
const diya: Account = { role: 'student', name: 'Diya Rao', studentId: 's-diya', roll: '13' };
const signedIn = (a?: Account) => (accounts.value = a ? { student: a } : {});

const centreExam = (a: Account): SetupConfig => ({
  ...defaultSetup(),
  candidateName: a.name,
  roll: a.roll!,
  code: '',
  centre: { examId: 'e1', studentId: a.studentId!, title: 'Science, Term 2' },
});

beforeEach(() => {
  resetExamState({ keepListening: true });
  h.saved = null;
  h.outbox = [];
  h.room = true;
  route.value = '/exam';
  signedIn();
});

describe('whose exam is open', () => {
  it("a student's own running exam: continue it, and no way to leave it", async () => {
    signedIn(kabir);
    await startSession(centreExam(kabir), null);
    expect(await openExam()).toMatchObject({ mine: true, practice: false, canLeave: false, title: 'Science, Term 2' });
  });

  it('the next student is told whose it is and may leave it, never continue it', async () => {
    signedIn(kabir);
    await startSession(centreExam(kabir), null);
    signedIn(diya);
    const open = (await openExam())!;
    expect(open).toMatchObject({ mine: false, canLeave: true });
    expect(open.heading).toBe('Kabir Singh\'s exam "Science, Term 2" is open on this computer.');
    expect(open.reason).toMatch(/not submitted/);
  });

  it("a sample exam started before signing in is not the signed-in student's", async () => {
    await startSession(defaultSetup(), null);
    expect(await openExam()).toMatchObject({ mine: true, practice: true });
    signedIn(kabir);
    expect(await openExam()).toMatchObject({ mine: false, practice: true, canLeave: true });
  });

  it('an old exam of their own: says its time ended, and can be left', async () => {
    signedIn(kabir);
    await startSession(centreExam(kabir), null);
    session.value = { ...session.value!, endsAtMs: Date.now() - 60_000 };
    const open = (await openExam())!;
    expect(open).toMatchObject({ mine: true, canLeave: true });
    expect(open.reason).toMatch(/^Its time ended/);
  });

  it('nobody signed in, logging in to another exam: the one left open is not theirs', async () => {
    await startSession(centreExam(kabir), null);
    expect(await openExam('e1')).toMatchObject({ mine: true, name: 'Kabir Singh' });
    expect(await openExam('e2')).toMatchObject({ mine: false, canLeave: true });
  });

  it("speech is never written into another student's exam", async () => {
    signedIn(kabir);
    await startSession(centreExam(kabir), null);
    signedIn(diya);
    const { engine } = await import('../web/src/state/exam');
    engine.onFinal({ transcript: 'the sky is blue full stop', alternatives: [], confidence: 1, startMs: 0, endMs: 1, lang: 'en-IN' });
    await new Promise((r) => setTimeout(r, 20));
    await whenIdle();
    expect(Object.values(session.value!.answers).every((a) => !a.blocks.length)).toBe(true);
  });
});

describe('leaving an exam', () => {
  it('a sample is closed and nothing is handed in', async () => {
    signedIn(kabir);
    await startSession(asSignedIn(defaultSetup()), null);
    submitTyped('the sky is blue full stop');
    await whenIdle();
    expect((await openExam())!.ask).toMatch(/not kept/);
    expect(await leaveExam()).toBe(true);
    expect(h.saved).toBeNull();
    expect(h.outbox).toHaveLength(0);
    expect(await openExam()).toBeNull();
  });

  it("another student's answers are handed in first, as they are", async () => {
    signedIn(kabir);
    await startSession(centreExam(kabir), null);
    submitTyped('the sky is blue full stop');
    await whenIdle();
    signedIn(diya);
    expect((await openExam())!.ask).toMatch(/handed in as they are/);
    expect(await leaveExam()).toBe(true);
    expect(h.outbox).toHaveLength(1);
    const bundle = h.outbox[0].bundle;
    expect(bundle.header.candidate).toEqual({ name: 'Kabir Singh', roll: '12' });
    expect(bundle.events.at(-1)).toMatchObject({ type: 'submit', data: { auto: false, endedBy: 'closed' } });
    expect(h.saved).toBeNull();
  });

  it('answers that could not be saved for sending stay on this computer', async () => {
    signedIn(kabir);
    await startSession(centreExam(kabir), null);
    submitTyped('the sky is blue full stop');
    await whenIdle();
    signedIn(diya);
    h.room = false;
    expect(await leaveExam()).toBe(false);
    expect(h.saved?.header.candidate.name).toBe('Kabir Singh');
  });

  it('an exam with nothing written is just closed', async () => {
    signedIn(kabir);
    await startSession(centreExam(kabir), null, { waiting: true });
    expect((await openExam())!.canLeave).toBe(true);
    await leaveExam();
    expect(h.outbox).toHaveLength(0);
    expect(h.saved).toBeNull();
  });
});

describe('whose name a sample exam carries', () => {
  it('the signed-in student, not the stand-in', () => {
    expect(asSignedIn(defaultSetup())).toMatchObject({ candidateName: 'Demo Student', roll: 'DEMO-001' });
    signedIn(kabir);
    expect(asSignedIn(defaultSetup())).toMatchObject({ candidateName: 'Kabir Singh', roll: '12' });
  });

  it('a guest by name; a candidate the invigilator named stays', () => {
    signedIn({ role: 'student', name: 'Guest' });
    expect(asSignedIn(defaultSetup())).toMatchObject({ candidateName: 'Guest', roll: 'DEMO-001' });
    signedIn(kabir);
    expect(asSignedIn({ ...defaultSetup(), candidateName: 'Riya', roll: '7268' })).toMatchObject({ candidateName: 'Riya', roll: '7268' });
  });
});
