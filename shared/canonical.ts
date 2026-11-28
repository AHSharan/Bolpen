// Canonical JSON: the exact same bytes for the same data, on every machine.
// Rules: object keys sorted by UTF-16 code unit order, no whitespace,
// undefined object values dropped, numbers in JavaScript's shortest
// round-trip form (-0 becomes 0), non-finite numbers rejected.

export function canonicalJSON(value: unknown): string {
  return write(value, new Set());
}

function write(value: unknown, seen: Set<object>): string {
  if (value === null) return 'null';
  switch (typeof value) {
    case 'boolean':
      return value ? 'true' : 'false';
    case 'number':
      if (!Number.isFinite(value)) throw new TypeError('canonicalJSON: non-finite number');
      return Object.is(value, -0) ? '0' : JSON.stringify(value);
    case 'string':
      return JSON.stringify(value);
    case 'object':
      break;
    default:
      throw new TypeError(`canonicalJSON: unsupported type ${typeof value}`);
  }
  const obj = value as object;
  if (seen.has(obj)) throw new TypeError('canonicalJSON: circular reference');
  seen.add(obj);
  let out: string;
  if (Array.isArray(obj)) {
    out = '[' + obj.map((v) => (v === undefined ? 'null' : write(v, seen))).join(',') + ']';
  } else {
    const rec = obj as Record<string, unknown>;
    const keys = Object.keys(rec)
      .filter((k) => rec[k] !== undefined)
      .sort();
    out = '{' + keys.map((k) => JSON.stringify(k) + ':' + write(rec[k], seen)).join(',') + '}';
  }
  seen.delete(obj);
  return out;
}
