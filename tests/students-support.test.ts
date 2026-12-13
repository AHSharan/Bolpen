import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { plannedEnd, type Student } from '../shared/centre';
import { CentreError, CentreStore, sampleCentre } from '../server/centre';
import { compensatoryMinutes } from '../web/src/state/setup';
import { answerLangs, countText, filterStudents, matchesSearch, type StudentFilter } from '../web/src/state/students-filter';
import { supportNeeds } from '../web/src/state/teacher';

// A student's exam support on the teacher's Students page: what the centre stores, the search
// and filter chips over the class list, the words on each row, and the extra-time sum.

const dirs: string[] = [];
afterAll(() => {
  for (const d of dirs) fs.rmSync(d, { recursive: true, force: true });
});
function store() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'bolpen-support-'));
  dirs.push(d);
  return new CentreStore(d);
}
/** The plain sentence a refused change gives, after checking it is a 400. */
function refused(fn: () => unknown): string {
  try {
    fn();
  } catch (e) {
    expect(e).toBeInstanceOf(CentreError);
    expect((e as CentreError).status).toBe(400);
    return (e as CentreError).message;
  }
  throw new Error('expected it to be refused');
}

const asha = { name: 'Asha Rao', roll: 'S-1', group: '10 B', compensatory: false, lang: 'en' };

describe('the centre stores exam support', () => {
  it('keeps scribe, reading help, answer languages and certificate, cleaned', () => {
    const s = store().addStudent({
      ...asha,
      lang: 'hi',
      scribe: 'bolpen',
      readingHelp: true,
      answerLangs: ['en', 'hi', 'en'],
      certificate: { kind: 'udid', note: '  UDID   on file ' },
    });
    expect(s).toMatchObject({ scribe: 'bolpen', readingHelp: true, answerLangs: ['hi', 'en'], certificate: { kind: 'udid', note: 'UDID on file' } });
  });

  it('stores nothing for no support: no scribe, reading help off, one language, no certificate', () => {
    const s = store().addStudent({ ...asha, readingHelp: false, answerLangs: ['en'], scribe: null, certificate: null });
    for (const k of ['scribe', 'readingHelp', 'answerLangs', 'certificate']) expect(k in s).toBe(false);
  });

  it('a missing field keeps what is stored; null clears it', () => {
    const st = store();
    const s = st.addStudent({ ...asha, scribe: 'person', readingHelp: true, answerLangs: ['en', 'te'], certificate: { kind: 'medical' } });
    const kept = st.updateStudent(s.id, { compensatory: true });
    expect(kept).toMatchObject({ compensatory: true, scribe: 'person', readingHelp: true, answerLangs: ['en', 'te'], certificate: { kind: 'medical' } });
    const cleared = st.updateStudent(s.id, { scribe: null, readingHelp: null, answerLangs: null, certificate: null });
    for (const k of ['scribe', 'readingHelp', 'answerLangs', 'certificate']) expect(k in cleared).toBe(false);
    expect(cleared.compensatory).toBe(true);
  });

  it('the panel saves the whole record, with null for support taken away', () => {
    const st = store();
    const s = st.addStudent({ ...asha, scribe: 'person', certificate: { kind: 'other', note: 'Letter' } });
    const next = st.updateStudent(s.id, { ...s, scribe: null, readingHelp: true, lang: 'kn', answerLangs: ['kn', 'en'], certificate: null });
    expect(next).toMatchObject({ lang: 'kn', answerLangs: ['kn', 'en'], readingHelp: true });
    expect(next.scribe).toBeUndefined();
    expect(next.certificate).toBeUndefined();
  });

  it('a new preferred language from the Edit form goes first, the others kept', () => {
    const st = store();
    const s = st.addStudent({ ...asha, lang: 'hi', answerLangs: ['hi', 'en'] });
    expect(st.updateStudent(s.id, { lang: 'mr' })).toMatchObject({ lang: 'mr', answerLangs: ['mr', 'hi', 'en'] });
  });

  it('refuses unknown values in plain words', () => {
    const st = store();
    expect(refused(() => st.addStudent({ ...asha, scribe: 'robot' }))).toBe('The scribe is either a person in the room or Bolpen.');
    expect(refused(() => st.addStudent({ ...asha, readingHelp: 'yes' }))).toBe('Reading help is either on or off.');
    expect(refused(() => st.addStudent({ ...asha, answerLangs: ['en', 'fr'] }))).toBe('Choose the answer languages from the list.');
    expect(refused(() => st.addStudent({ ...asha, answerLangs: 'hi' }))).toBe('Choose the answer languages from the list.');
    expect(refused(() => st.addStudent({ ...asha, certificate: { kind: 'passport' } }))).toBe('Choose the kind of certificate: UDID, medical or other.');
    expect(refused(() => st.addStudent({ ...asha, certificate: 'udid' }))).toBe('Choose the kind of certificate: UDID, medical or other.');
    expect(refused(() => st.addStudent({ ...asha, certificate: { kind: 'udid', note: 42 } }))).toContain('a few words');
    expect(refused(() => st.addStudent({ ...asha, certificate: { kind: 'udid', note: 'x'.repeat(61) } }))).toBe(
      'The certificate reference is too long (at most 60 characters).',
    );
    expect(st.addStudent({ ...asha, certificate: { kind: 'udid', note: 'x'.repeat(60) } }).certificate?.note).toHaveLength(60);
  });

  it('gives three sample students real support, with the same eight names, roll numbers and two with extra time', () => {
    const { students } = sampleCentre(new Date(2026, 11, 13, 9, 0));
    expect(students.map((s) => s.roll)).toEqual(['00001', '00002', '00003', '00004', '00005', '00006', '00007', '00008']);
    expect(students.filter((s) => s.compensatory)).toHaveLength(2);
    const withSupport = students.filter((s) => s.scribe || s.readingHelp || s.answerLangs || s.certificate);
    expect(withSupport.map((s) => s.name)).toEqual(['Aarav Sharma', 'Priya Nair', 'Kabir Singh']);
    // Each passes the centre's own checks unchanged.
    const st = store();
    for (const s of withSupport) {
      const { id: _id, ...rest } = s;
      const copy = st.addStudent({ ...rest, roll: `${s.roll}-copy` });
      expect({ ...copy, id: s.id, roll: s.roll }).toEqual(s);
    }
  });
});

const student = (more: Partial<Student>): Student => ({
  id: 's',
  name: 'Asha Rao',
  roll: '10A-01',
  group: '10 A',
  compensatory: false,
  lang: 'en',
  dob: '2010-01-01',
  ...more,
});

describe('the class list search and filter chips', () => {
  const list = [
    student({ id: 'a', name: 'Aarav Sharma', roll: '00001', compensatory: true, scribe: 'bolpen' }),
    student({ id: 'b', name: 'Priya Nair', roll: '00004', readingHelp: true }),
    student({ id: 'c', name: 'Kabir Singh', roll: '00005', compensatory: true, scribe: 'person', lang: 'hi', answerLangs: ['hi', 'en'] }),
    student({ id: 'd', name: 'Meera Reddy', roll: '10B-06', group: '10 B', lang: 'te' }),
    student({ id: 'e', name: 'Asha Rao', roll: '10B-21', group: '10 B', dob: undefined, answerLangs: ['en', 'gu'] }),
    student({ id: 'f', name: 'Ananya Iyer', roll: '00002' }),
  ];
  const ids = (q: string, ...chips: StudentFilter[]) => filterStudents(list, q, new Set(chips)).map((s) => s.id);

  it('finds by name, roll number or class, whatever the case, spaces and dashes', () => {
    expect(ids('')).toEqual(['a', 'b', 'c', 'd', 'e', 'f']);
    expect(ids('  priya ')).toEqual(['b']);
    expect(ids('NAIR')).toEqual(['b']);
    expect(ids('00005')).toEqual(['c']);
    expect(ids('10b 21')).toEqual(['e']);
    expect(ids('10 B')).toEqual(['d', 'e']);
    expect(ids('10b')).toEqual(['d', 'e']);
    expect(ids('nobody')).toEqual([]);
    expect(matchesSearch({ name: 'Kabir Singh', roll: '00005', group: '10 A' }, 'kabir singh')).toBe(true);
  });

  it('each chip keeps the students with that support; chosen together, all of them', () => {
    expect(ids('', 'extra-time')).toEqual(['a', 'c']);
    expect(ids('', 'scribe')).toEqual(['a', 'c']);
    expect(ids('', 'reading-help')).toEqual(['b']);
    // Other languages: answers not only in English.
    expect(ids('', 'other-languages')).toEqual(['c', 'd', 'e']);
    // No date of birth: cannot log in at the exam computer.
    expect(ids('', 'no-dob')).toEqual(['e']);
    expect(ids('', 'extra-time', 'other-languages')).toEqual(['c']);
    expect(ids('aarav', 'extra-time')).toEqual(['a']);
    expect(ids('aarav', 'reading-help')).toEqual([]);
  });

  it('counts what is shown out of the class', () => {
    expect(countText(3, 8)).toBe('3 of 8 students');
    expect(countText(1, 1)).toBe('1 of 1 student');
    expect(countText(0, 9)).toBe('0 of 9 students');
  });

  it('lists the answer languages with the preferred one first, once each', () => {
    expect(answerLangs({ lang: 'hi' })).toEqual(['hi']);
    expect(answerLangs({ lang: 'hi', answerLangs: ['en', 'hi'] })).toEqual(['hi', 'en']);
  });
});

describe('support in plain words', () => {
  it('says each support in a few words, the certificate only on the class list', () => {
    const s = student({
      compensatory: true,
      scribe: 'person',
      readingHelp: true,
      access: { textSize: 'large', theme: 'contrast' },
      lang: 'hi',
      answerLangs: ['hi', 'en'],
      certificate: { kind: 'udid', note: 'UDID on file' },
    });
    const words = ['Extra time 20 min per hour', 'Scribe', 'Paper read aloud', 'High contrast', 'Large print 18 pt', 'Answers in हिंदी, English'];
    expect(supportNeeds(s)).toEqual(words);
    expect(supportNeeds(s, { certificate: true })).toEqual([...words, 'Certificate: UDID on file']);
  });

  it('names Bolpen as the scribe, and a certificate without a reference by its kind', () => {
    expect(supportNeeds(student({ scribe: 'bolpen', certificate: { kind: 'medical' } }), { certificate: true })).toEqual([
      'Bolpen as scribe',
      'Certificate: Medical',
    ]);
  });

  it('says nothing for a student answering only in English with no support', () => {
    expect(supportNeeds(student({}), { certificate: true })).toEqual([]);
  });
});

describe('extra time: 20 minutes for every hour, at least 5 minutes', () => {
  it('works out the minutes the panel shows', () => {
    expect([30, 60, 180].map((m) => compensatoryMinutes(m, true))).toEqual([10, 20, 60]);
    expect(compensatoryMinutes(45, true)).toBe(15);
    expect(compensatoryMinutes(60, false)).toBe(0);
  });

  it('gives a 10-minute exam 5 minutes, not 4', () => {
    expect(compensatoryMinutes(10, true)).toBe(5);
    const start = '2026-12-13T09:00:00.000Z';
    expect(plannedEnd({ startsAt: start, durationMin: 10, compensatory: true })).toBe(Date.parse(start) + 15 * 60_000);
    expect(plannedEnd({ startsAt: start, durationMin: 10, compensatory: false })).toBe(Date.parse(start) + 10 * 60_000);
    expect(plannedEnd({ startsAt: start, durationMin: 90, compensatory: true })).toBe(Date.parse(start) + 120 * 60_000);
  });
});
