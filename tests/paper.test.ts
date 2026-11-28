import { describe, expect, it } from 'vitest';
import { paperToText, parsePaper } from '../web/src/paper/parse';
import { SAMPLE_PAPER, SAMPLE_PAPER_TEXT } from '../web/src/paper/sample';

describe('paper format', () => {
  it('parses the demo paper', () => {
    const { paper, errors } = parsePaper(SAMPLE_PAPER_TEXT);
    expect(errors).toEqual([]);
    expect(paper.title).toBe('Bolpen Demo Paper: Science and Mathematics');
    expect(paper.questions.map((q) => q.mode)).toEqual(['text', 'text', 'maths', 'diagram', 'diagram', 'diagram']);
    expect(paper.questions[1].lang).toBe('hi');
    expect(paper.questions[0].vocab).toContain('Rayleigh');
    expect(paper.questions[2].marks).toBe(4);
  });

  it('round-trips through text', () => {
    expect(parsePaper(paperToText(SAMPLE_PAPER)).paper).toEqual(SAMPLE_PAPER);
  });

  it('reports bad lines instead of guessing', () => {
    const { errors } = parsePaper('vocab: before any question\nQ1 [3 marks] [mode: essay]: Hello\nnot a question');
    expect(errors.length).toBe(3);
  });

  it('accepts math as maths and an outline line', () => {
    const { paper, errors } = parsePaper('Q1 [2 marks] [lang: en] [mode: math]: Label the heart\noutline: heart');
    expect(errors).toEqual([]);
    expect(paper.questions[0].mode).toBe('maths');
    expect(paper.questions[0].outline).toBe('heart');
  });
});
