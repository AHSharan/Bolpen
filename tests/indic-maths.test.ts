import { describe, expect, it } from 'vitest';
import { interpret } from '../web/src/interpreter';
import { parseMathLine } from '../web/src/interpreter/math';
import { indicMaths, rereadEnd, variableLikely, xOrOneAnswer } from '../web/src/interpreter/math/indic';
import type { Ctx } from '../web/src/interpreter/types';

// Maths said in Hindi and Marathi, as Chrome writes it in Devanagari: Hindi and Marathi maths
// words, English maths words in Devanagari, number words and Devanagari digits.

const latexOf = (said: string) => {
  const r = parseMathLine(indicMaths(said).words);
  return r.ok ? r.latex.replace(/\\left|\\right|\s/g, '') : `FAILED: ${r.hint}`;
};

describe('maths in Hindi and Marathi', () => {
  const CASES: [string, string][] = [
    // English maths words written in Devanagari
    ['एक्स स्क्वेयर प्लस 2 एक्स माइनस 15 बराबर 0', 'x^{2}+2x-15=0'],
    ['एक्स स्क्वायर प्लस 5 एक्स प्लस 6 इक्वल्स 0', 'x^{2}+5x+6=0'],
    ['ए स्क्वेयर प्लस बी स्क्वेयर बराबर सी स्क्वेयर', 'a^{2}+b^{2}=c^{2}'],
    ['एक्स इक्वल टू 5', 'x=5'],
    ['एक्स रेज़ टू 4', 'x^{4}'],
    ['वाई बराबर एक्स क्यूब माइनस 8', 'y=x^{3}-8'],
    ['ज़ेड बराबर एक्स टाइम्स वाई', 'z=x\\timesy'],
    ['2 इनटू 3 बराबर 6', '2\\times3=6'],
    ['ए बाय बी', '\\frac{a}{b}'],
    ['एक्स डिवाइडेड बाय 4', 'x\\div4'],
    ['ब्रैकेट ए प्लस बी ब्रैकेट क्लोज़ स्क्वेयर', '(a+b)^{2}'],
    ['ए प्लस बी होल स्क्वेयर', '(a+b)^{2}'],
    ['ए प्लस बी ऑल ओवर 2', '\\frac{a+b}{2}'],
    ['अंडर रूट बी स्क्वेयर माइनस 4 ए सी एंड रूट', '\\sqrt{b^{2}-4ac}'],
    ['साइन थीटा बराबर 1 बटा 2', '\\sin\\theta=\\frac{1}{2}'],
    ['कॉस 60 डिग्री बराबर 1 बटा 2', '\\cos60^{\\circ}=\\frac{1}{2}'],
    ['टैन 45 डिग्री बराबर एक', '\\tan45^{\\circ}=1'],
    ['अल्फा प्लस बीटा बराबर 90 डिग्री', '\\alpha+\\beta=90^{\\circ}'],
    ['पाई आर स्क्वेयर', '\\pir^{2}'],
    // Hindi maths words
    ['x का वर्ग धन y का वर्ग बराबर z का वर्ग', 'x^{2}+y^{2}=z^{2}'],
    ['a का घन ऋण b का घन', 'a^{3}-b^{3}'],
    ['एक्स की घात 3', 'x^{3}'],
    ['2 गुणा 3 बराबर 6', '2\\times3=6'],
    ['12 भाग 4 बराबर 3', '12\\div4=3'],
    ['एक्स बटा 2 बराबर 7', '\\frac{x}{2}=7'],
    ['वर्गमूल 16 बराबर 4', '\\sqrt{16}=4'],
    ['16 का वर्गमूल बराबर 4', '\\sqrt{16}=4'],
    ['x को 2 से भाग दो', 'x\\div2'],
    ['x 5 से बड़ा है', 'x>5'],
    ['x 5 से बड़ा या बराबर है', 'x\\geq5'],
    ['तीन एक्स प्लस पांच बराबर बीस', '3x+5=20'],
    ['२ एक्स माइनस ४ बराबर ०', '2x-4=0'],
    ['50 प्रतिशत', '50\\%'],
    // Marathi
    ['एक्स स्क्वेअर अधिक 5 एक्स वजा 6 बरोबर 0', 'x^{2}+5x-6=0'],
    ['दोन क्ष अधिक तीन बरोबर नऊ', '2x+3=9'],
    ['क्ष गुणिले 3 बरोबर 12', 'x\\times3=12'],
    ['x भागिले 2 बरोबर 5', 'x\\div2=5'],
    ['क्षचा वर्ग वजा 4 बरोबर 0', 'x^{2}-4=0'],
    ['x 5 पेक्षा लहान आहे', 'x<5'],
  ];

  it.each(CASES)('%s → %s', (said, latex) => {
    expect(latexOf(said)).toBe(latex);
  });

  it('every one of them is written as maths in maths mode, never taken for a command', () => {
    const ctx = { mode: 'maths', lang: 'hi', paused: false, awaiting: null, spelling: false } as Ctx;
    for (const [said] of CASES) expect(interpret(said, ctx).type, said).toBe('content_math');
  });

  it('keeps words it does not know, so a line can mix words and maths', () => {
    const r = parseMathLine(indicMaths('पाइथागोरस प्रमेय से AC स्क्वेयर बराबर AB स्क्वेयर प्लस BC स्क्वेयर').words);
    expect(r.ok && r.latex).toContain('AC^{2}=AB^{2}+BC^{2}');
    expect(r.ok && r.latex).toContain('पाइथागोरस प्रमेय से');
    expect(indicMaths('न्यूटन का नियम').words).toBe('न्यूटन का नियम');
    // A quantity named in Hindi, then its value.
    expect(latexOf('क्षेत्रफल बराबर पाई आर स्क्वेयर')).toBe('\\text{क्षेत्रफल}=\\pir^{2}');
  });

  it('reads "या" between two equations as "or"', () => {
    expect(indicMaths('एक्स बराबर 3 या एक्स बराबर माइनस 5').words).toBe('x equals 3 or x equals minus 5');
  });
});

describe('x or one?', () => {
  it('a variable is likelier: before a power, after a number, alone before equals', () => {
    const toks = (s: string) => s.split(' ');
    expect(variableLikely(toks('एक स्क्वेयर प्लस 1'), 0)).toBe(true);
    expect(variableLikely(toks('2 एक प्लस 1'), 1)).toBe(true);
    expect(variableLikely(toks('एक बराबर 4'), 0)).toBe(true);
    expect(variableLikely(toks('2 प्लस एक बराबर 3'), 2)).toBe(false);
    expect(variableLikely(toks('एक बटा 2'), 0)).toBe(false);
    expect(variableLikely(toks('टैन 45 बराबर एक'), 3)).toBe(false);
  });

  it('writes x where x is far likelier, and asks', () => {
    const m = indicMaths('एक स्क्वेयर प्लस 2 एक माइनस 15 बराबर 0');
    expect(m.words).toBe('x square plus 2 x minus 15 equals 0');
    expect(m.xOrOne).toEqual({ x: 'x square plus 2 x minus 15 equals 0', one: '1 square plus 2 1 minus 15 equals 0' });
    expect(indicMaths('एक बराबर 4')).toEqual({ words: 'x equals 4', xOrOne: { x: 'x equals 4', one: '1 equals 4' } });
  });

  it('does not ask where one is the plain reading', () => {
    for (const said of ['एक बटा 2', 'टैन 45 डिग्री बराबर एक', '2 प्लस एक बराबर 3', 'एक्स प्लस 1 बराबर 5']) expect(indicMaths(said).xOrOne, said).toBeUndefined();
  });

  it("asks when Chrome's other guesses differ only by एक and एक्स, or 1 and x", () => {
    const m = indicMaths('एक्स प्लस 2 बराबर 5', ['एक्स प्लस 2 बराबर 5', 'एक प्लस 2 बराबर 5']);
    expect(m.words).toBe('x plus 2 equals 5');
    expect(m.xOrOne).toEqual({ x: 'x plus 2 equals 5', one: '1 plus 2 equals 5' });
    // The top reading stays when nothing makes x likelier.
    const n = indicMaths('1 प्लस 2 बराबर 3', ['x प्लस 2 बराबर 3']);
    expect(n.words).toBe('1 plus 2 equals 3');
    expect(n.xOrOne?.x).toBe('x plus 2 equals 3');
    // Other differences: no question.
    expect(indicMaths('एक्स प्लस 2 बराबर 5', ['एक्स प्लस 3 बराबर 5', 'एक प्लस 3 बराबर 5']).xOrOne).toBeUndefined();
  });

  it('the answer rewrites only the words just written', () => {
    const m = indicMaths('2 एक बराबर 10');
    const line = `x square minus 4 equals 0 ${m.words}`;
    expect(m.words).toBe('2 x equals 10');
    expect(rereadEnd(line, m.words, m.xOrOne!.one)).toBe('x square minus 4 equals 0 2 1 equals 10');
    expect(rereadEnd(line, m.words, m.xOrOne!.x)).toBe(line);
    expect(rereadEnd('y equals 3', m.words, m.xOrOne!.one)).toBeNull();
  });

  it('one spoken word answers it', () => {
    expect(['x', 'X', 'एक्स', 'ex', 'एक्स वाला'].map(xOrOneAnswer)).toEqual(['x', 'x', 'x', 'x', 'x']);
    expect(['one', 'एक', '1', 'वन'].map(xOrOneAnswer)).toEqual(['one', 'one', 'one', 'one']);
    expect(xOrOneAnswer('प्लस 2')).toBeNull();
  });
});

describe('maths mode routing', () => {
  const ctx = (lang: 'hi' | 'mr' | 'en', alternatives?: string[]) => ({ mode: 'maths', lang, paused: false, awaiting: null, spelling: false, alternatives }) as Ctx;

  it('a Hindi or Marathi line reaches the equation as English maths words', () => {
    const a = interpret('एक्स स्क्वेयर प्लस 2 एक्स माइनस 15 बराबर 0', ctx('hi'));
    expect(a.type === 'content_math' && a.words).toBe('x square plus 2 x minus 15 equals 0');
    expect(a.explanation).toContain('एक्स स्क्वेयर');
    const m = interpret('क्ष वर्ग वजा 9 बरोबर 0', ctx('mr'));
    expect(m.type === 'content_math' && m.words).toBe('x square minus 9 equals 0');
  });

  it('asks "x or one?" through the action', () => {
    const a = interpret('एक स्क्वेयर बराबर 9', ctx('hi'));
    expect(a.type === 'content_math' && a.xOrOne).toEqual({ x: 'x square equals 9', one: '1 square equals 9' });
    expect(a.explanation).toContain('x or one?');
    const b = interpret('एक्स प्लस 2 बराबर 5', ctx('hi', ['एक्स प्लस 2 बराबर 5', 'एक प्लस 2 बराबर 5']));
    expect(b.type === 'content_math' && b.xOrOne?.one).toBe('1 plus 2 equals 5');
  });

  it('English maths is unchanged', () => {
    const a = interpret('x square plus 1 equals 0', ctx('en', ['x square plus 1 equals 0', '1 square plus 1 equals 0']));
    expect(a).toEqual({ type: 'content_math', words: 'x square plus 1 equals 0', explanation: 'Heard "x square plus 1 equals 0" → added to the equation' });
  });

  it('commands said in Hindi still work in maths mode', () => {
    const a = interpret('नेक्स्ट क्वेश्चन', ctx('hi'));
    expect(a.type === 'command' && a.id).toBe('next');
  });
});
