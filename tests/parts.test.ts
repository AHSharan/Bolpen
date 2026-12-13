import { describe, expect, it } from 'vitest';
import { arrival, partHints } from '../web/src/state/exam-parts';
import { sampleCentre } from '../server/centre';
import type { Answers } from '../shared/answers';
import { markSheet } from '../shared/marks';
import { headingsBefore, lossText, partsOf, placeOf, readLoss, tabsOf } from '../shared/parts';
import { interpret } from '../web/src/interpreter';
import { partsCtx } from '../web/src/interpreter/parts';
import type { Ctx } from '../web/src/interpreter/types';
import { paperToText, parsePaper, setDescriptions } from '../web/src/paper/parse';
import { SAMPLE_PAPERS } from '../web/src/paper/sample';

// Parts and sections: in the paper's text, in its marking, and by voice.

const sample = (id: string) => parsePaper(SAMPLE_PAPERS.find((p) => p.id === id)!.text);
const jee = sample('jee');

describe('the paper format', () => {
  it('a paper without parts is exactly what it was, and counts as one part', () => {
    for (const p of SAMPLE_PAPERS.filter((x) => x.id !== 'gate' && x.id !== 'jee')) {
      const { paper } = parsePaper(p.text);
      expect(Object.keys(paper).sort(), p.id).toEqual(['questions', 'title']);
      expect(paper.questions.some((q) => 'negative' in q)).toBe(false);
      expect(partsOf(paper)).toEqual([{ title: '', sections: [{ title: '', questions: paper.questions.map((q) => q.id) }] }]);
      expect(tabsOf(paper)).toHaveLength(1);
      expect(headingsBefore(paper, 'Q1')).toEqual([]);
    }
  });

  it('a section gives its questions their marks, type and negative marks; a question’s own tags win', () => {
    const { paper, errors } = parsePaper(
      ['part: Physics', 'section: Section A [4 marks] [mode: mcq] [negative: 1]', 'Q1: One?', 'options: A) a | B) b', 'Q2 [2 marks] [negative: 1/3]: Two?', 'options: A) a | B) b', 'Q3 [mode: text]: Explain.'].join('\n'),
    );
    expect(errors).toEqual([]);
    expect(paper.questions.map((q) => [q.marks, q.mode, q.negative])).toEqual([[4, 'mcq', 1], [2, 'mcq', 1 / 3], [4, 'text', undefined]]);
  });

  it('sections without a part make one part; their tabs are the sections, as in CBSE', () => {
    const { paper, errors } = parsePaper('section: Section A\nQ1: One?\nsection: Section B\nQ2: Two?\nQ3: Three?');
    expect(errors).toEqual([]);
    expect(paper.parts).toHaveLength(1);
    expect(tabsOf(paper)).toEqual([{ title: 'Section A', questions: ['Q1'] }, { title: 'Section B', questions: ['Q2', 'Q3'] }]);
    expect(placeOf(paper, 'Q3')).toEqual({ part: 0, section: 1 });
  });

  it('headings stand before the first question of a part and of a section, with their instructions', () => {
    expect(headingsBefore(jee.paper, 'Q1')).toEqual([
      { kind: 'part', title: 'Physics', instructions: undefined },
      { kind: 'section', title: 'Section A, Multiple choice', instructions: undefined },
    ]);
    expect(headingsBefore(jee.paper, 'Q2')).toEqual([]);
    expect(headingsBefore(jee.paper, 'Q11').map((h) => h.title)).toEqual(['Section B, Numerical value']);
    expect(headingsBefore(sample('gate').paper, 'Q1')[0].instructions).toMatch(/^A wrong multiple-choice answer loses one third/);
  });

  it('writes back as text and reads the same again', () => {
    for (const id of ['gate', 'jee']) {
      const { paper } = sample(id);
      expect(parsePaper(paperToText(paper)), id).toMatchObject({ errors: [], paper });
    }
  });

  it('says in plain words what is wrong', () => {
    const errors = (...l: string[]) => parsePaper(l.join('\n')).errors;
    expect(errors('Q1: One?', 'part: Physics', 'Q2: Two?')).toEqual(['Line 2: put the first "part:" line before the first question.']);
    expect(errors('part: Physics', 'Q1: One?', 'part: Chemistry')).toEqual(['Chemistry has no questions.']);
    expect(errors('part: Physics', 'Q2: Two?', 'part: Chemistry', 'Q1: One?')).toEqual(['Number the questions in the order of the parts: Q2 comes before Q1.']);
    expect(errors('section: A [colour: red]', 'Q1: One?')).toEqual(['Line 1: unknown tag [colour: red].']);
    expect(errors('instructions: Answer all.', 'Q1: One?')).toEqual(['Line 1: "instructions" must come after a part or a section.']);
    expect(errors('Q1 [negative: lots] [mode: nat]: One?')).toEqual(['Line 1: negative marks must be a number, like 1 or 1/3.']);
  });

  it('a question left as dots is still to write, in one message, and nothing else is asked of it', () => {
    expect(parsePaper('part: Physics\nsection: A [mode: mcq]\nQ1: …\nQ2: …\nQ3: Real?\noptions: A) a | B) b').errors).toEqual(['2 questions are still to write.']);
    expect(parsePaper('Q1: ...').errors).toEqual(['Q1 is still to write.']);
  });

  it('a picture’s description stays with its question, before the next section', () => {
    const t = setDescriptions('section: A\nQ1: One?\nsection: B\nQ2: Two?', 1, { describe: 'a bulb' });
    expect(t).toBe('section: A\nQ1: One?\ndescribe: a bulb\nsection: B\nQ2: Two?');
  });

  it('marks lost are read and printed as papers write them', () => {
    expect([readLoss('-1'), readLoss('−1'), readLoss('0.25'), readLoss('2/3'), readLoss('1/0'), readLoss('x')]).toEqual([1, 1, 0.25, 2 / 3, null, null]);
    expect([lossText(1), lossText(1 / 3), lossText(2 / 3), lossText(0.25)]).toEqual(['1', '1/3', '2/3', '0.25']);
  });
});

describe('the JEE Main-style demo paper', () => {
  const key = sampleCentre().papers.find((p) => p.id === 'p-jee')!.key!;

  it('has Physics, Chemistry and Mathematics, each with Section A multiple choice and Section B numerical, +4 and −1', () => {
    expect(jee.errors).toEqual([]);
    expect(tabsOf(jee.paper).map((t) => [t.title, t.questions.length])).toEqual([['Physics', 6], ['Chemistry', 6], ['Mathematics', 6]]);
    for (const p of jee.paper.parts!) {
      const modes = p.sections.map((s) => new Set(s.questions.map((id) => jee.paper.questions.find((q) => q.id === id)!.mode)));
      expect(modes).toEqual([new Set(['mcq']), new Set(['nat'])]);
    }
    expect(jee.paper.questions.every((q) => q.marks === 4 && q.negative === 1)).toBe(true);
  });

  it('its key is right: each answer worked out again here', () => {
    const option = (id: string) => jee.paper.questions.find((q) => q.id === id)!.options!['ABCD'.indexOf(key[id])];
    expect(option('Q1')).toBe(`${20 ** 2 / (2 * 10)} m`);
    expect(option('Q2')).toBe(`${12 / ((6 * 3) / (6 + 3))} A`);
    expect(option('Q3')).toBe(Math.sqrt(4) === 2 ? 'twice as large' : '');
    expect(option('Q4')).toBe(`${300000 / 1.5} km/s`);
    expect(+key.Q5).toBe(0.5 * (10 / 2) * 4 ** 2);
    expect(+key.Q6).toBe(500 - 200);
    // KMnO₄: K is +1 and four O are −8, so Mn is +7.
    expect(option('Q7')).toBe(`+${8 - 1}`);
    expect(option('Q8')).toBe(`${36 / 18}`);
    // Ionisation energy falls down a group; carbon in a triple bond is sp.
    expect([option('Q9'), option('Q10')]).toEqual(['lithium', 'sp']);
    expect(+key.Q11).toBe(-Math.log10(0.001));
    expect(+key.Q12).toBe(100 * 0.5 ** (30 / 10));
    expect(option('Q13')).toBe(`${3 * 2 ** 2}`);
    expect(option('Q14')).toBe(`${(20 * 21) / 2}`);
    expect(option('Q15')).toBe(`${Math.hypot(3, 4)}`);
    expect(Number(option('Q16'))).toBeCloseTo(Math.sin(Math.PI / 6) + Math.cos(Math.PI / 3));
    expect(+key.Q17).toBe(Math.hypot(4 - 1, 6 - 2));
    expect(+key.Q18).toBe((6 * 5) / 2);
    expect(Object.keys(key)).toHaveLength(18);
  });
});

describe('negative marks', () => {
  const key = { Q1: 'B', Q2: 'C', Q5: '40' };
  const a = (o: object) => ({ questionId: 'x', blocks: [], ...o }) as Answers[string];
  it('a wrong answer loses marks, one left alone does not, and a total can be below zero', () => {
    expect(markSheet(jee.paper, { Q1: a({ choice: 'B' }), Q2: a({ choice: 'A' }), Q5: a({ number: '40' }) }, key).auto).toBe(4 - 1 + 4);
    expect(markSheet(jee.paper, { Q1: a({ choice: 'B' }), Q2: a({}), Q5: a({ number: '' }) }, key).auto).toBe(4);
    expect(markSheet(jee.paper, { Q1: a({ choice: 'A' }), Q5: a({ number: '41' }) }, key).auto).toBe(-2);
    expect(Object.is(markSheet(jee.paper, {}, key).auto, 0)).toBe(true);
  });
  it('thirds add up to a tidy number', () => {
    const { paper } = sample('gate');
    const wrong = { Q1: a({ choice: 'B' }), Q2: a({ choice: 'B' }), Q5: a({ choice: 'A' }), Q6: a({ choice: 'B' }) };
    expect(markSheet(paper, wrong, { Q1: 'A', Q2: 'A', Q5: 'C', Q6: 'A' }).auto).toBe(-1.67);
  });
});

describe('arriving in another part or section', () => {
  const en = { wrongLoses: (n: string) => `A wrong answer loses ${n} ${n === '1' ? 'mark' : 'marks'}.` };
  it('names it, with its instructions, or what a wrong answer costs when there are none', () => {
    expect(arrival(jee.paper, null, 'Q1', en)).toEqual({ title: 'Physics · Section A, Multiple choice', spoken: 'Physics. Section A, Multiple choice. A wrong answer loses 1 mark.' });
    expect(arrival(jee.paper, 'Q4', 'Q5', en)).toEqual({ title: 'Section B, Numerical value', spoken: 'Section B, Numerical value. A wrong answer loses 1 mark.' });
    expect(arrival(sample('gate').paper, null, 'Q1', en)?.spoken).toBe('General Aptitude. One mark each. A wrong multiple-choice answer loses one third of its marks. Multiple select and numerical answers lose nothing.');
  });
  it('says nothing inside the same section, or on a paper without parts', () => {
    expect(arrival(jee.paper, 'Q1', 'Q2', en)).toBeNull();
    expect(arrival(sample('demo').paper, null, 'Q1', en)).toBeNull();
  });
  it('every hint about parts is a command that works', () => {
    for (const lang of ['en', 'hi', 'mr', 'te', 'gu', 'kn'] as const)
      for (const hint of partHints(jee.paper, 'Q1', lang)) {
        const r = interpret(hint, { mode: 'text', lang, paused: false, awaiting: null, spelling: false, options: 4, parts: partsCtx(jee.paper, 'Q1', true) });
        expect(r, `${lang} ${hint}`).toMatchObject({ type: 'command', id: 'goto' });
      }
    expect(partHints(sample('demo').paper, 'Q1', 'en')).toEqual([]);
  });
});

describe('moving between parts by voice', () => {
  /** What "said" does on question `n` of the paper: the question it goes to, or what else it is. */
  const say = (said: string, n: number, o: { lang?: Ctx['lang']; paper?: typeof jee.paper; rough?: boolean } = {}) => {
    const paper = o.paper ?? jee.paper;
    const q = paper.questions[n - 1];
    const objective = ['mcq', 'msq', 'nat'].includes(q.mode);
    const r = interpret(said, {
      mode: 'text', lang: o.lang ?? 'en', paused: false, awaiting: null, spelling: false,
      options: q.options?.length ?? 0, multi: q.mode === 'msq', numeric: q.mode === 'nat',
      parts: partsCtx(paper, q.id, objective && !o.rough),
    });
    return r.type === 'command' && r.id === 'goto' ? r.args!.n : r.type;
  };

  it.each([
    ['go to part B', 1, 7], ['part b', 1, 7], ['part be', 1, 7], ['go to part two', 1, 7], ['go to the second part', 1, 7], ['part 3', 1, 13],
    ['go to chemistry', 1, 7], ['chemistry', 1, 7], ['go to maths', 1, 13], ['go back to physics', 14, 1], ['take me to mathematics please', 1, 13],
    ['next section', 1, 5], ['next section', 5, 7], ['previous section', 7, 5], ['next part', 2, 7], ['previous part', 13, 7], ['last part', 1, 13],
    ['section B', 1, 5], ['go to section B', 8, 11], ['section B of chemistry', 1, 11], ['part C section B', 1, 17], ['chemistry section b', 1, 11],
    ['go to numerical value', 2, 5],
  ])('"%s" on Q%i goes to Q%i', (said, from, to) => {
    expect(say(said, from)).toBe(to);
  });

  it.each([
    ['भाग ब', 'mr', 7], ['भाग ब', 'hi', 7], ['भाग क', 'mr', 13], ['भाग ख', 'hi', 7], ['भाग बी पर जाओ', 'hi', 7], ['पार्ट बी', 'hi', 7], ['गो टू पार्ट बी', 'hi', 7],
    ['अगला भाग', 'hi', 7], ['अगला खंड', 'hi', 5], ['पुढील विभाग', 'mr', 5], ['केमिस्ट्री पर जाओ', 'hi', 7], ['गणित वर जा', 'mr', 13],
    ['భాగం బి', 'te', 7], ['తదుపరి విభాగం', 'te', 5], ['ભાગ બ', 'gu', 7], ['આગળનો વિભાગ', 'gu', 5], ['ಭಾಗ ಬಿ', 'kn', 7], ['ಮುಂದಿನ ವಿಭಾಗ', 'kn', 5],
  ] as const)('"%s" (%s) on Q1 goes to Q%i', (said, lang, to) => {
    expect(say(said, 1, { lang })).toBe(to);
  });

  it('says so at the end, and when there is no such part', () => {
    expect(say('next section', 18)).toBe('ignored');
    expect(say('previous part', 1)).toBe('ignored');
    expect(say('go to part F', 1)).toBe('ignored');
  });

  it('answers still reach the answer: options, numbers and a subject’s name inside a sentence', () => {
    expect(say('option b', 1)).toBe('command');
    expect(say('b', 1)).toBe('command');
    expect(say('40', 5)).toBe('command');
    expect(say('next question', 1)).not.toBe(5);
    expect(say('physics is the study of matter and energy', 7)).toBe('content_text');
  });

  describe('a written paper in sections', () => {
    const written = parsePaper('section: Section A, Short answers\nQ1: One?\nQ2: Two?\nsection: Section B, Long answers\nQ3: Three?').paper;
    it('"part B" and "section B" are the same, and tabs are the sections', () => {
      expect(say('go to part b', 1, { paper: written })).toBe(3);
      expect(say('section b', 1, { paper: written })).toBe(3);
    });
    it('the part you are in, said on its own, is the answer’s own heading and is written', () => {
      expect(say('section a', 1, { paper: written })).toBe('content_text');
      expect(say('long answers', 1, { paper: written })).toBe('content_text');
    });
    it('"literally" writes it', () => {
      expect(say('literally section b', 1, { paper: written })).toBe('content_text');
    });
  });

  it('a paper without parts is as it was: the words are written', () => {
    const { paper } = sample('demo');
    expect(partsCtx(paper, 'Q1', false)).toBeUndefined();
    expect(say('part b', 1, { paper })).toBe('content_text');
    expect(say('next section', 1, { paper })).toBe('content_text');
  });
});
