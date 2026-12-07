import { effect, signal } from '@preact/signals';

// Per-browser display preferences. Safe to lose; nothing important lives here.
type Theme = 'auto' | 'light' | 'dark' | 'contrast';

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

export const theme = signal<Theme>(read('bolpen.theme', 'auto'));
export const answerSize = signal<number>(read('bolpen.answerSize', 24));
export const speechRate = signal<number>(read('bolpen.speechRate', 1));
/** The reading voice the student chose for each language (by name); unset means the most natural one. */
export const voiceChoice = signal<Record<string, string>>(read('bolpen.voice', {}));
export const focusMode = signal<boolean>(false);

effect(() => {
  const t = theme.value;
  if (t === 'auto') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = t;
  write('bolpen.theme', t);
});

effect(() => {
  document.documentElement.style.setProperty('--answer-size', `${answerSize.value}px`);
  write('bolpen.answerSize', answerSize.value);
});

effect(() => write('bolpen.speechRate', speechRate.value));
effect(() => write('bolpen.voice', voiceChoice.value));

/**
 * The colour of the "paper" in the light theme. Warm tints read fastest: in a study of 341
 * readers, 89 with dyslexia, peach, orange and yellow beat white-ish and cool backgrounds
 * (Rello and Bigham, ASSETS 2017), and the British Dyslexia Association advises a light
 * background that is not white. Cream is the default; each reader can pick their own.
 */
export type Paper = 'cream' | 'peach' | 'yellow' | 'white';
export const PAPER_NAME: Record<Paper, string> = { cream: 'Cream', peach: 'Peach', yellow: 'Yellow', white: 'White' };
export const paper = signal<Paper>(read('bolpen.paper', 'cream'));
const darkSystem = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null;
const systemDark = signal(!!darkSystem?.matches);
darkSystem?.addEventListener?.('change', (e) => (systemDark.value = e.matches));

effect(() => {
  const t = theme.value;
  const light = t === 'light' || (t === 'auto' && !systemDark.value);
  // Tints apply to the light theme only; dark and high contrast keep their own colours.
  if (light) document.documentElement.dataset.paper = paper.value;
  else delete document.documentElement.dataset.paper;
  write('bolpen.paper', paper.value);
});

export function cyclePaper() {
  const order: Paper[] = ['cream', 'peach', 'yellow', 'white'];
  paper.value = order[(order.indexOf(paper.value) + 1) % order.length];
}

export function cycleTheme() {
  const order: Theme[] = ['auto', 'light', 'dark', 'contrast'];
  theme.value = order[(order.indexOf(theme.value) + 1) % order.length];
}

/** Shape numbers ("line 1") on the live board, so the student can refer to them. "hide numbers" turns them off. */
export const showShapeNumbers = signal(true);
