import { describe, expect, it } from 'vitest';
import { lineGap } from '../web/src/ui/exam/lines';

describe('ruled lines in the answer', () => {
  it('pads a maths or diagram block to the next rule, so the text after it sits on the lines', () => {
    expect(lineGap(100, 40)).toBe(20);
    expect(lineGap(120, 40)).toBe(0);
    expect(lineGap(81, 40)).toBe(39);
  });

  it('ignores sub-pixel rounding, and does nothing without a line height', () => {
    expect(lineGap(120.3, 40)).toBe(0);
    expect(lineGap(119.7, 40)).toBe(0);
    expect(lineGap(100, 0)).toBe(0);
    expect(lineGap(100, NaN)).toBe(0);
  });
});
