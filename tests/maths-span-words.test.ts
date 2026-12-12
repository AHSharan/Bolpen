import { describe, expect, it } from 'vitest';
import { formatSpoken } from '../web/src/interpreter/text';

// B12: plain English words between two pieces of maths end the maths span, and the spaces
// around them stay. "7 ∝ 8ifI ∝ G" was written for "7 is proportional to 8 if I is proportional to G".
const science = (s: string) => formatSpoken(s, 'en', { capitalizeFirst: false, science: true }).text;

describe('English words end an inline maths span', () => {
  it.each([
    ['7 is proportional to 8 if I is proportional to G', '7 ∝ 8 if I ∝ G'],
    ['x is greater than 2 and y is less than 3', 'x > 2 and y < 3'],
    ['F is proportional to m so a is constant', 'F ∝ m so a is constant'],
    ['v equals u plus a t where a is acceleration', 'v = u + at where a is acceleration'],
    ['x equals 2 if y equals 3', 'x = 2 if y = 3'],
    ['I is proportional to V if R is fixed', 'I ∝ V if R is fixed'],
    ['x equals 1 did you get it', 'x = 1 did you get it'],
    ['k equals 9 you see', 'k = 9 you see'],
    ['x equals 5 she said', 'x = 5 she said'],
    ['a equals 3 etc', 'a = 3 etc'],
    ['b equals 7 due to friction', 'b = 7 due to friction'],
    // Real products of letters still join.
    ['E equals m c square', 'E = mc²'],
    ['F equals m a for a body of mass m', 'F = ma for a body of mass m'],
  ])('"%s" -> "%s"', (said, written) => {
    expect(science(said)).toBe(written);
  });

  it('never glues words together', () => {
    for (const said of [
      '7 is proportional to 8 if I is proportional to G',
      'x is greater than 2 and y is less than 3',
      'F is proportional to m so a is constant',
      'v equals u plus a t where a is acceleration',
    ]) {
      for (const w of ['if', 'and', 'so', 'where']) {
        if (said.includes(` ${w} `)) expect(science(said)).toContain(` ${w} `);
      }
    }
  });
});
