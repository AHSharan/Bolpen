import { describe, expect, it } from 'vitest';
import { interpret } from '../web/src/interpreter';
import { parseMathLine } from '../web/src/interpreter/math';
import type { Ctx } from '../web/src/interpreter/types';

// Phrases as Chrome actually writes them: capitals, full stops, "=", "°", commas, exam wording.
const base: Ctx = { mode: 'text', lang: 'en', paused: false, awaiting: null, spelling: false };
const diagram = (t: string) => {
  const a = interpret(t, { ...base, mode: 'diagram' });
  return a.type === 'diagram' ? a.op : a.type === 'command' ? { command: a.id } : { error: a.explanation };
};
const text = (t: string) => {
  const a = interpret(t, base);
  return a.type === 'command' ? { id: a.id, args: a.args } : { id: a.type };
};

describe('diagram commands as Chrome writes them', () => {
  it.each<[string, Record<string, unknown>]>([
    ['Point A at C3.', { op: 'point', name: 'A', at: { ref: 'C3' } }],
    ['Mark the point (2, 0)', { op: 'mark', x: 2, y: 0 }],
    ['Draw a line segment AB of length 5 cm.', { op: 'segment_len', a: 'A', b: 'B', length: 5 }],
    ['Circle with center at E5, radius 3.', { op: 'circle', center: { ref: 'E5' }, radius: 3 }],
    ['Draw a circle of radius 3 cm with centre O.', { op: 'circle', center: { point: 'O' }, radius: 3 }],
    ['Draw a rectangle with corners at B2 and F6.', { op: 'rectangle', from: { ref: 'B2' }, to: { ref: 'F6' } }],
    ['Construct a triangle ABC with AB = 5 cm, BC = 6 cm and AC = 7 cm.', { op: 'triangle_sss', names: ['A', 'B', 'C'], sides: [5, 6, 7] }],
    ['Construct angle ABC = 60°', { op: 'angle', a: 'A', b: 'B', c: 'C', degrees: 60 }],
    ['Bisect the line AB.', { op: 'bisect', line: ['A', 'B'] }],
    ['Label the cell.', { op: 'label', target: { shape: 'cell' }, text: 'cell' }],
    ['Delete the last line.', { op: 'delete_shape', target: { shape: 'line', n: -1 } }],
    ['Change the grid size to 12.', { op: 'grid', cols: 12, rows: 12 }],
    ['Plot the graph of y = x² − 4', { op: 'plot', words: 'y equals x² - 4' }],
    ['Draw a square of side 4 cm at B2.', { op: 'rect_size', at: { ref: 'B2' }, width: 4, height: 4, square: true }],
    ['Erase everything', { command: 'clear_diagram' }],
  ])('%s', (said, expected) => {
    expect(diagram(said)).toMatchObject(expected);
  });
});

describe('editing and commands as Chrome writes them', () => {
  it.each<[string, string, Record<string, unknown>?]>([
    ['Put a comma after blue', 'insert', { text: 'comma', where: 'after', phrase: 'blue' }],
    ['Add a full stop before Then', 'insert', { text: 'full stop', where: 'before', phrase: 'Then' }],
    ['Delete the word planet.', 'delete_phrase', { phrase: 'planet' }],
    ['Move the cursor to after blue.', 'move', { where: 'after', phrase: 'blue' }],
    ['Delete the last two words.', 'delete_near', { dir: 'before', n: 2 }],
    ['Change "blue" to "violet".', 'replace', { from: 'blue', to: 'violet' }],
    ['Go back to the end.', 'move', { where: 'end' }],
    ['Can you read my answer?', 'read_answer'],
    ['Next question please.', 'next'],
  ])('%s', (said, id, args) => {
    const r = text(said);
    expect(r.id).toBe(id);
    if (args) expect(r.args).toEqual(args);
  });

  it('"delete the last line" in a drawing never reads anything aloud', () => {
    expect(diagram('delete the last line')).toMatchObject({ op: 'delete_shape' });
  });
});

describe('capitals in maths follow the line', () => {
  it.each([
    ['A square plus B square equals C square', 'A^{2}+B^{2}=C^{2}'],
    ['a square plus B square equals c square', 'a^{2}+b^{2}=c^{2}'],
    ['V equals I R', 'V=IR'],
    ['X square plus 2X minus 15 equals zero', 'x^{2}+2x-15=0'],
    ['AC square equals AB square plus BC square', 'AC^{2}=AB^{2}+BC^{2}'],
  ])('%s', (said, latex) => {
    const r = parseMathLine(said);
    expect(r.ok && r.latex).toBe(latex);
  });
  it('keeps a space between maths and the next word', () => {
    const r = parseMathLine('Therefore x equals 3 or x equals minus 5');
    expect(r.ok && r.latex).toContain('\\text{ or }');
  });
});
