import express from 'express';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// U7, the live board: a student asks for the invigilator by voice and is first on the board until
// Done; absences and incidents go in the room log; names, needs and "last seen" in plain words.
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

import { CentreStore, centreRouter } from '../server/centre';
import { RoomLog, roomLogRouter } from '../server/room-log';
import type { Control, LiveStatus, Student } from '../shared/centre';
import { absentNow, entryText, type RoomEntry } from '../shared/room-log';
import { boardOrder, recordNeeds, seenText } from '../web/src/state/board';
import { chip, resetExamState, session, startSession, submitTyped, whenIdle } from '../web/src/state/exam';
import { helpAskedAt, isHelpRequest } from '../web/src/state/exam-help';
import { applyControls, buildStatus } from '../web/src/state/live';
import { defaultSetup } from '../web/src/state/setup';

const dirs: string[] = [];
afterAll(() => {
  for (const d of dirs) fs.rmSync(d, { recursive: true, force: true });
});
const tmp = () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'bolpen-board-'));
  dirs.push(d);
  return d;
};

describe('asking for the invigilator', () => {
  const me = { examId: 'E1', studentId: 'S7' };
  beforeEach(() => resetExamState({ keepListening: true }));
  afterEach(() => resetExamState({ keepListening: true }));

  it('hears "call the invigilator" and its other ways, and nothing that is only an answer', () => {
    for (const s of ['Call the invigilator.', 'I need the invigilator', 'raise my hand', 'Ma’am please come'.replace('’', "'")])
      expect(isHelpRequest(s), s).toBe(true);
    for (const s of ['the invigilator called my name', 'help', 'call the function f']) expect(isHelpRequest(s), s).toBe(false);
  });

  it('in a centre exam: is in the record and the live status until the board says Done', async () => {
    await startSession({ ...defaultSetup(), code: '', compensatory: false, centre: { ...me } }, null);
    submitTyped('call the invigilator');
    await whenIdle();
    expect(helpAskedAt.value).toBeTruthy();
    expect(chip.value?.text).toBe('The invigilator has been called. Keep writing if you can.');
    expect(session.value!.events.filter((e) => e.type === 'help_request').map((e) => e.data)).toEqual([{ asked: true, via: 'voice' }]);
    // Nothing went into the answer.
    expect(JSON.stringify(session.value!.answers)).not.toContain('invigilator');
    expect(buildStatus(session.value!, Date.now())!.help).toBe(helpAskedAt.value);
    // Asking again does not ask twice.
    submitTyped('call the invigilator');
    await whenIdle();
    expect(session.value!.events.filter((e) => e.type === 'help_request')).toHaveLength(1);
    // Done on the board.
    const done: Control = { id: 'c1', examId: 'E1', at: new Date().toISOString(), by: 'invigilator', do: { action: 'help_done' } };
    const { helpAnswered } = await import('../web/src/state/exam-help');
    await applyControls([done], me, [], {
      lock() {},
      unlock() {},
      pause() {},
      resume() {},
      addTime() {},
      end() {},
      settings() {},
      helpDone: (c) => helpAnswered(c.id),
    });
    expect(helpAskedAt.value).toBeNull();
    expect(buildStatus(session.value!, Date.now())!.help).toBeUndefined();
    expect(session.value!.events.filter((e) => e.type === 'help_request').map((e) => e.data)).toEqual([
      { asked: true, via: 'voice' },
      { answered: true, control: 'c1' },
    ]);
  });

  it('in practice there is no invigilator to call', async () => {
    await startSession(defaultSetup(), null);
    submitTyped('call the invigilator');
    await whenIdle();
    expect(helpAskedAt.value).toBeNull();
    expect(chip.value?.text).toBe('There is no invigilator in practice.');
  });
});

describe('the centre server', () => {
  async function serve() {
    const dataDir = tmp();
    const store = new CentreStore(dataDir);
    const app = express();
    app.use(express.json());
    app.use('/api', roomLogRouter(new RoomLog(dataDir, store)));
    app.use('/api/centre', centreRouter({ port: 0, dataDir, demoMode: true, centreName: 'Test', maxUploadMb: 5, appVersion: 't' } as any, store));
    const server = app.listen(0);
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
    const call = async (method: string, url: string, body?: unknown) => {
      const res = await fetch(base + url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      return { status: res.status, body: await res.json().catch(() => null) };
    };
    return { store, call, dataDir, close: () => server.close() };
  }

  it('passes a help request to the board, and takes Done as a control', async () => {
    const t = await serve();
    try {
      const exam = t.store.exams()[0];
      const sid = exam.studentIds[0];
      const help = new Date().toISOString();
      const st = { examId: exam.id, studentId: sid, state: 'writing', question: 1, questions: 6, words: 10, secondsLeft: 600, leftWindow: 0, help };
      t.store.start(exam.id, new Date());
      expect((await t.call('POST', '/centre/live', st)).status).toBe(200);
      const live = (await t.call('GET', `/centre/exams/${exam.id}/live`)).body as LiveStatus[];
      expect(live.find((s) => s.studentId === sid)?.help).toBe(help);
      expect((await t.call('POST', `/centre/exams/${exam.id}/control`, { studentId: sid, do: { action: 'help_done' } })).status).toBeLessThan(300);
    } finally {
      t.close();
    }
  });

  it('keeps the room log: absent, present, incidents, help given', async () => {
    const t = await serve();
    try {
      const exam = t.store.exams()[0];
      const [a, b] = exam.studentIds;
      const url = `/centre/exams/${exam.id}/log`;
      expect((await t.call('GET', url)).body).toEqual([]);
      expect((await t.call('POST', url, { studentId: a, kind: 'absent' })).status).toBe(201);
      const inc = await t.call('POST', url, { studentId: b, kind: 'incident', note: '  Unwell,   went out  ' });
      expect(inc.body).toMatchObject({ studentId: b, kind: 'incident', note: 'Unwell, went out' });
      await t.call('POST', url, { studentId: a, kind: 'present' });
      const list = (await t.call('GET', url)).body as RoomEntry[];
      expect(list.map((e) => e.kind)).toEqual(['absent', 'incident', 'present']);
      expect(absentNow(list).size).toBe(0);
      expect(fs.existsSync(path.join(t.dataDir, 'centre', 'room-log', `${exam.id}.json`))).toBe(true);
      // Refused in plain words.
      expect((await t.call('POST', url, { studentId: 'nobody', kind: 'absent' })).body.error).toBe('That student is not in this exam.');
      expect((await t.call('POST', url, { studentId: a, kind: 'sleeping' })).status).toBe(400);
      expect((await t.call('POST', url, { studentId: a, kind: 'incident' })).body.error).toBe('Say what happened, in a few words.');
      expect((await t.call('POST', url, { studentId: a, kind: 'incident', note: 'x'.repeat(201) })).status).toBe(400);
      expect((await t.call('POST', '/centre/exams/nope/log', { studentId: a, kind: 'absent' })).status).toBe(404);
      expect((await t.call('GET', '/centre/exams/..%2F..%2Fkeys/log')).status).toBe(404);
    } finally {
      t.close();
    }
  });
});

describe('the board in plain words', () => {
  const st = (o: Partial<LiveStatus>): LiveStatus => ({
    examId: 'E1',
    studentId: 's',
    state: 'writing',
    question: 1,
    questions: 5,
    words: 0,
    secondsLeft: 600,
    leftWindow: 0,
    seenAt: new Date(0).toISOString(),
    ...o,
  });
  const who = (id: string, roll: string) => ({ id, name: id, roll, group: '10 A', compensatory: false, lang: 'en' }) as Student;

  it('puts students asking for help first, longest waiting first, then locked ones, then by roll', () => {
    const rows = [
      { id: 'a', student: who('a', '1'), status: st({}) },
      { id: 'b', student: who('b', '2'), status: st({ state: 'locked' }) },
      { id: 'c', student: who('c', '3'), status: st({ help: '2026-12-13T05:10:00Z' }) },
      { id: 'd', student: who('d', '10') },
      { id: 'e', student: who('e', '4'), status: st({ help: '2026-12-13T05:05:00Z' }) },
    ];
    expect(boardOrder(rows).map((r) => r.id)).toEqual(['e', 'c', 'b', 'a', 'd']);
  });

  it('says when a computer was last heard from', () => {
    const now = Date.parse('2026-12-13T05:00:00Z');
    expect(seenText('2026-12-13T04:59:58Z', now)).toBe('Seen just now');
    expect(seenText('2026-12-13T04:59:40Z', now)).toBe('Seen 20 s ago');
    expect(seenText('2026-12-13T04:57:00Z', now)).toBe('Last seen 3 min ago');
    expect(seenText('2026-12-13T03:10:00Z', now)).toBe('Last seen 8:40 am');
  });

  it('shows needs from the record before the student logs in', () => {
    const s = { ...who('a', '1'), compensatory: true, lang: 'hi', access: { theme: 'contrast' } } as Student;
    expect(recordNeeds(s, true)).toEqual(expect.arrayContaining(['High contrast']));
    expect(recordNeeds(s, true).length).toBeGreaterThan(recordNeeds(s, false).length);
    expect(recordNeeds(s, false)).not.toContain('High contrast');
    expect(recordNeeds(undefined, true)).toEqual([]);
  });

  it('writes the room log in plain words', () => {
    const e = (kind: RoomEntry['kind'], note?: string): RoomEntry => ({ id: 'x', examId: 'E1', studentId: 'a', kind, note, at: '' });
    expect([e('absent'), e('present'), e('help_done'), e('incident', 'Unwell')].map((x) => entryText(x, 'Asha Rao'))).toEqual([
      'Asha Rao: marked absent',
      'Asha Rao: marked present',
      'Asha Rao: helped',
      'Asha Rao: Unwell',
    ]);
    expect([...absentNow([e('absent'), { ...e('absent'), studentId: 'b' }, e('present')])]).toEqual(['b']);
  });
});
