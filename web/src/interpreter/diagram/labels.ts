import { gridSize, Scene, SceneItem } from '@shared/scene';
import type { Pt } from './geometry';

// Where a label goes: right next to the thing it names (a point, the middle of a line,
// the edge of a circle, beside a symbol), on the side with the most free space.
// Deterministic: the same scene always gives the same place.

export interface Placement {
  x: number;
  y: number;
  align: 'left' | 'right' | 'center';
  valign: 'top' | 'middle' | 'bottom';
}

type PointItem = Extract<SceneItem, { kind: 'point' }>;

/** Board units per character and per line of label text (labels are 15px; the board is about 420px wide). */
function metrics(s: Scene) {
  if (s.frame.kind === 'axes') {
    const w = s.frame.xmax - s.frame.xmin + 1.2;
    const h = s.frame.ymax - s.frame.ymin + 1.2;
    return { char: (w / 11) * 0.21, line: (h / 11) * 0.5, minX: s.frame.xmin - 0.5, maxX: s.frame.xmax + 0.5, minY: s.frame.ymin - 0.5, maxY: s.frame.ymax + 0.5, step: w / 11 };
  }
  const { cols, rows } = gridSize(s.frame);
  const span = Math.max(cols, rows) + 1;
  return { char: (span / 11) * 0.21, line: (span / 11) * 0.5, minX: 0.55, maxX: cols + 0.45, minY: 0.55, maxY: rows + 0.45, step: span / 11 };
}

const pointsOf = (s: Scene) => new Map(s.items.filter((i): i is PointItem => i.kind === 'point').map((p) => [p.name, p]));

/** Sample points along everything drawn, so a label can keep clear of it. */
export function occupied(s: Scene, skipId?: string): Pt[] {
  const P = pointsOf(s);
  const out: Pt[] = [];
  const line = (a: Pt, b: Pt) => {
    const n = Math.max(2, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 0.25));
    for (let k = 0; k <= n; k++) out.push({ x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n });
  };
  const ring = (c: Pt, rx: number, ry: number, a0 = 0, a1 = 360) => {
    const n = Math.max(12, Math.ceil(((a1 - a0) / 360) * 2 * Math.PI * Math.max(rx, ry) * 4));
    for (let k = 0; k <= n; k++) {
      const t = ((a0 + ((a1 - a0) * k) / n) * Math.PI) / 180;
      out.push({ x: c.x + rx * Math.cos(t), y: c.y + ry * Math.sin(t) });
    }
  };
  const m = metrics(s);
  for (const i of s.items) {
    if (i.id === skipId) continue;
    switch (i.kind) {
      case 'point':
        if (!i.hidden) out.push({ x: i.x, y: i.y });
        break;
      case 'segment': {
        const a = P.get(i.from);
        const b = P.get(i.to);
        if (a && b) line(a, b);
        break;
      }
      case 'circle': {
        const c = P.get(i.center);
        if (c) ring(c, i.radius, i.radius);
        break;
      }
      case 'ellipse': {
        const c = P.get(i.center);
        if (c) ring(c, i.rx, i.ry);
        break;
      }
      case 'arc': {
        const c = P.get(i.center);
        if (c) ring(c, i.radius, i.radius, i.start, i.end);
        break;
      }
      case 'polygon': {
        const vs = i.vertices.map((v) => P.get(v)).filter((v): v is PointItem => !!v);
        vs.forEach((v, k) => line(v, vs[(k + 1) % vs.length]));
        break;
      }
      case 'symbol':
        for (const dx of [-0.5, 0, 0.5]) for (const dy of [-0.4, 0, 0.4]) out.push({ x: i.x + dx, y: i.y + dy });
        break;
      case 'label': {
        const b = box({ x: i.x, y: i.y, align: i.align ?? 'left', valign: i.valign ?? 'middle' }, i.text, m);
        for (let x = b.x0; x <= b.x1; x += 0.2) for (const y of [b.y0, (b.y0 + b.y1) / 2, b.y1]) out.push({ x, y });
        break;
      }
    }
  }
  return out;
}

function box(p: Placement, text: string, m: ReturnType<typeof metrics>) {
  const w = Math.max(1, text.length) * m.char;
  const h = m.line;
  const x0 = p.align === 'left' ? p.x : p.align === 'right' ? p.x - w : p.x - w / 2;
  const y0 = p.valign === 'bottom' ? p.y : p.valign === 'top' ? p.y - h : p.y - h / 2;
  return { x0, x1: x0 + w, y0, y1: y0 + h };
}

function clearance(b: { x0: number; x1: number; y0: number; y1: number }, pts: Pt[]): number {
  let best = Infinity;
  for (const p of pts) {
    const dx = Math.max(b.x0 - p.x, 0, p.x - b.x1);
    const dy = Math.max(b.y0 - p.y, 0, p.y - b.y1);
    best = Math.min(best, Math.hypot(dx, dy));
  }
  return best;
}

/** Text anchored on one side of `at`, for a unit direction. */
function onSide(at: Pt, dir: Pt, gap: number): Placement {
  const p = { x: at.x + dir.x * gap, y: at.y + dir.y * gap };
  return {
    ...p,
    align: dir.x > 0.35 ? 'left' : dir.x < -0.35 ? 'right' : 'center',
    valign: dir.y > 0.35 ? 'bottom' : dir.y < -0.35 ? 'top' : 'middle',
  };
}

const EIGHT: Pt[] = [
  [1, 1],
  [1, 0],
  [-1, 1],
  [0, 1],
  [1, -1],
  [-1, 0],
  [-1, -1],
  [0, -1],
].map(([x, y]) => {
  const l = Math.hypot(x, y);
  return { x: x / l, y: y / l };
});

/** Picks the candidate with the most room that stays on the board (first one wins a tie). */
export function bestPlacement(s: Scene, text: string, candidates: Placement[], skipId?: string): Placement {
  const m = metrics(s);
  const pts = occupied(s, skipId);
  let best = candidates[0];
  let bestScore = -Infinity;
  candidates.forEach((c, k) => {
    const b = box(c, text, m);
    const off = Math.max(0, m.minX - b.x0) + Math.max(0, b.x1 - m.maxX) + Math.max(0, m.minY - b.y0) + Math.max(0, b.y1 - m.maxY);
    const room = Math.min(clearance(b, pts), 1.2 * m.step);
    const score = room - off * 10 - k * 0.002;
    if (score > bestScore + 1e-9) {
      best = c;
      bestScore = score;
    }
  });
  return { ...best, x: round(best.x), y: round(best.y) };
}

const round = (v: number) => Math.round(v * 1000) / 1000;

/** Next to a point, on its emptiest side. */
export function nearPoint(s: Scene, at: Pt, text: string): Placement {
  const gap = 0.32 * metrics(s).step;
  return bestPlacement(s, text, EIGHT.map((d) => onSide(at, d, gap)));
}

/** Beside the middle of a line, on either side of it. */
export function nearSegment(s: Scene, a: Pt, b: Pt, text: string): Placement {
  const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  let n = { x: -(b.y - a.y) / len, y: (b.x - a.x) / len };
  if (n.y < 0 || (n.y === 0 && n.x < 0)) n = { x: -n.x, y: -n.y }; // try above / right first
  const gap = 0.28 * metrics(s).step;
  return bestPlacement(s, text, [onSide(mid, n, gap), onSide(mid, { x: -n.x, y: -n.y }, gap)]);
}

/** Just outside a round shape (circle, oval), at the side with the most room. */
export function nearRound(s: Scene, c: Pt, rx: number, ry: number, text: string, skipId?: string): Placement {
  const gap = 0.25 * metrics(s).step;
  return bestPlacement(
    s,
    text,
    EIGHT.map((d) => {
      const t = Math.atan2(d.y, d.x);
      const edge = { x: c.x + rx * Math.cos(t), y: c.y + ry * Math.sin(t) };
      return onSide(edge, d, gap);
    }),
    skipId,
  );
}

/** Beside a circuit or optics symbol: above or below it on a horizontal wire, left or right on a vertical one. */
export function nearSymbol(s: Scene, at: Pt, vertical: boolean, text: string): Placement {
  const gap = 0.62;
  const { cols, rows } = gridSize(s.frame);
  // Prefer the outside of the circuit (away from the middle of the board).
  const outward = vertical ? (at.x < (cols + 1) / 2 ? -1 : 1) : at.y < (rows + 1) / 2 ? -1 : 1;
  const dirs: Pt[] = vertical ? [{ x: outward, y: 0 }, { x: -outward, y: 0 }] : [{ x: 0, y: outward }, { x: 0, y: -outward }];
  return bestPlacement(s, text, dirs.map((d) => onSide(at, d, gap)));
}

/** Inside a polygon at its centre when the text fits, otherwise just above it. */
export function inPolygon(s: Scene, vs: Pt[], text: string): Placement {
  const m = metrics(s);
  const cx = vs.reduce((t, v) => t + v.x, 0) / vs.length;
  const cy = vs.reduce((t, v) => t + v.y, 0) / vs.length;
  const w = Math.max(...vs.map((v) => v.x)) - Math.min(...vs.map((v) => v.x));
  const h = Math.max(...vs.map((v) => v.y)) - Math.min(...vs.map((v) => v.y));
  if (w > text.length * m.char + 0.6 && h > m.line * 2.2) return { x: round(cx), y: round(cy), align: 'center', valign: 'middle' };
  const top = Math.max(...vs.map((v) => v.y));
  return bestPlacement(s, text, [
    { x: cx, y: top + 0.25 * m.step, align: 'center', valign: 'bottom' },
    { x: cx, y: Math.min(...vs.map((v) => v.y)) - 0.25 * m.step, align: 'center', valign: 'top' },
  ]);
}
