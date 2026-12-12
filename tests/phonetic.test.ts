import { describe, expect, it } from 'vitest';
import { interpret } from '../web/src/interpreter';
import { englishSounds, indicLatin, scriptSound, soundsLike } from '../web/src/interpreter/phonetic';
import type { Ctx } from '../web/src/interpreter/types';

// English commands said while Bolpen listens in Hindi, Marathi, Gujarati, Telugu or Kannada come
// back written in that script, spelled a different way each time. They are matched by sound, and
// dictation in those languages is never taken for a command.

const ctx = (o: Partial<Ctx> = {}): Ctx => ({ mode: 'text', lang: 'hi', paused: false, awaiting: null, spelling: false, ...o }) as Ctx;
const said = (text: string, o: Partial<Ctx> = {}) => {
  const a = interpret(text, ctx(o));
  if (a.type === 'command') return a.args ? `${a.id} ${Object.values(a.args).join(' ')}` : a.id;
  return a.type;
};

/** What interpret() does with one utterance, as short labels: "line", "para", "text: …". */
function steps(text: string, o: Partial<Ctx> = {}): string[] {
  const a = interpret(text, ctx(o));
  const list = a.type === 'sequence' ? a.actions : [a];
  return list.map((x) =>
    x.type === 'command' ? (x.id === 'new_line' ? 'line' : x.id === 'new_paragraph' ? 'para' : x.id) : x.type === 'content_text' ? `text: ${x.text}` : x.type,
  );
}

describe('words in an Indian script as rough Latin letters', () => {
  it.each([
    ['स्क्रॉल', 'skrol'],
    ['सेटिंग्स', 'setings'],
    ['ओपन', 'opan'],
    ['ಸ್ಕ್ರಾಲ್', 'skral'],
    ['ಎಕ್ಸಾಮ್', 'eksam'],
    ['ન્યૂ', 'nyu'],
    ['క్వశ్చన్', 'kvashchan'],
  ])('%s → %s', (word, latin) => expect(indicLatin(word)).toBe(latin));

  it('sounds the same, whatever the spelling or the script', () => {
    for (const w of ['स्क्रॉल', 'स्क्रोल', 'સ્ક્રોલ', 'స్క్రోల్', 'ಸ್ಕ್ರಾಲ್']) expect(soundsLike(w, 'scroll'), w).toBe(true);
    for (const w of ['क्वेश्चन', 'क्वेस्चन', 'క్వశ్చన్', 'ಕ್ವೆಶ್ಚನ್', 'ક્વેશ્ચન']) expect(soundsLike(w, 'question'), w).toBe(true);
    expect(soundsLike('सेटिंग्स', 'settings')).toBe(true);
    expect(soundsLike('ದ', 'the')).toBe(true);
    expect(soundsLike('प्रीवियस', 'previous')).toBe(true);
    expect(soundsLike('नंबर', 'number')).toBe(true);
  });

  it('forgives c/k, f/ph, v/w, z/j, s/sh, t/th and d/dh, and vowels and doubled letters', () => {
    expect(englishSounds('cancel')).toContain(scriptSound('कैंसल'));
    expect(englishSounds('paragraph')).toContain(scriptSound('पैराग्राफ'));
    expect(englishSounds('word')).toContain(scriptSound('वर्ड'));
    expect(englishSounds('zoom')).toContain(scriptSound('जूम'));
    expect(englishSounds('english')).toContain(scriptSound('इंग्लिस'));
    expect(englishSounds('with')).toContain(scriptSound('વિથ'));
    expect(englishSounds('with')).toContain(scriptSound('विद'));
    expect(englishSounds('settings')).toContain(scriptSound('सेटिंगस'));
  });

  it('keeps apart words that only look alike', () => {
    expect(soundsLike('पानी', 'open')).toBe(false); // a word that starts with a vowel keeps it
    expect(soundsLike('ने', 'new')).toBe(false); // "new" is said "nyu"
    expect(soundsLike('स्कूल', 'scroll')).toBe(false);
  });
});

describe('English commands said in an Indian script, by sound', () => {
  it.each([
    ['स्क्रॉल डाउन', 'scroll_down'],
    ['स्क्रोल अप', 'scroll_up'],
    ['ओपन सेटिंग्स', 'settings'],
    ['क्लोज सेटिंग्स', 'close_settings'],
    ['ओपन द सेटिंग्स', 'settings'],
    ['रीड द क्वेस्चन', 'read_question'],
    ['प्रीवियस क्वैश्चन', 'prev'],
  ])('Hindi: %s', (text, want) => expect(said(text)).toBe(want));

  it.each([
    ['ઓપન સેટિંગ્સ', 'settings'],
    ['સ્ક્રોલ ડાઉન', 'scroll_down'],
    ['క్లోజ్ సెట్టింగ్స్', 'close_settings'],
    ['స్క్రోల్ డౌన్', 'scroll_down'],
  ])('Gujarati and Telugu: %s', (text, want) => expect(said(text, { lang: /[઀-૿]/.test(text) ? 'gu' : 'te' })).toBe(want));

  // Kannada is not a language of the app yet: the script of the words decides, not the language chosen.
  it.each([
    ['ನೆಕ್ಸ್ಟ್ ಕ್ವೆಶ್ಚನ್', 'next'],
    ['ಸಬ್ಮಿಟ್ ದ ಎಕ್ಸಾಮ್', 'submit'],
    ['ಸ್ಕ್ರಾಲ್ ಡೌನ್', 'scroll_down'],
    ['ರೀಡ್ ದ ಕ್ವೆಶ್ಚನ್', 'read_question'],
    ['ಓಪನ್ ಸೆಟ್ಟಿಂಗ್ಸ್', 'settings'],
    ['ಗೋ ಟು ಕ್ವೆಶ್ಚನ್ ತ್ರೀ', 'goto 3'],
    ['ನ್ಯೂ ಲೈನ್', 'new_line'],
    ['ನೆಕ್ಸ್ಟ್ ಲೈನ್', 'new_line'],
  ])('Kannada: %s', (text, want) => {
    expect(said(text, { lang: 'en' })).toBe(want);
    expect(said(text, { lang: 'hi' })).toBe(want);
  });

  it('"change X to Y" and "delete X" keep X and Y as said: the answer is in that script', () => {
    const a = interpret('चेंज ब्लू टू वायलेट', ctx());
    expect(a).toMatchObject({ type: 'command', id: 'replace', args: { from: 'ब्लू', to: 'वायलेट' } });
    expect(a.explanation).toBe('Heard "चेंज ब्लू टू वायलेट" → replaced "ब्लू" with "वायलेट"');
    expect(interpret('डिलीट ब्लू', ctx())).toMatchObject({ type: 'command', id: 'delete_phrase', args: { phrase: 'ब्लू' } });
    // Words the word table knows ("एक" is one) are given back as said too.
    expect(interpret('चेंज एक टू दो', ctx())).toMatchObject({ type: 'command', id: 'replace', args: { from: 'एक', to: 'दो' } });
    expect(interpret('ಚೇಂಜ್ ಕೆಂಪು ಟು ನೀಲಿ', ctx({ lang: 'en' }))).toMatchObject({ type: 'command', id: 'replace', args: { from: 'ಕೆಂಪು', to: 'ನೀಲಿ' } });
  });

  it.each([
    ['सबमिट द एग्जाम', 'submit'],
    ['गो टू क्वेश्चन थ्री', 'goto 3'],
    ['रीड द क्वेश्चन', 'read_question'],
    ['मार्क फॉर रिव्यू एंड नेक्स्ट', 'mark_next'],
    ['हाउ मेनी आर लेफ्ट', 'status_counts'],
    ['डिलीट द लास्ट वर्ड', 'delete_word'],
    ['સબમિટ ધ એક્ઝામ', 'submit'],
    ['રીડ માય આન્સર', 'read_answer'],
    ['రీడ్ ద క్వశ్చన్', 'read_question'],
    ['నెక్స్ట్ లైన్', 'new_line'],
  ])('still works: %s', (text, want) => expect(said(text)).toBe(want));

  it('a confirmation still takes "yes submit", in any script', () => {
    expect(said('यस सबमिट', { awaiting: 'submit' })).toBe('confirm_yes');
    expect(said('ಯೆಸ್ ಸಬ್ಮಿಟ್', { awaiting: 'submit' })).toBe('confirm_yes');
    expect(said('ಸ್ಕ್ರಾಲ್ ಡೌನ್', { awaiting: 'submit' })).toBe('ignored');
  });
});

describe('dictation in an Indian script is never a command', () => {
  it.each([
    ['मैं स्कूल जाता हूं', 'hi'],
    ['पौधों को पानी चाहिए', 'hi'],
    ['यह सीधी लाइन है', 'hi'],
    ['प्रकाश का अपवर्तन होता है', 'hi'],
    ['राम ने लाइन खींची', 'hi'],
    ['यह नेक्स्ट लाइन है', 'hi'],
    ['पानी में नमक है', 'hi'],
    ['है ना', 'hi'],
    ['झाडांना पाणी लागते', 'mr'],
    ['છોડને પાણી જોઈએ', 'gu'],
    ['પ્રકાશનું વક્રીભવન થાય છે', 'gu'],
    ['మొక్కలకు నీరు అవసరం', 'te'],
    ['కాంతి వక్రీభవనం చెందుతుంది', 'te'],
    ['ಸಸ್ಯಗಳಿಗೆ ನೀರು ಬೇಕು', 'en'],
    ['ಬೆಳಕು ವಕ್ರೀಭವನಗೊಳ್ಳುತ್ತದೆ', 'en'],
  ])('%s', (text, lang) => expect(said(text, { lang: lang as Ctx['lang'] })).toBe('content_text'));

  it('one word alone is never a command on a written answer', () => {
    expect(said('स्क्रॉल')).toBe('content_text');
    expect(said('ಸ್ಕ್ರಾಲ್', { lang: 'en' })).toBe('content_text');
    expect(said('ಡೌನ್', { lang: 'en' })).toBe('content_text');
  });

  it('exact-only commands need every word to sound the same, never a near miss', () => {
    expect(said('स्क्रॉल डाउन ए बिट')).toBe('scroll_down');
    expect(said('स्क्रॉल डाउन बिट')).toBe('content_text');
    expect(said('ಸಬ್ಮಿಟ್ ದ ಪೇಪರ್ ಎಕ್ಸಾಮ್', { lang: 'en' })).toBe('content_text');
  });

  it('a word left in the script must be one the command carries', () => {
    // "next question" and one Kannada word: a sentence, not a command.
    expect(said('ನೆಕ್ಸ್ಟ್ ಕ್ವೆಶ್ಚನ್ ಬೇಕು', { lang: 'en' })).toBe('content_text');
    expect(said('ओपन सेटिंग्स करो')).toBe('content_text');
  });
});

describe('breaks said at the start, and English break words in an Indian script', () => {
  it.each<[string, Partial<Ctx>, string[]]>([
    ['next line plants need water', { lang: 'en' }, ['line', 'text: plants need water']],
    ['next paragraph plants need water', { lang: 'en' }, ['para', 'text: plants need water']],
    ['नेक्स्ट लाइन पौधों को पानी चाहिए', {}, ['line', 'text: पौधों को पानी चाहिए']],
    ['न्यू लाइन पौधों को पानी चाहिए', {}, ['line', 'text: पौधों को पानी चाहिए']],
    ['न्यू पैराग्राफ पौधों को पानी चाहिए', {}, ['para', 'text: पौधों को पानी चाहिए']],
    ['નેક્સ્ટ લાઇન છોડને પાણી જોઈએ', { lang: 'gu' }, ['line', 'text: છોડને પાણી જોઈએ']],
    ['ન્યૂ લાઇન છોડને પાણી જોઈએ', { lang: 'gu' }, ['line', 'text: છોડને પાણી જોઈએ']],
    ['నెక్స్ట్ లైన్ మొక్కలకు నీరు అవసరం', { lang: 'te' }, ['line', 'text: మొక్కలకు నీరు అవసరం']],
    ['ನೆಕ್ಸ್ಟ್ ಲೈನ್ ಸಸ್ಯಗಳಿಗೆ ನೀರು ಬೇಕು', { lang: 'en' }, ['line', 'text: ಸಸ್ಯಗಳಿಗೆ ನೀರು ಬೇಕು']],
  ])('at the start: %s', (text, o, want) => expect(steps(text, o)).toEqual(want));

  it.each<[string, Partial<Ctx>, string[]]>([
    ['पौधे भोजन बनाते हैं न्यू लाइन वे सांस लेते हैं', {}, ['text: पौधे भोजन बनाते हैं', 'line', 'text: वे सांस लेते हैं']],
    ['पौधे भोजन बनाते हैं न्यू पैराग्राफ वे सांस लेते हैं', {}, ['text: पौधे भोजन बनाते हैं', 'para', 'text: वे सांस लेते हैं']],
    ['પાણી જરૂરી છે ન્યૂ પેરેગ્રાફ હવા પણ', { lang: 'gu' }, ['text: પાણી જરૂરી છે', 'para', 'text: હવા પણ']],
    ['నీరు అవసరం న్యూ లైన్ గాలి కూడా', { lang: 'te' }, ['text: నీరు అవసరం', 'line', 'text: గాలి కూడా']],
    ['ನೀರು ಬೇಕು ನ್ಯೂ ಲೈನ್ ಗಾಳಿ ಕೂಡ', { lang: 'en' }, ['text: ನೀರು ಬೇಕು', 'line', 'text: ಗಾಳಿ ಕೂಡ']],
  ])('in the middle: %s', (text, o, want) => expect(steps(text, o)).toEqual(want));

  it.each<[string, Partial<Ctx>, string[]]>([
    ['पौधे भोजन बनाते हैं नेक्स्ट लाइन', {}, ['text: पौधे भोजन बनाते हैं', 'line']],
    ['પાણી જરૂરી છે નેક્સ્ટ લાઇન', { lang: 'gu' }, ['text: પાણી જરૂરી છે', 'line']],
    ['నీరు అవసరం నెక్స్ట్ లైన్', { lang: 'te' }, ['text: నీరు అవసరం', 'line']],
    ['ನೀರು ಬೇಕು ನೆಕ್ಸ್ಟ್ ಲೈನ್', { lang: 'en' }, ['text: ನೀರು ಬೇಕು', 'line']],
    ['ನೀರು ಬೇಕು ನ್ಯೂ ಲೈನ್', { lang: 'en' }, ['text: ನೀರು ಬೇಕು', 'line']],
  ])('at the end: %s', (text, o, want) => expect(steps(text, o)).toEqual(want));

  it('"next line" in the middle of a sentence stays words, in English and in script', () => {
    expect(steps('this is the next line of the poem', { lang: 'en' })).toEqual(['text: this is the next line of the poem']);
    expect(steps('कविता की नेक्स्ट लाइन सुंदर है')).toEqual(['text: कविता की नेक्स्ट लाइन सुंदर है']);
    expect(steps('ಕವಿತೆಯ ನೆಕ್ಸ್ಟ್ ಲೈನ್ ಸುಂದರವಾಗಿದೆ', { lang: 'en' })).toEqual(['text: ಕವಿತೆಯ ನೆಕ್ಸ್ಟ್ ಲೈನ್ ಸುಂದರವಾಗಿದೆ']);
  });

  it('"पिछला मिटाओ" deletes the previous word; a sentence with पिछला stays words', () => {
    for (const s of ['पिछला मिटाओ', 'पिछला शब्द मिटाओ', 'pichla mitao', 'पिछला हटाओ']) expect(said(s), s).toBe('delete_word');
    expect(said('पिछला साल अच्छा था')).toBe('content_text');
  });

  it('Hindi words that only look like "new line" stay words', () => {
    expect(steps('राम ने लाइन खींची')).toEqual(['text: राम ने लाइन खींची']);
  });
});
