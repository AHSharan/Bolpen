import type { DiagramOp } from './ops';

export type DiagramParse = { ok: true; op: DiagramOp; explanation: string } | { ok: false; hint: string };

// Placeholder until phase 4 adds the diagram grammar.
export function parseDiagramCommand(_text: string): DiagramParse {
  return { ok: false, hint: 'diagram commands arrive in the next build' };
}
