import type { Question } from '@shared/paper';
import type { Utterance } from '../speech/types';
import { showChip } from './exam';

// Maths mode handlers (filled in by phase 3).
export const mathHandlers = {
  async content(_q: Question, words: string, _u: Utterance, _explanation: string) {
    showChip(`Heard "${words}" → maths mode is coming in the next build`, 'hint');
  },
  async read(_q: Question, _u: Utterance, _e: string) {
    showChip('There is no equation yet.', 'hint');
  },
  async deleteLine(_q: Question, _u: Utterance, _e: string) {
    showChip('There is no equation yet.', 'hint');
  },
  async deleteTerm(_q: Question, _u: Utterance, _e: string) {
    showChip('There is no equation yet.', 'hint');
  },
  async nextStep(_q: Question, _u: Utterance, _e: string) {
    showChip('There is no equation yet.', 'hint');
  },
};
