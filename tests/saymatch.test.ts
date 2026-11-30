import { describe, expect, it } from 'vitest';
import { lineScore, matchLine } from '../web/src/state/saymatch';

const MATHS = ['go to question 3', 'by Pythagoras theorem comma AC square equals AB square plus BC square', 'next step', 'AC square equals 6 square plus 8 square equals 100', 'next step', 'so AC equals 10 centimetres'];
const DRAW = ['go to question 5', 'wire from B3 to I3', 'wire from I3 to I8', 'wire from I8 to B8'];

describe("the guided demo's line tracking", () => {
  it('matches a line whatever the punctuation, capitals and number style', () => {
    expect(lineScore('the clear sky appears blue because of Rayleigh scattering full stop', 'The clear sky appears blue because of Rayleigh scattering.')).toBeGreaterThanOrEqual(0.8);
    expect(lineScore('so AC equals 10 centimetres', 'so AC equals ten centimetres')).toBe(1);
    expect(lineScore("according to Rayleigh's law comma", 'according to Rayleigh law comma')).toBe(1);
  });

  it('allows a few misheard words but not a different sentence', () => {
    expect(matchLine(['the clear sky appears blue because of Rayleigh scattering full stop'], 0, 'the clear sky appears blue because of really scattering full stop')).toBe(0);
    expect(matchLine(['the clear sky appears blue because of Rayleigh scattering full stop'], 0, 'what is the answer')).toBe(-1);
  });

  it('follows the lines in order, so a repeated line counts at the right place', () => {
    expect(matchLine(MATHS, 0, 'go to question 3')).toBe(0);
    expect(matchLine(MATHS, 2, 'next step')).toBe(2);
    expect(matchLine(MATHS, 4, 'next step')).toBe(4);
    expect(matchLine(MATHS, 3, 'next step')).toBe(4);
  });

  it('picks the line that fits best when two are alike', () => {
    expect(matchLine(DRAW, 1, 'wire from B3 to I3')).toBe(1);
    expect(matchLine(DRAW, 1, 'wire from I3 to I8')).toBe(2);
    expect(matchLine(DRAW, 1, 'wire from I8 to B8')).toBe(-1);
  });
});
