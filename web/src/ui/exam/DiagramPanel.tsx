import type { Answer, DiagramBlock } from '@shared/answers';
import type { Question } from '@shared/paper';
import { emptyScene, gridSize, Scene } from '@shared/scene';
import { describeScene } from '../../interpreter/diagram/scene-ops';
import { COLS } from '../../interpreter/diagram/grid';
import { speak } from '../../speech/speaker';
import { diagramBlock } from '../../state/editor';
import { showShapeNumbers } from '../../state/prefs';
import { Icon } from '../components/Icon';
import { DiagramView } from './DiagramView';

// The diagram canvas in diagram mode (with the grid), a small thumbnail otherwise.
export function DiagramPanel({ question, answer, live, ghost }: { question: Question; answer: Answer; live: boolean; ghost?: { scene: Scene; ids: string[] } | null }) {
  const block: DiagramBlock = diagramBlock(answer) ?? { kind: 'diagram', id: 'empty', scene: emptyScene(question.outline), steps: [] };
  if (!live) {
    if (!diagramBlock(answer)) return null;
    return (
      <div class="board-thumb" title="Your diagram. Say 'diagram mode' to keep drawing.">
        <DiagramView block={block} />
      </div>
    );
  }
  const f = block.scene.frame;
  const { cols, rows } = gridSize(f);
  return (
    <div class="board-panel">
      <div class="board-tools no-print">
        <span class="board-meta" title='1 square = 1 cm. Say "grid 15 by 15" for a bigger grid.'>
          {f.kind === 'grid' ? `Grid A–${COLS[cols - 1]} × 1–${rows}${f.hidden ? ' (hidden)' : ''}` : `Axes: x ${f.xmin} to ${f.xmax}, y ${f.ymin} to ${f.ymax}`}
        </span>
        <span class="spacer" />
        <button
          class="tool-btn"
          aria-pressed={showShapeNumbers.value}
          onClick={() => (showShapeNumbers.value = !showShapeNumbers.value)}
          title='Shape numbers let you say "label line 1 as mirror". Say "hide numbers" or "show numbers".'
          data-testid="toggle-numbers"
        >
          {showShapeNumbers.value ? 'Numbers on' : 'Numbers off'}
        </button>
        <button
          class="tool-btn"
          onClick={() => speak(block.scene.items.length ? describeScene(block.scene) : 'Nothing is drawn yet.', 'en')}
          title='Read the drawing aloud. Or say "describe the diagram".'
          data-testid="read-diagram"
        >
          <Icon name="speaker" /> Read aloud
        </button>
      </div>
      <DiagramView block={block} live ghost={ghost} />
    </div>
  );
}
