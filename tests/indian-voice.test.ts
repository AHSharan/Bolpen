import { describe, expect, it } from 'vitest';
import type { Lang } from '@shared/langs';
import { interpret } from '../web/src/interpreter';
import { parseMathLine } from '../web/src/interpreter/math';
import { spokenNumber } from '../web/src/interpreter/nat';
import type { Ctx } from '../web/src/interpreter/types';

// How students in India really speak in an exam: Indian English maths, Hinglish commands, numbers
// in all five languages, and the GATE buttons. Every case is what the speech engine writes; the
// result is what Bolpen must do. Nothing is written that was not said.

const ctx = (o: Partial<Ctx> = {}): Ctx => ({ mode: 'text', lang: 'en', paused: false, awaiting: null, spelling: false, ...o }) as Ctx;
const said = (text: string, o: Partial<Ctx> = {}) => {
  const a = interpret(text, ctx(o));
  if (a.type === 'command') return a.args ? `${a.id} ${Object.values(a.args).join(' ')}` : a.id;
  return a.type;
};
const latex = (words: string) => {
  const r = parseMathLine(words);
  return r.ok ? r.latex : `FAIL: ${r.hint}`;
};

describe('Indian English maths', () => {
  it.each([
    ['x square plus y square equals z square', 'x^{2}+y^{2}=z^{2}'],
    ['under root 2', '\\sqrt{2}'],
    ['under root of 16', '\\sqrt{16}'],
    ['a plus b whole square', '\\left(a+b\\right)^{2}'],
    ['a minus b whole cube', '\\left(a-b\\right)^{3}'],
    ['a by b', '\\frac{a}{b}'],
    ['1 by 2 m v square', '\\frac{1}{2}mv^{2}'],
    ['root 3 by 2', '\\frac{\\sqrt{3}}{2}'],
    ['x into y', 'x\\times y'],
    ['5 into 3 equals 15', '5\\times 3=15'],
    ['x raised to the power 3', 'x^{3}'],
    ['x cube minus 1', 'x^{3}-1'],
    ['x is equal to 5', 'x=5'],
    ['x is equals to 5', 'x=5'],
    ['two x plus three equals nine', '2x+3=9'],
    ['sin square theta plus cos square theta equals 1', '\\sin^{2}\\theta+\\cos^{2}\\theta=1'],
    ['I equals V by R equals 12 by 4 equals 3', 'I=\\frac{V}{R}=\\frac{12}{4}=3'],
    ['pi r square', '\\pi r^{2}'],
  ])('%s', (words, want) => expect(latex(words)).toBe(want));

  it('only what was said: no bracket is added that was not said', () => {
    // "x minus 2 into x minus 3" without "bracket" is x − 2 × x − 3, exactly as said.
    expect(latex('x minus 2 into x minus 3 equals 0')).toBe('x-2\\times x-3=0');
  });
});

describe('Hinglish', () => {
  it.each([
    ['agla question', 'next'],
    ['agle question pe jao', 'next'],
    ['next question pe jao', 'next'],
    ['अगला क्वेश्चन', 'next'],
    ['अगले प्रश्न पर जाओ', 'next'],
    ['pichla question', 'prev'],
    ['pichle question pe jao', 'prev'],
    ['पिछला क्वेश्चन', 'prev'],
    ['question 3 pe jao', 'goto 3'],
    ['kitne question bache hain', 'status_counts'],
    ['कितने बचे हैं', 'status_counts'],
    ['mera answer padho', 'read_answer'],
    ['answer padh ke sunao', 'read_answer'],
    ['last word delete karo', 'delete_word'],
    ['pura answer delete karo', 'clear'],
    ['save karo aur aage', 'save_next'],
    ['review ke liye mark karo', 'mark_next'],
    ['exam submit karo', 'submit'],
  ])('%s', (text, want) => expect(said(text, { lang: 'hi' })).toBe(want));

  it('Hinglish dictation is written as said, never taken for a command', () => {
    expect(said('photosynthesis mein plants apna food banate hain full stop')).toBe('content_text');
    expect(said('agla step mein hum x ki value nikalenge full stop')).toBe('content_text');
  });
});

describe('numbers in all five languages, as the numerical answer', () => {
  it.each([
    // English, as said in India
    ['seventy two', '72'],
    ['zero point one seven', '0.17'],
    ['point one seven', '0.17'],
    ['minus two point five', '-2.5'],
    ['72 point 5', '72.5'],
    ['one lakh', '100000'],
    ['two lakh fifty thousand', '250000'],
    ['1 crore', '10000000'],
    ['2 lakh 50 thousand', '250000'],
    // Hindi
    ['दो दशमलव पांच', '2.5'],
    ['बारह', '12'],
    ['साठ', '60'],
    ['एक सौ बीस', '120'],
    ['डेढ़', '1.5'],
    ['ढाई', '2.5'],
    ['साढ़े तीन', '3.5'],
    ['दो लाख', '200000'],
    // Marathi
    ['दोन दशांश पाच', '2.5'],
    ['बारा', '12'],
    ['दीड', '1.5'],
    ['अडीच', '2.5'],
    ['साडे चार', '4.5'],
    // Telugu
    ['రెండు పాయింట్ ఐదు', '2.5'],
    ['సున్నా పాయింట్ ఐదు', '0.5'],
    ['పన్నెండు', '12'],
    ['ఇరవై ఐదు', '25'],
    ['రెండున్నర', '2.5'],
    // Gujarati
    ['બે પોઇન્ટ પાંચ', '2.5'],
    ['બાર', '12'],
    ['દોઢ', '1.5'],
    ['અઢી', '2.5'],
    ['સાડા ત્રણ', '3.5'],
  ])('%s', (text, want) => expect(spokenNumber(text)).toBe(want));

  it('words that are not one number are not an answer', () => {
    for (const t of ['साढ़े', 'lakh', 'two lakh and', 'twelve apples', 'ढाई किलो']) expect(spokenNumber(t), t).toBeNull();
  });
});

describe('the GATE screen by voice', () => {
  const msq = { options: 4, multi: true };
  it.each([
    ['options A and C', 'choose_many set A,C'],
    ['option A and C', 'choose_many set A,C'],
    ['A and C', 'choose_many set A,C'],
    ['A comma C', 'choose_many set A,C'],
    ['both A and C', 'choose_many set A,C'],
    ['option B and D both', 'choose_many set B,D'],
    ['A and C are correct', 'choose_many set A,C'],
    ['the correct options are B and D', 'choose_many set B,D'],
    ['select A and D', 'choose_many set A,D'],
    ['add B', 'choose_many add B'],
    ['remove A', 'choose_many remove A'],
  ])('multiple select: %s', (text, want) => expect(said(text, msq)).toBe(want));

  it.each([
    ['option C', 'choose C'],
    ['C is the answer', 'choose C'],
    ['option C is correct', 'choose C'],
    ['answer is option B', 'choose B'],
    ['option number 3', 'choose C'],
    ['the third option', 'choose C'],
  ])('multiple choice: %s', (text, want) => expect(said(text, { options: 4 })).toBe(want));

  it('a number on its own is never an option', () => {
    expect(said('the answer is one', { options: 4 })).toBe('content_text');
    expect(said('4 is the answer', { options: 4 })).toBe('content_text');
  });

  it.each([
    ['save and next', 'save_next'],
    ['save & next', 'save_next'],
    ['mark for review and next', 'mark_next'],
    ['mark for review', 'mark_next'],
    ['clear response', 'clear_response'],
    ['go to question 5', 'goto 5'],
    ['submit the exam', 'submit'],
    ['how many questions are left', 'status_counts'],
    ['next', 'next'],
    ['previous', 'prev'],
  ])('the buttons: %s', (text, want) => expect(said(text, msq)).toBe(want));

  it('on a written answer, one word is never a command', () => {
    expect(said('next')).toBe('content_text');
    expect(said('previous')).toBe('content_text');
  });

  it.each([
    ['72', 'nat_set 72'],
    ['the answer is 72', 'nat_set 72'],
    ['answer is 12.5', 'nat_set 12.5'],
    ['zero point one seven', 'nat_set 0.17'],
    ['ढाई', 'nat_set 2.5'],
    ['save and next', 'save_next'],
    ['clear response', 'clear_response'],
  ])('numerical answer: %s', (text, want) => expect(said(text, { numeric: true, lang: /[ऀ-ॿ]/.test(text) ? ('hi' as Lang) : 'en' })).toBe(want));
});
