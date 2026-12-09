import { effect, signal } from '@preact/signals';
import { ACCESS_DEFAULTS, mergeAccess, PAPER_NAME as PAPER_NAMES, PAPERS, THEMES } from '@shared/access';
import type { AccessProfile, Font, LineSpacing, PaperColour, PictureDescriptions, TextSize, Theme } from '@shared/access';

// Per-browser display preferences (the Settings panel). A centre computer sets them from the
// candidate's profile at login (see applyAccess); otherwise they are this browser's own.

function read<T>(key: string, fallback: T): T {
  try {
    const v = localStorage.getItem(key);
    return v === null ? fallback : (JSON.parse(v) as T);
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* private mode: ignore */
  }
}

const root = () => (typeof document === 'undefined' ? null : document.documentElement);

export const theme = signal<Theme>(read('bolpen.theme', ACCESS_DEFAULTS.theme));
/** The answer's own text size in pixels ("bigger text", "smaller text"); each text size starts it at its own. */
export const answerSize = signal<number>(read('bolpen.answerSize', 24));
export const speechRate = signal<number>(read('bolpen.speechRate', 1));
/** The reading voice the student chose for each language (by name); unset means the most natural one. */
export const voiceChoice = signal<Record<string, string>>(read('bolpen.voice', {}));
export const focusMode = signal<boolean>(false);
/** The Settings panel is open (the gear, or "settings" said on any screen). */
export const settingsOpen = signal<boolean>(false);
export const textSize = signal<TextSize>(read('bolpen.textSize', ACCESS_DEFAULTS.textSize));
export const lineSpacing = signal<LineSpacing>(read('bolpen.lineSpacing', ACCESS_DEFAULTS.lineSpacing));
export const font = signal<Font>(read('bolpen.font', ACCESS_DEFAULTS.font));
export const colourSafe = signal<boolean>(read('bolpen.colourSafe', ACCESS_DEFAULTS.colourSafe));
export const reduceMotion = signal<boolean>(read('bolpen.reduceMotion', ACCESS_DEFAULTS.reduceMotion));
export const readAloud = signal<boolean>(read('bolpen.readAloud', ACCESS_DEFAULTS.readAloud));
export const pictureDescriptions = signal<PictureDescriptions>(read('bolpen.pictures', ACCESS_DEFAULTS.pictureDescriptions));

/** The answer text size each text size starts at: 24 px, then 28 px, then 32 px (24 pt). */
export const ANSWER_PX: Record<TextSize, number> = { standard: 24, large: 28, larger: 32 };
export const ANSWER_MIN = 18;
export const ANSWER_MAX = 48;

effect(() => {
  const t = theme.value;
  const r = root();
  if (r) {
    if (t === 'auto') delete r.dataset.theme;
    else r.dataset.theme = t;
  }
  write('bolpen.theme', t);
});

effect(() => {
  root()?.style.setProperty('--answer-size', `${answerSize.value}px`);
  write('bolpen.answerSize', answerSize.value);
});

/** Sets a data attribute on the page, or removes it at the everyday value. */
function attr(name: string, value: string, everyday: string) {
  const r = root();
  if (!r) return;
  if (value === everyday) delete r.dataset[name];
  else r.dataset[name] = value;
}

effect(() => {
  attr('text', textSize.value, 'standard');
  write('bolpen.textSize', textSize.value);
});
effect(() => {
  attr('spacing', String(lineSpacing.value), '1');
  write('bolpen.lineSpacing', lineSpacing.value);
});
effect(() => {
  attr('font', font.value, 'standard');
  write('bolpen.font', font.value);
});
effect(() => {
  attr('colours', colourSafe.value ? 'safe' : '', '');
  write('bolpen.colourSafe', colourSafe.value);
});
effect(() => {
  attr('motion', reduceMotion.value ? 'reduce' : '', '');
  write('bolpen.reduceMotion', reduceMotion.value);
});
effect(() => write('bolpen.readAloud', readAloud.value));
effect(() => write('bolpen.pictures', pictureDescriptions.value));
effect(() => write('bolpen.speechRate', speechRate.value));
effect(() => write('bolpen.voice', voiceChoice.value));

/** Movement kept to a minimum: the student's setting, or the computer's. */
export function motionReduced(): boolean {
  return reduceMotion.value || (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);
}

/**
 * The colour of the "paper" in the light and high-contrast themes. Warm tints read fastest: in a
 * study of 341 readers, 89 with dyslexia, peach, orange and yellow beat white-ish and cool
 * backgrounds (Rello and Bigham, ASSETS 2017), and the British Dyslexia Association advises a
 * light background that is not white. Cream is the default; each reader can pick their own.
 */
export type Paper = PaperColour;
export const PAPER_NAME = PAPER_NAMES;
export const paper = signal<Paper>(read('bolpen.paper', ACCESS_DEFAULTS.paper));
const darkSystem = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null;
const systemDark = signal(!!darkSystem?.matches);
darkSystem?.addEventListener?.('change', (e) => (systemDark.value = e.matches));

/** The dark theme is showing (chosen, or automatic on a computer set to dark). */
export const isDark = () => theme.value === 'dark' || (theme.value === 'auto' && systemDark.value);

effect(() => {
  const r = root();
  // Tints apply to the light and high-contrast themes; dark keeps its own colours.
  if (r) {
    if (!isDark()) r.dataset.paper = paper.value;
    else delete r.dataset.paper;
  }
  write('bolpen.paper', paper.value);
});

export function cyclePaper() {
  const order: Paper[] = ['cream', 'peach', 'yellow', 'blue', 'white'];
  paper.value = order[(order.indexOf(paper.value) + 1) % order.length];
}

export function cycleTheme() {
  theme.value = THEMES[(THEMES.indexOf(theme.value) + 1) % THEMES.length];
}

/** Chooses a text size; the answer text starts at that size's own. */
export function setTextSize(t: TextSize) {
  textSize.value = t;
  answerSize.value = ANSWER_PX[t];
}

/** Bigger or smaller answer text, a few pixels at a time. */
export function nudgeAnswerSize(by: number) {
  answerSize.value = Math.max(ANSWER_MIN, Math.min(ANSWER_MAX, answerSize.value + by));
}

/** The settings in use now, as a full profile (for the record and the invigilator's board). */
export function currentAccess(): Required<AccessProfile> {
  return {
    theme: theme.value,
    paper: paper.value,
    textSize: textSize.value,
    lineSpacing: lineSpacing.value,
    font: font.value,
    colourSafe: colourSafe.value,
    reduceMotion: reduceMotion.value,
    readAloud: readAloud.value,
    pictureDescriptions: pictureDescriptions.value,
  };
}

/** Uses a whole profile at once; settings it leaves out go back to their everyday values. Returns what is now in use. */
export function applyAccess(profile: AccessProfile | undefined): Required<AccessProfile> {
  const p = mergeAccess(profile);
  theme.value = p.theme;
  paper.value = PAPERS.includes(p.paper) ? p.paper : ACCESS_DEFAULTS.paper;
  if (textSize.value !== p.textSize || answerSize.value < ANSWER_PX[p.textSize]) setTextSize(p.textSize);
  lineSpacing.value = p.lineSpacing;
  font.value = p.font;
  colourSafe.value = p.colourSafe;
  reduceMotion.value = p.reduceMotion;
  readAloud.value = p.readAloud;
  pictureDescriptions.value = p.pictureDescriptions;
  return currentAccess();
}

/** Changes some settings and keeps the rest. Returns what is now in use. */
export function changeAccess(change: AccessProfile | undefined): Required<AccessProfile> {
  return applyAccess({ ...currentAccess(), ...change });
}

/** Shape numbers ("line 1") on the live board, so the student can refer to them. "hide numbers" turns them off. */
export const showShapeNumbers = signal(true);
