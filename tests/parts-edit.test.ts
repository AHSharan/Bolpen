import { describe, expect, it } from 'vitest';
import { tabsOf } from '../shared/parts';
import { parsePaper } from '../web/src/paper/parse';
import { addPart, addQuestion, addSection, headings, removeQuestion, rulesFor, setHeading, setQuestion, shiftIds } from '../web/src/paper/parts-edit';
import { PATTERNS } from '../web/src/paper/patterns';
import { SAMPLE_PAPERS } from '../web/src/paper/sample';

// The teacher's buttons: add a part, a section or a question, write one, and the exam patterns.

describe('the patterns', () => {
  const read = (id: string) => parsePaper(PATTERNS.find((p) => p.id === id)!.text);
  const total = (id: string) => read(id).paper.questions.reduce((n, q) => n + q.marks, 0);
  const shape = (id: string) => read(id).paper.parts!.map((p) => [p.title, ...p.sections.map((s) => s.questions.length)]);

  it('have the parts, questions and marks they say', () => {
    expect(shape('jee')).toEqual([['Physics', 20, 5], ['Chemistry', 20, 5], ['Mathematics', 20, 5]]);
    expect(total('jee')).toBe(300);
    expect(shape('gate')).toEqual([['General Aptitude', 5, 5], ['Subject', 25, 30]]);
    expect(total('gate')).toBe(100);
    expect(shape('cbse')).toEqual([['', 20, 5, 6, 4, 3]]);
    expect(total('cbse')).toBe(80);
    expect(shape('cuet')).toEqual([['Language', 50], ['Subject', 50], ['General Test', 50]]);
    expect(total('cuet')).toBe(750);
    for (const p of PATTERNS) {
      const n = read(p.id).paper.questions.length;
      expect(p.about, p.id).toContain(`${n} questions, ${total(p.id)} marks`);
      // Nothing wrong with any, except that the questions are still to write: so none can be saved yet.
      expect(read(p.id).errors, p.id).toEqual([`${n} questions are still to write.`]);
    }
  });
  it('JEE Main: +4 and −1 throughout, Section A multiple choice and Section B numerical; CBSE has tabs for its sections', () => {
    const qs = read('jee').paper.questions;
    expect(qs.every((q) => q.marks === 4 && q.negative === 1)).toBe(true);
    expect(qs.slice(0, 25).map((q) => q.mode)).toEqual([...Array(20).fill('mcq'), ...Array(5).fill('nat')]);
    expect(tabsOf(read('cbse').paper)).toHaveLength(5);
    expect(read('cbse').paper.questions.some((q) => q.negative)).toBe(false);
  });
});

describe('adding', () => {
  it('to an empty paper', () => {
    expect(addQuestion('')).toBe('Q1: …');
    expect(addPart('', 'physics [new]')).toBe('part: physics new\nQ1: …');
    expect(addSection('')).toBe('section: Section A\nQ1: …');
  });
  it('a part to a paper without parts: what was there becomes Part A, word for word', () => {
    const was = 'title: Test\n# a note\nQ1 [3 marks]: One?\nvocab: light\nQ2: Two?';
    const now = addPart(was, 'Chemistry');
    expect(now).toBe('title: Test\n# a note\npart: Part A\nQ1 [3 marks]: One?\nvocab: light\nQ2: Two?\npart: Chemistry\nQ3: …');
    expect(parsePaper(now).errors).toEqual(['Q3 is still to write.']);
    expect(addPart(now)).toContain('\npart: Part C\nQ4: …');
  });
  it('a section goes in the last part, lettered after its own', () => {
    const a = addSection('part: Physics\nQ1: One?');
    expect(a).toBe('part: Physics\nsection: Section A\nQ1: One?\nsection: Section B\nQ2: …');
    expect(addSection(addPart(a))).toMatch(/part: Part B\nsection: Section A\nQ3: …\nsection: Section B\nQ4: …$/);
  });
  it('every sample paper stays readable whatever is added', () => {
    for (const p of SAMPLE_PAPERS)
      for (const add of [addPart, addSection, addQuestion]) {
        const r = parsePaper(add(p.text));
        const n = parsePaper(p.text).paper.questions.length;
        expect(r.errors, p.id).toEqual([`Q${n + 1} is still to write.`]);
        expect(r.paper.questions.slice(0, n).map((q) => q.text)).toEqual(parsePaper(p.text).paper.questions.map((q) => q.text));
      }
  });
});

describe('writing a question', () => {
  const jee = PATTERNS.find((p) => p.id === 'jee')!.text;
  it('fills a pattern’s question; what its section gives is not repeated', () => {
    const t = setQuestion(jee, 1, { text: 'The unit of\ncharge is', mode: 'mcq', marks: 4, options: ['ampere', ' coulomb ', '', 'volt'], answer: 'b' }, rulesFor(jee, 1));
    expect(t).toContain('\nQ1: The unit of charge is\noptions: A) ampere | B) coulomb | C) volt\nanswer: b\nQ2: …');
    const r = parsePaper(t);
    expect(r.errors).toEqual(['74 questions are still to write.']);
    expect(r.paper.questions[0]).toMatchObject({ marks: 4, negative: 1, options: ['ampere', 'coulomb', 'volt'] });
    expect(r.key).toEqual({ Q1: 'B' });
    // Changing the section later still changes it.
    const h = headings(t)[1];
    expect(parsePaper(setHeading(t, 1, { ...h, marks: 5 })).paper.questions[0].marks).toBe(5);
  });
  it('keeps its language, its words to expect and its picture, and the next question', () => {
    const was = 'Q1 [2 marks] [lang: hi] [mode: text]: पहला\nvocab: प्रकाश\ndescribe: a lens\nQ2: Two?';
    expect(setQuestion(was, 1, { text: 'दूसरा', mode: 'nat', marks: 1, options: ['x', 'y'], answer: '5' })).toBe('Q1 [mode: nat] [lang: hi]: दूसरा\nanswer: 5\nvocab: प्रकाश\ndescribe: a lens\nQ2: Two?');
  });
  it('keeps the marking guide, which is the teacher’s own', () => {
    const was = 'Q1 [2 marks]: Why?\nguide: names scattering\nQ2: Two?';
    const t = setQuestion(was, 1, { text: 'Why is it blue?', mode: 'text', marks: 2, options: [], answer: '' });
    expect(t).toBe('Q1 [2 marks]: Why is it blue?\nguide: names scattering\nQ2: Two?');
    expect(parsePaper(t).guide).toEqual({ Q1: 'names scattering' });
  });
  it('a bar in an option does not split it', () => {
    const t = setQuestion('Q1: …', 1, { text: 'The modulus is', mode: 'mcq', marks: 1, options: ['|z|', 'z'], answer: 'A' });
    expect(parsePaper(t).paper.questions[0].options).toEqual(['∣z∣', 'z']);
  });
  it('a question that is not there changes nothing', () => {
    expect(setQuestion('Q1: One?', 9, { text: 'x', mode: 'text', marks: 1, options: [], answer: '' })).toBe('Q1: One?');
  });
});

describe('headings', () => {
  const t = 'part: Physics\ninstructions: Answer all.\nsection: A [4 marks] [mode: mcq] [negative: 1/3]\nQ1: …\npart: Chemistry\nQ2: …';
  it('are read for the form, and written back with their rules', () => {
    expect(headings(t)).toEqual([
      { kind: 'part', title: 'Physics', instructions: 'Answer all.' },
      { kind: 'section', title: 'A', instructions: '', marks: 4, mode: 'mcq', negative: 1 / 3 },
      { kind: 'part', title: 'Chemistry', instructions: '' },
    ]);
    const s = setHeading(t, 1, { title: 'Section A', instructions: 'Tick one.', marks: 2, mode: 'mcq' });
    expect(s).toBe('part: Physics\ninstructions: Answer all.\nsection: Section A [2 marks] [mode: mcq]\ninstructions: Tick one.\nQ1: …\npart: Chemistry\nQ2: …');
    expect(setHeading(s, 0, { title: 'Physics', instructions: '' })).not.toContain('Answer all');
    expect(setHeading(t, 7, { title: 'x', instructions: '' })).toBe(t);
  });
});

describe('taking a question out', () => {
  it('moves the later ones up, and an empty section or part goes with it', () => {
    const t = 'part: Physics\nsection: A\nQ1: One?\nsection: B\ninstructions: Hard.\nQ2: Two?\noptions: A) a | B) b\npart: Chemistry\nQ3: Three?';
    expect(removeQuestion(t, 2)).toBe('part: Physics\nsection: A\nQ1: One?\npart: Chemistry\nQ2: Three?');
    expect(removeQuestion(t, 3)).toBe('part: Physics\nsection: A\nQ1: One?\nsection: B\ninstructions: Hard.\nQ2: Two?\noptions: A) a | B) b');
    expect(removeQuestion('Q1: One?', 1)).toBe('');
    expect(removeQuestion(t, 9)).toBe(t);
  });
  it('a picture stays with its own question', () => {
    expect(shiftIds({ Q1: 'a', Q2: 'b', Q3: 'c' }, 2)).toEqual({ Q1: 'a', Q2: 'c' });
  });
});
