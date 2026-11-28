import { describe, expect, it } from 'vitest';
import { parseMathLine } from '../web/src/interpreter/math';

// The maths examples promised in the README.
describe('README maths examples', () => {
  it.each([
    ['y is proportional to x', 'y\\propto x'],
    ['x is approximately 3.14', 'x\\approx 3.14'],
    ['in triangle ABC comma angle B equals 90 degrees', '\\text{In }\\triangle ABC\\text{, }\\angle B=90^{\\circ}'],
  ])('%s', (said, latex) => {
    const r = parseMathLine(said);
    expect(r.ok && r.latex).toBe(latex);
  });
});
