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
export const answerSize = signal<number>(read('bolpen.answerSize', 23));
export const speechRate = signal<number>(read('bolpen.speechRate', 1));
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

export function cycleTheme() {
  const order: Theme[] = ['auto', 'light', 'dark', 'contrast'];
  theme.value = order[(order.indexOf(theme.value) + 1) % order.length];
}

/** Shape numbers ("line 1") on the live board, so the student can refer to them. "hide numbers" turns them off. */
export const showShapeNumbers = signal(true);
