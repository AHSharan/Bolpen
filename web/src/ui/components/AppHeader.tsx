import type { ComponentChildren } from 'preact';
import { navigate, route } from '../../router';
import { cyclePaper, cycleTheme, paper, PAPER_NAME, speechRate, theme } from '../../state/prefs';
import { nextRate, nextVoice, pickVoice } from '../../speech/speaker';
import { voiceLabel } from '../../speech/voices';
import { resetDemo } from '../../state/reset';
import { serverConfig } from '../../state/setup';
import type { IconName } from './Icon';
import { Menu, MenuItem } from './Menu';
import { Wordmark } from './Wordmark';

const THEME_NAME = { auto: 'Automatic', light: 'Light', dark: 'Dark', contrast: 'High contrast' } as const;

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
      { text: 'Coming up', to: '/student', testid: 'nav-coming', icon: 'calendar', say: ['my exams', 'exams'] },
      { text: 'Practice', to: '/student/practice', testid: 'nav-notebooks', icon: 'book', say: ['notebooks', 'my notebooks'] },
      { text: 'My sheets', to: '/student/sheets', testid: 'nav-sheets', icon: 'file', say: ['my answer sheets', 'answer sheets', 'sheets'] },
    ],
  },
  teacher: {
    name: 'Teacher',
    icon: 'book',
    links: [
      { text: 'Papers', to: '/teacher', testid: 'nav-papers', icon: 'file', prefix: '/teacher/papers', say: ['question papers', 'my papers'] },
      { text: 'Students', to: '/teacher/students', testid: 'nav-students', icon: 'people', say: ['class list'] },
      { text: 'Exams', to: '/teacher/exams', testid: 'nav-exams', icon: 'calendar', prefix: '/teacher/exams', say: ['my exams'] },
      { text: 'Results', to: '/teacher/results', testid: 'nav-results', icon: 'shield', say: ['answer sheets', 'submitted sheets'] },
    ],
  },
  invigilator: {
    name: 'Invigilator',
    icon: 'room',
    links: [{ text: "Today's exams", to: '/invigilator', testid: 'nav-today', icon: 'calendar', prefix: '/invigilator/exams', say: ['today', 'todays exams', 'exams today'] }],
  },
};

export type Space = keyof typeof SPACES;

/** True when the page shown belongs to this place. */
export function isCurrent(l: SpaceLink): boolean {
  const here = route.value.split('#')[0].replace(/\/+$/, '') || '/';
  return here === l.to || (!!l.prefix && here.startsWith(l.prefix + '/'));
}

/** The menu on every screen: the spaces, then the settings (theme, paper, reading voice). */
export function appMenuItems(extra: MenuItem[] = []): MenuItem[] {
  const items: MenuItem[] = [
    { text: 'Home', icon: 'home', onSelect: () => navigate('/') },
    { text: 'Student', icon: 'pencil', onSelect: () => navigate('/student'), testid: 'menu-student' },
    { text: 'Teacher', icon: 'book', onSelect: () => navigate('/teacher'), testid: 'menu-teacher' },
    { text: 'Invigilator', icon: 'room', onSelect: () => navigate('/invigilator'), testid: 'menu-invigilator' },
    { text: 'Check an answer sheet', icon: 'shield', onSelect: () => navigate('/verify'), testid: 'menu-verify' },
    { kind: 'sep' },
    { text: 'Theme', icon: 'theme', meta: THEME_NAME[theme.value], onSelect: cycleTheme },
    { text: 'Paper colour', icon: 'theme', meta: PAPER_NAME[paper.value], onSelect: cyclePaper },
    { text: 'Reading voice', icon: 'speaker', meta: pickVoice('en') ? voiceLabel(pickVoice('en')) : 'Best available', onSelect: () => void nextVoice('en'), testid: 'menu-voice' },
    { text: 'Reading speed', icon: 'speaker', meta: `${speechRate.value}x`, onSelect: () => nextRate('en'), testid: 'menu-rate' },
    ...extra,
  ];
  if (serverConfig.value.demoMode)
    items.push({
      text: 'Reset the demo',
      icon: 'reset',
      onSelect: async () => {
        if (confirm('Reset the demo? This clears the session, answers and calibration saved in this browser.')) await resetDemo();
      },
    });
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
            <button key={l.to} class={`spacenav-link${isCurrent(l) ? ' current' : ''}`} aria-current={isCurrent(l) ? 'page' : undefined} onClick={() => navigate(l.to)} data-testid={l.testid}>
              {l.text}
            </button>
          ))}
        </nav>
      )}
      <span class="spacer" />
      {children}
      <Menu items={appMenuItems()} label="Menu" testid="app-menu" />
    </header>
  );
}
