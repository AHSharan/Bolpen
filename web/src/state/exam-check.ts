import { signal } from '@preact/signals';
import type { Utterance } from '../speech/types';
import { showChip } from './exam';

// "Check words" flow (filled in by phase 7).
export const checkWords = {
  active: signal(false),
  async start(_u?: Utterance) {
    showChip('Checking words is coming in a later build.', 'hint');
  },
  async handle(_u: Utterance) {},
  async spelled(_word: string, _u: Utterance) {},
};
