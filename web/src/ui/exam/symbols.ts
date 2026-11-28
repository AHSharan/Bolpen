import type { SceneItem } from '@shared/scene';

// Circuit and optics stencil symbols, drawn as small groups of JSXGraph primitives
// in the same grid coordinates as everything else.

type Symbol = Extract<SceneItem, { kind: 'symbol' }>;
const INK = '#1b1b1f';

export function drawSymbol(board: any, s: Symbol): any[] {
  const els: any[] = [];
  const vertical = !!s.vertical;
  // local (u along the wire, v across) -> board coordinates
  const T = (u: number, v: number): [number, number] => (vertical ? [s.x - v, s.y + u] : [s.x + u, s.y + v]);
  const fixed = { fixed: true, highlight: false, withLabel: false };
  const line = (u1: number, v1: number, u2: number, v2: number, width = 2) =>
    els.push(board.create('segment', [T(u1, v1), T(u2, v2)], { ...fixed, strokeColor: INK, strokeWidth: width, point1: { visible: false }, point2: { visible: false } }));
  const mask = (hu: number, hv: number) =>
    els.push(
      board.create('polygon', [T(-hu, -hv), T(hu, -hv), T(hu, hv), T(-hu, hv)], {
        ...fixed,
        fillColor: '#ffffff',
        fillOpacity: 1,
        borders: { visible: false },
        vertices: { visible: false },
      }),
    );
  const circle = (r: number) =>
    els.push(board.create('circle', [T(0, 0), r], { ...fixed, strokeColor: INK, strokeWidth: 2, fillColor: '#ffffff', fillOpacity: 1, center: { visible: false } }));
  const text = (t: string, size = 15) =>
    els.push(board.create('text', [...T(0, 0), t], { ...fixed, anchorX: 'middle', anchorY: 'middle', fontSize: size, strokeColor: INK, cssStyle: 'font-weight:700' }));
  const leads = (inner: number) => {
    line(-0.5, 0, -inner, 0);
    line(inner, 0, 0.5, 0);
  };
  const curve = (pts: [number, number][], closed = false, width = 2, fill?: string) =>
    els.push(
      board.create('curve', [pts.map((p) => T(p[0], p[1])[0]).concat(closed ? [T(pts[0][0], pts[0][1])[0]] : []), pts.map((p) => T(p[0], p[1])[1]).concat(closed ? [T(pts[0][0], pts[0][1])[1]] : [])], {
        ...fixed,
        strokeColor: INK,
        strokeWidth: width,
        fillColor: fill ?? 'none',
        fillOpacity: fill ? 0.12 : 0,
      }),
    );

  switch (s.symbol) {
    case 'cell':
      mask(0.45, 0.45);
      leads(0.08);
      line(-0.08, -0.4, -0.08, 0.4, 2);
      line(0.08, -0.2, 0.08, 0.2, 5);
      break;
    case 'battery':
      mask(0.45, 0.45);
      leads(0.24);
      line(-0.24, -0.4, -0.24, 0.4, 2);
      line(-0.1, -0.2, -0.1, 0.2, 5);
      line(0.1, -0.4, 0.1, 0.4, 2);
      line(0.24, -0.2, 0.24, 0.2, 5);
      break;
    case 'resistor': {
      mask(0.45, 0.3);
      const z: [number, number][] = [
        [-0.5, 0],
        [-0.32, 0],
        [-0.26, 0.18],
        [-0.14, -0.18],
        [-0.02, 0.18],
        [0.1, -0.18],
        [0.22, 0.18],
        [0.28, 0],
        [0.5, 0],
      ];
      curve(z);
      break;
    }
    case 'bulb':
      mask(0.45, 0.4);
      leads(0.3);
      circle(0.3);
      line(-0.21, -0.21, 0.21, 0.21);
      line(-0.21, 0.21, 0.21, -0.21);
      break;
    case 'ammeter':
    case 'voltmeter':
      mask(0.45, 0.4);
      leads(0.3);
      circle(0.3);
      text(s.symbol === 'ammeter' ? 'A' : 'V');
      break;
    case 'switch':
      mask(0.45, 0.35);
      line(-0.5, 0, -0.25, 0);
      line(0.25, 0, 0.5, 0);
      if (s.closed) line(-0.25, 0, 0.25, 0, 2.5);
      else line(-0.25, 0, 0.22, 0.28, 2.5);
      els.push(board.create('point', T(-0.25, 0), { ...fixed, size: 2, name: '', color: INK }));
      els.push(board.create('point', T(0.25, 0), { ...fixed, size: 2, name: '', color: INK }));
      break;
    case 'key':
      mask(0.45, 0.4);
      leads(0.28);
      circle(0.28);
      els.push(board.create('point', T(-0.12, 0), { ...fixed, size: 2, name: '', color: INK }));
      els.push(board.create('point', T(0.12, 0), { ...fixed, size: 2, name: '', color: INK }));
      if (s.closed) line(-0.12, 0, 0.12, 0, 3);
      break;
    // Optics: always upright (the principal axis is horizontal).
    case 'convex_lens': {
      const pts: [number, number][] = [];
      for (let k = 0; k <= 24; k++) {
        const t = -1 + k / 12;
        pts.push([-1.5 * t, 0.35 * Math.sqrt(Math.max(0, 1 - t * t))]);
      }
      for (let k = 0; k <= 24; k++) {
        const t = 1 - k / 12;
        pts.push([-1.5 * t, -0.35 * Math.sqrt(Math.max(0, 1 - t * t))]);
      }
      curveUpright(board, s, pts, els);
      break;
    }
    case 'concave_lens': {
      const pts: [number, number][] = [];
      for (let k = 0; k <= 20; k++) {
        const t = -1 + k / 10;
        pts.push([1.5 * t, 0.12 + 0.25 * t * t]);
      }
      for (let k = 0; k <= 20; k++) {
        const t = 1 - k / 10;
        pts.push([1.5 * t, -0.12 - 0.25 * t * t]);
      }
      curveUpright(board, s, pts, els);
      break;
    }
    case 'concave_mirror':
    case 'convex_mirror': {
      const dir = s.symbol === 'concave_mirror' ? 1 : -1;
      const pts: [number, number][] = [];
      for (let k = 0; k <= 20; k++) {
        const t = -1 + k / 10;
        pts.push([1.6 * t, dir * 0.35 * t * t]);
      }
      curveUpright(board, s, pts, els, false);
      for (let k = -3; k <= 3; k++) {
        const t = k / 3.2;
        const [u, v] = [1.6 * t, dir * 0.35 * t * t];
        els.push(board.create('segment', [[s.x + v, s.y + u], [s.x + v + dir * 0.2, s.y + u - 0.15]], { fixed: true, highlight: false, strokeColor: INK, strokeWidth: 1, point1: { visible: false }, point2: { visible: false } }));
      }
      break;
    }
    case 'plane_mirror':
      els.push(board.create('segment', [[s.x, s.y - 1.5], [s.x, s.y + 1.5]], { fixed: true, highlight: false, strokeColor: INK, strokeWidth: 3, point1: { visible: false }, point2: { visible: false } }));
      for (let k = -6; k <= 6; k++) {
        const y = s.y + k * 0.24;
        els.push(board.create('segment', [[s.x, y], [s.x + 0.2, y - 0.15]], { fixed: true, highlight: false, strokeColor: INK, strokeWidth: 1, point1: { visible: false }, point2: { visible: false } }));
      }
      break;
    case 'prism': {
      const h = 3 * Math.sqrt(3) / 2;
      els.push(
        board.create('polygon', [[s.x - 1.5, s.y - h / 3], [s.x + 1.5, s.y - h / 3], [s.x, s.y + (2 * h) / 3]], {
          fixed: true,
          highlight: false,
          fillColor: '#3b3bd1',
          fillOpacity: 0.06,
          borders: { strokeColor: INK, strokeWidth: 2 },
          vertices: { visible: false },
        }),
      );
      break;
    }
  }
  return els;
}

/** Optics shapes use (along the lens = up, across = right). */
function curveUpright(board: any, s: Symbol, pts: [number, number][], els: any[], closed = true) {
  const xs = pts.map(([u, v]) => s.x + v);
  const ys = pts.map(([u]) => s.y + u);
  if (closed) {
    xs.push(xs[0]);
    ys.push(ys[0]);
  }
  els.push(board.create('curve', [xs, ys], { fixed: true, highlight: false, strokeColor: INK, strokeWidth: 2, fillColor: '#3b3bd1', fillOpacity: closed ? 0.08 : 0 }));
}
