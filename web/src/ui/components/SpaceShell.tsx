import type { ComponentChildren } from 'preact';
import { navigate } from '../../router';
import { accounts, detailsLine, initials, Role, signOut, switchStudent, type Account } from '../../state/account';
import { settingsOpen } from '../../state/prefs';
import { engine } from '../../state/exam';
import { serverConfig } from '../../state/setup';
import type { NavCommand } from '../../state/voice-nav';
import { appMenuItems, isCurrent, SPACES } from './AppHeader';
import { Icon } from './Icon';
import { Menu, type MenuItem } from './Menu';
import { SettingsButton } from './Settings';
import { VoiceBar } from './VoiceBar';
import { Wordmark } from './Wordmark';

/** Going to each of the space's places, and signing out, by voice. */
export function spaceCommands(role: Role): NavCommand[] {
  return [
    ...SPACES[role].links.map((l) => ({ say: [l.text, ...(l.say ?? [])], hint: l.text, run: () => navigate(l.to) })),
    { say: ['sign out', 'log out', 'sign me out'], hint: 'Sign out', run: () => signOut(role) },
    ...(role === 'student' ? [{ say: ['switch student', 'change student', 'not me', 'someone else'], run: switchStudent }] : []),
  ];
}

/** Under the student's name: who they are, their settings, and letting someone else use the computer. */
export function studentMenu(me: Account): MenuItem[] {
  return [
    { kind: 'label', text: detailsLine(me) },
    { text: 'Settings', icon: 'gear', onSelect: () => (settingsOpen.value = true), testid: 'me-settings' },
    { text: 'Switch student', icon: 'people', onSelect: switchStudent, testid: 'switch-student' },
    { text: 'Sign out', icon: 'logout', onSelect: () => signOut('student'), testid: 'sign-out' },
  ];
}

/**
 * A role's own space: its header with who is signed in, its navigation (tabs for students, a
 * side bar for teachers, one bar for invigilators) and its accent colour.
 */
export function SpaceShell({ role, children, wide }: { role: Role; children: ComponentChildren; wide?: boolean }) {
  const me = accounts.value[role];
  const space = SPACES[role];
  const listening = engine.state.value !== 'off';
  const nav = (
    <nav class="space-nav" aria-label={`${space.name} places`} data-testid="spacenav">
      {space.links.map((l) => {
        const current = isCurrent(l);
        return (
          <button key={l.to} class={`space-link${current ? ' current' : ''}`} aria-current={current ? 'page' : undefined} onClick={() => navigate(l.to)} data-testid={l.testid}>
            <Icon name={l.icon} />
            <span>{l.text}</span>
          </button>
        );
      })}
    </nav>
  );
  return (
    <div class={`space space-${role} accent-${role}`}>
      <header class="space-top no-print">
        <div class="space-top-in">
          <Wordmark />
          <span class="space-role">
            <Icon name={space.icon} />
            {space.name}
          </span>
          {serverConfig.value.demoMode && (
            <span class="badge" title="A sample centre is loaded. Nothing here is a real exam.">
              Demo
            </span>
          )}
          {role === 'invigilator' && nav}
          <span class="spacer" />
          {me && role === 'student' && (
            <Menu items={studentMenu(me)} label="Your details, settings and sign out" testid="signed-in-as">
              <span class="avatar" aria-hidden="true">
                {initials(me.name)}
              </span>
              <span class="space-me-name">{me.name}</span>
            </Menu>
          )}
          {me && role !== 'student' && (
            <span class="space-me" data-testid="signed-in-as">
              <span class="avatar" aria-hidden="true">
                {initials(me.name)}
              </span>
              <span class="space-me-name">{me.name}</span>
            </span>
          )}
          {me && role !== 'student' && (
            <button class="btn quiet sign-out" onClick={() => signOut(role)} data-testid="sign-out">
              <Icon name="logout" />
              <span>Sign out</span>
            </button>
          )}
          <SettingsButton />
          <Menu items={appMenuItems([], role === 'student')} label="Menu" testid="app-menu" />
        </div>
        {role === 'student' && <div class="space-tabs">{nav}</div>}
      </header>
      <div class={`space-frame${wide ? ' wide' : ''}`}>
        {role === 'teacher' && nav}
        <main class={`space-main${role === 'student' ? ' has-voicebar' : ''}`}>
          {children}
          {/* Students start voice from the bar; on the staff screens it shows only while listening. */}
          {role === 'student' ? (
            <VoiceBar />
          ) : (
            listening && (
              <>
                <div class="voicebar-spacer" aria-hidden="true" />
                <VoiceBar />
              </>
            )
          )}
        </main>
      </div>
    </div>
  );
}

/** A page's title row: the heading, an optional line under it, and its one main action. */
export function PageHead({ title, sub, children, lang }: { title: string; sub?: ComponentChildren; children?: ComponentChildren; lang?: string }) {
  return (
    <div class="page-head">
      <div>
        <h1 lang={lang}>{title}</h1>
        {sub && <p class="muted">{sub}</p>}
      </div>
      {children && <div class="page-actions">{children}</div>}
    </div>
  );
}

/** Nothing here yet: one sentence and one action. */
export function Empty({ text, children, testid }: { text: string; children?: ComponentChildren; testid?: string }) {
  return (
    <div class="card empty" data-testid={testid}>
      <p>{text}</p>
      {children}
    </div>
  );
}
