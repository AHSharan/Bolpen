import { describe, expect, it } from 'vitest';
import { interpret } from '../web/src/interpreter';
import { parsePaper } from '../web/src/paper/parse';
import { SAMPLE_PAPERS } from '../web/src/paper/sample';
import { countsToSpeech, statusCounts, statusOf } from '../web/src/state/palette';
import { hasAnswer } from '../web/src/state/editor';
import type { Lang } from '@shared/paper';

const ctx = { mode: 'text' as const, lang: 'en' as Lang, paused: false, awaiting: null, spelling: false };
const id = (said: string, lang: Lang = 'en') => {
  const a = interpret(said, { ...ctx, lang });
  return a.type === 'command' ? a.id : a.type;
};

describe('the GATE exam screen', () => {
  const { paper } = parsePaper(['Q1 [mode: mcq]: One?', 'options: a | b', 'Q2 [mode: nat]: Two?', 'Q3: Three?', 'Q4: Four?', 'Q5: Five?'].join('\n'));
  const [q1, q2, q3, q4, q5] = paper.questions;
  const state = {
    answers: {
      Q1: { questionId: 'Q1', blocks: [], choice: 'A' },
      Q2: { questionId: 'Q2', blocks: [] },
      Q3: { questionId: 'Q3', blocks: [] },
      Q4: { questionId: 'Q4', blocks: [], number: '2.5' },
      Q5: { questionId: 'Q5', blocks: [] },
    },
    visited: ['Q1', 'Q2', 'Q3', 'Q4'],
    marked: ['Q3', 'Q4'],
  };

  it('gives every question one of the five statuses', () => {
    expect(statusOf(q1, state)).toBe('answered');
    expect(statusOf(q2, state)).toBe('not_answered');
    expect(statusOf(q3, state)).toBe('marked');
    expect(statusOf(q4, state)).toBe('answered_marked');
    expect(statusOf(q5, state)).toBe('not_visited');
    // A session saved before visits were kept: an answer still counts.
    expect(statusOf(q1, { answers: state.answers })).toBe('answered');
  });

  it('counts them, and says the counts in each language', () => {
    const counts = statusCounts(paper.questions, state);
    expect(counts).toEqual({ answered: 1, not_answered: 1, not_visited: 1, marked: 1, answered_marked: 1 });
    expect(countsToSpeech(counts)).toBe('Answered: 1. Not answered: 1. Not visited: 1. Marked for review: 1. Answered and marked for review: 1.');
    expect(countsToSpeech(counts, 'hi')).toContain('उत्तर दिए गए: 1।');
    expect(countsToSpeech(counts, 'mr')).toContain('न पाहिलेले: 1.');
    expect(countsToSpeech(counts, 'te')).toContain('సమీక్ష కోసం గుర్తించినవి: 1.');
    expect(countsToSpeech(counts, 'gu')).toContain('જવાબ ન આપેલા: 1.');
    expect(countsToSpeech(counts, 'kn')).toContain('ಪರಿಶೀಲನೆಗೆ ಗುರುತಿಸಿದವು: 1.');
  });

  it('every button has a voice command in every language', () => {
    const said: [string, Lang, string][] = [
      ['save and next', 'en', 'save_next'],
      ['mark for review and next', 'en', 'mark_next'],
      ['clear response', 'en', 'clear_response'],
      ['previous question', 'en', 'prev'],
      ['submit', 'en', 'submit'],
      ['how many are left', 'en', 'status_counts'],
      ['सेव करो और आगे', 'hi', 'save_next'],
      ['समीक्षा के लिए चिह्नित करें', 'hi', 'mark_next'],
      ['उत्तर मिटाओ', 'hi', 'clear_response'],
      ['पिछला प्रश्न', 'hi', 'prev'],
      ['परीक्षा जमा करो', 'hi', 'submit'],
      ['कितने बाकी हैं', 'hi', 'status_counts'],
      ['सेव्ह करा आणि पुढे', 'mr', 'save_next'],
      ['पुनरावलोकनासाठी चिन्हांकित करा', 'mr', 'mark_next'],
      ['उत्तर पुसा', 'mr', 'clear_response'],
      ['मागचा प्रश्न', 'mr', 'prev'],
      ['परीक्षा सबमिट करा', 'mr', 'submit'],
      ['किती बाकी आहेत', 'mr', 'status_counts'],
      ['సేవ్ చేసి తదుపరి', 'te', 'save_next'],
      ['సమీక్ష కోసం గుర్తించు', 'te', 'mark_next'],
      ['సమాధానం తుడిచివేయి', 'te', 'clear_response'],
      ['మునుపటి ప్రశ్న', 'te', 'prev'],
      ['పరీక్ష సబ్మిట్ చేయి', 'te', 'submit'],
      ['ఎన్ని మిగిలాయి', 'te', 'status_counts'],
      ['સેવ કરો અને આગળ', 'gu', 'save_next'],
      ['સમીક્ષા માટે ચિહ્નિત કરો', 'gu', 'mark_next'],
      ['જવાબ ભૂંસો', 'gu', 'clear_response'],
      ['પાછલો પ્રશ્ન', 'gu', 'prev'],
      ['સબમિટ કરો', 'gu', 'submit'],
      ['કેટલા બાકી છે', 'gu', 'status_counts'],
      ['ಉಳಿಸಿ ಮತ್ತು ಮುಂದೆ', 'kn', 'save_next'],
      ['ಪರಿಶೀಲನೆಗೆ ಗುರುತಿಸು', 'kn', 'mark_next'],
      ['ಉತ್ತರ ಅಳಿಸು', 'kn', 'clear_response'],
      ['ಹಿಂದಿನ ಪ್ರಶ್ನೆ', 'kn', 'prev'],
      ['ಪರೀಕ್ಷೆ ಸಲ್ಲಿಸು', 'kn', 'submit'],
      ['ಎಷ್ಟು ಉಳಿದಿವೆ', 'kn', 'status_counts'],
    ];
    for (const [words, lang, want] of said) expect(id(words, lang), `${lang}: ${words}`).toBe(want);
  });

  it('never runs them from words inside an answer', () => {
    expect(id('we save the next value in a register full stop')).toBe('content_text');
    expect(id('how much time is left')).toBe('time_left');
    // Marathi, Telugu and Gujarati match only as listed: a near miss is written.
    expect(id('सेव्ह करा आणि पुढे लिहा', 'mr')).toBe('content_text');
    expect(id('ಉತ್ತರ ಅಳಿಸು ಎಂದು ಬರೆ', 'kn')).toBe('content_text');
  });
});

describe('the GATE-style sample paper', () => {
  const sample = SAMPLE_PAPERS.find((p) => p.id === 'gate')!;
  const { paper, errors } = parsePaper(sample.text);

  it('parses cleanly and mixes multiple choice, multiple select and numerical answer, in sections', () => {
    expect(errors).toEqual([]);
    const modes = paper.questions.map((q) => q.mode);
    for (const m of ['mcq', 'msq', 'nat'] as const) expect(modes).toContain(m);
    expect(paper.questions.filter((q) => q.mode === 'mcq').every((q) => q.marks === 1 || q.marks === 2)).toBe(true);
    expect(paper.questions.filter((q) => q.mode === 'mcq').map((q) => q.marks)).toEqual(expect.arrayContaining([1, 2]));
    expect(paper.parts?.map((p) => p.sections.map((s) => s.title))).toEqual([['One mark each', 'Two marks each'], ['One mark each', 'Two marks each']]);
    for (const p of paper.parts!) p.sections.forEach((s, k) => expect(paper.questions.filter((q) => s.questions.includes(q.id)).every((q) => q.marks === k + 1)).toBe(true));
    expect(paper.questions.filter((q) => q.mode === 'nat').every((q) => !q.options)).toBe(true);
  });

  it('states the GATE marking rule in its own words, and marks by it', () => {
    expect(paper.title).toBe('GATE-style practice paper (demo)');
    expect(paper.parts?.[0].instructions).toBe('A wrong multiple-choice answer loses one third of its marks. Multiple select and numerical answers lose nothing.');
    for (const q of paper.questions) expect(q.negative, q.id).toBe(q.mode === 'mcq' ? q.marks / 3 : undefined);
  });
});

describe('English button names said while Bolpen listens in an Indian language', () => {
  // Chrome writes English words in the script of the language it listens in.
  it.each([
    ['सेव एंड नेक्स्ट', 'hi', 'save_next'],
    ['मार्क फॉर रिव्यू', 'hi', 'mark_next'],
    ['क्लियर रिस्पॉन्स', 'hi', 'clear_response'],
    ['हाउ मेनी आर लेफ्ट', 'hi', 'status_counts'],
    ['सेव्ह एंड नेक्स्ट', 'mr', 'save_next'],
    ['మార్క్ ఫర్ రివ్యూ', 'te', 'mark_next'],
    ['సేవ్ అండ్ నెక్స్ట్', 'te', 'save_next'],
    ['క్లియర్ రిస్పాన్స్', 'te', 'clear_response'],
    ['హౌ మెనీ ఆర్ లెఫ్ట్', 'te', 'status_counts'],
    ['સેવ એન્ડ નેક્સ્ટ', 'gu', 'save_next'],
    ['માર્ક ફોર રિવ્યૂ', 'gu', 'mark_next'],
    ['ક્લિયર રિસ્પોન્સ', 'gu', 'clear_response'],
    ['હાઉ મેની આર લેફ્ટ', 'gu', 'status_counts'],
  ] as [string, Lang, string][])('%s (%s)', (said, lang, want) => {
    expect(id(said, lang)).toBe(want);
  });

  it('multiple select too: "options A and C", "add B", "remove A"', () => {
    const multi = (said: string, lang: Lang) => {
      const a = interpret(said, { ...ctx, lang, options: 4, multi: true });
      return a.type === 'command' && a.id === 'choose_many' ? `${a.args?.op} ${a.args?.options}` : a.type;
    };
    expect(multi('ऑप्शंस ए एंड सी', 'hi')).toBe('set A,C');
    expect(multi('ऐड बी', 'hi')).toBe('add B');
    expect(multi('ఆప్షన్స్ ఏ అండ్ సీ', 'te')).toBe('set A,C');
    expect(multi('రిమూవ్ ఏ', 'te')).toBe('remove A');
    expect(multi('ઓપ્શન્સ એ એન્ડ સી', 'gu')).toBe('set A,C');
    expect(multi('એડ બી', 'gu')).toBe('add B');
  });
});

describe('what counts as answered', () => {
  const { paper } = parsePaper(['Q1 [mode: mcq]: One?', 'options: a | b', 'Q2 [mode: msq]: Two?', 'options: a | b', 'Q3 [mode: nat]: Three?', 'Q4: Four?'].join('\n'));
  const [mcq, msq, nat, text] = paper.questions;
  const rough = { kind: 'text' as const, id: 't1', paragraphs: [{ id: 'p1', sentences: [{ id: 's1', text: 'Working said aloud.' }] }] };

  it('on MCQ, MSQ and NAT, rough work alone is not an answer', () => {
    for (const q of [mcq, msq, nat]) {
      const a = { questionId: q.id, blocks: [rough] } as never;
      expect(hasAnswer(q, a), q.mode).toBe(false);
      expect(statusOf(q, { answers: { [q.id]: a }, visited: [q.id] }), q.mode).toBe('not_answered');
    }
    // On a written question, what is said is the answer.
    expect(hasAnswer(text, { questionId: 'Q4', blocks: [rough] } as never)).toBe(true);
  });

  it('a minus sign or a point on its own is not a number', () => {
    expect(hasAnswer(nat, { questionId: 'Q3', blocks: [], number: '-' })).toBe(false);
    expect(hasAnswer(nat, { questionId: 'Q3', blocks: [], number: '-2' })).toBe(true);
  });
});
