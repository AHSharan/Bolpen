import { describe, expect, it } from 'vitest';
import { answerToSpeech, appendText, emptyAnswer } from '../web/src/state/editor';
import { allSentences, capitalAt, deleteRange, endPos, findPhrase, insertAt, punctuateAt, punctuationOnly, rangeText, replaceRange, sentenceAt } from '../web/src/state/textedit';

const make = (t: string) => appendText(emptyAnswer('Q1'), t, { utteranceIds: ['u1'] }).answer;
const text = (a: ReturnType<typeof make>) => answerToSpeech(a);

describe('find a phrase', () => {
  const a = make('The sky is blue because the planet spins. Blue light scatters.');
  it('finds whole words, case and punctuation insensitive, in order', () => {
    const hits = findPhrase(a, 'blue');
    expect(hits.length).toBe(2);
    expect(rangeText(a, hits[0])).toBe('blue');
    expect(rangeText(a, hits[1])).toBe('Blue');
    expect(rangeText(a, findPhrase(a, 'the planet')[0])).toBe('the planet');
    expect(rangeText(a, findPhrase(a, 'spins')[0])).toBe('spins');
    expect(findPhrase(a, 'blu')).toEqual([]);
  });
  it('allows a one-letter slip in longer words only when nothing matches exactly', () => {
    expect(rangeText(a, findPhrase(a, 'scaters')[0])).toBe('scatters');
  });
  it('finds Devanagari words', () => {
    const h = make('पौधे भोजन बनाते हैं।');
    expect(rangeText(h, findPhrase(h, 'भोजन')[0])).toBe('भोजन');
  });
});

describe('insert in the middle', () => {
  it('inserts after a word with correct spaces, and the cursor follows', () => {
    const a = make('The sky is blue because the planet spins.');
    const at = findPhrase(a, 'because')[0];
    const r = insertAt(a, { sentenceId: at.sentenceId, offset: at.end }, 'sunlight scatters and', ['u2'])!;
    expect(text(r.answer)).toBe('The sky is blue because sunlight scatters and the planet spins.');
    const r2 = insertAt(r.answer, r.cursor, 'also', ['u3'])!;
    expect(text(r2.answer)).toBe('The sky is blue because sunlight scatters and also the planet spins.');
    expect(allSentences(r2.answer)[0].utteranceIds).toEqual(['u1', 'u2', 'u3']);
  });
  it('inserts before a word', () => {
    const a = make('Light scatters.');
    const at = findPhrase(a, 'scatters')[0];
    expect(text(insertAt(a, { sentenceId: at.sentenceId, offset: at.start }, 'blue', [])!.answer)).toBe('Light blue scatters.');
  });
  it('splits into two sentences when the inserted text ends one', () => {
    const a = make('The sky is blue because of scattering.');
    const at = findPhrase(a, 'blue')[0];
    const r = insertAt(a, { sentenceId: at.sentenceId, offset: at.end }, '. It is', [])!;
    expect(allSentences(r.answer).length).toBe(2);
  });
  it('knows when a position starts a sentence', () => {
    const a = make('One. Two');
    expect(capitalAt(a, { sentenceId: allSentences(a)[1].id, offset: 0 })).toBe(true);
    expect(capitalAt(a, endPos(a)!)).toBe(false);
  });
});

describe('delete and replace', () => {
  it('deletes a word and its space, keeping punctuation tidy', () => {
    const a = make('The sky is very blue, really.');
    expect(text(deleteRange(a, findPhrase(a, 'very')[0])!.answer)).toBe('The sky is blue, really.');
    expect(text(deleteRange(a, findPhrase(a, 'really')[0])!.answer)).toBe('The sky is very blue.');
  });
  it('keeps a capital when the first word goes', () => {
    const a = make('Actually the sky is blue.');
    expect(text(deleteRange(a, findPhrase(a, 'actually')[0])!.answer)).toBe('The sky is blue.');
  });
  it('removes a sentence that becomes empty', () => {
    const a = make('Hi. The sky is blue.');
    expect(allSentences(deleteRange(a, findPhrase(a, 'hi')[0])!.answer).length).toBe(1);
  });
  it('replaces a phrase and keeps a starting capital', () => {
    const a = make('Planet Earth spins. The planet is round.');
    expect(text(replaceRange(a, findPhrase(a, 'planet earth')[0], 'the sun')!.answer)).toBe('The sun spins. The planet is round.');
  });
  it('never mutates the input', () => {
    const a = make('The sky is blue.');
    const before = JSON.stringify(a);
    deleteRange(a, findPhrase(a, 'sky')[0]);
    replaceRange(a, findPhrase(a, 'sky')[0], 'sea');
    insertAt(a, endPos(a)!, 'x', []);
    expect(JSON.stringify(a)).toBe(before);
  });
});

describe('punctuation said on its own', () => {
  it('recognises punctuation-only utterances', () => {
    expect(punctuationOnly('full stop', 'en')).toBe('.');
    expect(punctuationOnly('comma', 'en')).toBe(',');
    expect(punctuationOnly('question mark', 'en')).toBe('?');
    expect(punctuationOnly('पूर्ण विराम', 'hi')).toBe('।');
    expect(punctuationOnly('the sky', 'en')).toBe(null);
  });
  it('attaches it to the position, replacing an existing mark', () => {
    const a = make('Blue light scatters most');
    expect(text(punctuateAt(a, endPos(a)!, '.')!.answer)).toBe('Blue light scatters most.');
    const b = make('Blue light, scatters');
    const at = findPhrase(b, 'light')[0];
    expect(text(punctuateAt(b, { sentenceId: at.sentenceId, offset: at.end + 1 }, '.')!.answer)).toBe('Blue light. scatters');
  });
  it('numbers sentences from 1', () => {
    const a = make('One. Two. Three.');
    expect(sentenceAt(a, 2)?.text).toBe('Two.');
    expect(sentenceAt(a, 9)).toBe(null);
  });
});
