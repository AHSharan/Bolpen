import { describe, expect, it } from 'vitest';
import { interpret } from '../web/src/interpreter';
import { referenceNumber } from '../web/src/interpreter/numbers';
import type { Action, Ctx } from '../web/src/interpreter/types';

// Edit commands that named a sentence were written into the answer as text: Chrome hears "two" as
// "to" and "one" as "on", and "replace X in sentence N" (with no "with") was not understood.
const ctx: Ctx = { mode: 'text', lang: 'en', paused: false, awaiting: null, spelling: false };
const run = (s: string) => interpret(s, ctx);
const command = (a: Action) => (a.type === 'command' ? { id: a.id, ...a.args } : { type: a.type });

describe('numbers after "sentence" as Chrome mishears them', () => {
  it.each([
    ['to', 2], ['too', 2], ['two', 2], ['on', 1], ['won', 1], ['one', 1], ['for', 4], ['four', 4], ['fore', 4], ['ate', 8], ['eight', 8], ['२', 2], ['3', 3], ['second', 2],
  ])('"%s" is %i', (w, n) => {
    expect(referenceNumber(w)).toBe(n);
  });

  it.each([
    ['delete sentence on', { id: 'delete_sentence_n', n: 1 }],
    ['select sentence for', { id: 'select_sentence', n: 4 }],
    ['read sentence ate', { id: 'read_sentence', n: 8 }],
    ['delete sentence २', { id: 'delete_sentence_n', n: 2 }],
  ])('"%s"', (said, want) => {
    expect(command(run(said))).toEqual(want);
  });
});

describe('replace in one sentence', () => {
  it.each([
    ['replace you in sentence to', { id: 'replace_ask', from: 'you', sentence: 2 }],
    ['replace what in sentence 2', { id: 'replace_ask', from: 'what', sentence: 2 }],
    ['paragraph replace what in sentence on', { id: 'replace_ask', from: 'what', sentence: 1 }],
    ['change the blue in line for', { id: 'replace_ask', from: 'the blue', sentence: 4 }],
  ])('asks for the new words: "%s"', (said, want) => {
    expect(command(run(said))).toEqual(want);
  });

  it.each([
    ['replace blue with red in sentence to', { id: 'replace', from: 'blue', to: 'red', sentence: 2 }],
    ['change blue to red in sentence on', { id: 'replace', from: 'blue', to: 'red', sentence: 1 }],
    ['in sentence on replace blue with red', { id: 'replace', from: 'blue', to: 'red', sentence: 1 }],
    ['replace blue in sentence two with red', { id: 'replace', from: 'blue', to: 'red', sentence: 2 }],
    ['replace blue with Red', { id: 'replace', from: 'blue', to: 'Red' }],
  ])('replaces directly: "%s"', (said, want) => {
    expect(command(run(said))).toEqual(want);
  });
});

describe('an edit command not understood is never written', () => {
  it.each(['change sentence 2', 'replace in sentence 3', 'move sentence 2 up', 'select sentence to and three', 'paragraph change sentence on'])(
    '"%s" writes nothing and says how',
    (said) => {
      const a = run(said);
      expect(a.type).toBe('ignored');
      if (a.type === 'ignored') {
        expect(a.explanation).toContain('Say "replace X with Y" or "delete sentence 2"');
        expect(a.explanation).toContain('literally');
      }
    },
  );

  it.each(['change is the only constant', 'the delete key was pressed', 'move on to the next point', 'insert the key into the lock', 'change in the second line of the poem shows hope'])(
    '"%s" is still written',
    (said) => {
      expect(run(said).type).toBe('content_text');
    },
  );

  it('"literally" writes it', () => {
    const a = run('literally replace what in sentence 2');
    expect(a.type === 'content_text' && a.text).toBe('replace what in sentence 2');
  });
});
