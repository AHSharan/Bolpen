import { describe, expect, it } from 'vitest';
import { asciiDigits, LANGS, speechLangFor } from '../shared/langs';
import { interpret } from '../web/src/interpreter';
import { formatSpoken } from '../web/src/interpreter/text';
import type { Ctx } from '../web/src/interpreter/types';
import { parsePaper } from '../web/src/paper/parse';
import { SAMPLE_PAPERS } from '../web/src/paper/sample';

// Marathi and Telugu, beside English and Hindi: papers, punctuation said aloud, and commands said
// in the language or in English (which Chrome writes in the language's script).

const ctx = (lang: string) => ({ mode: 'text', lang }) as unknown as Ctx;
const cmd = (said: string, lang: string) => {
  const a = interpret(said, ctx(lang));
  return a.type === 'command' ? { id: a.id, args: a.args } : null;
};
const write = (said: string, lang: 'mr' | 'te' | 'hi') => formatSpoken(said, lang, { capitalizeFirst: true }).text;

describe('papers', () => {
  it('reads [lang: mr] and [lang: te], and names every language on a wrong tag', () => {
    const p = parsePaper('title: t\nQ1 [2 marks] [lang: mr] [mode: text]: प्रश्न\nQ2 [2 marks] [lang: te] [mode: text]: ప్రశ్న');
    expect(p.errors).toEqual([]);
    expect(p.paper.questions.map((q) => q.lang)).toEqual(['mr', 'te']);
    expect(parsePaper('title: t\nQ1 [2 marks] [lang: xx]: q').errors[0]).toContain('en, hi, mr, te, gu, kn');
  });

  it.each(SAMPLE_PAPERS.map((p) => [p.id, p.text]))('sample paper %s is complete and parses cleanly', (id, text) => {
    const { paper, errors } = parsePaper(text);
    expect(errors).toEqual([]);
    expect(paper.questions.length).toBeGreaterThanOrEqual(6);
    // The papers in one language each.
    if (id in LANGS) {
      expect(paper.questions.every((q) => q.lang === id)).toBe(true);
      expect(paper.questions.some((q) => q.mode === 'mcq')).toBe(true);
      expect(paper.questions.every((q) => LANGS[q.lang].script!.test(q.text))).toBe(true);
    }
  });
});

describe('punctuation said aloud', () => {
  it('"full stop" writes । in Hindi and . in Marathi', () => {
    expect(write('आकाश नीला दिखता है पूर्ण विराम', 'hi')).toBe('आकाश नीला दिखता है।');
    expect(write('आकाश निळे दिसते पूर्णविराम', 'mr')).toBe('आकाश निळे दिसते.');
    expect(write('आकाश निळे दिसते फुल स्टॉप', 'mr')).toBe('आकाश निळे दिसते.');
  });

  it('Marathi comma and question mark', () => {
    expect(write('पाणी स्वल्पविराम हवा आणि प्रकाश प्रश्नचिन्ह', 'mr')).toBe('पाणी, हवा आणि प्रकाश?');
  });

  it('Telugu full stop, comma and question mark, with or without a zero-width joiner', () => {
    expect(write('ఆకాశం నీలంగా ఉంది ఫుల్ స్టాప్', 'te')).toBe('ఆకాశం నీలంగా ఉంది.');
    expect(write('ఆకాశం నీలంగా ఉంది ఫుల్‌స్టాప్', 'te')).toBe('ఆకాశం నీలంగా ఉంది.');
    expect(write('నీరు కామా గాలి కామా వెలుతురు', 'te')).toBe('నీరు, గాలి, వెలుతురు');
    expect(write('ఆకాశం నీలంగా ఎందుకు ఉంది క్వశ్చన్ మార్క్', 'te')).toBe('ఆకాశం నీలంగా ఎందుకు ఉంది?');
  });

  it('every word of the answer is kept as said', () => {
    const said = 'మొక్కలు సూర్యకాంతి సహాయంతో ఆహారం తయారు చేసుకుంటాయి';
    expect(write(said, 'te')).toBe(said);
  });
});

describe('commands in Marathi', () => {
  it.each([
    ['पुढचा प्रश्न', 'next'],
    ['मागचा प्रश्न', 'prev'],
    ['प्रश्न वाचा', 'read_question'],
    ['माझे उत्तर वाचा', 'read_answer'],
    ['नवीन परिच्छेद', 'new_paragraph'],
    ['शेवटचे वाक्य काढा', 'delete_sentence'],
    ['किती वेळ बाकी आहे', 'time_left'],
    ['नेक्स्ट क्वेश्चन', 'next'],
    ['परीक्षा सबमिट करा', 'submit'],
  ])('%s → %s', (said, id) => expect(cmd(said, 'mr')?.id).toBe(id));

  it('go to a question by number', () => {
    expect(cmd('प्रश्न 3 वर जा', 'mr')).toEqual({ id: 'goto', args: { n: 3 } });
    expect(cmd('प्रश्न दोन', 'mr')).toEqual({ id: 'goto', args: { n: 2 } });
  });

  it('dictation is written, not taken as a command', () => {
    expect(cmd('वनस्पती सूर्यप्रकाशात अन्न तयार करतात', 'mr')).toBeNull();
    expect(cmd('हरितद्रव्य प्रकाश शोषून घेते', 'mr')).toBeNull();
  });

  it('a near miss of a Marathi command is written, never run', () => {
    // "write the last sentence", "read my question", "how much time does it take", "new paragraph write"
    for (const said of ['शेवटचे वाक्य लिहा', 'माझे उत्तर लिहा', 'किती वेळ लागतो आहे', 'प्रश्न पुन्हा लिहा']) {
      expect(cmd(said, 'mr'), said).toBeNull();
      expect(interpret(said, ctx('mr')).type, said).toBe('content_text');
    }
  });
});

describe('commands in Telugu', () => {
  it.each([
    ['తదుపరి ప్రశ్న', 'next'],
    ['తర్వాతి ప్రశ్న', 'next'],
    ['మునుపటి ప్రశ్న', 'prev'],
    ['ప్రశ్న చదువు', 'read_question'],
    ['నా సమాధానం చదువు', 'read_answer'],
    ['కొత్త పేరా', 'new_paragraph'],
    ['చివరి వాక్యం తొలగించు', 'delete_sentence'],
    ['ఎంత సమయం మిగిలింది', 'time_left'],
    ['వినడం ఆపు', 'pause'],
    // English commands as Chrome writes them while listening in Telugu.
    ['నెక్స్ట్ క్వశ్చన్', 'next'],
    ['ప్రీవియస్ క్వశ్చన్', 'prev'],
    ['అన్డు', 'undo'],
    ['రీడ్ మై ఆన్సర్', 'read_answer'],
    ['సబ్మిట్ ఎగ్జామ్', 'submit'],
  ])('%s → %s', (said, id) => expect(cmd(said, 'te')?.id).toBe(id));

  it('go to a question by number, in words, digits or Telugu digits', () => {
    expect(cmd('ప్రశ్న మూడు', 'te')).toEqual({ id: 'goto', args: { n: 3 } });
    expect(cmd('ప్రశ్న 4 కి వెళ్ళు', 'te')).toEqual({ id: 'goto', args: { n: 4 } });
    expect(cmd('ప్రశ్న ౫', 'te')).toEqual({ id: 'goto', args: { n: 5 } });
    expect(cmd('క్వశ్చన్ నంబర్ టూ', 'te')).toEqual({ id: 'goto', args: { n: 2 } });
  });

  it('dictation is written, not taken as a command', () => {
    expect(cmd('మొక్కలు సూర్యకాంతి సహాయంతో ఆహారం తయారు చేసుకుంటాయి', 'te')).toBeNull();
    expect(cmd('పత్రహరితం కాంతిని గ్రహిస్తుంది', 'te')).toBeNull();
  });

  it('a near miss of a Telugu command is written, never run', () => {
    // "my answer is this", "write the last sentence", "how much time is needed"
    for (const said of ['నా సమాధానం ఇది', 'చివరి వాక్యం రాయి', 'ఎంత సమయం కావాలి']) {
      expect(cmd(said, 'te'), said).toBeNull();
      expect(interpret(said, ctx('te')).type, said).toBe('content_text');
    }
  });
});

describe('switching language', () => {
  it.each([
    ['switch to marathi', 'mr', 'en'],
    ['मराठीत लिहा', 'mr', 'hi'],
    ['switch to telugu', 'te', 'en'],
    ['తెలుగులో రాయి', 'te', 'en'],
    ['స్విచ్ టు ఇంగ్లీష్', 'en', 'te'],
    ['ఇంగ్లీష్ లో రాయి', 'en', 'te'],
    ['इंग्रजीत लिहा', 'en', 'mr'],
    ['switch to kannada', 'kn', 'en'],
    ['ಕನ್ನಡದಲ್ಲಿ ಬರೆ', 'kn', 'hi'],
    ['ಇಂಗ್ಲಿಷ್‌ನಲ್ಲಿ ಬರೆ', 'en', 'kn'],
  ])('%s → %s', (said, lang, from) => expect(cmd(said, from)).toEqual({ id: 'language', args: { lang } }));
});

describe('helpers', () => {
  it('digits in any Indian script', () => {
    expect(asciiDigits('१२ ౩౪ ೫ ೬೭')).toBe('12 34 5 67');
  });
  it('reads text aloud in its own language when it is in that script', () => {
    expect(speechLangFor('ప్రశ్న చదువు', 'te')).toBe('te');
    expect(speechLangFor('Read the question', 'te')).toBe('en');
    expect(speechLangFor('प्रश्न वाचा', 'mr')).toBe('mr');
  });
});

describe('multiple choice in any script', () => {
  const mcq = (said: string, lang: string) => {
    const a = interpret(said, { mode: 'text', lang, paused: false, awaiting: null, spelling: false, options: 4 } as unknown as Ctx);
    return a.type === 'command' && a.id === 'choose' ? a.args?.option : null;
  };
  it.each([
    ['ఆప్షన్ బీ', 'te', 'B'],
    ['ఎంపిక సీ', 'te', 'C'],
    ['ऑप्शन बी', 'mr', 'B'],
    ['पर्याय डी', 'mr', 'D'],
    ['विकल्प बी', 'hi', 'B'],
    ['ऑप्शन बी', 'hi', 'B'],
    ['पर्याय 2', 'mr', 'B'],
    ['ಆಪ್ಷನ್ ಬಿ', 'kn', 'B'],
    ['ಆಯ್ಕೆ ಸಿ', 'kn', 'C'],
  ])('%s → %s', (said, lang, letter) => expect(mcq(said, lang)).toBe(letter));
});
