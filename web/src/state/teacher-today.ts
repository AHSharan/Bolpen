import type { CentreExam, LiveStatus, Student } from '@shared/centre';
import { resultsFor, statusOf, type TeacherSheet } from './results';

// The teacher's Today page (ui/screens/teacher/TeacherToday.tsx): the "Needs you" list, most
// urgent first. Each line is one thing to do, with the place to do it.

export interface Need {
  kind: 'locked' | 'left' | 'flag' | 'to-mark' | 'no-dob';
  text: string;
  /** The button's word. */
  act: string;
  to: string;
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function needsYou(exams: CentreExam[], sheets: TeacherSheet[], live: Record<string, LiveStatus[]>, students: Student[], now = new Date()): Need[] {
  const name = (id: string) => students.find((s) => s.id === id)?.name ?? 'A student';
  const out: Need[] = [];
  // Running now: a computer locked, or a student who left the exam window.
  for (const e of exams.filter((x) => x.status === 'live')) {
    const board = `/teacher/exams/${e.id}`;
    for (const s of live[e.id] ?? []) {
      if (s.state === 'locked')
        out.push({
          kind: 'locked',
          text: `${name(s.studentId)}'s computer is locked${s.lockReason ? ` (${s.lockReason})` : ''}: ${e.title}`,
          act: 'Watch',
          to: board,
        });
      else if (s.leftWindow > 0 && s.state !== 'submitted')
        out.push({ kind: 'left', text: `${name(s.studentId)} left the exam window ${plural(s.leftWindow, 'time')}: ${e.title}`, act: 'Watch', to: board });
    }
  }
  // Handed in this week: sheets with something to look at; then sheets to mark, by exam.
  const week = now.getTime() - 7 * 86_400_000;
  for (const s of sheets.filter((x) => x.examId && x.flags?.length && Date.parse(x.submittedAt) >= week)) {
    out.push({ kind: 'flag', text: `${s.candidate}: ${s.flags![0]}`, act: 'Review', to: `/teacher/results/${s.id}/mark` });
  }
  for (const e of exams) {
    const n = sheets.filter((s) => s.examId === e.id && statusOf(s) === 'To mark').length;
    if (n) out.push({ kind: 'to-mark', text: `${plural(n, 'sheet')} to mark: ${e.title}`, act: 'Mark', to: resultsFor(e.id) });
  }
  // Exams still to come within a week: a student with no date of birth cannot log in.
  const soon = now.getTime() + 7 * 86_400_000;
  const missing = new Set(
    exams
      .filter((e) => e.status === 'scheduled' && Date.parse(e.startsAt) <= soon)
      .flatMap((e) => e.studentIds)
      .filter((id) => {
        const s = students.find((x) => x.id === id);
        return s && !s.dob;
      }),
  );
  for (const id of missing)
    out.push({ kind: 'no-dob', text: `${name(id)} has no date of birth, so cannot log in at the exam computer`, act: 'Add it', to: '/teacher/students' });
  return out;
}
