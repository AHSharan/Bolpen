import { describe, expect, it } from 'vitest';
import { interpret } from '../web/src/interpreter';
import { paperToText, parsePaper } from '../web/src/paper/parse';
import { questionToSpeech } from '../web/src/paper/speech';
import { spokenPaper } from '../web/src/paper/spoken';
import { isAnswered } from '../web/src/state/editor';
import type { Lang } from '@shared/paper';

const msq = { mode: 'text' as const, lang: 'en' as Lang, paused: false, awaiting: null, spelling: false, options: 4, multi: true };
/** What one utterance does on a multiple-select question: "set A,C", "add B", "remove A", "clear", or the action type. */
const act = (said: string, ctx = msq) => {
  const a = interpret(said, ctx);
  if (a.type === 'command' && a.id === 'choose_many') return `${a.args?.op} ${a.args?.options}`;
  if (a.type === 'command' && a.id === 'clear_choice') return 'clear';
  return a.type === 'command' ? a.id : a.type;
};

describe('multiple select', () => {
  it('reads [mode: msq] with its options, and writes it back', () => {
    const { paper, errors } = parsePaper('Q1 [2 marks] [lang: en] [mode: msq]: Which are noble gases?\noptions: A) helium | B) nitrogen | C) neon | D) oxygen');
    expect(errors).toEqual([]);
    expect(paper.questions[0].mode).toBe('msq');
    expect(paper.questions[0].options).toEqual(['helium', 'nitrogen', 'neon', 'oxygen']);
    expect(paperToText(paper)).toContain('[mode: msq]');
    expect(paperToText(paper)).toContain('options: A) helium | B) nitrogen | C) neon | D) oxygen');
    expect(parsePaper('Q1 [mode: msq]: No options').errors.join(' ')).toContain('multiple-select question needs');
  });

  it('ticks a set of options the ways students say it', () => {
    for (const [said, want] of [
      ['options A and C', 'set A,C'],
      ['option A and option C', 'set A,C'],
      ['A and C', 'set A,C'],
      ['A, C and D', 'set A,C,D'],
      ['the answers are B and D', 'set B,D'],
      ['C and A', 'set A,C'],
      ['options 1 and 3', 'set A,C'],
      ['options bee and see', 'set B,C'],
    ]) expect(act(said), said).toBe(want);
  });

  it('adds, removes and clears one option at a time', () => {
    for (const [said, want] of [
      ['add B', 'add B'],
      ['add option B', 'add B'],
      ['B too', 'add B'],
      ['also D', 'add D'],
      ['option B', 'add B'],
      ['B', 'add B'],
      ['remove A', 'remove A'],
      ['remove option A', 'remove A'],
      ['untick C', 'remove C'],
      ['take off D', 'remove D'],
      ['clear', 'clear'],
      ['clear my choices', 'clear'],
      ['clear my choice', 'clear'],
    ]) expect(act(said), said).toBe(want);
  });

  it('works in Hindi, Marathi, Telugu and Gujarati', () => {
    const say = (said: string, lang: Lang) => act(said, { ...msq, lang });
    // Hindi
    expect(say('विकल्प ए और सी', 'hi')).toBe('set A,C');
    expect(say('बी जोड़ो', 'hi')).toBe('add B');
    expect(say('ए हटाओ', 'hi')).toBe('remove A');
    expect(say('सब हटाओ', 'hi')).toBe('clear');
    // Marathi
    expect(say('पर्याय ए आणि सी', 'mr')).toBe('set A,C');
    expect(say('बी जोडा', 'mr')).toBe('add B');
    expect(say('ए काढा', 'mr')).toBe('remove A');
    expect(say('निवड पुसा', 'mr')).toBe('clear');
    // Telugu
    expect(say('ఎంపిక ఏ మరియు సీ', 'te')).toBe('set A,C');
    expect(say('బీ జోడించు', 'te')).toBe('add B');
    expect(say('ఏ తీసివేయి', 'te')).toBe('remove A');
    expect(say('అన్నీ తీసివేయి', 'te')).toBe('clear');
    // Gujarati
    expect(say('વિકલ્પ એ અને સી', 'gu')).toBe('set A,C');
    expect(say('બી ઉમેરો', 'gu')).toBe('add B');
    expect(say('એ કાઢો', 'gu')).toBe('remove A');
    expect(say('પસંદગી સાફ કરો', 'gu')).toBe('clear');
  });

  it('never ticks by mistake', () => {
    // Working said on the question is rough work.
    expect(act('helium is a noble gas full stop')).toBe('content_text');
    expect(act('the answer is 4')).toBe('content_text');
    // A sound-alike without "option" is a word, not a letter.
    expect(act('see')).toBe('content_text');
    // Beyond the options: nothing changes, and a hint says why.
    const e = interpret('options A and F', msq);
    expect(e.type).toBe('ignored');
    expect(e.explanation).toContain('only options A to D');
    // Commands still work.
    expect(act('next question')).toBe('next');
    // Not a multiple-select question: "A and C" is just words.
    expect(act('A and C', { ...msq, options: 0, multi: false })).toBe('content_text');
  });

  it('counts as answered once something is ticked', () => {
    expect(isAnswered({ questionId: 'Q1', blocks: [], choices: ['A', 'C'] })).toBe(true);
    expect(isAnswered({ questionId: 'Q1', blocks: [], choices: [] })).toBe(false);
  });

  it('says that more than one option can be right when the question is read aloud', () => {
    const { paper } = parsePaper('Q1 [mode: msq]: Which are noble gases?\noptions: helium | nitrogen');
    expect(questionToSpeech(paper.questions[0])).toBe('Question 1, 1 mark. Which are noble gases? One or more options can be right. Option A: helium. Option B: nitrogen.');
    const hi = parsePaper('Q1 [lang: hi] [mode: msq]: कौन सी उत्कृष्ट गैसें हैं?\noptions: हीलियम | नाइट्रोजन').paper.questions[0];
    expect(questionToSpeech(hi)).toContain('एक या अधिक विकल्प सही हो सकते हैं।');
  });

  it('a teacher can say a multiple-select question', () => {
    const r = spokenPaper('Question 1, 2 marks, multiple select. Which are noble gases? Option A, helium. Option B, nitrogen. Option C, neon.');
    expect(r.questions[0].mode).toBe('msq');
    expect(r.source).toContain('[mode: msq]');
    expect(r.source).toContain('options: A) Helium | B) Nitrogen | C) Neon');
  });
});
