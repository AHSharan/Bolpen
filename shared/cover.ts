import type { Bundle } from './bundle';

// The cover summary, modelled on the UK scribe cover sheet. Derived only from the
// signed event log, so anyone can recompute it from the bundle.

export interface CoverSummary {
  voiceUtterances: number;
  typedInputs: number;
  /** Typed lines played by the guided demo's "Show me" button. */
  guidedInputs: number;
  commands: number;
  punctuationDictated: number;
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

export function coverSummary(bundle: Pick<Bundle, 'events' | 'header'>): CoverSummary {
  const ev = bundle.events;
  const count = (t: string) => ev.filter((e) => e.type === t).length;
  let punctuation = 0;
  for (const e of ev) {
    if (e.type === 'content_append' && typeof e.data.heard === 'string') punctuation += (e.data.heard.match(PUNCT_WORDS) ?? []).length;
  }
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
