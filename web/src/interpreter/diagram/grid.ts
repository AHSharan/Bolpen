// The visible chessboard grid: columns A–J, rows 1–10 by default, up to A–T × 1–20
// when the student asks for a bigger grid. 1 grid unit = 1 cm.
export const COLS = 'ABCDEFGHIJKLMNOPQRST';
export const ROWS = 10;

/** "C3" -> { x: 3, y: 3 }. Columns and rows both start at 1. Null when off a cols × rows grid. */
export function refToXY(ref: string, cols = 10, rows = 10): { x: number; y: number } | null {
  const m = /^([A-Ta-t])(\d{1,2})$/.exec(ref.trim());
  if (!m) return null;
  const x = COLS.indexOf(m[1].toUpperCase()) + 1;
  const y = Number(m[2]);
  if (x < 1 || x > cols || y < 1 || y > rows) return null;
  return { x, y };
}

export function xyToRef(x: number, y: number, cols = 10, rows = 10): string | null {
  if (!Number.isInteger(x) || !Number.isInteger(y) || x < 1 || x > cols || y < 1 || y > rows) return null;
  return `${COLS[x - 1]}${y}`;
}

/** "A to J, 1 to 10" for messages. */
export function gridRange(cols = 10, rows = 10): string {
  return `A1 to ${COLS[cols - 1]}${rows}`;
}
