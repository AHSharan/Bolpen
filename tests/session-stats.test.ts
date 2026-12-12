import { describe, expect, it } from 'vitest';
import { countTouches, countWords, sessionStats, touchesLine } from '../shared/cover';
import type { BolpenEvent } from '../shared/events';

let n = 0;
function ev(type: BolpenEvent['type'], data: Record<string, unknown> = {}, utteranceId?: string, monoMs = 0): BolpenEvent {
  return { seq: n++, ts: '2026-12-12T10:00:00.000Z', monoMs, type, questionId: 'q1', data, utteranceId, prevHash: '', hash: '' };
}
const say = (id: string, endMs = 1000) => ev('utterance', { transcript: 'x', endMs }, id, endMs);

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
