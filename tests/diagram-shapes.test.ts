import { describe, expect, it } from 'vitest';
import { emptyScene, gridSize, Scene, SceneItem, shapeTag } from '../shared/scene';
import { parseDiagramCommand } from '../web/src/interpreter/diagram/parser';
import { applyOp, describeScene, findPoint, toFlowArrow } from '../web/src/interpreter/diagram/scene-ops';
import { dist } from '../web/src/interpreter/diagram/geometry';

const op = (t: string) => {
  const r = parseDiagramCommand(t);
  if (!r.ok) throw new Error(`no parse: ${t}: ${r.hint}`);
  return r.op;
};
const hint = (t: string) => {
  const r = parseDiagramCommand(t);
  return r.ok ? null : r.hint;
};
function draw(...cmds: string[]): Scene {
  let s = emptyScene();
  for (const c of cmds) {
    const r = applyOp(s, toFlowArrow(s, op(c)));
    if (!r.ok) throw new Error(`${c}: ${r.error}`);
    s = r.scene;
  }
  return s;
}
function error(s: Scene, cmd: string): string {
  const r = applyOp(s, op(cmd));
  if (r.ok) throw new Error(`expected an error for ${cmd}`);
  return r.error;
}
const labels = (s: Scene) => s.items.filter((i): i is Extract<SceneItem, { kind: 'label' }> => i.kind === 'label');
const tags = (s: Scene) => s.items.map(shapeTag).filter(Boolean);

describe('labels go on the thing you name', () => {
  it('next to a point, not at the end of a leader line', () => {
    const s = draw('point A at E5', 'label A nucleus');
    const [l] = labels(s);
    expect(l.target).toBeUndefined();
    expect(l.of).toBe('point:A');
    expect(Math.hypot(l.x - 5, l.y - 5)).toBeLessThan(0.6);
  });

  it('beside the middle of a numbered line', () => {
    const s = draw('point A at B2', 'point B at H2', 'line from A to B', 'label line 1 as mirror');
    const [l] = labels(s);
    expect(l.text).toBe('mirror');
    expect(l.x).toBeCloseTo(5, 6);
    expect(Math.abs(l.y - 2)).toBeLessThan(0.5);
  });

  it('beside a circuit symbol, outside the loop', () => {
    const s = draw('wire from B3 to I3', 'wire from I3 to I8', 'wire from I8 to B8', 'wire from B8 to B3', 'cell at B5', 'resistor at E8', 'label the resistor R');
    const [l] = labels(s);
    expect(l.x).toBe(5);
    expect(l.y).toBeGreaterThan(8); // above the top wire, outside the circuit
  });

  it('"label it" names the last shape drawn', () => {
    const s = draw('circle centre E5 radius 2', 'label it nucleus');
    const [l] = labels(s);
    const c = findPoint(s, (s.items.find((i) => i.kind === 'circle') as { center: string }).center)!;
    const d = Math.hypot(l.x - c.x, l.y - c.y);
    expect(d).toBeGreaterThan(1.9);
    expect(d).toBeLessThan(3);
  });

  it('labels every part of a circuit at once', () => {
    const s = draw('wire from B3 to I3', 'wire from I3 to I8', 'wire from I8 to B8', 'wire from B8 to B3', 'cell at B5', 'resistor at E8', 'bulb at I5', 'ammeter at E3', 'label all parts');
    expect(labels(s).map((l) => l.text).sort()).toEqual(['ammeter', 'bulb', 'cell', 'resistor']);
    // No two labels on top of each other.
    const ls = labels(s);
    for (let i = 0; i < ls.length; i++) for (let j = i + 1; j < ls.length; j++) expect(Math.hypot(ls[i].x - ls[j].x, ls[i].y - ls[j].y)).toBeGreaterThan(1);
  });

  it('labels follow a point when it moves', () => {
    const s = draw('point A at C3', 'label A nucleus', 'move A to G7');
    const [l] = labels(s);
    expect(Math.hypot(l.x - 7, l.y - 7)).toBeLessThan(0.6);
  });

  it('a label can be moved to an exact spot', () => {
    const s = draw('point A at C3', 'label A nucleus', 'move label nucleus to H8');
    expect(labels(s)[0]).toMatchObject({ x: 8, y: 8, align: 'center' });
  });

  it('"write … at …" and "write … next to …" place text', () => {
    expect(op('write aorta at D4')).toEqual({ op: 'label', target: { ref: 'D4' }, text: 'aorta' });
    expect(op('write left ventricle next to A')).toEqual({ op: 'label', target: { point: 'A' }, text: 'left ventricle' });
    expect(op('label the second line as normal')).toEqual({ op: 'label', target: { shape: 'line', n: 2 }, text: 'normal' });
  });

  it('says which shape it means when there are several', () => {
    const s = draw('point A at B2', 'point B at H2', 'line from A to B', 'line from B2 to B8');
    expect(error(s, 'label the line as mirror')).toContain('line 1, line 2');
  });
});

describe('every shape gets a number', () => {
  it('numbers lines, circles and ovals separately', () => {
    const s = draw('line from B2 to F2', 'line from B4 to F4', 'circle centre E7 radius 1', 'oval from B5 to H8');
    expect(tags(s)).toEqual(['line 1', 'line 2', 'circle 1', 'oval 1']);
  });

  it('numbers stay put after a delete', () => {
    const s = draw('line from B2 to F2', 'line from B4 to F4', 'delete line 1', 'line from B6 to F6');
    expect(tags(s)).toEqual(['line 2', 'line 3']);
  });

  it('"delete it" removes the last shape and its label', () => {
    const s = draw('circle centre E5 radius 2', 'label it nucleus', 'delete it');
    expect(s.items.some((i) => i.kind === 'circle' || i.kind === 'label')).toBe(false);
  });
});

describe('new shapes, exact', () => {
  it('oval from the box it fits in', () => {
    const s = draw('oval from B3 to H7');
    const o = s.items.find((i) => i.kind === 'ellipse')!;
    expect(o).toMatchObject({ rx: 3, ry: 2 });
    expect(findPoint(s, (o as { center: string }).center)).toMatchObject({ x: 5, y: 5 });
  });

  it('oval by centre, width and height', () => {
    expect(op('oval centre E5 width 6 height 4')).toEqual({ op: 'ellipse', center: { ref: 'E5' }, rx: 3, ry: 2 });
    expect(op('ellipse centre O radii 3 and 2')).toEqual({ op: 'ellipse', center: { point: 'O' }, rx: 3, ry: 2 });
    expect(op('oval A start')).toEqual({ op: 'box', name: 'A', shape: 'round', text: 'start' });
  });

  it('square by corner and side, and refuses a rectangle called a square', () => {
    const s = draw('square at B2 side 4');
    const sq = s.items.find((i) => i.kind === 'polygon')!;
    expect(sq).toMatchObject({ shape: 'square' });
    const vs = (sq as { vertices: string[] }).vertices.map((v) => findPoint(s, v)!);
    expect(vs.map((v) => [v.x, v.y])).toEqual([
      [2, 2],
      [6, 2],
      [6, 6],
      [2, 6],
    ]);
    expect(error(emptyScene(), 'square from B2 to F4')).toContain('not a square');
  });

  it('rectangle by corner, width and height, with named corners', () => {
    const s = draw('rectangle ABCD at B2 width 5 height 3');
    expect(findPoint(s, 'C')).toMatchObject({ x: 7, y: 5 });
  });

  it('regular hexagon has six equal sides', () => {
    const s = draw('hexagon centre E5 side 2');
    const poly = s.items.find((i) => i.kind === 'polygon') as { vertices: string[] };
    const vs = poly.vertices.map((v) => findPoint(s, v)!);
    expect(vs).toHaveLength(6);
    for (let k = 0; k < 6; k++) expect(dist(vs[k], vs[(k + 1) % 6])).toBeCloseTo(2, 9);
  });

  it('semicircle and arc', () => {
    expect(op('semicircle centre E5 radius 3')).toEqual({ op: 'arc', center: { ref: 'E5' }, radius: 3, start: 0, end: 180, semicircle: true });
    expect(op('arc centre O radius 2 from 0 to 90 degrees')).toEqual({ op: 'arc', center: { point: 'O' }, radius: 2, start: 0, end: 90 });
  });

  it('dashed lines, equilateral triangles and marked angles', () => {
    expect(op('dashed line from B2 to F2')).toMatchObject({ op: 'segment', style: 'dashed' });
    const s = draw('equilateral triangle ABC side 5');
    expect(dist(findPoint(s, 'B')!, findPoint(s, 'C')!)).toBeCloseTo(5, 9);
    const r = draw('point A at B6', 'point B at B2', 'point C at F2', 'mark angle ABC');
    expect(r.items.find((i) => i.kind === 'angle')).toMatchObject({ degrees: 90 });
  });

  it('a point without a letter', () => {
    const s = draw('point at C3');
    const p = s.items.find((i) => i.kind === 'point')!;
    expect(p).toMatchObject({ x: 3, y: 3 });
    expect((p as { hidden?: boolean }).hidden).toBeFalsy();
  });
});

describe('the grid can change', () => {
  it('grows, so K11 becomes a square', () => {
    expect(error(emptyScene(), 'point P at K11')).toContain('not on the grid');
    const s = draw('grid 15 by 12', 'point P at K11');
    expect(gridSize(s.frame)).toEqual({ cols: 15, rows: 12 });
    expect(findPoint(s, 'P')).toMatchObject({ x: 11, y: 11 });
  });

  it('understands the ways people ask', () => {
    expect(op('make the grid bigger')).toEqual({ op: 'grid', change: 'bigger' });
    expect(op('15 by 15 grid')).toEqual({ op: 'grid', cols: 15, rows: 15 });
    expect(op('grid size 12')).toEqual({ op: 'grid', cols: 12, rows: 12 });
    expect(op('hide the grid')).toEqual({ op: 'grid', hidden: true });
    expect(hint('grid 40 by 40')).toContain('4 to 20');
  });

  it('will not shrink under something already drawn', () => {
    const s = draw('point P at J10');
    expect(error(s, 'grid 6 by 6')).toContain('Point P');
  });
});

describe('natural phrasing', () => {
  it.each<[string, string]>([
    ['can you draw a circle with centre at E5 and radius 3', 'circle'],
    ['I want to draw a square at B2 side 4', 'rect_size'],
    ['draw a line between B2 and F6', 'segment'],
    ['join A and B', 'segment'],
    ['please put a point P at C3', 'point'],
    ['circle of radius 2 centred at E5', 'circle'],
    ['circle O radius 3', 'circle'],
    ['rectangle 5 by 3 at B2', 'rect_size'],
    ['quadrilateral ABCD', 'polygon'],
    ['mark P at C3', 'point'],
  ])('%s', (text, kind) => {
    expect(op(text).op).toBe(kind);
  });
});

describe('read the drawing aloud', () => {
  it('describes every shape in plain words', () => {
    const s = draw('point A at B2', 'line AB 5 centimetres', 'circle centre E7 radius 2', 'label A start');
    const d = describeScene(s);
    expect(d).toContain('10 by 10 grid');
    expect(d).toContain('Point A at B2');
    expect(d).toContain('Line 1 from point A to point B, 5 centimetres');
    expect(d).toContain('Circle 1, centre E7, radius 2');
    expect(d).toContain('The label "start" next to point A');
  });
});
