import { describe, expect, it } from 'vitest';
import { keptList, keepList, questionLine, savedFlash, saved } from '../web/src/state/teacher';
import { parsePaper } from '../web/src/paper/parse';

describe("the teacher's papers and exams after Save", () => {
  it('keeps the last list and adds the saved one at once, with a message', () => {
    keepList('paper', [{ id: 'p1' } as any]);
    saved('paper', { id: 'p2', title: 'Light' } as any, 'Saved "Light".');
    expect(keptList('paper')!.map((p) => p.id)).toEqual(['p1', 'p2']);
    expect(savedFlash.value).toEqual({ kind: 'paper', id: 'p2', text: 'Saved "Light".' });
    expect(keptList('exam')).toBeNull();
  });

  it('describes a question in plain words, not the paper format', () => {
    const { paper, key } = parsePaper('Q1 [2 marks] [lang: hi] [mode: mcq]: Pick.\noptions: A) x | B) y\nanswer: B\nQ2 [1 marks]: Explain.');
    expect(questionLine(paper.questions[0], key.Q1)).toBe('2 marks · Multiple choice · हिंदी · answer B');
    expect(questionLine(paper.questions[1])).toBe('1 mark · Written · English');
  });
});

import { supportNeeds } from '../web/src/state/teacher';

describe('a student card in Set an exam', () => {
  it('shows every support need, not only extra time', () => {
    const s = { id: 's', name: 'A', roll: '1', group: '10 A', compensatory: true, lang: 'hi', access: { textSize: 'large', readAloud: true } } as any;
    expect(supportNeeds(s)).toEqual(['Extra time 20 min per hour', 'Large print 18 pt', 'Questions read aloud', 'Answers in हिंदी']);
    expect(supportNeeds({ ...s, compensatory: false, lang: 'en', access: undefined })).toEqual([]);
  });
});
