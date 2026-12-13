import type { CentreExam, LiveStatus } from '@shared/centre';
import { examLabel, isToday, timeText } from './centre';
import type { SheetSummary } from '../api';

// The teacher's Results page: sheets grouped by the exam they were written in, with marks.

export interface ResultGroup {
  title: string;
  examId?: string;
  /** Sheets written outside a centre exam (the demo and practice). */
  practice?: boolean;
  sheets: TeacherSheet[];
}

/** One group per exam (newest exam first), then sheets of deleted exams by paper, then practice sheets. */
export function groupResults(sheets: TeacherSheet[], exams: { id: string; title: string; startsAt: string }[]): ResultGroup[] {
  const byExam = new Map<string, TeacherSheet[]>();
  const byPaper = new Map<string, TeacherSheet[]>();
  const practice: TeacherSheet[] = [];
  for (const s of sheets) {
    const known = s.examId && exams.some((e) => e.id === s.examId);
    if (known) byExam.set(s.examId!, [...(byExam.get(s.examId!) ?? []), s]);
    else if (s.examId) byPaper.set(s.paperTitle, [...(byPaper.get(s.paperTitle) ?? []), s]);
    else practice.push(s);
  }
  const ordered = [...exams].sort((a, b) => b.startsAt.localeCompare(a.startsAt));
  return [
    ...ordered.filter((e) => byExam.has(e.id)).map((e) => ({ title: e.title, examId: e.id, sheets: byExam.get(e.id)! })),
    ...[...byPaper].map(([title, list]) => ({ title, sheets: list })),
    ...(practice.length ? [{ title: 'Practice and demo sheets', practice: true, sheets: practice }] : []),
  ];
}

/** "6 / 8", "2 / 2 + 3 written" or "Not marked" when the paper has no answer key. */
export function marksText(s: SheetSummary): string {
  const m = s.marks;
  if (!m || !m.autoOutOf) return 'Not marked';
  return m.toMark ? `${m.auto} / ${m.autoOutOf} + ${m.toMark} written` : `${m.auto} / ${m.autoOutOf}`;
}

/** Marked when the key and the teacher have marked every question; until then, To mark. */
export function statusOf(s: TeacherSheet): 'Marked' | 'To mark' {
  if (s.written) return s.written.left ? 'To mark' : 'Marked';
  return s.marks && s.marks.autoOutOf && !s.marks.toMark ? 'Marked' : 'To mark';
}

// ---- The Results page: marks, stamps, the four numbers and the filters (server/teacher-marks.ts) ----

/** What the server adds to a sheet's line for teachers (server/teacher-marks.ts SheetReview). */
export interface SheetReview {
  written: { given: number; marked: number; left: number; outOf: number };
  extraMin: number;
  flags: string[];
  unchanged?: boolean;
}
export type TeacherSheet = SheetSummary & Partial<SheetReview>;

export interface SheetTotals {
  /** The key's marks, when the paper has a key. */
  choice: { got: number; outOf: number } | null;
  /** The teacher's marks so far, when there are written answers. */
  written: { got: number; outOf: number; left: number } | null;
  got: number;
  outOf: number;
}

export function totalsOf(s: TeacherSheet): SheetTotals {
  const choice = s.marks?.autoOutOf ? { got: s.marks.auto, outOf: s.marks.autoOutOf } : null;
  const written = s.written?.outOf ? { got: s.written.given, outOf: s.written.outOf, left: s.written.left } : null;
  return { choice, written, got: (choice?.got ?? 0) + (written?.got ?? 0), outOf: (choice?.outOf ?? 0) + (written?.outOf ?? 0) };
}

/** "6", "4.5": marks with at most one half. */
export const markText = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

export type Stamp = 'To mark' | 'Flagged' | 'Marked';
/** The stamp on a row: written answers left first, then anything to look at, else marked. */
export function stampOf(s: TeacherSheet): Stamp {
  if (statusOf(s) === 'To mark') return 'To mark';
  return s.flags?.length ? 'Flagged' : 'Marked';
}
/** The one button of a row. */
const ACTION: Record<Stamp, 'Mark' | 'Review' | 'Open'> = { 'To mark': 'Mark', Flagged: 'Review', Marked: 'Open' };
export const actionOf = (s: TeacherSheet) => ACTION[stampOf(s)];

export interface ResultStats {
  marked: number;
  sheets: number;
  /** The average total of the marked sheets, or null when none is marked. */
  average: number | null;
  outOf: number;
  writtenLeft: number;
  flagged: number;
}
export function resultStats(sheets: TeacherSheet[]): ResultStats {
  const done = sheets.filter((s) => statusOf(s) === 'Marked');
  const totals = done.map(totalsOf);
  const outOf = Math.max(0, ...sheets.map((s) => totalsOf(s).outOf));
  return {
    marked: done.length,
    sheets: sheets.length,
    average: totals.length ? Math.round((totals.reduce((n, t) => n + t.got, 0) / totals.length) * 10) / 10 : null,
    outOf,
    writtenLeft: sheets.reduce((n, s) => n + (s.written?.left ?? (statusOf(s) === 'To mark' ? (s.marks?.toMark ?? s.questions) : 0)), 0),
    flagged: sheets.filter((s) => s.flags?.length).length,
  };
}

export const RESULT_FILTERS = [
  { id: 'all', text: 'All' },
  { id: 'to-mark', text: 'To mark' },
  { id: 'flagged', text: 'Flagged' },
  { id: 'extra-time', text: 'Extra time' },
] as const;
export type ResultFilter = (typeof RESULT_FILTERS)[number]['id'];
export function filterSheets(sheets: TeacherSheet[], f: ResultFilter): TeacherSheet[] {
  if (f === 'to-mark') return sheets.filter((s) => statusOf(s) === 'To mark');
  if (f === 'flagged') return sheets.filter((s) => s.flags?.length);
  if (f === 'extra-time') return sheets.filter((s) => (s.extraMin ?? 0) > 0);
  return sheets;
}

/** The group the Results page opens at: the one in the address (#exam-<id>), else the first. */
export function chosenGroup(groups: ResultGroup[], hash: string): ResultGroup | undefined {
  const id = hash.replace(/^#/, '');
  return groups.find((g) => groupId(g) === id) ?? groups[0];
}
/** The id of a group in the address: exam-<id> for an exam, else from its title. */
export const groupId = (g: Pick<ResultGroup, 'examId' | 'title' | 'practice'>) =>
  g.examId
    ? `exam-${g.examId}`
    : g.practice
      ? 'practice'
      : `paper-${g.title
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '')}`;

/** What an exam card offers: the live board until the exam ends, the results once it has started. */
export function examActions(status: 'scheduled' | 'live' | 'ended'): ('watch' | 'results')[] {
  return [...(status !== 'ended' ? (['watch'] as const) : []), ...(status !== 'scheduled' ? (['results'] as const) : [])];
}

/** The Results page, opened at one exam's sheets. */
export const resultsFor = (examId: string) => `/teacher/results#exam-${examId}`;

export interface TodayExam {
  exam: CentreExam;
  /** The one next step, in a few words. */
  step: string;
  to: string;
}

/**
 * The teacher home's Today strip: today's exams in time order, each with one next step; the sheets
 * still to mark (centre exams only); and flags: computers locked or left during a live exam.
 */
export function todaySummary(
  exams: CentreExam[],
  sheets: SheetSummary[],
  live: Record<string, LiveStatus[]>,
  now = new Date(),
): { exams: TodayExam[]; toMark: number; flags: number } {
  const today = exams.filter((e) => e.status === 'live' || isToday(e.startsAt, now)).sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  const toMarkIn = (id: string) => sheets.filter((s) => s.examId === id && statusOf(s) === 'To mark').length;
  const steps = today.map((e): TodayExam => {
    const board = `/teacher/exams/${e.id}`;
    if (e.status === 'live') return { exam: e, step: 'Live now: watch', to: board };
    if (e.status === 'ended') {
      const n = toMarkIn(e.id);
      return { exam: e, step: n ? `${n} ${n === 1 ? 'sheet' : 'sheets'} to mark` : 'Results', to: resultsFor(e.id) };
    }
    return examLabel(e, now) === 'Not started'
      ? { exam: e, step: 'Not started: open it', to: board }
      : { exam: e, step: `Starts ${timeText(e.startsAt)}`, to: board };
  });
  const flags = Object.values(live)
    .flat()
    .filter((s) => s.state === 'locked' || s.leftWindow > 0).length;
  return { exams: steps, toMark: sheets.filter((s) => s.examId && statusOf(s) === 'To mark').length, flags };
}
