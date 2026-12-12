import { describe, expect, it } from 'vitest';
import { interpret } from '../web/src/interpreter';
import type { Ctx } from '../web/src/interpreter/types';

const base: Ctx = { mode: 'text', lang: 'en', paused: false, awaiting: null, spelling: false };
const run = (t: string, c: Partial<Ctx> = {}) => interpret(t, { ...base, ...c });
const cmd = (t: string, c: Partial<Ctx> = {}) => {
  const a = run(t, c);
  return a.type === 'command' ? a.id : a.type;
};
const args = (t: string, c: Partial<Ctx> = {}) => {
  const a = run(t, c);
  return a.type === 'command' ? a.args : undefined;
};

describe('global and text commands: English', () => {
  const cases: [string, string][] = [
    ['next question', 'next'],
    ['Next question.', 'next'],
    ['previous question', 'prev'],
    ['read question', 'read_question'],
    ['read the question', 'read_question'],
    ['read my answer', 'read_answer'],
    ['read answer', 'read_answer'],
    ['read last sentence', 'read_last'],
    ['delete last sentence', 'delete_sentence'],
    ['delete the last sentence', 'delete_sentence'],
    ['delete last word', 'delete_word'],
    ['undo', 'undo'],
    ['undo that', 'undo'],
    ['redo', 'redo'],
    ['scratch that', 'scratch'],
    ['new paragraph', 'new_paragraph'],
    ['new line', 'new_line'],
    ['time left', 'time_left'],
    ['how much time is left', 'time_left'],
    ['stop listening', 'pause'],
    ['pause', 'pause'],
    ['help', 'help'],
    ['what can I say', 'help'],
    ['bigger text', 'bigger'],
    ['smaller text', 'smaller'],
    ['speak slower', 'slower'],
    ['speak faster', 'faster'],
    ['maths mode', 'mode'],
    ['math mode', 'mode'],
    ['text mode', 'mode'],
    ['diagram mode', 'mode'],
    ['switch to Hindi', 'language'],
    ['switch to English', 'language'],
    ['spell', 'spell'],
    ['check words', 'check_words'],
    ['submit exam', 'submit'],
    ['clear answer', 'clear'],
    ['Bolpen next question', 'next'],
    ['bolpen undo', 'undo'],
  ];
  it.each(cases)('"%s" -> %s', (t, id) => expect(cmd(t)).toBe(id));
});

describe('global and text commands: Hinglish', () => {
  const cases: [string, string][] = [
    ['agla prashn', 'next'],
    ['agla sawal', 'next'],
    ['pichla prashn', 'prev'],
    ['pichla sawal', 'prev'],
    ['prashn padho', 'read_question'],
    ['sawal padho', 'read_question'],
    ['mera uttar padho', 'read_answer'],
    ['jawab padho', 'read_answer'],
    ['aakhri vakya padho', 'read_last'],
    ['aakhri vakya hatao', 'delete_sentence'],
    ['aakhri shabd hatao', 'delete_word'],
    ['wapas karo', 'undo'],
    ['naya paragraph', 'new_paragraph'],
    ['kitna samay bacha', 'time_left'],
    ['ruko', 'pause'],
    ['madad', 'help'],
    ['bada karo', 'bigger'],
    ['ganit mode', 'mode'],
    ['chitra mode', 'mode'],
    ['hindi mein likho', 'language'],
    ['english mein likho', 'language'],
    ['shabd jaancho', 'check_words'],
    ['exam jama karo', 'submit'],
    ['agla prashna', 'next'],
  ];
  it.each(cases)('"%s" -> %s', (t, id) => expect(cmd(t)).toBe(id));
});

describe('global and text commands: Devanagari', () => {
  const cases: [string, string][] = [
    ['अगला प्रश्न', 'next'],
    ['अगला सवाल', 'next'],
    ['पिछला प्रश्न', 'prev'],
    ['प्रश्न पढ़ो', 'read_question'],
    ['सवाल पढ़ो', 'read_question'],
    ['मेरा उत्तर पढ़ो', 'read_answer'],
    ['जवाब पढ़ो', 'read_answer'],
    ['आखिरी वाक्य पढ़ो', 'read_last'],
    ['आखिरी वाक्य हटाओ', 'delete_sentence'],
    ['आखिरी शब्द हटाओ', 'delete_word'],
    ['वापस करो', 'undo'],
    ['नया पैराग्राफ', 'new_paragraph'],
    ['नया अनुच्छेद', 'new_paragraph'],
    ['नई लाइन', 'new_line'],
    ['कितना समय बचा है', 'time_left'],
    ['रुको', 'pause'],
    ['सुनना बंद करो', 'pause'],
    ['मदद', 'help'],
    ['अक्षर बड़ा करो', 'bigger'],
    ['गणित मोड', 'mode'],
    ['आरेख मोड', 'mode'],
    ['हिंदी में लिखो', 'language'],
    ['शब्द जाँचो', 'check_words'],
    ['परीक्षा जमा करो', 'submit'],
    ['अगला प्रश्न।', 'next'],
  ];
  it.each(cases)('"%s" -> %s', (t, id) => expect(cmd(t)).toBe(id));
});

describe('parameterised commands and numbers', () => {
  it.each([
    ['go to question three', 3],
    ['go to question 3', 3],
    ['question 5', 5],
    ['question twelve', 12],
    ['go to question for', 4],
    ['prashn teen par jao', 3],
    ['sawal 3', 3],
    ['प्रश्न तीन पर जाओ', 3],
    ['प्रश्न ३ पर जाओ', 3],
    ['सवाल 2', 2],
  ])('"%s" -> question %i', (t, n) => {
    expect(cmd(t)).toBe('goto');
    expect(args(t)).toEqual({ n });
  });

  it('replace X with Y', () => {
    expect(args('replace blue with violet')).toEqual({ from: 'blue', to: 'violet' });
    expect(args('change scattering to Rayleigh scattering')).toEqual({ from: 'scattering', to: 'Rayleigh scattering' });
    expect(args('neela ki jagah laal likho')).toEqual({ from: 'neela', to: 'laal' });
    expect(args('नीला की जगह लाल लिखो')).toEqual({ from: 'नीला', to: 'लाल' });
  });

  it('mode and language arguments', () => {
    expect(args('ganit mode')).toEqual({ mode: 'maths' });
    expect(args('आरेख मोड')).toEqual({ mode: 'diagram' });
    expect(args('switch to hindi')).toEqual({ lang: 'hi' });
  });
});

describe('fuzzy matching', () => {
  it.each([
    ['delete lost word', 'delete_word'],
    ['delete last words', 'delete_word'],
    ['read my answers', 'read_answer'],
    ['next questions', 'next'],
    ['read last sentences', 'read_last'],
    ['how much time is left now', 'time_left'],
  ])('"%s" still means %s', (t, id) => expect(cmd(t)).toBe(id));
});

describe('near misses must NOT trigger commands', () => {
  it.each([
    'the next question is about light',
    'I will delete the last word later',
    'light scatters in the atmosphere and that is why we pause',
    'cause',
    'the help of chlorophyll',
    'undo the knot',
    'submitted',
    'submit the form to the office tomorrow morning',
    'clear',
    'clear answers are important in exams',
    'new paragraphs make text easier to read for everyone',
    'read',
    'question',
    'the time left in the race was short',
    'pause the',
    'maths',
    'नया',
    'next',
  ])('"%s" is content', (t) => {
    expect(run(t).type).toBe('content_text');
  });

  it('destructive commands never match fuzzily', () => {
    expect(cmd('submit exams')).toBe('content_text');
    expect(cmd('clear answers')).toBe('content_text');
  });

  it('"literally" writes a command as words', () => {
    const a = run('literally next question');
    expect(a.type).toBe('content_text');
    expect(a.type === 'content_text' && a.text).toBe('next question');
  });
});

describe('context: paused, confirmation, spelling, mode', () => {
  it('while paused only resume works', () => {
    expect(cmd('next question', { paused: true })).toBe('ignored');
    expect(cmd('the sky is blue', { paused: true })).toBe('ignored');
    expect(cmd('start listening', { paused: true })).toBe('resume');
    expect(cmd('सुनो', { paused: true })).toBe('resume');
    expect(cmd('suno', { paused: true })).toBe('resume');
  });

  it('submit needs "yes submit"', () => {
    expect(cmd('yes submit', { awaiting: 'submit' })).toBe('confirm_yes');
    expect(cmd('haan jama karo', { awaiting: 'submit' })).toBe('confirm_yes');
    expect(cmd('हाँ जमा करो', { awaiting: 'submit' })).toBe('confirm_yes');
    expect(cmd('yes', { awaiting: 'submit' })).toBe('ignored');
    expect(cmd('no', { awaiting: 'submit' })).toBe('confirm_no');
    expect(cmd('नहीं', { awaiting: 'submit' })).toBe('confirm_no');
    expect(cmd('the sky is blue', { awaiting: 'submit' })).toBe('ignored');
  });

  it('clear needs confirmation too', () => {
    expect(cmd('yes clear', { awaiting: 'clear' })).toBe('confirm_yes');
    expect(cmd('no', { awaiting: 'clear' })).toBe('confirm_no');
  });

  it('spelling mode reads letters', () => {
    const a = run('P H O T O', { spelling: true });
    expect(a.type === 'spell_letters' && a.letters).toBe('photo');
    const b = run('P for Pune A for Agra', { spelling: true });
    expect(b.type === 'spell_letters' && b.letters).toBe('pa');
    expect(cmd('end spell', { spelling: true })).toBe('end_spell');
  });

  it('maths-only commands only work in maths mode', () => {
    expect(cmd('next step', { mode: 'maths' })).toBe('next_step');
    // In a written answer a step is a line.
    expect(cmd('next step', { mode: 'text' })).toBe('new_line');
    expect(cmd('delete last term', { mode: 'maths' })).toBe('delete_term');
  });

  it('content goes to the current mode', () => {
    expect(run('x square plus one', { mode: 'maths' }).type).toBe('content_math');
    expect(run('the sky is blue').type).toBe('content_text');
  });

  it('explains every action', () => {
    const a = run('delete last sentence');
    expect(a.explanation).toBe('Heard "delete last sentence" → deleted the last sentence');
  });
});
