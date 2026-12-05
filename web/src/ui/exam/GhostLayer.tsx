import { gridSize, Scene, SceneItem } from '@shared/scene';

// While a diagram command is still being said, the shapes it would add are drawn as a dashed
// "ghost" over the board, in the board's own coordinates. Nothing is added to the answer until
// the speech engine confirms the words. A plain SVG overlay is used instead of redrawing the
// JSXGraph board, so the live preview never makes the board flicker.

/** The board's visible area, the same box JSXGraph is given in DiagramView. */
export function boardBox(scene: Scene): { x0: number; y0: number; x1: number; y1: number } {
  const f = scene.frame;
  if (f.kind === 'grid') {
    const { cols, rows } = gridSize(f);
    return { x0: 0, y0: 0, x1: cols + 1, y1: rows + 1 };
  }
  return { x0: f.xmin - 0.6, y0: f.ymin - 0.6, x1: f.xmax + 0.6, y1: f.ymax + 0.6 };
}

const rad = (d: number) => (d * Math.PI) / 180;

/** SVG elements for the ghost of each item in `ids`; items it cannot preview are skipped. */
export function ghostShapes(scene: Scene, ids: string[]): preact.JSX.Element[] {
  const { x0, y1 } = boardBox(scene);
  const X = (x: number) => x - x0;
  const Y = (y: number) => y1 - y;
  const point = (name: string) => scene.items.find((i): i is Extract<SceneItem, { kind: 'point' }> => i.kind === 'point' && i.name === name);
  const want = new Set(ids);
  const out: preact.JSX.Element[] = [];
  for (const it of scene.items) {
    if (!want.has(it.id)) continue;
    const key = it.id;
    switch (it.kind) {
      case 'point':
        if (!it.hidden) out.push(<circle key={key} class="dot" cx={X(it.x)} cy={Y(it.y)} r={0.14} />);
        break;
      case 'segment': {
        const a = point(it.from);
        const b = point(it.to);
        if (a && b) out.push(<line key={key} x1={X(a.x)} y1={Y(a.y)} x2={X(b.x)} y2={Y(b.y)} />);
        break;
      }
      case 'circle': {
        const c = point(it.center);
        if (c) out.push(<circle key={key} cx={X(c.x)} cy={Y(c.y)} r={it.radius} />);
        break;
      }
      case 'ellipse': {
        const c = point(it.center);
        if (c) out.push(<ellipse key={key} cx={X(c.x)} cy={Y(c.y)} rx={it.rx} ry={it.ry} />);
        break;
      }
      case 'arc': {
        const c = point(it.center);
        if (!c) break;
        const sweep = (((it.end - it.start) % 360) + 360) % 360 || 360;
        const sx = c.x + it.radius * Math.cos(rad(it.start));
        const sy = c.y + it.radius * Math.sin(rad(it.start));
        const ex = c.x + it.radius * Math.cos(rad(it.end));
        const ey = c.y + it.radius * Math.sin(rad(it.end));
        // Anticlockwise in the drawing is anticlockwise on screen too, which SVG calls sweep 0.
        out.push(<path key={key} d={`M ${X(sx)} ${Y(sy)} A ${it.radius} ${it.radius} 0 ${sweep > 180 ? 1 : 0} 0 ${X(ex)} ${Y(ey)}${it.semicircle ? ' Z' : ''}`} />);
        break;
      }
      case 'polygon': {
        if (it.bare) break;
        const pts = it.vertices.map(point);
        if (pts.every(Boolean)) out.push(<polygon key={key} points={pts.map((p) => `${X(p!.x)},${Y(p!.y)}`).join(' ')} />);
        break;
      }
      case 'symbol': {
        const w = it.vertical ? 0.6 : 1.2;
        const h = it.vertical ? 1.2 : 0.6;
        out.push(<rect key={key} x={X(it.x) - w / 2} y={Y(it.y) - h / 2} width={w} height={h} rx={0.12} />);
        break;
      }
      case 'label':
        out.push(
          <text key={key} x={X(it.x)} y={Y(it.y)} text-anchor={it.align === 'right' ? 'end' : it.align === 'left' ? 'start' : 'middle'} dominant-baseline="middle">
            {it.text}
          </text>,
        );
        break;
      default:
        // Angles, plots and flowcharts appear when the words are confirmed.
        break;
    }
  }
  return out;
}

export function GhostLayer({ scene, ids }: { scene: Scene; ids: string[] }) {
  const shapes = ghostShapes(scene, ids);
  if (!shapes.length) return null;
  const { x0, y0, x1, y1 } = boardBox(scene);
  return (
    <svg
      class="ghost-layer"
      viewBox={`0 0 ${x1 - x0} ${y1 - y0}`}
      preserveAspectRatio={scene.frame.kind === 'grid' ? 'xMidYMid meet' : 'none'}
      aria-hidden="true"
      data-testid="ghost"
    >
      {shapes}
    </svg>
  );
}
