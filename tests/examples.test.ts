import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parsePaper } from '../web/src/paper/parse';

describe('the example question paper in examples/', () => {
  it('parses with no errors, with one question of each kind', () => {
    const { paper, errors } = parsePaper(readFileSync(new URL('../examples/electricity-quiz.txt', import.meta.url), 'utf8'));
    expect(errors).toEqual([]);
    expect(paper.questions.map((q) => q.mode)).toEqual(['text', 'mcq', 'maths', 'diagram']);
    expect(paper.questions[1].options).toEqual(['volt', 'ampere', 'ohm', 'watt']);
  });
});
