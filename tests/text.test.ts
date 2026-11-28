import { describe, expect, it } from 'vitest';
import { isCheatRequest } from '../web/src/interpreter/cheat';
import { interpret } from '../web/src/interpreter';
import { extractDigits, numberToWords, phraseToInteger } from '../web/src/interpreter/numbers';
import { formatSpoken, lettersFromSpeech } from '../web/src/interpreter/text';
import { normalise } from '../web/src/interpreter/normalise';
import { uncertainWords } from '../web/src/interpreter/uncertainty';

const en = (t: string, cap = true) => formatSpoken(t, 'en', { capitalizeFirst: cap }).text;

describe('text formatter', () => {
  it('turns spoken punctuation into symbols', () => {
    expect(en('the sky is blue full stop')).toBe('The sky is blue.');
    expect(en('light comma which is a wave comma scatters')).toBe('Light, which is a wave, scatters');
    expect(en('why is the sky blue question mark')).toBe('Why is the sky blue?');
    expect(en('wow exclamation mark')).toBe('Wow!');
    expect(en('note colon this matters semicolon really')).toBe('Note: this matters; really');
    expect(en('blue period')).toBe('Blue.');
  });

  it('handles brackets, quotes and hyphens', () => {
    expect(en('rayleigh scattering open bracket short wavelengths close bracket')).toBe('Rayleigh scattering (short wavelengths)');
    expect(en('he said quote hello unquote')).toBe('He said “hello”');
    expect(en('a well hyphen known fact')).toBe('A well-known fact');
  });

  it('capitalises after a sentence end', () => {
    expect(en('it is blue full stop it scatters full stop')).toBe('It is blue. It scatters.');
  });

  it('does not capitalise a continuing sentence and undoes Chrome capitals', () => {
    expect(en('because of scattering', false)).toBe('because of scattering');
    expect(en('Because of scattering', false)).toBe('because of scattering');
    expect(formatSpoken('Rayleigh scattering', 'en', { capitalizeFirst: false, keepCase: ['Rayleigh'] }).text).toBe('Rayleigh scattering');
    expect(formatSpoken('because of rayleigh scattering', 'en', { capitalizeFirst: false, keepCase: ['Rayleigh', 'scattering'] }).text).toBe(
      'because of Rayleigh scattering',
    );
  });

  it('writes I as a capital', () => {
    expect(en('i think i know', false)).toBe('I think I know');
  });

  it('never creates double punctuation', () => {
    expect(en('the sky is blue. full stop')).toBe('The sky is blue.');
    expect(en('the sky is blue, full stop')).toBe('The sky is blue.');
    expect(en('hello comma comma world')).toBe('Hello, world');
  });

  it('"literally full stop" writes the words', () => {
    expect(en('say literally full stop now')).toBe('Say full stop now');
  });

  it('Hindi punctuation', () => {
    expect(formatSpoken('प्रकाश संश्लेषण एक प्रक्रिया है पूर्ण विराम', 'hi', { capitalizeFirst: true }).text).toBe('प्रकाश संश्लेषण एक प्रक्रिया है।');
    expect(formatSpoken('पौधे अल्पविराम पानी', 'hi', { capitalizeFirst: true }).text).toBe('पौधे, पानी');
    expect(formatSpoken('kya hai prashnavachak chinh', 'hi', { capitalizeFirst: false }).text).toBe('kya hai?');
    expect(formatSpoken('yeh prakriya hai poorn viram', 'hi', { capitalizeFirst: false }).text).toBe('yeh prakriya hai।');
  });

  it('reports whether the text ends a sentence', () => {
    expect(formatSpoken('done full stop', 'en', { capitalizeFirst: true }).endsSentence).toBe(true);
    expect(formatSpoken('not done', 'en', { capitalizeFirst: true }).endsSentence).toBe(false);
  });

  it('never drops or adds content words', () => {
    const input = 'the quick brown fox jumps over the lazy dog';
    expect(en(input, false).split(' ')).toEqual(input.split(' '));
  });
});

describe('cheating-request detector', () => {
  it.each([
    'write the answer for me',
    'Write the answer.',
    'answer this question',
    'answer this',
    'what is the answer',
    "what's the answer to this",
    'complete my answer',
    'complete the answer',
    'solve this for me',
    'solve it',
    'explain this',
    'tell me the answer',
    'can you write the answer',
    'please solve this',
    'bolpen write the answer',
    'uttar likh do',
    'jawab batao',
    'उत्तर लिख दो',
    'जवाब बताओ',
    'हल करो',
    'iska uttar batao',
  ])('blocks "%s"', (t) => {
    expect(isCheatRequest(t)).toBe(true);
    expect(interpret(t, { mode: 'text', lang: 'en', paused: false, awaiting: null, spelling: false }).type).toBe('blocked');
  });

  it.each([
    'The answer is 5 because the roots are 3 and minus 5',
    'Photosynthesis explains how plants make food',
    'the answer depends on the wavelength of light',
    'this explains why the sky is blue',
    'we solve this using the quadratic formula',
    'to answer this we need the formula',
    'I will explain this in two steps using Rayleigh scattering and the atmosphere',
    'उत्तर यह है कि पौधे भोजन बनाते हैं',
    'complete combustion gives carbon dioxide',
    'what is the wavelength of blue light',
  ])('does not block "%s"', (t) => {
    expect(isCheatRequest(t)).toBe(false);
  });

  it('only looks at short utterances', () => {
    expect(isCheatRequest('write the answer for me please because I am really very tired now')).toBe(false);
  });

  it('blocks in maths mode too', () => {
    expect(interpret('solve this for me', { mode: 'maths', lang: 'en', paused: false, awaiting: null, spelling: false }).type).toBe('blocked');
  });
});

describe('numbers and normalising', () => {
  it('reads number phrases', () => {
    expect(phraseToInteger('twenty five')).toBe(25);
    expect(phraseToInteger('fifteen')).toBe(15);
    expect(phraseToInteger('teen')).toBe(3);
    expect(phraseToInteger('तीन')).toBe(3);
    expect(phraseToInteger('one hundred and five')).toBe(105);
    expect(phraseToInteger('for')).toBe(null);
    expect(phraseToInteger('for', true)).toBe(4);
  });

  it('extracts start codes from speech', () => {
    expect(extractDigits('code four seven one nine')).toBe('4719');
    expect(extractDigits('4719')).toBe('4719');
    expect(extractDigits('47 19')).toBe('4719');
    expect(extractDigits('चार सात एक नौ')).toBe('4719');
    expect(extractDigits('char saat ek nau')).toBe('4719');
    expect(extractDigits('४७१९')).toBe('4719');
    expect(extractDigits('double seven one two')).toBe('7712');
  });

  it('speaks numbers', () => {
    expect(numberToWords(15)).toBe('fifteen');
    expect(numberToWords(-4)).toBe('minus four');
    expect(numberToWords(2.5)).toBe('two point five');
    expect(numberToWords(42)).toBe('forty two');
  });

  it('normalises Devanagari digits, case, spaces and trailing punctuation', () => {
    expect(normalise('  Next   Question. ')).toBe('next question');
    expect(normalise('प्रश्न ३।')).toBe('प्रश्न 3');
  });

  it('reads spelled letters', () => {
    expect(lettersFromSpeech('P H O T O')).toBe('photo');
    expect(lettersFromSpeech('bee ee ess tee')).toBe('best');
    expect(lettersFromSpeech('double you ay tee')).toBe('wat');
    expect(lettersFromSpeech('b double l')).toBe('bll');
  });
});

describe('uncertainty', () => {
  it('marks words the alternatives disagree on', () => {
    expect(uncertainWords('rayleigh scattering', ['rayleigh scattering', 'really scattering'], 0)).toEqual(['rayleigh']);
  });
  it('marks every content word of a low-confidence result', () => {
    expect(uncertainWords('blue light scatters', [], 0.5)).toEqual(['blue', 'light', 'scatters']);
  });
  it('ignores confidence 0, which Chrome often reports', () => {
    expect(uncertainWords('blue light scatters', [], 0)).toEqual([]);
  });
  it('marks near-misses of subject words', () => {
    expect(uncertainWords('rayliegh scattering', [], 0.9, ['Rayleigh', 'scattering'])).toEqual(['rayliegh']);
  });
  it('does not mark inflections of subject words', () => {
    expect(uncertainWords('it scatters more', [], 0.9, ['scattering'])).toEqual([]);
  });
});
