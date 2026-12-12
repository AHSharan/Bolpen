import { describe, expect, it } from 'vitest';
import { interpret } from '../web/src/interpreter';
import { cleanTyped, pressKey, spokenNumber } from '../web/src/interpreter/nat';
import { paperToText, parsePaper } from '../web/src/paper/parse';
import { questionToSpeech } from '../web/src/paper/speech';
import { spokenPaper } from '../web/src/paper/spoken';
import { isAnswered } from '../web/src/state/editor';
import type { Lang } from '@shared/paper';

const nat = { mode: 'text' as const, lang: 'en' as Lang, paused: false, awaiting: null, spelling: false, numeric: true };
/** What one utterance does on a numerical-answer question: "= 2.5", "clear", "backspace", or the action type. */
const act = (said: string, ctx = nat) => {
  const a = interpret(said, ctx);
  if (a.type === 'command' && a.id === 'nat_set') return `= ${a.args?.value}`;
  if (a.type === 'command' && a.id === 'nat_clear') return 'clear';
  if (a.type === 'command' && a.id === 'nat_backspace') return 'backspace';
  return a.type === 'command' ? a.id : a.type;
};

describe('numerical answer', () => {
  it('reads [mode: nat] and writes it back', () => {
    const { paper, errors } = parsePaper('Q1 [2 marks] [lang: en] [mode: nat]: The resistance in ohms is');
    expect(errors).toEqual([]);
    expect(paper.questions[0].mode).toBe('nat');
    expect(paperToText(paper)).toContain('[mode: nat]');
    expect(parsePaper('Q1 [mode: nat]: Value?\noptions: 1 | 2').errors.join(' ')).toContain('numerical-answer question has no options');
  });

  it('reads numbers written as digits', () => {
    for (const [said, want] of [
      ['2.5', '2.5'],
      ['-3', '-3'],
      ['−3.75', '-3.75'],
      ['.5', '0.5'],
      ['007', '7'],
      ['2.50', '2.50'],
      ['1,250', '1250'],
      ['the answer is 12', '12'],
      ['answer is -0.25', '-0.25'],
      ['minus 4.5', '-4.5'],
      ['negative 6', '-6'],
      ['12 point 5', '12.5'],
      ['1,25,000', '125000'],
      ['2.5 full stop', '2.5'],
    ]) expect(spokenNumber(said), said).toBe(want);
  });

  it('reads numbers said as words, with "point" and "minus"', () => {
    for (const [said, want] of [
      ['two point five', '2.5'],
      ['minus three point seven five', '-3.75'],
      ['point zero five', '0.05'],
      ['zero point five', '0.5'],
      ['twenty five', '25'],
      ['one hundred and five', '105'],
      ['one thousand two hundred', '1200'],
      ['negative nine', '-9'],
    ]) expect(spokenNumber(said), said).toBe(want);
  });

  it('reads numbers in Hindi, Marathi, Telugu and Gujarati', () => {
    expect(spokenNumber('दो दशमलव पांच')).toBe('2.5');
    expect(spokenNumber('ऋण तीन')).toBe('-3');
    expect(spokenNumber('उत्तर है 4.5')).toBe('4.5');
    expect(spokenNumber('दोन दशांश पाच')).toBe('2.5');
    expect(spokenNumber('उणे सहा')).toBe('-6');
    expect(spokenNumber('రెండు పాయింట్ ఐదు')).toBe('2.5');
    expect(spokenNumber('మైనస్ మూడు')).toBe('-3');
    expect(spokenNumber('సున్నా పాయింట్ ఐదు')).toBe('0.5');
    expect(spokenNumber('બે પોઇન્ટ પાંચ')).toBe('2.5');
    expect(spokenNumber('માઇનસ ચાર')).toBe('-4');
    expect(spokenNumber('શૂન્ય પોઇન્ટ પાંચ')).toBe('0.5');
    // Indian-script digits.
    expect(spokenNumber('२.५')).toBe('2.5');
  });

  it('only a whole number is the answer; anything else is rough work', () => {
    expect(act('2.5')).toBe('= 2.5');
    expect(act('the answer is minus 4')).toBe('= -4');
    expect(act('V equals I R so it is 2 over 4 full stop')).toBe('content_text');
    // A unit after the number: nothing is guessed, and Bolpen says how to enter it.
    const unit = interpret('2.5 ohm', nat);
    expect(unit.type).toBe('ignored');
    expect(unit.explanation).toContain('Say "2.5"');
    expect(interpret('the answer is 4 metres per second', nat).type).toBe('content_text');
    expect(act('to')).toBe('content_text');
    expect(act('clear')).toBe('clear');
    expect(act('backspace')).toBe('backspace');
    expect(act('next question')).toBe('next');
    // Not a numerical-answer question: a number is just written.
    expect(act('2.5', { ...nat, numeric: false })).toBe('content_text');
  });

  it('the keypad builds a number one key at a time', () => {
    const keys = (ks: string[]) => ks.reduce(pressKey, '');
    expect(keys(['1', '2', '.', '5'])).toBe('12.5');
    expect(keys(['.', '5'])).toBe('0.5');
    expect(keys(['0', '7'])).toBe('7');
    expect(keys(['1', '.', '.', '2'])).toBe('1.2');
    expect(keys(['3', '-'])).toBe('-3');
    expect(keys(['3', '-', '-'])).toBe('3');
    expect(keys(['4', '5', 'backspace'])).toBe('4');
    expect(keys(['4', '5', 'clear'])).toBe('');
    expect(keys(Array(20).fill('9'))).toHaveLength(12);
    expect(cleanTyped('-2.5abc')).toBe('-2.5');
    expect(cleanTyped('2-5')).toBe('25');
  });

  it('counts as answered once a number is entered', () => {
    expect(isAnswered({ questionId: 'Q1', blocks: [], number: '2.5' })).toBe(true);
    expect(isAnswered({ questionId: 'Q1', blocks: [], number: '' })).toBe(false);
  });

  it('says that the answer is a number when the question is read aloud', () => {
    const q = parsePaper('Q1 [2 marks] [mode: nat]: The resistance in ohms is').paper.questions[0];
    expect(questionToSpeech(q)).toBe('Question 1, 2 marks. The resistance in ohms is… Answer with a number.');
  });

  it('a teacher can say a numerical-answer question', () => {
    const r = spokenPaper('Question 1, 2 marks, numerical answer. Find the resistance in ohms.');
    expect(r.questions[0].mode).toBe('nat');
    expect(r.source).toContain('[mode: nat]');
  });
});
