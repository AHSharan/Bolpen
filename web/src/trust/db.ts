import { IDBPDatabase, openDB } from 'idb';
import type { Answer, Answers } from '@shared/answers';
import type { SubmissionInfo } from '@shared/bundle';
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
  startedAtMs: number;
  endsAtMs: number;
  submitted: boolean;
  submission?: SubmissionInfo & { finalHash: string };
  pauseMs: number;
  warned: number[];
  /** False when the invigilator turned rough work off for this exam. */
  roughAllowed?: boolean;
  /** False when full stops on pauses are off (turned off in setup, or by the student's voice). */
  pauseFullStops?: boolean;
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

let dbp: Promise<IDBPDatabase> | null = null;

function db() {
  dbp ??= openDB('bolpen', 2, {
    upgrade(d, oldVersion) {
      if (oldVersion < 1) {
        d.createObjectStore('session');
        d.createObjectStore('audio', { keyPath: 'sha256' });
      }
      // Version 2 adds notebooks; an exam saved under version 1 is kept as it is.
      if (!d.objectStoreNames.contains('notebooks')) d.createObjectStore('notebooks', { keyPath: 'id' });
    },
  });
  return dbp;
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
