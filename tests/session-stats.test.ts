import { describe, expect, it } from 'vitest';
import { countTouches, countWords, drawingLine, sessionStats, touchesLine, typedLine } from '../shared/cover';
import type { BolpenEvent } from '../shared/events';

let n = 0;
function ev(type: BolpenEvent['type'], data: Record<string, unknown> = {}, utteranceId?: string, monoMs = 0): BolpenEvent {
  return { seq: n++, ts: '2026-12-12T10:00:00.000Z', monoMs, type, questionId: 'q1', data, utteranceId, prevHash: '', hash: '' };
}
const say = (id: string, endMs = 1000) => ev('utterance', { transcript: 'x', endMs }, id, endMs);

describe('the cover summary says it once, and plainly', () => {
  it('typing is one line: buttons pressed and the guided demo are not typing', () => {
    const line = (...e: BolpenEvent[]) => typedLine(countTouches(e));
    expect(line(say('u1'))).toBe('No');
    expect(line(ev('typed_input', { via: 'tap' }), ev('command', { command: 'goto', via: 'click' }))).toBe('No');
    expect(line(ev('typed_input'), ev('typed_input'), ev('keyboard_edit'))).toBe('Yes: 2 lines typed, 1 keyboard edit');
    expect(line(ev('typed_input', { via: 'guide' }), ev('typed_input', { via: 'guide' }))).toBe('No (2 lines were played by the guided demo)');
  });

  it('the number of drawing commands is the number listed under the diagrams', () => {
    const steps = (k: number) => Array.from({ length: k }, (_, i) => ({ utteranceId: `u${i}`, explanation: 'drew' }));
    const answers = (...k: number[]) => Object.fromEntries(k.map((c, i) => [`Q${i}`, { questionId: `Q${i}`, blocks: [{ kind: 'diagram', id: 'd', scene: {}, steps: steps(c) }] }])) as never;
    const ops = (k: number) => Array.from({ length: k }, () => ev('diagram_op', { ok: true }));
    expect(drawingLine({ answers: {}, events: [] })).toBe('None');
    expect(drawingLine({ answers: answers(3, 2), events: ops(5) })).toBe('5 drawing commands, listed under each diagram');
    expect(drawingLine({ answers: answers(1), events: ops(3) })).toBe('1 drawing command, listed under each diagram (2 more undone, or drew nothing)');
  });
});

describe('session stats', () => {
  it('counts words, commands, fixes and speed from spoken lines', () => {
    const e = [
      say('u1', 1000),
      ev('content_append', { text: 'the cell has a nucleus', uncertain: [{}] }, 'u1', 1040),
      say('u2', 2000),
      ev('edit', { op: 'undo' }, 'u2', 2020),
      say('u3', 3000),
      ev('command', { command: 'goto', via: 'voice' }, 'u3', 3100),
      ev('session_resumed'),
    ];
    const s = sessionStats(e);
    expect(s.words).toEqual({ spoken: 5, typed: 0 });
    expect(s.commands.spoken).toBe(2);
    expect(s.fixes.spoken).toBe(1);
    expect(s.unclear.asked).toBe(1);
    expect(s.refreshes).toBe(1);
    expect(s.speed).toMatchObject({ lines: 3, source: 'spoken', averageMs: 53, p95Ms: 100 });
    expect(s.touches.total).toBe(0);
    expect(touchesLine(0)).toBe('Hands-free · 0 touches');
  });

  it('counts keyboard and mouse use, but not voice commands', () => {
    const t = countTouches([
      ev('typed_input', { via: 'guide' }),
      ev('typed_input', {}),
      ev('keyboard_edit', {}),
      ev('command', { command: 'goto', via: 'click' }),
      ev('command', { command: 'goto', via: 'voice' }),
      ev('paste_blocked', {}),
    ]);
    expect(t).toMatchObject({ total: 5, typed: 1, guided: 1, keyboardEdits: 1, clicks: 1, blocked: 1 });
    expect(touchesLine(1)).toBe('Keyboard or mouse · 1 touch');
  });

  it('shows a sensible empty result for an old record', () => {
    const s = sessionStats([ev('session_start')]);
    expect(s.speed).toBeNull();
    expect(s.words).toEqual({ spoken: 0, typed: 0 });
    expect(countWords('a = b .')).toBe(2);
  });
});
