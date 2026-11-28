import { describe, expect, it } from 'vitest';
import { formatSpoken } from '../web/src/interpreter/text';

// Science notation must never fire on ordinary sentences: a scribe that "improves" prose
// would be adding content. These are typical Class X answers, said the way students say them.
const f = (t: string) => formatSpoken(t, 'en', { capitalizeFirst: true, science: true }).text;
const plain = (t: string) => formatSpoken(t, 'en', { capitalizeFirst: true }).text;

const PROSE = [
  'the angle of incidence is equal to the angle of reflection',
  'a ray of light passing through the optical centre of a lens does not deviate',
  'the image formed by a plane mirror is virtual and erect',
  'when white light passes through a prism it splits into seven colours',
  'red light has the longest wavelength and violet light has the shortest',
  'the resistance of a wire is directly proportional to its length',
  'current is inversely proportional to resistance when voltage is constant',
  'a square has four equal sides and four right angles',
  'speed equals distance over time',
  'one of the colours is blue',
  'the power of a lens is measured in dioptres',
  'the sun is about one hundred and fifty million kilometres away',
  'plants need sunlight water and carbon dioxide to make food',
  'the heart pumps blood to all parts of the body',
  'a is the first letter of the alphabet',
  'I think the answer is the second option',
  'the temperature is less than ten degrees at night',
  'more than half of the light is reflected',
  'it takes about eight minutes for sunlight to reach the earth',
  'the force acting on the object is equal and opposite',
  'two times out of three the result was the same',
  'the total is greater than the sum of its parts',
  'acids turn blue litmus red',
  'the ozone layer protects us from ultraviolet rays',
  'Ohm’s law states that the current through a conductor is directly proportional to the potential difference across it',
  'in a series circuit the same current flows through every part',
  'the root of the plant absorbs water',
  'he went over the bridge into the town',
  'by the end of the experiment the solution turned blue',
];

describe('ordinary sentences are left exactly as said', () => {
  it.each(PROSE)('%s', (said) => {
    expect(f(said)).toBe(plain(said));
  });
});

describe('clear science is written as science', () => {
  it.each([
    ['V equals I R', 'V = IR'],
    ['the value of g is approximately 9.8 metres per second squared full stop', 'The value of g ≈ 9.8 m/s².'],
    ['so R is proportional to l full stop', 'So R ∝ l.'],
    ['P equals V I', 'P = VI'],
    ['the focal length f equals 20 centimetres', 'The focal length f = 20 cm'],
    ['1 over f equals 1 over v minus 1 over u', '1/f = 1/v − 1/u'],
    ['the speed of light c is 3 times 10 to the power 8 metres per second', 'The speed of light c is 3 × 10⁸ m/s'],
  ])('%s', (said, written) => {
    expect(f(said)).toBe(written);
  });
});
