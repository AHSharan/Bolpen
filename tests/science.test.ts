import { describe, expect, it } from 'vitest';
import { parseMathLine, parseSpokenMath } from '../web/src/interpreter/math';
import { chemistryInText, formula, splitMaths } from '../web/src/interpreter/math/mixed';

const uni = (t: string) =>
  splitMaths(t, 'text')
    .map((p) => (p.t === 'math' ? p.unicode : p.text))
    .join(' ');

describe('science inside a written answer', () => {
  it.each([
    ['I is proportional to 1 over lambda to the power 4', 'I ∝ 1/λ⁴'],
    ['the intensity I is proportional to 1 over lambda to the power 4', 'the intensity I ∝ 1/λ⁴'],
    ['so lambda is approximately 450 nanometres', 'so λ ≈ 450 nm'],
    ['c equals 3 times 10 to the power 8 metres per second', 'c = 3 × 10⁸ m/s'],
    ['E equals m c square', 'E = mc²'],
    ['a wavelength of 10 to the power minus 9 metres', 'a wavelength of 10⁻⁹ m'],
    ['I is inversely proportional to lambda to the power 4', 'I ∝ 1/λ⁴'],
  ])('%s', (said, written) => {
    expect(uni(said)).toBe(written);
  });

  it.each([
    'the sky appears blue because of Rayleigh scattering',
    'speed equals distance over time',
    'blue light is scattered about five times more than red light',
    'a square has four equal sides',
    'so the air in our atmosphere scatters it far more than red light',
    'one of the colours is blue',
  ])('leaves ordinary sentences alone: %s', (said) => {
    expect(splitMaths(said, 'text').every((p) => p.t === 'text')).toBe(true);
  });

  it('writes chemical formulas with subscripts', () => {
    expect(formula('CO2')).toBe('CO₂');
    expect(formula('C6H12O6')).toBe('C₆H₁₂O₆');
    expect(formula('NaCl')).toBe(null);
    expect(formula('I')).toBe(null);
    expect(chemistryInText('6 CO2 plus 6 H2O gives C6H12O6 plus 6 O2'.split(' ')).join(' ')).toBe('6CO₂ + 6H₂O → C₆H₁₂O₆ + 6O₂');
    expect(chemistryInText('plants take in CO2 and give out O2.'.split(' ')).join(' ')).toBe('plants take in CO₂ and give out O₂.');
    expect(chemistryInText('water is H 2 O'.split(' ')).join(' ')).toBe('water is H₂O');
  });
});

describe('words and maths on one line (proofs)', () => {
  const line = (t: string) => {
    const r = parseMathLine(t);
    if (!r.ok) throw new Error(r.hint);
    return r;
  };
  it('the Pythagoras step', () => {
    const r = line('by Pythagoras theorem comma AC square equals AB square plus BC square');
    expect(r.parts?.map((p) => (p.t === 'text' ? p.text : p.latex))).toEqual(['By Pythagoras theorem,', 'AC^{2}=AB^{2}+BC^{2}']);
  });
  it('keeps capital point names in pure maths lines', () => {
    expect(line('AC square equals 6 square plus 8 square equals 100').latex).toBe('AC^{2}=6^{2}+8^{2}=100');
    expect(line('x square plus 2 x minus 15 equals 0').latex).toBe('x^{2}+2x-15=0');
  });
  it('angle and triangle names', () => {
    const r = line('in triangle ABC comma angle B equals 90 degrees');
    expect(r.parts?.map((p) => (p.t === 'text' ? p.text : p.latex))).toEqual(['In', '\\triangle ABC', ',', '\\angle B=90^{\\circ}']);
  });
  it('units and words after the answer', () => {
    const r = line('so AC equals 10 centimetres');
    expect(r.parts?.map((p) => (p.t === 'text' ? p.text : p.latex))).toEqual(['So', 'AC=10\\,\\mathrm{cm}']);
  });
  it('plain words are a line of their own', () => {
    expect(line('hence proved').parts).toEqual([{ t: 'text', text: 'Hence proved' }]);
  });
  it('broken maths is still reported, not hidden as words', () => {
    expect(parseMathLine('x squire plus 2').ok).toBe(false);
  });
  it('proportional and approximately in maths mode', () => {
    const r = parseSpokenMath('F is proportional to m a', {}, { strict: true, mark: 'notFirst' });
    expect(r.ok && r.latex).toBe('f\\propto ma');
  });
});

describe('dictated sentences with science', () => {
  it('formats the Rayleigh sentence', async () => {
    const { formatSpoken } = await import('../web/src/interpreter/text');
    const f = (t: string, cap = true) => formatSpoken(t, 'en', { capitalizeFirst: cap, science: true }).text;
    expect(f("according to Rayleigh's law comma I is proportional to 1 over lambda to the power 4 full stop")).toBe("According to Rayleigh's law, I ∝ 1/λ⁴.");
    expect(f('lambda is approximately 450 nanometres full stop')).toBe('λ ≈ 450 nm.');
    expect(f('plants take in CO2 and give out O2 full stop')).toBe('Plants take in CO₂ and give out O₂.');
    expect(f('the sky appears blue full stop')).toBe('The sky appears blue.');
  });
});
