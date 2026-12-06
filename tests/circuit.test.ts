import { describe, expect, it } from 'vitest';
import { emptyScene, Scene, SceneItem } from '../shared/scene';
import { parseDiagramCommand } from '../web/src/interpreter/diagram/parser';
import { applyOp, describeScene, findPoint, toFlowArrow } from '../web/src/interpreter/diagram/scene-ops';
import { terminals } from '../web/src/interpreter/diagram/circuit';

// Circuits by voice: parts placed beside each other, wired by Bolpen ("connect them in series",
// "voltmeter across the resistor"), and moved, turned or deleted with their wires following.

const op = (t: string) => {
  const r = parseDiagramCommand(t);
  if (!r.ok) throw new Error(`no parse: ${t}: ${r.hint}`);
  return r.op;
};

function run(s: Scene, cmd: string) {
  return applyOp(s, toFlowArrow(s, op(cmd)));
}

function draw(...cmds: string[]): Scene {
  let s = emptyScene();
  for (const c of cmds) {
    const r = run(s, c);
    if (!r.ok) throw new Error(`${c}: ${r.error}`);
    s = r.scene;
  }
  return s;
}

const fails = (s: Scene, cmd: string) => {
  const r = run(s, cmd);
  return r.ok ? null : r.error;
};

type Sym = Extract<SceneItem, { kind: 'symbol' }>;
const part = (s: Scene, symbol: string) => s.items.find((i): i is Sym => i.kind === 'symbol' && i.symbol === symbol)!;
const at = (p: Sym) => ({ x: p.x, y: p.y });

/** Bolpen's wires as straight pieces in board coordinates. */
function wires(s: Scene) {
  const ids = new Set((s.links ?? []).flatMap((l) => l.wires.flat()));
  return s.items
    .filter((i): i is Extract<SceneItem, { kind: 'segment' }> => i.kind === 'segment' && ids.has(i.id))
    .map((w) => [findPoint(s, w.from)!, findPoint(s, w.to)!] as const);
}

/** Every check a textbook drawing passes: wires at right angles, never through a part, every part joined at both ends. */
function checkNeat(s: Scene) {
  const ws = wires(s);
  for (const [a, b] of ws) expect(a.x === b.x || a.y === b.y).toBe(true);
  const parts = s.items.filter((i): i is Sym => i.kind === 'symbol');
  for (const p of parts) {
    const [hu, hv] = p.vertical ? [0.42, 0.5] : [0.5, 0.42];
    for (const [a, b] of ws) {
      const through =
        a.y === b.y
          ? a.y > p.y - hv + 1e-6 && a.y < p.y + hv - 1e-6 && Math.max(a.x, b.x) > p.x - hu + 1e-6 && Math.min(a.x, b.x) < p.x + hu - 1e-6
          : a.x > p.x - hu + 1e-6 && a.x < p.x + hu - 1e-6 && Math.max(a.y, b.y) > p.y - hv + 1e-6 && Math.min(a.y, b.y) < p.y + hv - 1e-6;
      expect(through, `a wire runs through the ${p.symbol}`).toBe(false);
    }
    for (const t of terminals(p)) {
      const joined = ws.some(([a, b]) => (a.x === t.pt.x && a.y === t.pt.y) || (b.x === t.pt.x && b.y === t.pt.y));
      expect(joined, `${p.symbol} ${t.key} is not wired`).toBe(true);
    }
  }
}

describe('new circuit parts', () => {
  it.each<[string, string, Record<string, unknown>?]>([
    ['rheostat at E5', 'rheostat'],
    ['variable resistor at E5', 'rheostat'],
    ['diode at E5', 'diode'],
    ['LED at E5', 'led'],
    ['light emitting diode at E5', 'led'],
    ['fuse at E5', 'fuse'],
    ['capacitor at E5', 'capacitor'],
    ['earth at E5', 'earth'],
    ['galvanometer at E5', 'galvanometer'],
  ])('%s', (said, symbol) => {
    expect(op(said)).toEqual({ op: 'symbol', symbol, at: { ref: 'E5' } });
    expect(draw(said).items.some((i) => i.kind === 'symbol' && i.symbol === symbol)).toBe(true);
  });
  it('labels them with their names', () => {
    const s = draw('LED at C5', 'rheostat at G5', 'label all parts');
    expect(s.items.filter((i) => i.kind === 'label').map((l) => (l as { text: string }).text)).toEqual(['LED', 'rheostat']);
  });
});

describe('placing beside what is drawn', () => {
  it('three squares to the right, unless a distance is said', () => {
    expect(op('resistor to the right of the cell')).toEqual({ op: 'symbol', symbol: 'resistor', at: { rel: 'right', of: { shape: 'cell' } } });
    const s = draw('cell at C7', 'resistor to the right of the cell', 'bulb 2 squares below the resistor', 'ammeter left of it');
    expect(at(part(s, 'resistor'))).toEqual({ x: 6, y: 7 });
    expect(at(part(s, 'bulb'))).toEqual({ x: 6, y: 5 });
    expect(at(part(s, 'ammeter'))).toEqual({ x: 3, y: 5 });
  });
  it('"to the right" alone means beside the last thing drawn', () => {
    const s = draw('cell at C7', 'resistor to the right', 'bulb on the right');
    expect(at(part(s, 'bulb'))).toEqual({ x: 9, y: 7 });
  });
  it('halfway between two places', () => {
    expect(at(part(draw('switch between B5 and H5'), 'switch'))).toEqual({ x: 5, y: 5 });
  });
  it('a point beside another point', () => {
    const s = draw('point P at C3', 'point Q 2 squares above P');
    expect(findPoint(s, 'Q')).toMatchObject({ x: 3, y: 5 });
  });
  it('beside an upright part, along it, stays upright', () => {
    const s = draw('cell at B5 vertical', 'switch above the cell');
    expect(part(s, 'switch').vertical).toBe(true);
  });
  it('says so when it would go off the grid or onto another part', () => {
    const s = draw('cell at H5');
    expect(fails(s, 'resistor to the right of the cell')).toMatch(/off the grid/);
    expect(fails(draw('cell at C5', 'bulb at F5'), 'resistor to the right of the cell')).toMatch(/bulb is already there/);
    expect(fails(emptyScene(), 'resistor to the right of the cell')).toMatch(/no cell/);
  });
});

describe('connect them in series', () => {
  // The demo circuit: three parts in a row, an ammeter below, joined in one loop, then a voltmeter across the resistor.
  const demo = ['cell at C7', 'resistor to the right of the cell', 'bulb to the right of the resistor', 'ammeter below the resistor'];

  it('parses the ways people say it', () => {
    for (const said of ['connect them in series', 'connect all in series', 'join them together', 'complete the circuit', 'connect everything', 'wire them up in series'])
      expect(op(said), said).toEqual({ op: 'connect', loop: true });
    expect(op('connect the cell the resistor and the bulb in series')).toEqual({ op: 'connect', parts: [{ shape: 'cell' }, { shape: 'resistor' }, { shape: 'bulb' }], loop: true });
    expect(op('connect the cell to the resistor')).toEqual({ op: 'connect', parts: [{ shape: 'cell' }, { shape: 'resistor' }], loop: false });
    // Between two points it is still a plain wire.
    expect(op('connect A to B')).toMatchObject({ op: 'segment', style: 'wire' });
    expect(op('wire from B3 to I3')).toMatchObject({ op: 'segment', style: 'wire' });
  });

  it('one neat loop through every part, at right angles, never through a part', () => {
    const s = draw(...demo, 'connect them in series');
    expect(s.links).toHaveLength(1);
    expect(s.links![0]).toMatchObject({ kind: 'series' });
    expect(s.links![0].pairs).toHaveLength(4);
    checkNeat(s);
    // The loop is the rectangle a textbook draws: no wire leaves the box around the parts by more than a square.
    for (const [a, b] of wires(s)) for (const p of [a, b]) expect(p.x >= 2.5 && p.x <= 9.5 && p.y >= 4 && p.y <= 7).toBe(true);
  });

  it('a single row closes round underneath', () => {
    const s = draw('cell at C5', 'resistor to the right of the cell', 'bulb to the right of the resistor', 'connect them in series');
    checkNeat(s);
    expect(Math.min(...wires(s).flatMap(([a, b]) => [a.y, b.y]))).toBeLessThan(5);
  });

  it('parts named one pair at a time, then "complete the circuit"', () => {
    let s = draw('cell at C7', 'resistor at F7', 'bulb at F4', 'connect the cell to the resistor', 'connect the resistor to the bulb');
    expect(s.links!.map((l) => l.kind)).toEqual(['chain', 'chain']);
    s = draw('cell at C7', 'resistor at F7', 'bulb at F4', 'connect the cell to the resistor', 'connect the resistor to the bulb', 'complete the circuit');
    checkNeat(s);
    expect(fails(s, 'complete the circuit')).toMatch(/already wired/);
  });

  it('a voltmeter across the resistor: placed outside the loop, in parallel', () => {
    const s = draw(...demo, 'connect them in series', 'voltmeter across the resistor');
    const v = part(s, 'voltmeter');
    expect(at(v)).toEqual({ x: 6, y: 9 });
    expect(s.links!.map((l) => l.kind)).toEqual(['series', 'across']);
    checkNeat(s);
    expect(describeScene(s)).toContain('The voltmeter is connected across the resistor');
    expect(describeScene(s)).toContain('The cell, resistor, bulb and ammeter are connected in series');
    // Wire pieces are not read out one by one.
    expect(describeScene(s)).not.toMatch(/Wire \d/);
  });

  it('a voltmeter already placed is wired where it is', () => {
    const s = draw(...demo, 'connect them in series', 'voltmeter at F10', 'voltmeter across the resistor');
    expect(at(part(s, 'voltmeter'))).toEqual({ x: 6, y: 10 });
    checkNeat(s);
  });

  it('wires follow a part that moves or turns', () => {
    let s = draw(...demo, 'connect them in series');
    const r = run(s, 'move the ammeter 1 square down');
    expect(r.ok).toBe(true);
    s = (r as { scene: Scene }).scene;
    expect(at(part(s, 'ammeter'))).toEqual({ x: 6, y: 3 });
    checkNeat(s);
    s = draw(...demo, 'connect them in series', 'turn the bulb');
    expect(part(s, 'bulb').vertical).toBe(true);
    checkNeat(s);
  });

  it('deleting a part takes its wires with it', () => {
    const s = draw(...demo, 'connect them in series', 'delete the bulb');
    expect(s.links).toHaveLength(1);
    expect(s.links![0]).toMatchObject({ kind: 'chain' });
    expect(s.links![0].pairs).toHaveLength(2);
  });

  it('wires are not numbered, so the board shows no "wire 7" tags', () => {
    const s = draw(...demo, 'connect them in series');
    expect(s.items.filter((i) => i.kind === 'segment').every((i) => !('num' in i && i.num))).toBe(true);
  });
});

describe('moving, resizing and turning', () => {
  it('moves anything by so many squares, or to a place', () => {
    expect(op('move it 2 squares right')).toEqual({ op: 'shift', target: { last: true }, by: { dx: 2, dy: 0 } });
    expect(op('move the bulb up 3')).toEqual({ op: 'shift', target: { shape: 'bulb' }, by: { dx: 0, dy: 3 } });
    expect(op('move P 2 squares left')).toEqual({ op: 'shift', target: { point: 'P' }, by: { dx: -2, dy: 0 } });
    expect(op('move P to D5')).toEqual({ op: 'move', name: 'P', to: { ref: 'D5' } });
    let s = draw('circle centre E5 radius 2', 'move it 2 squares right');
    const c = s.items.find((i) => i.kind === 'circle')!;
    expect(findPoint(s, (c as { center: string }).center)).toMatchObject({ x: 7, y: 5 });
    s = draw('cell at C5', 'bulb at H5', 'move the bulb below the cell');
    expect(at(part(s, 'bulb'))).toEqual({ x: 3, y: 2 });
    s = draw('rectangle from B2 to D4', 'move the rectangle 1 square up');
    expect(s.items.filter((i) => i.kind === 'point' && i.hidden).map((p) => (p as { y: number }).y).sort()).toEqual([3, 3, 5, 5]);
  });
  it('makes shapes bigger and smaller', () => {
    expect(op('make it bigger')).toEqual({ op: 'resize', target: { last: true }, change: 'bigger' });
    expect(op('make circle 1 smaller')).toEqual({ op: 'resize', target: { shape: 'circle', n: 1 }, change: 'smaller' });
    const s = draw('circle centre E5 radius 2', 'make it bigger');
    expect((s.items.find((i) => i.kind === 'circle') as { radius: number }).radius).toBe(3);
    expect(fails(draw('resistor at E5'), 'make the resistor bigger')).toMatch(/standard size/);
    // "bigger grid" is still the grid.
    expect(op('make the grid bigger')).toEqual({ op: 'grid', change: 'bigger' });
  });
  it('turns parts upright or flat', () => {
    expect(op('make the resistor vertical')).toEqual({ op: 'orient', target: { shape: 'resistor' }, vertical: true });
    expect(op('turn it')).toEqual({ op: 'orient', target: { last: true } });
    expect(op('stand the bulb up')).toEqual({ op: 'orient', target: { shape: 'bulb' }, vertical: true });
    expect(part(draw('resistor at E5', 'turn it'), 'resistor').vertical).toBe(true);
    expect(fails(draw('convex lens at E5'), 'turn the lens')).toMatch(/upright/);
  });
});

describe('in diagram mode, a drawing command is not read as a near-miss command', () => {
  const ctx = { mode: 'diagram' as const, lang: 'en' as const, paused: false, awaiting: null, spelling: false, options: 0 };
  it('"turn the bulb" turns the bulb; "turn the page" still goes to the next question', async () => {
    const { interpret } = await import('../web/src/interpreter');
    expect(interpret('turn the bulb', ctx)).toMatchObject({ type: 'diagram', op: { op: 'orient' } });
    expect(interpret('turn the page', ctx)).toMatchObject({ type: 'command', id: 'next' });
    expect(interpret('go to next questions', ctx)).toMatchObject({ type: 'command', id: 'next' });
    expect(interpret('undo', ctx)).toMatchObject({ type: 'command', id: 'undo' });
  });
});
