import type { ComponentChildren } from 'preact';
import { navigate, route } from '../../router';
import { accounts } from '../../state/account';
import { resetDemo } from '../../state/reset';
import { serverConfig } from '../../state/setup';
import type { IconName } from './Icon';
import { Menu, MenuItem } from './Menu';
import { SettingsButton } from './Settings';
import { Wordmark } from './Wordmark';

export interface SpaceLink {
  text: string;
  to: string;
  testid: string;
  icon: IconName;
  /** Deeper pages that belong to this place (e.g. a new paper under Papers). */
  prefix?: string;
  /** Other words that go there by voice. */
  say?: string[];
}

/** The three spaces and their places. The words are also what is said to go there. */
export const SPACES: Record<'student' | 'teacher' | 'invigilator', { name: string; icon: IconName; links: SpaceLink[] }> = {
  student: {
    name: 'Student',
    icon: 'pencil',
    links: [
      { text: 'Exams', to: '/student', testid: 'nav-coming', icon: 'calendar', say: ['my exams', 'coming up', 'next exam'] },
      { text: 'Practice', to: '/student/practice', testid: 'nav-notebooks', icon: 'book', say: ['notebooks', 'my notebooks'] },
      { text: 'My sheets', to: '/student/sheets', testid: 'nav-sheets', icon: 'file', say: ['my answer sheets', 'answer sheets', 'sheets'] },
    ],
  },
  teacher: {
    name: 'Teacher',
    icon: 'book',
    links: [
      { text: 'Today', to: '/teacher', testid: 'nav-teacher-today', icon: 'home', say: ['today', 'teacher home'] },
      { text: 'Papers', to: '/teacher/papers', testid: 'nav-papers', icon: 'file', prefix: '/teacher/papers', say: ['question papers', 'my papers'] },
      { text: 'Students', to: '/teacher/students', testid: 'nav-students', icon: 'people', say: ['class list'] },
      { text: 'Exams', to: '/teacher/exams', testid: 'nav-exams', icon: 'calendar', prefix: '/teacher/exams', say: ['my exams'] },
      {
        text: 'Results',
        to: '/teacher/results',
        testid: 'nav-results',
        icon: 'shield',
        prefix: '/teacher/results',
        say: ['answer sheets', 'submitted sheets', 'marking'],
      },
    ],
  },
  invigilator: {
    name: 'Invigilator',
    icon: 'room',
    links: [
      {
        text: "Today's exams",
        to: '/invigilator',
        testid: 'nav-today',
        icon: 'calendar',
        prefix: '/invigilator/exams',
        say: ['today', 'todays exams', 'exams today'],
      },
    ],
  },
};

export type Space = keyof typeof SPACES;

/** True when the page shown belongs to this place. */
export function isCurrent(l: SpaceLink): boolean {
  const here = route.value.split('#')[0].replace(/\/+$/, '') || '/';
  return here === l.to || (!!l.prefix && here.startsWith(l.prefix + '/'));
}

/** Only a student is signed in here, and this is not the front page, where a role is chosen. */
const studentOnly = () => !!accounts.value.student && !accounts.value.teacher && !accounts.value.invigilator && route.value.split('#')[0] !== '/';

/**
 * The menu on every screen: the spaces and the answer sheet check. Settings have their own gear.
 * A student's menu has only what is theirs: no staff spaces, and nothing that clears the demo.
 */
export function appMenuItems(extra: MenuItem[] = [], student = studentOnly()): MenuItem[] {
  if (student)
    return [
      { text: 'Home', icon: 'home', onSelect: () => navigate('/') },
      { text: 'Check an answer sheet', icon: 'shield', onSelect: () => navigate('/verify'), testid: 'menu-verify' },
      ...extra,
    ];
  const items: MenuItem[] = [
    { text: 'Home', icon: 'home', onSelect: () => navigate('/') },
    { text: 'Student', icon: 'pencil', onSelect: () => navigate('/student'), testid: 'menu-student' },
    { text: 'Teacher', icon: 'book', onSelect: () => navigate('/teacher'), testid: 'menu-teacher' },
    { text: 'Invigilator', icon: 'room', onSelect: () => navigate('/invigilator'), testid: 'menu-invigilator' },
    { text: 'Check an answer sheet', icon: 'shield', onSelect: () => navigate('/verify'), testid: 'menu-verify' },
    ...extra,
  ];
  if (serverConfig.value.demoMode)
    items.push(
      { kind: 'sep' },
      {
        text: 'Reset the demo',
        icon: 'reset',
        onSelect: async () => {
          if (confirm('Reset the demo? This clears the session, answers and calibration saved in this browser.')) await resetDemo();
        },
      },
    );
  return items;
}

/**
 * The header on screens outside the three spaces (home, setup, the exam's start, the answer
 * sheet): wordmark, a demo badge, and one menu. With a space, it also shows that space's places.
 */
export function AppHeader({ children, space }: { children?: ComponentChildren; space?: Space }) {
  return (
    <header class={`appbar no-print${space ? ' has-nav' : ''}`}>
      <Wordmark />
      {serverConfig.value.demoMode && (
        <span class="badge" title="A sample centre is loaded. Nothing here is a real exam.">
          Demo
        </span>
      )}
      {space && (
        <nav class="spacenav" aria-label={`${SPACES[space].name} places`} data-testid="spacenav">
          <span class="spacenav-role">{SPACES[space].name}</span>
          {SPACES[space].links.map((l) => (
            <button
              key={l.to}
              class={`spacenav-link${isCurrent(l) ? ' current' : ''}`}
              aria-current={isCurrent(l) ? 'page' : undefined}
              onClick={() => navigate(l.to)}
              data-testid={l.testid}
            >
              {l.text}
            </button>
          ))}
        </nav>
      )}
      <span class="spacer" />
      {children}
      <SettingsButton />
      <Menu items={appMenuItems([], space === 'student' || studentOnly())} label="Menu" testid="app-menu" />
    </header>
  );
}
