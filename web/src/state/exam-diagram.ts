import type { Question } from '@shared/paper';
import type { DiagramOp } from '../interpreter/diagram/ops';
import type { Utterance } from '../speech/types';
import { showChip } from './exam';

// Diagram mode handlers (filled in by phase 4).
export const diagramHandlers = {
  async op(_q: Question, _op: DiagramOp, _u: Utterance, explanation: string) {
    showChip(explanation, 'hint');
  },
  async clear(_q: Question, _u: Utterance) {
    showChip('The diagram is empty.', 'hint');
  },
  onUndoRedo(_qid: string) {},
};
