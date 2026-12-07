import type { Bundle } from './bundle';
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
  /** Full stops Bolpen added after the candidate paused (never said by the candidate). */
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
}

const PUNCT_WORDS = /\b(full stop|fullstop|period|comma|question mark|exclamation (?:mark|point)|colon|semi ?colon|open bracket|close bracket|bracket (?:open|close)|hyphen|dash|quote|unquote|end quote|poorn viram|purn viram|alp ?viram|prashnavachak chinh)\b|पूर्ण विराम|अल्पविराम|प्रश्नवाचक/gi;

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
  const submit = [...ev].reverse().find((e) => e.type === 'submit');
  const minutesUsed = start && submit ? Math.max(0, Math.round((Date.parse(submit.ts) - Date.parse(start.ts)) / 60000)) : 0;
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
    focusLost: count('focus_lost'),
    blockedRequests: count('blocked_request'),
    resumes: count('session_resumed'),
    correctionsActive: cal && cal.data.corrections && typeof cal.data.corrections === 'object' ? Object.keys(cal.data.corrections as object).length : 0,
    calibrationUsed: !!cal,
    compensatoryMin: bundle.header.compensatoryMin,
    minutesUsed,
    compensatoryUsedMin: Math.max(0, minutesUsed - bundle.header.durationMin),
    autoSubmitted: submit?.data.auto === true,
  };
}
