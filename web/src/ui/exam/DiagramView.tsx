import type { DiagramBlock } from '@shared/answers';

// Diagram rendering (filled in by phase 4).
export function DiagramView({ block }: { block: DiagramBlock; live?: boolean; onPlay?: (ids: string[]) => void }) {
  return <div class="small muted">Diagram with {block.scene.items.length} items</div>;
}
