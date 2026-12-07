import { signal } from '@preact/signals';
import { navigate } from '../router';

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

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('');
