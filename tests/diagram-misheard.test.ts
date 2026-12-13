import { describe, expect, it } from 'vitest';
import { parseDiagramCommand } from '../web/src/interpreter/diagram/parser';

// The shape that starts a drawing command is often misheard: those words still draw the shape.
describe('misheard shape names', () => {
  it('reads them as the shape', () => {
    expect(parseDiagramCommand('vowels from H3 to B7').ok).toBe(true);
    expect(parseDiagramCommand('vowel from B3 to H7').ok).toBe(true);
    expect(parseDiagramCommand('lion from A to B').ok).toBe(parseDiagramCommand('line from A to B').ok);
    expect(parseDiagramCommand('cycle centre E5 radius 3').ok).toBe(true);
  });
});
