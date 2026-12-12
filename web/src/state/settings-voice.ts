import { signal } from '@preact/signals';
import { LINE_SPACINGS, PAPER_NAME, TEXT_SIZE_NAME, TEXT_SIZES, THEME_NAME, type AccessProfile } from '@shared/access';
import { LANGS } from '@shared/langs';
import { panelWord, settingFromSpeech, type Setting } from '../settings/phrases';
import { scrollView } from '../ui/scroll';
import { currentQuestion, helpOpen, helpTopic, log, paused, session, setAnswerLanguage, settingsChanged, settingsFixed, showChip } from './exam';
import { allowedLangs } from './languages';
import {
  answerSize,
  colourSafe,
  cyclePaper,
  focusMode,
  font,
  isDark,
  lineSpacing,
  nudgeAnswerSize,
  paper,
  readAloud,
  reduceMotion,
  setTextSize,
  settingsOpen,
  speechRate,
  textSize,
  theme,
} from './prefs';

// Settings by voice, the same on every screen: the exact phrases are in settings/phrases.ts. With
// Settings or Help open, everything said goes to that panel, so nothing lands in the answer the
// panel is covering.

/** What the open panel heard last, shown in it. */
export const panelSaid = signal<{ heard: string; text: string; ok: boolean; at: number } | null>(null);

export const SETTINGS_HINT = 'Settings is open. Say "bigger text" or "close settings".';
export const HELP_HINT = 'Help is open. Say "scroll down" or "close help".';
const FIXED = 'Your settings are set for this exam. Text size and reading speed can still change.';

/** An exam or a notebook is being written (not its waiting room, not one already handed in). */
const writing = () => {
  const s = session.peek();
  return s && !s.submitted && !s.waiting ? s : null;
};

/** A setting that is not part of the candidate's profile goes in the record as a command. */
async function note(setting: string, value: unknown) {
  const s = session.peek();
  if (s && !s.submitted && s.header.kind !== 'notebook') await log({ type: 'command', questionId: currentQuestion.peek()?.id ?? null, data: { command: 'setting', setting, value, via: 'voice' } });
}

/** Applies a setting said aloud. Returns what to tell the student, and whether it was done. */
export async function applySetting(c: Setting): Promise<{ text: string; ok: boolean }> {
  const s = session.peek();
  const done = (text: string) => ({ text, ok: true });
  const change = async (p: AccessProfile, text: string) => {
    await settingsChanged(p);
    return done(text);
  };
  // In a centre exam the settings stay as they were set, but for text size and reading speed.
  if (settingsFixed(s) && !['text', 'textSize', 'rate', 'focus', 'lang'].includes(c.do)) return { text: FIXED, ok: false };

  switch (c.do) {
    case 'text': {
      if (writing()) {
        nudgeAnswerSize(c.by * 4);
        await note('answerSize', answerSize.peek());
        return done(`Answer text ${answerSize.peek()} px`);
      }
      // Off the exam there is no answer: the next text size for the whole screen.
      const at = Math.max(0, Math.min(TEXT_SIZES.length - 1, TEXT_SIZES.indexOf(textSize.peek()) + c.by));
      setTextSize(TEXT_SIZES[at]);
      return done(`Text size: ${TEXT_SIZE_NAME[TEXT_SIZES[at]]}`);
    }
    case 'textSize':
      setTextSize(c.value);
      return change({ textSize: c.value }, `Text size: ${TEXT_SIZE_NAME[c.value]}`);
    case 'theme':
      theme.value = c.value;
      return change({ theme: c.value }, `Theme: ${THEME_NAME[c.value]}`);
    case 'paper':
      if (c.value === 'next') cyclePaper();
      else paper.value = c.value;
      // The paper colour shows in the light and high-contrast themes, so leave the dark one.
      if (isDark()) theme.value = 'light';
      return change({ theme: theme.peek(), paper: paper.peek() }, `Paper: ${PAPER_NAME[paper.peek()]}`);
    case 'spacing': {
      const now = LINE_SPACINGS.indexOf(lineSpacing.peek());
      lineSpacing.value = typeof c.value === 'number' ? c.value : LINE_SPACINGS[Math.max(0, Math.min(LINE_SPACINGS.length - 1, now + (c.value === 'more' ? 1 : -1)))];
      return change({ lineSpacing: lineSpacing.peek() }, `Line spacing: ${lineSpacing.peek()}`);
    }
    case 'font':
      font.value = c.value;
      return change({ font: c.value }, c.value === 'legible' ? 'Easier-to-read font on' : 'Standard font');
    case 'colourSafe':
      colourSafe.value = c.on;
      return change({ colourSafe: c.on }, c.on ? 'Colour-blind-safe colours on' : 'Colour-blind-safe colours off');
    case 'reduceMotion':
      reduceMotion.value = c.on;
      return change({ reduceMotion: c.on }, c.on ? 'Reduce motion on' : 'Reduce motion off');
    case 'readAloud':
      readAloud.value = c.on;
      return change({ readAloud: c.on }, c.on ? 'Questions are read aloud' : 'Questions are not read aloud');
    case 'focus':
      if (!writing()) return { text: 'Focus mode is for the exam screen.', ok: false };
      focusMode.value = c.on;
      await note('focusMode', c.on);
      return done(c.on ? 'Focus mode on' : 'Focus mode off');
    case 'rate':
      speechRate.value = Math.round(Math.max(0.6, Math.min(1.6, speechRate.peek() + c.by * 0.15)) * 100) / 100;
      await note('readingSpeed', speechRate.peek());
      return done(`Reading speed ${speechRate.peek()}×`);
    case 'lang': {
      const w = writing();
      if (!w) return { text: 'The answer language is chosen in the exam.', ok: false };
      if (!allowedLangs(w).includes(c.value)) return { text: `${LANGS[c.value].name} is not allowed in this exam.`, ok: false };
      await setAnswerLanguage(c.value);
      return done(`Answer language: ${LANGS[c.value].name}`);
    }
  }
}

/** The screens outside the exam have their own help and their own pause. */
export interface PanelHost {
  helpShown: () => boolean;
  showHelp: (on: boolean) => void;
  isPaused: () => boolean;
  pause: (on: boolean) => void;
}

const EXAM: PanelHost = {
  helpShown: () => helpOpen.peek(),
  showHelp: (on) => {
    helpOpen.value = on;
    helpTopic.value = null;
  },
  isPaused: () => paused.peek(),
  pause: (on) => (paused.value = on),
};

function tell(heard: string, text: string, ok: boolean) {
  panelSaid.value = { heard, text, ok, at: Date.now() };
  showChip(`Heard "${heard}" → ${text}`, ok ? 'info' : 'hint');
}

/**
 * Speech while Settings or Help is open: all of it is for the panel (Settings is on top of Help).
 * Returns false when no panel is open.
 */
export async function panelSpeech(heard: string, host: PanelHost = EXAM): Promise<boolean> {
  const settings = settingsOpen.peek();
  if (!settings && !host.helpShown()) return false;
  const said = heard.trim();
  const word = panelWord(said);
  if (host.isPaused() && word !== 'resume') return true;
  if (word === 'close') {
    if (settings) settingsOpen.value = false;
    else host.showHelp(false);
    tell(said, settings ? 'closed Settings' : 'closed Help', true);
  } else if (word === 'settings') {
    host.showHelp(false);
    settingsOpen.value = true;
    tell(said, SETTINGS_HINT, true);
  } else if (word === 'help') {
    settingsOpen.value = false;
    host.showHelp(true);
    tell(said, HELP_HINT, true);
  } else if (word === 'pause' || word === 'resume') {
    host.pause(word === 'pause');
    tell(said, word === 'pause' ? 'Paused. Say "start listening" to carry on.' : 'Listening again.', true);
  } else if (word) tell(said, scrollView(word), true);
  else {
    const setting = settingFromSpeech(said, settings);
    if (setting) {
      const r = await applySetting(setting);
      tell(said, r.text, r.ok);
    } else tell(said, settings ? SETTINGS_HINT : HELP_HINT, false);
  }
  return true;
}

/** A setting said on its own with no panel open. Null when it is not one. */
export async function settingSpeech(heard: string): Promise<{ text: string; ok: boolean } | null> {
  const setting = settingFromSpeech(heard);
  return setting ? applySetting(setting) : null;
}
