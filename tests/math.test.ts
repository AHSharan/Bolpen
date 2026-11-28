import { describe, expect, it } from 'vitest';
import { dropLastTerm, parseSpokenMath, plotExpression } from '../web/src/interpreter/math';
import { evaluate } from 'mathjs';

const latex = (w: string) => {
  const r = parseSpokenMath(w);
  if (!r.ok) throw new Error(`did not parse: ${w} (${r.hint})`);
  return r.latex.replace(/\s+/g, ' ');
};
const spoken = (w: string) => {
  const r = parseSpokenMath(w);
  if (!r.ok) throw new Error(`did not parse: ${w}`);
  return r.spoken;
};
const fails = (w: string) => parseSpokenMath(w).ok === false;

describe('required cases', () => {
  it('quadratic formula in one breath', () => {
    expect(latex('x equals minus b plus minus under root b square minus 4 a c end root all over 2 a')).toBe('x=\\frac{-b\\pm \\sqrt{b^{2}-4ac}}{2a}');
  });
  it('(a+b)^2 identity', () => {
    expect(latex('a plus b whole square equals a square plus 2 a b plus b square')).toBe('\\left(a+b\\right)^{2}=a^{2}+2ab+b^{2}');
  });
  it('quadratic equation', () => {
    expect(latex('x square plus 2 x minus 15 equals 0')).toBe('x^{2}+2x-15=0');
  });
  it('trig identity', () => {
    expect(latex('sin square theta plus cos square theta equals 1')).toBe('\\sin^{2}\\theta+\\cos^{2}\\theta=1');
  });
  it('chemistry', () => {
    expect(latex('H 2 plus O 2 gives H 2 O')).toBe('\\mathrm{H_2}+\\mathrm{O_2}\\rightarrow\\mathrm{H_2O}');
  });
});

describe('numbers, variables and operators', () => {
  it.each([
    ['two point five', '2.5'],
    ['point five', '0.5'],
    ['fifteen', '15'],
    ['twenty five', '25'],
    ['4 a c', '4ac'],
    ['2 x', '2x'],
    ['a plus b', 'a+b'],
    ['a minus b', 'a-b'],
    ['a into b', 'a\\times b'],
    ['a times b', 'a\\times b'],
    ['a multiplied by b', 'a\\times b'],
    ['a divided by b', 'a\\div b'],
    ['x is equal to 5', 'x=5'],
    ['x barabar 5', 'x=5'],
    ['x not equal to 0', 'x\\neq 0'],
    ['x less than 3', 'x<3'],
    ['x greater than or equal to 2', 'x\\geq 2'],
    ['a plus or minus b', 'a\\pm b'],
    ['minus 5', '-5'],
    ['2 3', '2\\cdot 3'],
  ])('"%s" -> %s', (w, l) => expect(latex(w)).toBe(l));
});

describe('powers and roots', () => {
  it.each([
    ['x square', 'x^{2}'],
    ['x squared', 'x^{2}'],
    ['x cube', 'x^{3}'],
    ['x cubed', 'x^{3}'],
    ['x raise to n', 'x^{n}'],
    ['x raised to the power of n', 'x^{n}'],
    ['x to the power n', 'x^{n}'],
    ['x raise to minus 1', 'x^{-1}'],
    ['e raise to open bracket x plus 1 close bracket', 'e^{x+1}'],
    ['a minus b whole cube', '\\left(a-b\\right)^{3}'],
    ['a plus b whole raise to n', '\\left(a+b\\right)^{n}'],
    ['root x', '\\sqrt{x}'],
    ['under root 2', '\\sqrt{2}'],
    ['square root of x plus 1 end root', '\\sqrt{x+1}'],
    ['cube root of 27', '\\sqrt[3]{27}'],
    ['root 2 plus 1', '\\sqrt{2}+1'],
  ])('"%s" -> %s', (w, l) => expect(latex(w)).toBe(l));
});

describe('fractions and brackets', () => {
  it.each([
    ['a by b', '\\frac{a}{b}'],
    ['a over b', '\\frac{a}{b}'],
    ['1 upon 2', '\\frac{1}{2}'],
    ['fraction a plus b by 2 end fraction', '\\frac{a+b}{2}'],
    ['x plus 1 all over 2', '\\frac{x+1}{2}'],
    ['x plus 1 whole by x minus 1', '\\frac{x+1}{x}-1'],
    ['open bracket a plus b close bracket square', '\\left(a+b\\right)^{2}'],
    ['bracket open x minus 1 bracket close into bracket open x plus 1 bracket close', '\\left(x-1\\right)\\times \\left(x+1\\right)'],
    ['2 open bracket x plus 3 close bracket', '2\\left(x+3\\right)'],
  ])('"%s" -> %s', (w, l) => expect(latex(w)).toBe(l));
});

describe('functions, greek, subscripts, units', () => {
  it.each([
    ['sin theta', '\\sin\\theta'],
    ['cos square theta', '\\cos^{2}\\theta'],
    ['sin inverse x', '\\sin^{-1}x'],
    ['tan 45 degrees', '\\tan 45^{\\circ}'],
    ['log x', '\\log x'],
    ['cosec theta', '\\csc\\theta'],
    ['sin x cos x', '\\sin x\\cos x'],
    ['alpha plus beta', '\\alpha+\\beta'],
    ['2 pi r', '2\\pi r'],
    ['x sub 1 plus x sub 2', 'x_{1}+x_{2}'],
    ['v equals 20 metre per second', 'v=20\\,\\mathrm{m/s}'],
    ['R equals 5 ohm', 'r=5\\,\\Omega'],
    ['50 percent', '50\\%'],
    ['5 factorial', '5!'],
  ])('"%s" -> %s', (w, l) => expect(latex(w)).toBe(l));
});

describe('Indian and Hindi phrasings', () => {
  it.each([
    ['x वर्ग प्लस 2 x बराबर 0', 'x^{2}+2x=0'],
    ['a गुणा b', 'a\\times b'],
    ['a भाग b', 'a\\div b'],
    ['x घन माइनस 1', 'x^{3}-1'],
    ['वर्गमूल 2', '\\sqrt{2}'],
    ['x square plus teen x', 'x^{2}+3x'],
  ])('"%s" -> %s', (w, l) => expect(latex(w)).toBe(l));
});

describe('what Chrome actually types', () => {
  it.each([
    ['x² + 2x - 15 = 0', 'x^{2}+2x-15=0'],
    ['2x + 3 = 7', '2x+3=7'],
    ['ex square plus why square', 'x^{2}+y^{2}'],
    ['zed equals 4', 'z=4'],
    ['pie r square', '\\pi r^{2}'],
    ['√x', '\\sqrt{x}'],
    ['a × b ÷ c', 'a\\times b\\div c'],
    ['x = -5', 'x=-5'],
    ['x equals 3 or x', ''],
  ])('"%s" -> %s', (w, l) => {
    if (!l) expect(fails(w)).toBe(true);
    else expect(latex(w)).toBe(l);
  });
});

describe('chemistry', () => {
  it.each([
    ['C O 2', null],
    ['2 H 2 plus O 2 gives 2 H 2 O', '2\\mathrm{H_2}+\\mathrm{O_2}\\rightarrow2\\mathrm{H_2O}'],
    ['C plus O 2 gives C O 2', '\\mathrm{C}+\\mathrm{O_2}\\rightarrow\\mathrm{CO_2}'],
    ['N a plus C l 2 gives N a C l', '\\mathrm{Na}+\\mathrm{Cl_2}\\rightarrow\\mathrm{NaCl}'],
    ['N 2 plus 3 H 2 reversible arrow 2 N H 3', '\\mathrm{N_2}+3\\mathrm{H_2}\\rightleftharpoons2\\mathrm{NH_3}'],
    ['Na Cl aq gives Na plus Cl', '\\mathrm{NaCl(aq)}\\rightarrow\\mathrm{Na}+\\mathrm{Cl}'],
  ])('"%s"', (w, l) => {
    if (l) expect(latex(w)).toBe(l);
  });
  it('rejects unknown symbols instead of guessing', () => {
    expect(fails('Q 2 gives X')).toBe(true);
  });
});

describe('never guesses', () => {
  it.each(['x plus', 'under root b square minus', 'open bracket a plus b', 'a plus b close bracket', 'x equals banana', 'fraction a by b', 'equals 5 equals', ''])(
    '"%s" fails with a hint',
    (w) => {
      const r = parseSpokenMath(w);
      expect(r.ok).toBe(false);
      expect(r.ok === false && r.hint.length).toBeGreaterThan(5);
    },
  );
  it('names an unknown word', () => {
    const r = parseSpokenMath('x equals banana');
    expect(r.ok === false && r.hint).toContain('banana');
  });
});

describe('read-back', () => {
  it('speaks the canonical form', () => {
    expect(spoken('x square plus 2 x minus 15 equals 0')).toBe('x squared plus two x minus fifteen equals zero');
    expect(spoken('a plus b whole square')).toBe('a plus b, whole squared');
    expect(spoken('x equals minus b plus minus under root b square minus 4 a c end root all over 2 a')).toBe(
      'x equals minus b plus or minus the square root of b squared minus four a c, end root, all over two a',
    );
    expect(spoken('sin square theta')).toBe('sine squared theta');
  });
});

describe('editing helpers and plotting', () => {
  it('drops the last term', () => {
    expect(dropLastTerm('x square plus 2 x minus 15')).toBe('x square plus 2 x');
    expect(dropLastTerm('x equals 5')).toBe('x');
    expect(dropLastTerm('x')).toBe(null);
  });
  it('compiles to math.js for plotting', () => {
    const p = plotExpression('y equals x square minus 4');
    expect('mathjs' in p).toBe(true);
    if ('mathjs' in p) {
      expect(evaluate(p.mathjs, { x: 3 })).toBe(5);
      expect(evaluate(p.mathjs, { x: -2 })).toBe(0);
    }
    const q = plotExpression('y equals sin x');
    if ('mathjs' in q) expect(evaluate(q.mathjs, { x: 0 })).toBe(0);
    expect('error' in plotExpression('x equals 5')).toBe(true);
  });
  it('uses personal corrections only when given', () => {
    expect(parseSpokenMath('sin data').ok).toBe(false);
    const r = parseSpokenMath('sin data', { data: 'theta' });
    expect(r.ok && r.latex).toBe('\\sin\\theta');
  });
});
