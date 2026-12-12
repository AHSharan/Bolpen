import { describe, expect, it } from 'vitest';
import { interpret, type Ctx } from '../web/src/interpreter';
import { formatSpoken } from '../web/src/interpreter/text';
import { isLang, LANGS } from '../shared/langs';
import { confirmText, examLang, isUiLang, stringsFor, titleLang } from '../web/src/ui/i18n';
import { allHints, answerWords, helpSections, hintsFor, HINTS, type HintKey } from '../web/src/ui/exam/hints';
import { questionToSpeech } from '../web/src/paper/speech';
import { sayable } from '../web/src/speech/reading';
import { SAMPLE_PAPERS } from '../web/src/paper/sample';
import { parsePaper } from '../web/src/paper/parse';

// The candidate's screens in the exam's language, and hints that fit the exam: the words on screen,
// the replies a confirmation names, and every hint must be something Bolpen actually takes.

const ctx = (lang: string, extra: Partial<Ctx> = {}): Ctx => ({ mode: 'text', lang: lang as Ctx['lang'], paused: false, awaiting: null, spelling: false, ...extra });

/** A hint said as the student would: "…" filled in with a word. */
const said = (hint: string) => hint.replace('…', 'word').replace('...', 'word');

/** Taken as a command, or as punctuation (a mark written, no letters), never written down as words. */
function taken(hint: string, c: Ctx) {
  const a = interpret(said(hint), c);
  if (a.type === 'command') return true;
  if (a.type === 'content_text') return !/\p{L}/u.test(formatSpoken(a.text, c.lang, { capitalizeFirst: false }).text);
  return false;
}

const paper = (id: string) => parsePaper(SAMPLE_PAPERS.find((p) => p.id === id)!.text).paper;

describe('the words on the candidate screens', () => {
  it('English is exactly what the screens said before', () => {
    const t = stringsFor('en');
    expect(t.saveNext).toBe('Save and next');
    expect(t.writeIt).toBe('Write it');
    expect(t.markNext).toBe('Mark for review and next');
    expect(t.yesSubmit).toBe('Yes, submit');
    expect(t.status.answered_marked).toBe('Answered and marked for review');
    expect(t.marks(1)).toBe('1 mark');
    expect(t.marks(3)).toBe('3 marks');
    expect(t.questionStatus(2, 'Not visited')).toBe('Question 2, not visited');
    expect(t.noAnswerYet(1)).toBe('1 question has no answer yet');
    expect(t.noAnswerYet(2)).toBe('2 questions have no answer yet');
    expect(confirmText('en', 'submit')).toEqual({ shown: 'Are you sure? Say "yes submit" or "no".', spoken: 'Are you sure? Say yes submit, or no.', yes: 'yes submit', no: 'no' });
    expect(confirmText('en', 'clear').shown).toBe('Clear this whole answer? Say "yes clear" or "no".');
    expect(confirmText('en', 'clear_diagram').spoken).toBe('Clear the whole diagram? Say yes clear, or no.');
  });

  it('Hindi uses the NTA test wording', () => {
    const t = stringsFor('hi');
    expect([t.saveNext, t.markNext, t.clearResponse, t.previous, t.submit]).toEqual(['सहेजें और आगे बढ़ें', 'समीक्षा के लिए चिह्नित करें और आगे बढ़ें', 'उत्तर मिटाएं', 'पिछला', 'जमा करें']);
    expect(t.status).toEqual({
      not_visited: 'नहीं देखा',
      not_answered: 'उत्तर नहीं दिया',
      answered: 'उत्तर दिया',
      marked: 'समीक्षा के लिए चिह्नित',
      answered_marked: 'उत्तर दिया और समीक्षा के लिए चिह्नित',
    });
    expect(confirmText('hi', 'submit').shown).toBe('पक्का? "हां जमा करो" या "नहीं" कहिए।');
  });

  it('a language without a word, or one not listed, shows the English one', () => {
    expect(stringsFor('xx')).toBe(stringsFor('en'));
    expect(stringsFor(undefined).submit).toBe('Submit');
    expect(isUiLang('kn')).toBe(true);
    expect(isUiLang('xx')).toBe(false);
    expect(isUiLang('toString')).toBe(false);
    // Every language has every word the screens use (nothing silently falls back).
    for (const l of ['hi', 'mr', 'te', 'gu', 'kn']) {
      const t = stringsFor(l);
      for (const k of Object.keys(stringsFor('en')) as (keyof typeof t)[]) {
        if (typeof t[k] === 'string') expect(t[k], `${l} ${k}`).not.toBe(stringsFor('en')[k]);
      }
    }
  });

  it("the exam's language is the paper's own, or English for a paper in several", () => {
    expect(examLang(paper('hi'))).toBe('hi');
    expect(examLang(paper('te'))).toBe('te');
    expect(examLang(paper('gate'))).toBe('en');
    // The English demo has one Hindi question: its buttons stay English throughout.
    expect(examLang(paper('demo'))).toBe('en');
    expect(examLang(null)).toBe('en');
  });

  it("before login, the exam's language comes from its title", () => {
    expect(titleLang('हिंदी · Science and maths test')).toBe('hi');
    expect(titleLang('मराठी · Science and maths test')).toBe('mr');
    expect(titleLang('తెలుగు · Science and maths test')).toBe('te');
    expect(titleLang('ગુજરાતી · Science and maths test')).toBe('gu');
    expect(titleLang('ಕನ್ನಡ · ವಿಜ್ಞಾನ')).toBe('kn');
    expect(titleLang('विज्ञान परीक्षा')).toBe('hi');
    expect(titleLang('Science and Maths, Term 2')).toBe('en');
    expect(titleLang(undefined)).toBe('en');
  });
});

describe('a confirmation names replies that work', () => {
  // Kannada once Bolpen takes Kannada (another change adds it to the languages and the commands).
  const langs = ['en', 'hi', 'mr', 'te', 'gu', ...(isLang('kn') ? ['kn'] : [])];
  for (const lang of langs) {
    for (const kind of ['submit', 'clear', 'clear_diagram'] as const) {
      it(`${lang} ${kind}`, () => {
        const c = confirmText(lang, kind);
        // The words on screen are the words checked here.
        expect(c.shown).toContain(`"${c.yes}"`);
        expect(c.shown).toContain(`"${c.no}"`);
        const mode = kind === 'clear_diagram' ? 'diagram' : 'text';
        expect(interpret(c.yes, ctx(lang, { awaiting: kind, mode }))).toMatchObject({ type: 'command', id: 'confirm_yes' });
        expect(interpret(c.no, ctx(lang, { awaiting: kind, mode }))).toMatchObject({ type: 'command', id: 'confirm_no' });
      });
    }
  }
});

describe('hints', () => {
  const answers: Record<string, string> = {
    en: 'The sky looks blue because sunlight scatters off tiny molecules.',
    hi: 'आकाश नीला दिखता है क्योंकि सूर्य का प्रकाश बिखरता है।',
    mr: 'आकाश निळे दिसते कारण सूर्यप्रकाश विखुरला जातो.',
    te: 'సూర్యకాంతి చెదరడం వల్ల ఆకాశం నీలంగా కనిపిస్తుంది.',
    gu: 'સૂર્યપ્રકાશ વિખેરાય છે તેથી આકાશ વાદળી દેખાય છે.',
  };

  it('a Hindi exam gets Hindi hints, not the English sample paper\'s words', () => {
    const h = allHints('text', { lang: 'hi' });
    expect(h).toContain('पूर्ण विराम');
    expect(h.join(' ')).not.toMatch(/Rayleigh|blue|violet/);
    expect(allHints('text', { lang: 'en' }).join(' ')).not.toMatch(/Rayleigh|blue|violet/);
  });

  it("editing hints use the student's own words, and generic ones when the answer is empty", () => {
    expect(allHints('text', { lang: 'en', answer: answers.en }).slice(0, 3)).toEqual(['move after molecules', 'change molecules to …', 'delete sunlight']);
    expect(allHints('text', { lang: 'hi', answer: answers.hi }).slice(0, 3)).toEqual(['बिखरता के बाद जाओ', 'क्योंकि की जगह … लिखो', 'प्रकाश हटाओ']);
    expect(allHints('text', { lang: 'mr', answer: answers.mr })[0]).toBe('replace सूर्यप्रकाश with …');
    expect(allHints('text', { lang: 'en', answer: '' })).toEqual(HINTS.text);
    // The first hints shown are the ones made from the answer.
    expect(hintsFor('text', 0, 3, { lang: 'en', answer: answers.en })).toEqual(['move after molecules', 'change molecules to …', 'delete sunlight']);
  });

  it('a word said twice, a short word or a number is never named', () => {
    expect(answerWords('the blue sky is blue because of 450 nm light')).toEqual(['because', 'light']);
    expect(answerWords('')).toEqual([]);
  });

  it('a language Bolpen takes no commands in yet gets the English hints', () => {
    expect(allHints('text', { lang: 'kn' })).toEqual(HINTS.text);
    expect(allHints('mcq', { lang: 'kn' })).toEqual(HINTS.mcq);
  });

  it('while "are you sure?" waits, the hints are its own replies', () => {
    expect(allHints('confirm', { confirm: confirmText('hi', 'clear') })).toEqual(['यस क्लियर', 'नहीं']);
    expect(allHints('confirm', { confirm: confirmText('en', 'clear') })).toEqual(['yes clear', 'no']);
  });

  it('no maths or diagram hint is a step of a question in any paper: it would show on the others too', () => {
    // "x² + 2x − 15 = 0" and "x square plus 2 x minus 15 equals 0" compare equal.
    const plain = (t: string) => sayable(t, 'en').toLowerCase().replace(/squared/g, 'square').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
    const tips = [...HINTS.maths, ...HINTS.diagram, '"y equals 3 x plus 4"'].map(plain);
    for (const { id, text } of SAMPLE_PAPERS) {
      for (const q of parsePaper(text).paper.questions) {
        const asked = plain(questionToSpeech(q));
        for (const t of tips) {
          if (t.split(' ').length >= 4) expect(asked.includes(t), `${id} ${q.id}: "${t}"`).toBe(false);
          for (const v of q.vocab.map(plain).filter((x) => x && !['axes', 'angle', 'under root', 'plot'].includes(x))) expect(` ${t} `.includes(` ${v} `), `${id} ${q.id}: "${t}" names "${v}"`).toBe(false);
        }
      }
    }
    expect(HINTS.maths.join(' ')).not.toMatch(/pythagoras|minus 15|2 a\b/i);
  });

  // Every hint, in every language, is taken by the interpreter in that language.
  for (const lang of ['en', 'hi', 'mr', 'te', 'gu']) {
    it(`every ${lang} hint is a phrase Bolpen takes`, () => {
      const cases: [HintKey, Partial<Ctx>, string?][] = [
        ['text', {}],
        ['text', {}, answers[lang]],
        ['mcq', { options: 4 }],
        ['msq', { options: 4, multi: true }],
        ['nat', { numeric: true }],
        ['paused', { paused: true }],
      ];
      for (const [key, extra, answer] of cases) {
        for (const h of allHints(key, { lang, answer })) expect(taken(h, ctx(lang, extra)), `${lang} ${key}: "${h}"`).toBe(true);
      }
    });
  }
});

describe('help shows what this paper uses', () => {
  const modes = (id: string) => paper(id).questions.map((q) => q.mode);

  it('a written paper in text and maths: no diagrams, no test buttons, no notebooks', () => {
    const s = helpSections({ modes: modes('hi').filter((m) => m !== 'mcq'), notebook: false });
    expect(s).toContain('Maths');
    expect(s).not.toContain('Diagrams');
    expect(s).not.toContain('Notebooks');
    expect(s).not.toContain('Multiple choice');
    expect(s).toContain('Editing anywhere');
  });

  it('the GATE-style paper: choices, numbers and the palette, no maths or diagrams', () => {
    const s = helpSections({ modes: modes('gate'), notebook: false });
    expect(s).toEqual(expect.arrayContaining(['Multiple choice', 'Multiple select', 'Numerical answer', 'Question palette']));
    expect(s).not.toContain('Maths');
    expect(s).not.toContain('Diagrams');
  });

  it('the English demo paper shows maths and diagrams; switching to maths mode shows maths', () => {
    expect(helpSections({ modes: modes('demo'), notebook: false })).toEqual(expect.arrayContaining(['Maths', 'Diagrams']));
    expect(helpSections({ modes: ['text'], mode: 'maths', notebook: false })).toContain('Maths');
  });

  it('a notebook shows notebooks and every way of writing; one topic shows just that', () => {
    const s = helpSections({ modes: ['text'], notebook: true });
    expect(s).toEqual(expect.arrayContaining(['Notebooks', 'Maths', 'Diagrams']));
    expect(s).not.toContain('Multiple choice');
    expect(helpSections({ modes: ['text'], notebook: false, topic: 'Diagrams' })).toEqual(['Diagrams']);
  });

  it('every section has a name in every language', () => {
    for (const l of ['hi', 'mr', 'te', 'gu', 'kn'])
      for (const s of helpSections({ modes: ['text', 'maths', 'diagram', 'mcq', 'msq', 'nat'], notebook: false })) expect(stringsFor(l).section[s], `${l} ${s}`).toBeTruthy();
    expect(Object.keys(LANGS)).toContain('hi');
  });
});
