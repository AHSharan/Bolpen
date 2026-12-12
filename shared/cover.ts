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

// ---------- session stats ----------
// How the exam was worked, measured from the record alone: no new logging, so every number here
// can be recomputed from the downloaded file, and an older record simply shows less. Kept apart
// from coverSummary, which is written into the submit event and must stay as it is.

/** Spoken lines, and test lines typed (or played by the guided demo) instead. */
export interface BySource {
  spoken: number;
  typed: number;
}

/** Keyboard and mouse use in the exam, by kind. A total of 0 means the exam was hands-free. */
export interface Touches {
  total: number;
  /** Test lines typed instead of spoken, and numbers typed into a numerical answer's box. */
  typed: number;
  /** Buttons pressed: an option, the keypad, a question number, Undo, Pause, a setting. */
  clicks: number;
  /** Saves from "Edit with the keyboard". */
  keyboardEdits: number;
  /** Lines the guided demo played when its button was pressed. */
  guided: number;
  /** Pasting, copying, Back or closing the tab, all blocked. */
  blocked: number;
}

/** Bolpen's own time from the words being confirmed to the change being recorded, over these lines. */
export interface Speed {
  lines: number;
  /** Which lines were timed: spoken ones when there are any, typed ones otherwise. */
  source: 'spoken' | 'typed';
  averageMs: number;
  /** Nearest-rank 95th percentile: 1 line in 20 took longer than this. */
  p95Ms: number;
}

export interface SessionStats {
  /** Words written into answers from what was said: text, spelled words and maths. */
  words: BySource;
  /** Lines that moved, edited, switched mode or language, or submitted. Drawing is counted on its own. */
  commands: BySource;
  /** Null when the record has no timings (an older record, or nothing said). */
  speed: Speed | null;
  touches: Touches;
  /** Words Bolpen marked to check, and "x or one?" questions; how many the candidate then answered. */
  unclear: { asked: number; checked: number };
  /** Undo, scratch that, replace, delete and other corrections, said or typed as a line. */
  fixes: BySource;
  /** Times the exam was opened again after a refresh. */
  refreshes: number;
}

/** The spoken or typed line each event came from. */
const LINE_TYPES: ReadonlySet<string> = new Set(['utterance', 'typed_input']);
/** Effects of a line that make it a command. */
const COMMAND_TYPES: ReadonlySet<string> = new Set(['command', 'edit', 'mode_switch', 'language_switch', 'submit']);
/** Edits that lay out the answer (new point, paragraph, line) or keep a word as it is: not fixes. */
const NOT_FIXES: ReadonlySet<string> = new Set(['new_point', 'new_paragraph', 'new_line', 'check_keep']);
/** Drawing commands that correct the drawing. */
const DIAGRAM_FIXES: ReadonlySet<string> = new Set(['delete', 'delete_shape', 'move', 'move_label', 'clear']);
/** The candidate's answers to Bolpen's questions about unclear words. */
const CHECKED: ReadonlySet<string> = new Set(['check_keep', 'check_replace', 'check_spell', 'x_or_one']);
/** A button or key, not a line: pressed on the screen, the keypad or the Settings panel. */
const CLICK_VIA: ReadonlySet<string> = new Set(['click', 'button', 'keypad', 'tap']);
/** Longer than this from words to change is not one line's handling (a clock reset, a stuck tab). */
const MAX_LINE_MS = 60_000;

/** Words in a piece of text: runs between spaces with a letter or digit in them ("=" and "." are not words). */
export function countWords(text: unknown): number {
  if (typeof text !== 'string') return 0;
  return text.split(/\s+/).filter((t) => /[\p{L}\p{N}]/u.test(t)).length;
}

/**
 * Keyboard and mouse use, from the events that record it: typed lines, presses logged with how
 * they were made ("via"), keyboard edits, and blocked pasting, copying and leaving. A setting
 * changed by voice is logged straight after the line that asked for it, so only the others count.
 */
export function countTouches(ev: Pick<BolpenEvent, 'type' | 'data' | 'utteranceId'>[]): Touches {
  const t: Touches = { total: 0, typed: 0, clicks: 0, keyboardEdits: 0, guided: 0, blocked: 0 };
  ev.forEach((e, i) => {
    const via = e.data.via;
    if (e.type === 'typed_input') {
      if (via === 'guide') t.guided++;
      else if (via === 'tap') t.clicks++;
      else t.typed++;
    } else if (e.type === 'keyboard_edit') t.keyboardEdits++;
    else if (e.type === 'paste_blocked' || e.type === 'copy_blocked' || e.type === 'leave_blocked') t.blocked++;
    else if (e.type === 'command' || e.type === 'edit') {
      if (via === 'keyboard') t.typed++;
      else if (typeof via === 'string' && CLICK_VIA.has(via)) t.clicks++;
      // The on-device speech switch in Settings (the automatic one when offline gives a reason).
      else if (e.data.command === 'engine' && !e.utteranceId && e.data.reason === undefined) t.clicks++;
    } else if (e.type === 'language_switch' && via === 'settings') t.clicks++;
    else if (e.type === 'settings_applied' && via === 'student' && !LINE_TYPES.has(ev[i - 1]?.type ?? '')) t.clicks++;
  });
  t.total = t.typed + t.clicks + t.keyboardEdits + t.guided + t.blocked;
  return t;
}

const many = (n: number, one: string, more: string) => `${n} ${n === 1 ? one : more}`;

/**
 * The cover's one line on typing: what the candidate typed themselves. Buttons pressed and lines
 * the guided demo played are not typing.
 */
export function typedLine(t: Touches): string {
  const parts = [t.typed ? `${many(t.typed, 'line', 'lines')} typed` : '', t.keyboardEdits ? many(t.keyboardEdits, 'keyboard edit', 'keyboard edits') : ''].filter(Boolean);
  const guided = t.guided ? ` (${many(t.guided, 'line was', 'lines were')} played by the guided demo)` : '';
  return `${parts.length ? `Yes: ${parts.join(', ')}` : 'No'}${guided}`;
}

/**
 * The cover's line on drawing. The number is the commands listed under the diagrams on the sheet;
 * ones that drew nothing, or were undone, are in the record but not in those lists.
 */
export function drawingLine(b: Pick<Bundle, 'answers' | 'events'>): string {
  const listed = Object.values(b.answers).reduce((n, a) => n + a.blocks.reduce((m, x) => m + (x.kind === 'diagram' ? x.steps.length : 0), 0), 0);
  const rest = b.events.filter((e) => e.type === 'diagram_op').length - listed;
  if (!listed && rest <= 0) return 'None';
  return `${many(listed, 'drawing command', 'drawing commands')}${listed ? ', listed under each diagram' : ''}${rest > 0 ? ` (${rest} more undone, or drew nothing)` : ''}`;
}

/** "Hands-free · 0 touches", or "Keyboard or mouse · 3 touches". */
export function touchesLine(total: number): string {
  return total ? `Keyboard or mouse · ${total} ${total === 1 ? 'touch' : 'touches'}` : 'Hands-free · 0 touches';
}

export function sessionStats(ev: BolpenEvent[]): SessionStats {
  const source = new Map<string, keyof BySource>();
  const words: BySource = { spoken: 0, typed: 0 };
  const fixes: BySource = { spoken: 0, typed: 0 };
  const commandLines: Record<keyof BySource, Set<string>> = { spoken: new Set(), typed: new Set() };
  const unclear = { asked: 0, checked: 0 };
  const times: Record<keyof BySource, number[]> = { spoken: [], typed: [] };
  // Lines waiting for their first change, by utterance id. A refresh starts a new clock.
  const waiting = new Map<string, BolpenEvent>();

  for (const e of ev) {
    if (e.type === 'session_resumed') waiting.clear();
    const id = e.utteranceId;
    if (LINE_TYPES.has(e.type)) {
      if (id) {
        source.set(id, e.type === 'typed_input' ? 'typed' : 'spoken');
        waiting.set(id, e);
      }
      continue;
    }
    // An event with no line behind it (a click, a pause's full stop) is not the candidate's speech.
    const by = id ? source.get(id) : undefined;
    if (id && waiting.has(id)) {
      const line = waiting.get(id)!;
      waiting.delete(id);
      const ms = e.monoMs - Number(line.data.endMs);
      if (Number.isFinite(ms) && ms >= 0 && ms <= MAX_LINE_MS) times[source.get(id)!].push(ms);
    }
    if (e.type === 'content_append') {
      if (Array.isArray(e.data.uncertain)) unclear.asked += e.data.uncertain.length;
      if (by) words[by] += countWords(e.data.text);
    } else if (e.type === 'math_append') {
      if (e.data.xOrOne) unclear.asked++;
      if (by) words[by] += countWords(e.data.said ?? e.data.heard);
    }
    if (e.type === 'edit' && CHECKED.has(String(e.data.op))) unclear.checked++;
    if (!by || !id) continue;
    if (COMMAND_TYPES.has(e.type)) commandLines[by].add(id);
    const op = e.data.op as { op?: unknown } | undefined;
    if ((e.type === 'edit' && !NOT_FIXES.has(String(e.data.op))) || (e.type === 'diagram_op' && e.data.ok !== false && DIAGRAM_FIXES.has(String(op?.op)))) fixes[by]++;
  }

  const timed: keyof BySource = times.spoken.length ? 'spoken' : 'typed';
  const sorted = [...times[timed]].sort((a, b) => a - b);
  const speed: Speed | null = sorted.length
    ? {
        lines: sorted.length,
        source: timed,
        averageMs: Math.round(sorted.reduce((n, x) => n + x, 0) / sorted.length),
        p95Ms: sorted[Math.min(sorted.length, Math.max(1, Math.ceil(0.95 * sorted.length))) - 1],
      }
    : null;
  return {
    words,
    commands: { spoken: commandLines.spoken.size, typed: commandLines.typed.size },
    speed,
    touches: countTouches(ev),
    unclear,
    fixes,
    refreshes: ev.filter((e) => e.type === 'session_resumed').length,
  };
}
