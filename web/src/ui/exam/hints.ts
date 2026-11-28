import type { Mode } from '../../interpreter/types';

// Contextual "You can say..." suggestions: show options instead of making people remember them.
export const HINTS: Record<Mode | 'paused' | 'spelling' | 'confirm' | 'check', string[]> = {
  text: ['full stop', 'comma', 'new paragraph', 'delete last sentence', 'replace blue with violet', 'read my answer', 'next question', 'maths mode', 'help'],
  maths: ['x square plus 2 x minus 15 equals 0', 'under root ... end root', 'all over 2 a', 'next step', 'read equation', 'scratch that', 'text mode'],
  diagram: ['point A at C3', 'line from A to B', 'circle centre O radius 3', 'label A nucleus', 'draw axes', 'plot y equals x square minus 4', 'undo'],
  paused: ['start listening', 'suno'],
  spelling: ['P for Pune', 'H O T', 'end spell'],
  confirm: ['yes submit', 'no'],
  check: ['keep', 'replace with ...', 'spell', 'next word', 'stop checking'],
};

export function hintsFor(key: keyof typeof HINTS, tick: number, count = 4): string[] {
  const all = HINTS[key];
  if (all.length <= count) return all;
  const start = (tick * count) % all.length;
  return Array.from({ length: count }, (_, i) => all[(start + i) % all.length]);
}
