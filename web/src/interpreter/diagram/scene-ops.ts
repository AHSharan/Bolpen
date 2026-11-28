import { gridSize, MAX_GRID, MIN_GRID, PolygonShape, Scene, SceneItem, shapeTag, shapeWord } from '@shared/scene';
import { plotExpression } from '../math';
import { along, angleAt, dist, foot, midpoint, Pt, rayForAngle, sub, tangentPoints, triangleSSS, unit, add, scale, tidy } from './geometry';
import { gridRange, refToXY } from './grid';
import { inPolygon, nearPoint, nearRound, nearSegment, nearSymbol, Placement } from './labels';
import type { DiagramOp, Pos, Target } from './ops';

// Applies one diagram operation to the scene. Pure: returns a new scene or an error.
export type ApplyResult = { ok: true; scene: Scene; note?: string } | { ok: false; error: string };

type PointItem = Extract<SceneItem, { kind: 'point' }>;
type LabelItem = Extract<SceneItem, { kind: 'label' }>;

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
  if (s.frame.kind === 'grid') {
    const { cols, rows } = gridSize(s.frame);
    return p.x >= -0.01 && p.x <= cols + 1.01 && p.y >= -0.01 && p.y <= rows + 1.01;
  }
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
    const { cols, rows } = gridSize(s.frame);
    const xy = refToXY(p.ref, cols, rows);
    return xy ? { pt: xy } : { error: `${p.ref} is not on the grid. Use ${gridRange(cols, rows)}, or say "grid ${MAX_GRID} by ${MAX_GRID}" for a bigger one.` };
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

/** Gives a new shape its number ("line 3") and remembers it as the last thing drawn. */
function push(s: Scene, item: SceneItem): SceneItem {
  const word = shapeWord(item);
  if (word && !('num' in item && item.num)) {
    const used = s.items.filter((i) => shapeWord(i) === word).map((i) => ('num' in i && i.num) || 0);
    (item as { num?: number }).num = Math.max(0, ...used) + 1;
  }
  s.items.push(item);
  if (word) s.last = item.id;
  return item;
}

function addSegment(s: Scene, from: string, to: string, style: 'line' | 'arrow' | 'ray' | 'wire' | 'construction' | 'dashed', label?: string) {
  const seg: SceneItem = { id: nextId(s, 's'), kind: 'segment', name: `${from}${to}`, from, to, style };
  if (label) seg.label = label;
  return push(s, seg) as Extract<SceneItem, { kind: 'segment' }>;
}

function segmentBetween(s: Scene, a: string, b: string) {
  return s.items.find((i) => i.kind === 'segment' && ((i.from === a && i.to === b) || (i.from === b && i.to === a))) as Extract<SceneItem, { kind: 'segment' }> | undefined;
}

const fmt = (n: number) => String(Math.round(n * 100) / 100);

const POLY_SHAPE: Record<number, PolygonShape> = { 3: 'triangle', 4: 'quadrilateral', 5: 'pentagon', 6: 'hexagon', 8: 'octagon' };

/** "line 2", "the resistor", "it" -> the item, or a message saying which ones exist. */
function findTarget(s: Scene, t: Target): { item: SceneItem } | { point: PointItem } | { place: Pt } | { error: string } {
  if ('last' in t) {
    const item = s.items.find((i) => i.id === s.last);
    return item ? { item } : { error: 'Draw something first, then say "label it …".' };
  }
  if ('segment' in t) {
    const seg = segmentBetween(s, t.segment[0], t.segment[1]);
    return seg ? { item: seg } : { error: `There is no line ${t.segment.join('')} yet.` };
  }
  if ('shape' in t) {
    const word = t.shape;
    let all = s.items.filter((i) => shapeWord(i) === word || (word === 'polygon' && i.kind === 'polygon'));
    if (t.center) all = all.filter((i) => 'center' in i && i.center === t.center);
    if (t.n === -1) {
      const newest = all.reduce<SceneItem | null>((m, i) => (!m || (('num' in i && i.num) || 0) > (('num' in m && m.num) || 0) ? i : m), null);
      return newest ? { item: newest } : { error: `There is no ${word} yet.` };
    }
    if (t.n !== undefined) {
      const hit = all.find((i) => 'num' in i && i.num === t.n);
      if (hit) return { item: hit };
      return { error: all.length ? `There is no ${word} ${t.n}. ${listOf(word, all)}` : `There is no ${word} yet.` };
    }
    if (all.length === 1) return { item: all[0] };
    if (!all.length) return { error: `There is no ${word} yet.` };
    return { error: `There are ${all.length} ${word}s. Say which one: ${all.map((i) => shapeTag(i)).join(', ')}.` };
  }
  if ('point' in t) {
    const p = findPoint(s, t.point);
    return p && !p.hidden ? { point: p } : { error: `There is no point ${t.point} yet.` };
  }
  const r = resolve(s, t);
  return 'error' in r ? r : r.name ? { point: findPoint(s, r.name)! } : { place: r.pt };
}

function listOf(word: string, all: SceneItem[]): string {
  return `The ${word}s are ${all.map((i) => shapeTag(i)).join(', ')}.`;
}

/** Where a label for this target goes, and what it is attached to (so it can follow later moves). */
function placeLabel(s: Scene, t: { item: SceneItem } | { point: PointItem } | { place: Pt }, text: string): { at: Placement; of?: string } {
  if ('place' in t) return { at: { ...t.place, align: 'center', valign: 'middle' } };
  if ('point' in t) return { at: nearPoint(s, t.point, text), of: `point:${t.point.name}` };
  const i = t.item;
  const P = (n: string) => findPoint(s, n)!;
  switch (i.kind) {
    case 'segment':
      return { at: nearSegment(s, P(i.from), P(i.to), text), of: i.id };
    case 'circle':
      return { at: nearRound(s, P(i.center), i.radius, i.radius, text), of: i.id };
    case 'ellipse':
      return { at: nearRound(s, P(i.center), i.rx, i.ry, text), of: i.id };
    case 'arc': {
      const c = P(i.center);
      const mid = (((i.start + i.end) / 2) * Math.PI) / 180;
      return { at: nearPoint(s, { x: c.x + i.radius * Math.cos(mid), y: c.y + i.radius * Math.sin(mid) }, text), of: i.id };
    }
    case 'polygon':
      return { at: inPolygon(s, i.vertices.map(P), text), of: i.id };
    case 'symbol':
      return { at: nearSymbol(s, i, !!i.vertical, text), of: i.id };
    default:
      return { at: nearPoint(s, { x: 5, y: 5 }, text) };
  }
}

function addLabel(s: Scene, text: string, at: Placement, of?: string) {
  const label: LabelItem = { id: nextId(s, 'l'), kind: 'label', name: text, text, x: at.x, y: at.y, align: at.align, valign: at.valign };
  if (of) label.of = of;
  s.items.push(label);
}

/** After a point moves, labels attached to it (or to lines and shapes through it) move with it. */
function replaceAttachedLabels(s: Scene) {
  for (const l of s.items) {
    if (l.kind !== 'label' || !l.of) continue;
    const others = { ...s, items: s.items.filter((i) => i.id !== l.id) };
    const t = l.of.startsWith('point:') ? findTarget(others, { point: l.of.slice(6) }) : (() => {
      const item = s.items.find((i) => i.id === l.of);
      return item ? { item } : null;
    })();
    if (!t || 'error' in t) continue;
    const { at } = placeLabel(others, t, l.text);
    Object.assign(l, { x: at.x, y: at.y, align: at.align, valign: at.valign });
  }
}

const SYMBOL_NAME: Record<string, string> = {
  cell: 'cell', battery: 'battery', resistor: 'resistor', bulb: 'bulb', switch: 'switch', key: 'key', ammeter: 'ammeter', voltmeter: 'voltmeter',
  convex_lens: 'convex lens', concave_lens: 'concave lens', concave_mirror: 'concave mirror', convex_mirror: 'convex mirror', plane_mirror: 'plane mirror', prism: 'prism',
};

/** Polygon corners at grid positions, named if the student gave names ("rectangle ABCD"). */
function corners(s: Scene, pts: Pt[], names?: string[]): string[] | { error: string } {
  for (const p of pts) if (!inFrame(s, p)) return { error: 'That shape does not fit on the grid. Make it smaller, move it, or say "bigger grid".' };
  if (names) {
    for (let k = 0; k < names.length; k++) {
      const existing = findPoint(s, names[k]);
      if (existing && !existing.hidden && (existing.x !== pts[k].x || existing.y !== pts[k].y)) return { error: `Point ${names[k]} is already somewhere else. Say "move ${names[k]} to …" or use other letters.` };
    }
    names.forEach((n, k) => setPoint(s, n, pts[k]));
    return names;
  }
  return pts.map((p) => pointAt(s, p));
}

export function applyOp(scene: Scene, op: DiagramOp): ApplyResult {
  const s = clone(scene);
  switch (op.op) {
    case 'point': {
      const r = resolve(s, op.at);
      if ('error' in r) return fail(r.error);
      if (!inFrame(s, r.pt)) return fail('That is outside the drawing area.');
      if (!op.name) {
        // A dot without a letter: reuse a helper point there, or add one that shows.
        const existing = s.items.find((i): i is PointItem => i.kind === 'point' && i.x === r.pt.x && i.y === r.pt.y);
        if (existing && !existing.hidden) return fail(existing.name.startsWith('_') ? 'There is already a point there.' : `Point ${existing.name} is already there.`);
        if (existing) existing.hidden = false;
        else s.items.push({ id: nextId(s, 'p'), kind: 'point', name: `_${s.counter}`, x: r.pt.x, y: r.pt.y });
        return { ok: true, scene: s };
      }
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
      const seg = addSegment(s, pointAt(s, a.pt, a.name), pointAt(s, b.pt, b.name), op.style);
      if (op.label) {
        const { at, of } = placeLabel(s, { item: seg }, op.label);
        addLabel(s, op.label, at, of);
      }
      return { ok: true, scene: s, note: `this is ${shapeTag(seg)}` };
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
        if (!inFrame(s, p)) return fail(`${op.b} would be off the grid. Move ${op.a} further left first, or say "bigger grid".`);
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
      const end = along(B, dir, 30);
      const rayEnd = pointAt(s, clampToFrame(s, B, end));
      addSegment(s, op.b, rayEnd, 'construction');
      if (!C) setPoint(s, op.c, along(B, dir, 3));
      s.items.push({ id: nextId(s, 'a'), kind: 'angle', name: `${op.a}${op.b}${op.c}`, a: op.a, b: op.b, c: op.c, degrees: op.degrees });
      // Remember the ray for "along that ray".
      s.lastRay = { from: op.b, dir };
      return { ok: true, scene: s, note: `ray ${op.b}${op.c} drawn at ${op.degrees}° to ${op.b}${op.a}` };
    }
    case 'mark_angle': {
      const [A, B, C] = [op.a, op.b, op.c].map((n) => findPoint(s, n));
      if (!A || !B || !C) return fail(`I need points ${op.a}, ${op.b} and ${op.c} first.`);
      const d = Math.round(angleAt(A, B, C) * 100) / 100;
      if (!(d > 0 && d < 180)) return fail(`${op.a}, ${op.b} and ${op.c} are in a straight line.`);
      s.items = s.items.filter((i) => !(i.kind === 'angle' && i.b === op.b && ((i.a === op.a && i.c === op.c) || (i.a === op.c && i.c === op.a))));
      s.items.push({ id: nextId(s, 'a'), kind: 'angle', name: `${op.a}${op.b}${op.c}`, a: op.a, b: op.b, c: op.c, degrees: d });
      return { ok: true, scene: s, note: `it measures ${fmt(d)}°` };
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
      if (!inFrame(s, t.B) || !inFrame(s, t.C)) return fail('That triangle does not fit on the grid. Use smaller sides, move the first point, or say "bigger grid".');
      setPoint(s, na, A);
      setPoint(s, nb, t.B);
      setPoint(s, nc, t.C);
      for (const [p, q] of [
        [na, nb],
        [nb, nc],
        [nc, na],
      ])
        if (!segmentBetween(s, p, q)) addSegment(s, p, q, 'line');
      push(s, { id: nextId(s, 'g'), kind: 'polygon', name: `${na}${nb}${nc}`, vertices: [na, nb, nc], shape: 'triangle', bare: true });
      return { ok: true, scene: s };
    }
    case 'polygon': {
      for (const n of op.names) if (!findPoint(s, n)) return fail(`There is no point ${n} yet.`);
      for (let k = 0; k < op.names.length; k++) {
        const p = op.names[k];
        const q = op.names[(k + 1) % op.names.length];
        if (!segmentBetween(s, p, q)) addSegment(s, p, q, 'line');
      }
      push(s, { id: nextId(s, 'g'), kind: 'polygon', name: op.names.join(''), vertices: [...op.names], shape: POLY_SHAPE[op.names.length] ?? 'polygon', bare: true });
      return { ok: true, scene: s };
    }
    case 'circle': {
      const c = resolve(s, op.center);
      if ('error' in c) return fail(c.error);
      const name = c.name ?? pointAt(s, c.pt);
      if (s.items.some((i) => i.kind === 'circle' && i.center === name && Math.abs(i.radius - op.radius) < 1e-9)) return fail('That circle is already drawn.');
      const item = push(s, { id: nextId(s, 'c'), kind: 'circle', name: `circle ${name}`, center: name, radius: op.radius });
      return { ok: true, scene: s, note: `this is ${shapeTag(item)}` };
    }
    case 'ellipse': {
      let center: Pt;
      let rx: number;
      let ry: number;
      let cname: string | undefined;
      if (op.box) {
        const a = resolve(s, op.box[0]);
        const b = resolve(s, op.box[1]);
        if ('error' in a) return fail(a.error);
        if ('error' in b) return fail(b.error);
        rx = Math.abs(b.pt.x - a.pt.x) / 2;
        ry = Math.abs(b.pt.y - a.pt.y) / 2;
        if (rx < 1e-9 || ry < 1e-9) return fail('Those corners are in a line. Pick the two opposite corners of the box the oval fits in, like B3 and H7.');
        center = tidy(midpoint(a.pt, b.pt));
      } else {
        const c = resolve(s, op.center!);
        if ('error' in c) return fail(c.error);
        center = c.pt;
        cname = c.name;
        rx = op.rx!;
        ry = op.ry!;
      }
      for (const p of [
        { x: center.x - rx, y: center.y - ry },
        { x: center.x + rx, y: center.y + ry },
      ])
        if (!inFrame(s, p)) return fail('That oval does not fit on the grid. Make it smaller, or say "bigger grid".');
      const name = cname ?? pointAt(s, center);
      const item = push(s, { id: nextId(s, 'o'), kind: 'ellipse', name: `oval ${name}`, center: name, rx, ry });
      return { ok: true, scene: s, note: `this is ${shapeTag(item)}` };
    }
    case 'arc': {
      const c = resolve(s, op.center);
      if ('error' in c) return fail(c.error);
      for (const p of [
        { x: c.pt.x - op.radius, y: c.pt.y - op.radius },
        { x: c.pt.x + op.radius, y: c.pt.y + op.radius },
      ])
        if (!inFrame(s, p) && op.semicircle) return fail('That semicircle does not fit on the grid. Make it smaller, or say "bigger grid".');
      const name = c.name ?? pointAt(s, c.pt);
      const item: SceneItem = { id: nextId(s, 'r'), kind: 'arc', name: `arc ${name}`, center: name, radius: op.radius, start: op.start, end: op.end };
      if (op.semicircle) item.semicircle = true;
      push(s, item);
      return { ok: true, scene: s, note: `this is ${shapeTag(item)}` };
    }
    case 'rectangle': {
      const a = resolve(s, op.from);
      const b = resolve(s, op.to);
      if ('error' in a) return fail(a.error);
      if ('error' in b) return fail(b.error);
      if (a.pt.x === b.pt.x || a.pt.y === b.pt.y) return fail('Those corners are in a line. Pick opposite corners, like B2 and F6.');
      const w = Math.abs(b.pt.x - a.pt.x);
      const h = Math.abs(b.pt.y - a.pt.y);
      if (op.square && Math.abs(w - h) > 1e-9) return fail(`Those corners make a ${fmt(w)} by ${fmt(h)} rectangle, not a square. Say "square at ${'ref' in op.from ? op.from.ref : 'B2'} side ${fmt(Math.min(w, h))}".`);
      const pts = [a.pt, { x: b.pt.x, y: a.pt.y }, b.pt, { x: a.pt.x, y: b.pt.y }];
      const vs = corners(s, pts, op.names);
      if ('error' in vs) return fail(vs.error);
      const item = push(s, { id: nextId(s, 'g'), kind: 'polygon', name: op.square ? 'square' : 'rectangle', vertices: vs, shape: op.square ? 'square' : 'rectangle' });
      return { ok: true, scene: s, note: `this is ${shapeTag(item)}` };
    }
    case 'rect_size': {
      const a = resolve(s, op.at);
      if ('error' in a) return fail(a.error);
      if (!(op.width > 0) || !(op.height > 0)) return fail('The sides should be more than 0.');
      const p = a.pt;
      const pts = [p, { x: p.x + op.width, y: p.y }, { x: p.x + op.width, y: p.y + op.height }, { x: p.x, y: p.y + op.height }].map(tidy);
      const vs = corners(s, pts, op.names);
      if ('error' in vs) return fail(vs.error);
      const square = !!op.square;
      const item = push(s, { id: nextId(s, 'g'), kind: 'polygon', name: square ? 'square' : 'rectangle', vertices: vs, shape: square ? 'square' : 'rectangle' });
      return { ok: true, scene: s, note: `this is ${shapeTag(item)}` };
    }
    case 'regular': {
      const c = resolve(s, op.center);
      if ('error' in c) return fail(c.error);
      const n = op.sides;
      const R = op.radius ?? op.side! / (2 * Math.sin(Math.PI / n));
      const start = n % 2 ? 90 : 90 + 180 / n;
      const pts = Array.from({ length: n }, (_, k) => {
        const t = ((start + (360 * k) / n) * Math.PI) / 180;
        return tidy({ x: c.pt.x + R * Math.cos(t), y: c.pt.y + R * Math.sin(t) });
      });
      const vs = corners(s, pts);
      if ('error' in vs) return fail(vs.error);
      const item = push(s, { id: nextId(s, 'g'), kind: 'polygon', name: POLY_SHAPE[n], vertices: vs, shape: POLY_SHAPE[n] ?? 'polygon' });
      return { ok: true, scene: s, note: `this is ${shapeTag(item)}, side ${fmt(2 * R * Math.sin(Math.PI / n))} cm` };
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
      const t = findTarget(s, op.target);
      if ('error' in t) return fail(t.error);
      const { at, of } = placeLabel(s, t, op.text);
      addLabel(s, op.text, at, of);
      return { ok: true, scene: s };
    }
    case 'label_all': {
      const parts = s.items.filter((i): i is Extract<SceneItem, { kind: 'symbol' }> => i.kind === 'symbol' && !s.items.some((l) => l.kind === 'label' && l.of === i.id));
      if (!parts.length)
        return fail(s.items.some((i) => i.kind === 'symbol') ? 'Every part already has a label.' : 'There are no circuit or optics parts to label. Say "label A nucleus" or "label line 1 as mirror".');
      for (const p of parts) {
        const text = SYMBOL_NAME[p.symbol];
        const { at, of } = placeLabel(s, { item: p }, text);
        addLabel(s, text, at, of);
      }
      return { ok: true, scene: s, note: parts.map((p) => SYMBOL_NAME[p.symbol]).join(', ') };
    }
    case 'move_label': {
      const l = s.items.find((i): i is LabelItem => i.kind === 'label' && i.text.toLowerCase() === op.text.toLowerCase());
      if (!l) return fail(`There is no label "${op.text}".`);
      const r = resolve(s, op.to);
      if ('error' in r) return fail(r.error);
      Object.assign(l, { x: r.pt.x, y: r.pt.y, align: 'center', valign: 'middle' });
      delete l.of;
      delete l.target;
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
    case 'grid': {
      if (s.frame.kind !== 'grid') return fail('The grid cannot change while the axes are drawn.');
      const now = gridSize(s.frame);
      if (op.hidden !== undefined) {
        s.frame = { ...s.frame, hidden: op.hidden || undefined };
        if (!op.hidden) delete s.frame.hidden;
        return { ok: true, scene: s };
      }
      let cols = op.cols ?? now.cols;
      let rows = op.rows ?? now.rows;
      if (op.change === 'bigger') {
        if (now.cols >= MAX_GRID && now.rows >= MAX_GRID) return fail(`The grid is already as big as it goes (${MAX_GRID} by ${MAX_GRID}).`);
        cols = Math.min(MAX_GRID, now.cols + 5);
        rows = Math.min(MAX_GRID, now.rows + 5);
      } else if (op.change === 'smaller') {
        if (now.cols <= MIN_GRID && now.rows <= MIN_GRID) return fail(`The grid is already as small as it goes (${MIN_GRID} by ${MIN_GRID}).`);
        cols = Math.max(MIN_GRID, now.cols - 5);
        rows = Math.max(MIN_GRID, now.rows - 5);
      }
      const fits = (p: { x: number; y: number }) => p.x <= cols + 0.5 && p.y <= rows + 0.5;
      const off = s.items.find((i) => ((i.kind === 'point' && !i.hidden) || i.kind === 'symbol') && !fits(i));
      if (off) return fail(`${describeItem(s, off)} would be off a ${cols} by ${rows} grid. Move or delete it first, or keep a bigger grid.`);
      s.frame = { ...s.frame, cols, rows };
      if (cols === 10) delete s.frame.cols;
      if (rows === 10) delete s.frame.rows;
      return { ok: true, scene: s, note: `columns A to ${'ABCDEFGHIJKLMNOPQRST'[cols - 1]}, rows 1 to ${rows}` };
    }
    case 'move': {
      const p = findPoint(s, op.name);
      if (!p) return fail(`There is no point ${op.name} to move.`);
      const r = resolve(s, op.to);
      if ('error' in r) return fail(r.error);
      p.x = r.pt.x;
      p.y = r.pt.y;
      replaceAttachedLabels(s);
      return { ok: true, scene: s };
    }
    case 'delete_shape': {
      const t = findTarget(s, op.target);
      if ('error' in t) return fail(t.error);
      if (!('item' in t)) return fail('Say which shape to delete, like "delete line 2" or "delete it".');
      const gone = t.item.id;
      s.items = s.items.filter((i) => i.id !== gone && !(i.kind === 'label' && i.of === gone));
      if (s.last === gone) delete s.last;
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
              ((i.kind === 'circle' || i.kind === 'ellipse' || i.kind === 'arc') && i.center === a) ||
              (i.kind === 'angle' && [i.a, i.b, i.c].includes(a)) ||
              (i.kind === 'polygon' && i.vertices.includes(a)) ||
              (i.kind === 'label' && i.of === `point:${a}`)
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
      push(s, item);
      return { ok: true, scene: s };
    }
    case 'principal_axis': {
      if (s.frame.kind !== 'grid') return fail('The principal axis needs the grid, not axes.');
      const { cols, rows } = gridSize(s.frame);
      const y = op.row ?? Math.ceil(rows / 2);
      addSegment(s, pointAt(s, { x: 0.5, y }), pointAt(s, { x: cols + 0.5, y }), 'construction');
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
  for (let k = 0; k < 400 && !inFrame(s, p); k++) p = { x: from.x + (p.x - from.x) * 0.98, y: from.y + (p.y - from.y) * 0.98 };
  return tidy(p);
}

/** "arrow A to B" means a flowchart arrow when A and B are flowchart boxes. */
export function toFlowArrow(scene: Scene, op: DiagramOp): DiagramOp {
  if (op.op !== 'segment' || op.style !== 'arrow' || !('point' in op.from) || !('point' in op.to)) return op;
  const box = (n: string) => scene.items.some((i) => i.kind === 'fnode' && i.name === n);
  if (box(op.from.point) && box(op.to.point)) return { op: 'flow_arrow', from: op.from.point, to: op.to.point, label: op.label };
  return op;
}

// ---------- spoken description ("describe the diagram") ----------

function where(s: Scene, p: Pt): string {
  if (s.frame.kind === 'grid') {
    const { cols, rows } = gridSize(s.frame);
    if (Number.isInteger(p.x) && Number.isInteger(p.y) && p.x >= 1 && p.y >= 1 && p.x <= cols && p.y <= rows) return `${'ABCDEFGHIJKLMNOPQRST'[p.x - 1]}${p.y}`;
  }
  return `(${fmt(p.x)}, ${fmt(p.y)})`;
}

function pointName(s: Scene, n: string): string {
  const p = findPoint(s, n);
  if (!p) return n;
  return n.startsWith('_') ? where(s, p) : `point ${n}`;
}

function describeItem(s: Scene, i: SceneItem): string {
  const tag = shapeTag(i);
  const P = (n: string) => findPoint(s, n)!;
  switch (i.kind) {
    case 'point':
      return i.name.startsWith('_') || i.name.startsWith('(') ? `A point at ${where(s, i)}` : `Point ${i.name} at ${where(s, i)}`;
    case 'segment': {
      const len = fmt(dist(P(i.from), P(i.to)));
      const kind = i.style === 'construction' ? 'A construction line' : i.style === 'dashed' ? `Dashed ${tag}` : tag ? capital(tag) : 'A line';
      return `${kind} from ${pointName(s, i.from)} to ${pointName(s, i.to)}, ${len} centimetres`;
    }
    case 'circle':
      return `${capital(tag ?? 'circle')}, centre ${pointName(s, i.center)}, radius ${fmt(i.radius)}`;
    case 'ellipse':
      return `${capital(tag ?? 'oval')}, centre ${pointName(s, i.center)}, ${fmt(i.rx * 2)} wide and ${fmt(i.ry * 2)} high`;
    case 'arc':
      return `${capital(tag ?? 'arc')}, centre ${pointName(s, i.center)}, radius ${fmt(i.radius)}${i.semicircle ? '' : `, from ${fmt(i.start)} to ${fmt(i.end)} degrees`}`;
    case 'polygon': {
      const named = i.vertices.every((v) => !v.startsWith('_'));
      return `${capital(tag ?? 'shape')}${named ? ` ${i.vertices.join('')}` : `, corners ${i.vertices.map((v) => where(s, P(v))).join(', ')}`}`;
    }
    case 'angle':
      return `Angle ${i.name}, ${fmt(i.degrees)} degrees`;
    case 'label':
      return `The label "${i.text}"${labelOf(s, i)}`;
    case 'plot':
      return `The graph of ${i.latex.replace(/\^\{?2\}?/g, ' squared').replace(/[{}\\]/g, '')}`;
    case 'symbol':
      return `${capital(SYMBOL_NAME[i.symbol])}${tag && s.items.filter((x) => shapeWord(x) === shapeWord(i)).length > 1 ? ` ${i.num}` : ''} at ${where(s, i)}${i.vertical ? ', standing upright' : ''}`;
    case 'fnode':
      return `Box ${i.name}: ${i.text}`;
    case 'fedge':
      return `An arrow from box ${i.from} to box ${i.to}${i.label ? `, labelled ${i.label}` : ''}`;
  }
}

function labelOf(s: Scene, l: LabelItem): string {
  if (!l.of) return ` at ${where(s, l)}`;
  if (l.of.startsWith('point:')) return ` next to point ${l.of.slice(6)}`;
  const item = s.items.find((i) => i.id === l.of);
  const tag = item && (item.kind === 'symbol' ? `the ${SYMBOL_NAME[item.symbol]}` : shapeTag(item));
  return tag ? ` on ${tag}` : '';
}

const capital = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/** A plain-English description of the whole drawing, for reading aloud and for screen readers. */
export function describeScene(s: Scene): string {
  const frame =
    s.frame.kind === 'axes'
      ? `The drawing is on a pair of axes, x from ${s.frame.xmin} to ${s.frame.xmax} and y from ${s.frame.ymin} to ${s.frame.ymax}.`
      : `The drawing is on a ${gridSize(s.frame).cols} by ${gridSize(s.frame).rows} grid${s.frame.hidden ? ', with the grid hidden' : ''}.`;
  const items = s.items.filter((i) => !(i.kind === 'point' && i.hidden));
  if (!items.length) return `${frame} Nothing is drawn yet.`;
  return [frame, ...items.map((i) => `${describeItem(s, i)}.`)].join(' ');
}
