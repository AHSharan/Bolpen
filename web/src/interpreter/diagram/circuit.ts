import { gridSize, type Link, type Scene, type SceneItem, type SymbolKind } from '@shared/scene';
import type { Pt } from './geometry';

// Wires between circuit parts, laid out by Bolpen: "connect them in series", "connect the cell to
// the resistor", "voltmeter across the resistor". The student decides which parts and where they
// sit; Bolpen only draws the wires, straight and at right angles, the way a textbook does. Every
// route is checked so a wire never runs through a part or along another wire.

type Sym = Extract<SceneItem, { kind: 'symbol' }>;

/** Parts that go in a circuit (lenses, mirrors and prisms do not). */
export const CIRCUIT_PARTS = new Set<SymbolKind>([
  'cell', 'battery', 'resistor', 'bulb', 'switch', 'key', 'ammeter', 'voltmeter', 'galvanometer', 'rheostat', 'diode', 'led', 'fuse', 'capacitor', 'earth',
]);

export const isPart = (i: SceneItem): i is Sym => i.kind === 'symbol' && CIRCUIT_PARTS.has(i.symbol);

export interface Terminal {
  key: string;
  pt: Pt;
  /** The way the lead points, out of the part. */
  face: Pt;
}

/** Where wires join a part: both ends of its leads (an earth has one, at the top). */
export function terminals(p: Sym): Terminal[] {
  if (p.symbol === 'earth') return [{ key: `${p.id}:0`, pt: { x: p.x, y: p.y + 0.5 }, face: { x: 0, y: 1 } }];
  return p.vertical
    ? [
        { key: `${p.id}:0`, pt: { x: p.x, y: p.y - 0.5 }, face: { x: 0, y: -1 } },
        { key: `${p.id}:1`, pt: { x: p.x, y: p.y + 0.5 }, face: { x: 0, y: 1 } },
      ]
    : [
        { key: `${p.id}:0`, pt: { x: p.x - 0.5, y: p.y }, face: { x: -1, y: 0 } },
        { key: `${p.id}:1`, pt: { x: p.x + 0.5, y: p.y }, face: { x: 1, y: 0 } },
      ];
}

export function terminalByKey(s: Scene, key: string): Terminal | null {
  const [id] = key.split(':');
  const p = s.items.find((i) => i.id === id);
  return p && isPart(p) ? terminals(p).find((t) => t.key === key) ?? null : null;
}

type Box = { x0: number; x1: number; y0: number; y1: number };

/** The space a part's drawing fills. Wires may touch its edge but never cross it. */
function body(p: Sym): Box {
  if (p.symbol === 'earth') return { x0: p.x - 0.36, x1: p.x + 0.36, y0: p.y - 0.36, y1: p.y + 0.5 };
  const along = 0.5;
  const across = 0.42;
  return p.vertical ? { x0: p.x - across, x1: p.x + across, y0: p.y - along, y1: p.y + along } : { x0: p.x - along, x1: p.x + along, y0: p.y - across, y1: p.y + across };
}

type Leg = [Pt, Pt];
const E = 1e-6;
const same = (a: Pt, b: Pt) => Math.abs(a.x - b.x) < E && Math.abs(a.y - b.y) < E;
const len = (l: Leg) => Math.abs(l[1].x - l[0].x) + Math.abs(l[1].y - l[0].y);

function legsOf(route: Pt[]): Leg[] {
  const out: Leg[] = [];
  for (let k = 0; k + 1 < route.length; k++) if (!same(route[k], route[k + 1])) out.push([route[k], route[k + 1]]);
  return out;
}

/** Drops repeated corners and corners on a straight run. */
function tidyRoute(route: Pt[]): Pt[] {
  const pts = route.filter((p, k) => k === 0 || !same(p, route[k - 1]));
  return pts.filter((p, k) => {
    if (k === 0 || k === pts.length - 1) return true;
    const a = pts[k - 1];
    const b = pts[k + 1];
    return !((Math.abs(a.x - p.x) < E && Math.abs(b.x - p.x) < E) || (Math.abs(a.y - p.y) < E && Math.abs(b.y - p.y) < E));
  });
}

function hitsBox(l: Leg, b: Box): boolean {
  const [a, c] = l;
  if (Math.abs(a.y - c.y) < E) {
    // horizontal
    return a.y > b.y0 + E && a.y < b.y1 - E && Math.max(a.x, c.x) > b.x0 + E && Math.min(a.x, c.x) < b.x1 - E;
  }
  return a.x > b.x0 + E && a.x < b.x1 - E && Math.max(a.y, c.y) > b.y0 + E && Math.min(a.y, c.y) < b.y1 - E;
}

/** Two legs running along each other (sharing more than a point). */
function overlaps(p: Leg, q: Leg): boolean {
  const ph = Math.abs(p[0].y - p[1].y) < E;
  const qh = Math.abs(q[0].y - q[1].y) < E;
  if (ph !== qh) return false;
  if (ph) {
    if (Math.abs(p[0].y - q[0].y) > E) return false;
    return Math.min(Math.max(p[0].x, p[1].x), Math.max(q[0].x, q[1].x)) - Math.max(Math.min(p[0].x, p[1].x), Math.min(q[0].x, q[1].x)) > E;
  }
  if (Math.abs(p[0].x - q[0].x) > E) return false;
  return Math.min(Math.max(p[0].y, p[1].y), Math.max(q[0].y, q[1].y)) - Math.max(Math.min(p[0].y, p[1].y), Math.min(q[0].y, q[1].y)) > E;
}

/** A horizontal and a vertical leg crossing in the middle of both (not a joint). */
function crosses(p: Leg, q: Leg): boolean {
  const ph = Math.abs(p[0].y - p[1].y) < E;
  const qh = Math.abs(q[0].y - q[1].y) < E;
  if (ph === qh) return false;
  const [h, v] = ph ? [p, q] : [q, p];
  const y = h[0].y;
  const x = v[0].x;
  return x > Math.min(h[0].x, h[1].x) + E && x < Math.max(h[0].x, h[1].x) - E && y > Math.min(v[0].y, v[1].y) + E && y < Math.max(v[0].y, v[1].y) - E;
}

export interface Board {
  bodies: Box[];
  /** Wires already on the board (and those laid earlier in this plan). */
  wires: Leg[];
  frame: Box;
}

export function boardOf(s: Scene, skipWires: Set<string> = new Set()): Board {
  const pt = (n: string) => s.items.find((i): i is Extract<SceneItem, { kind: 'point' }> => i.kind === 'point' && i.name === n);
  const wires: Leg[] = [];
  for (const i of s.items) {
    if (i.kind !== 'segment' || skipWires.has(i.id)) continue;
    const a = pt(i.from);
    const b = pt(i.to);
    // Only straight across or up-and-down wires can be checked exactly; slanted lines are left alone.
    if (a && b && (Math.abs(a.x - b.x) < E || Math.abs(a.y - b.y) < E)) wires.push([{ x: a.x, y: a.y }, { x: b.x, y: b.y }]);
  }
  const { cols, rows } = gridSize(s.frame);
  const frame = s.frame.kind === 'grid' ? { x0: 0.5, x1: cols + 0.5, y0: 0.5, y1: rows + 0.5 } : { x0: s.frame.xmin, x1: s.frame.xmax, y0: s.frame.ymin, y1: s.frame.ymax };
  return { bodies: s.items.filter(isPart).map(body), wires, frame };
}

const BLOCKED = 1000;

/** How bad a route is: its length, its bends, leads left sideways, and anything it runs into. */
function cost(route: Pt[], a: Terminal, b: Terminal, board: Board): number {
  const legs = legsOf(route);
  if (!legs.length) return 0;
  const f = board.frame;
  if (route.some((p) => p.x < f.x0 - E || p.x > f.x1 + E || p.y < f.y0 - E || p.y > f.y1 + E)) return Infinity;
  let c = legs.reduce((t, l) => t + len(l), 0) + 1.5 * (legs.length - 1);
  const dir = (l: Leg) => ({ x: Math.sign(l[1].x - l[0].x), y: Math.sign(l[1].y - l[0].y) });
  const first = dir(legs[0]);
  const last = dir(legs[legs.length - 1]);
  // A wire should leave a lead straight on; going off sideways is allowed, but is a little worse.
  if (first.x !== a.face.x || first.y !== a.face.y) c += 2;
  if (last.x !== -b.face.x || last.y !== -b.face.y) c += 2;
  for (const l of legs) {
    for (const box of board.bodies) if (hitsBox(l, box)) c += BLOCKED;
    for (const w of board.wires) {
      if (overlaps(l, w)) c += BLOCKED / 2;
      else if (crosses(l, w)) c += 30;
    }
  }
  // A wire must not run back along itself.
  for (let k = 0; k < legs.length; k++) for (let j = k + 2; j < legs.length; j++) if (overlaps(legs[k], legs[j]) || crosses(legs[k], legs[j])) c += BLOCKED / 2;
  return c;
}

/** Ways to run a wire from a to b at right angles: straight, one bend, or out to a side channel and back. */
function routesBetween(a: Terminal, b: Terminal, board: Board): Pt[][] {
  const p = a.pt;
  const q = b.pt;
  const out: Pt[][] = [];
  if (Math.abs(p.x - q.x) < E || Math.abs(p.y - q.y) < E) out.push([p, q]);
  out.push([p, { x: q.x, y: p.y }, q], [p, { x: p.x, y: q.y }, q]);
  const ys = new Set<number>();
  const xs = new Set<number>();
  for (const k of [0.5, 1, 1.5, 2, 3]) {
    // Below before above: a textbook runs the return wire along the bottom.
    for (const v of [p.y, q.y]) {
      ys.add(v - k);
      ys.add(v + k);
    }
    for (const v of [p.x, q.x]) {
      xs.add(v + k);
      xs.add(v - k);
    }
  }
  for (const box of board.bodies) {
    for (const k of [1, 2]) {
      ys.add(box.y1 + k - 0.42);
      ys.add(box.y0 - k + 0.42);
      xs.add(box.x1 + k - 0.42);
      xs.add(box.x0 - k + 0.42);
    }
  }
  const round = (v: number) => Math.round(v * 2) / 2;
  for (const y of ys) out.push([p, { x: p.x, y: round(y) }, { x: q.x, y: round(y) }, q]);
  for (const x of xs) out.push([p, { x: round(x), y: p.y }, { x: round(x), y: q.y }, q]);
  return out.map(tidyRoute);
}

/** The best way to wire terminal a to terminal b on this board, with its cost. */
export function bestRoute(a: Terminal, b: Terminal, board: Board): { route: Pt[]; cost: number } {
  let best: { route: Pt[]; cost: number } = { route: [a.pt, b.pt], cost: Infinity };
  for (const r of routesBetween(a, b, board)) {
    const c = cost(r, a, b, board);
    if (c < best.cost) best = { route: r, cost: c };
  }
  return best;
}

/** One stretch of wire to lay: from one terminal to another. */
export interface Planned {
  from: Terminal;
  to: Terminal;
  route: Pt[];
}

/** Something wires join as one: a single part, or parts already wired in a row, with its two free ends. */
export interface Unit {
  ids: string[];
  name: string;
  ends: Terminal[];
  at: Pt;
}

/** Terminals already taken by wires (by Bolpen's links, or a wire drawn by hand that ends there). */
export function usedTerminals(s: Scene, skipLink?: string): Set<string> {
  const used = new Set<string>();
  for (const l of s.links ?? []) {
    if (l.id === skipLink) continue;
    for (const [a, b] of l.pairs) {
      // A meter across a part takes its own terminals; the part's ends are only joined to.
      if (l.kind === 'across') {
        if (a.startsWith(`${l.parts[0]}:`)) used.add(a);
        if (b.startsWith(`${l.parts[0]}:`)) used.add(b);
      } else {
        used.add(a);
        used.add(b);
      }
    }
  }
  const linkWires = new Set((s.links ?? []).flatMap((l) => l.wires.flat()));
  const pt = (n: string) => s.items.find((i): i is Extract<SceneItem, { kind: 'point' }> => i.kind === 'point' && i.name === n);
  const handWires = s.items.filter((i): i is Extract<SceneItem, { kind: 'segment' }> => i.kind === 'segment' && i.style === 'wire' && !linkWires.has(i.id));
  for (const p of s.items.filter(isPart)) {
    for (const t of terminals(p)) {
      for (const w of handWires) {
        const a = pt(w.from);
        const b = pt(w.to);
        if (!a || !b) continue;
        // A wire ending at the lead, or a part sitting on a wire drawn first (the wire runs under it).
        const onWire = Math.abs(a.x - b.x) < E ? Math.abs(t.pt.x - a.x) < E && t.pt.y >= Math.min(a.y, b.y) - E && t.pt.y <= Math.max(a.y, b.y) + E : Math.abs(t.pt.y - a.y) < E && t.pt.x >= Math.min(a.x, b.x) - E && t.pt.x <= Math.max(a.x, b.x) + E;
        if (same(a, t.pt) || same(b, t.pt) || onWire) used.add(t.key);
      }
    }
  }
  return used;
}

const ANGLE = (u: Unit, c: Pt) => Math.atan2(u.at.y - c.y, u.at.x - c.x);

/**
 * Wires for a chain of units (loop = also back from the last to the first). Tries which end of
 * each unit goes in and which goes out, in the order given and in the order round the middle,
 * and keeps the neatest. Null when no layout avoids running through a part.
 */
export function planWires(units: Unit[], loop: boolean, board: Board): Planned[] | null {
  const centre = { x: units.reduce((t, u) => t + u.at.x, 0) / units.length, y: units.reduce((t, u) => t + u.at.y, 0) / units.length };
  const orders = [units];
  if (loop && units.length > 2) orders.push([...units].sort((p, q) => ANGLE(q, centre) - ANGLE(p, centre)));
  let best: { plan: Planned[]; cost: number } | null = null;
  for (const order of orders) {
    // Which end is "in" for each unit: bit k of the mask. Chain ends need only one free end.
    const n = order.length;
    const masks = 1 << Math.min(n, 10);
    for (let m = 0; m < masks; m++) {
      const ins: Terminal[] = [];
      const outs: Terminal[] = [];
      let skip = false;
      for (let k = 0; k < n; k++) {
        const ends = order[k].ends;
        const bit = (m >> k) & 1;
        const needIn = loop || k > 0;
        const needOut = loop || k < n - 1;
        if (ends.length === 1) {
          if (needIn && needOut) {
            skip = true;
            break;
          }
          if (bit) {
            skip = true; // one end: only one way round
            break;
          }
          ins.push(ends[0]);
          outs.push(ends[0]);
        } else {
          ins.push(ends[bit]);
          outs.push(ends[1 - bit]);
        }
      }
      if (skip) continue;
      const laid: Leg[] = [];
      const plan: Planned[] = [];
      let total = 0;
      const steps = loop ? n : n - 1;
      for (let k = 0; k < steps; k++) {
        const from = outs[k];
        const to = ins[(k + 1) % n];
        const r = bestRoute(from, to, { ...board, wires: [...board.wires, ...laid] });
        total += r.cost;
        if (best && total >= best.cost) break;
        plan.push({ from, to, route: r.route });
        laid.push(...legsOf(r.route));
      }
      if (plan.length === steps && (!best || total < best.cost)) best = { plan, cost: total };
    }
  }
  return best && best.cost < BLOCKED ? best.plan : null;
}

/** A meter's two terminals joined to the two ends of a part: the pairing with the neater wires. */
export function planAcross(meter: Terminal[], part: Terminal[], board: Board): Planned[] | null {
  let best: { plan: Planned[]; cost: number } | null = null;
  for (const [m0, m1] of [
    [meter[0], meter[1]],
    [meter[1], meter[0]],
  ]) {
    const r0 = bestRoute(part[0], m0, board);
    const r1 = bestRoute(part[1], m1, { ...board, wires: [...board.wires, ...legsOf(r0.route)] });
    const c = r0.cost + r1.cost;
    if (!best || c < best.cost)
      best = {
        plan: [
          { from: part[0], to: m0, route: r0.route },
          { from: part[1], to: m1, route: r1.route },
        ],
        cost: c,
      };
  }
  return best && best.cost < BLOCKED ? best.plan : null;
}

export type { Link };
