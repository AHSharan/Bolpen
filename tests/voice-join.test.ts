import { describe, expect, it } from 'vitest';
import { extractDigits } from '../web/src/interpreter/numbers';
import { matchCode, spokenName, spokenRoll } from '../web/src/state/voice-match';

// Joining an exam by voice: the start code, the student's name and roll number.

describe('the start code said aloud', () => {
  it('reads digits said as words or numbers', () => {
    expect(matchCode(['my code is seven two six eight'], '7268')).toEqual({ digits: '7268', ok: true });
    expect(matchCode(['7268'], '7268')).toEqual({ digits: '7268', ok: true });
    expect(matchCode(['double seven one nine'], '7719')).toEqual({ digits: '7719', ok: true });
  });
  it('accepts the code when one of Chrome’s other guesses has it right', () => {
    expect(matchCode(['7238', '7268', '7228'], '7268')).toEqual({ digits: '7268', ok: true });
  });
  it('says what it heard when no guess matches', () => {
    expect(matchCode(['7238'], '7268')).toEqual({ digits: '7238', ok: false });
  });
  it('joins a code said in two goes', () => {
    const first = matchCode(['7 2'], '7268')!;
    expect(first).toEqual({ digits: '72', ok: false });
    expect(matchCode(['six eight'], '7268', first.digits)).toEqual({ digits: '7268', ok: true });
  });
  it('ignores words with no digits', () => {
    expect(matchCode(['hello there'], '7268')).toBeNull();
  });
  it('knows how digits are often misheard', () => {
    expect(extractDigits('tree fore sex nein')).toBe('3469');
  });
});

describe('details said aloud', () => {
  it('writes a name with capitals', () => {
    expect(spokenName('asha rao')).toBe('Asha Rao');
  });
  it.each([
    ['two three one four', '2314'],
    ['a one two three', 'A123'],
    ['double seven 5', '775'],
    ['cbse dash 2026 dash 14', 'CBSE-2026-14'],
  ])('roll number "%s" → %s', (said, roll) => {
    expect(spokenRoll(said)).toBe(roll);
  });
});
