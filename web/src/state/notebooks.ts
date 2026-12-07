import { signal } from '@preact/signals';
import { headerHash, SessionHeader } from '@shared/events';
import type { Question } from '@shared/paper';
import { navigate } from '../router';
import { clearSession, deleteNotebook as removeStored, getNotebook, listNotebooks, loadSession, putNotebook, saveSession, StoredNotebook, StoredSession } from '../trust/db';
import { emptyAnswer } from './editor';
import { hasRecognition } from '../speech/support';
import type { Lang } from '@shared/langs';
import { afterSave, engine, flushLog, log, notebookActions, resetExamState, session, startListening } from './exam';
import { resetSpeed } from './speed';
import { serverConfig } from './setup';

// A student's notebooks. A notebook is a session like an exam, with its pages as the
// "questions": every voice tool (text, maths, diagrams, editing, undo) works on a page exactly
// as in an exam, but there is no timer and nothing is submitted. Notebooks are kept in this
// browser only, and stay shut while an exam is running on this laptop.

export interface NotebookSummary {
  id: string;
  title: string;
  pages: number;
  updatedAt: number;
}

export const notebooks = signal<NotebookSummary[]>([]);

export async function refreshNotebooks() {
  await flushNotebook();
  const all = await listNotebooks();
  notebooks.value = all.map((n) => ({ id: n.id, title: n.title, pages: n.session.paper.questions.length, updatedAt: n.updatedAt }));
}

const newId = (prefix: string) => `${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** A new, empty page. */
export function newPage(n: number, lang: Lang = 'en', title?: string): Question {
  return { id: newId('P'), number: n, marks: 0, lang, mode: 'text', text: title ?? `Page ${n}`, vocab: [] };
}

/** True while an exam that has not been submitted is saved on this laptop. */
export async function examInProgress(): Promise<boolean> {
  const s = session.value ?? (await loadSession());
  return !!s && s.header.kind !== 'notebook' && !s.submitted;
}

export type OpenResult = 'ok' | 'locked' | 'missing';

export async function createNotebook(title: string): Promise<OpenResult> {
  if (await examInProgress()) return 'locked';
  const name = title.trim() || 'My notebook';
  const header: SessionHeader = {
    app: 'bolpen',
    appVersion: serverConfig.value.appVersion,
    sessionId: newId('N'),
    paperHash: '',
    paperTitle: name,
    candidate: { name: '', roll: '' },
    centre: '',
    startedAt: new Date().toISOString(),
    durationMin: 0,
    compensatoryMin: 0,
    calibrationHash: null,
    kind: 'notebook',
  };
  const first = newPage(1);
  const s: StoredSession = {
    id: header.sessionId,
    header,
    genesis: await headerHash(header),
    paper: { title: name, questions: [first] },
    events: [],
    answers: { [first.id]: emptyAnswer(first.id) },
    undo: {},
    redo: {},
    ui: { current: 0, mode: 'text', lang: 'en', modeByQuestion: {} },
    startedAtMs: Date.now(),
    // No time limit: the clock never warns or submits a notebook.
    endsAtMs: Number.MAX_SAFE_INTEGER,
    submitted: false,
    pauseMs: 1000,
    warned: [],
  };
  const nb: StoredNotebook = { id: s.id, title: name, createdAt: Date.now(), updatedAt: Date.now(), session: s };
  await putNotebook(nb);
  await enter(nb, true);
  return 'ok';
}

export async function openNotebook(id: string): Promise<OpenResult> {
  if (await examInProgress()) return 'locked';
  const nb = await getNotebook(id);
  if (!nb) return 'missing';
  await enter(nb, false);
  return 'ok';
}

async function enter(nb: StoredNotebook, created: boolean) {
  await flushNotebook();
  resetExamState({ keepListening: true });
  resetSpeed();
  session.value = nb.session;
  await saveSession(nb.session);
  await log({ type: created ? 'session_start' : 'session_resumed', questionId: null, data: { notebook: nb.title } });
  // Opened from a click, so the microphone may start straight away: the notebook opens ready to write.
  if (hasRecognition && engine.state.value === 'off') {
    try {
      await startListening();
    } catch {
      /* the notebook then shows "Start writing" */
    }
  }
  navigate('/notebook');
}

/** Saves the open notebook and goes back to the list. */
export async function closeNotebook() {
  await flushLog();
  await flushNotebook();
  navigate('/student/practice');
}
notebookActions.close = () => void closeNotebook();

export async function deleteNotebook(id: string) {
  if (session.value?.id === id) {
    pending = null;
    // Deleting by voice must not turn the microphone off.
    resetExamState({ keepListening: true });
    await clearSession();
  }
  await removeStored(id);
  await refreshNotebooks();
}

export async function renameNotebook(id: string, title: string) {
  const name = title.trim();
  if (!name) return;
  if (session.value?.id === id) {
    session.value = { ...session.value, paper: { ...session.value.paper, title: name } };
    await saveSession(session.value);
    await flushNotebook();
  } else {
    const nb = await getNotebook(id);
    if (!nb) return;
    await putNotebook({ ...nb, title: name, updatedAt: Date.now(), session: { ...nb.session, paper: { ...nb.session.paper, title: name } } });
  }
  await refreshNotebooks();
}

// ---------- keeping the stored copy up to date ----------

let pending: StoredSession | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;

afterSave.push((s) => {
  if (s.header.kind !== 'notebook') return;
  pending = s;
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => void flushNotebook(), 400);
});

/** Writes the open notebook to the notebooks store now. */
export async function flushNotebook() {
  if (timer) clearTimeout(timer);
  timer = null;
  const s = pending;
  pending = null;
  if (!s) return;
  const existing = await getNotebook(s.id);
  await putNotebook({ id: s.id, title: s.paper.title, createdAt: existing?.createdAt ?? Date.now(), updatedAt: Date.now(), session: s });
}
