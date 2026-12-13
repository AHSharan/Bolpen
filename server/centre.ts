import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Request, Response, Router } from 'express';
import { cleanAccess, DISPLAY_KEYS } from '../shared/access';
import {
  plannedEnd,
  type CentreExam,
  type CentrePaper,
  type Control,
  type ControlAction,
  type LiveReply,
  type LiveState,
  type LiveStatus,
  type LoginReply,
  type Student,
} from '../shared/centre';
import { SeatBook } from './seats';
import { isLang } from '../shared/langs';
import { parsePaper, withoutKey } from '../web/src/paper/parse';
import { SAMPLE_DURATION_MIN, SAMPLE_PAPERS } from '../web/src/paper/sample';
import type { Config } from './config';

// The exam centre: students, papers and exams as plain JSON files in DATA_DIR/centre/, and what
// is happening in each exam right now (live statuses and the invigilator's controls) in memory.
// See shared/centre.ts for the types and the list of calls.

/** A request that cannot be done: the HTTP status and a plain sentence for the person. */
export class CentreError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

type Kind = 'students' | 'papers' | 'exams';
type ExamInput = Omit<CentreExam, 'id' | 'status' | 'startedAt' | 'createdAt'>;

const ID = /^[a-z0-9-]{2,40}$/;
const newId = (prefix: string) => `${prefix}-${crypto.randomBytes(4).toString('hex')}`;

function words(v: unknown, what: string, max: number): string {
  if (typeof v !== 'string' || !v.trim()) throw new CentreError(400, `${what} is missing.`);
  const t = v.trim().replace(/\s+/g, ' ');
  if (t.length > max) throw new CentreError(400, `${what} is too long (at most ${max} characters).`);
  return t;
}

const flag = (v: unknown, fallback: boolean) => (typeof v === 'boolean' ? v : fallback);

/** A date of birth as YYYY-MM-DD, from that or from DD/MM/YYYY (or with - or . between). Null when it is not a real, past date. */
export function dateOfBirth(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const t = v.trim();
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t);
  const dmy = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(t);
  const [y, m, d] = iso ? [iso[1], iso[2], iso[3]] : dmy ? [dmy[3], dmy[2], dmy[1]] : [];
  if (!y) return null;
  const date = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d)));
  if (date.getUTCDate() !== Number(d) || date.getUTCMonth() !== Number(m) - 1) return null;
  if (date.getUTCFullYear() < 1900 || date.getTime() > Date.now()) return null;
  return date.toISOString().slice(0, 10);
}

/** Roll numbers match whatever their case, spacing and dashes ("10A-01" is "10a 01" is "10A01"). */
const rollKey = (roll: string) => roll.replace(/[\s\-/.]+/g, '').toLowerCase();

function count(v: unknown, what: string, max = 1_000_000): number {
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0) throw new CentreError(400, `${what} must be a number.`);
  return Math.min(max, Math.round(n));
}

// ---------- the sample centre ----------

/** Every demo candidate's date of birth, so any of them can log in during a demo. */
export const DEMO_DOB = '2010-01-01';

type SampleSupport = Pick<Student, 'scribe' | 'readingHelp' | 'answerLangs' | 'certificate'>;
const SAMPLE_STUDENTS: [string, string, boolean, Student['lang'], Student['access']?, SampleSupport?][] = [
  // Extra time, and Bolpen as the scribe.
  ['Aarav Sharma', '00001', true, 'en', undefined, { scribe: 'bolpen', certificate: { kind: 'udid', note: 'UDID on file' } }],
  ['Ananya Iyer', '00002', false, 'en'],
  ['Rohan Patil', '00003', false, 'mr'],
  // Low vision: large print in high contrast, each question and its picture read aloud, and the paper read aloud.
  [
    'Priya Nair',
    '00004',
    false,
    'en',
    { theme: 'contrast', textSize: 'large', readAloud: true, pictureDescriptions: 'detailed' },
    { readingHelp: true, certificate: { kind: 'udid', note: 'UDID on file' } },
  ],
  // Extra time and a scribe in the room; answers in Hindi or English.
  [
    'Kabir Singh',
    '00005',
    true,
    'hi',
    undefined,
    { scribe: 'person', answerLangs: ['hi', 'en'], certificate: { kind: 'medical', note: 'Letter from the school doctor' } },
  ],
  ['Meera Reddy', '00006', false, 'te'],
  ['Ishaan Mehta', '00007', false, 'gu'],
  ['Diya Joshi', '00008', false, 'hi'],
];

// The demo papers' answer keys, here on the server so they never ship to a student's computer.
const CLASS_X_KEY = { Q3: 'B', Q6: 'B' };
// The marking guides of the demo paper's written questions, shown to the teacher while marking.
const SAMPLE_GUIDES: Record<string, Record<string, string>> = {
  demo: {
    Q1: '1 mark: scattering goes as 1 over wavelength to the fourth power. 1 mark: blue has a shorter wavelength than red. 1 mark: so blue is scattered most and reaches the eye from all over the sky.',
    Q2: '1 mark: green plants make food (glucose) from carbon dioxide and water. 1 mark: using sunlight and chlorophyll, giving out oxygen. Accept the answer in Hindi or English.',
    Q3: '1 mark: Pythagoras theorem named. 1 mark: AC² = 6² + 8². 1 mark: AC = 10 cm, with the unit.',
    Q4: '1 mark: a = 1, b = 2, c = −15 in the formula. 1 mark: discriminant 64. 1 mark: x = 3 or x = −5.',
    Q5: '1 mark each: cell, resistor, bulb and ammeter in series; voltmeter across the resistor; every part labelled. Take 1 mark off a voltmeter in series.',
    Q6: '1 mark: points plotted from x = −3 to 3. 1 mark: a smooth curve. 1 mark: cuts the x-axis at (−2, 0) and (2, 0), marked.',
    Q7: '1 mark: AB = 5 cm and BC = 6 cm. 1 mark: the 60° angle at B. Accept ±1 mm and ±1°.',
  },
};

const SAMPLE_KEYS: Record<string, Record<string, string>> = {
  hi: CLASS_X_KEY,
  mr: CLASS_X_KEY,
  te: CLASS_X_KEY,
  gu: CLASS_X_KEY,
  kn: CLASS_X_KEY,
  gate: { Q1: 'A', Q2: 'A', Q3: 'A,B,D', Q4: '12.5', Q5: 'C', Q6: 'A', Q7: 'A,B,C', Q8: '3', Q9: 'A,B,D', Q10: '0.16 to 0.17' },
  jee: { Q1: 'B', Q2: 'C', Q3: 'A', Q4: 'C', Q5: '40', Q6: '300', Q7: 'D', Q8: 'C', Q9: 'A', Q10: 'C', Q11: '3', Q12: '12.5', Q13: 'D', Q14: 'C', Q15: 'A', Q16: 'C', Q17: '5', Q18: '15' },
};

/** Today's demo exams, one per language, one GATE-style and one JEE Main-style: [id, paper, title, minutes, camera, calculator]. Every candidate sits every one. */
/** The two exams the demo room shows first; lock mode is off for them. */
export const DEMO_UNLOCKED = new Set(['e-today', 'e-gate']);

export const DEMO_EXAMS: [string, string, string, number, boolean?, boolean?][] = [
  // The English exam shows the camera: the student is asked first, and No thanks still lets them write.
  ['e-today', 'p-class10', 'Science and Maths, Term 2', SAMPLE_DURATION_MIN, true, true],
  ['e-hindi', 'p-hi', 'हिंदी · Science and maths test', 30],
  ['e-marathi', 'p-mr', 'मराठी · Science and maths test', 30],
  ['e-telugu', 'p-te', 'తెలుగు · Science and maths test', 30],
  ['e-gujarati', 'p-gu', 'ગુજરાતી · Science and maths test', 30],
  ['e-kannada', 'p-kn', 'ಕನ್ನಡ · Science and maths test', 30],
  // GATE allows its on-screen calculator.
  ['e-gate', 'p-gate', 'GATE-style practice paper', 30, false, true],
  // JEE Main allows no calculator.
  ['e-jee', 'p-jee', 'JEE Main-style practice paper', 30],
];

/** The demo centre: one class, the sample papers, and today's exams in every language. */
export function sampleCentre(now = new Date()): { students: Student[]; papers: CentrePaper[]; exams: CentreExam[] } {
  const created = now.toISOString();
  const students: Student[] = SAMPLE_STUDENTS.map(([name, roll, compensatory, lang, access, support], i) => ({
    id: `s${String(i + 1).padStart(2, '0')}`,
    name,
    roll,
    group: '10 A',
    compensatory,
    lang,
    dob: DEMO_DOB,
    ...(access ? { access } : {}),
    ...support,
  }));
  const papers: CentrePaper[] = SAMPLE_PAPERS.map((p) => ({
    id: `p-${p.id}`,
    title: parsePaper(p.text).paper.title,
    source: p.text,
    ...(SAMPLE_KEYS[p.id] ? { key: SAMPLE_KEYS[p.id] } : {}),
    ...(SAMPLE_GUIDES[p.id] ? { guide: SAMPLE_GUIDES[p.id] } : {}),
    createdAt: created,
  }));

  // Today's exams start at the next quarter hour, at least 15 minutes from now (and still today).
  let today = new Date(now);
  today.setMinutes(Math.ceil((today.getMinutes() + 15) / 15) * 15, 0, 0);
  if (today.getDate() !== now.getDate()) today = new Date(now);

  const exams: CentreExam[] = DEMO_EXAMS.map(([id, paperId, title, durationMin, camera, calculator]) => ({
    id,
    paperId,
    title,
    studentIds: students.map((s) => s.id),
    startsAt: today.toISOString(),
    durationMin,
    compensatory: true,
    fullStopsOnPauses: true,
    // The two exams shown in the demo room are not locked, so a demo on one laptop can switch
    // windows freely; the others keep lock mode.
    locked: !DEMO_UNLOCKED.has(id),
    camera: !!camera,
    calculator: !!calculator,
    status: 'scheduled',
    createdAt: created,
  }));
  return { students, papers, exams };
}

// ---------- the stored centre ----------

export class CentreStore {
  readonly dir: string;

  constructor(dataDir: string) {
    this.dir = path.join(dataDir, 'centre');
    fs.mkdirSync(this.dir, { recursive: true });
    // A new centre starts with the sample, so there is always something to try.
    if (!(['students', 'papers', 'exams'] as Kind[]).some((k) => fs.existsSync(this.file(k)))) this.reset();
  }

  private file(kind: Kind) {
    return path.join(this.dir, `${kind}.json`);
  }

  private read<T>(kind: Kind): T[] {
    try {
      const list = JSON.parse(fs.readFileSync(this.file(kind), 'utf8'));
      return Array.isArray(list) ? list : [];
    } catch {
      return [];
    }
  }

  private write(kind: Kind, list: unknown[]) {
    const file = this.file(kind);
    const tmp = `${file}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(list, null, 2));
    try {
      fs.renameSync(tmp, file);
    } catch {
      // Windows can refuse to replace a file another program has open: write it in place.
      fs.writeFileSync(file, JSON.stringify(list, null, 2));
      fs.rmSync(tmp, { force: true });
    }
  }

  reset(now = new Date()) {
    const sample = sampleCentre(now);
    this.write('students', sample.students);
    this.write('papers', sample.papers);
    this.write('exams', sample.exams);
  }

  /**
   * The demo's exams are today's exams on any day: on a later day, each one that is not running is
   * scheduled again for today, as when the demo was set up. Returns the ids that moved. One set for
   * earlier today that nobody started is set for later today, so it is still coming up.
   */
  keepDemoToday(now = new Date()): string[] {
    const dayStart = new Date(now);
    dayStart.setHours(0, 0, 0, 0);
    const fresh = new Map(sampleCentre(now).exams.map((e) => [e.id, e]));
    const moved: string[] = [];
    let later = false;
    const list = this.exams().map((e) => {
      const f = fresh.get(e.id);
      if (!f || e.status === 'live') return e;
      if (new Date(e.startsAt) >= dayStart) {
        if (e.status !== 'scheduled' || plannedEnd(e) > now.getTime()) return e;
        later = true;
        return { ...e, startsAt: f.startsAt };
      }
      moved.push(e.id);
      const { startedAt: _started, ...rest } = e;
      return { ...rest, startsAt: f.startsAt, status: 'scheduled' as const };
    });
    if (moved.length || later) this.write('exams', list);
    return moved;
  }

  // Students

  students(): Student[] {
    return this.read<Student>('students');
  }

  private studentFields(body: any, base?: Student): Omit<Student, 'id'> {
    const b = body ?? {};
    const lang = b.lang ?? base?.lang ?? 'en';
    if (typeof lang !== 'string' || !isLang(lang)) throw new CentreError(400, 'Choose one of the answer languages.');
    const s: Omit<Student, 'id'> = {
      name: words(b.name ?? base?.name, 'Name', 80),
      roll: words(b.roll ?? base?.roll, 'Roll number', 30),
      group: words(b.group ?? base?.group, 'Class', 30),
      compensatory: flag(b.compensatory, base?.compensatory ?? false),
      lang,
    };
    // Optional; an empty value clears it.
    const dob = b.dob === undefined ? base?.dob : b.dob;
    if (dob !== undefined && dob !== null && dob !== '') {
      const d = dateOfBirth(dob);
      if (!d) throw new CentreError(400, 'The date of birth is not a real date.');
      s.dob = d;
    }
    // Optional; null or an empty profile clears it.
    const access = b.access === undefined ? base?.access : cleanAccess(b.access);
    if (access) s.access = access;
    // Exam support (shared/centre.ts): missing keeps what is stored, null clears it, anything unknown is refused.
    const kept = (k: 'scribe' | 'readingHelp' | 'answerLangs' | 'certificate') => (b[k] === undefined ? base?.[k] : b[k]);
    const scribe = kept('scribe');
    if (scribe != null && scribe !== 'person' && scribe !== 'bolpen') throw new CentreError(400, 'The scribe is either a person in the room or Bolpen.');
    if (scribe) s.scribe = scribe;
    const reading = kept('readingHelp');
    if (reading != null && typeof reading !== 'boolean') throw new CentreError(400, 'Reading help is either on or off.');
    if (reading) s.readingHelp = true;
    const langs = kept('answerLangs');
    if (langs != null && (!Array.isArray(langs) || !langs.every((l) => typeof l === 'string' && isLang(l))))
      throw new CentreError(400, 'Choose the answer languages from the list.');
    const answerLangs = [...new Set([lang, ...(langs ?? [])])];
    if (answerLangs.length > 1) s.answerLangs = answerLangs;
    const cert = kept('certificate');
    if (cert != null) {
      if (typeof cert !== 'object' || !['udid', 'medical', 'other'].includes(cert.kind))
        throw new CentreError(400, 'Choose the kind of certificate: UDID, medical or other.');
      if (cert.note != null && typeof cert.note !== 'string')
        throw new CentreError(400, 'The certificate reference must be a few words, such as "UDID on file".');
      const note = (cert.note ?? '').trim().replace(/\s+/g, ' ');
      if (note.length > 60) throw new CentreError(400, 'The certificate reference is too long (at most 60 characters).');
      s.certificate = note ? { kind: cert.kind, note } : { kind: cert.kind };
    }
    const clash = this.students().find((o) => o.id !== base?.id && o.roll.toLowerCase() === s.roll.toLowerCase());
    if (clash) throw new CentreError(409, `${clash.name} already has roll number ${s.roll}.`);
    return s;
  }

  addStudent(body: unknown): Student {
    const s: Student = { id: newId('s'), ...this.studentFields(body) };
    this.write('students', [...this.students(), s]);
    return s;
  }

  updateStudent(id: string, body: unknown): Student {
    const list = this.students();
    const i = list.findIndex((s) => s.id === id);
    if (i < 0) throw new CentreError(404, 'No student with that id.');
    list[i] = { id, ...this.studentFields(body, list[i]) };
    this.write('students', list);
    return list[i];
  }

  deleteStudent(id: string) {
    const list = this.students();
    if (!list.some((s) => s.id === id)) throw new CentreError(404, 'No student with that id.');
    this.write(
      'students',
      list.filter((s) => s.id !== id),
    );
    // Taken off exams that have not started; a live or ended exam keeps its record.
    this.write(
      'exams',
      this.exams().map((e) => (e.status === 'scheduled' ? { ...e, studentIds: e.studentIds.filter((s) => s !== id) } : e)),
    );
  }

  // Papers

  papers(): CentrePaper[] {
    return this.read<CentrePaper>('papers');
  }

  paper(id: string): CentrePaper | undefined {
    return this.papers().find((p) => p.id === id);
  }

  addPaper(body: any): CentrePaper {
    const source = typeof body?.source === 'string' ? body.source.replace(/\r/g, '') : '';
    if (!source.trim()) throw new CentreError(400, 'The paper is empty.');
    if (source.length > 200_000) throw new CentreError(400, 'The paper is too long.');
    const parsed = parsePaper(source);
    if (parsed.errors.length) throw new CentreError(400, `The paper has a problem: ${parsed.errors[0]}`);
    let images: Record<string, string> | undefined;
    if (body.images !== undefined) {
      if (!body.images || typeof body.images !== 'object' || Array.isArray(body.images)) throw new CentreError(400, 'The question pictures are not readable.');
      const ids = new Set(parsed.paper.questions.map((q) => q.id));
      images = {};
      for (const [k, v] of Object.entries(body.images)) {
        if (!ids.has(k) || typeof v !== 'string' || !/^data:image\/(?:png|jpeg|webp);base64,/.test(v))
          throw new CentreError(400, `The picture for ${k} is not readable.`);
        images[k] = v;
      }
      if (!Object.keys(images).length) images = undefined;
    }
    const display = cleanAccess(body.display, DISPLAY_KEYS);
    const p: CentrePaper = {
      id: newId('p'),
      title: words(body.title || parsed.paper.title, 'Title', 120),
      // The answer lines become the key, kept beside the paper rather than in it.
      source: withoutKey(source),
      ...(Object.keys(parsed.key).length ? { key: parsed.key } : {}),
      ...(Object.keys(parsed.guide).length ? { guide: parsed.guide } : {}),
      ...(images ? { images } : {}),
      ...(display ? { display } : {}),
      createdAt: new Date().toISOString(),
    };
    this.write('papers', [...this.papers(), p]);
    return p;
  }

  deletePaper(id: string) {
    const list = this.papers();
    if (!list.some((p) => p.id === id)) throw new CentreError(404, 'No paper with that id.');
    const using = this.exams().find((e) => e.paperId === id && e.status !== 'ended');
    if (using) throw new CentreError(409, `"${using.title}" uses this paper. Delete or finish that exam first.`);
    this.write(
      'papers',
      list.filter((p) => p.id !== id),
    );
  }

  // Exams

  exams(): CentreExam[] {
    return this.read<CentreExam>('exams').sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  }

  exam(id: string): CentreExam {
    const e = this.exams().find((x) => x.id === id);
    if (!e) throw new CentreError(404, 'No exam with that id.');
    return e;
  }

  private examFields(body: any): ExamInput {
    const b = body ?? {};
    const paper = typeof b.paperId === 'string' ? this.paper(b.paperId) : undefined;
    if (!paper) throw new CentreError(400, 'Choose a paper.');
    const known = new Set(this.students().map((s) => s.id));
    const ids: string[] = Array.isArray(b.studentIds) ? [...new Set(b.studentIds as unknown[])].filter((x): x is string => typeof x === 'string') : [];
    if (!ids.length) throw new CentreError(400, 'Choose at least one student.');
    if (ids.some((x) => !known.has(x))) throw new CentreError(400, 'A chosen student is not on the list.');
    const at = typeof b.startsAt === 'string' ? new Date(b.startsAt) : null;
    if (!at || Number.isNaN(at.getTime())) throw new CentreError(400, 'Choose a date and time.');
    const duration = Number(b.durationMin);
    if (!Number.isInteger(duration) || duration < 5 || duration > 360) throw new CentreError(400, 'The duration must be between 5 and 360 minutes.');
    return {
      paperId: paper.id,
      title: words(b.title || paper.title, 'Title', 120),
      studentIds: ids,
      startsAt: at.toISOString(),
      durationMin: duration,
      compensatory: flag(b.compensatory, true),
      fullStopsOnPauses: flag(b.fullStopsOnPauses, true),
      locked: flag(b.locked, false),
      camera: flag(b.camera, false),
      calculator: flag(b.calculator, false),
    };
  }

  addExam(body: unknown): CentreExam {
    const e: CentreExam = { id: newId('e'), ...this.examFields(body), status: 'scheduled', createdAt: new Date().toISOString() };
    this.write('exams', [...this.exams(), e]);
    return e;
  }

  deleteExam(id: string) {
    const e = this.exam(id);
    if (e.status === 'live') throw new CentreError(409, 'The exam is running. End it first.');
    this.write(
      'exams',
      this.exams().filter((x) => x.id !== id),
    );
  }

  private setStatus(id: string, change: (e: CentreExam) => CentreExam): CentreExam {
    const list = this.exams();
    const i = list.findIndex((x) => x.id === id);
    if (i < 0) throw new CentreError(404, 'No exam with that id.');
    list[i] = change(list[i]);
    this.write('exams', list);
    return list[i];
  }

  /** Starts the exam for everyone: the server's time now is when every candidate's clock starts. */
  start(id: string, now = new Date()): CentreExam {
    return this.setStatus(id, (e) => {
      if (e.status === 'ended') throw new CentreError(409, 'This exam has ended.');
      return { ...e, status: 'live', startedAt: e.startedAt ?? now.toISOString() };
    });
  }

  end(id: string): CentreExam {
    return this.setStatus(id, (e) => {
      if (e.status === 'scheduled') throw new CentreError(409, 'This exam has not started.');
      return { ...e, status: 'ended' };
    });
  }
}

// ---------- what is happening right now (memory only) ----------

const LIVE_STATES: LiveState[] = ['waiting', 'writing', 'paused', 'locked', 'offline', 'submitted'];
const MAX_WRONG_LOGINS = 8;

export class LiveRoom {
  private statuses = new Map<string, Map<string, LiveStatus>>();
  private controls = new Map<string, Control[]>();
  private delivered = new Map<string, Set<string>>();
  private wrong = new Map<string, { n: number; until: number }>();
  /** Which computer was given to which candidate (see seats.ts). */
  readonly seats = new SeatBook();

  clear() {
    this.statuses.clear();
    this.controls.clear();
    this.delivered.clear();
    this.wrong.clear();
    this.seats.clear();
  }

  /** Forgets one exam's computers, controls and wrong logins (it is starting afresh). */
  clearExam(examId: string) {
    this.seats.clear(examId);
    this.statuses.delete(examId);
    this.controls.delete(examId);
    for (const map of [this.delivered, this.wrong]) for (const key of [...map.keys()]) if (key.startsWith(`${examId}/`)) map.delete(key);
  }

  put(s: LiveStatus) {
    if (!this.statuses.has(s.examId)) this.statuses.set(s.examId, new Map());
    this.statuses.get(s.examId)!.set(s.studentId, s);
  }

  get(examId: string, studentId: string): LiveStatus | undefined {
    return this.statuses.get(examId)?.get(studentId);
  }

  list(examId: string): LiveStatus[] {
    return [...(this.statuses.get(examId)?.values() ?? [])];
  }

  addControl(c: Control) {
    this.controls.set(c.examId, [...(this.controls.get(c.examId) ?? []), c]);
  }

  /** The controls for one student (theirs and everyone's) that their laptop has not been sent yet. */
  take(examId: string, studentId: string): Control[] {
    const key = `${examId}/${studentId}`;
    const seen = this.delivered.get(key) ?? new Set<string>();
    const out = (this.controls.get(examId) ?? []).filter((c) => (!c.studentId || c.studentId === studentId) && !seen.has(c.id));
    for (const c of out) seen.add(c.id);
    this.delivered.set(key, seen);
    return out;
  }

  /** Wrong logins with one roll number: after a few, that roll number waits a minute. */
  loginBlocked(examId: string, roll: string, now = Date.now()): boolean {
    const w = this.wrong.get(`${examId}/${rollKey(roll)}`);
    return !!w && w.n >= MAX_WRONG_LOGINS && w.until > now;
  }

  wrongLogin(examId: string, roll: string, now = Date.now()) {
    const key = `${examId}/${rollKey(roll)}`;
    const w = this.wrong.get(key);
    const n = w && w.until > now ? w.n + 1 : 1;
    this.wrong.set(key, { n, until: now + 60_000 });
  }

  rightLogin(examId: string, roll: string) {
    this.wrong.delete(`${examId}/${rollKey(roll)}`);
  }
}

function controlAction(v: any): ControlAction {
  const action = v?.action;
  if (action === 'lock' || action === 'unlock' || action === 'pause' || action === 'resume' || action === 'end' || action === 'help_done') return { action };
  if (action === 'add_time') {
    const minutes = Number(v.minutes);
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > 120) throw new CentreError(400, 'Add between 1 and 120 minutes.');
    return { action, minutes };
  }
  if (action === 'settings') {
    const access = cleanAccess(v.access);
    if (!access) throw new CentreError(400, 'Choose at least one setting.');
    return { action, access };
  }
  throw new CentreError(400, 'Unknown control.');
}

function liveFields(b: any): Omit<LiveStatus, 'seenAt'> {
  if (!LIVE_STATES.includes(b?.state)) throw new CentreError(400, 'Unknown exam state.');
  const s: Omit<LiveStatus, 'seenAt'> = {
    examId: String(b.examId ?? ''),
    studentId: String(b.studentId ?? ''),
    state: b.state,
    question: count(b.question, 'Question', 500),
    questions: count(b.questions, 'Questions', 500),
    words: count(b.words, 'Words'),
    secondsLeft: count(b.secondsLeft, 'Time left', 100_000),
    leftWindow: count(b.leftWindow ?? 0, 'Times the window was left', 10_000),
  };
  if (typeof b.lockReason === 'string' && b.lockReason.trim()) s.lockReason = b.lockReason.trim().slice(0, 200);
  if (b.snapshot !== undefined) {
    if (typeof b.snapshot !== 'string' || !/^data:image\/(?:jpeg|png|webp);base64,/.test(b.snapshot) || b.snapshot.length > 400_000)
      throw new CentreError(400, 'The camera snapshot is not readable.');
    s.snapshot = b.snapshot;
  }
  if (typeof b.cameraOn === 'boolean') s.cameraOn = b.cameraOn;
  // A request for the invigilator: when it was made.
  if (typeof b.help === 'string' && Number.isFinite(Date.parse(b.help))) s.help = new Date(b.help).toISOString();
  const access = cleanAccess(b.access);
  if (access) s.access = access;
  return s;
}

// ---------- the routes, under /api/centre ----------

export function centreRouter(config: Config, store = new CentreStore(config.dataDir), room = new LiveRoom(), today = () => new Date()): Router {
  const r = Router();
  // In the demo, the sample exams are today's, and still to come, at any hour: checked at most once a minute.
  if (config.demoMode) {
    let checked = -1;
    r.use((_req, _res, next) => {
      const now = today();
      const minute = Math.floor(now.getTime() / 60_000);
      if (minute !== checked) {
        checked = minute;
        for (const examId of store.keepDemoToday(now)) room.clearExam(examId);
      }
      next();
    });
  }
  // Runs a handler; a CentreError becomes its status and a sentence, anything else a 500.
  const h = (status: number, fn: (req: Request) => unknown) => (req: Request, res: Response) => {
    try {
      res.status(status).json(fn(req));
    } catch (e) {
      if (e instanceof CentreError) res.status(e.status).json({ error: e.message });
      else {
        console.error(e);
        res.status(500).json({ error: 'Something went wrong on the centre server.' });
      }
    }
  };
  const id = (req: Request, what = 'id') => {
    const v = String(req.params[what] ?? '');
    if (!ID.test(v)) throw new CentreError(404, 'Not found.');
    return v;
  };
  const inExam = (examId: string, studentId: unknown): { exam: CentreExam; studentId: string } => {
    const exam = store.exam(examId);
    if (typeof studentId !== 'string' || !exam.studentIds.includes(studentId)) throw new CentreError(403, 'This exam is not set for that student.');
    return { exam, studentId };
  };

  r.get(
    '/students',
    h(200, () => store.students()),
  );
  r.post(
    '/students',
    h(201, (req) => store.addStudent(req.body)),
  );
  r.put(
    '/students/:id',
    h(200, (req) => store.updateStudent(id(req), req.body)),
  );
  r.delete(
    '/students/:id',
    h(200, (req) => (store.deleteStudent(id(req)), { ok: true })),
  );

  r.get(
    '/papers',
    h(200, () => store.papers()),
  );
  r.post(
    '/papers',
    h(201, (req) => store.addPaper(req.body)),
  );
  r.delete(
    '/papers/:id',
    h(200, (req) => (store.deletePaper(id(req)), { ok: true })),
  );

  r.get(
    '/exams',
    h(200, (req) => {
      const sid = typeof req.query.studentId === 'string' ? req.query.studentId : null;
      return sid ? store.exams().filter((e) => e.studentIds.includes(sid)) : store.exams();
    }),
  );
  r.post(
    '/exams',
    h(201, (req) => store.addExam(req.body)),
  );
  r.get(
    '/exams/:id',
    h(200, (req) => store.exam(id(req))),
  );
  r.delete(
    '/exams/:id',
    h(200, (req) => (store.deleteExam(id(req)), { ok: true })),
  );
  r.post(
    '/exams/:id/start',
    h(200, (req) => store.start(id(req))),
  );
  r.post(
    '/exams/:id/end',
    h(200, (req) => {
      const exam = store.end(id(req));
      // Every laptop in the exam is told, the next time it sends its status.
      room.addControl({ id: newId('c'), examId: exam.id, at: new Date().toISOString(), by: 'invigilator', do: { action: 'end' } });
      return exam;
    }),
  );

  // A candidate logs in at an exam computer with their roll number and date of birth, before or
  // after the start. Before, the computer waits for the invigilator; after, it starts at once.
  r.post(
    '/exams/:id/login',
    h(200, (req): LoginReply => {
      const exam = store.exam(id(req));
      if (exam.status === 'ended') throw new CentreError(409, 'This exam has ended.');
      const roll = typeof req.body?.roll === 'string' ? req.body.roll.trim().slice(0, 40) : '';
      if (!roll) throw new CentreError(400, 'Enter your roll number.');
      if (room.loginBlocked(exam.id, roll)) throw new CentreError(429, 'Too many tries. Ask your invigilator, then try again in a minute.');
      const student = store.students().find((s) => exam.studentIds.includes(s.id) && rollKey(s.roll) === rollKey(roll));
      // A student with no date of birth on the class list logs in with the roll number alone.
      if (!student || (student.dob && student.dob !== dateOfBirth(req.body?.dob))) {
        room.wrongLogin(exam.id, roll);
        throw new CentreError(403, 'The roll number or date of birth is wrong.');
      }
      room.rightLogin(exam.id, roll);
      const paper = store.paper(exam.paperId);
      if (!paper) throw new CentreError(404, 'The paper for this exam is missing.');
      // On the board straight away, until the computer sends its own status.
      if (!room.get(exam.id, student.id)) {
        const questions = parsePaper(paper.source).paper.questions.length;
        room.put({
          examId: exam.id,
          studentId: student.id,
          state: 'waiting',
          question: 1,
          questions,
          words: 0,
          secondsLeft: exam.durationMin * 60,
          leftWindow: 0,
          seenAt: new Date().toISOString(),
        });
      }
      // The student's computer never gets the answer key or the marking guide, nor the certificate note.
      const { key: _key, guide: _guide, ...forStudent } = paper;
      const { certificate: _cert, ...who } = student;
      return { exam, paper: forStudent, student: who, serverNow: Date.now() };
    }),
  );

  // Seats: a computer at the login page reports itself, and the board gives it a candidate, who
  // then signs in with the date of birth alone.
  r.post(
    '/exams/:id/seat',
    h(200, (req) => {
      const exam = store.exam(id(req));
      if (!SeatBook.valid(req.body?.computer)) throw new CentreError(400, 'This computer has no name.');
      const given = room.seats.here(exam.id, req.body.computer);
      const student = given ? store.students().find((s) => s.id === given) : undefined;
      return student ? { student: { name: student.name, roll: student.roll } } : {};
    }),
  );
  r.get('/exams/:id/seats', h(200, (req) => room.seats.list(store.exam(id(req)).id)));
  r.post(
    '/exams/:id/seats',
    h(200, (req) => {
      const exam = store.exam(id(req));
      const { computer, studentId } = req.body ?? {};
      if (studentId !== null) inExam(exam.id, studentId);
      if (!SeatBook.valid(computer) || !room.seats.give(exam.id, computer, studentId)) throw new CentreError(404, 'That computer is not at this exam.');
      return room.seats.list(exam.id);
    }),
  );

  r.post(
    '/live',
    h(200, (req): LiveReply => {
      const s = liveFields(req.body);
      if (!ID.test(s.examId)) throw new CentreError(404, 'No exam with that id.');
      const { exam } = inExam(s.examId, s.studentId);
      // A camera picture is sent only when it is new: the board keeps showing the last one.
      const before = room.get(s.examId, s.studentId);
      if (!s.snapshot && s.cameraOn && before?.snapshot) s.snapshot = before.snapshot;
      room.put({ ...s, seenAt: new Date().toISOString() });
      // Waiting computers learn here that the invigilator has started the exam.
      const status = { status: exam.status, ...(exam.startedAt ? { startedAt: exam.startedAt } : {}) };
      return { controls: room.take(s.examId, s.studentId), exam: status, serverNow: Date.now() };
    }),
  );

  r.get(
    '/exams/:id/live',
    h(200, (req) => {
      const exam = store.exam(id(req));
      return room.list(exam.id).filter((s) => exam.studentIds.includes(s.studentId));
    }),
  );

  r.post(
    '/exams/:id/control',
    h(201, (req) => {
      const exam = store.exam(id(req));
      const studentId = req.body?.studentId;
      if (studentId !== undefined && studentId !== null) inExam(exam.id, studentId);
      const c: Control = { id: newId('c'), examId: exam.id, at: new Date().toISOString(), by: 'invigilator', do: controlAction(req.body?.do) };
      // Settings change only before the start: once the exam is running they stay as they are.
      if (c.do.action === 'settings' && exam.status !== 'scheduled') throw new CentreError(409, 'The exam has started. Settings stay as they are.');
      if (typeof studentId === 'string') c.studentId = studentId;
      room.addControl(c);
      return c;
    }),
  );

  r.post(
    '/reset',
    h(200, () => {
      if (!config.demoMode) throw new CentreError(403, 'Only the demo can be reset.');
      store.reset();
      room.clear();
      return { ok: true };
    }),
  );

  return r;
}
