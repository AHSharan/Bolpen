import { useMemo, useState } from 'preact/hooks';
import { parsePaper } from '../../paper/parse';
import { SAMPLE_PAPER_TEXT } from '../../paper/sample';
import { navigate } from '../../router';
import { compensatoryMinutes, defaultSetup, loadSetup, newStartCode, saveSetup, SetupConfig } from '../../state/setup';
import { DemoBanner } from '../components/DemoBanner';
import { ThemeButton } from '../components/ThemeButton';
import { Wordmark } from '../components/Wordmark';

const noAssist = { spellcheck: false, autocomplete: 'off', autocorrect: 'off', autocapitalize: 'off' } as const;

export function Setup() {
  const initial = loadSetup() ?? defaultSetup();
  const [paperText, setPaperText] = useState(initial.paperText);
  const [duration, setDuration] = useState(initial.durationMin);
  const [comp, setComp] = useState(initial.compensatory);
  const [name, setName] = useState(initial.candidateName);
  const [roll, setRoll] = useState(initial.roll);
  const [started, setStarted] = useState<SetupConfig | null>(null);

  const parsed = useMemo(() => parsePaper(paperText), [paperText]);
  const compMin = compensatoryMinutes(duration, comp);
  const canStart = parsed.errors.length === 0 && name.trim() && roll.trim() && duration > 0;

  function start() {
    const s: SetupConfig = {
      paperText,
      paper: parsed.paper,
      durationMin: duration,
      compensatory: comp,
      candidateName: name.trim(),
      roll: roll.trim(),
      code: newStartCode(),
      createdAt: new Date().toISOString(),
      preferOnDevice: false,
    };
    saveSetup(s);
    setStarted(s);
  }

  if (started) {
    return (
      <main class="screen narrow">
        <div class="header">
          <Wordmark />
        </div>
        <div class="card stack" style={{ textAlign: 'center' }}>
          <h1>Session ready</h1>
          <p class="muted">Give this start code to the candidate. They can say it or type it.</p>
          <div class="code-display" data-testid="start-code">
            {started.code}
          </div>
          <p>
            {started.candidateName} ({started.roll}) · {started.paper.questions.length} questions · {started.durationMin} min
            {compMin ? ` + ${compMin} min compensatory time` : ''}
          </p>
          <div class="row" style={{ justifyContent: 'center' }}>
            <button class="btn primary big" onClick={() => navigate('/start')}>
              Hand over to the student
            </button>
            <button class="btn" onClick={() => setStarted(null)}>
              Edit setup
            </button>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main class="screen">
      <div class="header">
        <Wordmark />
        <ThemeButton />
      </div>
      <DemoBanner />
      <h1>Invigilator setup</h1>
      <p class="muted">The demo paper is already loaded. You can paste your own questions instead.</p>
      <div class="grid-2">
        <section class="card stack">
          <h2>Question paper</h2>
          <label class="field">
            One question per line: <span class="mono">Q1 [3 marks] [lang: en] [mode: text|maths|diagram]: question</span>, optionally followed by{' '}
            <span class="mono">vocab: word, word</span>
            <textarea {...noAssist} value={paperText} onInput={(e) => setPaperText(e.currentTarget.value)} aria-label="Question paper text" />
          </label>
          <div class="row">
            <button class="btn" onClick={() => setPaperText(SAMPLE_PAPER_TEXT)}>
              Load demo paper
            </button>
            <span class="muted small">
              {parsed.paper.questions.length} questions, {parsed.paper.questions.reduce((n, q) => n + q.marks, 0)} marks
            </span>
          </div>
          {parsed.errors.length > 0 && (
            <div class="notice error" role="alert">
              {parsed.errors.map((e) => (
                <div key={e}>{e}</div>
              ))}
            </div>
          )}
        </section>
        <section class="card stack">
          <h2>Session</h2>
          <label class="field">
            Candidate name
            <input type="text" {...noAssist} value={name} onInput={(e) => setName(e.currentTarget.value)} />
          </label>
          <label class="field">
            Roll number
            <input type="text" {...noAssist} value={roll} onInput={(e) => setRoll(e.currentTarget.value)} />
          </label>
          <label class="field">
            Duration (minutes)
            <input type="number" min={5} max={360} value={duration} onInput={(e) => setDuration(Number(e.currentTarget.value) || 0)} />
          </label>
          <label class="toggle">
            <input type="checkbox" checked={comp} onChange={(e) => setComp(e.currentTarget.checked)} />
            Compensatory time, 20 minutes per hour {comp && compMin ? `(+${compMin} min)` : ''}
          </label>
          <ol class="small muted" style={{ paddingLeft: '20px', margin: 0 }}>
            {parsed.paper.questions.map((q) => (
              <li key={q.id}>
                [{q.marks}] [{q.lang}] [{q.mode}] <span lang={q.lang}>{q.text}</span>
              </li>
            ))}
          </ol>
          <button class="btn primary big" disabled={!canStart} onClick={start} data-testid="start-session">
            Start session
          </button>
        </section>
      </div>
    </main>
  );
}
