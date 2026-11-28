// Types for the parser that Peggy generates at build time (npm run gen).
export function parse(input: string, options?: Record<string, unknown>): unknown;
export class SyntaxError extends Error {
  location: { start: { offset: number }; end: { offset: number } };
  expected: unknown[];
  found: string | null;
}
