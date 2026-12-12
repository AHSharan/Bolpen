import { describe, expect, it } from 'vitest';
import { countTouches, coverSummary } from '../shared/cover';
import type { BolpenEvent, SessionHeader } from '../shared/events';
import { coverFlags, coverLine } from '../web/src/ui/sheet/flags';

// The answer sheet's one-line summary, from the signed record alone.

let n = 0;
const ev = (type: BolpenEvent['type'], data: Record<string, unknown> = {}): BolpenEvent => ({ seq: n++, ts: '2026-12-13T10:00:00.000Z', monoMs: 0, type, questionId: 'Q1', data, prevHash: '', hash: '' });
const header = { durationMin: 30, compensatoryMin: 0 } as SessionHeader;
const line = (...events: BolpenEvent[]) => coverLine(coverSummary({ events, header }), countTouches(events));
const flags = (...events: BolpenEvent[]) => coverFlags(coverSummary({ events, header }));

describe('the cover summary in one line', () => {
  it('"Voice, 0 flags" for an exam spoken from start to end, buttons pressed or not', () => {
    expect(line(ev('utterance'), ev('typed_input', { via: 'tap' }))).toBe('Voice, 0 flags');
  });
  it('says when anything was typed, or when the guide played the lines', () => {
    expect(line(ev('utterance'), ev('typed_input'))).toBe('Voice and typing, 0 flags');
    expect(line(ev('typed_input'))).toBe('Typing, 0 flags');
    expect(line(ev('typed_input', { via: 'guide' }))).toBe('Guided demo, 0 flags');
  });
  it('each kind of thing to look at is one flag, with how often', () => {
    const events = [ev('utterance'), ev('focus_lost'), ev('focus_lost'), ev('paste_blocked'), ev('blocked_request')];
    expect(line(...events)).toBe('Voice, 3 flags');
    expect(flags(...events)).toEqual(['left the exam window 2 times', 'asked for an answer 1 time (refused)', 'tried to paste 1 time (blocked)']);
    expect(line(ev('utterance'), ev('paste_blocked'))).toBe('Voice, 1 flag');
  });
  it('leaving the waiting room before the start is not a flag, nor is a refresh', () => {
    expect(flags(ev('focus_lost', { beforeStart: true }), ev('session_resumed'))).toEqual([]);
  });
});
