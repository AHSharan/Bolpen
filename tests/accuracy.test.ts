import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { AREAS, PHRASES } from '../web/src/accuracy/phrases';
import { plainLatex, runAll, runInTurns, runPhrase, score } from '../web/src/accuracy/score';
import { wordAccuracy, type Recording } from '../web/src/accuracy/voice-score';
import { parseMathLine } from '../web/src/interpreter/math';

// The accuracy check (see the Accuracy page). 150 phrases as Chrome writes speech, each with the
// right result worked out by hand; Bolpen must get at least 95% exactly right. Sessions recorded
// with a real voice on the Accuracy page (tests/accuracy/recordings) are replayed too: a phrase
// that came out right when it was recorded must still come out right.

describe('accuracy: 150 phrases', () => {
  const results = runAll();
  const s = score(results);

  it('has 150 phrases across every area, none repeated', () => {
    expect(PHRASES).toHaveLength(150);
    expect(new Set(PHRASES.map((p) => `${p.lang ?? 'en'}|${p.say}`)).size).toBe(150);
    expect(s.byArea.map((a) => a.area)).toEqual(AREAS);
  });

  it('scores at least 95%', () => {
    const misses = results.filter((r) => !r.pass).map((r) => `${r.phrase.say}\n  want: ${r.want}\n  got:  ${r.got}`);
    expect(s.percent, misses.join('\n')).toBeGreaterThanOrEqual(95);
  });

  it('run a few at a time, so the page stays responsive: the same results, in the same order', () => {
    const turns: (() => void)[] = [];
    let got: typeof results | null = null;
    runInTurns((r) => (got = r), { later: (f) => void turns.push(f), budgetMs: 0 });
    // Nothing runs until the page has been drawn and gives it a turn.
    expect(turns).toHaveLength(1);
    let n = 0;
    while (turns.length) {
      turns.shift()!();
      n++;
    }
    expect(n).toBe(150);
    expect(got).toEqual(results);
  });

  it('stops when the page is left', () => {
    const turns: (() => void)[] = [];
    let done = false;
    const stop = runInTurns(() => (done = true), { later: (f) => void turns.push(f), budgetMs: 0 });
    turns.shift()!();
    stop();
    while (turns.length) turns.shift()!();
    expect(done).toBe(false);
  });

  it('scores a wrong result as wrong', () => {
    const p = PHRASES.find((x) => x.say === 'next question')!;
    expect(runPhrase(p, 'previous question').pass).toBe(false);
    expect(runPhrase(p, 'the next question is hard full stop').pass).toBe(false);
  });
});

describe('fixes found by the accuracy check', () => {
  it('"percent of" keeps the word "of"', () => {
    const r = parseMathLine('50 percent of 80 equals 40');
    expect(r.ok && plainLatex(r.latex)).toBe('50\\%of80=40');
  });
  it('a quantity named in words, then its value', () => {
    const latex = (s: string) => {
      const r = parseMathLine(s);
      return r.ok ? r.latex : r.hint;
    };
    expect(latex('area equals pi r square')).toBe('\\text{Area}=\\pi r^{2}');
    expect(latex('volume equals l b h')).toBe('\\text{Volume}=lbh');
    expect(latex('perimeter equals 2 into l plus b')).toBe('\\text{Perimeter}=2\\times l+b');
    // Names that are maths stay maths.
    expect(latex('theta equals 30 degrees')).toBe('\\theta=30^{\\circ}');
    expect(latex('x equals 4')).toBe('x=4');
  });
});

describe('word accuracy of what Chrome heard', () => {
  it('counts words heard right, ignoring case and punctuation', () => {
    expect(wordAccuracy('the sky is blue full stop', 'The sky is blue full stop.')).toBe(100);
    expect(wordAccuracy('the sky is blue full stop', 'the sky is glue full stop')).toBeCloseTo(83.3, 1);
    expect(wordAccuracy('next question', '')).toBe(0);
  });
});

describe('real-voice sessions, replayed', () => {
  const dir = new URL('./accuracy/recordings/', import.meta.url);
  const files = readdirSync(dir).filter((f) => f.endsWith('.json'));
  if (!files.length) it('none recorded yet', () => expect(files).toEqual([]));
  else it.each(files)('%s: everything that was right is still right', (f) => {
    const rec = JSON.parse(readFileSync(new URL(f, dir), 'utf8')) as Recording;
    const broken = rec.takes
      .filter((t) => t.pass)
      .filter((t) => {
        const p = PHRASES.find((x) => x.say === t.say && (x.lang ?? 'en') === (t.lang ?? 'en'));
        return p && !runPhrase(p, t.heard).pass;
      })
      .map((t) => `${t.say} (heard "${t.heard}")`);
    expect(broken).toEqual([]);
  });
});
