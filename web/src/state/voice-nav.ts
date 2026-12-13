import { signal } from '@preact/signals';
import { useEffect, useRef } from 'preact/hooks';
import { findByName, matchNav, navKey, NavCommand } from './voice-match';
import { navigate } from '../router';
import { earcon } from '../speech/earcons';
import { SCROLL_PHRASES, scrollView } from '../ui/scroll';
import { settingsOpen } from './prefs';

export { findByName, matchNav };
export type { NavCommand };

// Voice navigation on the student screens that are not for writing (the notebook list, the
// print view). Each screen says what can be said on it, in the same words as its buttons, so a
// student can do everything by voice ("say what you see", WCAG 2.5.3 Label in Name). While a
// screen has commands here, speech goes to them instead of into an answer.


/** The current screen's commands; null on the writing screens (speech then goes to the answer). */
export const navCommands = signal<NavCommand[] | null>(null);
/** The screen (path) the commands belong to, so speech just after moving waits for the new screen's. */
let navPath: string | null = null;
/** The last thing heard on a navigation screen, and what it did. */
export const navMessage = signal<{ heard: string; text: string; ok: boolean; at: number } | null>(null);
export const navPaused = signal(false);
export const navHelpOpen = signal(false);
/** A question waiting for "yes" or "no" (deleting a notebook). */
export const navConfirm = signal<{ text: string; yes: () => void | Promise<void>; yesWords: string[] } | null>(null);
/** A question waiting for words, such as a new notebook's name: whatever is said next is the answer. */
export const navAsk = signal<{ text: string; take: (said: string) => void | string | Promise<void | string> } | null>(null);

/** Settings and Help by voice on these screens: filled in by settings-voice.ts (through exam.ts). */
export const navPanel = {
  hear: async (_said: string): Promise<boolean> => false,
  setting: async (_said: string): Promise<{ text: string; ok: boolean } | null> => null,
};

/**
 * A conversation that takes everything said while it lasts, yes and no included (signing in by
 * voice). What it answers is shown as the result.
 */
export const navTake = signal<{ text: string; take: (said: string[]) => Promise<{ text: string; ok: boolean }> } | null>(null);

const key = navKey;

const YES = ['yes', 'yes please', 'haan', 'हाँ'];
const NO = ['no', 'cancel', 'no thanks', 'nahin', 'नहीं'];

/** Commands every student screen has. */
export function globalCommands(): NavCommand[] {
  return [
    { say: ['what can i say', 'help', 'show commands', 'show me the commands'], hint: 'What can I say', run: () => void (navHelpOpen.value = true) },
    { say: ['settings', 'open settings', 'show settings', 'settings kholo', 'सेटिंग्स खोलो'], hint: 'Settings', run: () => void (settingsOpen.value = true) },
    { say: ['close settings', 'close the settings'], run: () => void (settingsOpen.value = false) },
    {
      say: ['close help', 'close'],
      run: () => {
        navHelpOpen.value = false;
        settingsOpen.value = false;
      },
    },
    { say: ['notebooks', 'my notebooks', 'show my notebooks', 'show notebooks'], hint: 'Notebooks', run: () => navigate('/student/practice') },
    { say: ['home', 'go home', 'home page'], hint: 'Home', run: () => navigate('/') },
    { say: ['go back', 'back'], run: () => history.back() },
    { say: SCROLL_PHRASES.down, hint: 'Scroll down', run: () => scrollView('down') },
    { say: SCROLL_PHRASES.up, hint: 'Scroll up', run: () => scrollView('up') },
    { say: SCROLL_PHRASES.top, run: () => scrollView('top') },
    { say: SCROLL_PHRASES.bottom, run: () => scrollView('bottom') },
    {
      say: ['stop listening', 'pause', 'pause listening'],
      hint: 'Stop listening',
      run: () => {
        navPaused.value = true;
        return 'Paused. Say "start listening" to carry on.';
      },
    },
  ];
}

/** Handles one final result on a navigation screen. */
export async function handleNav(transcript: string, alternatives: string[] = []) {
  const cmds = navCommands.value;
  if (!cmds) return;
  const heard = transcript.trim();
  if (!heard) return;
  const k = key(heard);
  const show = (text: string, ok: boolean) => {
    navMessage.value = { heard, text, ok, at: Date.now() };
    earcon(ok ? 'recognised' : 'error');
  };

  // Settings or Help is open: everything said is for it.
  if (await navPanel.hear(heard)) return;

  if (navPaused.value) {
    if (['start listening', 'resume', 'listen again', 'carry on'].includes(k)) {
      navPaused.value = false;
      show('Listening again.', true);
    }
    return;
  }

  if (navTake.value) {
    const r = await navTake.value.take([heard, ...alternatives.filter((a) => a && a !== heard)]);
    return show(r.text, r.ok);
  }

  const pending = navConfirm.value;
  if (pending) {
    if (pending.yesWords.includes(k) || YES.includes(k)) {
      navConfirm.value = null;
      await pending.yes();
      return show('Done.', true);
    }
    if (NO.includes(k)) {
      navConfirm.value = null;
      return show('Cancelled. Nothing was changed.', true);
    }
    return show(`${pending.text}`, false);
  }

  // Waiting for words ("What should it be called?"): what is said next is the answer, as said.
  const ask = navAsk.value;
  if (ask) {
    navAsk.value = null;
    if (NO.includes(k) || k === 'cancel that') return show('Cancelled.', true);
    const r = await ask.take(heard.replace(/[.!?]+$/, ''));
    return show(typeof r === 'string' ? r : 'Done.', true);
  }

  // An exact setting ("dark mode") before a button's name that only sounds like it.
  const set = await navPanel.setting(heard);
  if (set) return show(set.text, set.ok);
  for (const t of [heard, ...alternatives.filter((a) => a && a !== heard)]) {
    const m = matchNav(cmds, t);
    if (!m) continue;
    const r = await m.cmd.run(m.rest);
    return show(typeof r === 'string' ? r : `Heard "${t}"`, true);
  }
  const said = [heard, ...alternatives.filter((a) => a && a !== heard)];
  for (const c of cmds) {
    const r = c.listen?.(said);
    if (r) return show(r.text, r.ok);
  }
  show('That is not a command on this screen. Say "what can I say" to see them.', false);
}

/**
 * Handles speech heard outside the writing screens. A screen that has just opened registers
 * its commands a moment after it appears, so this waits briefly for them; a screen with no voice
 * commands ignores speech.
 */
export async function handleNavSoon(transcript: string, alternatives: string[] = []) {
  const ready = () => navCommands.value && navPath === location.pathname;
  for (let waited = 0; !ready() && waited < 1500; waited += 50) await new Promise((r) => setTimeout(r, 50));
  if (navCommands.value) await handleNav(transcript, alternatives);
}

/** The screen whose commands are in navCommands. */
let owner: object | null = null;

/** Gives a screen its voice commands while it is shown. */
export function useVoiceNav(commands: NavCommand[], deps: unknown[] = []) {
  const me = useRef({}).current;
  useEffect(() => {
    owner = me;
    navCommands.value = [...commands, ...globalCommands()];
    navPath = location.pathname;
  }, deps);
  // Only leaving the screen clears these: a refreshed list must not drop a pending question.
  // The next screen may have put its own in already (going Back can run the old screen's
  // clean-up after the new screen starts), so only a screen's own commands are cleared.
  useEffect(
    () => () => {
      if (owner !== me) return;
      owner = null;
      navCommands.value = null;
      navHelpOpen.value = false;
      navConfirm.value = null;
      navAsk.value = null;
      navTake.value = null;
    },
    [],
  );
}
