import path from 'node:path';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import { asciiDigits, INDIC, LANGS, speechLangFor } from '../shared/langs';
import { interpret } from '../web/src/interpreter';
import { spokenNumber } from '../web/src/interpreter/nat';
import { formatSpoken } from '../web/src/interpreter/text';
import type { Ctx } from '../web/src/interpreter/types';
import { parsePaper } from '../web/src/paper/parse';
import { SAMPLE_PAPERS } from '../web/src/paper/sample';
import { questionToSpeech } from '../web/src/paper/speech';
import { spokenPaper } from '../web/src/paper/spoken';
import { sentenceIds } from '../web/src/speech/piper-core';
import { defaultPiperVoice } from '../web/src/speech/piper-voices';
import { sayable } from '../web/src/speech/reading';
import { QUESTION_WORDS } from '../web/src/speech/reading-words';
import { countsToSpeech } from '../web/src/state/palette';

// Kannada, as Marathi, Telugu and Gujarati: papers, punctuation said aloud, commands said in
// Kannada or in English (which Chrome writes in Kannada script), numbers, and reading aloud.

const ctx = (extra: Partial<Ctx> = {}, lang = 'kn') => ({ mode: 'text', lang, paused: false, awaiting: null, spelling: false, ...extra }) as unknown as Ctx;
const cmd = (said: string, extra: Partial<Ctx> = {}, lang = 'kn') => {
  const a = interpret(said, ctx(extra, lang));
  return a.type === 'command' ? { id: a.id, args: a.args } : null;
};
const write = (said: string) => formatSpoken(said, 'kn', { capitalizeFirst: true }).text;
const sample = SAMPLE_PAPERS.find((p) => p.id === 'kn')!;
const paper = parsePaper(sample.text);

describe('the language', () => {
  it('is in the table with its script, voice language and full stop', () => {
    expect(LANGS.kn).toMatchObject({ name: 'Kannada', native: 'ಕನ್ನಡ', bcp47: 'kn-IN', fullStop: '.' });
    expect(LANGS.kn.script.test('ಪ್ರಶ್ನೆ')).toBe(true);
    expect(LANGS.kn.script.test('ప్రశ్న')).toBe(false);
    expect(INDIC.test('ಉತ್ತರ')).toBe(true);
  });

  it('Kannada digits count as numbers', () => {
    expect(asciiDigits('೦೧೨೩೪೫೬೭೮೯')).toBe('0123456789');
  });

  it('reads text aloud in Kannada only when it is in Kannada script', () => {
    expect(speechLangFor('ಪ್ರಶ್ನೆ ಓದು', 'kn')).toBe('kn');
    expect(speechLangFor('Read the question', 'kn')).toBe('en');
  });

  it('has a Piper voice, downloaded the first time a Kannada question is read', () => {
    expect(defaultPiperVoice('kn')).toMatchObject({ id: 'kn_IN-google-medium', dir: 'kn/kn_IN/google/medium', name: 'Kannada voice' });
  });

  it('the voice engine bundled with Bolpen turns Kannada into sounds, one sentence at a time', async () => {
    // The real espeak-ng phonemizer: without its Kannada rules the voice would have nothing to say.
    const require = createRequire(import.meta.url);
    const build = path.dirname(require.resolve('@diffusionstudio/piper-wasm/build/piper_phonemize.js'));
    let printed = '';
    const create = require(path.join(build, 'piper_phonemize.js'));
    const p = await create({ print: (l: string) => (printed = l), printErr: () => {}, locateFile: (f: string) => path.join(build, f) });
    p.callMain(['-l', 'kn', '--input', JSON.stringify([{ text: 'ಪ್ರಶ್ನೆ ಒಂದು. ನೀರಿನ ರಾಸಾಯನಿಕ ಸೂತ್ರ ಯಾವುದು?' }]), '--espeak_data', '/espeak-ng-data']);
    const out = JSON.parse(printed) as { phoneme_ids: number[]; phonemes: string[] };
    expect(out.phonemes.join('')).toContain('ɕne');
    const config = { audio: { sample_rate: 22050 }, espeak: { voice: 'kn' }, inference: { noise_scale: 0.5, length_scale: 1, noise_w: 0.333 }, phoneme_id_map: { _: [0], '^': [1], $: [2] }, num_speakers: 45 };
    expect(sentenceIds(out.phoneme_ids, config)).toHaveLength(2);
  });
});

describe('papers', () => {
  it('reads [lang: kn], and names it on a wrong tag', () => {
    const p = parsePaper('title: t\nQ1 [2 marks] [lang: kn] [mode: text]: ಪ್ರಶ್ನೆ');
    expect(p.errors).toEqual([]);
    expect(p.paper.questions[0].lang).toBe('kn');
    expect(parsePaper('title: t\nQ1 [2 marks] [lang: xx]: q').errors[0]).toContain('en, hi, mr, te, gu, kn');
  });

  it('the Kannada sample paper is Class X science and maths, six questions in Kannada', () => {
    expect(paper.errors).toEqual([]);
    expect(paper.paper.title).toContain('ಹತ್ತನೇ ತರಗತಿ ವಿಜ್ಞಾನ ಮತ್ತು ಗಣಿತ');
    expect(paper.paper.questions).toHaveLength(6);
    expect(paper.paper.questions.every((q) => q.lang === 'kn' && LANGS.kn.script.test(q.text))).toBe(true);
    expect(paper.paper.questions.map((q) => q.mode)).toEqual(['text', 'text', 'mcq', 'maths', 'maths', 'mcq']);
    expect(paper.paper.questions[2].options).toContain('H₂O');
  });

  it('a spoken paper in Kannada is known by what is said or by its script', () => {
    const brief = (said: string) => spokenPaper(said).questions.map((q) => `${q.marks}|${q.lang}|${q.text}`);
    expect(brief('Question 1, 2 marks. ದ್ಯುತಿಸಂಶ್ಲೇಷಣೆ ಎಂದರೇನು?')).toEqual(['2|kn|ದ್ಯುತಿಸಂಶ್ಲೇಷಣೆ ಎಂದರೇನು?']);
    expect(brief('Question 1, 2 marks, in Kannada. ಬೆಳಕು ಎಂದರೇನು?')).toEqual(['2|kn|ಬೆಳಕು ಎಂದರೇನು?']);
  });
});

describe('reading aloud in Kannada', () => {
  const say = (n: number) => sayable(questionToSpeech(paper.paper.questions[n - 1]), 'kn');

  it('says the question number and marks in Kannada', () => {
    expect(QUESTION_WORDS.kn.question(3, 2)).toBe('ಪ್ರಶ್ನೆ 3, 2 ಅಂಕಗಳು.');
    expect(QUESTION_WORDS.kn.question(1, 1)).toBe('ಪ್ರಶ್ನೆ 1, 1 ಅಂಕ.');
    expect(say(1)).toContain('ಪ್ರಶ್ನೆ 1, 2 ಅಂಕಗಳು.');
  });

  it('reads the maths as a Karnataka classroom says it', () => {
    expect(say(4)).toContain('ಎಕ್ಸ್ ವರ್ಗ ಮೈನಸ್ 5 ಎಕ್ಸ್ ಪ್ಲಸ್ 6 ಸಮ 0');
    expect(say(5)).toContain('12 ವೋಲ್ಟ್');
    expect(say(5)).toContain('4 ಓಮ್');
    expect(say(6)).toContain('ಸೈನ್ 30 ಡಿಗ್ರಿ');
    expect(say(6)).toContain('ವರ್ಗಮೂಲ 3 ಬೈ 2');
    expect(say(3)).toContain('ಎಚ್ 2 ಓ');
  });

  it('units, prefixes, fractions and a blank', () => {
    expect(sayable('5 mA', 'kn')).toBe('5 ಮಿಲ್ಲಿ ಆಂಪಿಯರ್');
    expect(sayable('3 × 10⁸ m/s', 'kn')).toBe('3 ಗುಣಿಸು 10 ಘಾತ 8 ಮೀಟರ್ ಪ್ರತಿ ಸೆಕೆಂಡ್');
    expect(sayable('ನೀರಿನ ಸೂತ್ರ ______ ಆಗಿದೆ.', 'kn')).toBe('ನೀರಿನ ಸೂತ್ರ ಖಾಲಿ ಜಾಗ ಆಗಿದೆ.');
  });

  it('says the question palette counts in Kannada', () => {
    const said = countsToSpeech({ answered: 3, not_answered: 1, not_visited: 2, marked: 0, answered_marked: 1 }, 'kn');
    expect(said).toContain('ಉತ್ತರಿಸಿದವು: 3.');
    expect(said).toContain('ಉತ್ತರಿಸದವು: 1.');
  });
});

describe('punctuation said aloud', () => {
  it('full stop, in Kannada or as Chrome writes the English', () => {
    expect(write('ಆಕಾಶ ನೀಲಿಯಾಗಿ ಕಾಣುತ್ತದೆ ಪೂರ್ಣ ವಿರಾಮ')).toBe('ಆಕಾಶ ನೀಲಿಯಾಗಿ ಕಾಣುತ್ತದೆ.');
    expect(write('ಆಕಾಶ ನೀಲಿಯಾಗಿ ಕಾಣುತ್ತದೆ ಪೂರ್ಣವಿರಾಮ')).toBe('ಆಕಾಶ ನೀಲಿಯಾಗಿ ಕಾಣುತ್ತದೆ.');
    expect(write('ಆಕಾಶ ನೀಲಿಯಾಗಿ ಕಾಣುತ್ತದೆ ಫುಲ್ ಸ್ಟಾಪ್')).toBe('ಆಕಾಶ ನೀಲಿಯಾಗಿ ಕಾಣುತ್ತದೆ.');
  });

  it('comma, question mark and exclamation mark', () => {
    expect(write('ನೀರು ಅಲ್ಪ ವಿರಾಮ ಗಾಳಿ ಕಾಮಾ ಬೆಳಕು')).toBe('ನೀರು, ಗಾಳಿ, ಬೆಳಕು');
    expect(write('ಆಕಾಶ ನೀಲಿ ಏಕೆ ಪ್ರಶ್ನಾರ್ಥಕ ಚಿಹ್ನೆ')).toBe('ಆಕಾಶ ನೀಲಿ ಏಕೆ?');
    expect(write('ಆಕಾಶ ನೀಲಿ ಏಕೆ ಕ್ವೆಶ್ಚನ್ ಮಾರ್ಕ್')).toBe('ಆಕಾಶ ನೀಲಿ ಏಕೆ?');
    expect(write('ಎಷ್ಟು ಸುಂದರ ಆಶ್ಚರ್ಯಸೂಚಕ ಚಿಹ್ನೆ')).toBe('ಎಷ್ಟು ಸುಂದರ!');
  });

  it('every word of the answer is kept as said', () => {
    const said = 'ಸಸ್ಯಗಳು ಸೂರ್ಯನ ಬೆಳಕಿನ ಸಹಾಯದಿಂದ ತಮ್ಮ ಆಹಾರವನ್ನು ತಯಾರಿಸುತ್ತವೆ';
    expect(write(said)).toBe(said);
  });

  it('new line and new paragraph in the middle of an answer', () => {
    const kinds = (said: string) => {
      const a = interpret(said, ctx());
      return (a.type === 'sequence' ? a.actions : [a]).map((x) => (x.type === 'command' ? x.id : x.type === 'content_text' ? x.text : x.type));
    };
    expect(kinds('ನೀರು ಅಗತ್ಯ ಹೊಸ ಸಾಲು ಗಾಳಿ ಕೂಡ ಅಗತ್ಯ')).toEqual(['ನೀರು ಅಗತ್ಯ', 'new_line', 'ಗಾಳಿ ಕೂಡ ಅಗತ್ಯ']);
    expect(kinds('ನೀರು ಅಗತ್ಯ ಹೊಸ ಪ್ಯಾರಾ ಗಾಳಿ ಕೂಡ ಅಗತ್ಯ')).toEqual(['ನೀರು ಅಗತ್ಯ', 'new_paragraph', 'ಗಾಳಿ ಕೂಡ ಅಗತ್ಯ']);
    expect(kinds('ಮೊದಲನೇ ಅಂಶ ಸಸ್ಯಗಳಿಗೆ ಬೆಳಕು ಬೇಕು')).toEqual(['new_point', 'ಸಸ್ಯಗಳಿಗೆ ಬೆಳಕು ಬೇಕು']);
  });
});

describe('commands in Kannada', () => {
  it.each([
    ['ಮುಂದಿನ ಪ್ರಶ್ನೆ', 'next'],
    ['ಮುಂದಿನ ಪ್ರಶ್ನೆಗೆ ಹೋಗಿ', 'next'],
    ['ಹಿಂದಿನ ಪ್ರಶ್ನೆ', 'prev'],
    ['ಪ್ರಶ್ನೆ ಓದು', 'read_question'],
    ['ಪ್ರಶ್ನೆಯನ್ನು ಓದಿ', 'read_question'],
    ['ನನ್ನ ಉತ್ತರ ಓದು', 'read_answer'],
    ['ರದ್ದು ಮಾಡು', 'undo'],
    ['ಕೊನೆಯ ವಾಕ್ಯ ಅಳಿಸು', 'delete_sentence'],
    ['ಹೊಸ ಸಾಲು', 'new_line'],
    ['ಹೊಸ ಪ್ಯಾರಾ', 'new_paragraph'],
    ['ಎಷ್ಟು ಸಮಯ ಉಳಿದಿದೆ', 'time_left'],
    ['ಕೇಳುವುದನ್ನು ನಿಲ್ಲಿಸು', 'pause'],
    ['ಸಹಾಯ', 'help'],
    ['ಉತ್ತರಗಳನ್ನು ಪರಿಶೀಲಿಸು', 'review'],
    ['ಪರೀಕ್ಷೆ ಸಲ್ಲಿಸು', 'submit'],
    ['ಉಳಿಸಿ ಮತ್ತು ಮುಂದೆ', 'save_next'],
    ['ಪರಿಶೀಲನೆಗೆ ಗುರುತಿಸು', 'mark_next'],
    ['ಉತ್ತರ ಅಳಿಸು', 'clear_response'],
    ['ಎಷ್ಟು ಪ್ರಶ್ನೆಗಳು ಉಳಿದಿವೆ', 'status_counts'],
    // English commands as Chrome writes them while listening in Kannada.
    ['ನೆಕ್ಸ್ಟ್ ಕ್ವೆಶ್ಚನ್', 'next'],
    ['ಪ್ರೀವಿಯಸ್ ಕ್ವೆಶ್ಚನ್', 'prev'],
    ['ಅನ್ಡು', 'undo'],
    ['ರೀಡ್ ಮೈ ಆನ್ಸರ್', 'read_answer'],
    ['ಸಬ್ಮಿಟ್ ಎಕ್ಸಾಮ್', 'submit'],
    ['ಸೇವ್ ಅಂಡ್ ನೆಕ್ಸ್ಟ್', 'save_next'],
    ['ಮಾರ್ಕ್ ಫಾರ್ ರಿವ್ಯೂ', 'mark_next'],
    ['ಕ್ಲಿಯರ್ ರೆಸ್ಪಾನ್ಸ್', 'clear_response'],
  ])('%s → %s', (said, id) => expect(cmd(said)?.id).toBe(id));

  it('resumes listening when paused, in Kannada', () => {
    expect(cmd('ಮತ್ತೆ ಕೇಳು', { paused: true })?.id).toBe('resume');
    expect(interpret('ಮುಂದಿನ ಪ್ರಶ್ನೆ', ctx({ paused: true })).type).toBe('ignored');
  });

  it('go to a question by number: Kannada words, digits, Kannada digits, ordinals', () => {
    expect(cmd('ಪ್ರಶ್ನೆ ಮೂರು')).toEqual({ id: 'goto', args: { n: 3 } });
    expect(cmd('ಪ್ರಶ್ನೆ 4')).toEqual({ id: 'goto', args: { n: 4 } });
    expect(cmd('ಪ್ರಶ್ನೆ 4 ಕ್ಕೆ ಹೋಗು')).toEqual({ id: 'goto', args: { n: 4 } });
    expect(cmd('ಪ್ರಶ್ನೆ 4ಕ್ಕೆ ಹೋಗಿ')).toEqual({ id: 'goto', args: { n: 4 } });
    expect(cmd('ಪ್ರಶ್ನೆ ೫')).toEqual({ id: 'goto', args: { n: 5 } });
    expect(cmd('ಪ್ರಶ್ನೆ ಸಂಖ್ಯೆ ಎರಡು')).toEqual({ id: 'goto', args: { n: 2 } });
    expect(cmd('ಪ್ರಶ್ನೆ ನಂಬರ್ ಆರು')).toEqual({ id: 'goto', args: { n: 6 } });
    expect(cmd('ಕ್ವೆಶ್ಚನ್ ನಂಬರ್ ಟೂ')).toEqual({ id: 'goto', args: { n: 2 } });
    expect(cmd('ಮೂರನೇ ಪ್ರಶ್ನೆ')).toEqual({ id: 'goto', args: { n: 3 } });
    expect(cmd('ಮೊದಲನೇ ಪ್ರಶ್ನೆಗೆ ಹೋಗು')).toEqual({ id: 'goto', args: { n: 1 } });
    expect(cmd('ಐದನೇ ಪ್ರಶ್ನೆಗೆ ಹೋಗಿ')).toEqual({ id: 'goto', args: { n: 5 } });
  });

  it.each([
    ['ಒಂದು', 1],
    ['ಎರಡು', 2],
    ['ಮೂರು', 3],
    ['ನಾಲ್ಕು', 4],
    ['ಐದು', 5],
    ['ಆರು', 6],
    ['ಏಳು', 7],
    ['ಎಂಟು', 8],
    ['ಒಂಬತ್ತು', 9],
    ['ಹತ್ತು', 10],
    ['ಹನ್ನೆರಡು', 12],
    ['ಇಪ್ಪತ್ತೈದು', 25],
  ])('Kannada number %s is %i', (word, n) => expect(cmd(`ಪ್ರಶ್ನೆ ${word}`)).toEqual({ id: 'goto', args: { n } }));

  it('dictation is written, not taken as a command', () => {
    for (const said of [
      'ಸಸ್ಯಗಳು ಸೂರ್ಯನ ಬೆಳಕಿನ ಸಹಾಯದಿಂದ ತಮ್ಮ ಆಹಾರವನ್ನು ತಯಾರಿಸುತ್ತವೆ',
      'ಪತ್ರಹರಿತ್ತು ಬೆಳಕನ್ನು ಹೀರಿಕೊಳ್ಳುತ್ತದೆ',
      'ನೀರು ನೂರು ಡಿಗ್ರಿ ಸೆಲ್ಸಿಯಸ್‌ನಲ್ಲಿ ಕುದಿಯುತ್ತದೆ',
      'ಒಂದು ಎರಡು ಮೂರು ಮರಗಳನ್ನು ನೆಡಿ',
      'ಬೆಳಕಿನ ಚದುರುವಿಕೆಯಿಂದ ಆಕಾಶ ನೀಲಿಯಾಗಿ ಕಾಣುತ್ತದೆ ಪೂರ್ಣ ವಿರಾಮ',
    ])
      expect(cmd(said), said).toBeNull();
  });

  it('a near miss of a Kannada command is written, never run', () => {
    // "my answer is this", "write the last sentence", "how much time does it take", "the next question is hard"
    for (const said of ['ನನ್ನ ಉತ್ತರ ಇದು', 'ಕೊನೆಯ ವಾಕ್ಯ ಬರೆ', 'ಎಷ್ಟು ಸಮಯ ಬೇಕು', 'ಮುಂದಿನ ಪ್ರಶ್ನೆ ಕಷ್ಟ']) {
      expect(cmd(said), said).toBeNull();
      expect(interpret(said, ctx()).type, said).toBe('content_text');
    }
  });
});

describe('confirmations', () => {
  it('yes and no in Kannada', () => {
    expect(cmd('ಹೌದು ಸಲ್ಲಿಸು', { awaiting: 'submit' })?.id).toBe('confirm_yes');
    expect(cmd('ಹೌದು ಸಬ್ಮಿಟ್', { awaiting: 'submit' })?.id).toBe('confirm_yes');
    expect(cmd('ಹೌದು', { awaiting: 'clear' })?.id).toBe('confirm_yes');
    expect(cmd('ಬೇಡ', { awaiting: 'submit' })?.id).toBe('confirm_no');
    expect(cmd('ಇಲ್ಲ', { awaiting: 'clear' })?.id).toBe('confirm_no');
    expect(cmd('ಕ್ಯಾನ್ಸಲ್', { awaiting: 'submit' })?.id).toBe('confirm_no');
    // "yes" alone never submits an exam.
    expect(cmd('ಹೌದು', { awaiting: 'submit' })).toBeNull();
  });
});

describe('switching language', () => {
  it.each([
    ['switch to kannada', 'kn', 'en'],
    ['ಕನ್ನಡದಲ್ಲಿ ಬರೆ', 'kn', 'en'],
    ['ಕನ್ನಡದಲ್ಲಿ ಬರೆಯಿರಿ', 'kn', 'hi'],
    ['कन्नड़ में लिखो', 'kn', 'hi'],
    ['ಸ್ವಿಚ್ ಟು ಕನ್ನಡ', 'kn', 'kn'],
    ['ಸ್ವಿಚ್ ಟು ಇಂಗ್ಲಿಷ್', 'en', 'kn'],
    ['ಇಂಗ್ಲಿಷ್‌ನಲ್ಲಿ ಬರೆ', 'en', 'kn'],
    ['ಇಂಗ್ಲಿಷ್ ನಲ್ಲಿ ಬರೆ', 'en', 'kn'],
  ])('%s → %s', (said, lang, from) => expect(cmd(said, {}, from)).toEqual({ id: 'language', args: { lang } }));
});

describe('multiple choice and multiple select in Kannada', () => {
  const mcq = (said: string) => {
    const a = interpret(said, ctx({ options: 4 }));
    return a.type === 'command' && a.id === 'choose' ? a.args?.option : null;
  };
  it.each([
    ['ಆಪ್ಷನ್ ಎ', 'A'],
    ['ಆಪ್ಷನ್ ಬಿ', 'B'],
    ['ಆಯ್ಕೆ ಸಿ', 'C'],
    ['ಆಯ್ಕೆ ಡಿ', 'D'],
    ['ಆಯ್ಕೆ ಬಿ ಸರಿ', 'B'],
    ['ಉತ್ತರ ಸಿ', 'C'],
    ['ಆಯ್ಕೆ 2', 'B'],
    ['ಆಯ್ಕೆ ೩', 'C'],
    ['ಬಿ', 'B'],
    ['ಮೊದಲನೇ ಆಯ್ಕೆ', 'A'],
    ['ಎರಡನೇ ಆಯ್ಕೆ', 'B'],
    ['ನಾಲ್ಕನೆಯ ಆಯ್ಕೆ', 'D'],
  ])('%s → %s', (said, letter) => expect(mcq(said)).toBe(letter));

  it('a number after "answer" is working, not an option', () => {
    expect(mcq('ಉತ್ತರ 4')).toBeNull();
  });

  it('multiple select: exactly these, as well, untick, clear', () => {
    const multi = (said: string) => {
      const a = interpret(said, ctx({ options: 4, multi: true }));
      return a.type === 'command' && a.id === 'choose_many' ? `${a.args?.op} ${a.args?.options}` : a.type === 'command' && a.id === 'clear_choice' ? 'clear' : a.type;
    };
    expect(multi('ಆಯ್ಕೆ ಎ ಮತ್ತು ಸಿ')).toBe('set A,C');
    expect(multi('ಆಪ್ಷನ್ಸ್ ಎ ಅಂಡ್ ಸಿ')).toBe('set A,C');
    expect(multi('ಬಿ ಮತ್ತು ಡಿ ಸರಿ')).toBe('set B,D');
    expect(multi('ಬಿ ಸೇರಿಸು')).toBe('add B');
    expect(multi('ಎ ತೆಗೆ')).toBe('remove A');
    expect(multi('ಎಲ್ಲಾ ತೆಗೆ')).toBe('clear');
  });
});

describe('numbers in Kannada, for a numerical answer', () => {
  it.each([
    ['ಎರಡು ಪಾಯಿಂಟ್ ಐದು', '2.5'],
    ['ಮೈನಸ್ ಮೂರು', '-3'],
    ['ಸೊನ್ನೆ ಪಾಯಿಂಟ್ ಸೊನ್ನೆ ಐದು', '0.05'],
    ['ಹದಿನೈದು', '15'],
    ['ಇಪ್ಪತ್ತೈದು', '25'],
    ['ಇಪ್ಪತ್ತೊಂದು', '21'],
    ['ಇಪ್ಪತ್ಮೂರು', '23'],
    ['ಇಪ್ಪತ್ತಮೂರು', '23'],
    ['ನಲವತ್ನಾಲ್ಕು', '44'],
    ['ಎಪ್ಪತ್ತೆಂಟು', '78'],
    ['ತೊಂಬತ್ತೊಂಬತ್ತು', '99'],
    ['ನೂರು', '100'],
    ['ಮುನ್ನೂರು', '300'],
    ['ನೂರ ಇಪ್ಪತ್ತು', '120'],
    ['ನೂರಾ ಐದು', '105'],
    ['ಇನ್ನೂರಾ ಐವತ್ತು', '250'],
    ['ಒಂಬೈನೂರ ತೊಂಬತ್ತೊಂಬತ್ತು', '999'],
    ['ಎರಡು ಸಾವಿರದ ಮುನ್ನೂರ ನಲವತ್ತು', '2340'],
    ['ಎರಡು ಸಾವಿರ', '2000'],
    ['ಎರಡು ಸಾವಿರದ ಐನೂರು', '2500'],
    ['ಎರಡು ಲಕ್ಷ ಐವತ್ತು ಸಾವಿರ', '250000'],
    ['ಒಂದು ಕೋಟಿ', '10000000'],
    ['ಒಂದೂವರೆ', '1.5'],
    ['ಎರಡೂವರೆ', '2.5'],
    ['ಮೂರೂವರೆ', '3.5'],
    ['ಉತ್ತರ 12', '12'],
    ['12 ಪೂರ್ಣ ವಿರಾಮ', '12'],
    ['೨.೫', '2.5'],
  ])('%s is %s', (said, n) => expect(spokenNumber(said)).toBe(n));

  it('a sentence is working, not a number', () => {
    expect(spokenNumber('ಎರಡು ಮತ್ತು ಮೂರು ಸೇರಿಸಿ')).toBeNull();
  });

  it('on a numerical question: the number is entered, cleared, or its last digit removed', () => {
    const nat = (said: string) => {
      const a = interpret(said, ctx({ numeric: true }));
      return a.type === 'command' ? `${a.id}${a.args?.value !== undefined ? ` ${a.args.value}` : ''}` : a.type;
    };
    expect(nat('ಎರಡು ಪಾಯಿಂಟ್ ಐದು')).toBe('nat_set 2.5');
    expect(nat('ಅಳಿಸು')).toBe('nat_clear');
    expect(nat('ಕೊನೆಯ ಅಂಕೆ ಅಳಿಸು')).toBe('nat_backspace');
  });
});
