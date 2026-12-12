import type { CoverSummary, Touches } from '@shared/cover';

// The cover summary in one line, "Voice, 0 flags": how the answers were given, and how many
// things an examiner may want to look at. A flag is something that happened, never a verdict:
// the details say what, in the record's own numbers.

const times = (n: number) => `${n} ${n === 1 ? 'time' : 'times'}`;

/** How the answers were given. The guided demo's own lines are not the candidate's voice. */
export function howGiven(c: Pick<CoverSummary, 'voiceUtterances'>, t: Pick<Touches, 'typed' | 'keyboardEdits' | 'guided'>): string {
  const typed = t.typed + t.keyboardEdits > 0;
  if (c.voiceUtterances && typed) return 'Voice and typing';
  if (c.voiceUtterances) return 'Voice';
  if (typed) return 'Typing';
  return t.guided ? 'Guided demo' : 'Nothing said';
}

export function coverFlags(c: CoverSummary): string[] {
  return [
    c.focusLost ? `left the exam window ${times(c.focusLost)}` : '',
    c.blockedRequests ? `asked for an answer ${times(c.blockedRequests)} (refused)` : '',
    c.pasteAttempts ? `tried to paste ${times(c.pasteAttempts)} (blocked)` : '',
    c.copyBlocked ? `tried to copy or drop text ${times(c.copyBlocked)} (blocked)` : '',
    c.leaveBlocked ? `tried to go back or close the tab ${times(c.leaveBlocked)}` : '',
    c.unlockFailures ? `typed a wrong unlock code ${times(c.unlockFailures)}` : '',
    c.cameraOff ? `camera went off ${times(c.cameraOff)}` : '',
  ].filter(Boolean);
}

/** "Voice, 0 flags", or "Voice, 2 flags". */
export function coverLine(c: CoverSummary, t: Touches): string {
  const n = coverFlags(c).length;
  return `${howGiven(c, t)}, ${n} ${n === 1 ? 'flag' : 'flags'}`;
}
