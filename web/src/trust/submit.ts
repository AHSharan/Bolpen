import { Bundle, BUNDLE_FORMAT } from '@shared/bundle';
import { coverSummary } from '@shared/cover';
import { bytesToBase64, sha256Canonical } from '@shared/hash';
import { api } from '../api';
import { flushLog, log, session, showChip } from '../state/exam';
import { allAudio, loadSession, outboxStore, saveSession, StoredOutboxEntry, StoredSession } from './db';
import { Outbox } from './outbox';
import { signal } from '@preact/signals';

/** 'waiting': saved on this laptop, to be sent when the internet is back. */
export const uploadState = signal<{ status: 'idle' | 'uploading' | 'waiting' | 'done' | 'failed'; message?: string }>({ status: 'idle' });

export function buildBundle(s: StoredSession): Bundle {
  const audioIndex = s.events
    .filter((e) => e.type === 'utterance' && e.audioSha256 && e.utteranceId)
    .map((e) => ({ utteranceId: e.utteranceId!, sha256: e.audioSha256!, durationMs: Math.max(0, Number(e.data.endMs) - Number(e.data.startMs)) + 600 }));
  const b: Bundle = {
    format: BUNDLE_FORMAT,
    header: s.header,
    paper: s.paper,
    answers: s.answers,
    events: s.events,
    finalHash: s.events[s.events.length - 1]?.hash ?? '',
    audioIndex,
  };
  if (s.submission) {
    const { finalHash: _f, ...sub } = s.submission;
    b.submission = sub;
  }
  return b;
}

/** Logs the submit event (binding the answers), then uploads for signing. */
export async function submitExam(opts: { auto: boolean; utteranceId?: string; endedBy?: 'invigilator' | 'closed' }) {
  const s = session.value!;
  if (s.submitted) return s.submission ?? null;
  const answersHash = await sha256Canonical(s.answers);
  const summary = coverSummary({ events: s.events, header: s.header });
  await log({ type: 'submit', questionId: null, utteranceId: opts.utteranceId, data: { answersHash, auto: opts.auto, ...(opts.endedBy ? { endedBy: opts.endedBy } : {}), questions: s.paper.questions.length, summary } });
  await flushLog();
  const cur = session.value!;
  cur.submitted = true;
  session.value = { ...cur };
  await saveSession(cur);
  showChip('Submitted. Your answers are locked.', 'ok');
  return uploadSubmission();
}

export const SAVED_OFFLINE = 'Saved on this laptop. It will be sent when the internet is back.';

type Signed = NonNullable<StoredSession['submission']>;

async function send(e: StoredOutboxEntry): Promise<Signed> {
  const audio: Record<string, string> = {};
  for (const [sha, wav] of Object.entries(e.audio)) audio[sha] = bytesToBase64(new Uint8Array(await wav.arrayBuffer()));
  const res = await api.submit({ bundle: e.bundle, audio });
  return { id: res.id, submittedAt: res.submittedAt, signature: res.signature, centreKey: res.centreKey, centreName: res.centreName, finalHash: res.finalHash };
}

/** The centre signed it: keep the signature with the session, if it is still on this laptop. */
async function storeSigned(e: StoredOutboxEntry, signed: Signed) {
  const cur = session.value;
  if (cur && cur.id === e.sessionId) {
    if (cur.submission) return;
    cur.submission = signed;
    session.value = { ...cur };
    await saveSession(cur);
    return;
  }
  const stored = await loadSession();
  if (stored && stored.id === e.sessionId && !stored.submission) await saveSession({ ...stored, submission: signed });
}

const outbox = new Outbox<StoredOutboxEntry, Signed>(outboxStore, send, storeSigned);

/** Puts a submitted session in the outbox (once: it is keyed by the record's final hash). */
async function queue(s: StoredSession) {
  const bundle = buildBundle(s);
  if (await outboxStore.has(bundle.finalHash)) return;
  const wanted = new Set(bundle.audioIndex.map((a) => a.sha256));
  const audio: Record<string, Blob> = {};
  for (const a of await allAudio()) if (wanted.has(a.sha256)) audio[a.sha256] = a.wav;
  await outbox.add({ finalHash: bundle.finalHash, sessionId: s.id, bundle, audio, queuedAt: Date.now() });
}

/** Sends the submitted session (and any other waiting sheet) to the centre. Safe to call again. */
export async function uploadSubmission() {
  const s = session.value;
  if (!s || !s.submitted) return null;
  if (s.submission) return s.submission;
  uploadState.value = { status: 'uploading' };
  try {
    await queue(s);
  } catch (e: any) {
    uploadState.value = { status: 'failed', message: `Could not save the answer sheet for sending (${e?.message ?? 'storage error'}).` };
    return null;
  }
  // Tried even with no internet: the centre server may be on this laptop or its own network.
  const report = await outbox.flush().catch((error) => ({ sent: [], waiting: [], failed: [{ entry: null, error }] }));
  const cur = session.value;
  if (cur?.id === s.id && cur.submission) {
    uploadState.value = { status: 'done' };
    return cur.submission;
  }
  const failed: any = report.failed.find((f) => !f.entry || f.entry.sessionId === s.id)?.error;
  if (failed) {
    const problems = failed?.body?.problems?.join(' ') ?? '';
    uploadState.value = { status: 'failed', message: `${failed?.message ?? 'Upload failed'} ${problems}`.trim() };
  } else uploadState.value = { status: 'waiting', message: SAVED_OFFLINE };
  return null;
}

/** Sends every sheet still waiting: when the page opens, and whenever the internet comes back. */
export async function sendWaitingSheets() {
  const s = session.value;
  if (s?.submitted && !s.submission) {
    await uploadSubmission();
    return;
  }
  // A sheet submitted but never queued (saved by an older version of Bolpen): queue it now.
  const stored = s ? null : await loadSession();
  if (stored?.submitted && !stored.submission) await queue(stored).catch(() => {});
  await outbox.flush().catch(() => {});
}

export function watchOutbox() {
  void sendWaitingSheets();
  window.addEventListener('online', () => void sendWaitingSheets());
}
