import { describe, expect, it } from 'vitest';
import { interpret } from '../web/src/interpreter';
import { formatSpoken } from '../web/src/interpreter/text';
import { parseMathLine } from '../web/src/interpreter/math';
import { parseDiagramCommand } from '../web/src/interpreter/diagram/parser';
import type { Ctx } from '../web/src/interpreter/types';

// Every utterance must be handled well inside speech recognition's own delay, even long ones.
const ctx: Ctx = { mode: 'text', lang: 'en', paused: false, awaiting: null, spelling: false };
const LONG =
  'sunlight is a mixture of many colours comma and when it enters our atmosphere the tiny molecules of nitrogen and oxygen scatter the shorter wavelengths far more than the longer ones comma so blue light reaches our eyes from every part of the sky while the red light mostly passes straight through full stop';

// Median of many runs after a warm-up, so a busy CI machine or a garbage-collection pause
// cannot fail the check. The limits sit far below speech recognition's own delay (about 300 ms).
function time(fn: () => void, runs = 25): number {
  for (let k = 0; k < 5; k++) fn();
  const samples: number[] = [];
  for (let k = 0; k < runs; k++) {
    const t = performance.now();
    fn();
    samples.push(performance.now() - t);
  }
  samples.sort((a, b) => a - b);
  return samples[Math.floor(runs / 2)];
}

describe('speed per utterance', () => {
  it('a long dictated sentence (with science checking) takes under 40 ms', () => {
    const ms = time(() => formatSpoken(interpret(LONG, ctx).type === 'content_text' ? LONG : '', 'en', { capitalizeFirst: true, science: true }));
    expect(ms).toBeLessThan(40);
  });
  it('a long maths line with words takes under 40 ms', () => {
    const ms = time(() => parseMathLine('by Pythagoras theorem comma in triangle ABC right angled at B comma AC square equals AB square plus BC square equals 36 plus 64 equals 100 so AC equals 10 centimetres'));
    expect(ms).toBeLessThan(40);
  });
  it('a diagram command takes under 10 ms', () => {
    const ms = time(() => parseDiagramCommand('can you please draw a circle with centre at E5 and radius 3 centimetres'));
    expect(ms).toBeLessThan(10);
  });
});
