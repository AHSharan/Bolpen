import { emptyScene, Scene } from '@shared/scene';
import type { Question } from '@shared/paper';
import type { DiagramOp } from '../interpreter/diagram/ops';
import { applyOp, toFlowArrow } from '../interpreter/diagram/scene-ops';
import { earcon } from '../speech/earcons';
import type { Utterance } from '../speech/types';
import { diagramBlock, setScene } from './editor';
import { log, session, setAnswer, showChip } from './exam';

/**
 * The shapes a diagram command still being said would add or change, for the live ghost.
 * Pure: the answer is not touched. Null when the command would not draw anything yet.
 */
export function previewDiagram(q: Question, op: DiagramOp): { scene: Scene; ids: string[] } | null {
  const a = session.value?.answers[q.id];
  if (!a) return null;
  const scene = diagramBlock(a)?.scene ?? emptyScene(q.outline);
  const r = applyOp(scene, toFlowArrow(scene, op));
  if (!r.ok) return null;
  const before = new Map(scene.items.map((i) => [i.id, JSON.stringify(i)]));
  const ids = r.scene.items.filter((i) => before.get(i.id) !== JSON.stringify(i)).map((i) => i.id);
  return ids.length ? { scene: r.scene, ids } : null;
}

// Diagram mode: every command is applied to the scene graph, explained and logged.
export const diagramHandlers = {
  async op(q: Question, op: DiagramOp, u: Utterance, explanation: string) {
    const a = session.value!.answers[q.id];
    const scene = diagramBlock(a)?.scene ?? emptyScene(q.outline);
    const actual = toFlowArrow(scene, op);
    const r = applyOp(scene, actual);
    if (!r.ok) {
      await log({ type: 'diagram_op', questionId: q.id, utteranceId: u.id, data: { op: actual, ok: false, error: r.error } });
      earcon('error');
      showChip(`Heard "${u.transcript}" → ${r.error} Nothing was drawn.`, 'hint');
      return;
    }
    const text = actual.op === 'flow_arrow' ? `Heard "${u.transcript}" → drew a flowchart arrow from ${actual.from} to ${actual.to}` : explanation;
    const full = r.note ? `${text} (${r.note})` : text;
    setAnswer(q.id, setScene(a, r.scene, { utteranceId: u.id, explanation: full }), 'content');
    await log({ type: 'diagram_op', questionId: q.id, utteranceId: u.id, data: { op: actual, ok: true, items: r.scene.items.length } });
    earcon('recognised');
    showChip(full, 'ok', true);
  },

  async clear(q: Question, u: Utterance) {
    const a = session.value!.answers[q.id];
    if (!diagramBlock(a)) return showChip('The diagram is already empty.', 'hint');
    setAnswer(q.id, setScene(a, emptyScene(q.outline), { utteranceId: u.id, explanation: 'Cleared the diagram' }));
    await log({ type: 'diagram_op', questionId: q.id, utteranceId: u.id, data: { op: { op: 'clear' }, ok: true, items: 0 } });
    showChip('Cleared the diagram. Say "undo" to bring it back.', 'ok', true);
  },

  onUndoRedo(_qid: string) {
    /* the board re-renders from the answer, so nothing else to do */
  },
};
