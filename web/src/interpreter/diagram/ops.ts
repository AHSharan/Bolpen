import type { SymbolKind } from '@shared/scene';

// What the diagram parser produces. Applied to the scene by scene-ops.ts.

/** A place on the board: a grid reference ("C3"), a coordinate pair, or an existing point. */
export type Pos = { ref: string } | { x: number; y: number } | { point: string };

export type DiagramOp =
  | { op: 'point'; name: string; at: Pos }
  | { op: 'segment'; from: Pos; to: Pos; style: 'line' | 'arrow' | 'ray' | 'wire'; label?: string }
  | { op: 'segment_len'; a: string; b: string; length: number }
  | { op: 'along_ray'; a: string; b: string; length: number }
  | { op: 'circle'; center: Pos; radius: number }
  | { op: 'rectangle'; from: Pos; to: Pos }
  | { op: 'polygon'; names: string[] }
  | { op: 'label'; target: Pos | { segment: [string, string] }; text: string }
  | { op: 'axes' }
  | { op: 'range'; axis: 'x' | 'y'; min: number; max: number }
  | { op: 'plot'; words: string }
  | { op: 'mark'; x: number; y: number; name?: string }
  | { op: 'delete'; kind: 'segment' | 'point' | 'circle' | 'plot' | 'label' | 'angle' | 'symbol' | 'box'; names: string[] }
  | { op: 'move'; name: string; to: Pos }
  | { op: 'angle'; a: string; b: string; c: string; degrees: number }
  | { op: 'triangle_sss'; names: [string, string, string]; sides: [number, number, number] }
  | { op: 'perpendicular'; from: string; line: [string, string] }
  | { op: 'parallel'; line: [string, string]; through: string }
  | { op: 'bisect'; line: [string, string] }
  | { op: 'tangent'; from: string; circle: string }
  | { op: 'symbol'; symbol: SymbolKind; at: Pos; vertical?: boolean; closed?: boolean }
  | { op: 'principal_axis'; row?: number }
  | { op: 'box'; name: string; shape: 'box' | 'diamond' | 'round'; text: string }
  | { op: 'flow_arrow'; from: string; to: string; label?: string };
