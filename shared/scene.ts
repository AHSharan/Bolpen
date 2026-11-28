// Diagram scene graph: the single source of truth for drawing, logging,
// hashing, undo and rendering. Coordinates are in grid units (1 unit = 1 cm).

export type Frame = { kind: 'grid' } | { kind: 'axes'; xmin: number; xmax: number; ymin: number; ymax: number };

export type SymbolKind =
  | 'cell'
  | 'battery'
  | 'resistor'
  | 'bulb'
  | 'switch'
  | 'key'
  | 'ammeter'
  | 'voltmeter'
  | 'convex_lens'
  | 'concave_lens'
  | 'concave_mirror'
  | 'convex_mirror'
  | 'plane_mirror'
  | 'prism';

export type SceneItem =
  | { id: string; kind: 'point'; name: string; x: number; y: number; hidden?: boolean }
  | {
      id: string;
      kind: 'segment';
      name: string;
      from: string; // point name
      to: string; // point name
      /** ray = optics ray with a direction arrow; construction = faint dashed guide line */
      style: 'line' | 'arrow' | 'ray' | 'wire' | 'construction';
      label?: string;
    }
  | { id: string; kind: 'circle'; name: string; center: string; radius: number }
  | { id: string; kind: 'polygon'; name: string; vertices: string[] }
  | { id: string; kind: 'angle'; name: string; a: string; b: string; c: string; degrees: number }
  | { id: string; kind: 'label'; name: string; text: string; x: number; y: number; target?: { x: number; y: number }; align?: 'left' | 'right' }
  | { id: string; kind: 'plot'; name: string; expr: string; latex: string; xmin: number; xmax: number }
  | { id: string; kind: 'symbol'; name: string; symbol: SymbolKind; x: number; y: number; vertical?: boolean; closed?: boolean }
  | { id: string; kind: 'fnode'; name: string; shape: 'box' | 'diamond' | 'round'; text: string }
  | { id: string; kind: 'fedge'; name: string; from: string; to: string; label?: string };

export interface Scene {
  frame: Frame;
  items: SceneItem[];
  counter: number;
  outline?: string;
  /** The last constructed ray, for "line BC 6 centimetres along that ray". */
  lastRay?: { from: string; dir: { x: number; y: number } };
}

export function emptyScene(outline?: string): Scene {
  const s: Scene = { frame: { kind: 'grid' }, items: [], counter: 0 };
  if (outline) s.outline = outline;
  return s;
}
