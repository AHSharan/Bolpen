import type { Answer } from '@shared/answers';
import type { Question } from '@shared/paper';
import { diagramBlock } from '../../state/editor';
import { DiagramView } from './DiagramView';

// The diagram canvas in diagram mode, a thumbnail otherwise.
export function DiagramPanel({ answer, live }: { question: Question; answer: Answer; live: boolean }) {
  const block = diagramBlock(answer);
  if (!block) return live ? <p class="placeholder">Diagram mode. Say "point A at C3" or "draw axes".</p> : null;
  return <DiagramView block={block} live={live} />;
}
