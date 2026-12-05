import { useEffect, useRef, useState } from 'preact/hooks';
import type { DiagramBlock } from '@shared/answers';
import { gridSize, Scene, SceneItem, shapeTag, shapeWord } from '@shared/scene';
import { COLS } from '../../interpreter/diagram/grid';
import { describeScene } from '../../interpreter/diagram/scene-ops';
import { drawSymbol } from './symbols';
import { GhostLayer } from './GhostLayer';
import { OUTLINES } from './outlines';
import { showShapeNumbers } from '../../state/prefs';

// Renders the scene graph with JSXGraph (loaded on demand). The scene is the single
// source of truth: the board is rebuilt from it after every command.

const INK = '#17191c';
const FAINT = '#e3e0d6';
const GRID_TEXT = '#6e747b';
const ACCENT = '#0e6e6b';

let libs: Promise<{ JXG: any; math: any }> | null = null;
function loadLibs() {
  libs ??= Promise.all([import('jsxgraph'), import('mathjs')]).then(([j, m]) => ({ JXG: (j as any).default ?? j, math: m }));
  return libs;
}

let boardSeq = 0;

export function DiagramView({
  block,
  live = false,
  onPlay,
  ghost,
}: {
  block: DiagramBlock;
  live?: boolean;
  onPlay?: (ids: string[]) => void;
  /** Shapes a command still being said would add (exam screen only). */
  ghost?: { scene: Scene; ids: string[] } | null;
}) {
  const scene = block.scene;
  const hasFlow = scene.items.some((i) => i.kind === 'fnode');
  const hasGeometry = scene.items.some((i) => i.kind !== 'fnode' && i.kind !== 'fedge') || scene.frame.kind === 'axes' || !!scene.outline || live;
  return (
    <div class="diagram-wrap" data-testid="diagram">
      {hasGeometry && <Board scene={scene} live={live} ghost={live ? ghost : null} />}
      {hasFlow && <Flowchart scene={scene} />}
      {onPlay && block.steps.length > 0 && (
        <ol class="small" style={{ margin: '4px 0 0', paddingLeft: '20px' }}>
          {block.steps.map((st, i) => (
            <li key={i}>
              <span class="sentence playable" role="button" tabIndex={0} onClick={() => onPlay([st.utteranceId])} title="Play the student saying this">
                {st.explanation.replace(/^Heard "/, '"')}
              </span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

function Board({ scene, live, ghost }: { scene: Scene; live: boolean; ghost?: { scene: Scene; ids: string[] } | null }) {
  const ref = useRef<HTMLDivElement>(null);
  const seen = useRef<Set<string>>(new Set());
  const [id] = useState(() => `jxg-board-${++boardSeq}`);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let board: any = null;
    let cancelled = false;
    loadLibs()
      .then(({ JXG, math }) => {
        if (cancelled || !ref.current) return;
        board = render(JXG, math, id, scene, live ? seen.current : null);
        seen.current = new Set(scene.items.map((i) => i.id));
      })
      .catch((e) => setError(String(e?.message ?? e)));
    return () => {
      cancelled = true;
      const b = board;
      if (b)
        loadLibs().then(({ JXG }) => {
          try {
            JXG.JSXGraph.freeBoard(b);
          } catch {
            /* already freed */
          }
        });
    };
  }, [JSON.stringify(scene), live, live && showShapeNumbers.value]);

  const { cols, rows } = gridSize(scene.frame);
  const ratio = scene.frame.kind === 'grid' ? `${cols + 1} / ${rows + 1}` : undefined;
  const board = (
    <div
      id={id}
      ref={ref}
      class="board jxgbox"
      style={{ ...(live ? {} : { maxWidth: '420px' }), ...(ratio ? { aspectRatio: ratio } : {}) }}
      aria-label={describeScene(scene)}
      role="img"
      data-testid="board"
    />
  );
  return (
    <>
      {live ? (
        // On the exam screen the board sits in a positioned box, so the live ghost can lie over it.
        <div class="board-wrap" style={ratio ? { aspectRatio: ratio } : undefined}>
          {board}
          {ghost && <GhostLayer scene={ghost.scene} ids={ghost.ids} />}
        </div>
      ) : (
        board
      )}
      {error && <p class="notice error small">The diagram could not be drawn: {error}</p>}
    </>
  );
}

function render(JXG: any, math: any, id: string, scene: Scene, seen: Set<string> | null): any {
  const f = scene.frame;
  const { cols, rows } = gridSize(f);
  const bbox = f.kind === 'grid' ? [0, rows + 1, cols + 1, 0] : [f.xmin - 0.6, f.ymax + 0.6, f.xmax + 0.6, f.ymin - 0.6];
  const board = JXG.JSXGraph.initBoard(id, {
    boundingbox: bbox,
    keepaspectratio: f.kind === 'grid',
    axis: false,
    grid: false,
    showNavigation: false,
    showCopyright: false,
    pan: { enabled: false },
    zoom: { enabled: false, wheel: false },
    renderer: 'svg',
    defaultAxes: {},
  });
  board.suspendUpdate();
  const fixed = { fixed: true, highlight: false };
  const created: { item: SceneItem; els: any[] }[] = [];

  if (scene.outline && OUTLINES[scene.outline]) {
    board.create('image', [OUTLINES[scene.outline], [1, 1], [9, 9]], { ...fixed, opacity: 0.85 });
  }

  if (f.kind === 'grid') {
    const small = Math.max(cols, rows) > 12 ? 10 : 12;
    if (!f.hidden) {
      for (let k = 1; k <= cols; k++) {
        board.create('segment', [[k, 0.6], [k, rows + 0.4]], { ...fixed, strokeColor: FAINT, strokeWidth: 1, point1: { visible: false }, point2: { visible: false } });
        board.create('text', [k, 0.25, COLS[k - 1]], { ...fixed, anchorX: 'middle', fontSize: small, strokeColor: GRID_TEXT });
      }
      for (let k = 1; k <= rows; k++) {
        board.create('segment', [[0.6, k], [cols + 0.4, k]], { ...fixed, strokeColor: FAINT, strokeWidth: 1, point1: { visible: false }, point2: { visible: false } });
        board.create('text', [0.2, k, String(k)], { ...fixed, anchorY: 'middle', fontSize: small, strokeColor: GRID_TEXT });
      }
    }
  } else {
    board.create('axis', [[0, 0], [1, 0]], { ticks: { insertTicks: false, ticksDistance: 1, minorTicks: 0, label: { fontSize: 11 } }, strokeColor: INK, highlight: false, name: 'x', withLabel: true, label: { position: 'rt', offset: [-12, 12] } });
    board.create('axis', [[0, 0], [0, 1]], { ticks: { insertTicks: false, ticksDistance: Math.max(1, Math.round((f.ymax - f.ymin) / 10)), minorTicks: 0, label: { fontSize: 11 } }, strokeColor: INK, highlight: false, name: 'y', withLabel: true, label: { position: 'rt', offset: [8, -8] } });
    for (let x = Math.ceil(f.xmin); x <= f.xmax; x++)
      board.create('segment', [[x, f.ymin], [x, f.ymax]], { ...fixed, strokeColor: '#efede6', strokeWidth: 1, point1: { visible: false }, point2: { visible: false } });
  }

  const points = new Map<string, any>();
  for (const it of scene.items) {
    if (it.kind !== 'point') continue;
    const p = board.create('point', [it.x, it.y], {
      ...fixed,
      name: it.hidden || it.name.startsWith('_') ? '' : it.name,
      visible: !it.hidden,
      size: 3,
      strokeColor: INK,
      fillColor: INK,
      label: { offset: [7, 9], fontSize: 15, strokeColor: INK },
    });
    points.set(it.name, p);
    created.push({ item: it, els: [p] });
  }
  const P = (n: string) => points.get(n);

  for (const it of scene.items) {
    const els: any[] = [];
    switch (it.kind) {
      case 'segment': {
        const a = P(it.from);
        const b = P(it.to);
        if (!a || !b) break;
        const common = { ...fixed, withLabel: !!it.label, name: it.label ?? '', label: { fontSize: 14, strokeColor: INK, offset: [6, 6] } };
        if (it.style === 'arrow') els.push(board.create('arrow', [a, b], { ...common, strokeColor: INK, strokeWidth: 2 }));
        else if (it.style === 'construction') els.push(board.create('segment', [a, b], { ...common, strokeColor: '#9a98a6', strokeWidth: 1.2, dash: 2 }));
        else if (it.style === 'wire') els.push(board.create('segment', [a, b], { ...common, strokeColor: INK, strokeWidth: 2.5 }));
        else if (it.style === 'dashed') els.push(board.create('segment', [a, b], { ...common, strokeColor: INK, strokeWidth: 2, dash: 3 }));
        else els.push(board.create('segment', [a, b], { ...common, strokeColor: INK, strokeWidth: 2 }));
        if (it.style === 'ray') {
          // Examiners require a direction arrow on every ray: put one at the middle.
          const mid = [(a.X() + b.X()) / 2, (a.Y() + b.Y()) / 2];
          els.push(board.create('arrow', [[a.X(), a.Y()], mid], { ...fixed, strokeColor: INK, strokeWidth: 2, lastArrow: { type: 2, size: 7 }, point1: { visible: false }, point2: { visible: false } }));
        }
        break;
      }
      case 'circle': {
        const c = P(it.center);
        if (c) els.push(board.create('circle', [c, it.radius], { ...fixed, strokeColor: INK, strokeWidth: 2 }));
        break;
      }
      case 'ellipse': {
        const c = P(it.center);
        if (c) {
          const [cx, cy, rx, ry] = [c.X(), c.Y(), it.rx, it.ry];
          els.push(board.create('curve', [(t: number) => cx + rx * Math.cos(t), (t: number) => cy + ry * Math.sin(t), 0, 2 * Math.PI], { ...fixed, strokeColor: INK, strokeWidth: 2, numberPointsHigh: 400 }));
        }
        break;
      }
      case 'arc': {
        const c = P(it.center);
        if (c) {
          const [cx, cy, r] = [c.X(), c.Y(), it.radius];
          const a0 = (it.start * Math.PI) / 180;
          const a1 = (it.end * Math.PI) / 180;
          els.push(board.create('curve', [(t: number) => cx + r * Math.cos(t), (t: number) => cy + r * Math.sin(t), Math.min(a0, a1), Math.max(a0, a1)], { ...fixed, strokeColor: INK, strokeWidth: 2 }));
          if (it.semicircle)
            els.push(
              board.create('segment', [[cx + r * Math.cos(a0), cy + r * Math.sin(a0)], [cx + r * Math.cos(a1), cy + r * Math.sin(a1)]], { ...fixed, strokeColor: INK, strokeWidth: 2, point1: { visible: false }, point2: { visible: false } }),
            );
        }
        break;
      }
      case 'polygon': {
        const vs = it.vertices.map(P).filter(Boolean);
        if (it.bare) break;
        if (vs.length >= 3) els.push(board.create('polygon', vs, { ...fixed, fillOpacity: 0, borders: { strokeColor: INK, strokeWidth: 2, ...fixed }, vertices: { visible: false } }));
        break;
      }
      case 'angle': {
        const [a, b, c] = [P(it.a), P(it.b), P(it.c)];
        if (a && b && c)
          els.push(
            board.create('nonreflexangle', [a, b, c], { ...fixed, radius: 0.8, name: `${it.degrees}°`, withLabel: true, fillColor: ACCENT, fillOpacity: 0.12, strokeColor: ACCENT, label: { fontSize: 13, strokeColor: ACCENT } }),
          );
        break;
      }
      case 'label': {
        if (it.target) {
          els.push(board.create('segment', [[it.target.x, it.target.y], [it.x, it.y]], { ...fixed, strokeColor: INK, strokeWidth: 1, point1: { visible: false }, point2: { visible: false } }));
          els.push(board.create('point', [it.target.x, it.target.y], { ...fixed, size: 2, name: '', strokeColor: INK, fillColor: INK }));
        }
        const ax = it.align === 'right' ? 'right' : it.align === 'center' ? 'middle' : 'left';
        const ay = it.valign === 'top' ? 'top' : it.valign === 'bottom' ? 'bottom' : 'middle';
        // Older labels (with a leader line) sat a little to the side of their anchor.
        const x = it.target ? (it.align === 'right' ? it.x - 0.1 : it.x + 0.1) : it.x;
        els.push(board.create('text', [x, it.y, it.text], { ...fixed, fontSize: 15, strokeColor: INK, anchorY: ay, anchorX: ax, cssClass: 'board-label', highlightCssClass: 'board-label' }));
        break;
      }
      case 'plot': {
        try {
          const compiled = math.compile(it.expr);
          const fn = (x: number) => {
            try {
              const v = compiled.evaluate({ x, e: Math.E, pi: Math.PI });
              return typeof v === 'number' ? v : NaN;
            } catch {
              return NaN;
            }
          };
          els.push(board.create('functiongraph', [fn, it.xmin, it.xmax], { ...fixed, strokeColor: ACCENT, strokeWidth: 2.5 }));
        } catch {
          /* the parser already validated it */
        }
        break;
      }
      case 'symbol':
        els.push(...drawSymbol(board, it));
        break;
    }
    if (els.length) created.push({ item: it, els });
  }
  if (seen && showShapeNumbers.value) drawTags(board, scene, P);
  board.unsuspendUpdate();

  // New strokes draw in (CSS respects prefers-reduced-motion).
  if (seen) {
    for (const { item, els } of created) {
      if (seen.has(item.id)) continue;
      for (const el of els) {
        const node: SVGElement | undefined = el?.rendNode;
        // pathLength normalises every stroke to 100, so no measuring is needed. Dashed guides keep their dashes.
        if (!node || !/^(line|path|polyline|polygon|ellipse|circle)$/.test(node.tagName) || node.getAttribute('stroke-dasharray')) continue;
        node.setAttribute('pathLength', '100');
        node.classList.add('draw-in');
        node.addEventListener(
          'animationend',
          () => {
            node.classList.remove('draw-in');
            node.removeAttribute('pathLength');
          },
          { once: true },
        );
      }
    }
  }
  return board;
}

/** Small numbered tags ("line 1", "circle 2") next to each shape while drawing. Never on the answer sheet. */
function drawTags(board: any, scene: Scene, P: (n: string) => any) {
  const count = (w: string) => scene.items.filter((i) => shapeWord(i) === w).length;
  const style = { fixed: true, highlight: false, fontSize: 11, strokeColor: ACCENT, cssClass: 'shape-tag', highlightCssClass: 'shape-tag' };
  for (const it of scene.items) {
    const tag = shapeTag(it);
    if (!tag) continue;
    let at: [number, number] | null = null;
    let anchorX = 'middle';
    switch (it.kind) {
      case 'segment': {
        const a = P(it.from);
        const b = P(it.to);
        if (!a || !b) break;
        // A third of the way along: symbols and labels usually sit at the middle.
        const [mx, my] = [a.X() + (b.X() - a.X()) * 0.3, a.Y() + (b.Y() - a.Y()) * 0.3];
        const len = Math.hypot(b.X() - a.X(), b.Y() - a.Y()) || 1;
        // On the side opposite to where a label goes first (below or left of the line).
        let n = [-(b.Y() - a.Y()) / len, (b.X() - a.X()) / len];
        if (n[1] > 0 || (n[1] === 0 && n[0] > 0)) n = [-n[0], -n[1]];
        at = [mx + n[0] * 0.32, my + n[1] * 0.32];
        break;
      }
      case 'circle':
      case 'ellipse':
      case 'arc': {
        const c = P(it.center);
        if (!c) break;
        const rx = it.kind === 'ellipse' ? it.rx : it.radius;
        const ry = it.kind === 'ellipse' ? it.ry : it.radius;
        const t = it.kind === 'arc' ? ((it.start + it.end) / 2) * (Math.PI / 180) : -Math.PI / 4;
        at = [c.X() + rx * Math.cos(t) * 0.78, c.Y() + ry * Math.sin(t) * 0.78];
        break;
      }
      case 'polygon': {
        const vs = it.vertices.map(P).filter(Boolean);
        if (!vs.length) break;
        at = [vs.reduce((t: number, v: any) => t + v.X(), 0) / vs.length, vs.reduce((t: number, v: any) => t + v.Y(), 0) / vs.length - 0.35];
        break;
      }
      case 'symbol':
        if (count(shapeWord(it)!) < 2) break;
        at = [it.x + (it.vertical ? -0.75 : 0), it.y + (it.vertical ? 0 : -0.7)];
        anchorX = it.vertical ? 'right' : 'middle';
        break;
    }
    if (at) board.create('text', [at[0], at[1], tag], { ...style, anchorX, anchorY: 'middle' });
  }
}

let mermaidLib: Promise<any> | null = null;

/** Flowcharts: a small scene list rendered by Mermaid. */
export function flowchartSource(scene: Scene): string {
  const esc = (t: string) => t.replace(/"/g, "'").replace(/[<>]/g, '');
  const lines = ['flowchart TD'];
  for (const i of scene.items) {
    if (i.kind === 'fnode') lines.push(i.shape === 'diamond' ? `  ${i.name}{"${esc(i.text)}"}` : i.shape === 'round' ? `  ${i.name}(["${esc(i.text)}"])` : `  ${i.name}["${esc(i.text)}"]`);
  }
  for (const i of scene.items) {
    if (i.kind === 'fedge') lines.push(i.label ? `  ${i.from} -->|"${esc(i.label)}"| ${i.to}` : `  ${i.from} --> ${i.to}`);
  }
  return lines.join('\n');
}

function Flowchart({ scene }: { scene: Scene }) {
  const [svg, setSvg] = useState('');
  const src = flowchartSource(scene);
  useEffect(() => {
    let off = false;
    mermaidLib ??= import('mermaid').then((m) => {
      m.default.initialize({ startOnLoad: false, securityLevel: 'strict', theme: 'neutral', fontFamily: 'Noto Sans, sans-serif' });
      return m.default;
    });
    mermaidLib
      .then((m) => m.render(`mmd-${++boardSeq}`, src))
      .then((r: any) => !off && setSvg(r.svg))
      .catch(() => !off && setSvg(''));
    return () => {
      off = true;
    };
  }, [src]);
  return <div class="flowchart" data-testid="flowchart" dangerouslySetInnerHTML={{ __html: svg }} />;
}
