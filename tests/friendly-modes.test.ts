import { describe, expect, it } from 'vitest';
import { interpret } from '../web/src/interpreter/index';

// The words people say first switch the page, but sentences that only mention a diagram are written.
const ctx = { mode: 'text' as const, lang: 'en' as const, paused: false, awaiting: null as any, spelling: false };
const run = (t: string) => interpret(t, ctx) as any;

describe('friendly names for diagram, maths, writing and languages', () => {
  it('switches the page', () => {
    for (const t of ['create a diagram', 'draw a diagram', 'make a diagram', 'start a diagram']) expect(run(t)).toMatchObject({ type: 'command', id: 'mode', args: { mode: 'diagram' } });
    expect(run('start maths')).toMatchObject({ type: 'command', id: 'mode', args: { mode: 'maths' } });
    expect(run('back to writing')).toMatchObject({ type: 'command', id: 'mode', args: { mode: 'text' } });
    expect(run('write in hindi')).toMatchObject({ type: 'command', id: 'language', args: { lang: 'hi' } });
    expect(run('write in kannada')).toMatchObject({ type: 'command', id: 'language', args: { lang: 'kn' } });
  });
  it('writes sentences that only mention a diagram', () => {
    for (const t of ['draw a diagram of the heart', 'the diagram shows a cell', 'create a diagram showing the circuit']) expect(run(t).type).not.toBe('command');
  });
});
