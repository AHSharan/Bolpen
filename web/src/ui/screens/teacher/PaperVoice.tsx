import { useEffect, useState } from 'preact/hooks';
import './paper-voice.css';

// A paper's questions read in a natural voice made with ElevenLabs before the exam (see
// server/question-voice.ts). Shown only when this server has an ElevenLabs key: without one,
// questions are read with the voices on the student's laptop, as always.

interface Status {
  questions: number;
  voiced: number;
  canMake: boolean;
}

const url = (paperId: string) => `/api/centre/papers/${encodeURIComponent(paperId)}/voice`;

export function PaperVoice({ paperId }: { paperId: string }) {
  const [status, setStatus] = useState<Status | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; ok: boolean } | null>(null);

  useEffect(() => {
    let live = true;
    fetch(url(paperId))
      .then((r) => (r.ok ? (r.json() as Promise<Status>) : null))
      .then((s) => live && setStatus(s))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [paperId]);

  if (!status?.canMake) return null;
  const all = status.voiced === status.questions;

  async function make() {
    setBusy(true);
    setNote(null);
    try {
      const r = await fetch(url(paperId), { method: 'POST' });
      const j = (await r.json()) as Status & { made?: number; error?: string };
      if (r.ok) setStatus({ questions: j.questions, voiced: j.voiced, canMake: j.canMake });
      if (!r.ok || j.error) setNote({ text: j.error ?? 'The voice could not be made.', ok: false });
      else setNote({ text: `Voice made for ${j.voiced} of ${j.questions} questions.`, ok: true });
    } catch {
      setNote({ text: 'The server could not be reached.', ok: false });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div class="paper-voice" data-testid="paper-voice">
      <span class="small" data-testid="paper-voice-status">
        {all
          ? `Read aloud in a natural voice (all ${status.questions} questions)`
          : `Natural voice: ${status.voiced} of ${status.questions} questions. The rest are read with the laptop's voice.`}
      </span>
      {!all && (
        <button class="btn" disabled={busy} onClick={() => void make()} data-testid="paper-make-voice">
          {busy ? 'Making voice…' : 'Make voice'}
        </button>
      )}
      {note && (
        <span class={`small ${note.ok ? 'ok' : 'error'}`} role="status">
          {note.text}
        </span>
      )}
    </div>
  );
}
