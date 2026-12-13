import type { Student } from '@shared/centre';
import type { Lang } from '@shared/langs';

// The class list's search box and filter chips, without the screen, so they can be tested.

export type StudentFilter = 'extra-time' | 'scribe' | 'reading-help' | 'other-languages' | 'no-dob';

/** Every language the student may answer in, the preferred one first. */
export function answerLangs(s: Pick<Student, 'lang' | 'answerLangs'>): Lang[] {
  return [...new Set([s.lang, ...(s.answerLangs ?? [])])];
}

/** The chips after "All", in order. Chosen together, a student must have every one. */
export const STUDENT_FILTERS: { slug: StudentFilter; label: string; has: (s: Student) => boolean }[] = [
  { slug: 'extra-time', label: 'Extra time', has: (s) => s.compensatory },
  { slug: 'scribe', label: 'Scribe', has: (s) => !!s.scribe },
  { slug: 'reading-help', label: 'Reading help', has: (s) => !!s.readingHelp },
  // Answers not only in English.
  { slug: 'other-languages', label: 'Other languages', has: (s) => answerLangs(s).some((l) => l !== 'en') },
  // Without one the candidate cannot log in at the exam computer.
  { slug: 'no-dob', label: 'No date of birth', has: (s) => !s.dob },
];

/** Lower case, without spaces, dashes, dots or slashes: "10 A" finds "10A", "10a-01" finds "10A 01". */
const fold = (t: string) => t.toLowerCase().replace(/[\s\-/.]+/g, '');

/** Whether the search words find the student by name, roll number or class. An empty search finds everyone. */
export function matchesSearch(s: Pick<Student, 'name' | 'roll' | 'group'>, query: string): boolean {
  const q = fold(query);
  return !q || [s.name, s.roll, s.group].some((field) => fold(field).includes(q));
}

/** The students the search and the chosen chips leave on the list, in the list's order. */
export function filterStudents<S extends Student>(list: S[], query: string, chosen: ReadonlySet<StudentFilter>): S[] {
  const tests = STUDENT_FILTERS.filter((f) => chosen.has(f.slug));
  return list.filter((s) => matchesSearch(s, query) && tests.every((f) => f.has(s)));
}

/** "3 of 8 students". */
export const countText = (shown: number, total: number) => `${shown} of ${total} ${total === 1 ? 'student' : 'students'}`;
