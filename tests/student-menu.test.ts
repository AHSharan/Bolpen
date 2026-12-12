import { beforeEach, describe, expect, it, vi } from 'vitest';

// The student's two menus: their own name's, and the three dots.
vi.hoisted(() => {
  const g = globalThis as any;
  g.location ??= { pathname: '/student', hash: '' };
  g.history ??= { pushState() {}, replaceState() {} };
  g.addEventListener ??= () => {};
  g.removeEventListener ??= () => {};
  g.scrollTo ??= () => {};
  g.cancelAnimationFrame ??= () => {};
  g.document ??= { documentElement: { dataset: {}, style: { setProperty() {} } } };
  g.window ??= g;
});

import { accounts, type Account } from '../web/src/state/account';
import { matchNav } from '../web/src/state/voice-nav';
import { appMenuItems } from '../web/src/ui/components/AppHeader';
import type { MenuItem } from '../web/src/ui/components/Menu';
import { spaceCommands, studentMenu } from '../web/src/ui/components/SpaceShell';
import { route } from '../web/src/router';

const kabir: Account = { role: 'student', name: 'Kabir Singh', studentId: 's-kabir', roll: '00004', group: '10 A' };
const words = (items: MenuItem[]) => items.flatMap((i) => ('text' in i ? [i.text] : []));

describe("the student's menus", () => {
  beforeEach(() => {
    accounts.value = { student: kabir };
    route.value = '/student';
  });

  it('the three dots have no staff spaces and nothing that clears the demo', () => {
    expect(words(appMenuItems([], true))).toEqual(['Home', 'Check an answer sheet']);
    // The same on their answer sheet, which is outside the student pages.
    route.value = '/sheet/abc';
    expect(words(appMenuItems())).toEqual(['Home', 'Check an answer sheet']);
  });

  it('the front page, and a computer with a teacher signed in, keep every space', () => {
    route.value = '/';
    expect(words(appMenuItems())).toEqual(expect.arrayContaining(['Teacher', 'Invigilator', 'Reset the demo']));
    route.value = '/verify';
    accounts.value = { student: kabir, teacher: { role: 'teacher', name: 'Kavita Deshpande' } };
    expect(words(appMenuItems())).toContain('Teacher');
  });

  it('the name has details, settings, switch student and sign out', () => {
    expect(words(studentMenu(kabir))).toEqual(['Roll 00004 · Class 10 A', 'Settings', 'Switch student', 'Sign out']);
    expect(words(studentMenu({ role: 'student', name: 'Guest' }))[0]).toBe('Not on the class list');
  });

  it('"switch student" works by voice, for students only', async () => {
    const hit = matchNav(spaceCommands('student'), 'switch student');
    expect(hit).toBeTruthy();
    await hit!.cmd.run('');
    expect(accounts.value.student).toBeUndefined();
    expect(matchNav(spaceCommands('teacher'), 'switch student')).toBeFalsy();
  });
});
