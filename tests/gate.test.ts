import { describe, expect, it } from 'vitest';
import { interpret } from '../web/src/interpreter';
import { parsePaper } from '../web/src/paper/parse';
import { SAMPLE_PAPERS } from '../web/src/paper/sample';
import { countsToSpeech, statusCounts, statusOf } from '../web/src/state/palette';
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
  });

  it('every button has a voice command in all five languages', () => {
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
    ];
    for (const [words, lang, want] of said) expect(id(words, lang), `${lang}: ${words}`).toBe(want);
  });

  it('never runs them from words inside an answer', () => {
    expect(id('we save the next value in a register full stop')).toBe('content_text');
    expect(id('how much time is left')).toBe('time_left');
    // Marathi, Telugu and Gujarati match only as listed: a near miss is written.
    expect(id('सेव्ह करा आणि पुढे लिहा', 'mr')).toBe('content_text');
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
    expect(paper.questions.every((q) => /^Section [AB], /.test(q.text))).toBe(true);
    expect(paper.questions.filter((q) => q.mode === 'nat').every((q) => !q.options)).toBe(true);
  });

  it('states the GATE marking rule in its own words', () => {
    expect(paper.title).toContain('a wrong multiple-choice answer loses 1/3 mark (1-mark) or 2/3 mark (2-mark)');
    expect(paper.title).toContain('multiple select and numerical answer have no negative marks');
  });
});
