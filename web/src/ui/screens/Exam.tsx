import { signal } from '@preact/signals';
import { useEffect, useRef, useState } from 'preact/hooks';
import { isAnswered } from '../../state/editor';
import {
  announce,
  chip,
  confirmPrompt,
  currentAnswer,
  currentQuestion,
  engine,
  goToQuestion,
  helpOpen,
  log,
  mic,
  paused,
  pendingText,
  remainingMs,
  resumeSession,
  session,
  showChip,
  spelling,
  startListening,
  startSession,
  submitTyped,
  undoFromChip,
  calibration,
  onDeviceStatus,
  toggleOnDevice,
} from '../../state/exam';
import { checkWords } from '../../state/exam-check';
import { focusMode } from '../../state/prefs';
import { loadSetup } from '../../state/setup';
import { navigate } from '../../router';
import { earcon } from '../../speech/earcons';
import { lastSpoken, speak, speaking } from '../../speech/speaker';
import { hasRecognition, UNSUPPORTED_MESSAGE } from '../../speech/support';
import { Wordmark } from '../components/Wordmark';
import { AnswerView } from '../exam/AnswerView';
import { HelpOverlay } from '../exam/HelpOverlay';
import { hintsFor } from '../exam/hints';
import { DiagramPanel } from '../exam/DiagramPanel';
import { KeyboardEdit, keyboardOpen } from '../exam/KeyboardEdit';
import { choice, cursor, selection } from '../../state/exam-edit';

const noAssist = { spellcheck: false, autocomplete: 'off', autocorrect: 'off', autocapitalize: 'off' } as const;

function fmtTime(ms: number) {
  const s = Math.ceil(ms / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}` : `${m}:${String(sec).padStart(2, '0')}`;
}

async function enterFullscreen() {
  try {
    if (!document.fullscreenElement) await document.documentElement.requestFullscreen?.();
  } catch {
    /* not allowed here: fine */
  }
}

export function Exam() {
  const [phase, setPhase] = useState<'loading' | 'start' | 'resume' | 'running'>(session.value && engine.state.value !== 'off' ? 'running' : 'loading');

  useEffect(() => {
    if (phase !== 'loading') return;
    (async () => {
      if (!session.value) await resumeSession();
      const s = session.value;
      if (s?.submitted) return navigate('/sheet', true);
      if (s) return setPhase(engine.state.value === 'off' ? 'resume' : 'running');
      const setup = loadSetup();
      if (setup && sessionStorage.getItem('bolpen.pendingStart')) return setPhase('start');
      navigate('/start', true);
    })();
  }, [phase]);

  useIntegrityWatch(phase === 'running');

  if (phase === 'loading') return <main class="screen">Loading…</main>;
  if (phase === 'start' || phase === 'resume') {
    const setup = loadSetup()!;
    return (
      <main class="screen narrow">
        <div class="header">
          <Wordmark />
        </div>
        <div class="card stack" style={{ textAlign: 'center' }}>
          <h1>{phase === 'start' ? 'Ready when you are' : 'Your exam is saved'}</h1>
          <p class="muted">
            {phase === 'start'
              ? `${setup.paper.title}. ${setup.paper.questions.length} questions. The timer starts when you press the button.`
              : 'Nothing was lost. Press continue to carry on from where you stopped.'}
          </p>
          {!hasRecognition && <p class="notice warn">{UNSUPPORTED_MESSAGE}</p>}
          <div>
            <button
              class="btn primary big"
              data-testid={phase === 'start' ? 'start-exam' : 'continue-exam'}
              autoFocus
              onClick={async () => {
                await enterFullscreen();
                if (phase === 'start') {
                  sessionStorage.removeItem('bolpen.pendingStart');
                  await startSession(setup, calibration.value);
                }
                setPhase('running');
                if (hasRecognition) await startListening();
              }}
            >
              {phase === 'start' ? 'Start exam' : 'Continue exam'}
            </button>
          </div>
          <p class="small muted">Say "help" at any time to see what you can say.</p>
        </div>
      </main>
    );
  }
  return <ExamRunning />;
}

/** Logs focus changes and blocks paste. Nothing is prevented except paste. */
function useIntegrityWatch(on: boolean) {
  useEffect(() => {
    if (!on) return;
    let last = 0;
    const lost = (why: string) => {
      const t = Date.now();
      if (t - last < 1500 || !session.value || session.value.submitted) return;
      last = t;
      void log({ type: 'focus_lost', questionId: currentQuestion.value?.id ?? null, data: { why } });
    };
    const onBlur = () => lost('window blur');
    const onVis = () => document.visibilityState === 'hidden' && lost('tab hidden');
    const onPaste = (e: ClipboardEvent) => {
      e.preventDefault();
      void log({ type: 'paste_blocked', questionId: currentQuestion.value?.id ?? null, data: { length: e.clipboardData?.getData('text').length ?? 0 } });
      showChip('Pasting is blocked during the exam. This was recorded.', 'blocked');
      earcon('blocked');
    };
    addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onVis);
    document.addEventListener('paste', onPaste, true);
    return () => {
      removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onVis);
      document.removeEventListener('paste', onPaste, true);
    };
  }, [on]);
}

function ExamRunning() {
  const s = session.value!;
  const q = currentQuestion.value!;
  const a = currentAnswer.value!;
  const mode = s.ui.mode;
  const left = remainingMs.value;
  const lastSentenceId = useLastSentenceId(a);

  return (
    <div class={`exam${focusMode.value ? ' focus-mode' : ''}`}>
      <header class="topbar">
        <Wordmark small />
        <span class="who" title={`${s.header.candidate.name} (${s.header.candidate.roll})`}>
          {s.header.candidate.name} · {s.header.candidate.roll}
        </span>
        <nav class="navdots" aria-label="Questions">
          {s.paper.questions.map((x, i) => (
            <button
              key={x.id}
              class={`${i === s.ui.current ? 'current' : ''} ${isAnswered(s.answers[x.id]) ? 'answered' : ''}`}
              aria-label={`Question ${x.number}${isAnswered(s.answers[x.id]) ? ', answered' : ', no answer yet'}`}
              aria-current={i === s.ui.current ? 'step' : undefined}
              onClick={() => goToQuestion(i)}
            >
              {x.number}
            </button>
          ))}
        </nav>
        <span class="spacer" />
        <span class={`timer${left < 5 * 60_000 ? ' low' : ''}`} role="timer" aria-label={`Time left ${fmtTime(left)}`} data-testid="timer">
          {fmtTime(left)}
        </span>
        <span class="pill accent" data-testid="mode-pill">
          {mode === 'text' ? 'Text' : mode === 'maths' ? 'Maths' : 'Diagram'}
        </span>
        <span class="pill" data-testid="lang-pill" lang={s.ui.lang === 'hi' ? 'hi' : 'en'}>
          {s.ui.lang === 'hi' ? 'हिं' : 'EN'}
        </span>
        {onDeviceStatus.value === 'available' ? (
          <button class={`pill ${engine.error.value ? 'warn' : ''}`} onClick={toggleOnDevice} title="Switch between cloud and on-device speech recognition" data-testid="engine-pill">
            {engine.usingOnDevice.value ? 'On-device' : 'Cloud speech'}
          </button>
        ) : (
          <span class={`pill ${engine.error.value ? 'warn' : ''}`} title="Speech is recognised by the browser's cloud service" data-testid="engine-pill">
            {engine.usingOnDevice.value ? 'On-device' : 'Cloud speech'}
          </span>
        )}
        <button class="btn quiet" onClick={() => (helpOpen.value = true)} aria-label="Help: what can I say">
          Help
        </button>
      </header>

      <main class="exam-main" id="main">
        <div class="exam-inner">
          <section class="qcard" aria-labelledby="qtext">
            <div class="qnum">Q{q.number}</div>
            <div style={{ flex: 1 }}>
              <div class="qtext" id="qtext" lang={q.lang} data-testid="question-text">
                {q.text}
              </div>
              <div class="qmeta">
                {q.marks} marks · answer in {q.lang === 'hi' ? 'Hindi' : 'English'} · {q.mode} question
              </div>
            </div>
            <button class="btn" onClick={() => speak(`Question ${q.number}. ${q.text}`, q.lang)} aria-label="Read the question aloud">
              Read aloud
            </button>
          </section>

          {lastSpoken.value && !lastSpoken.value.voiced && (
            <p class="notice warn" role="status" lang={lastSpoken.value.lang}>
              <strong>Bolpen says:</strong> {lastSpoken.value.text}
            </p>
          )}

          <section class="answer" aria-label={`Your answer to question ${q.number}`} data-testid="answer">
            {mode === 'diagram' || a.blocks.some((b) => b.kind === 'diagram') ? <DiagramPanel question={q} answer={a} live={mode === 'diagram'} /> : null}
            <AnswerView
              answer={{ ...a, blocks: a.blocks.filter((b) => b.kind !== 'diagram') }}
              interim={[pendingText.value, engine.interim.value].filter(Boolean).join(' ')}
              freshId={lastSentenceId}
              live
              mode={mode}
              marks={mode === 'text' ? { cursor: cursor.value, selection: selection.value, choices: choice.value?.ranges ?? [], numbers: true } : undefined}
            />
            {choice.value && choice.value.options.length > 0 && (
              <ol class="choice-list" data-testid="choice-list" aria-label="Other guesses. Say a number.">
                {choice.value.options.map((o) => (
                  <li key={o}>{o}</li>
                ))}
              </ol>
            )}
            {mode === 'text' && <KeyboardEdit key={q.id} answer={a} />}
          </section>
        </div>
      </main>

      <Dock />
      <ConfirmBar />
      <HelpOverlay />
      <div class="sr-only" aria-live="polite" aria-atomic="true">
        {announce.value}
      </div>
    </div>
  );
}

function useLastSentenceId(a: { blocks: any[] }) {
  for (let i = a.blocks.length - 1; i >= 0; i--) {
    const b = a.blocks[i];
    if (b.kind === 'text') {
      const p = b.paragraphs[b.paragraphs.length - 1];
      return p?.sentences[p.sentences.length - 1]?.id ?? null;
    }
  }
  return null;
}

// Errors that mean there is no usable microphone: Bolpen switches calmly to typing.
const NO_MIC = ['not-allowed', 'service-not-allowed', 'audio-capture', 'unsupported'];
const noMic = () => NO_MIC.includes(engine.errorKind.value ?? '');

function orbState(): string {
  if (noMic()) return 'nomic';
  if (engine.error.value && engine.state.value === 'error') return 'error';
  if (speaking.value) return 'speaking';
  if (paused.value || engine.state.value === 'off') return 'paused';
  if (engine.state.value === 'hearing') return 'hearing';
  if (engine.state.value === 'starting') return 'processing';
  return 'listening';
}

const ORB_LABEL: Record<string, string> = {
  nomic: 'No microphone. Tap to try again.',
  error: 'Microphone problem. Tap to try again.',
  speaking: 'Bolpen is speaking',
  paused: 'Paused. Tap or say "start listening".',
  hearing: 'Hearing you',
  processing: 'Starting to listen',
  listening: 'Listening. Tap to pause.',
};

// Stays open across the exam and review screens once opened.
const typingOpen = signal(!hasRecognition);

export function Dock() {
  const typing = typingOpen.value;
  const setTyping = (f: (t: boolean) => boolean) => (typingOpen.value = f(typingOpen.value));
  const [typed, setTyped] = useState('');
  const [tick, setTick] = useState(0);
  const [chipVisible, setChipVisible] = useState(true);
  const inputRef = useRef<HTMLInputElement>(null);
  const state = orbState();
  const s = session.value!;

  useEffect(() => {
    // Hints change slowly, and never while the student is speaking.
    const t = setInterval(() => engine.state.value !== 'hearing' && setTick((n) => n + 1), 12000);
    return () => clearInterval(t);
  }, []);

  // No microphone: open the typing box and put the cursor in it.
  const missing = noMic();
  useEffect(() => {
    if (!missing) return;
    typingOpen.value = true;
    setTimeout(() => inputRef.current?.focus(), 50);
  }, [missing]);

  // Undo stays on the chip for 4 seconds.
  useEffect(() => {
    setChipVisible(true);
    const t = setTimeout(() => setChipVisible(false), 4000);
    return () => clearTimeout(t);
  }, [chip.value?.id]);

  const hintKey = confirmPrompt.value
    ? 'confirm'
    : choice.value
      ? 'choose'
      : selection.value
        ? 'selected'
    : checkWords.active.value
      ? 'check'
      : spelling.value !== null
        ? 'spelling'
        : paused.value
          ? 'paused'
          : s.ui.mode;
  const pinned = !!(choice.value || selection.value);

  async function onOrb() {
    if (state === 'error' || state === 'nomic' || engine.state.value === 'off') {
      await startListening();
      return;
    }
    paused.value = !paused.value;
    earcon(paused.value ? 'paused' : 'on');
    await log({ type: 'command', questionId: currentQuestion.value!.id, data: { command: paused.value ? 'pause' : 'resume', via: 'button' } });
    showChip(paused.value ? 'Paused listening' : 'Listening again', 'info');
  }

  const c = chip.value;
  return (
    <footer class="dock">
      <button class={`orb ${state}`} onClick={onOrb} aria-label={ORB_LABEL[state]} title={ORB_LABEL[state]} data-testid="mic-orb" data-state={state}>
        <span class="ring" style={{ transform: `scale(${1 + mic.level.value * 0.35})` }} />
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
          {state === 'paused' || state === 'nomic' ? (
            <>
              <rect x="9" y="2" width="6" height="12" rx="3" />
              <path d="M5 10v1a7 7 0 0 0 14 0v-1M12 18v4M3 3l18 18" />
            </>
          ) : (
            <>
              <rect x="9" y="2" width="6" height="12" rx="3" />
              <path d="M5 10v1a7 7 0 0 0 14 0v-1M12 18v4" />
            </>
          )}
        </svg>
      </button>

      <div class="dock-mid">
        {c ? (
          <div class={`chip ${c.kind === 'blocked' ? 'blocked' : c.kind === 'hint' ? 'hint' : ''}`} data-testid="last-action" key={c.id}>
            <span class="text" title={c.text}>
              {c.text}
            </span>
            {c.undoable && chipVisible && (
              <button class="btn quiet" style={{ minHeight: '36px', padding: '4px 10px' }} onClick={undoFromChip}>
                Undo
              </button>
            )}
          </div>
        ) : (
          <div class="chip" style={{ opacity: 0.7 }}>
            <span class="text">Say your answer. Every action shows up here with an Undo.</span>
          </div>
        )}
        <div class="hints" aria-label="You can say">
          You can say: {hintsFor(hintKey, pinned ? 0 : tick).map((h, i) => (
            <>
              {i ? ' · ' : ''}
              <b>"{h}"</b>
            </>
          ))}
        </div>
        <div class={`status-line ${engine.error.value && !missing ? 'err' : ''}`} role="status" data-testid="status-line">
          {(missing ? 'No microphone, so voice is off. Type exactly what you would say below. It works the same way.' : engine.error.value) ??
            (checkWords.current.value
              ? `Checking word ${checkWords.current.value.n} of ${checkWords.current.value.total}: "${checkWords.current.value.word}"`
              : paused.value
                ? 'Paused. Only "start listening" works now.'
                : spelling.value !== null
                  ? `Spelling: ${spelling.value.toUpperCase() || '…'}`
                  : '')}
        </div>
        {typing && (
          <form
            class="typebox"
            onSubmit={(e) => {
              e.preventDefault();
              submitTyped(typed);
              setTyped('');
              inputRef.current?.focus();
            }}
          >
            <input
              ref={inputRef}
              type="text"
              {...noAssist}
              value={typed}
              onInput={(e) => setTyped(e.currentTarget.value)}
              placeholder='Type exactly what you would say, e.g. "the sky is blue full stop"'
              aria-label="Type instead (testing). Goes through the same pipeline as speech."
              data-testid="type-input"
            />
            <button class="btn" type="submit" data-testid="type-send">
              Send
            </button>
          </form>
        )}
      </div>

      <div class="stack" style={{ alignItems: 'flex-end', gap: '4px' }}>
        <button class="link-btn" onClick={() => setTyping((t) => !t)} data-testid="type-toggle">
          {typing ? 'Hide typing' : 'Type instead (testing)'}
        </button>
        {s.ui.mode === 'text' && (
          <button class="link-btn" onClick={() => (keyboardOpen.value = !keyboardOpen.value)} data-testid="keyboard-edit">
            {keyboardOpen.value ? 'Close keyboard edit' : 'Keyboard edit (logged)'}
          </button>
        )}
        <button class="link-btn" onClick={() => (focusMode.value = !focusMode.value)}>
          {focusMode.value ? 'Focus mode on' : 'Focus mode'}
        </button>
      </div>
    </footer>
  );
}

export function ConfirmBar() {
  const c = confirmPrompt.value;
  if (!c) return null;
  const yes = c.kind === 'submit' ? 'yes submit' : 'yes clear';
  return (
    <div class="confirm-bar" role="alertdialog" aria-label={c.text} data-testid="confirm-bar">
      <strong>{c.text}</strong>
      <button class="btn primary" onClick={() => submitTyped(yes)}>
        {c.kind === 'submit' ? 'Yes, submit' : 'Yes, clear'}
      </button>
      <button class="btn" onClick={() => submitTyped('no')}>
        No
      </button>
    </div>
  );
}
