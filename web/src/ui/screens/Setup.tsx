import { useMemo, useState } from 'preact/hooks';
import { parsePaper } from '../../paper/parse';
import { SAMPLE_PAPERS } from '../../paper/sample';
import { navigate } from '../../router';
import { hasRecognition } from '../../speech/support';
import { startListening } from '../../state/exam';
import { enterFullscreen } from '../begin';
import { compensatoryMinutes, defaultSetup, loadSetup, newStartCode, saveSetup, SetupConfig, withImages } from '../../state/setup';
import { PAUSE_FULL_STOP_MS } from '../../state/pause-stop';
import { AppHeader } from '../components/AppHeader';
import { OfflineReady, paperLangs } from '../components/OfflineReady';
import { PaperBuilder } from '../components/PaperBuilder';
import { SpeakPaper } from '../components/SpeakPaper';

const noAssist = { spellcheck: false, autocomplete: 'off', autocorrect: 'off', autocapitalize: 'off' } as const;

export function Setup() {
  const initial = loadSetup() ?? defaultSetup();
  const [paperText, setPaperText] = useState(initial.paperText);
  const [duration, setDuration] = useState(initial.durationMin);
  const [comp, setComp] = useState(initial.compensatory);
  const [pauseStops, setPauseStops] = useState(initial.pauseFullStops !== false);
  // Lock mode is on unless the invigilator turns it off; the camera only when turned on.
  const [lock, setLock] = useState(initial.lock !== false);
  const [camera, setCamera] = useState(!!initial.camera);
  const [name, setName] = useState(initial.candidateName);
  const [roll, setRoll] = useState(initial.roll);
  const [started, setStarted] = useState<SetupConfig | null>(null);
  const [images, setImages] = useState<Record<string, string>>(initial.images ?? {});
  const [saveError, setSaveError] = useState<string | null>(null);

  const parsed = useMemo(() => parsePaper(paperText), [paperText]);
  const compMin = compensatoryMinutes(duration, comp);
  const canStart = parsed.errors.length === 0 && name.trim() && roll.trim() && duration > 0;
  const pictures = parsed.paper.questions.filter((q) => images[q.id]).length;

  function start() {
    const s: SetupConfig = {
      paperText,
      paper: withImages(parsed.paper, images),
      images,
      durationMin: duration,
      compensatory: comp,
      candidateName: name.trim(),
      roll: roll.trim(),
      code: newStartCode(),
      createdAt: new Date().toISOString(),
      preferOnDevice: false,
      pauseFullStops: pauseStops,
      lock,
      camera,
    };
    try {
      saveSetup(s);
    } catch (e: any) {
      setSaveError(e.message);
      return;
    }
    setSaveError(null);
    setStarted(s);
  }

  if (started) {
    return (
      <main class="screen narrow">
        <AppHeader />
        <div class="card stack start-card" style={{ textAlign: 'center', alignItems: 'center' }}>
          <h1>Session ready</h1>
          <p class="muted">Give this start code to the candidate. They can say it or type it.</p>
          <div class="code-display" data-testid="start-code">
            {started.code}
          </div>
          <p>
            {started.candidateName} ({started.roll}) · {started.paper.questions.length} questions · {started.durationMin} min
            {compMin ? ` + ${compMin} min compensatory time` : ''}
          </p>
          {started.lock && (
            <p class="small muted" style={{ margin: 0 }} data-testid="lock-note">
              Lock mode is on. Keep this code: typing it on this laptop unlocks the exam if the student leaves it.
            </p>
          )}
          <div class="row" style={{ justifyContent: 'center' }}>
            <button
              class="btn primary big"
              onClick={() => {
                // The last click on this laptop: full screen, and listening, so the student
                // joins by voice alone.
                enterFullscreen();
                if (hasRecognition) void startListening();
                navigate('/start');
              }}
            >
              Hand over to the student
            </button>
            <button class="btn" onClick={() => setStarted(null)}>
              Edit setup
            </button>
          </div>
          <OfflineReady langs={paperLangs(started.paper)} />
        </div>
      </main>
    );
  }

  return (
    <main class="screen">
      <AppHeader />
      <span class="eyebrow">For invigilators</span>
      <h1 style={{ marginTop: '8px' }}>Set up an exam</h1>
      <p class="muted">
        The demo paper is already loaded. Speak your own paper, type or paste it, or{' '}
        <button class="link-btn" onClick={() => document.querySelector('[data-testid=paper-builder]')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>
          make the paper from photos of the printed pages
        </button>
        .
      </p>
      <SpeakPaper
        onUse={(text) => {
          setPaperText(text);
          setImages({});
        }}
      />
      <div class="grid-2">
        <section class="card stack">
          <h2>Question paper</h2>
          <div class="small muted">
            One question per line. Modes: <b>text</b>, <b>maths</b>, <b>diagram</b> or <b>mcq</b> (multiple choice).
            <pre class="format-example">
              {'Q1 [3 marks] [lang: en] [mode: text]: question\nvocab: word, word           (optional)\nQ2 [1 marks] [mode: mcq]: question\noptions: A) … | B) … | C) …'}
            </pre>
          </div>
          <textarea class="paper-text" {...noAssist} value={paperText} onInput={(e) => setPaperText(e.currentTarget.value)} aria-label="Question paper text" />
          <div class="row">
            <label class="field inline-field">
              <span class="small muted">Load a sample paper</span>
              <select
                data-testid="sample-paper"
                value=""
                onChange={(e) => {
                  const pick = SAMPLE_PAPERS.find((p) => p.id === e.currentTarget.value);
                  if (!pick) return;
                  setPaperText(pick.text);
                  setImages({});
                }}
              >
                <option value="">Choose…</option>
                {SAMPLE_PAPERS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </label>
            <span class="muted small" data-testid="paper-summary">
              {parsed.paper.questions.length} {parsed.paper.questions.length === 1 ? 'question' : 'questions'}, {parsed.paper.questions.reduce((n, q) => n + q.marks, 0)} marks
              {pictures ? `, ${pictures} with pictures` : ''}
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
          <label class="toggle">
            <input type="checkbox" checked={pauseStops} onChange={(e) => setPauseStops(e.currentTarget.checked)} data-testid="pause-full-stops" />
            Full stops on pauses
          </label>
          <p class="small muted" style={{ margin: 0 }}>
            When the student pauses for about {PAUSE_FULL_STOP_MS / 1000} seconds after a sentence, Bolpen ends it with a full stop, shows it, and records it on
            the answer sheet. The student can say "undo" to remove one, or "stop adding full stops".
          </p>
          <label class="toggle">
            <input type="checkbox" checked={lock} onChange={(e) => setLock(e.currentTarget.checked)} data-testid="lock-mode" />
            Lock mode
          </label>
          <p class="small muted" style={{ margin: 0 }}>
            Full screen. If the student leaves the exam, it locks until you type the start code. Every time is recorded on the answer sheet.
          </p>
          <label class="toggle">
            <input type="checkbox" checked={camera} onChange={(e) => setCamera(e.currentTarget.checked)} data-testid="camera-mode" />
            Camera
          </label>
          <p class="small muted" style={{ margin: 0 }}>
            The student sees a small picture of themselves in a corner. No pictures are kept or sent from this laptop.
          </p>
          <ol class="small muted" style={{ paddingLeft: '20px', margin: 0 }}>
            {parsed.paper.questions.map((q) => (
              <li key={q.id}>
                [{q.marks}] [{q.lang}] [{q.mode}] <span lang={q.lang}>{q.text}</span>
              </li>
            ))}
          </ol>
          {saveError && (
            <p class="notice error" role="alert">
              {saveError}
            </p>
          )}
          <button class="btn primary big" disabled={!canStart} onClick={start} data-testid="start-session">
            Start session
          </button>
        </section>
      </div>
      <PaperBuilder
        onApply={(text, imgs) => {
          setPaperText(text);
          setImages(imgs);
        }}
      />
    </main>
  );
}
