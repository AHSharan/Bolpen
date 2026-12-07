import { describe, expect, it } from 'vitest';
import { interpret } from '../web/src/interpreter';
import { spokenLetter } from '../web/src/interpreter/commands';
import { formatSpoken, rareWords } from '../web/src/interpreter/text';
import { appendText, emptyAnswer } from '../web/src/state/editor';
import { allSentences, endPos, insertAt, punctuateAt, punctuationOnly } from '../web/src/state/textedit';
import type { Action, Ctx } from '../web/src/interpreter/types';

// Fixes from testing with a real voice: letters Chrome writes as words, "new line" inside a
// sentence, replacing in one sentence, and rough work in an exam.

const ctx: Ctx = { mode: 'text', lang: 'en', paused: false, awaiting: null, spelling: false };
const science = (s: string) => formatSpoken(s, 'en', { capitalizeFirst: true, science: true }).text;

describe('letters Chrome writes as words, next to maths', () => {
  it.each([
    ['a is proportional to be', 'a ∝ b'],
    ['a is proportional to be hence be cannot be zero', 'a ∝ b hence be cannot be zero'],
    ['x equals why plus see', 'x = y + c'],
    ['when a matter I is proportional to be we will be getting', 'When a matter I ∝ b we will be getting'],
  ])('"%s" → "%s"', (said, written) => {
    expect(science(said)).toBe(written);
  });

  it('leaves ordinary sentences alone', () => {
    for (const s of ['this cannot be proved', 'why is the sky blue', 'I see the light', 'we will be there']) expect(science(s)).toBe(s[0].toUpperCase() + s.slice(1));
  });
});

describe('"new line" and "new paragraph" inside a sentence', () => {
  const seq = (said: string) => {
    const a = interpret(said, ctx);
    return a.type === 'sequence' ? a.actions.map((x: Action) => (x.type === 'command' ? `[${x.id}]` : x.type === 'content_text' ? x.text : x.type)) : a.type;
  };
  it('breaks the text where they are said', () => {
    expect(seq('light bends new paragraph it also slows down')).toEqual(['light bends', '[new_paragraph]', 'it also slows down']);
    expect(seq('so in this we will do x y z next line')).toEqual(['so in this we will do x y z', '[new_line]']);
    // "first point" and the like now start numbered points (tests/breaks.test.ts).
    expect(seq('first point new line second point new line third point')).toEqual(['[new_point]', '[new_line]', '[new_point]', '[new_line]', '[new_point]']);
  });
  it('keeps "next line" in the middle of a sentence as words, and a lone command as a command', () => {
    expect(seq('the next line of the poem is sad')).toBe('content_text');
    expect(interpret('new line', ctx)).toMatchObject({ type: 'command', id: 'new_line' });
  });
});

describe('replacing in one sentence, and letters said by name', () => {
  it.each([
    ['replace be in sentence 2 with letter B', { from: 'be', to: 'B', sentence: 2 }],
    ['in sentence 3 change hands to hence', { from: 'hands', to: 'hence', sentence: 3 }],
    ['replace be with capital b', { from: 'be', to: 'B' }],
    ['replace be with small b', { from: 'be', to: 'b' }],
  ])('"%s"', (said, args) => {
    expect(interpret(said, ctx)).toMatchObject({ type: 'command', id: 'replace', args });
  });
  it('turns only a letter said by name into the letter', () => {
    expect(spokenLetter('letter B')).toBe('B');
    expect(spokenLetter('the capital letter q')).toBe('Q');
    expect(spokenLetter('letterbox')).toBe('letterbox');
  });
  it.each([
    ['replace race with r a y s', 'rays'],
    ['replace race with R-A-Y-S', 'rays'],
    ['replace race with rays spelled r a y s', 'rays'],
    ['replace race with r a why s', 'rays'],
    ['replace mike with you are sure', 'you are sure'],
  ])('"%s" writes "%s"', (said, to) => {
    expect(interpret(said, ctx)).toMatchObject({ type: 'command', id: 'replace', args: { to } });
  });
});

describe('rough work commands', () => {
  it.each(['rough work', 'go to rough work', 'rough paper', 'kachcha kaam'])('"%s" opens rough work', (said) => {
    expect(interpret(said, ctx)).toMatchObject({ type: 'command', id: 'rough_work' });
  });
  it.each(['back to answer', 'back to my answer', 'close rough work'])('"%s" goes back', (said) => {
    expect(interpret(said, ctx)).toMatchObject({ type: 'command', id: 'back_to_answer' });
  });
  it('writes sentences that mention rough work', () => {
    expect(interpret('i did the rough work on the side', ctx).type).toBe('content_text');
  });
});

describe('words from the paper help Chrome hear them', () => {
  it('picks names inside a sentence and long words', () => {
    expect(rareWords("State Rayleigh's law of scattering. Use it to explain why the clear sky appears blue.")).toEqual(['Rayleigh', 'scattering']);
  });
});

describe('a word spelled out is written as the word', () => {
  it.each([
    ['the light r a y s hit the atmosphere', 'The light rays hit the atmosphere'],
    ['D N A is a molecule', 'DNA is a molecule'],
    ['triangle A B C is right angled', 'Triangle ABC is right angled'],
    ['it is spelled r a y s full stop', 'It is spelled rays.'],
  ])('"%s" → "%s"', (said, written) => {
    expect(science(said)).toBe(written);
  });
  it('leaves single letters and "a" or "I" alone', () => {
    expect(science('plan B is good')).toBe('Plan B is good');
    expect(science('a b')).toBe('A b');
  });
});

describe('quotes inside one sentence', () => {
  it.each([
    ['he said start quote light bends end quote and left', 'He said “light bends” and left'],
    ['he wrote open inverted commas hello close inverted commas full stop', 'He wrote “hello”.'],
    ['quote to be or not to be unquote said Hamlet', '“To be or not to be” said Hamlet'],
    ['the word begin quote photon end quotes means light', 'The word “photon” means light'],
  ])('"%s" → "%s"', (said, written) => {
    expect(science(said)).toBe(written);
  });
  it('an opening quote said on its own holds on to the next words', () => {
    let a = appendText(emptyAnswer('Q1'), 'Newton wrote', { utteranceIds: ['u1'] }).answer;
    const mark = punctuationOnly('start quote', 'en')!;
    expect(mark).toBe('“');
    const p = punctuateAt(a, endPos(a)!, mark)!;
    a = insertAt(p.answer, p.cursor, 'nature', ['u2'])!.answer;
    const close = punctuationOnly('end quote', 'en')!;
    a = punctuateAt(a, endPos(a)!, close)!.answer;
    expect(allSentences(a).map((s) => s.text).join(' ')).toBe('Newton wrote “nature”');
  });
});
