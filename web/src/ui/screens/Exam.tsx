import { signal } from '@preact/signals';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { hasOptions, isObjective, OPTION_LETTERS } from '@shared/paper';
import { LANGS } from '@shared/langs';
import { lossText } from '@shared/parts';
import { hasAnswer } from '../../state/editor';
import { hasPicture } from '../../paper/parse';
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
  natInput,
  paused,
  readQuestionAloud,
  remainingMs,
  renamePage,
  session,
  showChip,
  spelling,
  startListening,
  submitTyped,
  undoFromChip,
} from '../../state/exam';
import { accounts, isOwn } from '../../state/account';
import { closeNotebook } from '../../state/notebooks';
import { openExam } from '../../state/open-exam';
import { blocked, resumeExam } from '../../state/lock';
import { calc } from '../../state/exam-calc';
import { checkWords } from '../../state/exam-check';
import { choice, cursor, selection } from '../../state/exam-edit';
import { arrival, partHints } from '../../state/exam-parts';
import { focusMode, readAloud } from '../../state/prefs';
import { navigate, route } from '../../router';
import { earcon } from '../../speech/earcons';
import { offlineWarning } from '../../speech/offline';
import { lastSpoken, speaking } from '../../speech/speaker';
import { piperNotice, piperProgress, progressText } from '../../speech/piper';
import { online } from '../../state/network';
import { hasRecognition, UNSUPPORTED_MESSAGE } from '../../speech/support';
import { enterFullscreen } from '../begin';
import { guideStep } from '../../state/guide';
import { AppHeader } from '../components/AppHeader';
import { Icon } from '../components/Icon';
import { Menu, MenuItem } from '../components/Menu';
import { OpenExamNotice, openExamCommands, useOpenExam } from '../components/OpenExamNotice';
import { ScreenVoice } from '../components/ScreenVoice';
import { SettingsButton } from '../components/Settings';
import { SpeedPill } from '../components/SpeedPill';
import { livePreview } from '../../state/preview';
import { Wordmark } from '../components/Wordmark';
import { AnswerView } from '../exam/AnswerView';
import { DiagramPanel } from '../exam/DiagramPanel';
import { RoughModes, RoughView } from '../exam/RoughView';
import { ExamGuard } from '../exam/ExamGuard';
import { WaitingRoom } from '../exam/WaitingRoom';
import { HelpOverlay } from '../exam/HelpOverlay';
import { LevelMeter } from '../exam/LevelMeter';
import { CalculatorButton, CalculatorPanel } from '../exam/Calculator';
import { hintsFor } from '../exam/hints';
import { confirmText, examLang, stringsFor, titleLang, type Strings } from '../i18n';
import '../exam/exam.css';
import { KeyboardEdit, keyboardOpen } from '../exam/KeyboardEdit';
import { NatKeypad } from '../exam/NatKeypad';
import { PartTabs, SectionNote } from '../exam/PartTabs';
import { ExamActions, PaletteLegend, QuestionPalette } from '../exam/QuestionPalette';

const noAssist = { spellcheck: false, autocomplete: 'off', autocorrect: 'off', autocapitalize: 'off' } as const;

function fmtTime(ms: number) {
  const s = Math.ceil(ms / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}` : `${m}:${String(sec).padStart(2, '0')}`;
}

export function Exam() {
  const running = () => !!session.value && !session.value.submitted && isOwn(session.value) && (engine.state.value !== 'off' || listenRequested.value || !hasRecognition);
  const [phase, setPhase] = useState<'loading' | 'resume' | 'running' | 'other'>(running() ? 'running' : 'loading');

  useEffect(() => {
    if (phase !== 'loading') return;
    (async () => {
      // Another student's exam left open on this computer is never opened (or touched) here.
      const open = await openExam();
      if (open && !open.mine) return setPhase('other');
      if (!session.value) await resumeExam();
      const s = session.value;
      if (!s) return navigate('/', true);
      if (s.submitted) return navigate('/sheet', true);
      // Locked (lock mode, after a reload): the lock screen comes first; unlocking carries on.
      // Waiting for the invigilator: the waiting room, until the exam starts.
      setPhase(running() || s.locked || s.waiting ? 'running' : 'resume');
    })();
  }, [phase]);

  const notebook = session.value?.header.kind === 'notebook';
  const tr = stringsFor(notebook ? 'en' : examLang(session.value?.paper));

  if (phase === 'loading') return <main class="screen">Loading…</main>;
  if (phase === 'other') return <OthersExam />;
  if (session.value?.waiting && !session.value.submitted) return <WaitingRoom />;
  if (phase === 'resume') {
    return (
      <main class="screen narrow">
        <AppHeader space={notebook ? 'student' : undefined} />
        <div class="card stack start-card" style={{ textAlign: 'center', alignItems: 'center' }}>
          <h1>{notebook ? session.value!.paper.title : tr.examSaved}</h1>
          <p class="muted">{notebook ? 'Your notebook is ready. Start writing to turn on the microphone.' : tr.nothingLost}</p>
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
            {notebook ? 'Start writing' : tr.continueExam}
            <Icon name="arrow" />
          </button>
        </div>
      </main>
    );
  }
  return <ExamRunning />;
}

/** The exam open on this computer is another student's: whose, and leaving it. Their answers are not shown. */
function OthersExam() {
  const { open, leave } = useOpenExam();
  const home = () => navigate(accounts.value.student ? '/student' : '/', true);
  useEffect(() => {
    if (open === null) home();
  }, [open]);
  return (
    <main class="screen narrow">
      <AppHeader />
      <h1>This is not your exam</h1>
      {open && <OpenExamNotice open={open} leave={leave} />}
      <p>
        <button class="link-btn" onClick={home} data-testid="others-exam-back">
          Back to my exams
        </button>
      </p>
      <ScreenVoice commands={openExamCommands(open, leave)} />
    </main>
  );
}

function ExamRunning() {
  const s = session.value!;
  const q = currentQuestion.value!;
  // Writing the question's rough work instead of its answer.
  const rough = !!s.ui.rough;
  const a = currentAnswer.value!;
  const mode = s.ui.mode;
  const left = remainingMs.value;
  const lastSentenceId = useLastSentenceId(a);
  const view = {
    interim: livePreview.value?.words,
    mathPreview: mode === 'maths' ? livePreview.value?.math : null,
    freshId: lastSentenceId,
    live: true,
    mode,
    lang: s.ui.lang,
    marks: mode === 'text' ? { cursor: cursor.value, selection: selection.value, choices: choice.value?.ranges ?? [], numbers: true } : undefined,
  };
  // A student's notebook uses this same screen: pages instead of questions, no timer, nothing to submit.
  const notebook = s.header.kind === 'notebook';
  // The exam's screen is in the exam's language; a student's own notebook stays English.
  const tr = stringsFor(notebook ? 'en' : examLang(s.paper));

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
    { kind: 'label', text: tr.menuWriting },
    { text: typingOpen.value ? tr.hideTyping : tr.typeInstead, icon: 'keyboard', meta: tr.sameAsSpeaking, onSelect: () => (typingOpen.value = !typingOpen.value) },
    ...(mode === 'text'
      ? [{ text: keyboardOpen.value ? tr.closeKeyboardEdit : tr.editWithKeyboard, icon: 'pencil' as const, meta: tr.recorded, onSelect: () => (keyboardOpen.value = !keyboardOpen.value), testid: 'keyboard-edit' }]
      : []),
  ];

  // Read aloud automatically: the question on screen when the exam opens (moving reads each new one).
  useEffect(() => {
    if (readAloud.value && !notebook) readQuestionAloud(q, arrival(s.paper, null, q.id, tr)?.spoken);
  }, [s.id]);

  // A long answer: the words just written (or being heard), or the board being drawn on, stay in view, above the buttons, as
  // the student cannot be expected to scroll after every sentence. Nothing moves unless the
  // writing changed, so "scroll up" to read is never undone; a new question starts at its top.
  const shownId = useRef<string | null>(null);
  const hearing = view.interim;
  useEffect(() => {
    const main = document.getElementById('main');
    if (notebook || !main) return;
    if (shownId.current !== q.id) {
      shownId.current = q.id;
      main.scrollTop = 0;
      return;
    }
    // With the calculator open, what is said goes to it and the answer does not change.
    if (calc.value.open) return;
    main.querySelector(mode === 'diagram' ? '.board-panel' : '.caret')?.scrollIntoView({ block: 'nearest' });
  }, [q.id, a.blocks, hearing, mode]);

  const status = engineStatus(tr, notebook);
  const name = s.centre?.title ?? s.paper.title;

  return (
    <div class={`exam${focusMode.value ? ' focus-mode' : ''}${guideStep.value !== null ? ' guided' : ''}`} inert={blocked} lang={langAttr(s.paper, notebook)}>
      {/* In an exam: which exam, whether Bolpen is listening, the time, the calculator when allowed,
          help and settings, and nothing else. The question numbers are in the palette, and writing
          tools are in the bar below. */}
      <header class={`topbar${notebook ? '' : ' exam-top'}`}>
        <Wordmark small />
        {notebook ? (
          <>
            <span class="nb-title" title={s.paper.title} data-testid="notebook-title">
              {s.paper.title}
            </span>
            <nav class="navdots" aria-label="Pages">
              {s.paper.questions.map((x, i) => (
                <button
                  key={x.id}
                  class={`${i === s.ui.current ? 'current' : ''} ${hasAnswer(x, s.answers[x.id]) ? 'answered' : ''}`}
                  aria-label={`Page ${x.number}${x.text !== `Page ${x.number}` ? `, ${x.text}` : ''}`}
                  aria-current={i === s.ui.current ? 'step' : undefined}
                  onClick={() => goToQuestion(i)}
                >
                  {x.number}
                </button>
              ))}
              <button class="nav-add" onClick={() => void addPage()} aria-label="New page" title="New page (say &quot;new page&quot;)" data-testid="new-page">
                +
              </button>
            </nav>
            <span class="spacer" />
          </>
        ) : (
          <h1 class="exam-name" lang={titleLang(name)} title={name} data-testid="exam-name">
            {name}
          </h1>
        )}
        <span class={`engine-status ${status.cls}`} title={status.title} data-testid="engine-pill">
          <i />
          {status.text}
          {!notebook && status.cls === 'live' && <LevelMeter />}
        </span>
        {notebook ? (
          <SpeedPill />
        ) : (
          <span class={`timer${left < 5 * 60_000 ? ' low' : ''}`} role="timer" aria-label={tr.timeLeft(fmtTime(left))} data-testid="timer">
            <Icon name="clock" size={16} />
            {fmtTime(left)}
          </span>
        )}
        <CalculatorButton />
        <button class="icon-btn" onClick={() => (helpOpen.value = true)} aria-label={tr.whatCanISay} title={tr.whatCanISay}>
          <Icon name="help" />
        </button>
        <SettingsButton />
        {notebook && (
          <>
            <Menu items={menu} label={tr.moreOptions} testid="exam-menu" />
            <button class="btn" onClick={() => void closeNotebook()} data-testid="close-notebook">
              Close notebook
            </button>
          </>
        )}
      </header>

      {!notebook && <PartTabs />}

      <main class={`exam-main${notebook ? '' : ' exam-fill'}`} id="main">
        {lastSpoken.value && !lastSpoken.value.voiced && (
          <p class="notice warn spoken-note" role="status" lang={lastSpoken.value.lang}>
            <strong>{tr.bolpenSays}</strong> {lastSpoken.value.text}
          </p>
        )}
        <div class={`exam-body${notebook ? '' : ' has-cbt'}${calc.value.open ? ' calc-open' : ''}`}>
        <article class={`paper${mode === 'diagram' ? ' is-diagram' : ''}`}>
          <header class="paper-head">
            <div class="paper-q" style={{ flex: 1 }}>
              {notebook ? (
                <div class="meta">
                  <span>{`Page ${q.number} of ${s.paper.questions.length}`}</span>
                  <span class="tag" data-testid="mode-pill">
                    {tr.modeName[mode]}
                  </span>
                  <span class="tag" data-testid="lang-pill" lang={s.ui.lang}>
                    {LANGS[s.ui.lang].native}
                  </span>
                </div>
              ) : (
                <>
                <SectionNote paper={s.paper} questionId={q.id} />
                {/* One plain line, as printed on a paper: "Q1 · 3 marks · Text · English". */}
                <p class="qline" data-testid="question-line">
                  <b>{tr.questionShort(q.number)}</b> · {tr.marks(q.marks)}
                  {q.negative ? ` (${tr.ifWrong(lossText(q.negative))})` : ''} ·{' '}
                  <span data-testid="mode-pill">{isObjective(q.mode) ? tr.modeName[q.mode] : tr.modeName[mode]}</span> ·{' '}
                  <span data-testid="lang-pill" lang={s.ui.lang}>
                    {LANGS[s.ui.lang].native}
                  </span>
                </p>
                </>
              )}
              <div class="qtext" id="qtext" lang={q.lang} data-testid="question-text">
                {q.text}
              </div>
              {q.image && <img class="qimage" src={q.image} alt={q.describe ?? tr.questionImage(q.number)} data-testid="question-image" />}
              {hasOptions(q.mode) && q.options?.length ? (
                <ol
                  class={`mcq${q.mode === 'msq' ? ' msq' : ''}`}
                  aria-label={q.mode === 'msq' ? tr.optionsMsq : tr.optionsMcq}
                  data-testid={q.mode === 'msq' ? 'msq' : 'mcq'}
                >
                  {q.options.map((o, i) => {
                    const letter = OPTION_LETTERS[i];
                    const on = q.mode === 'msq' ? !!a.choices?.includes(letter) : a.choice === letter;
                    const say = q.mode === 'msq' ? `${on ? 'remove' : 'add'} option ${letter}` : on ? 'clear my choice' : `option ${letter}`;
                    return (
                      <li key={letter}>
                        <button class={`mcq-option${on ? ' on' : ''}`} aria-pressed={on} onClick={() => submitTyped(say, 'tap')} data-testid={`option-${letter}`}>
                          <span class="mcq-letter">{on ? <Icon name="check" size={16} /> : letter}</span>
                          <span lang={q.lang}>{o}</span>
                        </button>
                      </li>
                    );
                  })}
                </ol>
              ) : null}
              {q.mode === 'nat' && (
                <NatKeypad value={a.number ?? ''} onKey={(key) => natInput({ key }, 'keypad')} onTyped={(value) => natInput({ value }, 'keyboard')} words={tr} />
              )}
            </div>
            {!notebook && (
              <button class="icon-btn" onClick={() => readQuestionAloud(q)} aria-label={tr.readQuestionAloud} title={tr.readQuestionAloud}>
                <Icon name="speaker" />
              </button>
            )}
          </header>
          {!notebook && paperQuestion.value && !isObjective(paperQuestion.value.mode) && s.roughAllowed !== false && (
            <div class="area-switch" role="group" aria-label={tr.answerOrRough}>
              <button class={!rough ? 'on' : ''} aria-pressed={!rough} onClick={() => rough && submitTyped('back to answer', 'tap')} data-testid="area-answer">
                {tr.answer}
              </button>
              <button class={rough ? 'on' : ''} aria-pressed={rough} onClick={() => !rough && submitTyped('rough work', 'tap')} data-testid="area-rough">
                {tr.roughWork}
              </button>
            </div>
          )}
          <section
            class={`answer${rough ? ' is-rough' : ''}`}
            aria-label={notebook ? `${q.text}, page ${q.number}` : rough || isObjective(q.mode) ? tr.roughFor(q.number) : tr.answerFor(q.number)}
            data-testid="answer"
            data-area={rough ? 'rough' : 'answer'}
          >
            {(rough || isObjective(q.mode)) && (
              // The label stays directly inside the answer area: the theme leaves out the ruled lines by it.
              <div class="rough-label rough-top">
                <span data-testid={rough ? 'rough-label' : undefined}>{rough ? tr.roughKept : tr.roughNotMarked}</span>
                <RoughModes mode={mode} words={tr} />
              </div>
            )}
            {rough || isObjective(q.mode) ? (
              // Rough work keeps every diagram where it was drawn, among the words and maths.
              <RoughView question={q} answer={a} ghost={mode === 'diagram' ? livePreview.value?.ghost : null} view={view} />
            ) : (
              <>
                {mode === 'diagram' || a.blocks.some((b) => b.kind === 'diagram') ? (
                  <DiagramPanel question={q} answer={a} live={mode === 'diagram'} ghost={mode === 'diagram' ? livePreview.value?.ghost : null} />
                ) : null}
                <AnswerView answer={{ ...a, blocks: a.blocks.filter((b) => b.kind !== 'diagram') }} {...view} />
              </>
            )}
            {choice.value?.answer && (
              <p class="choice-list" data-testid="choice-list" role="status">
                {choice.value.prompt}
              </p>
            )}
            {choice.value && choice.value.options.length > 0 && (
              <ol class="choice-list" data-testid="choice-list" aria-label={tr.otherGuesses}>
                {choice.value.options.map((o) => (
                  <li key={o}>{o}</li>
                ))}
              </ol>
            )}
            {mode === 'text' && <KeyboardEdit key={q.id} answer={a} />}
          </section>
          {!notebook && <ExamActions words={tr} />}
        </article>
        {!notebook && (
          <>
            <CalculatorPanel />
            <QuestionPalette />
            <PaletteLegend />
          </>
        )}
        </div>
      </main>

      <Dock menu={notebook ? undefined : menu} />
      <ConfirmBar />
      <HelpOverlay />
      <div class="sr-only" aria-live="polite" aria-atomic="true">
        {announce.value}
      </div>
      {/* Leaving the window and pasting matter in an exam, not in a student's own notebook. */}
      {!notebook && <ExamGuard />}
    </div>
  );
}

/** The light in the header. An exam says only "Listening"; where the speech goes is in its title and in Settings. */
function engineStatus(tr: Strings, full: boolean): { text: string; cls: string; title: string } {
  const e = tr.engine;
  const why = tr.engineTitle;
  if (noMic()) return { text: e.typing, cls: 'warn', title: why.typing };
  if (offlineWarning.value) return { text: e.offlineType, cls: 'warn', title: offlineWarning.value };
  if (engine.error.value) return { text: e.reconnecting, cls: 'warn', title: engine.error.value };
  if (paused.value) return { text: e.paused, cls: '', title: why.paused };
  if (engine.state.value === 'off') return { text: e.notListening, cls: '', title: why.off };
  if (engine.usingOnDevice.value && !online.value) return { text: e.offlineLaptop, cls: 'live', title: why.offlineLaptop };
  return {
    text: !full ? e.listening : engine.usingOnDevice.value ? e.listeningDevice : e.listeningCloud,
    cls: 'live',
    title: engine.eleven.value ? 'Speech is recognised by ElevenLabs' : engine.usingOnDevice.value ? why.device : why.cloud,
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

/** The exam screen's words, or English in a student's own notebook. */
const examWords = (s: { header: { kind?: string }; paper: { questions: { lang: string }[] } }) => stringsFor(s.header.kind === 'notebook' ? 'en' : examLang(s.paper));

/** The screen's language for screen readers and fonts, when it is not English. */
function langAttr(paper: { questions: { lang: string }[] }, notebook: boolean): string | undefined {
  const lang = notebook ? 'en' : examLang(paper);
  return lang === 'en' ? undefined : lang;
}

/** The words of a text answer, which the editing hints are made from. */
const answerText = (a: { blocks: any[] } | null) =>
  a ? a.blocks.flatMap((b) => (b.kind === 'text' ? b.paragraphs.flatMap((p: any) => p.sentences.map((x: any) => x.text)) : [])).join(' ') : '';

// Stays open across the exam and review screens once opened.
const typingOpen = signal(!hasRecognition);
/** When the box last opened by itself. A press on its button just then was meant to open it, not to close it. */
let openedItself = -Infinity;
const JUST_OPENED_MS = 700;
/** The line being typed, kept when the review page opens over it. Only for the exam it was typed in. */
const draft = signal({ exam: '', text: '' });
/** When a page with the cursor in this box was last left: the next page's box takes the cursor, so no letter typed meanwhile is lost. */
let leftTyping = -Infinity;

/** The one place the student looks for feedback: mic, what just happened (with Undo), what to say next. */
export function Dock({ menu }: { menu?: MenuItem[] } = {}) {
  const typing = typingOpen.value;
  const [tick, setTick] = useState(0);
  const [chipVisible, setChipVisible] = useState(true);
  const inputRef = useRef<HTMLInputElement>(null);
  const state = orbState();
  const s = session.value!;
  const tr = examWords(s);
  const typed = draft.value.exam === s.id ? draft.value.text : '';
  const setTyped = (text: string) => (draft.value = { exam: s.id, text });

  useLayoutEffect(() => {
    const box = inputRef.current;
    if (box && performance.now() - leftTyping < 1000) {
      box.focus({ preventScroll: true });
      box.setSelectionRange(box.value.length, box.value.length);
    }
    leftTyping = -Infinity;
    return () => {
      if (inputRef.current && document.activeElement === inputRef.current) leftTyping = performance.now();
    };
  }, []);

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
    if (!typingOpen.peek()) openedItself = performance.now();
    typingOpen.value = true;
    setTimeout(() => inputRef.current?.focus(), 50);
  }, [missing, offline, !!noSpeech]);

  // The reading voice's news (a download starting or finished, a voice that could not start), in
  // the chip: only what happens while the exam is open, not a download on the setup screen.
  useEffect(() => {
    let last = piperNotice.peek()?.id ?? 0;
    return piperNotice.subscribe((n) => {
      if (!n || n.id <= last) return;
      last = n.id;
      showChip(n.text, 'info');
    });
  }, []);

  // Undo stays on the chip for 4 seconds.
  useEffect(() => {
    setChipVisible(true);
    const t = setTimeout(() => setChipVisible(false), 4000);
    return () => clearTimeout(t);
  }, [chip.value?.id]);

  const hintKey = confirmPrompt.value
    ? 'confirm'
    : choice.value
      ? choice.value.kind
        ? choice.value.kind
        : choice.value.answer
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
              : currentQuestion.value && isObjective(currentQuestion.value.mode) && s.ui.mode === 'text'
                ? currentQuestion.value.mode
                : s.ui.mode;
  const pinned = !!(choice.value || selection.value);
  // A question with a picture: its description is one thing to say.
  const pictured = !!currentQuestion.value && hasPicture(currentQuestion.value);
  // Hints in the language the student is answering in, made from their own words where they can
  // be; "are you sure?" names the same replies as its prompt.
  const c = confirmPrompt.value;
  const hintOpts = {
    lang: s.ui.lang,
    answer: hintKey === 'text' ? answerText(currentAnswer.value) : '',
    confirm: c ? confirmText(s.header.kind === 'notebook' ? 'en' : examLang(s.paper), c.kind) : undefined,
    parts: ['text', 'maths', 'diagram', 'mcq', 'msq', 'nat'].includes(hintKey) && currentQuestion.value ? partHints(s.paper, currentQuestion.value.id, s.ui.lang) : undefined,
  };
  // The review page has its own two things to say, until "are you sure?" is asked.
  const reviewing = route.value.startsWith('/review') && !c && !checkWords.active.value;
  const hintList = (key: typeof hintKey, at: number) =>
    reviewing ? [tr.handIn, tr.backToExam].map((t) => t.toLowerCase()) : pictured && ['text', 'maths', 'diagram', 'mcq', 'msq', 'nat'].includes(key) ? ['describe the picture', ...hintsFor(key, at, 2, hintOpts)] : hintsFor(key, at, 3, hintOpts);

  async function onOrb() {
    if (state === 'error' || state === 'nomic' || engine.state.value === 'off') {
      await startListening();
      return;
    }
    paused.value = !paused.value;
    earcon(paused.value ? 'paused' : 'on');
    await log({ type: 'command', questionId: currentQuestion.value!.id, data: { command: paused.value ? 'pause' : 'resume', via: 'button' } });
    showChip(paused.value ? tr.pausedListening : tr.listeningAgain, 'info');
  }

  const shown = chip.value;
  const statusText =
    (missing
      ? // A microphone that stopped working says what to check (that line is English only).
        engine.errorKind.value === 'audio-capture' && engine.error.value && tr === stringsFor('en')
        ? `${engine.error.value} Or type below. It works the same way.`
        : tr.noMic(typeof isSecureContext === 'boolean' && !isSecureContext)
      : noSpeech
        ? noSpeech
        : offline
          ? // The engine's own reason is English; other exams get the plain line in their language.
            tr === stringsFor('en')
            ? `${engine.error.value ?? 'Speech service unreachable.'} Type below while it keeps trying.`
            : tr.speechUnreachable
          : engine.error.value) ??
    (checkWords.current.value
      ? tr.checkingWord(checkWords.current.value.n, checkWords.current.value.total, checkWords.current.value.word)
      : paused.value
        ? tr.pausedOnly
        : spelling.value !== null
          ? `${tr.spelling}: ${spelling.value.toUpperCase() || '…'}`
          : '');

  return (
    <footer class="dock">
      <div class="dock-bar">
        <button class={`orb ${state}`} onClick={onOrb} aria-label={tr.orb[state]} title={tr.orb[state]} data-testid="mic-orb" data-state={state}>
          <span class="ring" style={{ transform: `scale(${1 + mic.level.value * 0.35})` }} />
          <Icon name={state === 'paused' || state === 'nomic' ? 'micOff' : 'mic'} />
        </button>

        <div class="dock-mid">
          {shown ? (
            <div class={`chip ${shown.kind === 'blocked' ? 'blocked' : shown.kind === 'hint' ? 'hint' : ''}`} data-testid="last-action" key={shown.id}>
              <span class="text" title={shown.text}>
                {shown.text}
              </span>
              {shown.undoable && chipVisible && (
                <button class="undo" onClick={undoFromChip}>
                  {tr.undo}
                </button>
              )}
            </div>
          ) : (
            <div class="chip idle" aria-hidden="true">
              <span class="text" />
            </div>
          )}
          <div class={`status-line ${(engine.error.value || noSpeech) && !missing ? 'err' : ''}`} role="status" data-testid="status-line">
            {statusText}
          </div>
          {/* Not a live region: a screen reader hears the start and the end (in the chip), not every megabyte. */}
          {piperProgress.value && (
            <div class="status-line" data-testid="voice-download">
              {progressText(piperProgress.value)}
            </div>
          )}
          {!statusText && !piperProgress.value && (
            <div class="hints" aria-label={tr.youCanSay}>
              {tr.tryLabel} {hintList(hintKey, pinned ? 0 : tick).map((h, i) => (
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
            const open = !typing || performance.now() - openedItself < JUST_OPENED_MS;
            typingOpen.value = open;
            if (open) setTimeout(() => inputRef.current?.focus(), 30);
          }}
          aria-pressed={typing}
          aria-label={typing ? tr.hideTyping : tr.typeToggle}
          title={typing ? tr.hideTyping : tr.typeInstead}
          data-testid="type-toggle"
        >
          <Icon name="keyboard" />
        </button>
        {/* Writing in other ways, beside the keyboard button: the exam's header has no menu. */}
        {menu && <Menu up items={menu} label={tr.moreOptions} testid="exam-menu" />}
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
            placeholder={tr.typePlaceholder}
            aria-label={tr.typeAria}
            data-testid="type-input"
          />
          <button class="btn primary" type="submit" data-testid="type-send">
            {s.header.kind === 'notebook' ? 'Send' : tr.writeIt}
          </button>
        </form>
      )}
    </footer>
  );
}

export function ConfirmBar() {
  const c = confirmPrompt.value;
  const s = session.value;
  if (!c) return null;
  // The buttons send the English words, which every language takes; their names are the exam's.
  const yes = c.kind === 'submit' ? 'yes submit' : 'yes clear';
  const tr = s ? examWords(s) : stringsFor('en');
  return (
    <div class="confirm-bar" role="alertdialog" aria-label={c.text} data-testid="confirm-bar">
      <strong>{c.text}</strong>
      <button class="btn primary" onClick={() => submitTyped(yes)}>
        {c.kind === 'submit' ? tr.yesSubmit : tr.yesClear}
      </button>
      <button class="btn" onClick={() => submitTyped('no')}>
        {tr.no}
      </button>
    </div>
  );
}
