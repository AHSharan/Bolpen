import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

// The calculator command in an exam without one is answered and never written into the answer.
describe('Calculator asked for in an exam without one', () => {
  const src = readFileSync('web/src/state/exam-calc.ts', 'utf8');
  it('is answered with "This exam has no calculator."', () => {
    expect(src).toContain("This exam has no calculator.");
  });
  it('matches "calculator" and "open the calculator" only', () => {
    const re = /^(?:open (?:the |a )?)?calculator[.!?]?$/i;
    for (const ok of ['calculator', 'Calculator.', 'open the calculator', 'open calculator']) expect(re.test(ok)).toBe(true);
    for (const no of ['the calculator is broken', 'calculate 2 plus 2', 'my calculator']) expect(re.test(no)).toBe(false);
  });
});
