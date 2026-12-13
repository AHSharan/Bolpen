import express from 'express';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { CentreExam, CentrePaper, Control, LiveReply, LiveStatus, LoginReply, Student } from '../shared/centre';
import { CentreError, centreRouter, CentreStore, dateOfBirth, LiveRoom, sampleCentre } from '../server/centre';
import { apiRouter } from '../server/routes';
import { SAMPLE_PAPERS } from '../web/src/paper/sample';

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'bolpen-centre-'));
const dirs: string[] = [];
afterAll(() => {
  for (const d of dirs) fs.rmSync(d, { recursive: true, force: true });
});
function store() {
  const d = tmp();
  dirs.push(d);
  return { dir: d, store: new CentreStore(d) };
}
const fails = (fn: () => unknown, status: number) => {
  try {
    fn();
  } catch (e) {
    expect(e).toBeInstanceOf(CentreError);
    expect((e as CentreError).status).toBe(status);
    return (e as CentreError).message;
  }
  throw new Error('expected it to fail');
};

describe('the sample centre', () => {
  it('has a class of eight with dates of birth, two with compensatory time, every sample paper, and an exam today', () => {
    const now = new Date(2026, 11, 13, 9, 7);
    const s = sampleCentre(now);
    expect(s.students).toHaveLength(8);
    expect(s.students.every((x) => x.group === '10 A')).toBe(true);
    expect(s.students.filter((x) => x.compensatory)).toHaveLength(2);
    expect(s.students.every((x) => dateOfBirth(x.dob) === x.dob)).toBe(true);
    expect(s.papers.map((p) => p.source)).toEqual(SAMPLE_PAPERS.map((p) => p.text));
    expect(s.papers.every((p) => p.title.length > 0)).toBe(true);
    const today = s.exams.find((e) => e.id === 'e-today')!;
    const at = new Date(today.startsAt);
    expect(at.toDateString()).toBe(now.toDateString());
    expect(at.getTime()).toBeGreaterThan(now.getTime());
    expect(today.status).toBe('scheduled');
    expect(today.startedAt).toBeUndefined();
    expect('startCode' in today).toBe(false);
    expect(today.studentIds).toHaveLength(8);
  });

  it("has today's eight demo exams: one per language, Kannada included, and the GATE-style and JEE Main-style papers", () => {
    const s = sampleCentre(new Date(2026, 11, 13, 9, 7));
    expect(s.exams.map((e) => e.id)).toEqual(['e-today', 'e-hindi', 'e-marathi', 'e-telugu', 'e-gujarati', 'e-kannada', 'e-gate', 'e-jee']);
    expect(s.exams.find((e) => e.id === 'e-kannada')).toMatchObject({ paperId: 'p-kn', title: 'ಕನ್ನಡ · Science and maths test', durationMin: 30, status: 'scheduled' });
    expect(s.papers.find((p) => p.id === 'p-kn')?.title).toContain('ಹತ್ತನೇ ತರಗತಿ');
    // Every demo exam's paper is in the centre, and every candidate sits every exam.
    expect(s.exams.every((e) => s.papers.some((p) => p.id === e.paperId) && e.studentIds.length === 8)).toBe(true);
  });

  it('keeps a late-evening exam on the same day', () => {
    const now = new Date(2026, 11, 13, 23, 55);
    const at = new Date(sampleCentre(now).exams[0].startsAt);
    expect(at.toDateString()).toBe(now.toDateString());
  });

  it("keeps the demo's exams today's on a later day: scheduled again, unless one is running", () => {
    const d = tmp();
    dirs.push(d);
    const s = new CentreStore(d);
    s.reset(new Date(2026, 11, 11, 20, 0));
    s.start('e-hindi', new Date(2026, 11, 11, 20, 5));
    s.end('e-hindi');
    s.start('e-gate', new Date(2026, 11, 11, 20, 6));
    const mine = s.addExam({ paperId: 'p-demo', studentIds: ['s01'], startsAt: new Date(2026, 11, 11, 21, 0).toISOString(), durationMin: 30 });
    // The same day: nothing moves.
    expect(s.keepDemoToday(new Date(2026, 11, 11, 23, 0))).toEqual([]);
    const demoDay = new Date(2026, 11, 13, 9, 30);
    const moved = s.keepDemoToday(demoDay);
    expect(moved).toContain('e-today');
    expect(moved).toContain('e-hindi');
    expect(moved).not.toContain('e-gate');
    const hindi = s.exam('e-hindi');
    expect(hindi.status).toBe('scheduled');
    expect(hindi.startedAt).toBeUndefined();
    expect(new Date(hindi.startsAt).toDateString()).toBe(demoDay.toDateString());
    expect(s.exam('e-gate').status).toBe('live');
    // An exam the teacher set keeps its own date.
    expect(s.exam(mine.id).startsAt).toBe(mine.startsAt);
    expect(s.keepDemoToday(demoDay)).toEqual([]);
  });
});

describe('CentreStore', () => {
  it('seeds a new centre once, as plain JSON files, and keeps changes', () => {
    const { dir, store: a } = store();
    for (const f of ['students', 'papers', 'exams']) expect(fs.existsSync(path.join(dir, 'centre', `${f}.json`))).toBe(true);
    const added = a.addStudent({ name: '  Asha   Rao ', roll: 'X-9', group: '10 B', compensatory: true, lang: 'hi' });
    expect(added.name).toBe('Asha Rao');
    const b = new CentreStore(dir);
    expect(b.students()).toHaveLength(9);
    expect(b.students().find((s) => s.id === added.id)?.lang).toBe('hi');
  });

  it('reads dates of birth written either way, and only real past dates', () => {
    expect(dateOfBirth('2010-03-14')).toBe('2010-03-14');
    expect(dateOfBirth('14/03/2010')).toBe('2010-03-14');
    expect(dateOfBirth('4-3-2010')).toBe('2010-03-04');
    expect(dateOfBirth('2010-02-30')).toBeNull();
    expect(dateOfBirth('3000-01-01')).toBeNull();
    expect(dateOfBirth('soon')).toBeNull();
    expect(dateOfBirth(20100314)).toBeNull();
  });

  it('checks students: name, roll, a known language and a roll number nobody else has', () => {
    const { store: s } = store();
    expect(fails(() => s.addStudent({ name: '', roll: '1', group: 'A' }), 400)).toContain('Name');
    expect(fails(() => s.addStudent({ name: 'A', roll: '1', group: 'A', lang: 'fr' }), 400)).toContain('language');
    expect(fails(() => s.addStudent({ name: 'A', roll: '00001', group: 'A' }), 409)).toContain('Aarav Sharma');
    const k = s.updateStudent('s05', { name: 'Kabir S.' });
    expect(k).toMatchObject({ id: 's05', name: 'Kabir S.', roll: '00005', compensatory: true, lang: 'hi' });
    fails(() => s.updateStudent('nobody', { name: 'X' }), 404);
  });

  it('takes a deleted student off exams that have not started', () => {
    const { store: s } = store();
    s.deleteStudent('s01');
    expect(s.students().some((x) => x.id === 's01')).toBe(false);
    expect(s.exam('e-today').studentIds).not.toContain('s01');
    fails(() => s.deleteStudent('s01'), 404);
  });

  it('saves only papers that parse, with pictures only for its questions', () => {
    const { store: s } = store();
    expect(fails(() => s.addPaper({ source: '' }), 400)).toContain('empty');
    fails(() => s.addPaper({ source: 'title: X\nQ1 [2 marks] [mode: nonsense]: hello' }), 400);
    const src = 'title: Physics test\nQ1 [2 marks]: What is light?';
    const p = s.addPaper({ source: src, images: { Q1: 'data:image/png;base64,AAAA' } });
    expect(p.title).toBe('Physics test');
    expect(p.images?.Q1).toMatch(/^data:image/);
    fails(() => s.addPaper({ source: src, images: { Q7: 'data:image/png;base64,AAAA' } }), 400);
    fails(() => s.addPaper({ source: src, images: { Q1: 'https://example.com/x.png' } }), 400);
    expect(s.addPaper({ source: src, title: 'Renamed' }).title).toBe('Renamed');
  });

  it('will not delete a paper an exam still needs', () => {
    const { store: s } = store();
    expect(fails(() => s.deletePaper('p-class10'), 409)).toContain('Science and Maths');
    expect(fails(() => s.deletePaper('p-te'), 409)).toContain('Science and maths test');
    s.deleteExam('e-telugu');
    s.deletePaper('p-te');
    expect(s.papers().some((p) => p.id === 'p-te')).toBe(false);
  });

  it('sets exams with a paper, students, a time and a sensible duration', () => {
    const { store: s } = store();
    const base = { paperId: 'p-mr', studentIds: ['s03', 's03', 's04'], startsAt: '2026-12-14T05:30:00.000Z', durationMin: 45 };
    const e = s.addExam(base);
    expect(e).toMatchObject({ status: 'scheduled', studentIds: ['s03', 's04'], compensatory: true, fullStopsOnPauses: true, locked: false, camera: false });
    expect(e.title.length).toBeGreaterThan(0);
    expect('startCode' in e).toBe(false);
    fails(() => s.addExam({ ...base, paperId: 'nope' }), 400);
    fails(() => s.addExam({ ...base, studentIds: [] }), 400);
    fails(() => s.addExam({ ...base, studentIds: ['ghost'] }), 400);
    fails(() => s.addExam({ ...base, startsAt: 'soon' }), 400);
    fails(() => s.addExam({ ...base, durationMin: 2 }), 400);
    fails(() => s.addExam({ ...base, durationMin: 30.5 }), 400);
  });

  it('starts and ends an exam in order', () => {
    const { store: s } = store();
    fails(() => s.end('e-today'), 409);
    const at = new Date('2026-12-13T04:30:00.000Z');
    expect(s.start('e-today', at)).toMatchObject({ status: 'live', startedAt: at.toISOString() });
    // Starting again keeps the first start time: every clock counts from it.
    expect(s.start('e-today').startedAt).toBe(at.toISOString());
    fails(() => s.deleteExam('e-today'), 409);
    expect(s.end('e-today').status).toBe('ended');
    fails(() => s.start('e-today'), 409);
    s.deleteExam('e-today');
    fails(() => s.exam('e-today'), 404);
  });
});

describe('LiveRoom', () => {
  it("sends each control once, to its student or to everyone", () => {
    const room = new LiveRoom();
    const c = (id: string, studentId?: string): Control => ({ id, examId: 'e1', at: '', by: 'invigilator', do: { action: 'pause' }, ...(studentId ? { studentId } : {}) });
    room.addControl(c('c1'));
    room.addControl(c('c2', 's1'));
    expect(room.take('e1', 's1').map((x) => x.id)).toEqual(['c1', 'c2']);
    expect(room.take('e1', 's1')).toEqual([]);
    expect(room.take('e1', 's2').map((x) => x.id)).toEqual(['c1']);
  });

  it('holds back a roll number after too many wrong logins, for a minute', () => {
    const room = new LiveRoom();
    for (let i = 0; i < 8; i++) room.wrongLogin('e1', '00001', 1000);
    expect(room.loginBlocked('e1', '00001', 2000)).toBe(true);
    expect(room.loginBlocked('e1', '00001', 70_000)).toBe(false);
    expect(room.loginBlocked('e1', '00002', 2000)).toBe(false);
  });
});

describe('/api/centre', () => {
  let base = '';
  let close = () => {};
  const dataDir = tmp();
  dirs.push(dataDir);

  beforeAll(async () => {
    const app = express();
    app.use('/api', await apiRouter({ port: 0, dataDir, demoMode: true, centreName: 'Test Centre', maxUploadMb: 10, appVersion: 'test' }));
    const server = app.listen(0);
    await new Promise((r) => server.once('listening', r));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/centre`;
    close = () => server.close();
  });
  afterAll(() => close());

  const call = async <T = any>(method: string, url: string, body?: unknown) => {
    const res = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: res.status, body: (await res.json()) as T };
  };

  it('lists, adds, changes and deletes students', async () => {
    const list = await call<Student[]>('GET', '/students');
    expect(list.body).toHaveLength(8);
    const added = await call<Student>('POST', '/students', { name: 'Asha Rao', roll: 'A123', group: '10 B', compensatory: false, lang: 'en', dob: '02/09/2010' });
    expect(added.status).toBe(201);
    expect(added.body.dob).toBe('2010-09-02');
    expect((await call('POST', '/students', { name: 'Someone', roll: 'A124', group: '10 B', dob: '31/02/2010' })).status).toBe(400);
    expect((await call('POST', '/students', { name: 'Twin', roll: 'a123', group: '10 B' })).status).toBe(409);
    const changed = await call<Student>('PUT', `/students/${added.body.id}`, { ...added.body, compensatory: true });
    expect(changed.body.compensatory).toBe(true);
    expect((await call('DELETE', `/students/${added.body.id}`)).status).toBe(200);
    expect((await call('DELETE', `/students/${added.body.id}`)).status).toBe(404);
    expect((await call('DELETE', '/students/..%2F..%2Fetc')).status).toBe(404);
  });

  it('adds and deletes papers', async () => {
    const p = await call<CentrePaper>('POST', '/papers', { title: '', source: 'title: Short test\nQ1 [1 marks]: Name a planet.' });
    expect(p.status).toBe(201);
    expect(p.body.title).toBe('Short test');
    expect((await call<CentrePaper[]>('GET', '/papers')).body.some((x) => x.id === p.body.id)).toBe(true);
    expect((await call('POST', '/papers', { source: 'Q1 [x marks' })).status).toBe(400);
    expect((await call('DELETE', `/papers/${p.body.id}`)).status).toBe(200);
  });

  it('runs an exam: set, candidates log in and wait, start for everyone, live status and controls, end', async () => {
    const set = await call<CentreExam>('POST', '/exams', { paperId: 'p-demo', title: 'Mock', studentIds: ['s01', 's02'], startsAt: new Date().toISOString(), durationMin: 30, locked: true });
    expect(set.status).toBe(201);
    const id = set.body.id;
    expect((await call<CentreExam[]>('GET', '/exams?studentId=s01')).body.some((e) => e.id === id)).toBe(true);
    expect((await call<CentreExam[]>('GET', '/exams?studentId=s03')).body.some((e) => e.id === id)).toBe(false);

    // Candidates log in at the computer with roll number and date of birth, before the start.
    const login = (roll: string, dob: string) => call<LoginReply>('POST', `/exams/${id}/login`, { roll, dob });
    expect((await login('00001', '2010-01-02')).status).toBe(403);
    expect((await login('00003', '2010-01-01')).status).toBe(403); // not set this exam
    expect((await login('', '2010-01-01')).status).toBe(400);
    const before = Date.now();
    const joined = await login(' 00 001 ', '01/01/2010');
    expect(joined.status).toBe(200);
    expect(joined.body.student.id).toBe('s01');
    expect(joined.body.paper.id).toBe('p-demo');
    expect(joined.body.exam).toMatchObject({ status: 'scheduled', locked: true });
    expect(joined.body.serverNow).toBeGreaterThanOrEqual(before);

    // Ready on the board as soon as they log in; the computer waits, and is told when the exam starts.
    let board = await call<LiveStatus[]>('GET', `/exams/${id}/live`);
    expect(board.body).toMatchObject([{ studentId: 's01', state: 'waiting' }]);
    const waiting = { examId: id, studentId: 's01', state: 'waiting', question: 1, questions: 6, words: 0, secondsLeft: 2400, leftWindow: 0 };
    expect((await call<LiveReply>('POST', '/live', waiting)).body).toMatchObject({ controls: [], exam: { status: 'scheduled' } });
    const started = await call<CentreExam>('POST', `/exams/${id}/start`);
    expect(started.body.status).toBe('live');
    const reply = (await call<LiveReply>('POST', '/live', waiting)).body;
    expect(reply.exam).toEqual({ status: 'live', startedAt: started.body.startedAt });
    expect(Math.abs(reply.serverNow - Date.now())).toBeLessThan(5000);
    // A candidate who logs in after the start gets the start time too.
    expect((await login('00002', '2010-01-01')).body.exam.startedAt).toBe(started.body.startedAt);

    const status = { examId: id, studentId: 's01', state: 'writing', question: 2, questions: 6, words: 41, secondsLeft: 1500, leftWindow: 1 };
    expect((await call<LiveReply>('POST', '/live', status)).body.controls).toEqual([]);
    expect((await call('POST', '/live', { ...status, studentId: 's09' })).status).toBe(403);
    expect((await call('POST', '/live', { ...status, state: 'dancing' })).status).toBe(400);
    expect((await call('POST', '/live', { ...status, snapshot: 'javascript:alert(1)' })).status).toBe(400);
    // A camera picture is sent once; the board keeps it while the camera is on.
    const shot = 'data:image/jpeg;base64,AAAA';
    await call('POST', '/live', { ...status, cameraOn: true, snapshot: shot });
    await call('POST', '/live', { ...status, cameraOn: true });
    expect((await call<LiveStatus[]>('GET', `/exams/${id}/live`)).body.find((x) => x.studentId === 's01')?.snapshot).toBe(shot);
    await call('POST', '/live', status);
    expect((await call<LiveStatus[]>('GET', `/exams/${id}/live`)).body.find((x) => x.studentId === 's01')).not.toHaveProperty('snapshot');

    // Controls reach the right computer once.
    expect((await call('POST', `/exams/${id}/control`, { studentId: 's01', do: { action: 'add_time', minutes: 10 } })).status).toBe(201);
    expect((await call('POST', `/exams/${id}/control`, { do: { action: 'lock' } })).status).toBe(201);
    expect((await call('POST', `/exams/${id}/control`, { do: { action: 'add_time', minutes: 0 } })).status).toBe(400);
    expect((await call('POST', `/exams/${id}/control`, { do: { action: 'explode' } })).status).toBe(400);
    expect((await call('POST', `/exams/${id}/control`, { studentId: 's07', do: { action: 'pause' } })).status).toBe(403);
    const got = await call<{ controls: Control[] }>('POST', '/live', status);
    expect(got.body.controls.map((c) => c.do)).toEqual([{ action: 'add_time', minutes: 10 }, { action: 'lock' }]);
    expect((await call<{ controls: Control[] }>('POST', '/live', status)).body.controls).toEqual([]);
    board = await call<LiveStatus[]>('GET', `/exams/${id}/live`);
    expect(board.body[0]).toMatchObject({ state: 'writing', words: 41, leftWindow: 1 });
    expect(Date.parse(board.body[0].seenAt)).toBeGreaterThan(0);

    // Ending tells every computer, and nobody can log in after.
    expect((await call<CentreExam>('POST', `/exams/${id}/end`)).body.status).toBe('ended');
    expect((await call<{ controls: Control[] }>('POST', '/live', status)).body.controls.map((c) => c.do.action)).toEqual(['end']);
    expect((await login('00002', '2010-01-01')).status).toBe(409);
  });

  it('holds back a roll number after too many wrong dates of birth', async () => {
    const set = await call<CentreExam>('POST', '/exams', { paperId: 'p-demo', studentIds: ['s04'], startsAt: new Date().toISOString(), durationMin: 30 });
    const login = (dob: string) => call<{ error?: string }>('POST', `/exams/${set.body.id}/login`, { roll: '00004', dob });
    for (let i = 0; i < 8; i++) expect((await login('2000-01-01')).body.error).toBe('The roll number or date of birth is wrong.');
    expect((await login('2010-01-01')).status).toBe(429);
  });

  it('changes a waiting candidate’s settings before the start only, and keeps what each computer shows', async () => {
    const set = await call<CentreExam>('POST', '/exams', { paperId: 'p-demo', studentIds: ['s06'], startsAt: new Date().toISOString(), durationMin: 30 });
    const id = set.body.id;
    const waiting = { examId: id, studentId: 's06', state: 'waiting', question: 1, questions: 6, words: 0, secondsLeft: 1800, leftWindow: 0, access: { theme: 'contrast', textSize: 'huge' } };
    await call('POST', '/live', waiting);
    expect((await call<LiveStatus[]>('GET', `/exams/${id}/live`)).body[0].access).toEqual({ theme: 'contrast' });
    expect((await call('POST', `/exams/${id}/control`, { studentId: 's06', do: { action: 'settings', access: { textSize: 'larger', junk: true } } })).status).toBe(201);
    expect((await call('POST', `/exams/${id}/control`, { studentId: 's06', do: { action: 'settings', access: { textSize: 'tiny' } } })).status).toBe(400);
    expect((await call<{ controls: Control[] }>('POST', '/live', waiting)).body.controls.map((c) => c.do)).toEqual([{ action: 'settings', access: { textSize: 'larger' } }]);
    await call('POST', `/exams/${id}/start`);
    const late = await call<{ error: string }>('POST', `/exams/${id}/control`, { studentId: 's06', do: { action: 'settings', access: { theme: 'dark' } } });
    expect(late.status).toBe(409);
    expect(late.body.error).toBe('The exam has started. Settings stay as they are.');
  });

  it('turns away bad exams and unknown ids', async () => {
    expect((await call('POST', '/exams', { paperId: 'p-demo', studentIds: [], startsAt: 'x', durationMin: 30 })).status).toBe(400);
    expect((await call('POST', '/exams/nope/start')).status).toBe(404);
    expect((await call('GET', '/exams/nope/live')).status).toBe(404);
  });

  it('resets the demo to the sample centre', async () => {
    await call('POST', '/students', { name: 'Extra', roll: 'EX-1', group: '9 C' });
    expect((await call('POST', '/reset')).body).toEqual({ ok: true });
    const students = (await call<Student[]>('GET', '/students')).body;
    expect(students.map((s) => s.id)).toEqual(['s01', 's02', 's03', 's04', 's05', 's06', 's07', 's08']);
    expect((await call<CentreExam[]>('GET', '/exams')).body.find((e) => e.id === 'e-today')?.status).toBe('scheduled');
  });

  it("on the demo's next day, its exams are today's again and the board starts empty", async () => {
    const d = tmp();
    dirs.push(d);
    const store = new CentreStore(d);
    store.reset(new Date(2026, 11, 11, 20, 0));
    store.start('e-today', new Date(2026, 11, 11, 20, 1));
    store.end('e-today');
    const room = new LiveRoom();
    room.put({ examId: 'e-today', studentId: 's01', state: 'submitted', question: 1, questions: 7, words: 9, secondsLeft: 0, leftWindow: 0, seenAt: '' });
    let day = new Date(2026, 11, 11, 21, 0);
    const app = express();
    app.use(express.json());
    app.use('/c', centreRouter({ port: 0, dataDir: d, demoMode: true, centreName: 'T', maxUploadMb: 1, appVersion: 't' }, store, room, () => day));
    const server = app.listen(0);
    await new Promise((r) => server.once('listening', r));
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/c`;
    const exams = async () => (await (await fetch(`${url}/exams`)).json()) as CentreExam[];
    expect((await exams()).find((e) => e.id === 'e-today')?.status).toBe('ended');
    day = new Date(2026, 11, 13, 9, 0);
    const today = (await exams()).find((e) => e.id === 'e-today')!;
    const board = (await (await fetch(`${url}/exams/e-today/live`)).json()) as LiveStatus[];
    server.close();
    expect(today.status).toBe('scheduled');
    expect(new Date(today.startsAt).toDateString()).toBe(day.toDateString());
    expect(board).toEqual([]);
  });

  it('refuses to reset outside the demo', async () => {
    const d = tmp();
    dirs.push(d);
    const app = express();
    app.use('/api', await apiRouter({ port: 0, dataDir: d, demoMode: false, centreName: 'Real', maxUploadMb: 10, appVersion: 'test' }));
    const server = app.listen(0);
    await new Promise((r) => server.once('listening', r));
    const res = await fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/api/centre/reset`, { method: 'POST' });
    server.close();
    expect(res.status).toBe(403);
  });
});
