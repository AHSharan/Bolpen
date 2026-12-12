import { plannedEnd, type CentreExam, type ExamStatus } from '@shared/centre';
import { compensatoryMinutes } from './setup';

// Words for the exam centre's screens: when an exam is, how long it is, and where it stands.

// Every centre time is India time (IST), whatever the computer's own time zone is set to.
export const IST = 'Asia/Kolkata';

/** The day in India, as "2026-12-12". */
const istDay = (d: Date) => d.toLocaleDateString('en-CA', { timeZone: IST });
const DAY_MS = 86_400_000;

export function isToday(iso: string, now = new Date()): boolean {
  return istDay(new Date(iso)) === istDay(now);
}

/**
 * Exams that have not started and whose time is not over: one that never ran is not coming up
 * (started late, it shows as live). The same paper set twice for the same time is one row.
 */
export function comingUp(exams: CentreExam[], now = new Date()): CentreExam[] {
  const rows = new Set<string>();
  return exams.filter((e) => {
    if (e.status !== 'scheduled' || plannedEnd(e) <= now.getTime()) return false;
    const row = [e.paperId, e.title, Date.parse(e.startsAt)].join('|');
    return !rows.has(row) && !!rows.add(row);
  });
}

/**
 * A student's exams as their page shows them: the one to go to next (one that has started first),
 * the others still to come, and the finished ones with the sheet they handed in, if any. An exam
 * the student has handed in is finished for them, even while others are still writing it. One that
 * was never started is not theirs to have missed, so it is left out.
 */
export function studentExams<S extends { examId?: string }>(exams: CentreExam[], sheets: S[], now = new Date()) {
  const sheetOf = (e: CentreExam) => sheets.find((s) => s.examId === e.id);
  const open = exams.filter((e) => e.status !== 'ended' && !sheetOf(e));
  const [next, ...later] = [...open.filter((e) => e.status === 'live'), ...comingUp(open, now)];
  const finished = exams.filter((e) => e.status === 'ended' || sheetOf(e)).map((exam) => ({ exam, title: exam.title, sheet: sheetOf(exam) }));
  return { next: next as CentreExam | undefined, later, finished };
}

/** "6:00 pm IST". */
export function timeText(iso: string): string {
  return `${new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: IST })} IST`;
}

/** "14 Dec 2026". */
export function dateText(iso: string): string {
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: IST });
}

/** "Today, 11:30 am IST", "Tomorrow, 10:00 am IST" or "14 Dec 2026, 10:00 am IST". */
export function whenText(iso: string, now = new Date()): string {
  const day = istDay(new Date(iso));
  const t = now.getTime();
  const name =
    day === istDay(now) ? 'Today' : day === istDay(new Date(t + DAY_MS)) ? 'Tomorrow' : day === istDay(new Date(t - DAY_MS)) ? 'Yesterday' : dateText(iso);
  return `${name}, ${timeText(iso)}`;
}

/** Days from today to the moment's day, in India (0 today, 1 tomorrow, −1 yesterday). */
export function daysFromToday(iso: string, now = new Date()): number {
  return Math.round((Date.parse(istDay(new Date(iso))) - Date.parse(istDay(now))) / DAY_MS);
}

/** The same on the student's screens, with the date as dd/mm/yyyy: "Mon, 14/12/2026, 10:00 am IST". */
export function whenSlashes(iso: string, now = new Date()): string {
  if (Math.abs(daysFromToday(iso, now)) <= 1) return whenText(iso, now);
  const d = new Date(iso);
  return `${d.toLocaleDateString('en-IN', { weekday: 'short', timeZone: IST })}, ${dobSlashes(istDay(d))}, ${timeText(iso)}`;
}

/** "60 min" or "60 min + 20 min compensatory" (only for a student whose record allows it, when one is given). */
export function lengthText(exam: Pick<CentreExam, 'durationMin' | 'compensatory'>, studentCompensatory?: boolean): string {
  const extra = exam.compensatory && studentCompensatory !== false ? compensatoryMinutes(exam.durationMin, true) : 0;
  return extra ? `${exam.durationMin} min + ${extra} min compensatory` : `${exam.durationMin} min`;
}

/** "14 Mar 2010" for a date of birth (YYYY-MM-DD). */
export function dobText(dob: string): string {
  return new Date(`${dob}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

/** "14/03/2010" for a date of birth (YYYY-MM-DD): how the exam room asks for it. */
export const dobSlashes = (dob: string) => dob.split('-').reverse().join('/');

/**
 * The date of birth box while it is typed: the slashes put themselves in ("14032010" is
 * "14/03/2010"). A date written another way is left as it is; the centre reads those too.
 */
export function typedDob(raw: string, before = ''): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return dobSlashes(raw);
  // Deleting, or a slash just typed: not put back, not moved.
  if (raw.length < before.length || raw.endsWith('/')) return raw;
  const m = /^(\d{2})\/?(\d{0,2})\/?(\d{0,4})$/.exec(raw);
  return m ? m.slice(1).filter(Boolean).join('/') : raw;
}

export const STATUS_TEXT: Record<ExamStatus, string> = { scheduled: 'Scheduled', live: 'Live now', ended: 'Ended' };

/** The exam's status in words; one whose start time has passed without starting is "Not started", never "Scheduled". */
export function examLabel(e: Pick<CentreExam, 'status' | 'startsAt'>, now = new Date()): string {
  return e.status === 'scheduled' && new Date(e.startsAt) < now ? 'Not started' : STATUS_TEXT[e.status];
}

/** The date and time inputs' values for a moment, in India time. */
export function dateTimeInputs(d: Date): { date: string; time: string } {
  return { date: istDay(d), time: d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: IST }) };
}

/** The moment the date and time inputs mean, read as India time. */
export function fromInputs(date: string, time: string): Date {
  return new Date(`${date}T${time || '00:00'}:00+05:30`);
}

/** The next quarter hour, at least ten minutes away. */
export function nextQuarter(now = new Date()): Date {
  const d = new Date(now);
  d.setMinutes(Math.ceil((d.getMinutes() + 10) / 15) * 15, 0, 0);
  return d;
}
