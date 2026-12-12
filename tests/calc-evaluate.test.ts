import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { evaluate, formatNumber, MAX_EXPRESSION, type Angle } from '../web/src/calc/evaluate';

/** The text the calculator shows, or the error. */
const show = (src: string, angle: Angle = 'deg') => {
  const r = evaluate(src, angle);
  return r.ok ? r.text : `! ${r.error}`;
};

describe('the exam calculator works out', () => {
  it('the four operations, in the usual order', () => {
    expect(show('45 ÷ 3')).toBe('15');
    expect(show('45/3')).toBe('15');
    expect(show('2 + 3 × 4')).toBe('14');
    expect(show('2+3*4')).toBe('14');
    expect(show('10 − 4 − 3')).toBe('3');
    expect(show('10 - 4 - 3')).toBe('3');
    expect(show('100 ÷ 10 ÷ 5')).toBe('2');
    expect(show('7 x 6')).toBe('42');
    expect(show('0.1 + 0.2')).toBe('0.3');
    expect(show('.5 + 5.')).toBe('5.5');
  });

  it('brackets, and a bracket left open at the end', () => {
    expect(show('(2 + 3) × 4')).toBe('20');
    expect(show('((1 + 2) × (3 + 4))')).toBe('21');
    expect(show('2 × (3 + 4')).toBe('14');
    expect(show('√(9 + 16')).toBe('5');
  });

  it('multiplying with no sign between', () => {
    expect(show('2π')).toBe('6.28318530718');
    expect(show('2(3 + 4)')).toBe('14');
    expect(show('(1 + 2)(3 + 4)')).toBe('21');
    expect(show('3 sin 30')).toBe('1.5');
    expect(show('2√9')).toBe('6');
  });

  it('signs and powers', () => {
    expect(show('−5 + 2')).toBe('−3');
    expect(show('-2^2')).toBe('−4');
    expect(show('(−2)^2')).toBe('4');
    expect(show('2^10')).toBe('1024');
    expect(show('2^3^2')).toBe('512');
    expect(show('2^−1')).toBe('0.5');
    expect(show('5²')).toBe('25');
    expect(show('(−3)²')).toBe('9');
    expect(show('−3²')).toBe('−9');
    expect(show('3² + 4²')).toBe('25');
    expect(show('16^0.5')).toBe('4');
    expect(show('2 − −3')).toBe('5');
  });

  it('roots, logs, π and e', () => {
    expect(show('√16')).toBe('4');
    expect(show('√16 + 9')).toBe('13');
    expect(show('sqrt(2)')).toBe('1.41421356237');
    expect(show('log(1000)')).toBe('3');
    expect(show('log 100')).toBe('2');
    expect(show('ln(e)')).toBe('1');
    expect(show('ln e^2')).toBe('2');
    expect(show('π')).toBe('3.14159265359');
    expect(show('pi')).toBe('3.14159265359');
    expect(show('e')).toBe('2.71828182846');
  });

  it('sin, cos and tan in degrees, exactly at the usual angles', () => {
    expect(show('sin(30)')).toBe('0.5');
    expect(show('cos(60)')).toBe('0.5');
    expect(show('tan(45)')).toBe('1');
    expect(show('sin(90)')).toBe('1');
    expect(show('cos(90)')).toBe('0');
    expect(show('sin(180)')).toBe('0');
    expect(show('tan(180)')).toBe('0');
    expect(show('cos(−60)')).toBe('0.5');
    expect(show('sin(30)²')).toBe('0.25');
    expect(show('sin 30²')).toBe(show('sin(900)'));
    expect(show('sin(30)^2 + cos(30)^2')).toBe('1');
  });

  it('and in radians', () => {
    expect(show('sin(π/6)', 'rad')).toBe('0.5');
    expect(show('cos(π)', 'rad')).toBe('−1');
    expect(show('sin(π)', 'rad')).toBe('0');
    expect(show('sin(30)', 'rad')).toBe('−0.988031624093');
    // A ° keeps its meaning in either unit.
    expect(show('sin(30°)', 'rad')).toBe('0.5');
    expect(show('sin(30°)', 'deg')).toBe('0.5');
    expect(show('180°', 'rad')).toBe('3.14159265359');
  });

  it('very large and very small answers, in a form it reads back', () => {
    expect(show('10^21')).toBe('1×10^21');
    expect(show('1.5 ÷ 10^7')).toBe('1.5×10^−7');
    expect(show('1.5×10^−7 × 2')).toBe('3×10^−7');
    expect(show('123456789 × 1000')).toBe('123456789000');
    expect(show('1 ÷ 3')).toBe('0.333333333333');
    expect(show('2 ÷ 3')).toBe('0.666666666667');
    expect(show('−1 ÷ 3')).toBe('−0.333333333333');
  });
});

describe('it says what is wrong, and never shows Infinity or NaN', () => {
  it.each([
    ['', 'Type or say a sum.'],
    ['   ', 'Type or say a sum.'],
    ['5 ÷ 0', 'Cannot divide by zero.'],
    ['5 ÷ (3 − 3)', 'Cannot divide by zero.'],
    ['0^−1', 'Cannot divide by zero.'],
    ['√(−4)', 'There is no square root of a negative number.'],
    ['log(0)', 'log needs a number above 0.'],
    ['ln(−1)', 'ln needs a number above 0.'],
    ['tan(90)', 'tan is not defined at 90°.'],
    ['tan(−270)', 'tan is not defined at −270°.'],
    ['(−8)^(1÷3)', 'This power has no real answer.'],
    ['10^400', 'The answer is too large.'],
    ['10^200 × 10^200', 'The answer is too large.'],
    ['2 +', 'The sum is not finished.'],
    ['× 3', 'A number is missing before "×".'],
    ['2 × ÷ 3', 'A number is missing before "÷".'],
    ['²', 'A number is missing before "²".'],
    ['()', 'The brackets are empty.'],
    ['2 + 3)', 'There is a ")" without a "(".'],
    ['2 3', 'Put a sign between the numbers.'],
    ['1.2.3', 'Put a sign between the numbers.'],
    ['2 + y', 'The calculator does not know "y".'],
    ['alert(1)', 'The calculator does not know "a".'],
    ['2; 3', 'The calculator does not know ";".'],
  ])('%s', (src, error) => {
    expect(evaluate(src)).toEqual({ ok: false, error });
  });

  it('in radians tan has no value at π/2', () => {
    expect(evaluate('tan(π/2)', 'rad')).toEqual({ ok: false, error: 'tan is not defined there.' });
  });

  it('long or deeply nested input is refused, not run', () => {
    expect(evaluate('1+'.repeat(MAX_EXPRESSION))).toEqual({ ok: false, error: 'That is too long for the calculator.' });
    expect(evaluate('('.repeat(60) + '1')).toEqual({ ok: false, error: 'Too many brackets or signs inside each other.' });
    expect(evaluate('-'.repeat(60) + '1')).toEqual({ ok: false, error: 'Too many brackets or signs inside each other.' });
  });

  it('the calculator never hands text to eval or Function', () => {
    const src = readFileSync(new URL('../web/src/calc/evaluate.ts', import.meta.url), 'utf8').replace(/\/\/.*$/gm, '');
    expect(src).not.toMatch(/\beval\s*\(|\bFunction\s*\(|new Function/);
  });
});

describe('formatNumber', () => {
  it('shows 12 significant figures and a true minus', () => {
    expect(formatNumber(0)).toBe('0');
    expect(formatNumber(-0)).toBe('0');
    expect(formatNumber(15)).toBe('15');
    expect(formatNumber(-2.5)).toBe('−2.5');
    expect(formatNumber(Math.PI)).toBe('3.14159265359');
    expect(formatNumber(0.000001)).toBe('0.000001');
    expect(formatNumber(1e15)).toBe('1×10^15');
    expect(formatNumber(-2.5e-9)).toBe('−2.5×10^−9');
  });
});
