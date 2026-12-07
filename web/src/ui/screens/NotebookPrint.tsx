import { useEffect, useState } from 'preact/hooks';
import { navigate } from '../../router';
import { resumeSession, session } from '../../state/exam';
import { AppHeader } from '../components/AppHeader';
import { Icon } from '../components/Icon';
import { AnswerView } from '../exam/AnswerView';
import { useVoiceNav } from '../../state/voice-nav';
import { VoiceBar } from '../components/VoiceBar';

/** The whole notebook as pages to print, or to save as a PDF from the print dialog. */
export function NotebookPrint() {
  const [ready, setReady] = useState(!!session.value);
  useEffect(() => {
    if (session.value) return;
    void resumeSession().then(() => setReady(true));
  }, []);
  useVoiceNav([
    {
      say: ['print', 'print this', 'print it', 'print or save as pdf', 'save as pdf', 'save it as pdf'],
      hint: 'Print or save as PDF',
      run: () => {
        setTimeout(() => print(), 50);
        return 'Opening the print dialog. Choose "Save as PDF" there to keep a file.';
      },
    },
    { say: ['back to the notebook', 'back to notebook', 'open the notebook'], hint: 'Back to the notebook', run: () => navigate('/notebook') },
  ]);
  if (!ready) return <main class="screen">Loading…</main>;
  const s = session.value;
  if (!s || s.header.kind !== 'notebook') {
    return (
      <main class="screen narrow">
        <AppHeader space="student" />
        <p class="notice">There is no open notebook to print.</p>
        <button class="btn primary" onClick={() => navigate('/student/practice')}>
          Back to notebooks
        </button>
      </main>
    );
  }
  return (
    <main class="screen notebook-print has-voicebar">
      <AppHeader space="student" />
      <div class="space-head no-print">
        <div>
          <h1>{s.paper.title}</h1>
          <p class="muted">
            {s.paper.questions.length} {s.paper.questions.length === 1 ? 'page' : 'pages'}. To save a PDF, choose "Save as PDF" in the print dialog.
          </p>
        </div>
        <div class="row" style={{ gap: '8px' }}>
          <button class="btn" onClick={() => navigate('/notebook')} data-testid="back-to-notebook">
            Back to the notebook
          </button>
          <button class="btn primary" onClick={() => print()} data-testid="print-notebook">
            <Icon name="print" /> Print or save as PDF
          </button>
        </div>
      </div>
      <h1 class="print-only">{s.paper.title}</h1>
      {s.paper.questions.map((q) => (
        <article key={q.id} class="card notebook-page" data-testid="print-page">
          <h2>{q.text}</h2>
          {s.answers[q.id]?.blocks.length ? <AnswerView answer={s.answers[q.id]} /> : <p class="muted">This page is empty.</p>}
        </article>
      ))}
      <VoiceBar />
    </main>
  );
}
