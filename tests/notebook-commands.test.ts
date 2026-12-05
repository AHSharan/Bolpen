import { describe, expect, it } from 'vitest';
import { interpret } from '../web/src/interpreter';
import type { Ctx } from '../web/src/interpreter/types';

const ctx: Ctx = { mode: 'text', lang: 'en', paused: false, awaiting: null, spelling: false };
const cmd = (said: string) => {
  const a = interpret(said, ctx);
  return a.type === 'command' ? { id: a.id, args: a.args } : { type: a.type };
};

describe('notebook commands', () => {
  it.each(['new page', 'add a page', 'start a new page'])('"%s" adds a page', (said) => {
    expect(cmd(said)).toEqual({ id: 'new_page', args: undefined });
  });

  it.each([
    ['next page', 'next'],
    ['turn the page', 'next'],
    ['previous page', 'prev'],
    ['close notebook', 'close_notebook'],
    ['back to my notebooks', 'close_notebook'],
    ['export', 'export_notebook'],
    ['print this notebook', 'export_notebook'],
    ['save as pdf', 'export_notebook'],
  ])('"%s" is %s', (said, id) => {
    expect(cmd(said)).toMatchObject({ id });
  });

  it('goes to a page by number', () => {
    expect(cmd('go to page 3')).toEqual({ id: 'goto', args: { n: 3 } });
    expect(cmd('open page two')).toEqual({ id: 'goto', args: { n: 2 } });
  });

  it('names a page, keeping the words as said', () => {
    expect(cmd('rename page to Rayleigh scattering')).toEqual({ id: 'rename_page', args: { title: 'Rayleigh scattering' } });
    expect(cmd('call this page light')).toEqual({ id: 'rename_page', args: { title: 'light' } });
  });

  it('never reads ordinary sentences as notebook commands', () => {
    for (const said of ['India exports tea', 'the next page of history', 'a new page in science began', 'we printed the notebook yesterday'])
      expect(interpret(said, ctx).type).toBe('content_text');
  });
});
