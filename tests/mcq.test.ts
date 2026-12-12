import { describe, expect, it } from 'vitest';
import { interpret } from '../web/src/interpreter';
import { paperToText, parsePaper } from '../web/src/paper/parse';
import { questionToSpeech } from '../web/src/paper/speech';

const mcq = { mode: 'text' as const, lang: 'en' as const, paused: false, awaiting: null, spelling: false, options: 4 };
const plain = { ...mcq, options: 0 };
const pick = (said: string, ctx = mcq) => {
  const a = interpret(said, ctx);
  return a.type === 'command' && a.id === 'choose' ? a.args?.option : a.type === 'command' ? a.id : a.type;
};

describe('multiple choice', () => {
  it('reads a paper with options, with or without letters', () => {
    const { paper, errors } = parsePaper('Q1 [1 marks] [lang: en] [mode: mcq]: The SI unit of resistance is\noptions: A) volt | B) ohm | C) ampere | D) watt\nQ2 [1 marks]: Which is a metal?\noptions: copper | sulphur');
    expect(errors).toEqual([]);
    expect(paper.questions[0].options).toEqual(['volt', 'ohm', 'ampere', 'watt']);
    expect(paper.questions[1].mode).toBe('mcq');
    expect(paperToText(paper)).toContain('options: A) volt | B) ohm | C) ampere | D) watt');
    expect(parsePaper('Q1 [1 marks] [mode: mcq]: No options here').errors.join(' ')).toContain('options');
    // A number that starts an option stays ("4.5 V").
    expect(parsePaper('Q1 [mode: mcq]: Voltage?\noptions: 4.5 V | 9 V').paper.questions[0].options).toEqual(['4.5 V', '9 V']);
  });

  it('ticks an option the ways students say it', () => {
    for (const [said, letter] of [
      ['option B', 'B'],
      ['the answer is C', 'C'],
      ['the answer is option D', 'D'],
      ['tick A', 'A'],
      ['B', 'B'],
      ['option bee', 'B'],
      ['option see', 'C'],
      ['option 2', 'B'],
      ['vikalp B', 'B'],
      ['I think it is option A', 'A'],
    ]) expect(pick(said), said).toBe(letter);
    expect(pick('clear my choice')).toBe('clear_choice');
  });

  it('never ticks by mistake', () => {
    // A number without "option" is working, not option D.
    expect(pick('the answer is 4')).toBe('content_text');
    expect(pick('ohm is the unit of resistance full stop')).toBe('content_text');
    // Beyond the options there are: nothing ticked, and a hint.
    const e = interpret('option F', mcq);
    expect(e.type).toBe('ignored');
    expect(e.explanation).toContain('only options A to D');
    // Not a multiple-choice question: "B" is just a letter.
    expect(pick('option B', plain)).not.toBe('B');
  });

  it('reads the options aloud with the question', () => {
    const { paper } = parsePaper('Q1 [mode: mcq]: The SI unit of resistance is\noptions: volt | ohm');
    expect(questionToSpeech(paper.questions[0])).toBe('Question 1, 1 mark. The SI unit of resistance is… Option A: volt. Option B: ohm.');
  });
});
