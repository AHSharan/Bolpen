import { describe, expect, it } from 'vitest';
import { asciiDigits, INDIC, LANGS, speechLangFor } from '../shared/langs';
import { interpret } from '../web/src/interpreter';
import { formatSpoken } from '../web/src/interpreter/text';
import type { Ctx } from '../web/src/interpreter/types';
import { parsePaper } from '../web/src/paper/parse';
import { SAMPLE_PAPERS } from '../web/src/paper/sample';

// Gujarati, as Marathi and Telugu: papers, punctuation said aloud, and commands said in Gujarati
// or in English (which Chrome writes in Gujarati script).

const ctx = (lang: string, extra: Partial<Ctx> = {}) => ({ mode: 'text', lang, paused: false, awaiting: null, spelling: false, ...extra }) as unknown as Ctx;
const cmd = (said: string, lang = 'gu', extra: Partial<Ctx> = {}) => {
  const a = interpret(said, ctx(lang, extra));
  return a.type === 'command' ? { id: a.id, args: a.args } : null;
};
const write = (said: string) => formatSpoken(said, 'gu', { capitalizeFirst: true }).text;

describe('the language', () => {
  it('is in the table with its script, voice language and full stop', () => {
    expect(LANGS.gu).toMatchObject({ name: 'Gujarati', native: 'ગુજરાતી', bcp47: 'gu-IN', fullStop: '.' });
    expect(LANGS.gu.script.test('પ્રશ્ન')).toBe(true);
    expect(LANGS.gu.script.test('प्रश्न')).toBe(false);
    expect(INDIC.test('જવાબ')).toBe(true);
  });

  it('Gujarati digits count as numbers', () => {
    expect(asciiDigits('૦૧૨૩૪૫૬૭૮૯')).toBe('0123456789');
  });

  it('reads text aloud in Gujarati only when it is in Gujarati script', () => {
    expect(speechLangFor('પ્રશ્ન વાંચો', 'gu')).toBe('gu');
    expect(speechLangFor('Read the question', 'gu')).toBe('en');
  });
});

describe('papers', () => {
  it('reads [lang: gu], and names it on a wrong tag', () => {
    const p = parsePaper('title: t\nQ1 [2 marks] [lang: gu] [mode: text]: પ્રશ્ન');
    expect(p.errors).toEqual([]);
    expect(p.paper.questions[0].lang).toBe('gu');
    expect(parsePaper('title: t\nQ1 [2 marks] [lang: xx]: q').errors[0]).toContain('en, hi, mr, te, gu');
  });

  it('the Gujarati sample paper has six questions in Gujarati, the third a multiple-choice question on water', () => {
    const sample = SAMPLE_PAPERS.find((p) => p.id === 'gu')!;
    const { paper, errors } = parsePaper(sample.text);
    expect(errors).toEqual([]);
    expect(paper.questions).toHaveLength(6);
    expect(paper.questions.every((q) => q.lang === 'gu' && LANGS.gu.script.test(q.text))).toBe(true);
    expect(paper.questions[2].mode).toBe('mcq');
    expect(paper.questions[2].options).toContain('H₂O');
  });
});

describe('punctuation said aloud', () => {
  it('full stop, in Gujarati or as Chrome writes the English', () => {
    expect(write('આકાશ વાદળી દેખાય છે પૂર્ણવિરામ')).toBe('આકાશ વાદળી દેખાય છે.');
    expect(write('આકાશ વાદળી દેખાય છે પૂર્ણ વિરામ')).toBe('આકાશ વાદળી દેખાય છે.');
    expect(write('આકાશ વાદળી દેખાય છે ફુલ સ્ટોપ')).toBe('આકાશ વાદળી દેખાય છે.');
    expect(write('આકાશ વાદળી દેખાય છે ફુલ સ્ટૉપ')).toBe('આકાશ વાદળી દેખાય છે.');
  });

  it('comma, question mark and exclamation mark', () => {
    expect(write('પાણી અલ્પવિરામ હવા કોમા પ્રકાશ')).toBe('પાણી, હવા, પ્રકાશ');
    expect(write('આકાશ વાદળી કેમ છે પ્રશ્નાર્થ ચિહ્ન')).toBe('આકાશ વાદળી કેમ છે?');
    expect(write('આકાશ વાદળી કેમ છે ક્વેશ્ચન માર્ક')).toBe('આકાશ વાદળી કેમ છે?');
    expect(write('કેટલું સુંદર ઉદ્ગાર ચિહ્ન')).toBe('કેટલું સુંદર!');
  });

  it('every word of the answer is kept as said', () => {
    const said = 'વનસ્પતિ સૂર્યપ્રકાશની મદદથી પોતાનો ખોરાક બનાવે છે';
    expect(write(said)).toBe(said);
  });
});

describe('commands in Gujarati', () => {
  it.each([
    ['પછીનો પ્રશ્ન', 'next'],
    ['આગળનો પ્રશ્ન', 'next'],
    ['પાછલો પ્રશ્ન', 'prev'],
    ['પ્રશ્ન વાંચો', 'read_question'],
    ['મારો જવાબ વાંચો', 'read_answer'],
    ['પાછું કરો', 'undo'],
    ['છેલ્લું વાક્ય કાઢો', 'delete_sentence'],
    ['નવો ફકરો', 'new_paragraph'],
    ['નવી લીટી', 'new_line'],
    ['કેટલો સમય બાકી છે', 'time_left'],
    ['સાંભળવાનું બંધ કરો', 'pause'],
    ['મદદ', 'help'],
    ['સબમિટ કરો', 'submit'],
    // English commands as Chrome writes them while listening in Gujarati.
    ['નેક્સ્ટ ક્વેશ્ચન', 'next'],
    ['પ્રીવિયસ ક્વેશ્ચન', 'prev'],
    ['અન્ડુ', 'undo'],
    ['રીડ માય આન્સર', 'read_answer'],
    ['સબમિટ એક્ઝામ', 'submit'],
  ])('%s → %s', (said, id) => expect(cmd(said)?.id).toBe(id));

  it('go to a question by number: Gujarati words, digits, Gujarati digits, ordinals', () => {
    expect(cmd('પ્રશ્ન ત્રણ')).toEqual({ id: 'goto', args: { n: 3 } });
    expect(cmd('પ્રશ્ન 4 પર જાઓ')).toEqual({ id: 'goto', args: { n: 4 } });
    expect(cmd('પ્રશ્ન ૫')).toEqual({ id: 'goto', args: { n: 5 } });
    expect(cmd('પ્રશ્ન નંબર બે')).toEqual({ id: 'goto', args: { n: 2 } });
    expect(cmd('ક્વેશ્ચન નંબર ટુ')).toEqual({ id: 'goto', args: { n: 2 } });
    expect(cmd('ત્રીજો પ્રશ્ન')).toEqual({ id: 'goto', args: { n: 3 } });
  });

  it.each([
    ['એક', 1],
    ['બે', 2],
    ['ત્રણ', 3],
    ['ચાર', 4],
    ['પાંચ', 5],
    ['છ', 6],
    ['સાત', 7],
    ['આઠ', 8],
    ['નવ', 9],
    ['દસ', 10],
  ])('Gujarati number %s is %i', (word, n) => expect(cmd(`પ્રશ્ન ${word}`)).toEqual({ id: 'goto', args: { n } }));

  it('dictation is written, not taken as a command', () => {
    for (const said of [
      'વનસ્પતિ સૂર્યપ્રકાશની મદદથી પોતાનો ખોરાક બનાવે છે',
      'હરિતદ્રવ્ય પ્રકાશનું શોષણ કરે છે',
      'પાણી ઊંચા તાપમાને ઉકળે છે',
      'ન્યૂટનનો પ્રથમ નિયમ જડત્વનો નિયમ છે',
      'એક બે ત્રણ વૃક્ષો વાવો',
      'વનસ્પતિ સૂર્યપ્રકાશ અલ્પવિરામ પાણીની મદદથી ખોરાક બનાવે છે પૂર્ણવિરામ',
    ])
      expect(cmd(said)).toBeNull();
  });

  it('a near miss of a Gujarati command is written, never run', () => {
    // "my answer is", "write the last sentence", "how much time does it take"
    for (const said of ['મારો જવાબ છે', 'છેલ્લું વાક્ય લખો', 'કેટલો સમય લાગે છે']) expect(cmd(said)).toBeNull();
  });
});

describe('confirmations', () => {
  it('yes and no in Gujarati', () => {
    expect(cmd('હા સબમિટ કરો', 'gu', { awaiting: 'submit' })?.id).toBe('confirm_yes');
    expect(cmd('હા', 'gu', { awaiting: 'clear' })?.id).toBe('confirm_yes');
    expect(cmd('ના', 'gu', { awaiting: 'submit' })?.id).toBe('confirm_no');
    expect(cmd('નહીં', 'gu', { awaiting: 'clear' })?.id).toBe('confirm_no');
    expect(cmd('કેન્સલ', 'gu', { awaiting: 'submit' })?.id).toBe('confirm_no');
  });
});

describe('switching language', () => {
  it.each([
    ['switch to gujarati', 'gu', 'en'],
    ['ગુજરાતીમાં લખો', 'gu', 'en'],
    ['ગુજરાતી માં લખો', 'gu', 'hi'],
    ['गुजराती में लिखो', 'gu', 'hi'],
    ['સ્વિચ ટુ ગુજરાતી', 'gu', 'gu'],
    ['સ્વિચ ટુ ઇંગ્લિશ', 'en', 'gu'],
    ['અંગ્રેજીમાં લખો', 'en', 'gu'],
  ])('%s → %s', (said, lang, from) => expect(cmd(said, from)).toEqual({ id: 'language', args: { lang } }));
});

describe('multiple choice in Gujarati', () => {
  const mcq = (said: string) => {
    const a = interpret(said, ctx('gu', { options: 4 }));
    return a.type === 'command' && a.id === 'choose' ? a.args?.option : null;
  };
  it.each([
    ['ઓપ્શન એ', 'A'],
    ['ઓપ્શન બી', 'B'],
    ['ઑપ્શન સી', 'C'],
    ['વિકલ્પ ડી', 'D'],
    ['વિકલ્પ બી છે', 'B'],
    ['વિકલ્પ 2', 'B'],
    ['વિકલ્પ ૩', 'C'],
  ])('%s → %s', (said, letter) => expect(mcq(said)).toBe(letter));
});
