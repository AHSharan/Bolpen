import type { ComponentChildren } from 'preact';
import { navigate, route } from '../../router';
import { cyclePaper, cycleTheme, paper, PAPER_NAME, speechRate, theme } from '../../state/prefs';
import { nextRate, nextVoice, pickVoice } from '../../speech/speaker';
import { voiceLabel } from '../../speech/voices';
import { resetDemo } from '../../state/reset';
import { serverConfig } from '../../state/setup';
import { Menu, MenuItem } from './Menu';
import { Wordmark } from './Wordmark';

const THEME_NAME = { auto: 'Automatic', light: 'Light', dark: 'Dark', contrast: 'High contrast' } as const;

/** Where each role can go. The words are also what a student says to go there. */
export const SPACES = {
  student: {
    name: 'Student',
    links: [
      { text: 'Notebooks', to: '/student', testid: 'nav-notebooks' },
      { text: 'Join an exam', to: '/start', testid: 'nav-join' },
    ],
  },
  teacher: {
    name: 'Teacher',
    links: [
      { text: 'Papers and exams', to: '/teacher', testid: 'nav-papers' },
      { text: 'Make a paper', to: '/setup', testid: 'nav-setup' },
      { text: 'Check an answer sheet', to: '/verify', testid: 'nav-verify' },
    ],
  },
} as const;

export type Space = keyof typeof SPACES;

/**
 * The header on every screen except the exam: wordmark, a demo badge, and one menu. In the
 * student and teacher spaces it is also the navigation bar, with that role's places as words.
 */
export function AppHeader({ children, space }: { children?: ComponentChildren; space?: Space }) {
  const items: MenuItem[] = [
    { text: 'Home', icon: 'home', onSelect: () => navigate('/') },
    { text: 'Student', icon: 'pencil', onSelect: () => navigate('/student'), testid: 'menu-student' },
    { text: 'Teacher', icon: 'setup', onSelect: () => navigate('/teacher'), testid: 'menu-teacher' },
    { text: 'Check an answer sheet', icon: 'shield', onSelect: () => navigate('/verify'), testid: 'menu-verify' },
    { kind: 'sep' },
    { text: 'Theme', icon: 'theme', meta: THEME_NAME[theme.value], onSelect: cycleTheme },
    { text: 'Paper colour', icon: 'theme', meta: PAPER_NAME[paper.value], onSelect: cyclePaper },
    { text: 'Reading voice', icon: 'speaker', meta: pickVoice('en') ? voiceLabel(pickVoice('en')) : 'Best available', onSelect: () => void nextVoice('en'), testid: 'menu-voice' },
    { text: 'Reading speed', icon: 'speaker', meta: `${speechRate.value}x`, onSelect: () => nextRate('en'), testid: 'menu-rate' },
  ];
  if (serverConfig.value.demoMode)
    items.push({
      text: 'Reset the demo',
      icon: 'reset',
      onSelect: async () => {
        if (confirm('Reset the demo? This clears the session, answers and calibration saved in this browser.')) await resetDemo();
      },
    });
  const here = route.value.split('#')[0];
  return (
    <header class={`appbar no-print${space ? ' has-nav' : ''}`}>
      <Wordmark />
      {serverConfig.value.demoMode && (
        <span class="badge" title="A sample paper is loaded. Nothing here is a real exam.">
          Demo
        </span>
      )}
      {space && (
        <nav class="spacenav" aria-label={`${SPACES[space].name} places`} data-testid="spacenav">
          <span class="spacenav-role">{SPACES[space].name}</span>
          {SPACES[space].links.map((l) => (
            <button key={l.to} class={`spacenav-link${here === l.to ? ' current' : ''}`} aria-current={here === l.to ? 'page' : undefined} onClick={() => navigate(l.to)} data-testid={l.testid}>
              {l.text}
            </button>
          ))}
        </nav>
      )}
      <span class="spacer" />
      {children}
      <Menu items={items} label="Menu" testid="app-menu" />
    </header>
  );
}
