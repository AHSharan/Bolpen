// Diagram scene graph: the single source of truth for drawing, logging,
// hashing, undo and rendering. Coordinates are in grid units (1 unit = 1 cm).

/** The grid is A–J × 1–10 unless the student changes it ("grid 15 by 12"). */
export type Frame =
  | { kind: 'grid'; cols?: number; rows?: number; hidden?: boolean }
  | { kind: 'axes'; xmin: number; xmax: number; ymin: number; ymax: number };

export type SymbolKind =
  | 'cell'
  | 'battery'
  | 'resistor'
  | 'bulb'
  | 'switch'
  | 'key'
  | 'ammeter'
  | 'voltmeter'
  | 'galvanometer'
  | 'rheostat'
  | 'diode'
  | 'led'
  | 'fuse'
  | 'capacitor'
  | 'earth'
  | 'convex_lens'
  | 'concave_lens'
  | 'concave_mirror'
  | 'convex_mirror'
  | 'plane_mirror'
  | 'prism';

/** Named shapes made of straight sides. */
export type PolygonShape = 'triangle' | 'rectangle' | 'square' | 'quadrilateral' | 'pentagon' | 'hexagon' | 'octagon' | 'polygon';

export type SceneItem =
  | { id: string; kind: 'point'; name: string; x: number; y: number; hidden?: boolean }
  | {
      id: string;
      kind: 'segment';
      name: string;
      from: string; // point name
      to: string; // point name
      /** ray = optics ray with a direction arrow; construction = faint dashed guide line; dashed = a dashed line the student asked for */
      style: 'line' | 'arrow' | 'ray' | 'wire' | 'construction' | 'dashed';
      label?: string;
      /** Shape number shown while drawing ("line 1"), so the student can refer to it. */
      num?: number;
    }
  | { id: string; kind: 'circle'; name: string; center: string; radius: number; num?: number }
  | { id: string; kind: 'ellipse'; name: string; center: string; rx: number; ry: number; num?: number }
  /** An arc from `start` to `end` degrees (anticlockwise from the positive x direction). A semicircle also draws its diameter. */
  | { id: string; kind: 'arc'; name: string; center: string; radius: number; start: number; end: number; semicircle?: boolean; num?: number }
  /** bare = the sides are already drawn as lines (a triangle joined from points); the polygon only names the shape. */
  | { id: string; kind: 'polygon'; name: string; vertices: string[]; shape?: PolygonShape; num?: number; bare?: boolean }
  | { id: string; kind: 'angle'; name: string; a: string; b: string; c: string; degrees: number }
  | {
      id: string;
      kind: 'label';
      name: string;
      text: string;
      x: number;
      y: number;
      /** Leader line back to a spot (older answers only; new labels sit right at what they name). */
      target?: { x: number; y: number };
      align?: 'left' | 'right' | 'center';
      valign?: 'top' | 'middle' | 'bottom';
      /** What the label names, for the read-aloud description ("next to point A"). */
      of?: string;
    }
  | { id: string; kind: 'plot'; name: string; expr: string; latex: string; xmin: number; xmax: number }
  | { id: string; kind: 'symbol'; name: string; symbol: SymbolKind; x: number; y: number; vertical?: boolean; closed?: boolean; num?: number }
  | { id: string; kind: 'fnode'; name: string; shape: 'box' | 'diamond' | 'round'; text: string }
  | { id: string; kind: 'fedge'; name: string; from: string; to: string; label?: string };

export interface Scene {
  frame: Frame;
  items: SceneItem[];
  counter: number;
  outline?: string;
  /** The last constructed ray, for "line BC 6 centimetres along that ray". */
  lastRay?: { from: string; dir: { x: number; y: number } };
  /** The id of the last shape drawn, for "label it …". */
  last?: string;
  /** Wires Bolpen laid between circuit parts ("connect them in series", "voltmeter across the resistor"). */
  links?: Link[];
}

/**
 * Parts joined by wires that Bolpen routed. Each pair names two part terminals ("y3:0" is the
 * first terminal of item y3); `wires[k]` are the wire segments that join pair k. When a part moves
 * or turns, its wires are routed again between the same terminals.
 */
export interface Link {
  id: string;
  /** series: a closed loop · chain: one part to the next · across: a meter joined to both ends of a part. */
  kind: 'series' | 'chain' | 'across';
  /** Part ids, in order. For "across", the meter first, then the part it is across. */
  parts: string[];
  pairs: [string, string][];
  wires: string[][];
}

export function emptyScene(outline?: string): Scene {
  const s: Scene = { frame: { kind: 'grid' }, items: [], counter: 0 };
  if (outline) s.outline = outline;
  return s;
}

export const DEFAULT_GRID = 10;
export const MAX_GRID = 20;
export const MIN_GRID = 4;

/** Columns and rows of a grid frame. */
export function gridSize(f: Frame): { cols: number; rows: number } {
  return f.kind === 'grid' ? { cols: f.cols ?? DEFAULT_GRID, rows: f.rows ?? DEFAULT_GRID } : { cols: DEFAULT_GRID, rows: DEFAULT_GRID };
}

const SYMBOL_WORD: Record<SymbolKind, string> = {
  cell: 'cell',
  battery: 'battery',
  resistor: 'resistor',
  bulb: 'bulb',
  switch: 'switch',
  key: 'key',
  ammeter: 'ammeter',
  voltmeter: 'voltmeter',
  galvanometer: 'galvanometer',
  rheostat: 'rheostat',
  diode: 'diode',
  led: 'led',
  fuse: 'fuse',
  capacitor: 'capacitor',
  earth: 'earth',
  convex_lens: 'lens',
  concave_lens: 'lens',
  concave_mirror: 'mirror',
  convex_mirror: 'mirror',
  plane_mirror: 'mirror',
  prism: 'prism',
};

/** The word a shape is numbered and spoken by: "line 2", "circle 1", "oval 1", "resistor 1". Null = not numbered. */
export function shapeWord(i: SceneItem): string | null {
  switch (i.kind) {
    case 'segment':
      return i.style === 'construction' ? null : i.style === 'dashed' ? 'line' : i.style;
    case 'circle':
      return 'circle';
    case 'ellipse':
      return 'oval';
    case 'arc':
      return i.semicircle ? 'semicircle' : 'arc';
    case 'polygon':
      return i.shape ?? 'polygon';
    case 'symbol':
      return SYMBOL_WORD[i.symbol];
    default:
      return null;
  }
}

/** "line 2", or null for items without a number. */
export function shapeTag(i: SceneItem): string | null {
  const w = shapeWord(i);
  return w && 'num' in i && i.num ? `${w} ${i.num}` : null;
}
