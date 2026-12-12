import { deleteDB, IDBPDatabase, openDB } from 'idb';
import type { AccessProfile } from '@shared/access';
import type { Answer, Answers } from '@shared/answers';
import type { Bundle, SubmissionInfo } from '@shared/bundle';
import type { BolpenEvent, SessionHeader } from '@shared/events';
import type { Lang, Paper } from '@shared/paper';

// Everything the exam needs to survive a refresh lives in IndexedDB.
export type EditorMode = 'text' | 'maths' | 'diagram';

export interface UiState {
  current: number;
  mode: EditorMode;
  lang: Lang;
  modeByQuestion: Record<string, EditorMode>;
  /** The student is writing the current question's rough work, not its answer. */
  rough?: boolean;
}

export interface StoredSession {
  id: string;
  header: SessionHeader;
  genesis: string;
  paper: Paper;
  events: BolpenEvent[];
  answers: Answers;
  undo: Record<string, Answer[]>;
  redo: Record<string, Answer[]>;
  ui: UiState;
  /** Questions that have been on screen, for the question palette. */
  visited?: string[];
  /** Questions the student marked for review. */
  marked?: string[];
  startedAtMs: number;
  endsAtMs: number;
  submitted: boolean;
  submission?: SubmissionInfo & { finalHash: string };
  pauseMs: number;
  warned: number[];
  /** False when the invigilator turned rough work off for this exam. */
  roughAllowed?: boolean;
  /** False when full stops after pauses are off (an older exam's setting, or the student's voice). */
  pauseFullStops?: boolean;
  /** Lock mode (see state/lock.ts). */
  lock?: boolean;
  /** SHA-256 of the session id and the start code: typing the code on the lock screen unlocks. */
  lockCodeHash?: string;
  /** The exam uses the camera (see state/camera.ts). */
  camera?: boolean;
  /** The student's answer to the camera: true once it was on in this exam, false for "No thanks"; unset until asked. */
  cameraConsent?: boolean;
  /** The exam allows the on-screen calculator (see state/exam-calc.ts). */
  calculator?: boolean;
  /** An exam set by the exam centre: the live status goes to the invigilator's board. */
  centre?: { examId: string; studentId: string; title?: string; startsAt?: string };
  /** The student signed in when it was started (accountKey): only they go back into it. */
  startedBy?: string;
  /** Logged in at a centre computer, waiting for the invigilator to start the exam: the clock has not started. */
  waiting?: boolean;
  /** Locked now: since when and why. Kept through a refresh. */
  locked?: { at: number; reason: string };
  /** Paused by the invigilator now: the clock is stopped. */
  held?: { at: number };
  /** Ids of the invigilator's controls already applied, so none is applied twice. */
  controlsSeen?: string[];
  /** The accessibility profile in use (see shared/access.ts), when one was applied at the start. */
  access?: Required<AccessProfile>;
}

export interface StoredAudio {
  sha256: string;
  utteranceId: string;
  durationMs: number;
  wav: Blob;
}

/** A student's notebook: its pages are the "questions" of a session that has no timer and is never submitted. */
export interface StoredNotebook {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  session: StoredSession;
}

/** A submitted answer sheet waiting to be sent to the centre (see outbox.ts). */
export interface StoredOutboxEntry {
  /** The record's final hash: one entry per submission, and the key the server stores it under. */
  finalHash: string;
  sessionId: string;
  bundle: Bundle;
  /** The student's voice clips, copied, so starting a new exam cannot remove them before sending. */
  audio: Record<string, Blob>;
  queuedAt: number;
}

let dbp: Promise<IDBPDatabase> | null = null;

function db() {
  dbp ??= openDB('bolpen', 3, {
    upgrade(d, oldVersion) {
      if (oldVersion < 1) {
        d.createObjectStore('session');
        d.createObjectStore('audio', { keyPath: 'sha256' });
      }
      // Version 2 adds notebooks; an exam saved under version 1 is kept as it is.
      if (!d.objectStoreNames.contains('notebooks')) d.createObjectStore('notebooks', { keyPath: 'id' });
      // Version 3 adds the outbox: answer sheets submitted with no internet.
      if (!d.objectStoreNames.contains('outbox')) d.createObjectStore('outbox', { keyPath: 'finalHash' });
    },
  });
  return dbp;
}

export const outboxStore = {
  async all(): Promise<StoredOutboxEntry[]> {
    return (await db()).getAll('outbox');
  },
  async has(finalHash: string): Promise<boolean> {
    return !!(await (await db()).getKey('outbox', finalHash));
  },
  async put(e: StoredOutboxEntry) {
    await (await db()).put('outbox', e);
  },
  async remove(finalHash: string) {
    await (await db()).delete('outbox', finalHash);
  },
};

/** Clears everything Bolpen stored, except answer sheets still waiting to be sent. */
export async function clearAllData() {
  const d = await db();
  if (await d.count('outbox')) {
    for (const name of ['session', 'audio', 'notebooks']) await d.clear(name);
    return;
  }
  // Close this page's own connection first, so deleting is not blocked by it.
  d.close();
  dbp = null;
  await deleteDB('bolpen');
}

export async function listNotebooks(): Promise<StoredNotebook[]> {
  try {
    const all = (await (await db()).getAll('notebooks')) as StoredNotebook[];
    return all.sort((a, b) => b.updatedAt - a.updatedAt);
  } catch {
    return [];
  }
}

export async function getNotebook(id: string): Promise<StoredNotebook | undefined> {
  return (await db()).get('notebooks', id);
}

export async function putNotebook(nb: StoredNotebook) {
  await (await db()).put('notebooks', nb);
}

export async function deleteNotebook(id: string) {
  await (await db()).delete('notebooks', id);
}

export async function loadSession(): Promise<StoredSession | null> {
  try {
    return ((await (await db()).get('session', 'current')) as StoredSession) ?? null;
  } catch {
    return null;
  }
}

export async function saveSession(s: StoredSession) {
  await (await db()).put('session', s, 'current');
}

export async function clearSession() {
  const d = await db();
  await d.delete('session', 'current');
  await d.clear('audio');
}

export async function putAudio(a: StoredAudio) {
  await (await db()).put('audio', a);
}

export async function getAudio(sha: string): Promise<StoredAudio | undefined> {
  return (await db()).get('audio', sha);
}

export async function allAudio(): Promise<StoredAudio[]> {
  return (await db()).getAll('audio');
}
