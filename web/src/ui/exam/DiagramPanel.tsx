import type { Answer, DiagramBlock } from '@shared/answers';
import type { Question } from '@shared/paper';
import { emptyScene } from '@shared/scene';
import { diagramBlock } from '../../state/editor';
import { DiagramView } from './DiagramView';

// The diagram canvas in diagram mode (with the grid), a small thumbnail otherwise.
export function DiagramPanel({ question, answer, live }: { question: Question; answer: Answer; live: boolean }) {
  const block: DiagramBlock = diagramBlock(answer) ?? { kind: 'diagram', id: 'empty', scene: emptyScene(question.outline), steps: [] };
  if (!live) {
    if (!diagramBlock(answer)) return null;
    return (
      <div class="board-thumb" title="Your diagram. Say 'diagram mode' to keep drawing.">
        <DiagramView block={block} />
      </div>
    );
  }
  return <DiagramView block={block} live />;
}
