import { signal } from '@preact/signals';
import { useEffect, useRef, useState } from 'preact/hooks';
import { OPTION_LETTERS } from '@shared/paper';
import { LANGS } from '@shared/langs';
import { questionToSpeech } from '../../paper/speech';
import { isAnswered } from '../../state/editor';
import {
  addPage,
  announce,
  chip,
  confirmPrompt,
  currentAnswer,
  currentQuestion,
  engine,
  paperQuestion,
  goToQuestion,
  helpOpen,
  listenRequested,
  log,
  mic,
  onDeviceStatus,
  openReview,
  paused,
  remainingMs,
  renamePage,
  resumeSession,
  session,
  showChip,
  spelling,
  startListening,
  submitTyped,
  toggleOnDevice,
  undoFromChip,
} from '../../state/exam';
import { closeNotebook } from '../../state/notebooks';
import { checkWords } from '../../state/exam-check';
import { choice, cursor, selection } from '../../state/exam-edit';
import { answerSize, cyclePaper, cycleTheme, focusMode, paper, PAPER_NAME, speechRate, theme } from '../../state/prefs';
import { navigate } from '../../router';
import { earcon } from '../../speech/earcons';
import { onDeviceAvailability } from '../../speech/engine';
import { offlineWarning } from '../../speech/offline';
import { lastSpoken, nextRate, nextVoice, pickVoice, speak, speaking } from '../../speech/speaker';
import { voiceLabel } from '../../speech/voices';
import { online } from '../../state/network';
import { hasRecognition, UNSUPPORTED_MESSAGE } from '../../speech/support';
import { loadSetup, saveSetup } from '../../state/setup';
import { enterFullscreen } from '../begin';
import { guideStep } from '../../state/guide';
import { AppHeader } from '../components/AppHeader';
import { Icon } from '../components/Icon';
import { Menu, MenuItem } from '../components/Menu';
import { SpeedPill } from '../components/SpeedPill';
import { livePreview } from '../../state/preview';
import { Wordmark } from '../components/Wordmark';
import { AnswerView } from '../exam/AnswerView';
import { DiagramPanel } from '../exam/DiagramPanel';
import { HelpOverlay } from '../exam/HelpOverlay';
import { hintsFor } from '../exam/hints';
import { KeyboardEdit, keyboardOpen } from '../exam/KeyboardEdit';

const noAssist = { spellcheck: false, autocomplete: 'off', autocorrect: 'off', autocapitalize: 'off' } as const;

function fmtTime(ms: number) {
  const s = Math.ceil(ms / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}` : `${m}:${String(sec).padStart(2, '0')}`;
}

export function Exam() {
  const running = () => !!session.value && !session.value.submitted && (engine.state.value !== 'off' || listenRequested.value || !hasRecognition);
  const [phase, setPhase] = useState<'loading' | 'resume' | 'running'>(running() ? 'running' : 'loading');

  useEffect(() => {
    if (phase !== 'loading') return;
    (async () => {
      if (!session.value) await resumeSession();
      const s = session.value;
      if (!s) return navigate('/', true);
      if (s.submitted) return navigate('/sheet', true);
      setPhase(running() ? 'running' : 'resume');
    })();
  }, [phase]);

  const notebook = session.value?.header.kind === 'notebook';
  // Leaving the window and pasting matter in an exam, not in a student's own notebook.
  useIntegrityWatch(phase === 'running' && !notebook);

  if (phase === 'loading') return <main class="screen">Loading…</main>;
  if (phase === 'resume') {
    return (
      <main class="screen narrow">
        <AppHeader space={notebook ? 'student' : undefined} />
        <div class="card stack start-card" style={{ textAlign: 'center', alignItems: 'center' }}>
          <h1>{notebook ? session.value!.paper.title : 'Your exam is saved'}</h1>
          <p class="muted">{notebook ? 'Your notebook is ready. Start writing to turn on the microphone.' : 'Nothing was lost. Continue to carry on from where you stopped.'}</p>
          {!hasRecognition && <p class="notice warn">{UNSUPPORTED_MESSAGE}</p>}
          <button
            class="btn primary big"
            data-testid={notebook ? 'start-writing' : 'continue-exam'}
            autoFocus
            onClick={async () => {
              if (!notebook) enterFullscreen();
              setPhase('running');
              if (hasRecognition) await startListening();
            }}
          >
            {notebook ? 'Start writing' : 'Continue exam'}
            <Icon name="arrow" />
          </button>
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

const MODE_NAME = { text: 'Text', maths: 'Maths', diagram: 'Diagram' } as const;
const THEME_NAME = { auto: 'Automatic', light: 'Light', dark: 'Dark', contrast: 'High contrast' } as const;

function ExamRunning() {
  const s = session.value!;
  const q = currentQuestion.value!;
  // Writing the question's rough work instead of its answer.
  const rough = !!s.ui.rough;
  const a = currentAnswer.value!;
  const mode = s.ui.mode;
  const left = remainingMs.value;
  const lastSentenceId = useLastSentenceId(a);
  // A student's notebook uses this same screen: pages instead of questions, no timer, nothing to submit.
  const notebook = s.header.kind === 'notebook';
  const thing = notebook ? 'Page' : 'Question';

  const menu: MenuItem[] = [
    ...(notebook
      ? ([
          { kind: 'label', text: 'Notebook' },
          { text: 'New page', icon: 'pencil', meta: 'say "new page"', onSelect: () => void addPage(), testid: 'menu-new-page' },
          {
            text: 'Rename this page',
            icon: 'pencil',
            meta: 'say "rename page to …"',
            onSelect: () => {
              const t = prompt('Name this page', q.text);
              if (t) void renamePage(t);
            },
            testid: 'menu-rename-page',
          },
          { text: 'Print or save as PDF', icon: 'print', meta: 'say "export"', onSelect: () => navigate('/notebook/print'), testid: 'menu-export' },
        ] as MenuItem[])
      : []),
    { kind: 'label', text: 'Writing' },
    { text: typingOpen.value ? 'Hide typing' : 'Type instead', icon: 'keyboard', meta: 'same as speaking', onSelect: () => (typingOpen.value = !typingOpen.value) },
    ...(mode === 'text'
      ? [{ text: keyboardOpen.value ? 'Close keyboard edit' : 'Edit with the keyboard', icon: 'pencil' as const, meta: 'recorded', onSelect: () => (keyboardOpen.value = !keyboardOpen.value), testid: 'keyboard-edit' }]
      : []),
    { kind: 'label', text: 'Display' },
    { text: focusMode.value ? 'Focus mode on' : 'Focus mode', icon: 'focus', onSelect: () => (focusMode.value = !focusMode.value) },
    { text: 'Bigger text', icon: 'textSize', meta: `${answerSize.value}px`, onSelect: () => (answerSize.value = Math.min(40, answerSize.value + 3)) },
    { text: 'Smaller text', icon: 'textSize', onSelect: () => (answerSize.value = Math.max(18, answerSize.value - 3)) },
    { text: 'Theme', icon: 'theme', meta: THEME_NAME[theme.value], onSelect: cycleTheme },
    { text: 'Paper colour', icon: 'theme', meta: PAPER_NAME[paper.value], onSelect: cyclePaper, testid: 'menu-paper' },
    { kind: 'label', text: 'Speech' },
    { text: 'Reading voice', icon: 'speaker', meta: pickVoice(s.ui.lang) ? voiceLabel(pickVoice(s.ui.lang)) : 'Best available', onSelect: () => void nextVoice(s.ui.lang), testid: 'menu-voice' },
    { text: 'Reading speed', icon: 'speaker', meta: `${speechRate.value}x`, onSelect: () => nextRate(s.ui.lang), testid: 'menu-rate' },
    onDeviceStatus.value === 'available'
      ? { text: engine.usingOnDevice.value ? 'Use cloud speech' : 'Use on-device speech', icon: 'chip', meta: 'private', onSelect: toggleOnDevice }
      : {
          text: 'Check for on-device speech',
          icon: 'chip',
          onSelect: async () => {
            const st = await onDeviceAvailability(engine.lang);
            onDeviceStatus.value = st;
            const setup = loadSetup();
            if (setup) saveSetup({ ...setup, onDeviceStatus: st });
            showChip(st === 'available' ? 'On-device speech is available. Open this menu again to switch.' : 'On-device speech is not available in this browser. Bolpen uses cloud speech.', 'info');
          },
        },
    { text: 'What can I say?', icon: 'help', meta: 'say "help"', onSelect: () => (helpOpen.value = true) },
  ];

  const status = engineStatus();

  return (
    <div class={`exam${focusMode.value ? ' focus-mode' : ''}${guideStep.value !== null ? ' guided' : ''}`}>
      <header class="topbar">
        <Wordmark small />
        {notebook && (
          <span class="nb-title" title={s.paper.title} data-testid="notebook-title">
            {s.paper.title}
          </span>
        )}
        <nav class="navdots" aria-label={notebook ? 'Pages' : 'Questions'}>
          {s.paper.questions.map((x, i) => (
            <button
              key={x.id}
              class={`${i === s.ui.current ? 'current' : ''} ${isAnswered(s.answers[x.id]) ? 'answered' : ''}`}
              aria-label={notebook ? `Page ${x.number}${x.text !== `Page ${x.number}` ? `, ${x.text}` : ''}` : `Question ${x.number}${isAnswered(s.answers[x.id]) ? ', answered' : ', no answer yet'}`}
              aria-current={i === s.ui.current ? 'step' : undefined}
              onClick={() => goToQuestion(i)}
            >
              {x.number}
            </button>
          ))}
          {notebook && (
            <button class="nav-add" onClick={() => void addPage()} aria-label="New page" title="New page (say &quot;new page&quot;)" data-testid="new-page">
              +
            </button>
          )}
        </nav>
        <span class="spacer" />
        <span class={`engine-status ${status.cls}`} title={status.title} data-testid="engine-pill">
          <i />
          {status.text}
        </span>
        <SpeedPill />
        {!notebook && (
          <span class={`timer${left < 5 * 60_000 ? ' low' : ''}`} role="timer" aria-label={`Time left ${fmtTime(left)}`} data-testid="timer">
            {fmtTime(left)}
          </span>
        )}
        <button class="icon-btn" onClick={() => (helpOpen.value = true)} aria-label="What can I say?" title="What can I say?">
          <Icon name="help" />
        </button>
        <Menu items={menu} label="More options" testid="exam-menu" />
        {notebook ? (
          <button class="btn" onClick={() => void closeNotebook()} data-testid="close-notebook">
            Close notebook
          </button>
        ) : (
          <button class="btn" onClick={() => openReview(false)} data-testid="finish">
            Finish
          </button>
        )}
      </header>

      <main class="exam-main" id="main">
        {lastSpoken.value && !lastSpoken.value.voiced && (
          <p class="notice warn spoken-note" role="status" lang={lastSpoken.value.lang}>
            <strong>Bolpen says:</strong> {lastSpoken.value.text}
          </p>
        )}
        <article class={`paper${mode === 'diagram' ? ' is-diagram' : ''}`}>
          <header class="paper-head">
            <div style={{ flex: 1 }}>
              <div class="meta">
                <span>
                  {thing} {q.number}
                  {notebook ? ` of ${s.paper.questions.length}` : ''}
                </span>
                {!notebook && (
                  <span>
                    {q.marks} {q.marks === 1 ? 'mark' : 'marks'}
                  </span>
                )}
                <span class="tag" data-testid="mode-pill">
                  {q.mode === 'mcq' ? 'Multiple choice' : MODE_NAME[mode]}
                </span>
                <span class="tag" data-testid="lang-pill" lang={s.ui.lang}>
                  {LANGS[s.ui.lang].native}
                </span>
              </div>
              <div class="qtext" id="qtext" lang={q.lang} data-testid="question-text">
                {q.text}
              </div>
              {q.image && <img class="qimage" src={q.image} alt={`Question ${q.number} as printed on the paper`} data-testid="question-image" />}
              {q.mode === 'mcq' && q.options?.length ? (
                <ol class="mcq" aria-label="Options. Say the letter, for example “option B”." data-testid="mcq">
                  {q.options.map((o, i) => {
                    const letter = OPTION_LETTERS[i];
                    const on = a.choice === letter;
                    return (
                      <li key={letter}>
                        <button
                          class={`mcq-option${on ? ' on' : ''}`}
                          aria-pressed={on}
                          onClick={() => submitTyped(on ? 'clear my choice' : `option ${letter}`)}
                          data-testid={`option-${letter}`}
                        >
                          <span class="mcq-letter">{on ? <Icon name="check" size={16} /> : letter}</span>
                          <span lang={q.lang}>{o}</span>
                        </button>
                      </li>
                    );
                  })}
                </ol>
              ) : null}
            </div>
            {!notebook && (
              <button class="icon-btn" onClick={() => speak(questionToSpeech(q), q.lang)} aria-label="Read the question aloud" title="Read the question aloud">
                <Icon name="speaker" />
              </button>
            )}
          </header>
          {!notebook && paperQuestion.value?.mode !== 'mcq' && s.roughAllowed !== false && (
            <div class="area-switch" role="group" aria-label="Answer or rough work">
              <button class={!rough ? 'on' : ''} aria-pressed={!rough} onClick={() => rough && submitTyped('back to answer')} data-testid="area-answer">
                Answer
              </button>
              <button class={rough ? 'on' : ''} aria-pressed={rough} onClick={() => !rough && submitTyped('rough work')} data-testid="area-rough">
                Rough work
              </button>
            </div>
          )}
          <section
            class={`answer${rough ? ' is-rough' : ''}`}
            aria-label={notebook ? `${q.text}, page ${q.number}` : rough || q.mode === 'mcq' ? `Rough work for question ${q.number}` : `Your answer to question ${q.number}`}
            data-testid="answer"
            data-area={rough ? 'rough' : 'answer'}
          >
            {q.mode === 'mcq' && <div class="rough-label">Rough work (not marked)</div>}
            {rough && (
              <div class="rough-label" data-testid="rough-label">
                Rough work · kept, not marked · say "back to answer"
              </div>
            )}
            {mode === 'diagram' || a.blocks.some((b) => b.kind === 'diagram') ? (
              <DiagramPanel question={q} answer={a} live={mode === 'diagram'} ghost={mode === 'diagram' ? livePreview.value?.ghost : null} />
            ) : null}
            <AnswerView
              answer={{ ...a, blocks: a.blocks.filter((b) => b.kind !== 'diagram') }}
              interim={livePreview.value?.words}
              mathPreview={mode === 'maths' ? livePreview.value?.math : null}
              freshId={lastSentenceId}
              live
              mode={mode}
              marks={mode === 'text' ? { cursor: cursor.value, selection: selection.value, choices: choice.value?.ranges ?? [], numbers: true } : undefined}
            />
            {choice.value?.answer && (
              <p class="choice-list" data-testid="choice-list" role="status">
                {choice.value.prompt}
              </p>
            )}
            {choice.value && choice.value.options.length > 0 && (
              <ol class="choice-list" data-testid="choice-list" aria-label="Other guesses. Say a number.">
                {choice.value.options.map((o) => (
                  <li key={o}>{o}</li>
                ))}
              </ol>
            )}
            {mode === 'text' && <KeyboardEdit key={q.id} answer={a} />}
          </section>
        </article>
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

function engineStatus(): { text: string; cls: string; title: string } {
  const where = engine.usingOnDevice.value ? 'on-device' : 'cloud speech';
  if (noMic()) return { text: 'Typing', cls: 'warn', title: 'No microphone. Typing works the same way as speaking.' };
  if (offlineWarning.value) return { text: 'Offline · type instead', cls: 'warn', title: offlineWarning.value };
  if (engine.error.value) return { text: 'Reconnecting', cls: 'warn', title: engine.error.value };
  if (paused.value) return { text: 'Paused', cls: '', title: 'Say "start listening" to continue' };
  if (engine.state.value === 'off') return { text: 'Not listening', cls: '', title: 'Tap the microphone to start' };
  if (engine.usingOnDevice.value && !online.value)
    return { text: 'Offline · speech on this laptop', cls: 'live', title: 'No internet. Speech is recognised on this laptop, so you can keep speaking.' };
  return {
    text: `Listening · ${where}`,
    cls: 'live',
    title: engine.usingOnDevice.value ? 'Speech is recognised on this computer' : "Speech is recognised by the browser's cloud service",
  };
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

/** The one place the student looks for feedback: mic, what just happened (with Undo), what to say next. */
export function Dock() {
  const typing = typingOpen.value;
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

  // No microphone, or the speech service failing again and again (offline, or a browser such
  // as Brave that blocks it): open the typing box and put the cursor in it. Listening keeps
  // retrying in the background.
  const missing = noMic();
  const offline = engine.networkFails.value >= 3;
  // No internet and no offline speech for this language on this laptop.
  const noSpeech = offlineWarning.value;
  useEffect(() => {
    if (!missing && !offline && !noSpeech) return;
    typingOpen.value = true;
    setTimeout(() => inputRef.current?.focus(), 50);
  }, [missing, offline, !!noSpeech]);

  // Undo stays on the chip for 4 seconds.
  useEffect(() => {
    setChipVisible(true);
    const t = setTimeout(() => setChipVisible(false), 4000);
    return () => clearTimeout(t);
  }, [chip.value?.id]);

  const hintKey = confirmPrompt.value
    ? 'confirm'
    : choice.value
      ? choice.value.answer
        ? 'x_or_one'
        : 'choose'
      : selection.value
        ? 'selected'
        : checkWords.active.value
          ? 'check'
          : spelling.value !== null
            ? 'spelling'
            : paused.value
              ? 'paused'
              : currentQuestion.value?.mode === 'mcq' && s.ui.mode === 'text'
                ? 'mcq'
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
  const statusText =
    (missing
      ? typeof isSecureContext === 'boolean' && !isSecureContext
        ? 'No microphone, so voice is off: browsers allow it only on https:// or localhost. Type exactly what you would say below. It works the same way.'
        : 'No microphone, so voice is off. Type exactly what you would say below. It works the same way.'
      : noSpeech
        ? noSpeech
        : offline
          ? `${engine.error.value ?? 'Speech service unreachable.'} Type below while it keeps trying.`
          : engine.error.value) ??
    (checkWords.current.value
      ? `Checking word ${checkWords.current.value.n} of ${checkWords.current.value.total}: "${checkWords.current.value.word}"`
      : paused.value
        ? 'Paused. Only "start listening" works now.'
        : spelling.value !== null
          ? `Spelling: ${spelling.value.toUpperCase() || '…'}`
          : '');

  return (
    <footer class="dock">
      <div class="dock-bar">
        <button class={`orb ${state}`} onClick={onOrb} aria-label={ORB_LABEL[state]} title={ORB_LABEL[state]} data-testid="mic-orb" data-state={state}>
          <span class="ring" style={{ transform: `scale(${1 + mic.level.value * 0.35})` }} />
          <Icon name={state === 'paused' || state === 'nomic' ? 'micOff' : 'mic'} />
        </button>

        <div class="dock-mid">
          {c ? (
            <div class={`chip ${c.kind === 'blocked' ? 'blocked' : c.kind === 'hint' ? 'hint' : ''}`} data-testid="last-action" key={c.id}>
              <span class="text" title={c.text}>
                {c.text}
              </span>
              {c.undoable && chipVisible && (
                <button class="undo" onClick={undoFromChip}>
                  Undo
                </button>
              )}
            </div>
          ) : (
            <div class="chip idle">
              <span class="text">Speak your answer. Every action appears here, with Undo.</span>
            </div>
          )}
          <div class={`status-line ${(engine.error.value || noSpeech) && !missing ? 'err' : ''}`} role="status" data-testid="status-line">
            {statusText}
          </div>
          {!statusText && (
            <div class="hints" aria-label="You can say">
              Try: {hintsFor(hintKey, pinned ? 0 : tick, 3).map((h, i) => (
                <>
                  {i ? ' · ' : ''}
                  <b>"{h}"</b>
                </>
              ))}
            </div>
          )}
        </div>

        <button
          class="icon-btn"
          onClick={() => {
            typingOpen.value = !typing;
            if (!typing) setTimeout(() => inputRef.current?.focus(), 30);
          }}
          aria-pressed={typing}
          aria-label={typing ? 'Hide typing' : 'Type instead (works the same as speaking)'}
          title={typing ? 'Hide typing' : 'Type instead'}
          data-testid="type-toggle"
        >
          <Icon name="keyboard" />
        </button>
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
            aria-label="Type instead. Goes through the same steps as speech."
            data-testid="type-input"
          />
          <button class="btn primary" type="submit" data-testid="type-send">
            Send
          </button>
        </form>
      )}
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
