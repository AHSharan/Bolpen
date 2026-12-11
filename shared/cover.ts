import type { Bundle } from './bundle';
import { BOARD_LOCK } from './centre';
import type { BolpenEvent } from './events';

// The cover summary, modelled on the UK scribe cover sheet. Derived only from the
// signed event log, so anyone can recompute it from the bundle.

export interface CoverSummary {
  voiceUtterances: number;
  typedInputs: number;
  /** Typed lines played by the guided demo's "Show me" button. */
  guidedInputs: number;
  commands: number;
  punctuationDictated: number;
  /** Full stops added automatically after the candidate paused (never said by the candidate). */
  pauseFullStops: number;
  /** Of those, how many the candidate removed again with "undo" (or "scratch that"). */
  pauseFullStopsRemoved: number;
  spelledWords: number;
  diagramCommands: number;
  mathLines: number;
  keyboardEdits: number;
  pasteAttempts: number;
  focusLost: number;
  blockedRequests: number;
  resumes: number;
  correctionsActive: number;
  calibrationUsed: boolean;
  compensatoryMin: number;
  minutesUsed: number;
  compensatoryUsedMin: number;
  autoSubmitted: boolean;
  /** Lock mode was on for this exam. */
  lockMode: boolean;
  /** Times the exam locked because the candidate left it, and for how long in all (milliseconds), from the lock and unlock events. */
  locks: number;
  lockedMs: number;
  /** Times the invigilator locked this computer from the board, and for how long in all. */
  boardLocks: number;
  boardLockedMs: number;
  /** An exam set by the centre that the invigilator started (the computer waited, or the candidate logged in late). */
  startedByInvigilator: boolean;
  /** How the locks were opened: the start code typed on this laptop, or the invigilator's board. */
  unlockedByCode: number;
  unlockedFromBoard: number;
  /** Wrong codes typed on the lock screen. */
  unlockFailures: number;
  /** Copying, cutting or dropping text, blocked. */
  copyBlocked: number;
  /** Back, closing or reloading the tab, caught. */
  leaveBlocked: number;
  /** Minutes added by the invigilator. */
  timeAddedMin: number;
  /** Times the invigilator paused the exam (the clock stopped), and for how long in all. */
  invigilatorPauses: number;
  invigilatorPausedMs: number;
  /** The invigilator ended the exam (it was submitted for the candidate). */
  endedByInvigilator: boolean;
  /** The exam used the camera: pictures sent (only their fingerprints are in the record), and times it went off. */
  cameraUsed: boolean;
  cameraSnapshots: number;
  cameraOff: number;
}

/** "45 s", "1 min 10 s", "1 h 2 min". */
export function fmtDuration(ms: number): string {
  const sec = Math.round(Math.max(0, ms) / 1000);
  if (sec < 60) return `${sec} s`;
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h) return m ? `${h} h ${m} min` : `${h} h`;
  return s ? `${m} min ${s} s` : `${m} min`;
}

/** The cover line for leaving the exam window: "2 times, locked for 1 min 10 s". */
export function leftWindowLine(c: Pick<CoverSummary, 'focusLost' | 'locks' | 'lockedMs'>): string {
  const times = `${c.focusLost} ${c.focusLost === 1 ? 'time' : 'times'}`;
  return c.locks ? `${times}, locked for ${fmtDuration(c.lockedMs)}` : times;
}

/**
 * Times the candidate left the exam window. Leaving the waiting room before the start (or while
 * the exam started on a computer the candidate was not yet back at) is in the record, marked
 * beforeStart, but is not leaving the exam.
 */
export function timesLeft(ev: Pick<BolpenEvent, 'type' | 'data'>[]): number {
  return ev.filter((e) => e.type === 'focus_lost' && e.data.beforeStart !== true).length;
}

/** Each lock and how long it lasted: until its unlock, or until the exam was submitted. */
function lockSpans(ev: BolpenEvent[]): { reason: string; ms: number; how: string | null }[] {
  const out: { reason: string; ms: number; how: string | null }[] = [];
  let open: { at: number; reason: string } | null = null;
  for (const e of ev) {
    if (e.type === 'exam_locked' && !open) open = { at: Date.parse(e.ts), reason: String(e.data.reason ?? '') };
    else if ((e.type === 'exam_unlocked' || e.type === 'submit') && open) {
      out.push({ reason: open.reason, ms: Math.max(0, Date.parse(e.ts) - open.at), how: e.type === 'exam_unlocked' ? String(e.data.how ?? '') : null });
      open = null;
    }
  }
  return out;
}

const PUNCT_WORDS =
  /\b(full stop|fullstop|period|comma|question mark|exclamation (?:mark|point)|colon|semi ?colon|open bracket|close bracket|bracket (?:open|close)|hyphen|dash|quote|unquote|end quote|poorn viram|purn viram|alp ?viram|prashnavachak chinh)\b|पूर्ण विराम|अल्पविराम|प्रश्नवाचक/gi;

/** One full stop Bolpen added after a pause. */
export interface PauseStop {
  questionId: string;
  sentenceId: string;
  /** The mark written: "." or "।". */
  mark: string;
  /** The last words before it, as they were then. */
  after: string;
  /** The candidate removed it again ("undo", or "scratch that"), and did not bring it back with "redo". */
  removed: boolean;
}

/**
 * Every full stop Bolpen added after a pause, in order, from the "auto_full_stop" events and
 * the undo, scratch and redo edits that name one. Full stops the candidate said are
 * "content_append" events instead, so the two can never be confused.
 */
export function pauseStops(events: BolpenEvent[]): PauseStop[] {
  const out: PauseStop[] = [];
  for (const e of events) {
    if (e.type === 'auto_full_stop') {
      out.push({
        questionId: e.questionId ?? '',
        sentenceId: String(e.data.sentenceId ?? ''),
        mark: String(e.data.mark ?? '.'),
        after: String(e.data.after ?? ''),
        removed: false,
      });
      continue;
    }
    if (e.type !== 'edit' || (e.data.undid !== 'auto_full_stop' && e.data.redid !== 'auto_full_stop')) continue;
    const undo = e.data.undid === 'auto_full_stop';
    const hit = [...out].reverse().find((p) => p.questionId === e.questionId && p.sentenceId === e.data.sentenceId && p.removed !== undo);
    if (hit) hit.removed = undo;
  }
  return out;
}

export function coverSummary(bundle: Pick<Bundle, 'events' | 'header'>): CoverSummary {
  const ev = bundle.events;
  const count = (t: string) => ev.filter((e) => e.type === t).length;
  let punctuation = 0;
  for (const e of ev) {
    if (e.type === 'content_append' && typeof e.data.heard === 'string') punctuation += (e.data.heard.match(PUNCT_WORDS) ?? []).length;
  }
  const stops = pauseStops(ev);
  const cal = ev.find((e) => e.type === 'calibration_applied');
  const start = ev.find((e) => e.type === 'session_start');
  const controls = (action: string) => ev.filter((e) => e.type === 'invigilator_control' && e.data.action === action);
  // A centre exam's time counts from the invigilator's start, not from the login.
  const begun = controls('start')[0] ?? start;
  const submit = [...ev].reverse().find((e) => e.type === 'submit');
  const minutesUsed = begun && submit ? Math.max(0, Math.round((Date.parse(submit.ts) - Date.parse(begun.ts)) / 60000)) : 0;
  const spans = lockSpans(ev);
  const locks = spans.filter((l) => l.reason !== BOARD_LOCK);
  const boardLocks = spans.filter((l) => l.reason === BOARD_LOCK);
  return {
    voiceUtterances: count('utterance'),
    typedInputs: count('typed_input'),
    guidedInputs: ev.filter((e) => e.type === 'typed_input' && e.data.via === 'guide').length,
    commands: count('command') + count('edit') + count('mode_switch') + count('language_switch'),
    punctuationDictated: punctuation,
    pauseFullStops: stops.length,
    pauseFullStopsRemoved: stops.filter((p) => p.removed).length,
    spelledWords: ev.filter((e) => e.type === 'content_append' && e.data.spelled === true).length,
    diagramCommands: count('diagram_op'),
    mathLines: count('math_append'),
    keyboardEdits: count('keyboard_edit'),
    pasteAttempts: count('paste_blocked'),
    focusLost: timesLeft(ev),
    blockedRequests: count('blocked_request'),
    resumes: count('session_resumed'),
    correctionsActive: cal && cal.data.corrections && typeof cal.data.corrections === 'object' ? Object.keys(cal.data.corrections as object).length : 0,
    calibrationUsed: !!cal,
    compensatoryMin: bundle.header.compensatoryMin,
    minutesUsed,
    compensatoryUsedMin: Math.max(0, minutesUsed - bundle.header.durationMin),
    autoSubmitted: submit?.data.auto === true,
    lockMode: start?.data.lock === true,
    locks: ev.filter((e) => e.type === 'exam_locked' && e.data.reason !== BOARD_LOCK).length,
    lockedMs: locks.reduce((n, l) => n + l.ms, 0),
    boardLocks: boardLocks.length,
    boardLockedMs: boardLocks.reduce((n, l) => n + l.ms, 0),
    startedByInvigilator: controls('start').length > 0,
    unlockedByCode: locks.filter((l) => l.how === 'code').length,
    unlockedFromBoard: locks.filter((l) => l.how === 'invigilator').length,
    unlockFailures: count('unlock_failed'),
    copyBlocked: count('copy_blocked'),
    leaveBlocked: count('leave_blocked'),
    timeAddedMin: controls('add_time').reduce((n, e) => n + (Number(e.data.minutes) || 0), 0),
    invigilatorPauses: controls('pause').length,
    invigilatorPausedMs: controls('resume').reduce((n, e) => n + (Number(e.data.clockStoppedMs) || 0), 0),
    endedByInvigilator: submit?.data.endedBy === 'invigilator',
    cameraUsed: start?.data.camera === true,
    cameraSnapshots: count('camera_snapshot'),
    cameraOff: ev.filter((e) => e.type === 'camera' && e.data.on === false).length,
  };
}
