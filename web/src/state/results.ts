import type { SheetSummary } from '../api';

// The teacher's Results page: sheets grouped by the exam they were written in, with marks.

export interface ResultGroup {
  title: string;
  examId?: string;
  /** Sheets written outside a centre exam (the demo and practice). */
  practice?: boolean;
  sheets: SheetSummary[];
}

/** One group per exam (newest exam first), then sheets of deleted exams by paper, then practice sheets. */
export function groupResults(sheets: SheetSummary[], exams: { id: string; title: string; startsAt: string }[]): ResultGroup[] {
  const byExam = new Map<string, SheetSummary[]>();
  const byPaper = new Map<string, SheetSummary[]>();
  const practice: SheetSummary[] = [];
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

/** Marked when the key covered every question; written answers wait for the teacher. */
export function statusOf(s: SheetSummary): 'Marked' | 'To mark' {
  return s.marks && s.marks.autoOutOf && !s.marks.toMark ? 'Marked' : 'To mark';
}

/** What an exam card offers: the live board until the exam ends, the results once it has started. */
export function examActions(status: 'scheduled' | 'live' | 'ended'): ('watch' | 'results')[] {
  return [...(status !== 'ended' ? (['watch'] as const) : []), ...(status !== 'scheduled' ? (['results'] as const) : [])];
}

/** The Results page, opened at one exam's sheets. */
export const resultsFor = (examId: string) => `/teacher/results#exam-${examId}`;
