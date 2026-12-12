import { loadSession, clearSession, type StoredSession } from '../trust/db';
import { submitExam, uploadState } from '../trust/submit';
import { accounts, isOwn, type Account } from './account';
import { whenSlashes } from './centre';
import { clockNow, resetExamState, session } from './exam';

// The exam saved on this computer, and whose it is. A computer is shared: the next student must
// never be put into the last one's exam, and must be told why the computer is still busy.

export interface OpenExam {
  /** The signed-in student's own exam (or nobody is signed in, and it is named instead). */
  mine: boolean;
  /** A sample or practice exam: nothing is handed in when it is closed. */
  practice: boolean;
  name: string;
  roll: string;
  title: string;
  /** What is open, and why the computer is not free: shown above the buttons. */
  heading: string;
  reason: string;
  /** Closing it is offered: never for the student's own exam that is still running. */
  canLeave: boolean;
  /** Asked before closing it: what happens to the answers. */
  ask: string;
}

const written = (s: StoredSession) => Object.values(s.answers).some((a) => a.blocks.length > 0 || !!a.choice || !!a.choices?.length || !!a.number);

/**
 * The exam that is open, in words, or null when none is. `examId` is the exam a candidate is
 * logging in to: with nobody signed in, an exam left open from another one is not theirs.
 */
export function describeOpen(s: StoredSession | null, me: Account | undefined, now = Date.now(), examId?: string): OpenExam | null {
  if (!s || s.submitted || s.header.kind === 'notebook') return null;
  const practice = !s.centre;
  const mine = me ? isOwn(s, me) : !examId || s.centre?.examId === examId;
  const name = s.header.candidate.name;
  const title = s.centre?.title ?? s.header.paperTitle;
  const over = !s.waiting && clockNow(s, now) >= s.endsAtMs;
  const ends = new Date(s.endsAtMs).toISOString();
  const whose = mine && me ? 'Your' : `${name}'s`;
  const heading = practice
    ? mine && me
      ? 'A practice exam is open on this computer.'
      : `${name}'s practice exam is open on this computer.`
    : `${whose} exam "${title}" is open on this computer.`;
  const reason = s.waiting
    ? 'It has not started: it is waiting for the invigilator.'
    : over
      ? `Its time ended (${whenSlashes(ends, new Date(now))}) and it was not submitted.`
      : `It was not submitted. Its time ends ${whenSlashes(ends, new Date(now)).replace(/^T/, 't')}.`;
  const handsIn = !practice && !s.waiting && written(s);
  return {
    mine,
    practice,
    name,
    roll: s.header.candidate.roll,
    title,
    heading,
    reason,
    canLeave: !mine || practice || !!s.waiting || over,
    ask: handsIn
      ? `Leave ${mine && me ? 'your' : whose} exam? The answers are handed in as they are now, and cannot be changed after.`
      : practice
        ? `Leave ${mine && me ? 'the' : whose} practice exam? Its answers are not kept.`
        : `Leave ${mine && me ? 'your' : whose} exam? Nothing has been written in it.`,
  };
}

/** The exam saved on this computer, if it was not submitted. */
export async function openExam(examId?: string): Promise<OpenExam | null> {
  return describeOpen(session.peek() ?? (await loadSession()), accounts.peek().student, Date.now(), examId);
}

/**
 * Frees the computer (after the student said yes). A centre exam with answers in it is handed in
 * first, so nobody's words are ever lost; a sample, or an exam with nothing written, is just closed.
 * Returns false when the answers could not be saved for sending: the exam then stays here.
 */
export async function leaveExam(): Promise<boolean> {
  const s = session.peek() ?? (await loadSession());
  if (!s) return true;
  if (!s.submitted && s.centre && !s.waiting && written(s)) {
    const over = clockNow(s, Date.now()) >= s.endsAtMs;
    session.value = s;
    await submitExam({ auto: over, ...(over ? {} : { endedBy: 'closed' as const }) });
    if (uploadState.peek().status === 'failed') return false;
  }
  resetExamState({ keepListening: true });
  await clearSession();
  return true;
}
