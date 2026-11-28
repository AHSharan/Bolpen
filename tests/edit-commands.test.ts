import { describe, expect, it } from 'vitest';
import { interpret } from '../web/src/interpreter';
import { choiceNumber } from '../web/src/interpreter/numbers';
import { removeFillers } from '../web/src/interpreter/normalise';
import type { Ctx } from '../web/src/interpreter/types';

const base: Ctx = { mode: 'text', lang: 'en', paused: false, awaiting: null, spelling: false };
const run = (t: string, c: Partial<Ctx> = {}) => interpret(t, { ...base, ...c });
const cmd = (t: string, c: Partial<Ctx> = {}) => {
  const a = run(t, c);
  return a.type === 'command' ? { id: a.id, args: a.args } : { id: a.type, args: undefined };
};

describe('editing commands (Dragon / Voice Control style)', () => {
  it.each<[string, string, Record<string, unknown>]>([
    ['move after blue', 'move', { where: 'after', phrase: 'blue' }],
    ['Move after "the sky is blue".', 'move', { where: 'after', phrase: 'the sky is blue' }],
    ['go after because', 'move', { where: 'after', phrase: 'because' }],
    ['put the cursor before planet', 'move', { where: 'before', phrase: 'planet' }],
    ['move before the word planet', 'move', { where: 'before', phrase: 'planet' }],
    ['go back to after the planet', 'move', { where: 'after', phrase: 'the planet' }],
    ['go to the end', 'move', { where: 'end' }],
    ['go to end of answer', 'move', { where: 'end' }],
    ['go to the beginning', 'move', { where: 'start' }],
    ['go to sentence 2', 'move', { where: 'sentence', n: 2, edge: 'end' }],
    ['go to the start of sentence two', 'move', { where: 'sentence', n: 2, edge: 'start' }],
    ['go to the last sentence', 'move', { where: 'sentence', n: -1, edge: 'end' }],
    ['insert the atmosphere after because', 'insert', { text: 'the atmosphere', where: 'after', phrase: 'because' }],
    ['add Rayleigh before scattering', 'insert', { text: 'Rayleigh', where: 'before', phrase: 'scattering' }],
    ['insert comma after blue', 'insert', { text: 'comma', where: 'after', phrase: 'blue' }],
    ['because ke baad hawa likho', 'insert', { text: 'hawa', where: 'after', phrase: 'because' }],
    ['पौधे के बाद हरे लिखो', 'insert', { text: 'हरे', where: 'after', phrase: 'पौधे' }],
    ['delete planet', 'delete_phrase', { phrase: 'planet' }],
    ['remove the word very', 'delete_phrase', { phrase: 'very' }],
    ['erase because of that', 'delete_phrase', { phrase: 'because of that' }],
    ['planet hatao', 'delete_phrase', { phrase: 'planet' }],
    ['delete sentence 2', 'delete_sentence_n', { n: 2 }],
    ['read sentence three', 'read_sentence', { n: 3 }],
    ['select planet earth', 'select', { phrase: 'planet earth' }],
    ['highlight blue', 'select', { phrase: 'blue' }],
    ['correct Rayleigh', 'correct', { phrase: 'Rayleigh' }],
    ['fix the word scattering', 'correct', { phrase: 'scattering' }],
    ['delete that', 'that_delete', {}],
    ['remove it', 'that_delete', {}],
    ['replace that with the atmosphere', 'that_replace', { text: 'the atmosphere' }],
    ['change it to air', 'that_replace', { text: 'air' }],
    ['correct that', 'that_correct', {}],
    ['unselect', 'unselect', {}],
  ])('"%s" -> %s', (t, id, args) => {
    const r = cmd(t);
    expect(r.id).toBe(id);
    expect(r.args).toEqual(args);
  });

  it('built-in commands still win', () => {
    expect(cmd('delete last sentence').id).toBe('delete_sentence');
    expect(cmd('delete lost word').id).toBe('delete_word');
    expect(cmd('replace blue with violet')).toEqual({ id: 'replace', args: { from: 'blue', to: 'violet' } });
  });

  it('only in text mode: diagram and maths keep their own meaning', () => {
    expect(run('delete line AB', { mode: 'diagram' }).type).toBe('diagram');
    expect(run('move P to D5', { mode: 'diagram' }).type).toBe('diagram');
    expect(cmd('delete last term', { mode: 'maths' }).id).toBe('delete_term');
  });

  it('long dictated sentences are never read as editing commands', () => {
    expect(run('I will add more water after the reaction is complete and the mixture has cooled down to room temperature').type).toBe('content_text');
  });
});

describe('natural phrasing', () => {
  it.each([
    ['please go to the next question', 'next'],
    ['okay next question', 'next'],
    ['can you read my answer', 'read_answer'],
    ['go to the previous question', 'prev'],
    ['next question please', 'next'],
    ['um next question', 'next'],
    ['uh undo', 'undo'],
    ['read it back', 'read_answer'],
    ['move to question 3', 'goto'],
    ['question number 4', 'goto'],
  ])('"%s" -> %s', (t, id) => expect(cmd(t).id).toBe(id));

  it('fillers are never written', () => {
    expect(removeFillers('the sky um is uh blue')).toBe('the sky is blue');
    expect(removeFillers('Um, the sky is blue')).toBe('the sky is blue');
    expect(removeFillers('hmm')).toBe('');
    expect(removeFillers('umbrella and human')).toBe('umbrella and human');
    const a = run('the sky um is blue');
    expect(a.type === 'content_text' && a.text).toBe('the sky is blue');
    expect(run('um').type).toBe('ignored');
  });

  it('reads choice numbers', () => {
    for (const [t, n] of [
      ['2', 2],
      ['two', 2],
      ['number 2', 2],
      ['the second one', 2],
      ['second', 2],
      ['option three', 3],
      ['choose 1', 1],
      ['pehla', 1],
      ['दूसरा', 2],
    ] as const)
      expect(choiceNumber(t)).toBe(n);
    expect(choiceNumber('banana')).toBe(null);
  });
});
