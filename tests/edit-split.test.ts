import { describe, expect, it } from 'vitest';
import { incompleteEdit, joinEditParts } from '../web/src/interpreter/edit-commands';

// Chrome sends one spoken command as two results when the student pauses: "delete" … "sentence 4".
describe('the start of an edit command, its target still to come', () => {
  it.each(['delete', 'Remove.', 'remove sentence', 'delete sentences', 'replace you in', 'replace you in sentence', 'change blue with', 'paragraph replace what in', 'select'])(
    '"%s" waits for the rest',
    (said) => expect(incompleteEdit(said)).toBe(true),
  );

  it.each([
    'change is the only constant',
    'the delete key was pressed',
    'delete sentence 4',
    'replace you in sentence 2',
    'remove the lid and heat the beaker in',
    'light bends in',
    'the sky is blue',
    'move on to the next point',
    'move the pointer along the line',
  ])('"%s" does not', (said) => expect(incompleteEdit(said)).toBe(false));

  it('joins the two results into one command', () => {
    expect(joinEditParts('delete', 'sentence 4')).toBe('delete sentence 4');
    expect(joinEditParts('replace you in.', ' sentence 2')).toBe('replace you in sentence 2');
  });
});
