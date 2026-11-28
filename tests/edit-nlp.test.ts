import { describe, expect, it } from 'vitest';
import { interpret } from '../web/src/interpreter';
import type { Ctx } from '../web/src/interpreter/types';
import { appendText, emptyAnswer } from '../web/src/state/editor';
import { findPhrase, nearestHit, rangeText, wordsNear, allSentences } from '../web/src/state/textedit';

const base: Ctx = { mode: 'text', lang: 'en', paused: false, awaiting: null, spelling: false };
const cmd = (t: string) => {
  const a = interpret(t, base);
  return a.type === 'command' ? { id: a.id, args: a.args } : { id: a.type, args: undefined };
};
const make = (t: string) => appendText(emptyAnswer('Q1'), t, { utteranceIds: ['u1'] }).answer;

describe('deleting only next to the cursor', () => {
  it.each<[string, string, Record<string, unknown> | undefined]>([
    ['delete the word before', 'delete_near', { dir: 'before', n: 1 }],
    ['delete the previous word', 'delete_near', { dir: 'before', n: 1 }],
    ['delete the next word', 'delete_near', { dir: 'after', n: 1 }],
    ['remove the word after the cursor', 'delete_near', { dir: 'after', n: 1 }],
    ['delete the last 3 words', 'delete_near', { dir: 'before', n: 3 }],
    ['backspace', 'delete_near', { dir: 'before', n: 1 }],
    ['delete that', 'that_delete', {}],
    ['get rid of planet', 'delete_phrase', { phrase: 'planet' }],
    ['take out the word spins', 'delete_phrase', { phrase: 'spins' }],
    ['delete last word', 'delete_word', undefined],
    ['delete sentence 2', 'delete_sentence_n', { n: 2 }],
  ])('%s', (text, id, args) => {
    const r = cmd(text);
    expect(r.id).toBe(id);
    if (args) expect(r.args).toEqual(args);
  });

  const a = make('The sky is blue because the planet spins. Blue light scatters in the air. The air is blue too.');
  const s = allSentences(a);
  it('picks the match right next to the cursor', () => {
    const hits = findPhrase(a, 'blue');
    // cursor just after "Blue" at the start of sentence 2
    const pick = nearestHit(a, hits, { sentenceId: s[1].id, offset: 4 })!;
    expect(pick.sentenceId).toBe(s[1].id);
    expect(rangeText(a, pick)).toBe('Blue');
  });
  it('then the nearest one in the cursor’s sentence', () => {
    const pick = nearestHit(a, findPhrase(a, 'air'), { sentenceId: s[1].id, offset: 0 })!;
    expect(pick.sentenceId).toBe(s[1].id);
  });
  it('with no cursor, "here" is the end of the answer', () => {
    const pick = nearestHit(a, findPhrase(a, 'blue'), null)!;
    expect(pick.sentenceId).toBe(s[2].id);
  });
  it('asks when the phrase is only in other sentences, more than once', () => {
    const b = make('Blue light. Blue sky. Nothing here.');
    expect(nearestHit(b, findPhrase(b, 'blue'), null)).toBe(null);
  });
  it('finds the words just before and after the cursor', () => {
    const at = { sentenceId: s[0].id, offset: 'The sky is blue'.length };
    expect(rangeText(a, wordsNear(a, at, 'before', 1)!)).toBe('blue');
    expect(rangeText(a, wordsNear(a, at, 'before', 2)!)).toBe('is blue');
    expect(rangeText(a, wordsNear(a, at, 'after', 1)!)).toBe('because');
    expect(rangeText(a, wordsNear(a, null, 'before', 1)!)).toBe('too');
  });
});

describe('editing in natural words', () => {
  it.each<[string, string, Record<string, unknown>]>([
    ['put Rayleigh after the', 'insert', { text: 'Rayleigh', where: 'after', phrase: 'the' }],
    ['after blue insert light', 'insert', { text: 'light', where: 'after', phrase: 'blue' }],
    ['before scattering add Rayleigh', 'insert', { text: 'Rayleigh', where: 'before', phrase: 'scattering' }],
    ['change planet to Earth', 'replace', { from: 'planet', to: 'Earth' }],
    ['swap blue with violet', 'replace', { from: 'blue', to: 'violet' }],
    ['select sentence 2', 'select_sentence', { n: 2 }],
    ['select the previous word', 'select_near', { dir: 'before', n: 1 }],
    ['go to the end of this sentence', 'move', { where: 'this_sentence', edge: 'end' }],
    ['can you move the cursor after blue please', 'move', { where: 'after', phrase: 'blue' }],
    ['take me to the end of sentence 1', 'move', { where: 'sentence', n: 1, edge: 'end' }],
  ])('%s', (text, id, args) => {
    const r = cmd(text);
    expect(r.id).toBe(id);
    expect(r.args).toEqual(args);
  });

  it.each([
    'add dilute acid before heating the mixture full stop',
    'remove the lid before heating the beaker comma then stir it slowly',
    'put the beaker on the tripod after lighting the burner and wait for it to boil',
    'move on to the second part of the experiment',
  ])('ordinary sentences stay dictation: %s', (text) => {
    expect(cmd(text).id).toBe('content_text');
  });

  it.each([
    ['move on', 'next'],
    ['skip this question', 'next'],
    ['repeat the question', 'read_question'],
    ['how much time do I have', 'time_left'],
    ['hold on', 'pause'],
    ['carry on', 'resume'],
    ['strike that', 'scratch'],
    ["I'm done", 'review'],
  ])('%s → %s', (text, id) => {
    expect(cmd(text).id).toBe(id);
  });

  it.each(['next', 'back', 'stop', 'continue', 'finished'])('a single ordinary word stays dictation: %s', (w) => {
    expect(cmd(w).id).toBe('content_text');
  });
});
