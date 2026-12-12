import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Maths that can be read two ways: Bolpen writes the likelier reading, asks "say 1 or 2", and
// rewrites the line with the answer. Runs the exam state the way exam-flow.test.ts does.
vi.hoisted(() => {
  const g = globalThis as any;
  g.location ??= { pathname: '/exam', hash: '' };
  g.history ??= { pushState() {}, replaceState() {} };
  g.addEventListener ??= () => {};
  g.removeEventListener ??= () => {};
  g.scrollTo ??= () => {};
  g.cancelAnimationFrame ??= () => {};
  g.document ??= { documentElement: { dataset: {}, style: { setProperty() {} } } };
  g.window ??= g;
});

vi.mock('../web/src/trust/db', () => ({
  saveSession: async () => {},
  loadSession: async () => null,
  clearSession: async () => {},
  putAudio: async () => {},
  getAudio: async () => undefined,
  allAudio: async () => [],
  outboxStore: { all: async () => [], has: async () => false, put: async () => {}, remove: async () => {} },
}));

import { findAmbiguity, likelyReading } from '../web/src/interpreter/math/ambiguity';
import { parseMathLine } from '../web/src/interpreter/math';
import { mathLines } from '../web/src/state/editor';
import { chip, resetExamState, session, startSession, submitTyped, whenIdle } from '../web/src/state/exam';
import { choice } from '../web/src/state/exam-edit';
import { defaultSetup } from '../web/src/state/setup';
import { route } from '../web/src/router';

const tex = (words: string) => {
  const r = parseMathLine(words);
  return r.ok ? r.latex.replace(/\\left|\\right|\s/g, '') : `FAILED: ${r.hint}`;
};
const QUADRATIC = 'x equals minus b plus or minus root of b squared minus 4 a c over 2 a';
const ROOTS = 'minus 2 plus minus root 64 by 2';

describe('readings that need a question', () => {
  it('the quadratic formula said without "end root" or "all over": two questions, then the formula', () => {
    const first = findAmbiguity(QUADRATIC)!;
    expect(first.kind).toBe('root');
    expect(first.question).toBe('Is the root over b squared only, or over b squared minus 4 a c? Say 1 or 2.');
    expect(tex(first.words[0])).toContain('\\sqrt{b^{2}}-4a');
    const second = findAmbiguity(first.words[1])!;
    expect(second.kind).toBe('over');
    expect(tex(second.words[1])).toBe('x=\\frac{-b\\pm\\sqrt{b^{2}-4ac}}{2a}');
    expect(tex(second.words[0])).toBe('x=-b\\pm\\frac{\\sqrt{b^{2}-4ac}}{2a}');
    expect(findAmbiguity(second.words[1])).toBeNull();
    expect(tex(likelyReading(QUADRATIC))).toBe('x=\\frac{-b\\pm\\sqrt{b^{2}-4ac}}{2a}');
  });

  it('"minus 2 plus minus root 64 by 2": only the over is asked', () => {
    const a = findAmbiguity(ROOTS)!;
    expect(a.kind).toBe('over');
    expect(a.options).toEqual(['only root 64 by 2', 'all of it by 2']);
    expect(tex(a.words[1])).toBe('\\frac{-2\\pm\\sqrt{64}}{2}');
    expect(tex(a.words[0])).toBe('-2\\pm\\frac{\\sqrt{64}}{2}');
  });

  it('"under root … end root" and "all over" are never asked about', () => {
    for (const w of [
      'x equals minus b plus or minus under root b squared minus 4 a c end root all over 2 a',
      'x equals minus b plus or minus under root b squared minus 4 a c end root',
      'a plus b all over 2',
      'x by 2',
      'root of open bracket x plus 1 close bracket minus 3',
      'x square plus 2 x minus 15 equals 0',
      'a by b plus c by d equals 1',
    ])
      expect(findAmbiguity(w), w).toBeNull();
  });
});

describe('asking in the exam', () => {
  beforeEach(async () => {
    resetExamState({ keepListening: true });
    route.value = '/exam';
    await startSession(defaultSetup(), null);
    submitTyped('maths mode');
    await whenIdle();
  });
  afterEach(() => resetExamState({ keepListening: true }));

  const lines = () => mathLines(session.value!.answers[session.value!.paper.questions[0].id]);

  it('writes the likelier reading in amber, asks, and ends as the formula after the answers', async () => {
    submitTyped(QUADRATIC);
    await whenIdle();
    expect(choice.value?.prompt).toContain('Say 1 or 2');
    expect(chip.value?.kind).toBe('hint');
    submitTyped('2');
    await whenIdle();
    expect(choice.value?.prompt).toContain('or all of it');
    submitTyped('2');
    await whenIdle();
    expect(choice.value).toBeNull();
    expect(lines()).toHaveLength(1);
    expect(lines()[0].latex.replace(/\\left|\\right|\s/g, '')).toBe('x=\\frac{-b\\pm\\sqrt{b^{2}-4ac}}{2a}');
    const logged = session.value!.events.filter((e) => e.type === 'edit' && (e.data as any).op === 'math_reading');
    expect(logged.map((e) => (e.data as any).chose)).toEqual([2, 2]);
  });

  it('answer 1 keeps only the last term over the denominator', async () => {
    submitTyped(ROOTS);
    await whenIdle();
    submitTyped('1');
    await whenIdle();
    expect(lines()[0].latex.replace(/\\left|\\right|\s/g, '')).toBe('-2\\pm\\frac{\\sqrt{64}}{2}');
  });
});

describe('"is" between maths', () => {
  it('means equals, and never joins two numbers', () => {
    expect(tex('the square root of 64 is 8')).toBe('\\sqrt{64}=8');
    expect(tex('x is 5')).toBe('x=5');
    expect(tex('x squared is minus 3 plus y')).toBe('x^{2}=-3+y');
    expect(tex('2 then 3')).not.toContain('23');
    expect(tex('the value of x is 5')).not.toBe('x=5');
  });
});

describe('"root" meaning a solution', () => {
  it('stays a word', () => {
    for (const w of ['the first root is 3', 'the roots are 2 and 3', 'both roots are real', 'the other root is minus 5', 'root of the equation is 4', 'two roots']) {
      const r = parseMathLine(w);
      expect(r.ok ? r.latex : `FAILED ${r.hint}`, w).not.toContain('sqrt');
      expect(r.ok ? r.latex : `FAILED ${r.hint}`, w).toMatch(/root/i);
    }
    expect(tex('the square root of 64 is 8')).toBe('\\sqrt{64}=8');
    expect(tex('the other root is minus 5')).toBe('\\text{Theotherrootis}-5');
    expect(tex('two root 3')).toBe('2\\sqrt{3}');
    expect(tex('x equals root 5')).toBe('x=\\sqrt{5}');
  });
});

describe('an equation of its own starts a new line', () => {
  it('splits equations said in one breath only in the clear case', async () => {
    const { splitEquations, startsOwnEquation } = await import('../web/src/interpreter/math');
    expect(splitEquations('a equals 1 b equals 2')).toEqual(['a equals 1', 'b equals 2']);
    expect(splitEquations('a equals 1 b equals 2 c equals 3')).toEqual(['a equals 1', 'b equals 2', 'c equals 3']);
    expect(splitEquations('x equals 2 y plus 3')).toEqual(['x equals 2 y plus 3']);
    expect(splitEquations('x square plus 2 x minus 15 equals 0')).toEqual(['x square plus 2 x minus 15 equals 0']);
    expect(startsOwnEquation('a equals 1', 'b equals 2')).toBe(true);
    expect(startsOwnEquation('x squared plus 5 x', 'plus 6 equals 0')).toBe(false);
    expect(startsOwnEquation('x equals 5', 'minus 3 equals 2')).toBe(false);
    expect(startsOwnEquation('x equals minus b plus or minus root of b squared minus 4 a c', 'over 2 a')).toBe(false);
  });
});

describe('new lines in the exam', () => {
  beforeEach(async () => {
    resetExamState({ keepListening: true });
    route.value = '/exam';
    await startSession(defaultSetup(), null);
    submitTyped('maths mode');
    await whenIdle();
  });
  afterEach(() => resetExamState({ keepListening: true }));
  const lines = () => mathLines(session.value!.answers[session.value!.paper.questions[0].id]).map((l) => l.latex.replace(/\\left|\\right|\s/g, ''));

  it('"a equals 1 b equals 2" in one breath, or one after the other, gives two lines', async () => {
    submitTyped('a equals 1 b equals 2');
    await whenIdle();
    expect(lines()).toEqual(['a=1', 'b=2']);
    submitTyped('c equals 3');
    await whenIdle();
    expect(lines()).toEqual(['a=1', 'b=2', 'c=3']);
    submitTyped('plus 4');
    await whenIdle();
    expect(lines()).toEqual(['a=1', 'b=2', 'c=3+4']);
  });

  it('Hindi maths is written as maths in the exam', async () => {
    submitTyped('x का वर्ग प्लस 3 बराबर 12');
    await whenIdle();
    expect(lines()).toEqual(['x^{2}+3=12']);
  });

  it('"next step" and "new line" inside a maths sentence start a new line', async () => {
    submitTyped('x squared plus 2 x next step plus 3');
    await whenIdle();
    expect(lines()).toEqual(['x^{2}+2x', '3']);
    submitTyped('minus 1 new line x squared equals 9 next step');
    await whenIdle();
    expect(lines()).toEqual(['x^{2}+2x', '3-1', 'x^{2}=9']);
    submitTyped('plus 0');
    await whenIdle();
    expect(lines()).toEqual(['x^{2}+2x', '3-1', 'x^{2}=9', '0']);
  });
});

describe('integrals with limits, and logs with a base', () => {
  it('writes the limits and the base', () => {
    expect(tex('integral from 0 to 1 of x squared dx')).toBe('\\int_{0}^{1}x^{2}\\,dx');
    expect(tex('integral from minus 1 to 2 of x d x')).toBe('\\int_{-1}^{2}x\\,dx');
    expect(tex('integral of x squared dx')).toBe('\\intx^{2}\\,dx');
    expect(tex('log base 2 of 8')).toBe('\\log_{2}8');
    expect(tex('log base 2 of 8 equals 3')).toBe('\\log_{2}8=3');
    const r = parseMathLine('integral from 0 to 1 of x squared dx');
    expect(r.ok && r.spoken).toBe('the integral from zero to one of x squared d x');
  });
});

describe('plotting over a range', () => {
  it('"plot … from minus 3 to 3" plots that range', async () => {
    const { parseDiagramCommand } = await import('../web/src/interpreter/diagram/parser');
    const { applyOp } = await import('../web/src/interpreter/diagram/scene-ops');
    const { emptyScene } = await import('../shared/scene');
    const p = parseDiagramCommand('plot y equals x squared minus 4 from minus 3 to 3');
    expect(p.ok && p.op).toEqual({ op: 'plot', words: 'y equals x squared minus 4', xmin: -3, xmax: 3 });
    const r = applyOp(emptyScene(), (p as any).op);
    const plot = r.ok && r.scene.items.find((i) => i.kind === 'plot');
    expect(plot && [plot.xmin, plot.xmax]).toEqual([-3, 3]);
    const wide = parseDiagramCommand('plot y equals x from minus 10 to 10');
    const w = applyOp(emptyScene(), (wide as any).op);
    expect(w.ok && w.scene.frame.kind === 'axes' && [w.scene.frame.xmin, w.scene.frame.xmax]).toEqual([-10, 10]);
    expect(parseDiagramCommand('plot y equals x square minus 4').ok && (parseDiagramCommand('plot y equals x square minus 4') as any).op).toEqual({ op: 'plot', words: 'y equals x square minus 4' });
  });
});

describe('Hindi maths', () => {
  it('"x का वर्ग प्लस 3 बराबर 12" is x² + 3 = 12', async () => {
    const { interpret } = await import('../web/src/interpreter');
    for (const lang of ['en', 'hi'] as const) {
      for (const said of ['x का वर्ग प्लस 3 बराबर 12', 'एक्स का वर्ग प्लस 3 बराबर 12']) {
        const i = interpret(said, { mode: 'maths', lang, paused: false, awaiting: null, spelling: false });
        expect(i.type, `${lang} ${said}`).toBe('content_math');
        expect(i.type === 'content_math' && tex(i.words), `${lang} ${said}`).toBe('x^{2}+3=12');
      }
    }
  });
});
