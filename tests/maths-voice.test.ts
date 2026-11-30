import { describe, expect, it } from 'vitest';
import { interpret } from '../web/src/interpreter';
import { dropLastTerm, parseMathLine } from '../web/src/interpreter/math';

const maths = { mode: 'maths' as const, lang: 'en' as const, paused: false, awaiting: null, spelling: false };
const text = { ...maths, mode: 'text' as const };
const latexOf = (words: string) => {
  const r = parseMathLine(words);
  return r.ok ? r.latex.replace(/\\left|\\right|\s/g, '') : `FAILED: ${r.hint}`;
};

describe('maths as students say it', () => {
  it('a plain "bracket" opens a bracket, or closes the one still open', () => {
    expect(latexOf('bracket x plus 5 close bracket bracket x minus 3 close bracket equals 0')).toBe('(x+5)(x-3)=0');
    expect(latexOf('bracket x plus 5 bracket bracket x minus 3 bracket equals 0')).toBe('(x+5)(x-3)=0');
    expect(latexOf('x into bracket x plus 5 bracket')).toContain('(x+5)');
    expect(latexOf('open bracket a plus b close bracket square')).toContain('(a+b)^{2}');
    expect(latexOf('open bracket x plus 1 end bracket square')).toContain('(x+1)^{2}');
  });

  it('paper colour and theme by voice', () => {
    const p = interpret('peach paper', text);
    expect(p.type === 'command' && p.id === 'paper' && p.args?.paper).toBe('peach');
    const t = interpret('dark mode', maths);
    expect(t.type === 'command' && t.id === 'theme' && t.args?.theme).toBe('dark');
    expect(interpret('the paper was white and the ink was blue full stop', text).type).toBe('content_text');
  });

  it('a worked quadratic, line by line', () => {
    expect(latexOf('x square plus 2x minus 15 equals 0')).toBe('x^{2}+2x-15=0');
    expect(latexOf('x square plus 5x minus 3x minus 15 equals 0')).toBe('x^{2}+5x-3x-15=0');
  });

  it('"delete last term" keeps the words as said ("so" stays "so")', () => {
    expect(dropLastTerm('so x equals minus 5 or x equals 3')).toBe('so x equals minus 5 or x');
  });

  it('an instruction Bolpen does not know is not written into the equation', () => {
    for (const said of ['go to first equation', 'go to the first line', 'make x square into x cube', 'make x square in x square minus 5x']) {
      const a = interpret(said, maths);
      expect(a.type, said).toBe('ignored');
      expect(a.explanation).toContain('literally');
    }
    // "literally" writes it anyway; real maths and known commands still work.
    expect(interpret('literally go to first equation', maths).type).toBe('content_math');
    expect(interpret('x square plus 2x minus 15 equals 0', maths).type).toBe('content_math');
    expect(interpret('by Pythagoras theorem comma AC square equals AB square plus BC square', maths).type).toBe('content_math');
    const r = interpret('replace 5x with 6x', maths);
    expect(r.type === 'command' && r.id).toBe('replace');
    // Text mode is unchanged.
    expect(interpret('go to the market', text).type).toBe('content_text');
  });
});
