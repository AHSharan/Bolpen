import { signal } from '@preact/signals';
import { navigate } from '../router';
import type { StoredSession } from '../trust/db';
import { DEMO_CANDIDATE, type SetupConfig } from './setup';

// Who is using each space on this computer. The demo has no passwords: a student chooses their
// name from the class list, and teachers and invigilators sign in with a demo account. Nothing
// here leaves the browser; it only decides which space to show.

export type Role = 'student' | 'teacher' | 'invigilator';

export interface Account {
  role: Role;
  name: string;
  email?: string;
  /** The student's record in the centre (absent for a guest). */
  studentId?: string;
  roll?: string;
  /** The student's class, e.g. "10 A". */
  group?: string;
}

/** The demo staff accounts, one per role. */
export const DEMO_STAFF: Record<Exclude<Role, 'student'>, { name: string; email: string }> = {
  teacher: { name: 'Kavita Deshpande', email: 'teacher@demo.school' },
  invigilator: { name: 'Suresh Menon', email: 'invigilator@demo.school' },
};

const KEY = 'bolpen.accounts';

function load(): Partial<Record<Role, Account>> {
  try {
    return JSON.parse(localStorage.getItem(KEY) || '{}');
  } catch {
    return {};
  }
}

export const accounts = signal<Partial<Record<Role, Account>>>(load());

function save(next: Partial<Record<Role, Account>>) {
  accounts.value = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* private mode: signed in until the tab closes */
  }
}

export function signIn(a: Account) {
  save({ ...accounts.value, [a.role]: a });
}

/** Signs out of one space and goes back to the front page (or to another page). */
export function signOut(role: Role, to = '/') {
  const next = { ...accounts.value };
  delete next[role];
  save(next);
  navigate(to);
}

/** Signs the student out and asks who is here now. */
export const switchStudent = () => signOut('student', '/student');

/** Which account started an exam: kept with it on this computer, never on the answer sheet. */
export const accountKey = (a: Account) => a.studentId ?? 'guest';

/** True when the exam was started by the student signed in now. Nobody signed in: nobody else's. */
export function isOwn(s: StoredSession | null, me: Account | undefined = accounts.peek().student): boolean {
  if (!s || s.header.kind === 'notebook' || !me) return true;
  if (s.centre && me.studentId) return s.centre.studentId === me.studentId;
  if (s.startedBy) return s.startedBy === accountKey(me);
  return !!me.roll && s.header.candidate.roll === me.roll;
}

/**
 * A sample exam carries the name and roll number of the student signed in, not the stand-in's, so
 * the answer sheet says who wrote it. A candidate the invigilator named is left as it is.
 */
export function asSignedIn(setup: SetupConfig): SetupConfig {
  const me = accounts.peek().student;
  if (!me || setup.centre || setup.roll !== DEMO_CANDIDATE.roll || setup.candidateName !== DEMO_CANDIDATE.candidateName) return setup;
  return { ...setup, candidateName: me.name, roll: me.roll ?? setup.roll };
}

/** The student's details in one line: "Roll 00001 · Class 10 A". */
export const detailsLine = (a: Account) => [a.roll && `Roll ${a.roll}`, a.group && `Class ${a.group}`].filter(Boolean).join(' · ') || 'Not on the class list';

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('');
