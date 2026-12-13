import { describe, expect, it } from 'vitest';
import {
  afterCopy,
  afterDelete,
  afterMove,
  answerLine,
  duplicateQuestion,
  keyWithout,
  moveQuestion,
  renumberIds,
  setLang,
} from '../web/src/paper/builder-edit';
import { addPart, addQuestion, setQuestion, rulesFor } from '../web/src/paper/parts-edit';
import { parsePaper } from '../web/src/paper/parse';
import { PATTERNS } from '../web/src/paper/patterns';
import { answerForType } from '../web/src/ui/components/QuestionCard';

// The card builder on New paper changes the paper's text and nothing else: what the cards show
// is what the text says, so the text under Advanced is always the same paper.

const paper = [
  'title: Light',
  'Q1 [2 marks]: What is refraction?',
  'Q2 [mode: mcq]: Which lens is thicker in the middle?',
  'options: A) convex | B) concave',
  'answer: A',
  'Q3 [3 marks] [lang: hi]: प्रकाश क्या है?',
].join('\n');
const qs = (source: string) => parsePaper(source).paper.questions;

describe('a question card', () => {
  it('sets a language, and English needs no tag', () => {
    const hi = setLang(paper, 1, 'hi');
    expect(hi).toContain('Q1 [2 marks] [lang: hi]: What is refraction?');
    expect(qs(hi)[0].lang).toBe('hi');
    expect(setLang(hi, 1, 'en')).toBe(paper);
    expect(setLang(paper, 3, 'mr')).toContain('Q3 [3 marks] [lang: mr]: प्रकाश क्या है?');
  });

  it('reads the answer line as written, even before it is a right answer', () => {
    expect(answerLine(paper, 2)).toBe('A');
    expect(answerLine(paper, 1)).toBe('');
    const typing = setQuestion(paper, 2, { text: 'Which lens?', mode: 'nat', marks: 1, options: [], answer: '0.16 t' });
    expect(answerLine(typing, 2)).toBe('0.16 t');
  });

  it('moves a question up or down with its own lines, and the numbers still count up', () => {
    const down = moveQuestion(paper, 1, 1);
    expect(down.split('\n')).toEqual([
      'title: Light',
      'Q1 [mode: mcq]: Which lens is thicker in the middle?',
      'options: A) convex | B) concave',
      'answer: A',
      'Q2 [2 marks]: What is refraction?',
      'Q3 [3 marks] [lang: hi]: प्रकाश क्या है?',
    ]);
    expect(parsePaper(down).errors).toEqual([]);
    expect(parsePaper(down).key).toEqual({ Q1: 'A' });
    expect(moveQuestion(down, 2, -1)).toBe(paper);
    // The first cannot go up, the last cannot go down.
    expect(moveQuestion(paper, 1, -1)).toBe(paper);
    expect(moveQuestion(paper, 3, 1)).toBe(paper);
  });

  it('keeps its marks and type when it moves into another section', () => {
    const src = ['section: A [4 marks] [mode: mcq]', 'Q1: One?', 'options: x | y', 'section: B [2 marks]', 'Q2: Two?'].join('\n');
    const moved = moveQuestion(src, 1, 1);
    const [one, two] = qs(moved);
    expect([one.text, one.marks, one.mode]).toEqual(['Two?', 2, 'text']);
    expect([two.text, two.marks, two.mode]).toEqual(['One?', 4, 'mcq']);
    expect(moved).toContain('section: A [4 marks] [mode: mcq]\nQ1 [2 marks] [mode: text]: Two?');
    expect(moved).toContain('section: B [2 marks]\nQ2 [4 marks] [mode: mcq]: One?');
    // Moved back, it needs no tags again.
    expect(moveQuestion(moved, 2, -1)).toBe(src);
  });

  it('duplicates a question just after it, and those after move down a number', () => {
    const copy = duplicateQuestion(paper, 2);
    const list = qs(copy);
    expect(list.map((q) => q.number)).toEqual([1, 2, 3, 4]);
    expect(list[2].text).toBe(list[1].text);
    expect(list[2].options).toEqual(['convex', 'concave']);
    expect(parsePaper(copy).key).toEqual({ Q2: 'A', Q3: 'A' });
    expect(list[3].lang).toBe('hi');
    expect(parsePaper(copy).errors).toEqual([]);
  });

  it('keeps pictures and open cards with their questions', () => {
    const imgs = { Q1: 'one', Q2: 'two', Q3: 'three' };
    expect(renumberIds(imgs, afterMove(1, 1))).toEqual({ Q2: 'one', Q1: 'two', Q3: 'three' });
    expect(renumberIds(imgs, afterCopy(2), 2)).toEqual({ Q1: 'one', Q2: 'two', Q3: 'two', Q4: 'three' });
    expect(renumberIds(imgs, afterDelete(2))).toEqual({ Q1: 'one', Q2: 'three' });
    expect([1, 2, 3].map(afterDelete(2))).toEqual([1, null, 2]);
  });

  it('keeps the right answer on the same option when one is taken out', () => {
    expect(keyWithout('C', 0)).toBe('B');
    expect(keyWithout('A, C', 2)).toBe('A');
    expect(keyWithout('B', 1)).toBe('');
    expect(keyWithout('A,D', 1)).toBe('A, C');
  });

  it('keeps an answer only where it still fits a new type', () => {
    expect(answerForType('B', 'mcq', 'msq')).toBe('B');
    expect(answerForType('A, C', 'msq', 'mcq')).toBe('');
    expect(answerForType('A,C', 'msq', 'msq')).toBe('A,C');
    expect(answerForType('B', 'mcq', 'nat')).toBe('');
    expect(answerForType('12', 'nat', 'text')).toBe('');
  });
});

describe('the builder with parts and patterns', () => {
  it('writes the questions of a pattern card by card', () => {
    const jee = PATTERNS.find((p) => p.id === 'jee')!.text;
    expect(qs(jee)).toHaveLength(75);
    const one = setQuestion(
      jee,
      1,
      { text: 'The SI unit of charge is', mode: 'mcq', marks: 4, options: ['ampere', 'coulomb', 'volt', 'ohm'], answer: 'B' },
      rulesFor(jee, 1),
    );
    const r = parsePaper(one);
    expect(r.key.Q1).toBe('B');
    expect(r.errors).toEqual(['74 questions are still to write.']);
    // A copy of it is still in its section, worth the same.
    const two = duplicateQuestion(one, 1);
    expect(qs(two)).toHaveLength(76);
    expect(qs(two)[1].marks).toBe(qs(two)[0].marks);
    expect(parsePaper(two).paper.parts![0].sections[0].questions.slice(0, 2)).toEqual(['Q1', 'Q2']);
  });

  it('adds parts and questions that the cards then show', () => {
    const src = addQuestion(addPart(addPart(''), 'Chemistry'));
    expect(qs(src).map((q) => q.number)).toEqual([1, 2, 3]);
    expect(parsePaper(src).paper.parts!.map((p) => p.title)).toEqual(['Part A', 'Chemistry']);
  });
});
