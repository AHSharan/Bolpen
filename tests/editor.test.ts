import { describe, expect, it } from 'vitest';
import {
  answerToSpeech,
  appendText,
  atSentenceStart,
  clearAnswer,
  deleteLastSentence,
  deleteLastWord,
  emptyAnswer,
  isAnswered,
  lastSentenceText,
  markNextMathLine,
  newParagraph,
  setMathLine,
  wantsNewMathLine,
  replaceLast,
  splitSentences,
} from '../web/src/state/editor';

const meta = { utteranceIds: ['u1'] };
const text = (a: ReturnType<typeof emptyAnswer>) => answerToSpeech(a);

describe('answer editor', () => {
  it('splits sentences on terminal punctuation', () => {
    expect(splitSentences('is blue. It scatters')).toEqual(['is blue.', 'It scatters']);
    expect(splitSentences('प्रकाश है। पौधे')).toEqual(['प्रकाश है।', 'पौधे']);
  });

  it('continues an open sentence and starts a new one after a full stop', () => {
    let a = emptyAnswer('Q1');
    expect(atSentenceStart(a)).toBe(true);
    a = appendText(a, 'The sky', meta).answer;
    expect(atSentenceStart(a)).toBe(false);
    a = appendText(a, 'is blue.', { utteranceIds: ['u2'] }).answer;
    expect(atSentenceStart(a)).toBe(true);
    a = appendText(a, 'Light scatters.', { utteranceIds: ['u3'] }).answer;
    expect(text(a)).toBe('The sky is blue. Light scatters.');
    const tb = a.blocks[0];
    expect(tb.kind === 'text' && tb.paragraphs[0].sentences.map((s) => s.utteranceIds)).toEqual([['u1', 'u2'], ['u3']]);
  });

  it('deletes the last sentence and the last word', () => {
    let a = appendText(emptyAnswer('Q1'), 'One. Two words here.', meta).answer;
    const r = deleteLastSentence(a);
    expect(r.removed).toBe('Two words here.');
    a = r.answer;
    expect(text(a)).toBe('One.');
    a = appendText(a, 'Three four', meta).answer;
    const w = deleteLastWord(a);
    expect(w.removed).toBe('four');
    expect(text(w.answer)).toBe('One. Three');
    expect(lastSentenceText(w.answer)).toBe('Three');
  });

  it('deleting from an empty answer changes nothing', () => {
    const a = emptyAnswer('Q1');
    expect(deleteLastSentence(a)).toEqual({ answer: a, removed: null });
    expect(deleteLastWord(a)).toEqual({ answer: a, removed: null });
  });

  it('replaces the most recent whole word only', () => {
    let a = appendText(emptyAnswer('Q1'), 'Blue light is blue. Bluetooth is not.', meta).answer;
    const r = replaceLast(a, 'blue', 'violet');
    expect(r.found).toBe(true);
    expect(text(r.answer)).toBe('Blue light is violet. Bluetooth is not.');
    expect(replaceLast(a, 'green', 'red').found).toBe(false);
    a = appendText(emptyAnswer('Q1'), 'Blue sky.', meta).answer;
    expect(text(replaceLast(a, 'blue', 'grey').answer)).toBe('Grey sky.');
  });

  it('replaces Devanagari words', () => {
    const a = appendText(emptyAnswer('Q2'), 'पत्ते नीले होते हैं।', meta).answer;
    expect(text(replaceLast(a, 'नीले', 'हरे').answer)).toBe('पत्ते हरे होते हैं।');
  });

  it('new paragraph only after some text, and never mutates the input', () => {
    const a = emptyAnswer('Q1');
    expect(newParagraph(a)).toBe(a);
    const b = appendText(a, 'Hello.', meta).answer;
    const c = newParagraph(b);
    expect(c.blocks[0].kind === 'text' && c.blocks[0].paragraphs.length).toBe(2);
    expect(b.blocks[0].kind === 'text' && b.blocks[0].paragraphs.length).toBe(1);
    expect(a.blocks.length).toBe(0);
  });

  it('maths lines continue until "next step", which survives undo snapshots', () => {
    const line = (id: string, words: string) => ({ id, words, latex: words, spoken: words, utteranceIds: ['u'], ok: true });
    let a = setMathLine(emptyAnswer('Q3'), line('l1', 'x'), true);
    expect(wantsNewMathLine(a)).toBe(false);
    a = markNextMathLine(a);
    expect(wantsNewMathLine(a)).toBe(true);
    const snapshot = a;
    a = setMathLine(a, line('l2', 'y'), true);
    expect(wantsNewMathLine(a)).toBe(false);
    expect(wantsNewMathLine(snapshot)).toBe(true);
    expect(a.blocks[0].kind === 'math' && a.blocks[0].lines.length).toBe(2);
  });

  it('knows when a question is answered, and clears', () => {
    const a = appendText(emptyAnswer('Q1'), 'Yes.', meta).answer;
    expect(isAnswered(a)).toBe(true);
    expect(isAnswered(clearAnswer(a))).toBe(false);
  });
});
