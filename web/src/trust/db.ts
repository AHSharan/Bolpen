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
}

export interface StoredAudio {
  sha256: string;
  utteranceId: string;
  durationMs: number;
  wav: Blob;
}

let dbp: Promise<IDBPDatabase> | null = null;

function db() {
  dbp ??= openDB('bolpen', 1, {
    upgrade(d) {
      d.createObjectStore('session');
      d.createObjectStore('audio', { keyPath: 'sha256' });
    },
  });
  return dbp;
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
