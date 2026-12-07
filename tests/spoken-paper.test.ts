import { describe, expect, it } from 'vitest';
import { parsePaper } from '../web/src/paper/parse';
import { spokenPaper } from '../web/src/paper/spoken';

// "Speak the paper": a whole question paper dictated with Wispr Flow (punctuated, sometimes as a
// numbered list) or with Bolpen's microphone (no punctuation), turned into Bolpen's paper format.

const brief = (said: string) => spokenPaper(said).questions.map((q) => `${q.marks}|${q.lang}|${q.mode}|${q.text}${q.options.length ? `|${q.options.join(' / ')}` : ''}`);

describe('speak the paper', () => {
  it('a paper as Wispr Flow types it', () => {
    const said =
      'Class 10 Science, Term 2. Question 1, 3 marks. State Rayleigh\'s law of scattering and explain why the sky is blue. ' +
      'Question 2, 4 marks, diagram. Draw a circuit with a cell, a resistor and a bulb in series. ' +
      'Question 3, 1 mark, multiple choice. What is the formula of water? Option A, H2O. Option B, CO2. Option C, O2. Option D, NaCl. ' +
      'Question 4, 2 marks. Solve x² + 2x − 15 = 0.';
    const p = spokenPaper(said);
    expect(p.title).toBe('Class 10 Science, Term 2');
    expect(brief(said)).toEqual([
      "3|en|text|State Rayleigh's law of scattering and explain why the sky is blue.",
      '4|en|diagram|Draw a circuit with a cell, a resistor and a bulb in series.',
      '1|en|mcq|What is the formula of water?|H2O / CO2 / O2 / NaCl',
      '2|en|maths|Solve x² + 2x − 15 = 0.',
    ]);
    expect(p.notes).toEqual([]);
    // The result is a valid paper.
    const parsed = parsePaper(p.source);
    expect(parsed.errors).toEqual([]);
    expect(parsed.paper.questions.map((q) => q.marks)).toEqual([3, 4, 1, 2]);
    expect(parsed.paper.questions[2].options).toEqual(['H2O', 'CO2', 'O2', 'NaCl']);
  });

  it('as the browser hears it, with no punctuation', () => {
    expect(brief('question one three marks state ohms law question two for 2 marks draw a ray diagram for a convex lens')).toEqual([
      '3|en|text|State ohms law',
      '2|en|diagram|Draw a ray diagram for a convex lens',
    ]);
  });

  it('a numbered list, marks in brackets, and the header words in any order', () => {
    expect(brief('1. (3 marks) Define refraction.\n2. Multiple choice, 1 mark: Which is a metal? Option A iron option B wood')).toEqual([
      '3|en|text|Define refraction.',
      '1|en|mcq|Which is a metal?|Iron / Wood',
    ]);
    expect(brief('Next question, it is a maths question, 5 marks. Simplify 3 over 4 plus 1 over 4.')).toEqual(['5|en|maths|Simplify 3 over 4 plus 1 over 4.']);
  });

  it('questions in Hindi, Marathi and Gujarati, by what is said or by the script', () => {
    expect(brief('प्रश्न 1, 2 अंक। पौधे भोजन कैसे बनाते हैं?')).toEqual(['2|hi|text|पौधे भोजन कैसे बनाते हैं?']);
    expect(brief('Question 2 in Marathi, 3 marks. वनस्पती अन्न कसे तयार करतात?')).toEqual(['3|mr|text|वनस्पती अन्न कसे तयार करतात?']);
    expect(brief('Question 3, 2 marks. છોડ ખોરાક કેવી રીતે બનાવે છે?')).toEqual(['2|gu|text|છોડ ખોરાક કેવી રીતે બનાવે છે?']);
  });

  it('says what to check instead of guessing', () => {
    const p = spokenPaper('Question 1. Define power. Question 2, multiple choice, 1 mark. Which is a vector?');
    expect(p.notes).toEqual([
      'No marks were said for question 1, so it is set to 1 mark.',
      'Question 2 was called multiple choice, but its options were not heard. Say "Option A, …, Option B, …".',
    ]);
    expect(spokenPaper('state ohms law').notes).toEqual(['No questions yet. Start each one with "Question 1", "Question 2" and so on.']);
  });

  it('keeps a letter Q inside a question as words', () => {
    expect(brief('Question 1, 2 marks. A charge Q 2 coulombs moves through a wire. Find the current.')).toEqual([
      '2|en|text|A charge Q 2 coulombs moves through a wire. Find the current.',
    ]);
  });
});
