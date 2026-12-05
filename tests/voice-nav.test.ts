import { describe, expect, it } from 'vitest';
import { interpret } from '../web/src/interpreter';
import type { Ctx } from '../web/src/interpreter/types';
import { findByName, matchNav, NavCommand } from '../web/src/state/voice-match';

const cmds: NavCommand[] = [
  { say: ['new notebook'], sayWith: ['new notebook called', 'new notebook'], run: () => 'new' },
  { sayWith: ['open notebook', 'open'], run: () => 'open' },
  { say: ['join an exam'], run: () => 'join' },
];

describe('voice navigation', () => {
  it('matches phrases said on their own, and phrases followed by a name', () => {
    expect(matchNav(cmds, 'New notebook.')).toMatchObject({ rest: '' });
    expect(matchNav(cmds, 'new notebook called organic chemistry')?.rest).toBe('organic chemistry');
    expect(matchNav(cmds, 'please open physics')?.rest).toBe('physics');
    expect(matchNav(cmds, 'join and exam')).not.toBeNull();
    expect(matchNav(cmds, 'the sky is blue')).toBeNull();
  });

  it('finds a notebook by its name, its start, or a near match, and asks when two fit', () => {
    const books = [{ title: 'Physics' }, { title: 'Physical education' }, { title: 'Biology notes' }];
    const name = (b: { title: string }) => b.title;
    expect(findByName(books, name, 'physics').item?.title).toBe('Physics');
    expect(findByName(books, name, 'biology').item?.title).toBe('Biology notes');
    expect(findByName(books, name, 'the physics').item?.title).toBe('Physics');
    expect(findByName(books, name, 'my biology notes').item?.title).toBe('Biology notes');
    expect(findByName(books, name, 'physic').many?.length).toBe(2);
    expect(findByName(books, name, 'history')).toEqual({});
  });
});

describe('help on one topic', () => {
  const ctx: Ctx = { mode: 'text', lang: 'en', paused: false, awaiting: null, spelling: false };
  const topic = (said: string) => {
    const a = interpret(said, ctx);
    return a.type === 'command' ? (a.id === 'help_topic' ? a.args?.topic : a.id) : a.type;
  };
  it.each([
    ['help drawing', 'Diagrams'],
    ['help with circuits', 'Diagrams'],
    ['how do i draw', 'Diagrams'],
    ['maths help', 'Maths'],
    ['help me with fixing', 'Fixing'],
    ['how do i insert', 'Editing anywhere'],
    ['notebook help', 'Notebooks'],
    ['help', 'help'],
    ['help with something else', 'help'],
  ])('"%s" → %s', (said, expected) => {
    expect(topic(said)).toBe(expected);
  });

  it('never reads a sentence of an answer as a help request', () => {
    expect(topic('i asked my teacher for help with the circuit diagram yesterday')).toBe('content_text');
    expect(topic('how do i know the sky is blue')).toBe('content_text');
  });
});
