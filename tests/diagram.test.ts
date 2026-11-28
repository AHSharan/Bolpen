import { describe, expect, it } from 'vitest';
import { emptyScene, Scene } from '../shared/scene';
import { parseDiagramCommand } from '../web/src/interpreter/diagram/parser';
import { applyOp, findPoint, toFlowArrow } from '../web/src/interpreter/diagram/scene-ops';
import { angleAt, dist, foot, tangentPoints, triangleSSS } from '../web/src/interpreter/diagram/geometry';
import { refToXY, xyToRef } from '../web/src/interpreter/diagram/grid';

const op = (t: string) => {
  const r = parseDiagramCommand(t);
  if (!r.ok) throw new Error(`no parse: ${t}: ${r.hint}`);
  return r.op;
};
const hint = (t: string) => {
  const r = parseDiagramCommand(t);
  return r.ok ? null : r.hint;
};

/** Runs commands in order on a fresh scene, failing loudly on any error. */
function draw(...cmds: string[]): Scene {
  let s = emptyScene();
  for (const c of cmds) {
    const r = applyOp(s, toFlowArrow(s, op(c)));
    if (!r.ok) throw new Error(`${c}: ${r.error}`);
    s = r.scene;
  }
  return s;
}

describe('diagram parser: core', () => {
  it.each<[string, unknown]>([
    ['point P at C3', { op: 'point', name: 'P', at: { ref: 'C3' } }],
    ['Point P at C3.', { op: 'point', name: 'P', at: { ref: 'C3' } }],
    ['point pee at see 3', { op: 'point', name: 'P', at: { ref: 'C3' } }],
    ['point A at c three', { op: 'point', name: 'A', at: { ref: 'C3' } }],
    ['point B at J10', { op: 'point', name: 'B', at: { ref: 'J10' } }],
    ['line from A to B', { op: 'segment', from: { point: 'A' }, to: { point: 'B' }, style: 'line' }],
    ['line AB', { op: 'segment', from: { point: 'A' }, to: { point: 'B' }, style: 'line' }],
    ['line a b', { op: 'segment', from: { point: 'A' }, to: { point: 'B' }, style: 'line' }],
    ['arrow from A to B', { op: 'segment', from: { point: 'A' }, to: { point: 'B' }, style: 'arrow' }],
    ['ray from A to B', { op: 'segment', from: { point: 'A' }, to: { point: 'B' }, style: 'ray' }],
    ['wire from B2 to F2', { op: 'segment', from: { ref: 'B2' }, to: { ref: 'F2' }, style: 'wire' }],
    ['connect A to B', { op: 'segment', from: { point: 'A' }, to: { point: 'B' }, style: 'wire' }],
    ['circle centre O radius 3', { op: 'circle', center: { point: 'O' }, radius: 3 }],
    ['circle center O radius 2.5', { op: 'circle', center: { point: 'O' }, radius: 2.5 }],
    ['circle with centre O and radius three cm', { op: 'circle', center: { point: 'O' }, radius: 3 }],
    ['rectangle from B2 to F6', { op: 'rectangle', from: { ref: 'B2' }, to: { ref: 'F6' } }],
    ['label A nucleus', { op: 'label', target: { point: 'A' }, text: 'nucleus' }],
    ['label at D4 aorta', { op: 'label', target: { ref: 'D4' }, text: 'aorta' }],
    ['label at D4 Left Ventricle', { op: 'label', target: { ref: 'D4' }, text: 'Left Ventricle' }],
    ['label line AB 5 cm', { op: 'label', target: { segment: ['A', 'B'] }, text: '5 cm' }],
    ['draw axes', { op: 'axes' }],
    ['x from minus 5 to 5', { op: 'range', axis: 'x', min: -5, max: 5 }],
    ['x from -3 to 3', { op: 'range', axis: 'x', min: -3, max: 3 }],
    ['y from minus 5 to 10', { op: 'range', axis: 'y', min: -5, max: 10 }],
    ['plot y equals x square minus 4', { op: 'plot', words: 'y equals x square minus 4' }],
    ['mark point 2 comma 0', { op: 'mark', x: 2, y: 0 }],
    ['mark point minus 2 comma 0', { op: 'mark', x: -2, y: 0 }],
    ['mark point (2, 0)', { op: 'mark', x: 2, y: 0 }],
    ['delete line AB', { op: 'delete', kind: 'segment', names: ['A', 'B'] }],
    ['delete point P', { op: 'delete', kind: 'point', names: ['P'] }],
    ['move P to D5', { op: 'move', name: 'P', to: { ref: 'D5' } }],
    ['focus F at H5', { op: 'point', name: 'F', at: { ref: 'H5' } }],
  ])('"%s"', (t, expected) => expect(op(t)).toEqual(expected));
});

describe('diagram parser: constructions, symbols, flowcharts', () => {
  it.each<[string, unknown]>([
    ['line AB 5 centimetres', { op: 'segment_len', a: 'A', b: 'B', length: 5 }],
    ['line AB 5 cm', { op: 'segment_len', a: 'A', b: 'B', length: 5 }],
    ['angle ABC 60 degrees', { op: 'angle', a: 'A', b: 'B', c: 'C', degrees: 60 }],
    ['angle ABC 60°', { op: 'angle', a: 'A', b: 'B', c: 'C', degrees: 60 }],
    ['line BC 6 centimetres along that ray', { op: 'along_ray', a: 'B', b: 'C', length: 6 }],
    ['triangle ABC with sides 5 6 7', { op: 'triangle_sss', names: ['A', 'B', 'C'], sides: [5, 6, 7] }],
    ['perpendicular from P to AB', { op: 'perpendicular', from: 'P', line: ['A', 'B'] }],
    ['parallel to AB through C', { op: 'parallel', line: ['A', 'B'], through: 'C' }],
    ['bisect AB', { op: 'bisect', line: ['A', 'B'] }],
    ['tangent from P to circle O', { op: 'tangent', from: 'P', circle: 'O' }],
    ['cell at B5', { op: 'symbol', symbol: 'cell', at: { ref: 'B5' } }],
    ['resistor at E8', { op: 'symbol', symbol: 'resistor', at: { ref: 'E8' } }],
    ['closed switch at C2', { op: 'symbol', symbol: 'switch', at: { ref: 'C2' }, closed: true }],
    ['convex lens at F5', { op: 'symbol', symbol: 'convex_lens', at: { ref: 'F5' } }],
    ['ammeter at E2 vertical', { op: 'symbol', symbol: 'ammeter', at: { ref: 'E2' }, vertical: true }],
    ['principal axis', { op: 'principal_axis' }],
    ['box A start', { op: 'box', name: 'A', shape: 'box', text: 'start' }],
    ['diamond C is it even', { op: 'box', name: 'C', shape: 'diamond', text: 'is it even' }],
    ['arrow C to D label yes', { op: 'segment', from: { point: 'C' }, to: { point: 'D' }, style: 'arrow', label: 'yes' }],
  ])('"%s"', (t, expected) => expect(op(t)).toEqual(expected));

  it.each<[string, string]>([
    ['draw a rectangle from B3 to D5', 'rectangle'],
    ['please draw the rectangle from B3 to D5', 'rectangle'],
    ['make a circle centre O radius 3', 'circle'],
    ['draw a line from A to B', 'segment'],
    ['now draw a point P at C3', 'point'],
    ['put the resistor at E8', 'symbol'],
    ['add a label at D4 aorta', 'label'],
    ['construct triangle ABC with sides 5 6 7', 'triangle_sss'],
    ['draw the perpendicular from P to AB', 'perpendicular'],
    ['create an arrow from A to B', 'segment'],
    ['and then draw axes', 'axes'],
    ['plot y equals x square minus 4', 'plot'],
    ['mark point 2 comma 0', 'mark'],
  ])('natural lead-in "%s" -> %s', (t, kind) => expect(op(t).op).toBe(kind));

  it.each<[string, unknown]>([
    ['rectangle from B2 F6', { op: 'rectangle', from: { ref: 'B2' }, to: { ref: 'F6' } }],
    ['draw a rectangle B2 F6', { op: 'rectangle', from: { ref: 'B2' }, to: { ref: 'F6' } }],
    ['line from A2 B2', { op: 'segment', from: { ref: 'A2' }, to: { ref: 'B2' }, style: 'line' }],
    ['wire from B3 I3', { op: 'segment', from: { ref: 'B3' }, to: { ref: 'I3' }, style: 'wire' }],
    ['line from A B', { op: 'segment', from: { point: 'A' }, to: { point: 'B' }, style: 'line' }],
    ['move P D5', { op: 'move', name: 'P', to: { ref: 'D5' } }],
    // Chrome hears "A two to B two" as "A22 to B22" (rows only go to 10, so 22 is impossible)
    ['line from A22 to B22', { op: 'segment', from: { ref: 'A2' }, to: { ref: 'B2' }, style: 'line' }],
    ['line from A22 B22', { op: 'segment', from: { ref: 'A2' }, to: { ref: 'B2' }, style: 'line' }],
    ['rectangle from B22 F6', { op: 'rectangle', from: { ref: 'B2' }, to: { ref: 'F6' } }],
    ['wire from B3 2 I3', { op: 'segment', from: { ref: 'B3' }, to: { ref: 'I3' }, style: 'wire' }],
    ['point P at C33', { op: 'point', name: 'P', at: { ref: 'C3' } }],
    ['line from A10 to B10', { op: 'segment', from: { ref: 'A10' }, to: { ref: 'B10' }, style: 'line' }],
  ])('"to" is optional and misheard squares are fixed: "%s"', (t, expected) => expect(op(t)).toEqual(expected));

  it('keeps a point named A after a verb', () => {
    expect(hint('draw A at C3')).not.toBeNull();
    expect(op('point A at C3')).toEqual({ op: 'point', name: 'A', at: { ref: 'C3' } });
  });

  it('names the right form when a shape word is recognised', () => {
    expect(op('draw a rectangle B3 D5')).toEqual({ op: 'rectangle', from: { ref: 'B3' }, to: { ref: 'D5' } });
    expect(hint('draw a rectangle here please')).toContain('rectangle from B2 to F6');
    expect(hint('I want a circle here')).toContain('circle centre O radius 3');
    const r = applyOp(emptyScene(), op('draw a rectangle from B3 to D3'));
    expect(!r.ok && r.error).toContain('in a line');
  });

  it('gives a helpful hint instead of guessing', () => {
    expect(hint('point P')).toContain('Where should point P go');
    expect(hint('point P at Z99')).toContain('A1 to J10');
    expect(hint('circle radius 3')).toContain('circle centre O');
    expect(hint('angle ABC')).toContain('degrees');
    expect(hint('the heart pumps blood')).toContain('not a drawing command');
    expect(hint('x from 5 to minus 5')).toContain('smaller number first');
  });
});

describe('scene operations', () => {
  it('places points on the chessboard grid', () => {
    const s = draw('point P at C3');
    expect(findPoint(s, 'P')).toMatchObject({ x: 3, y: 3 });
    expect(refToXY('J10')).toEqual({ x: 10, y: 10 });
    expect(xyToRef(3, 3)).toBe('C3');
  });

  it('draws lines between named points and grid squares', () => {
    const s = draw('point A at B2', 'point B at F2', 'line from A to B', 'wire from B4 to F4');
    expect(s.items.filter((i) => i.kind === 'segment').length).toBe(2);
  });

  it('refuses lines to points that do not exist', () => {
    const r = applyOp(emptyScene(), op('line from A to B'));
    expect(r.ok).toBe(false);
    expect(!r.ok && r.error).toContain('There is no point A yet');
  });

  it('moves points and the lines follow', () => {
    const s = draw('point A at B2', 'point B at F2', 'line AB', 'move B to F6');
    expect(findPoint(s, 'B')).toMatchObject({ x: 6, y: 6 });
    expect(s.items.some((i) => i.kind === 'segment' && i.from === 'A' && i.to === 'B')).toBe(true);
  });

  it('deletes a point with everything drawn from it', () => {
    const s = draw('point A at B2', 'point B at F2', 'line AB', 'circle centre A radius 2', 'delete point A');
    expect(s.items.filter((i) => !(i.kind === 'point' && i.hidden)).map((i) => i.kind)).toEqual(['point']);
  });

  it('plots through the maths parser', () => {
    const s = draw('draw axes', 'x from minus 3 to 3', 'plot y equals x square minus 4', 'mark point 2 comma 0', 'mark point minus 2 comma 0');
    expect(s.frame).toMatchObject({ kind: 'axes', xmin: -3, xmax: 3 });
    const plot = s.items.find((i) => i.kind === 'plot');
    expect(plot && plot.kind === 'plot' && plot.latex).toBe('y=x^{2}-4');
    expect(s.items.filter((i) => i.kind === 'point').length).toBe(2);
  });

  it('a label at a grid square sits exactly there', () => {
    const s = draw('label at D4 aorta');
    const l = s.items.find((i) => i.kind === 'label');
    expect(l).toMatchObject({ x: 4, y: 4, align: 'center', valign: 'middle' });
    expect(l && l.kind === 'label' && l.target).toBeUndefined();
  });

  it('flowchart arrows between boxes', () => {
    const s = draw('box A start', 'box B read number', 'arrow A to B');
    expect(s.items.map((i) => i.kind)).toEqual(['fnode', 'fnode', 'fedge']);
  });

  it('orients a symbol along the wire it sits on', () => {
    const s = draw('wire from B2 to B8', 'cell at B5');
    const cell = s.items.find((i) => i.kind === 'symbol');
    expect(cell && cell.kind === 'symbol' && cell.vertical).toBe(true);
  });
});

describe('exact geometry', () => {
  it('line AB 5 cm puts B exactly 5 cm from A', () => {
    const s = draw('point A at B2', 'line AB 5 centimetres');
    expect(dist(findPoint(s, 'A')!, findPoint(s, 'B')!)).toBeCloseTo(5, 9);
  });

  it('constructs angle ABC = 60° and BC = 6 cm along the ray (demo question 6)', () => {
    const s = draw('point A at B2', 'line AB 5 centimetres', 'angle ABC 60 degrees', 'line BC 6 centimetres along that ray');
    const A = findPoint(s, 'A')!;
    const B = findPoint(s, 'B')!;
    const C = findPoint(s, 'C')!;
    expect(dist(A, B)).toBeCloseTo(5, 9);
    expect(dist(B, C)).toBeCloseTo(6, 9);
    expect(Math.abs(angleAt(A, B, C) - 60)).toBeLessThan(0.5);
    expect(C.y).toBeGreaterThan(B.y);
  });

  it('triangle with sides 5, 6, 7 has exactly those sides', () => {
    const s = draw('triangle ABC with sides 5 6 7');
    const [A, B, C] = ['A', 'B', 'C'].map((n) => findPoint(s, n)!);
    expect(dist(A, B)).toBeCloseTo(5, 9);
    expect(dist(B, C)).toBeCloseTo(6, 9);
    expect(dist(C, A)).toBeCloseTo(7, 9);
  });

  it('rejects impossible triangles', () => {
    expect(triangleSSS({ x: 0, y: 0 }, 1, 2, 5)).toBe(null);
    const r = applyOp(emptyScene(), op('triangle ABC with sides 1 2 5'));
    expect(!r.ok && r.error).toContain('cannot make a triangle');
  });

  it('perpendicular foot is on the line and at 90°', () => {
    const F = foot({ x: 3, y: 5 }, { x: 1, y: 1 }, { x: 7, y: 1 });
    expect(F).toEqual({ x: 3, y: 1 });
    const s = draw('point A at B2', 'point B at H2', 'point P at D6', 'perpendicular from P to AB');
    const M = findPoint(s, 'M')!;
    expect(M).toMatchObject({ x: 4, y: 2 });
    expect(angleAt(findPoint(s, 'P')!, M, findPoint(s, 'A')!)).toBeCloseTo(90, 6);
  });

  it('bisect gives the exact midpoint', () => {
    const s = draw('point A at B2', 'point B at F2', 'bisect AB');
    expect(findPoint(s, 'M')).toMatchObject({ x: 4, y: 2 });
  });

  it('tangents touch the circle at right angles to the radius', () => {
    const t = tangentPoints({ x: 10, y: 0 }, { x: 0, y: 0 }, 5)!;
    for (const T of t) {
      expect(dist(T, { x: 0, y: 0 })).toBeCloseTo(5, 9);
      expect(angleAt({ x: 0, y: 0 }, T, { x: 10, y: 0 })).toBeCloseTo(90, 6);
    }
    expect(tangentPoints({ x: 1, y: 0 }, { x: 0, y: 0 }, 5)).toBe(null);
  });

  it('parallel line through C has the same direction as AB', () => {
    const s = draw('point A at B2', 'point B at F4', 'point C at C7', 'parallel to AB through C');
    const seg = s.items.filter((i) => i.kind === 'segment').pop()!;
    if (seg.kind !== 'segment') throw new Error();
    const p = findPoint(s, seg.from)!;
    const q = findPoint(s, seg.to)!;
    expect((q.y - p.y) / (q.x - p.x)).toBeCloseTo(0.5, 9);
  });
});
