import { describe, expect, it } from 'vitest';
import { emptyScene, Scene } from '../shared/scene';
import { parseDiagramCommand } from '../web/src/interpreter/diagram/parser';
import { applyOp } from '../web/src/interpreter/diagram/scene-ops';
import { boardBox, ghostShapes } from '../web/src/ui/exam/GhostLayer';

/** Applies spoken diagram commands to a scene, as the exam does. */
function draw(scene: Scene, ...said: string[]): Scene {
  let s = scene;
  for (const words of said) {
    const p = parseDiagramCommand(words);
    if (!('op' in p) || !p.op) throw new Error(`not a diagram command: ${words}`);
    const r = applyOp(s, p.op);
    if (!r.ok) throw new Error(r.error);
    s = r.scene;
  }
  return s;
}

/** The ids a command adds or changes, as the live preview computes them. */
function added(before: Scene, after: Scene): string[] {
  const old = new Map(before.items.map((i) => [i.id, JSON.stringify(i)]));
  return after.items.filter((i) => old.get(i.id) !== JSON.stringify(i)).map((i) => i.id);
}

describe('the live diagram ghost', () => {
  it('uses the same box as the board: the grid with a margin of one square', () => {
    expect(boardBox(emptyScene())).toEqual({ x0: 0, y0: 0, x1: 11, y1: 11 });
  });

  it('draws only the shapes the command adds, in board coordinates with y pointing down', () => {
    const before = draw(emptyScene(), 'point A at B2');
    const after = draw(before, 'circle centre E5 radius 3');
    const shapes = ghostShapes(after, added(before, after));
    const circle = shapes.find((e) => e.type === 'circle' && (e.props as any).r === 3);
    expect(circle).toBeTruthy();
    // E5 is x 5, y 5 on a 10 × 10 grid; the board box is 11 high, so y 5 is 6 from the top.
    expect((circle!.props as any).cx).toBe(5);
    expect((circle!.props as any).cy).toBe(6);
    // Point A was already there: it is not part of the ghost.
    expect(shapes.some((e) => (e.props as any).cx === 2 && (e.props as any).cy === 9)).toBe(false);
  });

  it('draws a line between its two ends', () => {
    const before = emptyScene();
    const after = draw(before, 'line from B2 to F6');
    const line = ghostShapes(after, added(before, after)).find((e) => e.type === 'line');
    expect(line?.props).toMatchObject({ x1: 2, y1: 9, x2: 6, y2: 5 });
  });

  it('draws nothing for items it cannot preview', () => {
    expect(ghostShapes(emptyScene(), ['missing'])).toEqual([]);
  });
});
