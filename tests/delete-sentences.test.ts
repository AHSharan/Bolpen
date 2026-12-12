import { describe, expect, it } from 'vitest';
import { interpret } from '../web/src/interpreter';
import type { Action, Ctx } from '../web/src/interpreter/types';
import { appendText, emptyAnswer } from '../web/src/state/editor';
import { allSentences, deleteSentences, numberList, sentenceNumbers } from '../web/src/state/textedit';

// "delete sentences 4, 5 and 6": several sentences in one step, as said and as Chrome writes it.
const ctx: Ctx = { mode: 'text', lang: 'en', paused: false, awaiting: null, spelling: false };
const command = (a: Action) => (a.type === 'command' ? { id: a.id, ...a.args } : { type: a.type });

describe('saying several sentence numbers', () => {
  it.each([
    ['remove sentence 4 5 6', '4 5 6'],
    ['delete sentences 4, 5 and 6', '4 5 6'],
    ['delete sentences 4 to 6', '4 5 6'],
    ['delete sentences 4-6', '4 5 6'],
    ['delete sentence 4 and 6', '4 6'],
    ['delete sentences for and five', '4 5'],
    ['delete sentence to and 3', '2 3'],
    ['remove sentences on to three', '1 2 3'],
    ['remove sentence 4567', '4567'],
    ['delete sentences 456', '456'],
    ['delete sentence 47', '47'],
    ['delete sentence 12', '12'],
  ])('"%s"', (said, list) => {
    expect(command(interpret(said, ctx))).toEqual({ id: 'delete_sentences', list });
  });

  it('one sentence is still one sentence', () => {
    expect(command(interpret('delete sentence 2', ctx))).toEqual({ id: 'delete_sentence_n', n: 2 });
    expect(command(interpret('delete sentence twelve', ctx))).toEqual({ id: 'delete_sentence_n', n: 12 });
    expect(command(interpret('delete sentence to', ctx))).toEqual({ id: 'delete_sentence_n', n: 2 });
  });
});

describe('digits Chrome ran together', () => {
  it.each([
    [['4567'], 10, [7, 6, 5, 4], true],
    [['456'], 10, [6, 5, 4], true],
    [['47'], 10, [7, 4], true],
    [['12'], 12, [12], true],
    [['12'], 15, [12], true],
    [['12'], 10, [2, 1], true],
    [['4567'], 5, [7, 6, 5, 4], false],
    [['40'], 10, [4, 0], false],
    [['4', '5', '6'], 10, [6, 5, 4], true],
  ])('%j in an answer of %i sentences', (tokens, count, ns, sure) => {
    expect(sentenceNumbers(tokens, count)).toEqual({ ns, sure });
  });
});

describe('deleting them', () => {
  const answer = appendText(emptyAnswer('Q1'), 'One. Two. Three. Four. Five. Six. Seven.', { utteranceIds: ['u1'] }).answer;
  const text = (a: typeof answer) => allSentences(a).map((s) => s.text).join(' ');

  it('deletes from the highest down, so the numbers mean the sentences as they were', () => {
    const r = deleteSentences(answer, [4, 5, 6])!;
    expect(text(r.answer)).toBe('One. Two. Three. Seven.');
    expect(r.removed).toEqual(['Six.', 'Five.', 'Four.']);
    expect(text(deleteSentences(answer, [2, 6])!.answer)).toBe('One. Three. Four. Five. Seven.');
  });

  it('changes nothing when one of them is not there', () => {
    expect(deleteSentences(answer, [4, 9])).toBeNull();
  });

  it('names them plainly', () => {
    expect(numberList([6, 5, 4])).toBe('4, 5 and 6');
    expect(numberList([7, 4])).toBe('4 and 7');
    expect(numberList([3])).toBe('3');
  });
});
