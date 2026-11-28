// The visible chessboard grid: columns A–J, rows 1–10. 1 grid unit = 1 cm.
export const COLS = 'ABCDEFGHIJ';
export const ROWS = 10;

/** "C3" -> { x: 3, y: 3 }. Columns and rows both start at 1. */
export function refToXY(ref: string): { x: number; y: number } | null {
  const m = /^([A-Ja-j])(10|[1-9])$/.exec(ref.trim());
  if (!m) return null;
  return { x: COLS.indexOf(m[1].toUpperCase()) + 1, y: Number(m[2]) };
}

export function xyToRef(x: number, y: number): string | null {
  if (!Number.isInteger(x) || !Number.isInteger(y) || x < 1 || x > 10 || y < 1 || y > ROWS) return null;
  return `${COLS[x - 1]}${y}`;
}
