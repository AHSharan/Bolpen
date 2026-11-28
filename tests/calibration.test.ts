import { describe, expect, it } from 'vitest';
import { align, deriveCorrections, mathsWer, pauseWindow, snrDb, wer, wordsOf } from '../web/src/state/calibration';

describe('calibration scoring', () => {
  it('word error rate', () => {
    expect(wer(wordsOf('the sky is blue'), wordsOf('The sky is blue.'))).toBe(0);
    expect(wer(wordsOf('the sky is blue'), wordsOf('the sky was blue'))).toBe(0.25);
    expect(wer(wordsOf('a b'), wordsOf('x y z w'))).toBe(1);
  });
  it('compares maths on grammar tokens', () => {
    expect(mathsWer('x square plus 2 x minus 15 equals 0', 'x² + 2x - 15 = 0')).toBe(0);
    expect(mathsWer('x square plus 2 x minus 15 equals 0', 'eggs square plus two x minus fifteen equals zero')).toBe(0);
    expect(mathsWer('x square plus 2 x minus 15 equals 0', 'x square plus 2 x minus 50 equals 0')).toBeGreaterThan(0);
  });
  it('aligns words', () => {
    expect(align(['sin', 'theta'], ['sin', 'data'])).toEqual([
      ['sin', 'sin'],
      ['theta', 'data'],
    ]);
  });
  it('learns maths corrections but never remaps words the grammar knows', () => {
    expect(deriveCorrections('sin theta plus cos theta', 'sin data plus cos data')).toEqual({ data: 'theta' });
    expect(deriveCorrections('x square plus 2 x', 'ex square plus 2 x')).toEqual({});
    expect(deriveCorrections('x square plus 2 x', 'x squared plus 2 x')).toEqual({});
  });
  it('slower speakers get a longer pause window, within 600 to 2500 ms', () => {
    expect(pauseWindow(10, 4000)).toBeLessThan(pauseWindow(10, 10000));
    expect(pauseWindow(100, 1000)).toBe(600);
    expect(pauseWindow(1, 60000)).toBe(2500);
    expect(pauseWindow(0, 0)).toBe(1000);
  });
  it('signal to noise ratio', () => {
    expect(snrDb(0.1, 0.01)).toBe(20);
    expect(snrDb(0, 0.01)).toBe(null);
  });
});
