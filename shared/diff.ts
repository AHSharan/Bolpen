// Small structural diff, used to show exactly what a tampered copy changed.
export interface Change {
  path: string;
  before: unknown;
  after: unknown;
}

export function diffValues(before: unknown, after: unknown, path = '', out: Change[] = [], limit = 20): Change[] {
  if (out.length >= limit) return out;
  if (Object.is(before, after)) return out;
  const bothObjects = before && after && typeof before === 'object' && typeof after === 'object';
  if (!bothObjects || Array.isArray(before) !== Array.isArray(after)) {
    out.push({ path: path || '(root)', before, after });
    return out;
  }
  const a = before as Record<string, unknown>;
  const b = after as Record<string, unknown>;
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of [...keys].sort()) {
    diffValues(a[k], b[k], path ? `${path}.${k}` : k, out, limit);
  }
  return out;
}

/** Shortens long strings around their first difference, for display. */
export function describeChange(c: Change): string {
  const show = (v: unknown) => (typeof v === 'string' ? `"${v.length > 80 ? v.slice(0, 77) + '...' : v}"` : JSON.stringify(v));
  return `${c.path}: ${show(c.before)} → ${show(c.after)}`;
}
