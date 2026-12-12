import { describe, expect, it } from 'vitest';
import { paperTitleLang, textLang } from '../web/src/ui/i18n';

// The lang attributes the theme's :lang() fonts rely on.
describe('textLang: a sentence inside an answer', () => {
  it('names the script when it differs from the answer around it', () => {
    expect(textLang('यह एक वाक्य है।', 'en')).toBe('hi');
    expect(textLang('ఇది ఒక వాక్యం.', 'hi')).toBe('te');
    expect(textLang('આ એક વાક્ય છે.', undefined)).toBe('gu');
    expect(textLang('ಇದು ಒಂದು ವಾಕ್ಯ.', 'en')).toBe('kn');
  });
  it('says nothing when the sentence is in the answer language, so Marathi stays Marathi', () => {
    expect(textLang('हे एक वाक्य आहे.', 'mr')).toBeUndefined();
    expect(textLang('यह एक वाक्य है।', 'hi')).toBeUndefined();
    expect(textLang('ಇದು ಒಂದು ವಾಕ್ಯ.', 'kn')).toBeUndefined();
  });
  it('says nothing for Latin text', () => {
    expect(textLang('Plants make food.', 'hi')).toBeUndefined();
    expect(textLang('x = 5', undefined)).toBeUndefined();
  });
});

describe('paperTitleLang: a paper title', () => {
  const q = (lang: string) => ({ lang });
  it('takes the language of the paper', () => {
    expect(paperTitleLang({ title: 'Science test', questions: [q('kn'), q('kn')] })).toBe('kn');
    expect(paperTitleLang({ title: 'विज्ञान', questions: [q('mr')] })).toBe('mr');
  });
  it('falls back to the title when the paper is English or mixed', () => {
    expect(paperTitleLang({ title: 'తెలుగు · Science', questions: [q('en'), q('te')] })).toBe('te');
    expect(paperTitleLang({ title: 'ગુજરાતી પરીક્ષા' })).toBe('gu');
  });
  it('gives no attribute for an English paper', () => {
    expect(paperTitleLang({ title: 'Science and Maths, Term 2', questions: [q('en')] })).toBeUndefined();
    expect(paperTitleLang({ title: undefined })).toBeUndefined();
  });
});
