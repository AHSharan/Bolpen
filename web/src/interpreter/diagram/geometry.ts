// Exact constructions, pure functions in grid units (1 unit = 1 cm).
export interface Pt {
  x: number;
  y: number;
}

export const dist = (a: Pt, b: Pt) => Math.hypot(b.x - a.x, b.y - a.y);
export const add = (a: Pt, b: Pt): Pt => ({ x: a.x + b.x, y: a.y + b.y });
export const sub = (a: Pt, b: Pt): Pt => ({ x: a.x - b.x, y: a.y - b.y });
export const scale = (a: Pt, k: number): Pt => ({ x: a.x * k, y: a.y * k });
export const unit = (a: Pt): Pt => {
  const l = Math.hypot(a.x, a.y);
  return l ? { x: a.x / l, y: a.y / l } : { x: 1, y: 0 };
};
export const rad = (deg: number) => (deg * Math.PI) / 180;
export const deg = (r: number) => (r * 180) / Math.PI;
const round = (v: number) => Math.round(v * 1e9) / 1e9;
export const tidy = (p: Pt): Pt => ({ x: round(p.x), y: round(p.y) });

export function rotate(v: Pt, degrees: number): Pt {
  const r = rad(degrees);
  return { x: v.x * Math.cos(r) - v.y * Math.sin(r), y: v.x * Math.sin(r) + v.y * Math.cos(r) };
}

/** Angle ABC in degrees (at vertex B), 0 to 180. */
export function angleAt(a: Pt, b: Pt, c: Pt): number {
  const u = sub(a, b);
  const v = sub(c, b);
  const cos = (u.x * v.x + u.y * v.y) / (Math.hypot(u.x, u.y) * Math.hypot(v.x, v.y));
  return deg(Math.acos(Math.max(-1, Math.min(1, cos))));
}

/** A point `length` away from `from` in direction `dir`. */
export function along(from: Pt, dir: Pt, length: number): Pt {
  return tidy(add(from, scale(unit(dir), length)));
}

/**
 * Direction of ray BC so that angle ABC = degrees, turning counter-clockwise
 * from BA when that keeps the ray on the board's upper side, else clockwise.
 */
export function rayForAngle(a: Pt, b: Pt, degrees: number): Pt {
  const ba = unit(sub(a, b));
  const ccw = rotate(ba, -degrees);
  const cw = rotate(ba, degrees);
  // Prefer the ray that points upwards (more room on a typical grid).
  return ccw.y >= cw.y ? ccw : cw;
}

/** Triangle with AB = c, BC = a, CA = b, A given, AB horizontal, C above AB. */
export function triangleSSS(A: Pt, ab: number, bc: number, ca: number): { B: Pt; C: Pt } | null {
  if (ab + bc <= ca || ab + ca <= bc || bc + ca <= ab) return null;
  const B = { x: A.x + ab, y: A.y };
  // C from A: x along AB, y up. ca^2 = x^2 + y^2, bc^2 = (x-ab)^2 + y^2
  const x = (ca * ca - bc * bc + ab * ab) / (2 * ab);
  const y = Math.sqrt(Math.max(0, ca * ca - x * x));
  return { B: tidy(B), C: tidy({ x: A.x + x, y: A.y + y }) };
}

/** Foot of the perpendicular from P to line AB. */
export function foot(p: Pt, a: Pt, b: Pt): Pt {
  const d = sub(b, a);
  const t = ((p.x - a.x) * d.x + (p.y - a.y) * d.y) / (d.x * d.x + d.y * d.y);
  return tidy(add(a, scale(d, t)));
}

export function midpoint(a: Pt, b: Pt): Pt {
  return tidy({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
}

/** Tangent points from external point P to the circle (centre O, radius r). */
export function tangentPoints(p: Pt, o: Pt, r: number): [Pt, Pt] | null {
  const d = dist(p, o);
  if (d <= r) return null;
  const base = Math.atan2(p.y - o.y, p.x - o.x);
  const off = Math.acos(r / d);
  const t = (ang: number) => tidy({ x: o.x + r * Math.cos(ang), y: o.y + r * Math.sin(ang) });
  return [t(base + off), t(base - off)];
}
