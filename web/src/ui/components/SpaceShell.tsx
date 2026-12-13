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
import './student-shell.css';

/** Opening the voice calibration, from any of the student's pages. */
const TUNE_WORDS = ['tune to my voice', 'tune my voice', 'calibrate voice', 'calibrate my voice', 'calibrate', 'voice calibration'];

/** Going to each of the space's places, and signing out, by voice. */
export function spaceCommands(role: Role): NavCommand[] {
  return [
    ...SPACES[role].links.map((l) => ({ say: [l.text, ...(l.say ?? [])], hint: l.text, run: () => navigate(l.to) })),
    { say: ['sign out', 'log out', 'sign me out'], hint: 'Sign out', run: () => signOut(role) },
    ...(role === 'student'
      ? [
          { say: ['switch student', 'change student', 'not me', 'someone else'], run: switchStudent },
          { say: TUNE_WORDS, hint: 'Tune to my voice', run: () => navigate('/calibrate') },
        ]
      : []),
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
 * The student's pages: the name is a menu (details, settings, switch student, sign out), the places
 * are plain words, and the voice bar has a row of its own at the foot, so it can never cover
 * anything: the page scrolls in the space between.
 */
function StudentShell({ children }: { children: ComponentChildren }) {
  const me = accounts.value.student;
  return (
    <div class="space space-student student-shell accent-student">
      <header class="space-top no-print">
        <div class="space-top-in">
          <Wordmark />
          <nav class="student-nav" aria-label={`${SPACES.student.name} places`} data-testid="spacenav">
            {SPACES.student.links.map((l) => {
              const current = isCurrent(l);
              return (
                <button key={l.to} class={current ? 'current' : ''} aria-current={current ? 'page' : undefined} onClick={() => navigate(l.to)} data-testid={l.testid}>
                  {l.text}
                </button>
              );
            })}
          </nav>
          <span class="spacer" />
          {serverConfig.value.demoMode && (
            <span class="student-demo" title="A sample centre is loaded. Nothing here is a real exam.">
              Demo
            </span>
          )}
          {me && (
            <Menu items={studentMenu(me)} label="Your details, settings and sign out" testid="signed-in-as">
              <span class="space-me-name">{me.name}</span>
              <span class="student-caret" aria-hidden="true">
                ▾
              </span>
            </Menu>
          )}
          <SettingsButton />
          <Menu items={appMenuItems([], true)} label="Menu" testid="app-menu" />
        </div>
      </header>
      <main class="student-scroll">
        <div class="space-frame">
          <div class="space-main">{children}</div>
        </div>
      </main>
      <VoiceBar docked />
    </div>
  );
}

/**
 * A role's own space: its header with who is signed in, its navigation (tabs for students, a
 * side bar for teachers, one bar for invigilators) and its accent colour.
 */
export function SpaceShell({ role, children, wide }: { role: Role; children: ComponentChildren; wide?: boolean }) {
  if (role === 'student') return <StudentShell>{children}</StudentShell>;
  return (
    <StaffShell role={role} wide={wide}>
      {children}
    </StaffShell>
  );
}

function StaffShell({ role, children, wide }: { role: Exclude<Role, 'student'>; children: ComponentChildren; wide?: boolean }) {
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
          {me && (
            <span class="space-me" data-testid="signed-in-as">
              <span class="avatar" aria-hidden="true">
                {initials(me.name)}
              </span>
              <span class="space-me-name">{me.name}</span>
            </span>
          )}
          {me && (
            <button class="btn quiet sign-out" onClick={() => signOut(role)} data-testid="sign-out">
              <Icon name="logout" />
              <span>Sign out</span>
            </button>
          )}
          <SettingsButton />
          <Menu items={appMenuItems([], false)} label="Menu" testid="app-menu" />
        </div>
      </header>
      <div class={`space-frame${wide ? ' wide' : ''}`}>
        {role === 'teacher' && nav}
        <main class="space-main">
          {children}
          {/* On the staff screens the voice bar shows only while listening. */}
          {listening && (
            <>
              <div class="voicebar-spacer" aria-hidden="true" />
              <VoiceBar />
            </>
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
