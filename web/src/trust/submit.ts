import { Bundle, BUNDLE_FORMAT } from '@shared/bundle';
import { coverSummary } from '@shared/cover';
import { bytesToBase64, sha256Canonical } from '@shared/hash';
import { api } from '../api';
import { flushLog, log, session, showChip } from '../state/exam';
import { allAudio, saveSession, StoredSession } from './db';
import { signal } from '@preact/signals';

export const uploadState = signal<{ status: 'idle' | 'uploading' | 'done' | 'failed'; message?: string }>({ status: 'idle' });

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
export async function submitExam(opts: { auto: boolean; utteranceId?: string }) {
  const s = session.value!;
  if (s.submitted) return s.submission ?? null;
  const answersHash = await sha256Canonical(s.answers);
  const summary = coverSummary({ events: s.events, header: s.header });
  await log({ type: 'submit', questionId: null, utteranceId: opts.utteranceId, data: { answersHash, auto: opts.auto, questions: s.paper.questions.length, summary } });
  await flushLog();
  const cur = session.value!;
  cur.submitted = true;
  session.value = { ...cur };
  await saveSession(cur);
  showChip('Submitted. Your answers are locked.', 'ok');
  return uploadSubmission();
}

/** Sends the bundle and audio to the centre server. Safe to retry. */
export async function uploadSubmission() {
  const s = session.value;
  if (!s || !s.submitted) return null;
  if (s.submission) return s.submission;
  uploadState.value = { status: 'uploading' };
  try {
    const bundle = buildBundle(s);
    const wanted = new Set(bundle.audioIndex.map((a) => a.sha256));
    const audio: Record<string, string> = {};
    for (const a of await allAudio()) {
      if (wanted.has(a.sha256)) audio[a.sha256] = bytesToBase64(new Uint8Array(await a.wav.arrayBuffer()));
    }
    const res = await api.submit({ bundle, audio });
    const cur = session.value!;
    cur.submission = { id: res.id, submittedAt: res.submittedAt, signature: res.signature, centreKey: res.centreKey, centreName: res.centreName, finalHash: res.finalHash };
    session.value = { ...cur };
    await saveSession(cur);
    uploadState.value = { status: 'done' };
    return cur.submission;
  } catch (e: any) {
    const problems = e?.body?.problems?.join(' ') ?? '';
    uploadState.value = { status: 'failed', message: `${e?.message ?? 'Upload failed'} ${problems}`.trim() };
    return null;
  }
}
