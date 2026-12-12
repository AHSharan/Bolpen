import type { PolygonShape, SymbolKind } from '@shared/scene';

// What the diagram parser produces. Applied to the scene by scene-ops.ts.

export type Dir = 'right' | 'left' | 'above' | 'below';

/**
 * A place on the board: a grid reference ("C3"), a coordinate pair, an existing point, a place
 * beside something already drawn ("3 squares to the right of the cell"), or halfway between two things.
 */
export type Pos =
  | { ref: string }
  | { x: number; y: number }
  | { point: string }
  | { rel: Dir; of: Target; by?: number }
  | { between: [Target, Target] };

/**
 * What a label or a delete refers to: a place, a line between two points, a numbered
 * shape ("line 2", "circle 1", "the resistor"), or the last thing drawn ("label it …").
 */
export type Target = Pos | { segment: [string, string] } | { shape: string; n?: number; center?: string } | { last: true };

export type DiagramOp =
  | { op: 'point'; name: string; at: Pos }
  | { op: 'segment'; from: Pos; to: Pos; style: 'line' | 'arrow' | 'ray' | 'wire' | 'dashed'; label?: string }
  | { op: 'segment_len'; a: string; b: string; length: number }
  | { op: 'along_ray'; a: string; b: string; length: number }
  | { op: 'circle'; center: Pos; radius: number }
  | { op: 'ellipse'; center?: Pos; rx?: number; ry?: number; box?: [Pos, Pos] }
  | { op: 'arc'; center: Pos; radius: number; start: number; end: number; semicircle?: boolean }
  | { op: 'rectangle'; from: Pos; to: Pos; square?: boolean; names?: string[] }
  | { op: 'rect_size'; at: Pos; width: number; height: number; square?: boolean; names?: string[] }
  | { op: 'regular'; center: Pos; sides: number; side?: number; radius?: number }
  | { op: 'polygon'; names: string[] }
  | { op: 'label'; target: Target; text: string }
  | { op: 'label_all' }
  | { op: 'move_label'; text: string; to: Pos }
  | { op: 'axes' }
  | { op: 'range'; axis: 'x' | 'y'; min: number; max: number }
  /** xmin, xmax: "plot … from minus 3 to 3" */
  | { op: 'plot'; words: string; xmin?: number; xmax?: number }
  | { op: 'mark'; x: number; y: number; name?: string }
  | { op: 'delete'; kind: 'segment' | 'point' | 'circle' | 'plot' | 'label' | 'angle' | 'symbol' | 'box'; names: string[] }
  | { op: 'delete_shape'; target: Target }
  | { op: 'move'; name: string; to: Pos }
  /** Move any shape: to a place, or by so many squares. */
  | { op: 'shift'; target: Target; to?: Pos; by?: { dx: number; dy: number } }
  | { op: 'resize'; target: Target; change: 'bigger' | 'smaller' }
  /** Turn a circuit part upright or flat (or the other way, when not said). */
  | { op: 'orient'; target: Target; vertical?: boolean }
  /** Join circuit parts with wires: every part not yet joined (no parts), or the parts named, in order. */
  | { op: 'connect'; parts?: Target[]; loop: boolean }
  /** A meter joined across a part (in parallel), placed beside it if there is no free one yet. */
  | { op: 'across'; symbol: SymbolKind; target: Target }
  | { op: 'angle'; a: string; b: string; c: string; degrees: number }
  | { op: 'mark_angle'; a: string; b: string; c: string }
  | { op: 'triangle_sss'; names: [string, string, string]; sides: [number, number, number] }
  | { op: 'perpendicular'; from: string; line: [string, string] }
  | { op: 'parallel'; line: [string, string]; through: string }
  | { op: 'bisect'; line: [string, string] }
  | { op: 'tangent'; from: string; circle: string }
  | { op: 'symbol'; symbol: SymbolKind; at: Pos; vertical?: boolean; closed?: boolean }
  | { op: 'principal_axis'; row?: number }
  | { op: 'grid'; cols?: number; rows?: number; change?: 'bigger' | 'smaller'; hidden?: boolean }
  | { op: 'box'; name: string; shape: 'box' | 'diamond' | 'round'; text: string }
  | { op: 'flow_arrow'; from: string; to: string; label?: string };

export type { PolygonShape };
