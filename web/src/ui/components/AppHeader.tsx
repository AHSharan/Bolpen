import type { ComponentChildren } from 'preact';
import { navigate } from '../../router';
import { cyclePaper, cycleTheme, paper, PAPER_NAME, theme } from '../../state/prefs';
import { resetDemo } from '../../state/reset';
import { serverConfig } from '../../state/setup';
import { Menu, MenuItem } from './Menu';
import { Wordmark } from './Wordmark';

const THEME_NAME = { auto: 'Automatic', light: 'Light', dark: 'Dark', contrast: 'High contrast' } as const;

/** The quiet header used on every screen except the exam: wordmark, a demo badge, one menu. */
export function AppHeader({ children }: { children?: ComponentChildren }) {
  const items: MenuItem[] = [
    { text: 'Home', icon: 'home', onSelect: () => navigate('/') },
    { text: 'Invigilator setup', icon: 'setup', onSelect: () => navigate('/setup'), testid: 'menu-setup' },
    { text: 'Verify an answer sheet', icon: 'shield', onSelect: () => navigate('/verify'), testid: 'menu-verify' },
    { kind: 'sep' },
    { text: 'Theme', icon: 'theme', meta: THEME_NAME[theme.value], onSelect: cycleTheme },
    { text: 'Paper colour', icon: 'theme', meta: PAPER_NAME[paper.value], onSelect: cyclePaper },
  ];
  if (serverConfig.value.demoMode)
    items.push({
      text: 'Reset the demo',
      icon: 'reset',
      onSelect: async () => {
        if (confirm('Reset the demo? This clears the session, answers and calibration saved in this browser.')) await resetDemo();
      },
    });
  return (
    <header class="appbar no-print">
      <Wordmark />
      {serverConfig.value.demoMode && (
        <span class="badge" title="A sample paper is loaded. Nothing here is a real exam.">
          Demo
        </span>
      )}
      <span class="spacer" />
      {children}
      <Menu items={items} label="Menu" testid="app-menu" />
    </header>
  );
}
