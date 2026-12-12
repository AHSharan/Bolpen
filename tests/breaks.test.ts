import { describe, expect, it } from 'vitest';
import { splitBreaks } from '../web/src/interpreter/breaks';
import { interpret } from '../web/src/interpreter';
import type { Ctx } from '../web/src/interpreter/types';
import { answerToSpeech, appendText, emptyAnswer, newPoint } from '../web/src/state/editor';

// Breaks and numbered points said in the middle of dictation, without a pause or a separate command.

const ctx = (lang: Ctx['lang'] = 'en', mode: Ctx['mode'] = 'text'): Ctx => ({ mode, lang, paused: false, awaiting: null, spelling: false, options: 0 });

/** What interpret() does with one utterance, as short labels: "point 2", "para", "line", "text: …". */
function steps(said: string, c = ctx()): string[] {
  const a = interpret(said, c);
  const list = a.type === 'sequence' ? a.actions : [a];
  return list.map((x) =>
    x.type === 'command'
      ? x.id === 'new_point'
        ? `point ${x.args?.n ?? 'next'}`
        : x.id === 'new_paragraph'
          ? 'para'
          : x.id === 'new_line'
            ? 'line'
            : x.id
      : x.type === 'content_text'
        ? `text: ${x.text}`
        : x.type,
  );
}

describe('numbered points by voice', () => {
  it.each<[string, string[]]>([
    ['first point plants need sunlight', ['point 1', 'text: plants need sunlight']],
    ['point 3 water evaporates', ['point 3', 'text: water evaporates']],
    ['point number two it rains', ['point 2', 'text: it rains']],
    ['next point they need water', ['point next', 'text: they need water']],
    ['next point', ['point next']],
    ['plants need light full stop second point they need water full stop', ['text: plants need light full stop', 'point 2', 'text: they need water full stop']],
  ])('%s', (said, want) => expect(steps(said)).toEqual(want));

  it('never turns ordinary words into a point', () => {
    expect(steps('the first point is light')).toEqual(['text: the first point is light']);
    expect(steps('zero point one is small')).toEqual(['text: zero point one is small']);
    expect(steps('firstly plants need light')).toEqual(['text: firstly plants need light']);
  });

  it('in Hindi, Marathi and Gujarati', () => {
    expect(steps('पहला पॉइंट पौधे भोजन बनाते हैं', ctx('hi'))).toEqual(['point 1', 'text: पौधे भोजन बनाते हैं']);
    expect(steps('अगला पॉइंट वे सांस लेते हैं', ctx('hi'))).toEqual(['point next', 'text: वे सांस लेते हैं']);
    expect(steps('दुसरा मुद्दा पाणी आवश्यक आहे', ctx('mr'))).toEqual(['point 2', 'text: पाणी आवश्यक आहे']);
    expect(steps('બીજો મુદ્દો પાણી જરૂરી છે', ctx('gu'))).toEqual(['point 2', 'text: પાણી જરૂરી છે']);
  });

  it('numbers follow on, and the number is read aloud', () => {
    let a = emptyAnswer('q1');
    a = newPoint(a).answer;
    a = appendText(a, 'Plants need light.', { utteranceIds: ['u1'] }).answer;
    const second = newPoint(a);
    expect(second.n).toBe(2);
    a = appendText(second.answer, 'They need water.', { utteranceIds: ['u2'] }).answer;
    expect(a.blocks[0].kind === 'text' && a.blocks[0].paragraphs.map((p) => p.point)).toEqual([1, 2]);
    expect(answerToSpeech(a)).toBe('Point 1. Plants need light. Point 2. They need water.');
    expect(newPoint(a, 7).n).toBe(7);
  });
});

describe('shorter break words, said mid-sentence', () => {
  it.each<[string, string[]]>([
    ['light bends new para it also slows down', ['text: light bends', 'para', 'text: it also slows down']],
    ['light bends new paragraph it slows down', ['text: light bends', 'para', 'text: it slows down']],
    ['the end next para', ['text: the end', 'para']],
    ['roses are red line break violets are blue', ['text: roses are red', 'line', 'text: violets are blue']],
  ])('%s', (said, want) => expect(steps(said)).toEqual(want));

  it('"next line" and "next paragraph" in the middle of a sentence stay words', () => {
    expect(steps('this is the next line of the poem')).toEqual(['text: this is the next line of the poem']);
    expect(steps('the next paragraph explains it')).toEqual(['text: the next paragraph explains it']);
    expect(steps('the next step is to heat it')).toEqual(['text: the next step is to heat it']);
    expect(steps('this next step will help')).toEqual(['text: this next step will help']);
  });

  it('"next step" and "new line" said mid-sentence in a written answer start a line (#10)', () => {
    expect(steps('the salt dissolves next step we heat it')).toEqual(['text: the salt dissolves', 'line', 'text: we heat it']);
    expect(steps('the salt dissolves new line we heat it')).toEqual(['text: the salt dissolves', 'line', 'text: we heat it']);
    expect(steps('next step we heat it')).toEqual(['line', 'text: we heat it']);
    expect(steps('the salt dissolves next step')).toEqual(['text: the salt dissolves', 'line']);
  });

  it('in Hindi, Marathi, Gujarati and Telugu', () => {
    expect(steps('पौधे भोजन बनाते हैं नया पैरा वे सांस लेते हैं', ctx('hi'))).toEqual(['text: पौधे भोजन बनाते हैं', 'para', 'text: वे सांस लेते हैं']);
    expect(steps('पौधे भोजन बनाते हैं अगली लाइन वे सांस लेते हैं', ctx('hi'))).toEqual(['text: पौधे भोजन बनाते हैं', 'line', 'text: वे सांस लेते हैं']);
    expect(steps('पाणी आवश्यक आहे नवीन परिच्छेद हवा पण', ctx('mr'))).toEqual(['text: पाणी आवश्यक आहे', 'para', 'text: हवा पण']);
    expect(steps('પાણી જરૂરી છે નવો ફકરો હવા પણ', ctx('gu'))).toEqual(['text: પાણી જરૂરી છે', 'para', 'text: હવા પણ']);
    expect(splitBreaks('నీరు అవసరం కొత్త పేరా గాలి కూడా')).toEqual([{ t: 'text', text: 'నీరు అవసరం' }, { t: 'break', line: false }, { t: 'text', text: 'గాలి కూడా' }]);
  });

  it('only in text mode: maths and drawing are left alone', () => {
    expect(interpret('x plus 2 new para', ctx('en', 'maths')).type).not.toBe('sequence');
  });
});
