import { sha256Canonical } from './hash';

export const EVENT_TYPES = [
  'session_start',
  'calibration_applied',
  'utterance',
  'command',
  'content_append',
  // A full stop Bolpen added after a pause (the student did not say it).
  'auto_full_stop',
  'edit',
  'math_append',
  'diagram_op',
  'blocked_request',
  'mode_switch',
  'language_switch',
  'typed_input',
  'keyboard_edit',
  'paste_blocked',
  'focus_lost',
  'session_resumed',
  'review',
  'submit',
  // Lock mode: the exam covered after the candidate left it, and opened again by the invigilator.
  'exam_locked',
  'exam_unlocked',
  // A wrong code typed on the lock screen.
  'unlock_failed',
  // Copying, cutting or dropping text, or leaving with Back or by closing the tab (lock mode).
  'copy_blocked',
  'leave_blocked',
  // Pause, resume, extra time or the end, from the invigilator.
  'invigilator_control',
  // The camera turned on or off, and the fingerprint of each picture sent to the invigilator.
  'camera',
  'camera_snapshot',
  // The accessibility profile put in place at the start (login or setup), changed by the
  // invigilator before the start, or changed by the student during the exam.
  'settings_applied',
  // The on-screen calculator, when the exam allows it: opened and closed, each sum worked out
  // (the expression and its answer, or what was wrong), the memory keys and degrees or radians.
  'calculator',
  // The student asked for the invigilator ("call the invigilator"), and the invigilator answered (Done on the board).
  'help_request',
] as const;

export type EventType = (typeof EVENT_TYPES)[number];

export interface SessionHeader {
  app: 'bolpen';
  appVersion: string;
  sessionId: string;
  paperHash: string;
  paperTitle: string;
  candidate: { name: string; roll: string };
  centre: string;
  /** The centre's code, in the boxes on the answer sheet's cover (absent when the centre has none, and on older records). */
  centreCode?: string;
  startedAt: string;
  durationMin: number;
  compensatoryMin: number;
  calibrationHash: string | null;
  /** Only a student's notebook sets this; an exam's header has no `kind`, so exam records are unchanged. */
  kind?: 'notebook';
}

export interface BolpenEvent {
  seq: number;
  ts: string;
  monoMs: number;
  type: EventType;
  questionId: string | null;
  data: Record<string, unknown>;
  utteranceId?: string;
  audioSha256?: string;
  prevHash: string;
  hash: string;
}

export type EventInput = Pick<BolpenEvent, 'type' | 'questionId' | 'data'> & Partial<Pick<BolpenEvent, 'utteranceId' | 'audioSha256' | 'ts' | 'monoMs'>>;

/** The genesis prevHash: SHA-256 of the canonical session header. */
export function headerHash(header: SessionHeader): Promise<string> {
  return sha256Canonical(header);
}

/** hash = SHA-256(canonicalJSON(event without its hash field)). */
export function hashEvent(ev: Omit<BolpenEvent, 'hash'> & { hash?: string }): Promise<string> {
  const { hash: _ignored, ...rest } = ev;
  return sha256Canonical(rest);
}

/** Builds the next event in the chain. `prev` is null for the first event. */
export async function makeEvent(prev: BolpenEvent | null, genesis: string, input: EventInput): Promise<BolpenEvent> {
  const base: Omit<BolpenEvent, 'hash'> = {
    seq: prev ? prev.seq + 1 : 0,
    ts: input.ts ?? new Date().toISOString(),
    monoMs: input.monoMs ?? Math.round(typeof performance !== 'undefined' ? performance.now() : 0),
    type: input.type,
    questionId: input.questionId,
    data: input.data,
    prevHash: prev ? prev.hash : genesis,
  };
  if (input.utteranceId) base.utteranceId = input.utteranceId;
  if (input.audioSha256) base.audioSha256 = input.audioSha256;
  return { ...base, hash: await hashEvent(base) };
}
