import type { CentreExam, CentrePaper, ControlAction, LiveStatus, LoginReply, Student } from '@shared/centre';
import type { SheetMarks } from '@shared/marks';

// Calls to our own server only. No other network access happens from the app
// (apart from the browser's cloud speech service, when that mode is on).
export interface ServerConfig {
  demoMode: boolean;
  centreName: string;
  centreCode?: string;
  appVersion: string;
  /** The server can offer ElevenLabs speech recognition (it has a key). */
  elevenLabs?: boolean;
}

export interface CentreKeyInfo {
  algorithm: string;
  publicKeyHex: string;
  fingerprint: string;
  centreName: string;
}

// A dropped connection or a gateway error (a tunnel or proxy reconnecting) is tried again
// twice. Every call is safe to repeat: the server stores a submission once per final hash.
const RETRY_STATUS = new Set([502, 503, 504, 520, 521, 522, 523, 524, 530]);
async function request(url: string, init?: RequestInit, tries = 3): Promise<Response> {
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await fetch(url, init);
      if (!RETRY_STATUS.has(res.status) || attempt >= tries - 1) return res;
    } catch (err) {
      if (attempt >= tries - 1) throw err;
    }
    await new Promise((r) => setTimeout(r, attempt ? 2000 : 800));
  }
}

async function json<T>(res: Response): Promise<T> {
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(body.error || `Request failed (${res.status})`), { body, status: res.status });
  return body as T;
}

/** One stored answer sheet, as listed for teachers (and for a student, by roll number). */
export interface SheetSummary {
  id: string;
  candidate: string;
  roll: string;
  paperTitle: string;
  submittedAt: string;
  questions: number;
  /** The centre exam the sheet was written in. */
  examId?: string;
  /** Marks from the paper's answer key, when it has one. */
  marks?: SheetMarks;
}

const send = (method: string, body?: unknown): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: body === undefined ? undefined : JSON.stringify(body),
});
const C = '/api/centre';
const at = (id: string) => `${C}/exams/${encodeURIComponent(id)}`;

/** The exam centre: students, papers, exams and the live board (shared/centre.ts). */
export const centreApi = {
  students: () => request(`${C}/students`).then((r) => json<Student[]>(r)),
  addStudent: (s: Omit<Student, 'id'>) => request(`${C}/students`, send('POST', s)).then((r) => json<Student>(r)),
  saveStudent: (s: Student) => request(`${C}/students/${encodeURIComponent(s.id)}`, send('PUT', s)).then((r) => json<Student>(r)),
  deleteStudent: (id: string) => request(`${C}/students/${encodeURIComponent(id)}`, send('DELETE')).then((r) => json<unknown>(r)),
  papers: () => request(`${C}/papers`).then((r) => json<CentrePaper[]>(r)),
  addPaper: (p: Pick<CentrePaper, 'title' | 'source' | 'images' | 'display'>) => request(`${C}/papers`, send('POST', p)).then((r) => json<CentrePaper>(r)),
  deletePaper: (id: string) => request(`${C}/papers/${encodeURIComponent(id)}`, send('DELETE')).then((r) => json<unknown>(r)),
  exams: (studentId?: string) => request(`${C}/exams${studentId ? `?studentId=${encodeURIComponent(studentId)}` : ''}`).then((r) => json<CentreExam[]>(r)),
  exam: (id: string) => request(at(id)).then((r) => json<CentreExam>(r)),
  addExam: (e: Omit<CentreExam, 'id' | 'status' | 'startedAt' | 'createdAt'>) => request(`${C}/exams`, send('POST', e)).then((r) => json<CentreExam>(r)),
  deleteExam: (id: string) => request(at(id), send('DELETE')).then((r) => json<unknown>(r)),
  startExam: (id: string) => request(`${at(id)}/start`, send('POST')).then((r) => json<CentreExam>(r)),
  endExam: (id: string) => request(`${at(id)}/end`, send('POST')).then((r) => json<CentreExam>(r)),
  login: (id: string, roll: string, dob: string) => request(`${at(id)}/login`, send('POST', { roll, dob }), 1).then((r) => json<LoginReply>(r)),
  live: (id: string) => request(`${at(id)}/live`, undefined, 1).then((r) => json<LiveStatus[]>(r)),
  control: (id: string, d: ControlAction, studentId?: string) => request(`${at(id)}/control`, send('POST', { studentId, do: d })).then((r) => json<unknown>(r)),
  /** This computer is at the exam's login page; the answer names who the board put here, if anyone. */
  seatHere: (id: string, computer: string) => request(`${at(id)}/seat`, send('POST', { computer }), 1).then((r) => json<{ student?: { name: string; roll: string } }>(r)),
  seats: (id: string) => request(`${at(id)}/seats`, undefined, 1).then((r) => json<{ computer: string; studentId?: string }[]>(r)),
  giveSeat: (id: string, computer: string, studentId: string | null) => request(`${at(id)}/seats`, send('POST', { computer, studentId })).then((r) => json<{ computer: string; studentId?: string }[]>(r)),
  reset: () => request(`${C}/reset`, send('POST')).then((r) => json<unknown>(r)),
};

export const api = {
  /** Every answer sheet the centre holds, or one student's (by roll number). */
  sheets: (roll?: string) => request(`/api/submissions${roll ? `?roll=${encodeURIComponent(roll)}` : ''}`).then((r) => json<SheetSummary[]>(r)),
  config: () => request('/api/config', undefined, navigator.onLine === false ? 1 : 3).then((r) => json<ServerConfig>(r)),
  /** A single-use token for one ElevenLabs speech session. One try: if it fails, Chrome listens. */
  elevenToken: () => request('/api/speech/eleven/token', { method: 'POST' }, 1).then((r) => json<{ token: string; model: string }>(r)),
  centreKey: () => request('/api/centre-key').then((r) => json<CentreKeyInfo>(r)),
  submission: (id: string) => request(`/api/submissions/${encodeURIComponent(id)}`).then((r) => json<any>(r)),
  // With no internet, one try: the centre server may still be on this laptop or network, and if
  // not, the sheet waits in the outbox (trust/outbox.ts) instead of here.
  submit: (body: unknown) =>
    request(
      '/api/submissions',
      { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) },
      navigator.onLine === false ? 1 : 3,
    ).then((r) => json<any>(r)),
  verify: (bundle: unknown) =>
    request('/api/verify', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ bundle }) }).then((r) => json<any>(r)),
  audioUrl: (id: string, sha: string) => `/api/submissions/${encodeURIComponent(id)}/audio/${sha}`,
};
