import { describe, expect, it } from 'vitest';
import { LANGS, type Lang } from '@shared/langs';
import { parsePaper } from '../web/src/paper/parse';
import { SAMPLE_PAPERS } from '../web/src/paper/sample';
import { questionToSpeech } from '../web/src/paper/speech';
import { sayable } from '../web/src/speech/reading';

// The sample papers a teacher can load and the demo exams use: realistic Class X science and
// maths in each language, a GATE-style paper, and every question read aloud with no symbol left.

const papers = SAMPLE_PAPERS.map((p) => ({ id: p.id, ...parsePaper(p.text) }));
const SYMBOLS = /[²³⁰-⁹₀-₉×÷=≈∝≤≥≠±√→λθπΔΩμ△∠°%₹−_/]/u;

describe('the sample papers', () => {
  it.each(papers.map((p) => [p.id, p] as const))('%s parses cleanly', (_id, p) => {
    expect(p.errors).toEqual([]);
  });

  it.each(['en', 'hi', 'mr', 'te', 'gu', 'kn'] as const)('the %s paper has written answers, maths working and multiple choice', (lang) => {
    const p = papers.find((x) => x.id === (lang === 'en' ? 'demo' : lang))!;
    const modes = new Set(p.paper.questions.map((q) => q.mode));
    expect(modes.has('text')).toBe(true);
    expect(modes.has('maths')).toBe(true);
    if (lang !== 'en') expect(modes.has('mcq')).toBe(true);
    // The English paper keeps its diagram questions.
    if (lang === 'en') expect(p.paper.questions.filter((q) => q.mode === 'diagram')).toHaveLength(3);
  });

  it('the GATE-style paper has multiple choice, multiple select and numerical answers, 15 marks in two parts', () => {
    const p = papers.find((x) => x.id === 'gate')!.paper;
    expect(p.questions.map((q) => q.mode)).toEqual(['mcq', 'mcq', 'msq', 'nat', 'mcq', 'mcq', 'msq', 'nat', 'msq', 'nat']);
    expect(p.questions.reduce((n, q) => n + q.marks, 0)).toBe(15);
    expect(p.parts?.map((x) => [x.title, x.sections.flatMap((s) => s.questions)])).toEqual([
      ['General Aptitude', ['Q1', 'Q2', 'Q3', 'Q4', 'Q5']],
      ['Engineering Mathematics', ['Q6', 'Q7', 'Q8', 'Q9', 'Q10']],
    ]);
    // The part is printed once, as a heading, and not again in each question.
    expect(p.questions.some((q) => /Section|General Aptitude|Engineering Mathematics/.test(q.text))).toBe(false);
  });

  describe('every question reads aloud with no symbol left for the voice to guess', () => {
    const all = papers.flatMap((p) => p.paper.questions.map((q) => [`${p.id} Q${q.number}`, q] as const));
    it.each(all)('%s', (_name, q) => {
      const said = sayable(questionToSpeech(q), q.lang as Lang);
      expect(said).not.toMatch(SYMBOLS);
      // In the Indian languages no Latin letter is left either (x is said "एक्स", "ఎక్స్", …).
      if (q.lang !== 'en') expect(said, said).not.toMatch(/[A-Za-z]/);
    });
  });

  it('reads the maths in each language as a teacher says it', () => {
    const q = (id: string, n: number) => papers.find((p) => p.id === id)!.paper.questions[n - 1];
    const say = (id: string, n: number) => sayable(questionToSpeech(q(id, n)), q(id, n).lang);
    expect(say('gate', 9)).toContain('x squared minus 4 x plus 3');
    expect(say('gate', 6)).toContain('2 by 2 matrix with rows (2, 1) and (1, 2) are… Option A: 1 and 3.');
    expect(say('gate', 1)).toContain('the final match blank as planned.');
    expect(say('hi', 6)).toContain('3 का वर्गमूल बटा 2');
    expect(sayable('sin 60° = √3/2', 'en')).toBe('sine 60 degrees equals square root of 3 by 2');
    expect(say('hi', 4)).toContain('एक्स');
    expect(say('hi', 5)).toContain('12 वोल्ट');
    expect(say('kn', 6)).toContain('ವರ್ಗಮೂಲ 3 ಬೈ 2');
    expect(say('kn', 5)).toContain('12 ವೋಲ್ಟ್');
    for (const lang of ['hi', 'mr', 'te', 'gu', 'kn'] as Lang[]) expect(LANGS[lang].script!.test(say(lang, 6))).toBe(true);
  });
});
