import { describe, expect, it } from 'vitest';
import type { Answer, Block } from '../shared/answers';
import type { Question, QuestionMode } from '../shared/paper';
import { mayBeUnfinished, wrote } from '../web/src/state/review-summary';

// The review page: what each answer holds, and which may be unfinished, from counts alone.

const q = (mode: QuestionMode, marks = 3): Question => ({ id: 'Q1', number: 1, marks, lang: 'en', mode, text: 'A question', vocab: [], options: ['a', 'b', 'c'] });
const text = (...sentences: string[]): Block => ({ kind: 'text', id: 't', paragraphs: [{ id: 'p', sentences: sentences.map((t, i) => ({ id: `s${i}`, text: t, utteranceIds: [], uncertain: [], open: false })) }] }) as unknown as Block;
const maths = (n: number): Block => ({ kind: 'math', id: 'm', lines: Array.from({ length: n }, (_, i) => ({ id: `l${i}`, words: 'x equals 2', latex: 'x=2', ok: true, spoken: '', utteranceIds: [] })) }) as unknown as Block;
const drawing = (parts: number, labels = 0): Block => ({ kind: 'diagram', id: 'd', steps: [], scene: { items: [...Array.from({ length: parts }, () => ({ kind: 'point' })), ...Array.from({ length: labels }, () => ({ kind: 'label' }))] } }) as unknown as Block;
const a = (...blocks: Block[]): Answer => ({ questionId: 'Q1', blocks });

describe('what an answer holds', () => {
  it('words, steps and parts, and the first words to know it by', () => {
    expect(wrote(q('text'), a(text('The sky is blue.', 'Light of 2.5 scatters; that is Rayleigh’s law.')))).toMatchObject({ words: 12, steps: 0, start: 'The sky is blue. Light of 2.5 scatters; that is Rayleigh’s law.' });
    expect(wrote(q('text'), a(text('पौधे भोजन बनाते हैं।'))).words).toBe(4);
    expect(wrote(q('maths'), a(maths(4))).steps).toBe(4);
    expect(wrote(q('diagram'), a(drawing(5, 2)))).toMatchObject({ parts: 5, labels: 2 });
  });
  it('the tick or the number on the others, never their rough work', () => {
    expect(wrote(q('mcq'), { ...a(text('rough words')), choice: 'B' })).toMatchObject({ given: 'B', words: 0 });
    expect(wrote(q('msq'), { ...a(), choices: ['A', 'C'] }).given).toBe('A, C');
    expect(wrote(q('nat'), { ...a(), number: '-2.5' }).given).toBe('−2.5');
  });
});

describe('an answer that may be unfinished', () => {
  const long = 'Blue light has a shorter wavelength than red light, so the air scatters it far more in every direction.';
  it.each([
    ['a short answer for its marks', q('text', 3), a(text('The sky is blue.')), true],
    ['long enough', q('text', 3), a(text(long)), false],
    ['one mark needs little', q('text', 1), a(text('It bends towards the normal.')), false],
    ['the last sentence is left open', q('text', 3), a(text(long, 'Because the')), true],
    ['a Hindi answer closed with a danda', q('text', 1), a(text('पौधे अपना भोजन बनाते हैं।')), false],
    ['one line of working for three marks', q('maths', 3), a(maths(1)), true],
    ['working', q('maths', 3), a(maths(3)), false],
    ['one part of a drawing', q('diagram', 4), a(drawing(1)), true],
    ['a drawing', q('diagram', 4), a(drawing(5, 3)), false],
    ['nothing yet is "no answer", not unfinished', q('text', 3), a(), false],
    ['a tick is never unfinished', q('mcq', 1), { ...a(), choice: 'A' } as Answer, false],
    ['nor a number', q('nat', 2), { ...a(), number: '3' } as Answer, false],
  ] as const)('%s', (_name, question, answer, want) => {
    expect(mayBeUnfinished(question, answer)).toBe(want);
  });
});
