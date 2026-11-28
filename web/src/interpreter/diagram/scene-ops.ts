import type { Scene, SceneItem } from '@shared/scene';
import { plotExpression } from '../math';
import { along, dist, foot, midpoint, Pt, rayForAngle, sub, tangentPoints, triangleSSS, unit, add, scale, tidy } from './geometry';
import { refToXY } from './grid';
import type { DiagramOp, Pos } from './ops';

// Applies one diagram operation to the scene. Pure: returns a new scene or an error.
export type ApplyResult = { ok: true; scene: Scene; note?: string } | { ok: false; error: string };

type PointItem = Extract<SceneItem, { kind: 'point' }>;

const clone = (s: Scene): Scene => structuredClone(s);
const fail = (error: string): ApplyResult => ({ ok: false, error });

function nextId(s: Scene, prefix: string) {
  s.counter += 1;
  return `${prefix}${s.counter}`;
}

export function findPoint(s: Scene, name: string): PointItem | undefined {
  return s.items.find((i): i is PointItem => i.kind === 'point' && i.name === name);
}

/** The next unused capital letter, for points a construction creates (feet, midpoints). */
function freeName(s: Scene, prefer = 'MNQRSTUVWXYZDEFGHJKL'): string {
  for (const l of prefer) if (!findPoint(s, l)) return l;
  return `P${s.counter + 1}`;
}

function inFrame(s: Scene, p: Pt): boolean {
  if (s.frame.kind === 'grid') return p.x >= -0.01 && p.x <= 11.01 && p.y >= -0.01 && p.y <= 11.01;
  const f = s.frame;
  return p.x >= f.xmin - 0.01 && p.x <= f.xmax + 0.01 && p.y >= f.ymin - 0.01 && p.y <= f.ymax + 0.01;
}

/** Resolves a position to coordinates (and the point name if it is a named point). */
function resolve(s: Scene, p: Pos): { pt: Pt; name?: string } | { error: string } {
  if ('point' in p) {
    const pt = findPoint(s, p.point);
    return pt ? { pt: { x: pt.x, y: pt.y }, name: pt.name } : { error: `There is no point ${p.point} yet. Say "point ${p.point} at C3" first.` };
  }
  if ('ref' in p) {
    if (s.frame.kind === 'axes') return { error: `With axes drawn, use coordinates like "2 comma 0" instead of ${p.ref}.` };
    const xy = refToXY(p.ref);
    return xy ? { pt: xy } : { error: `${p.ref} is not on the grid. Use A1 to J10.` };
  }
  return { pt: { x: p.x, y: p.y } };
}

/** A point at `pt`: reuses a named point, or adds a hidden helper point. */
function pointAt(s: Scene, pt: Pt, name?: string): string {
  if (name) return name;
  const existing = s.items.find((i): i is PointItem => i.kind === 'point' && Math.abs(i.x - pt.x) < 1e-9 && Math.abs(i.y - pt.y) < 1e-9);
  if (existing) return existing.name;
  const id = nextId(s, 'p');
  const hidden = `_${s.counter}`;
  s.items.push({ id, kind: 'point', name: hidden, x: pt.x, y: pt.y, hidden: true });
  return hidden;
}

function setPoint(s: Scene, name: string, pt: Pt): void {
  const p = findPoint(s, name);
  if (p) {
    p.x = pt.x;
    p.y = pt.y;
    p.hidden = false;
  } else s.items.push({ id: nextId(s, 'p'), kind: 'point', name, x: pt.x, y: pt.y });
}

function addSegment(s: Scene, from: string, to: string, style: 'line' | 'arrow' | 'ray' | 'wire' | 'construction', label?: string) {
  const seg: SceneItem = { id: nextId(s, 's'), kind: 'segment', name: `${from}${to}`, from, to, style };
  if (label) seg.label = label;
  s.items.push(seg);
}

function segmentBetween(s: Scene, a: string, b: string) {
  return s.items.find((i) => i.kind === 'segment' && ((i.from === a && i.to === b) || (i.from === b && i.to === a))) as Extract<SceneItem, { kind: 'segment' }> | undefined;
}

const fmt = (n: number) => String(Math.round(n * 100) / 100);

export function applyOp(scene: Scene, op: DiagramOp): ApplyResult {
  const s = clone(scene);
  switch (op.op) {
    case 'point': {
      const r = resolve(s, op.at);
      if ('error' in r) return fail(r.error);
      if (!inFrame(s, r.pt)) return fail('That is outside the drawing area.');
      setPoint(s, op.name, r.pt);
      return { ok: true, scene: s };
    }
    case 'mark': {
      const pt = { x: op.x, y: op.y };
      if (!inFrame(s, pt)) return fail(`(${op.x}, ${op.y}) is outside the axes. Change the range first, like "x from minus 5 to 5".`);
      const name = op.name ?? `(${fmt(op.x)}, ${fmt(op.y)})`;
      if (!findPoint(s, name)) s.items.push({ id: nextId(s, 'p'), kind: 'point', name, x: op.x, y: op.y });
      return { ok: true, scene: s };
    }
    case 'segment': {
      const a = resolve(s, op.from);
      const b = resolve(s, op.to);
      if ('error' in a) return fail(a.error);
      if ('error' in b) return fail(b.error);
      if (dist(a.pt, b.pt) < 1e-9) return fail('The two ends are the same place.');
      addSegment(s, pointAt(s, a.pt, a.name), pointAt(s, b.pt, b.name), op.style, op.label);
      return { ok: true, scene: s };
    }
    case 'segment_len': {
      const A = findPoint(s, op.a);
      if (!A) return fail(`There is no point ${op.a} yet. Say "point ${op.a} at C3" first.`);
      const B = findPoint(s, op.b);
      if (B && !B.hidden) {
        const d = dist(A, B);
        if (Math.abs(d - op.length) > 1e-6) return fail(`${op.a}${op.b} is already ${fmt(d)} cm. Say "move ${op.b} to ..." or "delete point ${op.b}" first.`);
      } else {
        const p = along(A, { x: 1, y: 0 }, op.length);
        if (!inFrame(s, p)) return fail(`${op.b} would be off the grid. Move ${op.a} further left first.`);
        setPoint(s, op.b, p);
      }
      if (!segmentBetween(s, op.a, op.b)) addSegment(s, op.a, op.b, 'line');
      return { ok: true, scene: s, note: `${op.b} placed ${fmt(op.length)} cm to the right of ${op.a}` };
    }
    case 'angle': {
      const A = findPoint(s, op.a);
      const B = findPoint(s, op.b);
      if (!A || !B) return fail(`Draw ${op.a}${op.b} first, for example "line ${op.a}${op.b} 5 centimetres".`);
      const dir = rayForAngle(A, B, op.degrees);
      // The ray runs to the edge of the grid (a construction line); C sits on it.
      const C = findPoint(s, op.c);
      const end = along(B, dir, 12);
      const rayEnd = pointAt(s, clampToFrame(s, B, end));
      addSegment(s, op.b, rayEnd, 'construction');
      if (!C) setPoint(s, op.c, along(B, dir, 3));
      s.items.push({ id: nextId(s, 'a'), kind: 'angle', name: `${op.a}${op.b}${op.c}`, a: op.a, b: op.b, c: op.c, degrees: op.degrees });
      // Remember the ray for "along that ray".
      s.lastRay = { from: op.b, dir };
      return { ok: true, scene: s, note: `ray ${op.b}${op.c} drawn at ${op.degrees}° to ${op.b}${op.a}` };
    }
    case 'along_ray': {
      const ray = s.lastRay;
      if (!ray || ray.from !== op.a) return fail(`First construct the angle at ${op.a}, like "angle A${op.a}${op.b} 60 degrees".`);
      const A = findPoint(s, op.a)!;
      const p = along(A, ray.dir, op.length);
      if (!inFrame(s, p)) return fail(`${op.b} would be off the grid.`);
      setPoint(s, op.b, p);
      if (!segmentBetween(s, op.a, op.b)) addSegment(s, op.a, op.b, 'line');
      return { ok: true, scene: s };
    }
    case 'triangle_sss': {
      const [na, nb, nc] = op.names;
      const [ab, bc, ca] = op.sides;
      const A0 = findPoint(s, na);
      const A = A0 ? { x: A0.x, y: A0.y } : s.frame.kind === 'grid' ? { x: 2, y: 2 } : { x: 0, y: 0 };
      const t = triangleSSS(A, ab, bc, ca);
      if (!t) return fail(`Sides ${ab}, ${bc} and ${ca} cannot make a triangle: two sides must add up to more than the third.`);
      if (!inFrame(s, t.B) || !inFrame(s, t.C)) return fail('That triangle does not fit on the grid. Use smaller sides or move the first point.');
      setPoint(s, na, A);
      setPoint(s, nb, t.B);
      setPoint(s, nc, t.C);
      for (const [p, q] of [
        [na, nb],
        [nb, nc],
        [nc, na],
      ])
        if (!segmentBetween(s, p, q)) addSegment(s, p, q, 'line');
      return { ok: true, scene: s };
    }
    case 'polygon': {
      for (const n of op.names) if (!findPoint(s, n)) return fail(`There is no point ${n} yet.`);
      for (let k = 0; k < op.names.length; k++) {
        const p = op.names[k];
        const q = op.names[(k + 1) % op.names.length];
        if (!segmentBetween(s, p, q)) addSegment(s, p, q, 'line');
      }
      return { ok: true, scene: s };
    }
    case 'circle': {
      const c = resolve(s, op.center);
      if ('error' in c) return fail(c.error);
      const name = c.name ?? pointAt(s, c.pt);
      if (s.items.some((i) => i.kind === 'circle' && i.center === name && Math.abs(i.radius - op.radius) < 1e-9)) return fail('That circle is already drawn.');
      s.items.push({ id: nextId(s, 'c'), kind: 'circle', name: `circle ${name}`, center: name, radius: op.radius });
      return { ok: true, scene: s };
    }
    case 'rectangle': {
      const a = resolve(s, op.from);
      const b = resolve(s, op.to);
      if ('error' in a) return fail(a.error);
      if ('error' in b) return fail(b.error);
      if (a.pt.x === b.pt.x || a.pt.y === b.pt.y) return fail('Those corners are in a line. Pick opposite corners, like B2 and F6.');
      const corners = [a.pt, { x: b.pt.x, y: a.pt.y }, b.pt, { x: a.pt.x, y: b.pt.y }].map((p) => pointAt(s, p));
      s.items.push({ id: nextId(s, 'g'), kind: 'polygon', name: 'rectangle', vertices: corners });
      return { ok: true, scene: s };
    }
    case 'perpendicular': {
      const P = findPoint(s, op.from);
      const A = findPoint(s, op.line[0]);
      const B = findPoint(s, op.line[1]);
      if (!P || !A || !B) return fail(`I need points ${op.from}, ${op.line[0]} and ${op.line[1]} first.`);
      const F = foot(P, A, B);
      if (dist(P, F) < 1e-9) return fail(`${op.from} is already on ${op.line.join('')}.`);
      const name = freeName(s);
      setPoint(s, name, F);
      addSegment(s, op.from, name, 'line');
      return { ok: true, scene: s, note: `the foot of the perpendicular is point ${name}` };
    }
    case 'parallel': {
      const A = findPoint(s, op.line[0]);
      const B = findPoint(s, op.line[1]);
      const C = findPoint(s, op.through);
      if (!A || !B || !C) return fail(`I need points ${op.line.join(' and ')} and ${op.through} first.`);
      const d = scale(unit(sub(B, A)), dist(A, B) / 2);
      const p1 = pointAt(s, tidy(sub(C, d)));
      const p2 = pointAt(s, tidy(add(C, d)));
      addSegment(s, p1, p2, 'line');
      return { ok: true, scene: s };
    }
    case 'bisect': {
      const A = findPoint(s, op.line[0]);
      const B = findPoint(s, op.line[1]);
      if (!A || !B) return fail(`Draw ${op.line.join('')} first.`);
      const M = midpoint(A, B);
      const name = freeName(s);
      setPoint(s, name, M);
      const perp = unit({ x: -(B.y - A.y), y: B.x - A.x });
      const half = Math.max(2, dist(A, B) / 2);
      addSegment(s, pointAt(s, tidy(add(M, scale(perp, -half)))), pointAt(s, tidy(add(M, scale(perp, half)))), 'construction');
      return { ok: true, scene: s, note: `the midpoint is ${name}` };
    }
    case 'tangent': {
      const P = findPoint(s, op.from);
      const circle = s.items.find((i) => i.kind === 'circle' && i.center === op.circle) as Extract<SceneItem, { kind: 'circle' }> | undefined;
      const O = findPoint(s, op.circle);
      if (!P || !circle || !O) return fail(`I need point ${op.from} and a circle with centre ${op.circle} first.`);
      const t = tangentPoints(P, O, circle.radius);
      if (!t) return fail(`${op.from} is inside the circle, so there is no tangent from it.`);
      const n1 = freeName(s, 'TUVWXYZ');
      setPoint(s, n1, t[0]);
      const n2 = freeName(s, 'UVWXYZ');
      setPoint(s, n2, t[1]);
      addSegment(s, op.from, n1, 'line');
      addSegment(s, op.from, n2, 'line');
      return { ok: true, scene: s, note: `touching the circle at ${n1} and ${n2}` };
    }
    case 'label': {
      if ('segment' in op.target) {
        const seg = segmentBetween(s, op.target.segment[0], op.target.segment[1]);
        if (!seg) return fail(`There is no line ${op.target.segment.join('')} yet.`);
        seg.label = op.text;
        return { ok: true, scene: s };
      }
      const r = resolve(s, op.target);
      if ('error' in r) return fail(r.error);
      // Text sits up and to the right, with a leader line back to the spot.
      const offset = s.frame.kind === 'grid' ? 1.2 : (s.frame.xmax - s.frame.xmin) / 10;
      // Near the right edge the text goes to the left of the spot, so it is never cut off.
      const right = s.frame.kind === 'grid' ? 7.5 : s.frame.xmin + (s.frame.xmax - s.frame.xmin) * 0.7;
      const dir = r.pt.x > right ? -1 : 1;
      const at = 'point' in op.target ? { x: r.pt.x + dir * offset * 0.35, y: r.pt.y + offset * 0.35 } : { x: r.pt.x + dir * offset, y: r.pt.y + offset * 0.6 };
      const label: SceneItem = { id: nextId(s, 'l'), kind: 'label', name: op.text, text: op.text, x: at.x, y: at.y };
      if (dir < 0) label.align = 'right';
      if (!('point' in op.target)) label.target = r.pt;
      s.items.push(label);
      return { ok: true, scene: s };
    }
    case 'axes': {
      if (s.frame.kind === 'axes') return fail('The axes are already drawn.');
      s.frame = { kind: 'axes', xmin: -5, xmax: 5, ymin: -5, ymax: 5 };
      return { ok: true, scene: s };
    }
    case 'range': {
      if (s.frame.kind !== 'axes') s.frame = { kind: 'axes', xmin: -5, xmax: 5, ymin: -5, ymax: 5 };
      if (op.axis === 'x') {
        s.frame.xmin = op.min;
        s.frame.xmax = op.max;
        for (const i of s.items) {
          if (i.kind === 'plot') {
            i.xmin = op.min;
            i.xmax = op.max;
          }
        }
      } else {
        s.frame.ymin = op.min;
        s.frame.ymax = op.max;
      }
      return { ok: true, scene: s };
    }
    case 'plot': {
      const r = plotExpression(op.words);
      if ('error' in r) return fail(r.error);
      if (s.frame.kind !== 'axes') s.frame = { kind: 'axes', xmin: -5, xmax: 5, ymin: -5, ymax: 5 };
      s.items.push({ id: nextId(s, 'f'), kind: 'plot', name: r.latex, expr: r.mathjs, latex: r.latex, xmin: s.frame.xmin, xmax: s.frame.xmax });
      return { ok: true, scene: s };
    }
    case 'move': {
      const p = findPoint(s, op.name);
      if (!p) return fail(`There is no point ${op.name} to move.`);
      const r = resolve(s, op.to);
      if ('error' in r) return fail(r.error);
      p.x = r.pt.x;
      p.y = r.pt.y;
      return { ok: true, scene: s };
    }
    case 'delete': {
      const before = s.items.length;
      const [a, b] = op.names;
      if (op.kind === 'segment') s.items = s.items.filter((i) => !(i.kind === 'segment' && ((i.from === a && i.to === b) || (i.from === b && i.to === a))));
      else if (op.kind === 'point') {
        if (!findPoint(s, a)) return fail(`There is no point ${a}.`);
        // Removing a point also removes everything drawn from it.
        s.items = s.items.filter(
          (i) =>
            !(
              (i.kind === 'point' && i.name === a) ||
              (i.kind === 'segment' && (i.from === a || i.to === a)) ||
              (i.kind === 'circle' && i.center === a) ||
              (i.kind === 'angle' && [i.a, i.b, i.c].includes(a)) ||
              (i.kind === 'polygon' && i.vertices.includes(a))
            ),
        );
      } else if (op.kind === 'circle') s.items = s.items.filter((i) => !(i.kind === 'circle' && i.center === a));
      else if (op.kind === 'plot') s.items = s.items.filter((i) => i.kind !== 'plot');
      else if (op.kind === 'angle') s.items = s.items.filter((i) => !(i.kind === 'angle' && i.name === op.names.join('')));
      else if (op.kind === 'label') s.items = s.items.filter((i) => !(i.kind === 'label' && i.text.toLowerCase() === a.toLowerCase()));
      else if (op.kind === 'symbol') {
        const idx = s.items.map((i) => i.kind === 'symbol' && i.symbol === a).lastIndexOf(true);
        if (idx >= 0) s.items.splice(idx, 1);
      } else if (op.kind === 'box') s.items = s.items.filter((i) => !(i.kind === 'fnode' && i.name === a) && !(i.kind === 'fedge' && (i.from === a || i.to === a)));
      if (s.items.length === before) return fail('There was nothing like that to delete.');
      return { ok: true, scene: s };
    }
    case 'symbol': {
      const r = resolve(s, op.at);
      if ('error' in r) return fail(r.error);
      // Orientation follows the wire it sits on, unless the student said so.
      const vertical = op.vertical ?? onVerticalWire(s, r.pt);
      const item: SceneItem = { id: nextId(s, 'y'), kind: 'symbol', name: op.symbol, symbol: op.symbol, x: r.pt.x, y: r.pt.y };
      if (vertical) item.vertical = true;
      if (op.closed) item.closed = true;
      s.items.push(item);
      return { ok: true, scene: s };
    }
    case 'principal_axis': {
      if (s.frame.kind !== 'grid') return fail('The principal axis needs the grid, not axes.');
      const y = op.row ?? 5;
      addSegment(s, pointAt(s, { x: 0.5, y }), pointAt(s, { x: 10.5, y }), 'construction');
      return { ok: true, scene: s };
    }
    case 'box': {
      if (s.items.some((i) => i.kind === 'fnode' && i.name === op.name)) {
        const node = s.items.find((i) => i.kind === 'fnode' && i.name === op.name) as Extract<SceneItem, { kind: 'fnode' }>;
        node.text = op.text;
        node.shape = op.shape;
      } else s.items.push({ id: nextId(s, 'n'), kind: 'fnode', name: op.name, shape: op.shape, text: op.text });
      return { ok: true, scene: s };
    }
    case 'flow_arrow': {
      const has = (n: string) => s.items.some((i) => i.kind === 'fnode' && i.name === n);
      if (!has(op.from) || !has(op.to)) return fail(`Make boxes ${op.from} and ${op.to} first, like "box ${op.from} start".`);
      const e: SceneItem = { id: nextId(s, 'e'), kind: 'fedge', name: `${op.from}${op.to}`, from: op.from, to: op.to };
      if (op.label) e.label = op.label;
      s.items.push(e);
      return { ok: true, scene: s };
    }
  }
}

function onVerticalWire(s: Scene, p: Pt): boolean {
  for (const i of s.items) {
    if (i.kind !== 'segment' || i.style !== 'wire') continue;
    const a = findPoint(s, i.from);
    const b = findPoint(s, i.to);
    if (a && b && Math.abs(a.x - b.x) < 1e-9 && Math.abs(a.x - p.x) < 1e-9 && p.y >= Math.min(a.y, b.y) && p.y <= Math.max(a.y, b.y)) return true;
  }
  return false;
}

function clampToFrame(s: Scene, from: Pt, to: Pt): Pt {
  // Walk back along the ray until it is inside the drawing area.
  let p = to;
  for (let k = 0; k < 200 && !inFrame(s, p); k++) p = { x: from.x + (p.x - from.x) * 0.97, y: from.y + (p.y - from.y) * 0.97 };
  return tidy(p);
}

/** "arrow A to B" means a flowchart arrow when A and B are flowchart boxes. */
export function toFlowArrow(scene: Scene, op: DiagramOp): DiagramOp {
  if (op.op !== 'segment' || op.style !== 'arrow' || !('point' in op.from) || !('point' in op.to)) return op;
  const box = (n: string) => scene.items.some((i) => i.kind === 'fnode' && i.name === n);
  if (box(op.from.point) && box(op.to.point)) return { op: 'flow_arrow', from: op.from.point, to: op.to.point, label: op.label };
  return op;
}
