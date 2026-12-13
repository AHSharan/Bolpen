import { describe, expect, it } from 'vitest';
import type { Bundle } from '../shared/bundle';
import type { CentreExam, LiveStatus, Student } from '../shared/centre';
import { parsePaper } from '../web/src/paper/parse';
import {
  firstQuestion,
  hasComment,
  keyMark,
  markFromKey,
  nextToMark,
  questionState,
  runningTotal,
  saidFor,
  toggleComment,
  type MarkingInfo,
} from '../web/src/state/marking';
import {
  actionOf,
  chosenGroup,
  filterSheets,
  groupId,
  groupResults,
  resultStats,
  stampOf,
  statusOf,
  totalsOf,
  type TeacherSheet,
} from '../web/src/state/results';
import { needsYou } from '../web/src/state/teacher-today';

// The teacher's Results page, marking view and Today page, without the screens.

const sheet = (o: Partial<TeacherSheet> = {}): TeacherSheet => ({
  id: 'a1',
  candidate: 'Asha Rao',
  roll: '10A-21',
  paperTitle: 'Light',
  submittedAt: '2026-12-13T05:00:00Z',
  questions: 3,
  examId: 'e1',
  ...o,
});
// A paper of 2 choice marks (keyed) and 5 written marks.
const keyed = { auto: 1, autoOutOf: 2, toMark: 2, outOf: 7 };

describe('a row on Results', () => {
  it('adds the key’s marks and the teacher’s', () => {
    const s = sheet({ marks: keyed, written: { given: 3, marked: 1, left: 1, outOf: 5 } });
    expect(totalsOf(s)).toEqual({ choice: { got: 1, outOf: 2 }, written: { got: 3, outOf: 5, left: 1 }, got: 4, outOf: 7 });
    // No key: everything is written.
    expect(totalsOf(sheet({ written: { given: 0, marked: 0, left: 3, outOf: 7 } }))).toMatchObject({ choice: null, got: 0, outOf: 7 });
  });

  it('is To mark until every written answer is marked, then Flagged or Marked, with one button', () => {
    const left = sheet({ marks: keyed, written: { given: 3, marked: 1, left: 1, outOf: 5 }, flags: ['Left the exam 1 time'] });
    expect([statusOf(left), stampOf(left), actionOf(left)]).toEqual(['To mark', 'To mark', 'Mark']);
    const flagged = sheet({ marks: keyed, written: { given: 4, marked: 2, left: 0, outOf: 5 }, flags: ['Left the exam 1 time'] });
    expect([statusOf(flagged), stampOf(flagged), actionOf(flagged)]).toEqual(['Marked', 'Flagged', 'Review']);
    const done = sheet({ marks: keyed, written: { given: 4, marked: 2, left: 0, outOf: 5 }, flags: [] });
    expect([stampOf(done), actionOf(done)]).toEqual(['Marked', 'Open']);
    // A fully keyed paper is marked as soon as it is handed in.
    expect(stampOf(sheet({ marks: { auto: 6, autoOutOf: 8, toMark: 0, outOf: 8 }, written: { given: 0, marked: 0, left: 0, outOf: 0 } }))).toBe('Marked');
  });
});

describe('the four numbers and the filters', () => {
  const sheets = [
    sheet({ id: 's1', marks: keyed, written: { given: 4, marked: 2, left: 0, outOf: 5 }, flags: [], extraMin: 0 }),
    sheet({ id: 's2', marks: keyed, written: { given: 1, marked: 1, left: 1, outOf: 5 }, flags: ['Tried to paste 1 time'], extraMin: 20 }),
    sheet({ id: 's3', marks: { ...keyed, auto: 2 }, written: { given: 5, marked: 2, left: 0, outOf: 5 }, flags: [], extraMin: 0 }),
  ];
  it('counts marked sheets, their average, written answers left and flags', () => {
    expect(resultStats(sheets)).toEqual({ marked: 2, sheets: 3, average: 6, outOf: 7, writtenLeft: 1, flagged: 1 });
    expect(resultStats([]).average).toBeNull();
  });
  it('filters To mark, Flagged and Extra time', () => {
    expect(filterSheets(sheets, 'all')).toHaveLength(3);
    expect(filterSheets(sheets, 'to-mark').map((s) => s.id)).toEqual(['s2']);
    expect(filterSheets(sheets, 'flagged').map((s) => s.id)).toEqual(['s2']);
    expect(filterSheets(sheets, 'extra-time').map((s) => s.id)).toEqual(['s2']);
  });
  it('opens at the exam in the address, else the newest', () => {
    const exams = [
      { id: 'e1', title: 'Light', startsAt: '2026-12-10T05:00:00Z' },
      { id: 'e2', title: 'Motion', startsAt: '2026-12-12T05:00:00Z' },
    ];
    const groups = groupResults([...sheets, sheet({ id: 's4', examId: 'e2' }), sheet({ id: 'p1', examId: undefined })], exams);
    expect(groups.map(groupId)).toEqual(['exam-e2', 'exam-e1', 'practice']);
    expect(chosenGroup(groups, '#exam-e1')?.title).toBe('Light');
    expect(chosenGroup(groups, '')?.title).toBe('Motion');
    expect(chosenGroup(groups, '#exam-gone')?.title).toBe('Motion');
  });
});

describe('the marking view', () => {
  const { paper, key } = parsePaper(
    'title: Light\nQ1 [1 mark] [mode: mcq]: Pick.\noptions: A) x | B) y\nanswer: B\nQ2 [3 marks]: Explain refraction.\nQ3 [2 marks]: Define focus.\nQ4 [2 marks]: Draw a ray.',
  );
  const text = (t: string) => ({ questionId: '', blocks: [{ kind: 'text', paragraphs: [{ sentences: [{ text: t }] }] }] }) as any;
  const answers = { Q1: { questionId: 'Q1', blocks: [], choice: 'B' }, Q2: text('Light bends.'), Q3: text('A point.') } as any;
  const info: MarkingInfo = { marks: { Q3: 2 }, comments: {}, key, guide: {}, teacherMarks: ['Q2', 'Q3', 'Q4'] };

  it('shows each question as marked by the key, marked, to mark or blank', () => {
    expect(paper.questions.map((q) => questionState(q, answers[q.id], info))).toEqual(['auto', 'to-mark', 'marked', 'blank']);
    expect(keyMark(paper.questions[0], answers.Q1, key)).toBe(1);
    expect(keyMark(paper.questions[0], { questionId: 'Q1', blocks: [], choice: 'A' }, key)).toBe(0);
  });

  it('keeps a running total and goes to the next answer to mark, round to the start', () => {
    expect(runningTotal(paper, answers, info)).toEqual({ got: 3, outOf: 8, left: 2 });
    expect(nextToMark(paper, answers, info, 'Q2')).toBe('Q4');
    expect(nextToMark(paper, answers, info, 'Q4')).toBe('Q2');
    expect(nextToMark(paper, answers, { ...info, marks: { Q2: 1, Q3: 2, Q4: 0 } }, 'Q4')).toBeUndefined();
    expect(firstQuestion(paper, answers, info, '')).toBe('Q2');
    expect(firstQuestion(paper, answers, info, 'Q3')).toBe('Q3');
  });

  it('takes number keys up to the question’s marks', () => {
    expect(markFromKey('2', 3)).toBe(2);
    expect(markFromKey('4', 3)).toBeNull();
    expect(markFromKey('Enter', 3)).toBeNull();
  });

  it('adds and takes out quick comments', () => {
    const once = toggleComment('', 'Well explained');
    expect(once).toBe('Well explained.');
    const twice = toggleComment(once, 'Check the units');
    expect(twice).toBe('Well explained. Check the units.');
    expect(hasComment(twice, 'check the units')).toBe(true);
    expect(toggleComment(twice, 'Well explained')).toBe('Check the units.');
  });

  it('lists what the student said on the question, with unsure words', () => {
    const events = [
      { type: 'utterance', questionId: 'Q2', utteranceId: 'u1', audioSha256: 'ab', data: { transcript: 'light bends', confidence: 0.92 } },
      { type: 'utterance', questionId: 'Q2', utteranceId: 'u2', data: { transcript: 'snail law', confidence: 0.41 } },
      { type: 'typed_input', questionId: 'Q2', utteranceId: 'u3', data: { transcript: 'refraction' } },
      { type: 'utterance', questionId: 'Q3', utteranceId: 'u4', data: { transcript: 'other question' } },
    ] as unknown as Bundle['events'];
    expect(saidFor({ events }, 'Q2')).toEqual([
      { id: 'u1', text: 'light bends', typed: false, unsure: false, audio: true },
      { id: 'u2', text: 'snail law', typed: false, unsure: true, audio: false },
      { id: 'u3', text: 'refraction', typed: true, unsure: false, audio: false },
    ]);
  });
});

describe('Needs you, on the Today page', () => {
  const now = new Date('2026-12-13T06:00:00Z');
  const exam = (o: Partial<CentreExam>): CentreExam =>
    ({
      id: 'e1',
      paperId: 'p1',
      title: 'Light',
      studentIds: ['s1', 's2'],
      startsAt: now.toISOString(),
      durationMin: 30,
      compensatory: true,
      fullStopsOnPauses: true,
      locked: true,
      camera: false,
      status: 'scheduled',
      createdAt: now.toISOString(),
      ...o,
    }) as CentreExam;
  const students = [
    { id: 's1', name: 'Asha Rao', dob: '2010-09-02' },
    { id: 's2', name: 'Ravi Kumar' },
  ] as Student[];
  it('puts a locked computer first, then flags, sheets to mark and students who cannot log in', () => {
    const live = { e2: [{ studentId: 's1', state: 'locked', leftWindow: 1, lockReason: 'left the exam window' } as LiveStatus] };
    const sheets = [sheet({ id: 'x1', examId: 'e3', flags: ['Tried to paste 2 times'], written: { given: 0, marked: 0, left: 1, outOf: 3 } })];
    const needs = needsYou(
      [exam({}), exam({ id: 'e2', title: 'Motion', status: 'live' }), exam({ id: 'e3', title: 'Sound', status: 'ended' })],
      sheets,
      live,
      students,
      now,
    );
    expect(needs.map((n) => [n.kind, n.text, n.to])).toEqual([
      ['locked', "Asha Rao's computer is locked (left the exam window): Motion", '/teacher/exams/e2'],
      ['flag', 'Asha Rao: Tried to paste 2 times', '/teacher/results/x1/mark'],
      ['to-mark', '1 sheet to mark: Sound', '/teacher/results#exam-e3'],
      ['no-dob', 'Ravi Kumar has no date of birth, so cannot log in at the exam computer', '/teacher/students'],
    ]);
  });
  it('is empty when nothing needs the teacher', () => {
    expect(needsYou([exam({ studentIds: ['s1'] })], [], {}, students, now)).toEqual([]);
  });
});
