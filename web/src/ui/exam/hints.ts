import type { Mode } from '../../interpreter/types';

// Contextual "You can say..." suggestions: show options instead of making people remember them.
export const HINTS: Record<Mode | 'paused' | 'spelling' | 'confirm' | 'check' | 'choose' | 'selected', string[]> = {
  text: ['full stop', 'move after blue', 'insert in the air after scatters', 'select planet', 'correct Rayleigh', 'go to the end', 'delete planet', 'read sentence 2', 'replace blue with violet', 'next question', 'help'],
  maths: ['x square plus 2 x minus 15 equals 0', 'under root ... end root', 'all over 2 a', 'next step', 'read equation', 'scratch that', 'text mode'],
  diagram: ['point A at C3', 'line from A to B', 'circle centre O radius 3', 'label A nucleus', 'draw axes', 'plot y equals x square minus 4', 'undo'],
  paused: ['start listening', 'suno'],
  spelling: ['P for Pune', 'H O T', 'end spell'],
  confirm: ['yes submit', 'no'],
  check: ['keep', 'replace with ...', 'spell', 'next word', 'stop checking'],
  choose: ['1', '2', 'the second one', 'cancel'],
  selected: ['delete that', 'replace that with …', 'correct that', 'unselect'],
};

export function hintsFor(key: keyof typeof HINTS, tick: number, count = 4): string[] {
  const all = HINTS[key];
  if (all.length <= count) return all;
  const start = (tick * count) % all.length;
  return Array.from({ length: count }, (_, i) => all[(start + i) % all.length]);
}
