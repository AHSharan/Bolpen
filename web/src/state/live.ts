import { effect } from '@preact/signals';
import type { Answer } from '@shared/answers';
import { cleanAccess, type AccessProfile } from '@shared/access';
import { CENTRE_API, type Control, type LiveReply, type LiveState, type LiveStatus } from '@shared/centre';
import { timesLeft } from '@shared/cover';
import type { StoredSession } from '../trust/db';
import { cameraOn, latestSnapshot } from './camera';
import { clockNow, session } from './exam';
import { helpAnswered, helpAskedAt } from './exam-help';
import { addTime, endFromBoard, guardHooks, holdExam, lockFromBoard, releaseExam, settingsFromBoard, startFromBoard, unlockFromBoard } from './lock';
import { currentAccess } from './prefs';
import { wordCount } from './review-summary';

// The live status of an exam set by the exam centre: every second (and at once when it locks,
// unlocks, moves to another question or is submitted) the student's computer tells the centre
// what is happening, and takes back the invigilator's controls, so Start, Lock, Unlock, Pause and
// End reach it within about a second. Each check is one small request (a camera picture is sent
// only when it is new; the centre keeps the last one), never two at once, and every 5 seconds
// while the centre cannot be reached. With no connection the exam carries on exactly the same;
// the board shows the student as not connected.

export const LIVE_EVERY_MS = 1000;
/** While the centre cannot be reached: try again every 5 seconds. */
export const OFFLINE_EVERY_MS = 5000;

/** Words written in the answers (rough work and drawings not counted). */
export function wordsWritten(answers: Record<string, Answer>): number {
  let n = 0;
  for (const [key, a] of Object.entries(answers)) {
    if (key.includes('~')) continue;
    for (const b of a.blocks) {
      if (b.kind === 'text') for (const p of b.paragraphs) for (const s of p.sentences) n += wordCount(s.text);
      else if (b.kind === 'math') for (const l of b.lines) n += wordCount(l.words);
    }
  }
  return n;
}

export function liveState(s: StoredSession): LiveState {
  if (s.submitted) return 'submitted';
  if (s.locked) return 'locked';
  if (s.waiting) return 'waiting';
  if (s.held) return 'paused';
  return 'writing';
}

/** What the board is told, from the saved exam. Null when the exam is not a centre exam. */
export function buildStatus(s: StoredSession, at: number, camera: { snapshot?: string | null; on?: boolean } = {}): Omit<LiveStatus, 'seenAt'> | null {
  if (!s.centre) return null;
  const status: Omit<LiveStatus, 'seenAt'> = {
    examId: s.centre.examId,
    studentId: s.centre.studentId,
    state: liveState(s),
    question: Math.min(s.paper.questions.length, s.ui.current + 1),
    questions: s.paper.questions.length,
    words: wordsWritten(s.answers),
    secondsLeft: Math.max(0, Math.round((s.endsAtMs - clockNow(s, at)) / 1000)),
    leftWindow: timesLeft(s.events),
  };
  if (s.locked) status.lockReason = s.locked.reason;
  // A request for the invigilator, until it is answered (exam-help.ts).
  if (helpAskedAt.value) status.help = helpAskedAt.value;
  const access = cleanAccess(s.access);
  if (access) status.access = access;
  if (s.camera) {
    status.cameraOn = !!camera.on;
    if (camera.snapshot) status.snapshot = camera.snapshot;
  }
  return status;
}

export interface ControlHandlers {
  lock: (c: Control) => Promise<void> | void;
  unlock: (c: Control) => Promise<void> | void;
  pause: (c: Control) => Promise<void> | void;
  resume: (c: Control) => Promise<void> | void;
  addTime: (c: Control, minutes: number) => Promise<void> | void;
  end: (c: Control) => Promise<void> | void;
  settings: (c: Control, access: AccessProfile) => Promise<void> | void;
  helpDone?: (c: Control) => Promise<void> | void;
}

/**
 * Applies the invigilator's controls in the order they were given, each once (ids already seen
 * are skipped), and only those for this exam and this student (or for everyone). Returns the
 * ids applied. An "end" stops the rest: nothing after it can change a submitted exam.
 */
export async function applyControls(
  controls: Control[],
  me: { examId: string; studentId: string },
  seen: Iterable<string>,
  h: ControlHandlers,
): Promise<string[]> {
  const done = new Set(seen);
  const applied: string[] = [];
  const mine = controls
    .filter((c) => c && c.id && c.examId === me.examId && (!c.studentId || c.studentId === me.studentId) && !done.has(c.id))
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  for (const c of mine) {
    done.add(c.id);
    applied.push(c.id);
    const d = c.do;
    if (d.action === 'lock') await h.lock(c);
    else if (d.action === 'unlock') await h.unlock(c);
    else if (d.action === 'pause') await h.pause(c);
    else if (d.action === 'resume') await h.resume(c);
    else if (d.action === 'add_time') {
      const minutes = Math.round(Number(d.minutes));
      if (minutes > 0 && minutes <= 240) await h.addTime(c, minutes);
    } else if (d.action === 'settings') {
      const access = cleanAccess(d.access);
      if (access) await h.settings(c, access);
    } else if (d.action === 'help_done') {
      await h.helpDone?.(c);
    } else if (d.action === 'end') {
      await h.end(c);
      break;
    }
  }
  return applied;
}

const handlers: ControlHandlers = {
  lock: (c) => lockFromBoard(c.id),
  unlock: (c) => unlockFromBoard(c.id),
  pause: (c) => holdExam(c.id),
  resume: (c) => releaseExam(c.id),
  addTime: (c, minutes) => addTime(minutes, 'board', c.id),
  end: (c) => endFromBoard(c.id),
  settings: (c, access) => settingsFromBoard(c.id, access),
  helpDone: (c) => helpAnswered(c.id),
};

/** The state the centre last heard from this laptop. */
let lastSent: LiveState | null = null;
/** The camera picture the centre already has (it keeps the last one): not sent again. */
let lastShotSent: string | null = null;

/** Sends the status once and applies what comes back. False when the centre could not be reached. */
export async function pushLive(fetchImpl: typeof fetch = fetch): Promise<boolean> {
  const s = session.value;
  const shot = latestSnapshot.value;
  const body = s ? buildStatus(s, Date.now(), { snapshot: shot && shot !== lastShotSent ? shot : null, on: cameraOn() }) : null;
  if (!s || !body) return false;
  // The settings showing on this computer now, for the invigilator to check.
  body.access = currentAccess();
  let reply: Partial<LiveReply>;
  try {
    const res = await fetchImpl(`${CENTRE_API}/live`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (!res.ok) return false;
    lastSent = body.state;
    if (body.snapshot) lastShotSent = body.snapshot;
    reply = (await res.json().catch(() => ({}))) as Partial<LiveReply>;
  } catch {
    return false;
  }
  // Started by the invigilator: before any control, so a "pause all" after the start applies to a running exam.
  const started = reply.exam?.status !== 'scheduled' && reply.exam?.startedAt;
  if (started && session.value?.id === s.id && session.value.waiting) {
    const serverNow = Number(reply.serverNow);
    await startFromBoard(started, Number.isFinite(serverNow) && serverNow > 0 ? serverNow - Date.now() : 0);
  }
  const controls = reply.controls ?? [];
  const cur = session.value;
  if (!cur || cur.id !== s.id || !cur.centre) return true;
  const seen = cur.controlsSeen ?? [];
  // Remembered before applying: an "end" submits, and a control must never be applied twice.
  const fresh = Array.isArray(controls) ? controls.filter((c) => c?.id && !seen.includes(c.id)).map((c) => c.id) : [];
  if (fresh.length) {
    cur.controlsSeen = [...seen, ...fresh].slice(-200);
    session.value = { ...cur };
    await applyControls(controls, cur.centre, seen, handlers);
  }
  // The invigilator ended the exam, but its "end" never reached this laptop (the reply that
  // carried it was lost on the way): the exam is ended all the same.
  const after = session.value;
  if (reply.exam?.status === 'ended' && after?.id === s.id && !after.submitted && !after.waiting) await endFromBoard('exam-ended');
  return true;
}

let timer: ReturnType<typeof setInterval> | null = null;
let stopWatch: (() => void) | null = null;
let inFlight: Promise<unknown> | null = null;
let again = false;
let sessionId: string | null = null;
/** No reply from the centre since then: the next regular check waits OFFLINE_EVERY_MS. */
let unreachableSince = 0;

/** The regular check: every second, or every 5 seconds while the centre cannot be reached. Never two at once. */
function tickLive() {
  if (inFlight) return;
  if (unreachableSince && Date.now() - unreachableSince < OFFLINE_EVERY_MS) return;
  kickLive();
}

/** Sends now, or right after the send already on its way. */
export function kickLive() {
  if (!timer) return;
  if (inFlight) {
    again = true;
    return;
  }
  inFlight = pushLive().then((ok) => {
    inFlight = null;
    unreachableSince = ok ? 0 : Date.now();
    const s = session.value;
    // Submitted and the centre told so: nothing more to send.
    if (!s || s.id !== sessionId || lastSent === 'submitted') return stopLive();
    if (again) {
      again = false;
      kickLive();
    }
  });
}

/** Starts the live status for the open centre exam (safe to call again). */
export function startLive() {
  const s = session.value;
  if (!s?.centre || timer) return;
  sessionId = s.id;
  lastSent = null;
  lastShotSent = null;
  unreachableSince = 0;
  timer = setInterval(tickLive, LIVE_EVERY_MS);
  guardHooks.changed = kickLive;
  let last = '';
  let lastShot: string | null = null;
  // At once on another question, a lock or unlock, a pause, a submit, or a new picture.
  stopWatch = effect(() => {
    const cur = session.value;
    const shot = latestSnapshot.value;
    const key = cur ? `${cur.id}|${cur.ui.current}|${!!cur.locked}|${!!cur.held}|${!!cur.waiting}|${cur.submitted}` : '';
    if (key === last && shot === lastShot) return;
    last = key;
    lastShot = shot;
    kickLive();
  });
}

export function stopLive() {
  if (timer) clearInterval(timer);
  stopWatch?.();
  timer = null;
  stopWatch = null;
  again = false;
  if (guardHooks.changed === kickLive) delete guardHooks.changed;
}
