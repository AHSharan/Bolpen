import { computed, signal } from '@preact/signals';
import type { AccessProfile } from '@shared/access';
import { BOARD_LOCK } from '@shared/centre';
import { sha256Hex } from '@shared/hash';
import { extractDigits } from '../interpreter/numbers';
import { earcon } from '../speech/earcons';
import { speak, stopSpeaking } from '../speech/speaker';
import { hasRecognition } from '../speech/support';
import { loadSetup } from './setup';
import { announce, currentQuestion, doSubmit, engine, log, resumeSession, session, showChip, startListening } from './exam';
import { changeAccess } from './prefs';

// Lock mode. The exam runs in full screen; leaving it (Esc, another tab, Alt+Tab, the window
// losing focus) covers the exam at once and stops listening, until the invigilator unlocks it.
// In an exam set by the centre only the invigilator's board unlocks it (and can lock, start and
// end every computer); a single-laptop exam unlocks with its start code typed on the laptop.
// A website cannot stop the student from leaving (only a kiosk browser can): Bolpen notices,
// locks and records each time.

/** The part of the exam the lock and the invigilator's pause change. */
export interface GuardState {
  /** Locked since `at` (ms), and why. */
  locked?: { at: number; reason: string };
  /** Paused by the invigilator since `at`: the clock is stopped. */
  held?: { at: number };
}

export type UnlockHow = 'code' | 'invigilator';

export type GuardInput = { kind: 'left'; reason: string } | { kind: 'unlock'; how: UnlockHow } | { kind: 'pause' } | { kind: 'resume' };

export type GuardChange =
  | { kind: 'locked'; reason: string }
  | { kind: 'unlocked'; how: UnlockHow; reason: string; lockedMs: number }
  | { kind: 'held' }
  | { kind: 'released'; heldMs: number };

/**
 * The state machine. Leaving locks (once: leaving again while locked changes nothing); only an
 * unlock opens it, and says how long it was locked. The invigilator's pause is separate: it can
 * be on while locked, and unlocking does not resume it.
 */
export function guardStep(state: GuardState, input: GuardInput, at: number): { state: GuardState; change: GuardChange | null } {
  switch (input.kind) {
    case 'left':
      if (state.locked) return { state, change: null };
      return { state: { ...state, locked: { at, reason: input.reason } }, change: { kind: 'locked', reason: input.reason } };
    case 'unlock': {
      if (!state.locked) return { state, change: null };
      const { locked, ...rest } = state;
      return { state: rest, change: { kind: 'unlocked', how: input.how, reason: locked.reason, lockedMs: Math.max(0, at - locked.at) } };
    }
    case 'pause':
      if (state.held) return { state, change: null };
      return { state: { ...state, held: { at } }, change: { kind: 'held' } };
    case 'resume': {
      if (!state.held) return { state, change: null };
      const { held, ...rest } = state;
      return { state: rest, change: { kind: 'released', heldMs: Math.max(0, at - held.at) } };
    }
  }
}

/** Leaving the window, a tab and full screen often come together (Ctrl+Tab): counted once. */
export const LEAVE_DEBOUNCE_MS = 1500;
/** After this many wrong codes in a row, the lock screen waits before taking another. */
export const CODE_TRIES = 3;
export const CODE_WAIT_MS = 30_000;

/** Why the exam locked, in words for the lock screen, the record and the invigilator's board. */
export const REASONS = {
  fullscreen: 'left full screen',
  tab: 'switched to another tab',
  window: 'left the exam window',
  reload: 'reloaded or closed the exam page',
} as const;
export { BOARD_LOCK } from '@shared/centre';

/** Lock mode is on for the open exam (never for a notebook, never after submitting). */
export const lockMode = computed(() => {
  const s = session.value;
  return !!s && !!s.lock && !s.submitted && s.header.kind !== 'notebook';
});
/** The exam is covered: locked, or paused by the invigilator. */
export const blocked = computed(() => {
  const s = session.value;
  return !!s && !s.submitted && !!(s.locked || s.held);
});

let lastLeft = 0;
let quietUntil = 0;
let forSession: string | null = null;

/** True from a start that came while this computer was away until the student is back at it. */
let awayAtStart = false;

/** Counts and waits belong to one exam: a new exam starts afresh. */
function sameExam(id: string) {
  if (forSession === id) return;
  forSession = id;
  lastLeft = 0;
  quietUntil = 0;
  awayAtStart = false;
  codeTries.value = { wrong: 0, waitUntil: 0 };
}

/** Expected focus changes (the browser's camera prompt) are not the student leaving. */
export function ignoreLeavingFor(ms: number) {
  quietUntil = Date.now() + ms;
}

/** The exam window has focus and is visible again. */
export function backAtExam() {
  awayAtStart = false;
}

/** The student left the exam (another window or tab, or out of full screen). Always recorded; in lock mode it locks. */
export async function leftExam(reason: string, opts: { force?: boolean } = {}) {
  const s = session.value;
  if (!s || s.submitted || s.header.kind === 'notebook') return;
  sameExam(s.id);
  const t = Date.now();
  if (!opts.force && (t - lastLeft < LEAVE_DEBOUNCE_MS || t < quietUntil)) return;
  lastLeft = t;
  // Before the start no question is on screen, so leaving is recorded but locks nothing: the
  // invigilator's Start then opens every waiting computer at once. A computer that was away when
  // the exam started (on one laptop, the invigilator's board is in front) is the same until the
  // student comes back to it.
  const before = s.waiting || awayAtStart;
  await log({ type: 'focus_lost', questionId: currentQuestion.value?.id ?? null, data: { why: reason, ...(before ? { beforeStart: true } : {}) } });
  if (s.lock && !before) await applyGuard({ kind: 'left', reason });
}

/** Called when the lock or pause changes, so the live status goes out at once (see live.ts). */
export const guardHooks: { changed?: () => void } = {};

async function applyGuard(input: GuardInput, extra: Record<string, unknown> = {}): Promise<GuardChange | null> {
  const s = session.value;
  if (!s || s.submitted) return null;
  const at = Date.now();
  const { state, change } = guardStep({ locked: s.locked, held: s.held }, input, at);
  if (!change) return null;
  delete s.locked;
  delete s.held;
  if (state.locked) s.locked = state.locked;
  if (state.held) s.held = state.held;
  if (change.kind === 'released') s.endsAtMs += change.heldMs;
  session.value = { ...s };
  const questionId = currentQuestion.value?.id ?? null;
  switch (change.kind) {
    case 'locked':
      stopForLock();
      earcon('blocked');
      await log({ type: 'exam_locked', questionId, data: { reason: change.reason, ...extra } });
      break;
    case 'unlocked':
      await log({ type: 'exam_unlocked', questionId, data: { how: change.how, reason: change.reason, lockedMs: change.lockedMs, ...extra } });
      break;
    case 'held':
      stopForLock();
      await log({ type: 'invigilator_control', questionId, data: { action: 'pause', ...extra } });
      break;
    case 'released':
      await log({ type: 'invigilator_control', questionId, data: { action: 'resume', clockStoppedMs: change.heldMs, ...extra } });
      break;
  }
  guardHooks.changed?.();
  if ((change.kind === 'unlocked' || change.kind === 'released') && !blocked.value) carryOn();
  return change;
}

/** Locked or paused: nothing is heard or read out. */
function stopForLock() {
  stopSpeaking();
  engine.stop();
}

/** Unlocked or resumed: listening again, as before. */
function carryOn() {
  earcon('on');
  if (hasRecognition) void startListening();
}

/** The code the invigilator typed on the lock screen matches this exam's start code. */
async function codeMatches(code: string): Promise<boolean> {
  const s = session.value;
  const digits = extractDigits(code);
  if (!s || !digits) return false;
  if (s.lockCodeHash) return (await sha256Hex(`${s.id}:${digits}`)) === s.lockCodeHash;
  return digits === loadSetup()?.code;
}

/** Wrong codes in a row, and when the lock screen takes codes again. */
export const codeTries = signal<{ wrong: number; waitUntil: number }>({ wrong: 0, waitUntil: 0 });

export type UnlockResult = 'unlocked' | 'wrong' | 'wait' | 'not_locked';

/** The invigilator typed the start code on this laptop (single-laptop exams have no board). */
export async function unlockWithCode(code: string, addMinutes = 0): Promise<UnlockResult> {
  const s = session.value;
  if (!s?.locked) return 'not_locked';
  sameExam(s.id);
  if (Date.now() < codeTries.value.waitUntil) return 'wait';
  if (!(await codeMatches(code))) {
    const wrong = codeTries.value.wrong + 1;
    codeTries.value = { wrong, waitUntil: wrong % CODE_TRIES === 0 ? Date.now() + CODE_WAIT_MS : 0 };
    await log({ type: 'unlock_failed', questionId: currentQuestion.value?.id ?? null, data: { tries: wrong } });
    return 'wrong';
  }
  codeTries.value = { wrong: 0, waitUntil: 0 };
  await applyGuard({ kind: 'unlock', how: 'code' });
  if (addMinutes > 0) await addTime(addMinutes, 'laptop');
  showChip('Unlocked by your invigilator.', 'info');
  return 'unlocked';
}

/** The invigilator locked this computer from the live board. */
export async function lockFromBoard(controlId: string) {
  await applyGuard({ kind: 'left', reason: BOARD_LOCK }, { controlId });
}

/**
 * The invigilator started the exam (every waiting computer at once). The clock counts from the
 * server's start time, so every candidate's exam ends together; skewMs is the server's clock
 * minus this computer's.
 */
export async function startFromBoard(startedAt: string, skewMs: number) {
  const s = session.value;
  const at = Date.parse(startedAt);
  if (!s || !s.waiting || s.submitted || !Number.isFinite(at)) return;
  const total = s.endsAtMs - s.startedAtMs;
  delete s.waiting;
  sameExam(s.id);
  awayAtStart =document.visibilityState === 'hidden' || (typeof document.hasFocus === 'function' && !document.hasFocus());
  s.startedAtMs = Math.min(Date.now(), at - skewMs);
  s.endsAtMs = s.startedAtMs + total;
  session.value = { ...s };
  await log({ type: 'invigilator_control', questionId: currentQuestion.value?.id ?? null, data: { action: 'start', startedAt } });
  guardHooks.changed?.();
  // The first question appearing shows it; screen readers are told.
  announce.value = 'The exam has started.';
  if (!blocked.value) carryOn();
}

/**
 * The invigilator changed a waiting candidate's settings from the board: they apply at once. Once
 * the exam has started, settings stay as they are, so a late one is not applied.
 */
export async function settingsFromBoard(controlId: string, change: AccessProfile) {
  const s = session.value;
  if (!s || !s.waiting || s.submitted) return;
  const access = changeAccess(change);
  s.access = access;
  session.value = { ...s };
  await log({ type: 'settings_applied', questionId: null, data: { via: 'invigilator', controlId, change, profile: access } });
  guardHooks.changed?.();
  announce.value = 'Your invigilator changed your settings.';
}

/** The invigilator unlocked the exam from the live board. */
export async function unlockFromBoard(controlId: string) {
  const change = await applyGuard({ kind: 'unlock', how: 'invigilator' }, { controlId });
  if (!change) return;
  showChip('Your invigilator unlocked the exam.', 'info');
  void speak('Your invigilator unlocked the exam.', 'en');
}

/** The invigilator paused the exam (the clock stops) or resumed it. */
export async function holdExam(controlId: string) {
  await applyGuard({ kind: 'pause' }, { controlId });
}
export async function releaseExam(controlId: string) {
  const change = await applyGuard({ kind: 'resume' }, { controlId });
  if (change && !blocked.value) showChip('Your invigilator resumed the exam.', 'info');
}

/** Extra minutes on the clock, from the board or typed on the lock screen. Earlier time warnings can sound again. */
export async function addTime(minutes: number, via: 'board' | 'laptop', controlId?: string) {
  const s = session.value;
  if (!s || s.submitted || !(minutes > 0)) return;
  s.endsAtMs += minutes * 60_000;
  const left = s.endsAtMs - (s.held?.at ?? Date.now());
  s.warned = s.warned.filter((m) => left <= m * 60_000);
  session.value = { ...s };
  await log({
    type: 'invigilator_control',
    questionId: currentQuestion.value?.id ?? null,
    data: { action: 'add_time', minutes, via, ...(controlId ? { controlId } : {}) },
  });
  const text = `Your invigilator added ${minutes} minute${minutes === 1 ? '' : 's'}.`;
  showChip(text, 'info');
  if (!blocked.value) void speak(text, 'en');
}

/** The invigilator ended the exam: it is submitted as if the student said "submit". */
export async function endFromBoard(controlId: string) {
  const s = session.value;
  if (!s || s.submitted) return;
  await log({ type: 'invigilator_control', questionId: currentQuestion.value?.id ?? null, data: { action: 'end', controlId } });
  await doSubmit(false, undefined, 'invigilator');
}

/** Back, closing or reloading the tab during a locked-mode exam: caught and recorded. */
export function leaveBlocked(via: 'back' | 'close') {
  const s = session.value;
  if (!s || s.submitted) return;
  void log({ type: 'leave_blocked', questionId: currentQuestion.value?.id ?? null, data: { via } });
}

/** Copying, cutting or dropping text: blocked and recorded. */
export function copyBlocked(what: 'copy' | 'cut' | 'drop') {
  const s = session.value;
  if (!s || s.submitted) return;
  void log({ type: 'copy_blocked', questionId: currentQuestion.value?.id ?? null, data: { what } });
  showChip(`${what === 'drop' ? 'Dropping text' : what === 'cut' ? 'Cutting' : 'Copying'} is blocked during the exam. This was recorded.`, 'blocked');
  earcon('blocked');
}

/**
 * Opens the saved exam after a refresh. In lock mode the page was reloaded or closed, which
 * means it was left: the exam opens locked.
 */
export async function resumeExam(): Promise<boolean> {
  const ok = await resumeSession();
  const s = session.value;
  if (ok && s && s.lock && !s.submitted && !s.locked) await leftExam(REASONS.reload, { force: true });
  return ok;
}
