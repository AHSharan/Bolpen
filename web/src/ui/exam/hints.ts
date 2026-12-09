import type { Mode } from '../../interpreter/types';

// Contextual "You can say..." suggestions: show options instead of making people remember them.
export const HINTS: Record<Mode | 'mcq' | 'msq' | 'nat' | 'paused' | 'spelling' | 'confirm' | 'check' | 'choose' | 'x_or_one' | 'selected', string[]> = {
  mcq: ['option B', 'the answer is C', 'save and next', 'mark for review and next', 'clear response', 'how many are left', 'read the question'],
  msq: ['options A and C', 'add B', 'remove A', 'save and next', 'mark for review and next', 'clear response', 'how many are left'],
  nat: ['2.5', 'minus 3 point 7 5', 'backspace', 'save and next', 'mark for review and next', 'clear response', 'how many are left'],
  text: ['full stop', 'move after blue', 'delete the word before', 'lambda to the power 4', 'select planet', 'correct Rayleigh', 'go to the end', 'delete planet', 'read sentence 2', 'change blue to violet', 'next question', 'help'],
  maths: ['x square plus 2 x minus 15 equals 0', 'by Pythagoras theorem comma …', 'under root ... end root', 'all over 2 a', 'next step', 'read equation', 'scratch that', 'text mode'],
  diagram: ['point A at C3', 'line from A to B', 'circle centre E5 radius 3', 'oval from B3 to H7', 'label line 1 as mirror', 'label it nucleus', 'grid 15 by 15', 'describe the diagram', 'draw axes', 'undo'],
  paused: ['start listening', 'suno'],
  spelling: ['P for Pune', 'H O T', 'end spell'],
  confirm: ['yes submit', 'no'],
  check: ['keep', 'replace with ...', 'spell', 'next word', 'stop checking'],
  choose: ['1', '2', 'the second one', 'cancel'],
  x_or_one: ['x', 'one', 'एक्स', 'एक'],
  selected: ['delete that', 'replace that with …', 'correct that', 'unselect'],
};

export function hintsFor(key: keyof typeof HINTS, tick: number, count = 4): string[] {
  const all = HINTS[key];
  if (all.length <= count) return all;
  const start = (tick * count) % all.length;
  return Array.from({ length: count }, (_, i) => all[(start + i) % all.length]);
}
