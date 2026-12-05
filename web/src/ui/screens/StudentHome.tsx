import { useEffect, useRef, useState } from 'preact/hooks';
import { navigate } from '../../router';
import { resetExamState, session } from '../../state/exam';
import { createNotebook, deleteNotebook, examInProgress, notebooks, openNotebook, refreshNotebooks } from '../../state/notebooks';
import { serverConfig } from '../../state/setup';
import { clearSession } from '../../trust/db';
import { AppHeader } from '../components/AppHeader';
import { Icon } from '../components/Icon';

const ago = (t: number) => {
  const m = Math.round((Date.now() - t) / 60_000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  return new Date(t).toLocaleDateString();
};

/** The student's space: their notebooks, and joining an exam. */
export function StudentHome() {
  const [locked, setLocked] = useState(false);
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    void refreshNotebooks();
    void examInProgress().then(setLocked);
  }, []);
  useEffect(() => {
    if (naming) input.current?.focus();
  }, [naming]);

  async function create() {
    setBusy(true);
    const r = await createNotebook(name);
    setBusy(false);
    if (r === 'locked') setLocked(true);
  }

  async function open(id: string) {
    const r = await openNotebook(id);
    if (r === 'locked') setLocked(true);
  }

  return (
    <main class="screen student-home">
      <AppHeader space="student" />
      {locked && (
        <div class="notice warn exam-lock" role="status" data-testid="exam-lock">
          <b>An exam is in progress on this laptop.</b> Notebooks stay closed until it is submitted, so nothing can be looked up during the exam.
          <div class="row" style={{ gap: '8px', marginTop: '10px' }}>
            <button class="btn primary" onClick={() => navigate('/exam')} data-testid="continue-exam-link">
              Continue the exam
            </button>
            {serverConfig.value.demoMode && (
              <button
                class="btn"
                data-testid="leave-demo-exam"
                onClick={async () => {
                  // Only in the demo: a sample exam can be abandoned to try the notebooks.
                  resetExamState();
                  session.value = null;
                  await clearSession();
                  setLocked(false);
                }}
              >
                Leave the demo exam
              </button>
            )}
          </div>
        </div>
      )}

      <div class="space-head">
        <div>
          <h1>Your notebooks</h1>
          <p class="muted">Write notes, rough work and essays by voice: words, maths and diagrams. Saved on this computer as you speak.</p>
        </div>
        {!naming && (
          <button class="btn primary" onClick={() => setNaming(true)} disabled={locked} data-testid="new-notebook">
            <Icon name="pencil" /> New notebook
          </button>
        )}
      </div>

      {naming && (
        <form
          class="card new-notebook"
          onSubmit={(e) => {
            e.preventDefault();
            void create();
          }}
        >
          <label class="field">
            Notebook name
            <input ref={input} type="text" value={name} placeholder="for example Physics" onInput={(e) => setName(e.currentTarget.value)} data-testid="notebook-name" />
          </label>
          <div class="row" style={{ gap: '8px' }}>
            <button class="btn primary" type="submit" disabled={busy} data-testid="create-notebook">
              Create
            </button>
            <button class="btn" type="button" onClick={() => setNaming(false)}>
              Cancel
            </button>
          </div>
        </form>
      )}

      {notebooks.value.length === 0 && !naming ? (
        <div class="card empty-state" data-testid="no-notebooks">
          <p>
            <b>No notebooks yet.</b> Press <b>New notebook</b> to start one.
          </p>
        </div>
      ) : (
        <ul class="notebook-grid" aria-label="Notebooks">
          {notebooks.value.map((n) => (
            <li key={n.id} class="card notebook-card" data-testid="notebook-card">
              <button class="notebook-open" onClick={() => void open(n.id)} disabled={locked} data-testid="open-notebook">
                <span class="notebook-title">{n.title}</span>
                <span class="muted small">
                  {n.pages} {n.pages === 1 ? 'page' : 'pages'} · {ago(n.updatedAt)}
                </span>
              </button>
              <button
                class="link-btn small"
                onClick={async () => {
                  if (confirm(`Delete the notebook "${n.title}"? This cannot be undone.`)) await deleteNotebook(n.id);
                }}
                aria-label={`Delete ${n.title}`}
              >
                Delete
              </button>
            </li>
          ))}
        </ul>
      )}

      <section class="card join-card">
        <div>
          <h2>Join an exam</h2>
          <p class="muted">Your invigilator gives you a code. The exam is voice only, and notebooks stay closed until you submit.</p>
        </div>
        <button class="btn" onClick={() => navigate('/start')} disabled={locked} data-testid="join-exam">
          Join an exam
          <Icon name="arrow" />
        </button>
      </section>
    </main>
  );
}
