import { computed, signal } from '@preact/signals';
import { roughKey, type Answer } from '@shared/answers';
import { EventInput, headerHash, SessionHeader } from '@shared/events';
import { makeEvent } from '@shared/events';
import { sha256Canonical } from '@shared/hash';
import { isObjective, OPTION_LETTERS, type Question, type QuestionMode } from '@shared/paper';
import { EDIT_INSTRUCTION_HINT, interpret } from '../interpreter';
import { partsCtx } from '../interpreter/parts';
import { arrival } from './exam-parts';
import { incompleteEdit, joinEditParts } from '../interpreter/edit-commands';
import { rareWords } from '../interpreter/text';
import { listLetters } from '../interpreter/choice';
import { pressKey } from '../interpreter/nat';
import { commandPhrases, explain } from '../interpreter/commands';
import type { Action, Awaiting, CommandId, Mode } from '../interpreter/types';
import { navigate, route } from '../router';
import { encodeWav16k, MicPipeline } from '../speech/audio';
import { earcon } from '../speech/earcons';
import { NO_DETAIL, NO_PICTURE, pictureToSpeech, questionToSpeech } from '../paper/speech';
import { QUESTION_WORDS } from '../speech/reading-words';
import { countsToSpeech, STATUS_LABEL, STATUSES, statusCounts } from './palette';
import { ElevenEngine } from '../speech/engine-eleven';
import { watchOffline } from '../speech/offline';
import { recognitionSharesMic } from '../speech/support';
import { speak, speechAudible, speechHooks, stopSpeaking } from '../speech/speaker';
import type { Utterance } from '../speech/types';
import { clearSession, loadSession, putAudio, saveSession, StoredSession } from '../trust/db';
import type { CalibrationProfile } from './calibration-types';
import {
  answerToSpeech,
  appendText,
  atSentenceStart,
  clearAnswer,
  deleteLastSentence,
  deleteLastWord,
  diagramBlock,
  emptyAnswer,
  lastSentenceText,
  newId,
  newParagraph,
  newPoint,
  replaceLast,
} from './editor';
import { changeAccess, currentAccess, cyclePaper, focusMode, isDark, nudgeAnswerSize, paper, PAPER_NAME, pictureDescriptions, readAloud, settingsOpen, showShapeNumbers, speechRate, theme } from './prefs';
import type { Paper } from './prefs';
import type { AccessProfile } from '@shared/access';
import { onReview } from './exam-review';
import { elevenFailed, elevenToken, FELL_BACK, wantsEleven } from './speech-engine';
import { accountKey, accounts, isOwn } from './account';
import { serverConfig, SetupConfig, compensatoryMinutes, loadSetup, saveSetup } from './setup';
import { mathHandlers } from './exam-math';
import { diagramHandlers } from './exam-diagram';
import { handleRoughStep, takeBackEmptyDiagram } from './exam-rough';
import { calculatorHears } from './exam-calc';
import { helpHears } from './exam-help';
import { canPlayMadeVoice, madeVoicePlaying, playMadeVoice } from './question-voice';
import { submitExam } from '../trust/submit';
import { sha256Hex } from '@shared/hash';
import { checkWords } from './exam-check';
import { choice, cursor, editHandlers, selection } from './exam-edit';
import { PAUSE_FULL_STOP_MS, pauseFullStop, pauseMayEndSentence, PauseWatch } from './pause-stop';
import { describeScene } from '../interpreter/diagram/scene-ops';
import { measureFrom, resetSpeed } from './speed';
import { panelSpeech, settingSpeech } from './settings-voice';
import { allowedLangs } from './languages';
import { handleNavSoon, navCommands, navHelpOpen, navMessage, navPanel, navPaused } from './voice-nav';
import { LANGS, speechLangFor, type Lang } from '@shared/langs';
import { scrollView, type ScrollWay } from '../ui/scroll';
import { confirmText, examLang, stringsFor } from '../ui/i18n';


// ---------- state ----------

export const session = signal<StoredSession | null>(null);
// Chrome's recogniser, or ElevenLabs when the student chose it (see speech-engine.ts).
export const engine = new ElevenEngine({ onChunk: (fn) => mic.onChunk(fn), sampleRate: () => mic.sampleRate, token: elevenToken });
export const mic = new MicPipeline();

export interface Chip {
  id: number;
  text: string;
  kind: 'ok' | 'blocked' | 'hint' | 'info';
  undoable: boolean;
}
export const chip = signal<Chip | null>(null);
export const confirmPrompt = signal<{ kind: Exclude<Awaiting, null>; text: string } | null>(null);
export const paused = signal(false);
export const helpOpen = signal(false);
/** One help section to show on its own ("help drawing"), or null for all of them. */
export const helpTopic = signal<string | null>(null);
/** Letters collected in spelling mode; null when not spelling. */
export const spelling = signal<string | null>(null);
/** Dictated text waiting for the pause window before it is formatted. */
export const pendingText = signal('');
/** Last thing announced to screen readers. */
export const announce = signal('');
export const now = signal(Date.now());
export const calibration = signal<CalibrationProfile | null>(null);

export const currentQuestion = computed<Question | null>(() => {
  const s = session.value;
  const q = s ? (s.paper.questions[s.ui.current] ?? null) : null;
  // In rough work, the student writes into the question's rough work: the same question,
  // kept under its own key, so every voice tool works there unchanged.
  return q && s!.ui.rough ? { ...q, id: roughKey(q.id), mode: writingMode(q.mode) } : q;
});
/**
 * The mode for what is said on a question: multiple choice, multiple select and numerical answer
 * are answered by ticking or by a number, and anything else said on them is rough work, as text.
 */
export const writingMode = (mode: QuestionMode): Mode => (isObjective(mode) ? 'text' : (mode as Mode));

/** The question as printed (never its rough work). */
export const paperQuestion = computed<Question | null>(() => {
  const s = session.value;
  return s ? (s.paper.questions[s.ui.current] ?? null) : null;
});
export const currentAnswer = computed<Answer | null>(() => {
  const s = session.value;
  const q = currentQuestion.value;
  return s && q ? s.answers[q.id] : null;
});
/**
 * The exam clock: it stops only while the invigilator has paused the exam (a lock does not stop
 * it). In a centre's waiting room it has not started: the whole time is still left.
 */
export const clockNow = (s: StoredSession, at: number) => (s.waiting ? s.startedAtMs : s.held ? Math.min(at, s.held.at) : at);
export const remainingMs = computed(() => (session.value ? Math.max(0, session.value.endsAtMs - clockNow(session.value, now.value)) : 0));

let chipSeq = 0;
export function showChip(text: string, kind: Chip['kind'] = 'ok', undoable = false) {
  chip.value = { id: ++chipSeq, text, kind, undoable };
  announce.value = text;
}

// ---------- event log ----------

let tail: Promise<unknown> = Promise.resolve();

/** Called after every save (a notebook keeps its stored copy up to date this way). */
export const afterSave: ((s: StoredSession) => void)[] = [];

async function save(s: StoredSession) {
  await saveSession(s);
  for (const f of afterSave) f(s);
}

/** Appends one event to the hash chain, in order, and autosaves. */
export function log(input: EventInput) {
  const p = tail.then(async () => {
    const s = session.value;
    if (!s) return null;
    const prev = s.events[s.events.length - 1] ?? null;
    const ev = await makeEvent(prev, s.genesis, input);
    const cur = session.value!;
    cur.events.push(ev);
    session.value = { ...cur };
    await save(session.value);
    return ev;
  });
  tail = p.catch(() => {});
  return p;
}

export function flushLog() {
  return tail;
}

function persist() {
  const s = session.value;
  if (s) void save(s);
}

/** The open session is a student's notebook, not an exam: pages instead of questions, no timer, nothing to submit. */
export const isNotebook = computed(() => session.value?.header.kind === 'notebook');

/** Set by state/notebooks.ts, which imports this module (closing saves the notebook first). */
export const notebookActions: { close?: () => void } = {};

// ---------- answers and undo ----------

/** What changed last on each question, so "scratch that" only removes what was just said. */
type Change = 'content' | 'other' | 'pause_stop';
const lastChange: Record<string, Change> = {};

export function setAnswer(qid: string, next: Answer, kind: Change = 'other') {
  const s = session.value!;
  s.undo[qid] = [...(s.undo[qid] ?? []), s.answers[qid]].slice(-200);
  s.redo[qid] = [];
  s.answers = { ...s.answers, [qid]: next };
  lastChange[qid] = kind;
  session.value = { ...s };
  editHandlers.validate();
}

function undo(qid: string): boolean {
  const s = session.value!;
  const stack = s.undo[qid] ?? [];
  if (!stack.length) return false;
  const prev = stack[stack.length - 1];
  s.undo[qid] = stack.slice(0, -1);
  s.redo[qid] = [...(s.redo[qid] ?? []), s.answers[qid]];
  s.answers = { ...s.answers, [qid]: prev };
  lastChange[qid] = 'other';
  session.value = { ...s };
  editHandlers.validate();
  return true;
}

function redo(qid: string): boolean {
  const s = session.value!;
  const stack = s.redo[qid] ?? [];
  if (!stack.length) return false;
  const next = stack[stack.length - 1];
  s.redo[qid] = stack.slice(0, -1);
  s.undo[qid] = [...(s.undo[qid] ?? []), s.answers[qid]];
  s.answers = { ...s.answers, [qid]: next };
  session.value = { ...s };
  editHandlers.validate();
  return true;
}

/** Answers made by a full stop Bolpen added after a pause, so undo can say what it removed, in the record too. */
const pauseStopIn = new WeakMap<Answer, { sentenceId: string }>();

/** For the edit event: the undo or redo took away (or brought back) a full stop Bolpen added after a pause. */
function pauseStopNote(op: 'undid' | 'redid', stop: { sentenceId: string } | undefined) {
  return stop ? { [op]: 'auto_full_stop', sentenceId: stop.sentenceId } : {};
}

/** The Undo button on the action chip. */
export async function undoFromChip() {
  const q = currentQuestion.value;
  if (!q) return;
  await flushPending();
  const stop = pauseStopIn.get(session.value!.answers[q.id]);
  if (undo(q.id)) {
    await log({ type: 'edit', questionId: q.id, data: { op: 'undo', via: 'button', ...pauseStopNote('undid', stop) } });
    showChip('Undid the last change', 'info');
    diagramHandlers.onUndoRedo(q.id);
  }
}

// ---------- session lifecycle ----------

export function recogniserLang(lang: Lang): string {
  const c = calibration.value;
  // Calibration may pick a better English or Hindi variant; other languages use their own.
  if (lang === 'hi') return c?.langHi ?? 'hi-IN';
  if (lang === 'en') return c?.langEn ?? 'en-IN';
  return LANGS[lang].bcp47;
}

/**
 * When the clock starts. A centre exam either waits for the invigilator (the computer is told
 * when the exam starts), or has already started: its clock then counts from the server's start
 * time (as a time on this computer), so every candidate's exam ends together.
 */
export type ExamClock = { waiting: true } | { startedAtMs: number; startedAt: string };

export async function startSession(setup: SetupConfig, profile: CalibrationProfile | null, clockFrom?: ExamClock) {
  const paper = setup.paper;
  // The candidate's accessibility profile (from the class list, or the setup screen), in use from now on.
  const access = setup.access ? changeAccess(setup.access) : null;
  const compMin = compensatoryMinutes(setup.durationMin, setup.compensatory);
  const header: SessionHeader = {
    app: 'bolpen',
    appVersion: serverConfig.value.appVersion,
    sessionId: newId('S'),
    paperHash: await sha256Canonical(paper),
    paperTitle: paper.title,
    candidate: { name: setup.candidateName, roll: setup.roll },
    centre: serverConfig.value.centreName,
    ...(serverConfig.value.centreCode ? { centreCode: serverConfig.value.centreCode } : {}),
    startedAt: new Date().toISOString(),
    durationMin: setup.durationMin,
    compensatoryMin: compMin,
    calibrationHash: profile ? await sha256Canonical(profile) : null,
  };
  const first = paper.questions[0];
  const startMs = clockFrom && 'startedAtMs' in clockFrom ? clockFrom.startedAtMs : Date.now();
  const s: StoredSession = {
    id: header.sessionId,
    header,
    genesis: await headerHash(header),
    paper,
    events: [],
    answers: Object.fromEntries(paper.questions.map((q) => [q.id, emptyAnswer(q.id)])),
    undo: {},
    redo: {},
    ui: { current: 0, mode: writingMode(first.mode), lang: first.lang, modeByQuestion: {} },
    visited: [first.id],
    marked: [],
    startedAtMs: startMs,
    endsAtMs: startMs + (setup.durationMin + compMin) * 60_000,
    submitted: false,
    pauseMs: profile?.pauseMs ?? 1000,
    warned: [],
    roughAllowed: setup.roughWork !== false,
    pauseFullStops: setup.pauseFullStops !== false,
  };
  if (setup.lock) {
    s.lock = true;
    // A centre exam has no code: only the invigilator's board unlocks it.
    if (!setup.centre) s.lockCodeHash = await sha256Hex(`${s.id}:${setup.code}`);
  }
  if (setup.camera) s.camera = true;
  if (setup.calculator) s.calculator = true;
  if (setup.centre) s.centre = { ...setup.centre };
  const me = accounts.peek().student;
  if (me) s.startedBy = accountKey(me);
  if (access) s.access = access;
  if (clockFrom && 'waiting' in clockFrom) s.waiting = true;
  await clearSession();
  calibration.value = profile;
  resetSpeed();
  session.value = s;
  await saveSession(s);
  await log({
    type: 'session_start',
    questionId: null,
    data: {
      candidate: header.candidate,
      centre: header.centre,
      durationMin: setup.durationMin,
      compensatoryMin: compMin,
      questions: paper.questions.length,
      roughWork: setup.roughWork !== false,
      pauseFullStops: setup.pauseFullStops !== false,
      ...(setup.lock ? { lock: true } : {}),
      ...(setup.camera ? { camera: true } : {}),
      ...(setup.calculator ? { calculator: true } : {}),
      ...(setup.centre ? { centreExam: setup.centre.examId, studentId: setup.centre.studentId } : {}),
      ...(s.waiting ? { waiting: true } : {}),
      demoMode: serverConfig.value.demoMode,
      engine: wantsEleven() ? 'elevenlabs' : engine.preferOnDevice ? 'on-device' : 'cloud',
      browser: navigator.userAgent,
    },
  });
  if (access) await log({ type: 'settings_applied', questionId: null, data: { via: setup.centre ? 'login' : 'setup', profile: access } });
  if (profile) {
    await log({
      type: 'calibration_applied',
      questionId: null,
      data: {
        profileHash: header.calibrationHash,
        langEn: profile.langEn,
        langHi: profile.langHi,
        pauseMs: profile.pauseMs,
        corrections: profile.corrections,
        demo: !!profile.demo,
      },
    });
  }
  // Logged in after the invigilator started the exam: it starts at once, with the time left.
  if (clockFrom && 'startedAt' in clockFrom) await log({ type: 'invigilator_control', questionId: null, data: { action: 'start', startedAt: clockFrom.startedAt, late: true } });
  startClock();
}

/** Restores a saved session after a refresh. */
export async function resumeSession(): Promise<boolean> {
  const s = await loadSession();
  if (!s) return false;
  session.value = s;
  if (s.submitted) return true;
  const roll = s.header.candidate.roll;
  try {
    const raw = localStorage.getItem(`bolpen.calibration.${roll}`);
    calibration.value = raw ? JSON.parse(raw) : null;
  } catch {
    calibration.value = null;
  }
  await log({ type: 'session_resumed', questionId: null, data: { events: s.events.length } });
  startClock();
  return true;
}

let clock: ReturnType<typeof setInterval> | null = null;
function startClock() {
  if (clock) clearInterval(clock);
  clock = setInterval(tick, 1000);
  tick();
}

function tick() {
  now.value = Date.now();
  const s = session.value;
  if (!s || s.submitted || s.waiting || s.header.kind === 'notebook') return;
  const left = s.endsAtMs - clockNow(s, now.value);
  for (const min of [10, 5]) {
    if (left <= min * 60_000 && left > 0 && !s.warned.includes(min)) {
      s.warned.push(min);
      persist();
      earcon('warning');
      // In the exam's language, like the rest of the candidate's screen.
      const lang = examLang(s.paper);
      const left = stringsFor(lang).minutesLeft(min);
      showChip(left, 'hint');
      void speak(`${left}${LANGS[lang]?.fullStop ?? '.'}`, lang);
    }
  }
  if (left <= 0 && !submitting) {
    showChip('Time is up. Submitting your answers.', 'hint');
    void doSubmit(true);
  }
}

/** Opens the microphone and starts listening. Must be called from a click. */
export const onDeviceStatus = signal<string>('unknown');
/** True once listening was started in this page (the exam screen then shows straight away). */
export const listenRequested = signal(false);

export async function startListening() {
  listenRequested.value = true;
  engine.setPhrases(boostPhrases());
  engine.lang = recogniserLang(session.value?.ui.lang ?? 'en');
  const setup = loadSetup();
  engine.preferOnDevice = setup?.preferOnDevice ?? false;
  // Only the result of a check the user asked for (see Start.tsx); never probed automatically.
  onDeviceStatus.value = setup?.onDeviceStatus ?? 'unknown';
  const eleven = wantsEleven();
  // ElevenLabs is sent the sound of the page's own microphone, on a phone too.
  if (eleven || recognitionSharesMic()) {
    try {
      await mic.open();
    } catch {
      /* recognition may still work with its own mic access */
    }
  } else mic.close(); // a phone: recognition needs the microphone to itself
  engine.eleven.value = eleven && mic.ready.value;
  engine.known = calibration.value?.levels ?? null;
  engine.start(recognitionSharesMic() ? mic.track : null);
  earcon('on');
}

/** The status-bar toggle between cloud and on-device recognition (when the browser offers it). */
export async function toggleOnDevice() {
  const on = !engine.preferOnDevice;
  const setup = loadSetup();
  if (setup) saveSetup({ ...setup, preferOnDevice: on });
  engine.setOnDevice(on);
  await log({ type: 'command', questionId: currentQuestion.value?.id ?? null, data: { command: 'engine', onDevice: on } });
  showChip(on ? 'Switched to on-device speech (private, works offline)' : 'Switched to cloud speech', 'info');
}

/** Command phrases, maths words, the question's vocab and learned words boost recognition. */
export function boostPhrases(): string[] {
  const s = session.value;
  const cmds = commandPhrases().flatMap((c) => c.phrases);
  const maths = ['under root', 'end root', 'whole square', 'all over', 'plus minus', 'square', 'cube', 'raise to', 'theta', 'alpha', 'beta', 'pi', 'sin', 'cos', 'tan', 'next step'];
  const vocab = s ? s.paper.questions.flatMap((q) => [...q.vocab, ...rareWords(q.text)]) : [];
  // The paper's own words and the student's learned words first: the list is capped at 400, and
  // a name like "Rayleigh" matters more than one more way to say a command.
  return [...vocab, ...(calibration.value?.learnedWords ?? []), ...maths, ...cmds];
}

// ElevenLabs failed (no internet, no credit, a bad key): Chrome goes on listening, and it is said.
engine.onFallback = (why) => {
  elevenFailed.value = true;
  // On a phone Chrome needs the microphone to itself.
  if (!recognitionSharesMic()) mic.close();
  showChip(FELL_BACK, 'info');
  if (navCommands.peek()) navMessage.value = { heard: '', text: FELL_BACK, ok: true, at: Date.now() };
  const s = session.value;
  if (s && !s.submitted) void log({ type: 'command', questionId: currentQuestion.value?.id ?? null, data: { command: 'engine', engine: 'chrome', reason: why } });
};

speechHooks.before = () => engine.holdForSpeech();
speechHooks.after = () => engine.releaseAfterSpeech();
// A made question voice is sound too (question-voice.ts).
engine.audible = () => speechAudible() || madeVoicePlaying();
engine.onSpeechStuck = stopSpeaking;

// The internet dropped: speech moves to this laptop when it can, and the record says so.
watchOffline(engine, {
  switched: (lang) => {
    showChip('No internet. Speech now runs on this laptop.', 'info');
    // It stays on the laptop when the internet is back (no restart mid-sentence); the menu
    // offers cloud speech again.
    onDeviceStatus.value = 'available';
    const s = session.value;
    if (s && !s.submitted && WRITING_SCREENS.test(route.value.split('#')[0]))
      void log({ type: 'command', questionId: currentQuestion.value?.id ?? null, data: { command: 'engine', onDevice: true, reason: 'offline', lang } });
  },
});

// ---------- utterances ----------

/** The screens where speech writes: the exam, its review, and a notebook page. */
const WRITING_SCREENS = /^\/(?:exam|review|notebook)\/?$/;

engine.onFinal = (r) => {
  // Speech again: whatever was said before it was not followed by a pause.
  pauseWatch.heard();
  // Anywhere else, speech moves around the app: it is never written into a notebook or an
  // answer, and is not part of any record. Decided by the screen shown, so words said just
  // after leaving a notebook can never land in it.
  // Nor is it ever written into another student's exam left open on this computer.
  if (!WRITING_SCREENS.test(route.value.split('#')[0]) || !isOwn(session.peek())) {
    void handleNavSoon(r.transcript, r.alternatives);
    return;
  }
  const id = newId('u');
  // Chrome only confirms words after a short silence, so the speech is already in the ring buffer:
  // cut the clip straight away instead of waiting (the clip ends at the newest captured sample).
  void (async () => {
    let audio: Utterance['audio'];
    const pcm = mic.clip(r.startMs, r.endMs);
    if (pcm) {
      const wav = encodeWav16k(pcm, mic.sampleRate);
      const sha = await sha256Hex(wav);
      const durationMs = Math.round((wav.length - 44) / 32);
      try {
        await putAudio({ sha256: sha, utteranceId: id, durationMs, wav: new Blob([wav as BlobPart], { type: 'audio/wav' }) });
        audio = { sha256: sha, durationMs };
      } catch {
        audio = undefined;
      }
    }
    enqueue({ id, transcript: r.transcript, alternatives: r.alternatives, confidence: r.confidence, startMs: r.startMs, endMs: r.endMs, source: 'voice', lang: r.lang, audio });
  })();
};

/** A typed test line goes through exactly the same pipeline as a voice utterance. */
export function submitTyped(text: string, via?: 'guide' | 'tap') {
  const t = text.trim();
  if (!t) return;
  pauseWatch.heard();
  const at = performance.now();
  const u: Utterance = { id: newId('u'), transcript: t, alternatives: [t], confidence: 1, startMs: at, endMs: at, source: 'typed', lang: LANGS[session.value?.ui.lang ?? 'en'].bcp47 };
  if (via) u.via = via;
  enqueue(u);
}

/** The latest line heard (spoken, typed or played by the guide), for the guided demo's coach. */
export const lastHeard = signal<{ text: string; at: number } | null>(null);

let queue: Promise<void> = Promise.resolve();
function enqueue(u: Utterance) {
  lastHeard.value = { text: u.transcript, at: performance.now() };
  queue = queue
    .then(async () => {
      if (await handleUtterance(u)) measureFrom(u.endMs);
    })
    .catch((err) => {
      console.error(err);
      showChip('Something went wrong with that. Nothing was changed.', 'hint');
    });
}

export function whenIdle() {
  return queue.then(() => tail);
}

// ---------- full stops after pauses ----------
// A pause after a sentence ends it with a full stop, as dictation apps do. It is not a setting the
// user sees: the full stop is simply there, "undo" removes it, and the record lists each one.

/** The answer a pause would end, exactly as the student's words left it. */
let pauseTarget: { questionId: string; answer: Answer } | null = null;
/** What changed just before a pause's full stop: "scratch that" then removes both. */
const beforePauseStop: Record<string, Change> = {};

const pauseWatch = new PauseWatch((stillQuiet) => {
  // In line with the utterances, so a final already on its way is handled first.
  queue = queue.then(() => endSentenceAfterPause(stillQuiet)).catch((err) => console.error(err));
});

// Half-heard words count as speech: the student is still talking.
engine.interim.subscribe((t) => {
  if (t) pauseWatch.heard();
});

/** After words dictated at the end of a text answer, wait for a pause. */
function waitForPause(q: Question, u: Utterance) {
  const s = session.value;
  pauseTarget = null;
  pauseWatch.cancel();
  // Typed lines have no pauses; at a cursor the sentence goes on after it.
  if (!s || u.source !== 'voice' || s.pauseFullStops === false || s.ui.mode !== 'text' || cursor.value) return;
  pauseTarget = { questionId: q.id, answer: s.answers[q.id] };
  pauseWatch.arm();
}

export function stopWaitingForPause() {
  pauseTarget = null;
  pauseWatch.cancel();
}

async function endSentenceAfterPause(stillQuiet: () => boolean) {
  const target = pauseTarget;
  pauseTarget = null;
  const s = session.value;
  const q = currentQuestion.value;
  if (!target || !s || s.submitted || !q || !stillQuiet()) return;
  // Anything changed since the words were written (another question, an edit, undo): no full stop.
  if (q.id !== target.questionId || s.answers[q.id] !== target.answer) return;
  const allowed = pauseMayEndSentence({
    on: s.pauseFullStops !== false,
    mode: s.ui.mode,
    paused: paused.value,
    spelling: spelling.value !== null,
    waiting: !!confirmPrompt.value || !!choice.value || !!selection.value || checkWords.active.value,
    atCursor: !!cursor.value,
  });
  const r = allowed ? pauseFullStop(target.answer, s.ui.lang) : null;
  if (!r) return;
  const before = lastChange[q.id] ?? 'other';
  setAnswer(q.id, r.answer, 'pause_stop');
  beforePauseStop[q.id] = before;
  pauseStopIn.set(r.answer, { sentenceId: r.sentenceId });
  await log({
    type: 'auto_full_stop',
    questionId: q.id,
    data: { mark: r.mark, after: r.after, sentenceId: r.sentenceId, pauseMs: PAUSE_FULL_STOP_MS, lang: s.ui.lang },
  });
}

export function ctx() {
  const s = session.value!;
  return {
    mode: s.ui.mode,
    lang: s.ui.lang,
    paused: paused.value,
    awaiting: confirmPrompt.value?.kind ?? null,
    spelling: spelling.value !== null,
    mathCorrections: calibration.value?.corrections,
    options: currentQuestion.value?.mode === 'mcq' || currentQuestion.value?.mode === 'msq' ? (currentQuestion.value.options?.length ?? 0) : 0,
    multi: currentQuestion.value?.mode === 'msq',
    numeric: currentQuestion.value?.mode === 'nat',
    parts: currentQuestion.value ? partsCtx(s.paper, currentQuestion.value.id, isObjective(currentQuestion.value.mode) && !s.ui.rough) : undefined,
  };
}

// ---------- Settings and Help by voice (settings-voice.ts) ----------

// On the screens outside the exam, Help and pausing are their own.
navPanel.hear = async (said) => {
  const took = await panelSpeech(said, {
    helpShown: () => navHelpOpen.peek(),
    showHelp: (on) => (navHelpOpen.value = on),
    isPaused: () => navPaused.peek(),
    pause: (on) => (navPaused.value = on),
  });
  return took;
};
navPanel.setting = settingSpeech;

/**
 * Takes what was said when it is for an open panel, or is a setting said on its own. True when it
 * did: none of it goes near the answer.
 */
async function settingsHeard(u: Utterance): Promise<boolean> {
  // "Help maths" moves the open Help to that topic.
  if (helpOpen.peek() && !settingsOpen.peek()) {
    const a = interpret(u.transcript, ctx());
    if (a.type === 'command' && a.id === 'help_topic') {
      await runCommand(a.id, a.args ?? {}, u, a.explanation);
      return true;
    }
  }
  if (await panelSpeech(u.transcript)) return true;
  if ((paused.value && u.via !== 'tap') || confirmPrompt.value || spelling.value !== null) return false;
  const set = await settingSpeech(u.transcript);
  if (!set) return false;
  earcon(set.ok ? 'recognised' : 'error');
  showChip(`Heard "${u.transcript}" → ${set.text}`, set.ok ? 'info' : 'hint');
  return true;
}

/** Handles one utterance; returns false when there was no exam to apply it to. */
async function handleUtterance(u: Utterance): Promise<boolean> {
  const s = session.value;
  // In the waiting room nothing is written, but the screen can be set up by voice.
  if (s?.waiting && !s.submitted && !s.locked && !s.held) return settingsHeard(u);
  // Nothing is written while the exam is locked, paused by the invigilator, or not started.
  if (!s || s.submitted || s.locked || s.held || s.waiting) return false;
  const q = currentQuestion.value!;
  await log({
    type: u.source === 'typed' ? 'typed_input' : 'utterance',
    questionId: q.id,
    utteranceId: u.id,
    audioSha256: u.audio?.sha256,
    data: {
      transcript: u.transcript,
      alternatives: u.alternatives,
      confidence: u.confidence,
      source: u.source,
      lang: u.lang,
      startMs: Math.round(u.startMs),
      endMs: Math.round(u.endMs),
      ...(u.via ? { via: u.via } : {}),
    },
  });
  if (await settingsHeard(u)) return true;
  // The calculator, when the exam allows it: while it is open, everything said goes to it.
  if (await calculatorHears(u)) return true;
  // "Call the invigilator" (exam-help.ts).
  if (await helpHears(u)) return true;
  // Check-words mode reads its own answers.
  if (checkWords.active.value) {
    await checkWords.handle(u);
    return true;
  }
  // The review page has no answer on it: see exam-review.ts.
  if (route.value.startsWith('/review') && !confirmPrompt.value) {
    const go = onReview(interpret(u.transcript, { ...ctx(), alternatives: u.alternatives }), u.transcript, examLang(s.paper));
    if (go === 'hint') {
      showChip(stringsFor(examLang(s.paper)).reviewNext, 'hint');
      return true;
    }
    if (go !== 'stay') navigate('/exam');
    if (go === 'back') return true;
  }
  // A pending "say a number" question takes the next utterance if it is a number ("x or one?" a word).
  if (await editHandlers.choose(u)) return true;
  // Rough work: "add a diagram", "next diagram", "back to writing", "maths".
  if (await handleRoughStep(u)) return true;
  // "Stop listening" pauses the microphone, not the student's hands: a tap still works.
  const c = { ...ctx(), ...(u.via === 'tap' ? { paused: false } : {}), alternatives: u.alternatives };
  // The rest of an edit command Chrome cut in two at a pause ("delete" … "sentence 4"): read as one.
  const first = editStart;
  if (first) {
    clearTimeout(first.timer);
    editStart = null;
    const joined = joinEditParts(first.u.transcript, u.transcript);
    await apply(interpret(joined, c), { ...u, transcript: joined, alternatives: [joined], startMs: first.u.startMs });
    return true;
  }
  if (u.source === 'voice' && c.mode === 'text' && !c.paused && !c.awaiting && !c.spelling && incompleteEdit(u.transcript)) {
    const timer = setTimeout(() => {
      queue = queue.then(() => editStartAlone(u)).catch((err) => console.error(err));
    }, EDIT_JOIN_MS);
    editStart = { u, timer };
    return true;
  }
  await apply(interpret(u.transcript, c), u);
  return true;
}

/** How long the start of an edit command ("delete", "replace you in") waits for the rest. */
export const EDIT_JOIN_MS = 1500;
let editStart: { u: Utterance; timer: ReturnType<typeof setTimeout> } | null = null;

/** Nothing followed the start of an edit command: a whole command on its own is done, other words are never written. */
async function editStartAlone(u: Utterance) {
  if (editStart?.u !== u) return;
  editStart = null;
  if (!session.value || !currentQuestion.value) return;
  const action = interpret(u.transcript, ctx());
  await apply(action.type === 'content_text' ? { type: 'ignored', reason: 'edit-instruction', explanation: explain(u.transcript, EDIT_INSTRUCTION_HINT) } : action, u);
}

// ---------- text ----------

// Text is written the moment Chrome confirms it (no waiting window). Punctuation said on its own
// ("full stop") attaches to the sentence, so nothing needs to be held back and merged.
export async function flushPending() {
  pendingText.value = '';
}

// ---------- applying actions ----------

async function apply(action: Action, u: Utterance) {
  const q = currentQuestion.value!;
  switch (action.type) {
    case 'sequence':
      for (const a of action.actions) await apply(a, u);
      return;
    case 'content_text':
      await editHandlers.write(q, action.text, u);
      return waitForPause(q, u);
    case 'content_math':
      return mathHandlers.content(q, action.words, u, action.explanation, { heard: action.heard, xOrOne: action.xOrOne });
    case 'diagram':
      return diagramHandlers.op(q, action.op, u, action.explanation);
    case 'blocked': {
      earcon('blocked');
      showChip(action.explanation, 'blocked');
      await log({ type: 'blocked_request', questionId: q.id, utteranceId: u.id, data: { transcript: u.transcript, message: action.message } });
      void speak(action.message, session.value!.ui.lang);
      return;
    }
    case 'spell_letters': {
      spelling.value = (spelling.value ?? '') + action.letters;
      showChip(`Spelling: ${spelling.value.toUpperCase()}. Say "end spell" when done.`, 'info');
      return;
    }
    case 'ignored':
      showChip(action.explanation, 'hint');
      return;
    case 'command':
      return runCommand(action.id, action.args ?? {}, u, action.explanation);
  }
}

/** What is ticked, as Bolpen says it before reading the rest of an answer. */
function ticked(a: Answer): string {
  if (a.choice) return `You ticked option ${a.choice}. `;
  if (a.choices?.length) return `You ticked ${a.choices.length > 1 ? 'options' : 'option'} ${listLetters(a.choices)}. `;
  if (a.number) return `You entered ${a.number.replace(/^-/, 'minus ')}. `;
  return '';
}

/**
 * Numerical answer: sets the number (an empty one clears it). Every change, by voice, keypad or
 * keyboard, is logged with the number before and after, and saved; a spoken one is read back.
 */
async function setNumber(q: Question, a: Answer, value: string, via: 'voice' | 'keypad' | 'keyboard', u?: Utterance, explanation?: string) {
  const before = a.number ?? '';
  if (value === before) {
    if (via === 'voice') showChip(value ? `${value} is already entered.` : 'There is no number to clear.', 'hint');
    return;
  }
  const next = { ...a };
  if (value) next.number = value;
  else delete next.number;
  setAnswer(q.id, next);
  await log({ type: 'command', questionId: q.id, utteranceId: u?.id, data: { command: value ? 'nat_set' : 'nat_clear', value, before, via } });
  if (via !== 'voice') return;
  earcon('recognised');
  showChip(explanation ?? `Entered ${value}`, 'ok', true);
  const words = QUESTION_WORDS[q.lang];
  void speak(value ? words.entered(value.replace(/^-/, `${words.minus} `)) : words.cleared, q.lang);
}

/**
 * A key on the numerical-answer keypad ("7", ".", "-", "backspace", "clear"), or a number typed
 * into its box. It waits its turn behind anything being said, and, like speech, changes nothing
 * while the exam is locked, held by the invigilator or not started.
 */
export function natInput(input: { key: string } | { value: string }, via: 'keypad' | 'keyboard') {
  queue = queue
    .then(async () => {
      const s = session.value;
      const q = paperQuestion.value;
      if (!s || !q || s.submitted || s.locked || s.held || s.waiting || q.mode !== 'nat' || s.ui.rough) return;
      const a = s.answers[q.id];
      await setNumber(q, a, 'key' in input ? pressKey(a.number ?? '', input.key) : input.value, via);
    })
    .catch((err) => {
      console.error(err);
      showChip('Something went wrong with that. Nothing was changed.', 'hint');
    });
}

/**
 * Multiple select: ticks exactly these options ("set"), ticks them as well ("add") or unticks
 * them ("remove"). Every change is logged with what was ticked before and after.
 */
async function chooseMany(q: Question, a: Answer, op: 'set' | 'add' | 'remove', options: string[], u: Utterance, explanation: string) {
  const before = a.choices ?? [];
  const picked = options.filter(Boolean);
  const chosen = op === 'set' ? picked : op === 'add' ? [...before, ...picked.filter((l) => !before.includes(l))] : before.filter((l) => !picked.includes(l));
  const after = [...chosen].sort((x, y) => OPTION_LETTERS.indexOf(x) - OPTION_LETTERS.indexOf(y));
  if (after.join() === before.join()) {
    const already = !after.length ? 'No option is ticked.' : op === 'remove' ? `${listLetters(picked)} ${picked.length > 1 ? 'are' : 'is'} not ticked.` : `Ticked: ${listLetters(after)}.`;
    return showChip(already, 'hint');
  }
  const next = { ...a };
  if (after.length) next.choices = after;
  else delete next.choices;
  setAnswer(q.id, next);
  await log({ type: 'command', questionId: q.id, utteranceId: u.id, data: { command: after.length || op !== 'set' ? 'choose_many' : 'clear_choice', op, options: picked, before, after } });
  earcon('recognised');
  showChip(explanation, 'ok', true);
  void speak(after.length ? `Ticked: ${listLetters(after)}.` : 'No option is ticked.', 'en');
}

async function logCommand(id: CommandId, u: Utterance, extra: Record<string, unknown> = {}) {
  await log({ type: 'command', questionId: currentQuestion.value!.id, utteranceId: u.id, data: { command: id, ...extra } });
}

export async function goToQuestion(index: number, u?: Utterance, explanation?: string) {
  const s = session.value!;
  const notebook = s.header.kind === 'notebook';
  if (index < 0 || index >= s.paper.questions.length) {
    if (notebook) showChip(index < 0 ? 'This is the first page.' : `There is no page ${index + 1} yet. Say "new page" to add one.`, 'hint');
    else showChip(index < 0 ? 'This is the first question.' : `There is no question ${index + 1}. This paper has ${s.paper.questions.length}.`, 'hint');
    return;
  }
  await flushPending();
  const q = s.paper.questions[index];
  const came = notebook ? null : arrival(s.paper, s.paper.questions[s.ui.current]?.id ?? null, q.id, stringsFor(examLang(s.paper)));
  // A multiple-choice question is answered by ticking; anything else said is rough work, as text.
  // Moving to a question always lands on its answer, not its rough work: on a choice or number
  // question that is also its plain writing, where "B" and "15" answer it.
  s.ui = { ...s.ui, current: index, rough: false, mode: isObjective(q.mode) ? 'text' : (s.ui.modeByQuestion[q.id] ?? writingMode(q.mode)), lang: q.lang };
  if (!s.visited?.includes(q.id)) s.visited = [...(s.visited ?? []), q.id];
  session.value = { ...s };
  engine.setLang(recogniserLang(q.lang));
  editHandlers.reset();
  await log({ type: 'command', questionId: q.id, utteranceId: u?.id, data: { command: 'goto', question: q.id, via: u ? 'voice' : 'click' } });
  earcon('recognised');
  showChip(explanation ?? (notebook ? q.text : `${came ? `${came.title} · ` : ''}Question ${q.number}`), 'info');
  if (readAloud.value && !notebook) readQuestionAloud(q, came?.spoken);
}

/**
 * Reads a question aloud, with its picture's description for a student who has them on. `first`
 * is said before it in the same breath: the part and section the student has just come to.
 */
export function readQuestionAloud(q: Question, first?: string) {
  const text = questionToSpeech(q, pictureDescriptions.value);
  const lang = speechLangFor(q.text, q.lang);
  if (first) return void speak(`${first} ${text}`, lang);
  if (!canPlayMadeVoice()) return void speak(text, lang);
  // The voice made for this paper before the exam when there is one (question-voice.ts), Piper otherwise.
  void playMadeVoice(q, session.value?.paper.questions ?? [q], pictureDescriptions.value).then((done) => done || speak(text, lang));
}

/** A centre exam once it has started: the settings stay as they were set (text size and reading speed can still change). */
export function settingsFixed(s: StoredSession | null = session.value): boolean {
  return !!s && !!s.centre && !s.waiting && !s.submitted && s.header.kind !== 'notebook';
}

/** Settings changed from the Settings panel during an exam: kept with the exam, and in the record. */
export async function settingsChanged(change: AccessProfile) {
  const s = session.value;
  if (!s || s.submitted || s.header.kind === 'notebook') return;
  s.access = { ...currentAccess(), ...change };
  session.value = { ...s };
  await log({ type: 'settings_applied', questionId: currentQuestion.value?.id ?? null, data: { via: 'student', change } });
}

/** The answer language chosen in Settings: the same as saying "switch to Hindi". */
export async function setAnswerLanguage(lang: Lang) {
  const s = session.value;
  if (!s || s.submitted || s.ui.lang === lang) return;
  s.ui = { ...s.ui, lang };
  session.value = { ...s };
  engine.setLang(recogniserLang(lang));
  await log({ type: 'language_switch', questionId: currentQuestion.value?.id ?? null, data: { lang, recogniser: recogniserLang(lang), via: 'settings' } });
  showChip(`Now writing in ${LANGS[lang].name}`, 'info');
}

// ---------- rough work ----------

/**
 * Moves between a question's answer and its rough work. Rough work is kept in the signed record,
 * like a rough sheet collected after the exam, and shown on the answer sheet as not marked.
 */
export async function switchArea(rough: boolean, u?: Utterance) {
  const s = session.value;
  const q = paperQuestion.value;
  if (!s || !q) return;
  const command = rough ? 'rough_work' : 'back_to_answer';
  if (s.header.kind === 'notebook') return showChip('In a notebook every page is your own: say "new page" for a rough page.', 'info');
  if (rough && isObjective(q.mode)) return showChip('On this question, the space under the answer is already rough work.', 'info');
  if (rough && s.roughAllowed === false) {
    await log({ type: 'command', questionId: q.id, utteranceId: u?.id, data: { command, refused: 'rough work is off in this exam' } });
    earcon('error');
    return showChip('Rough work is not allowed in this exam.', 'hint');
  }
  if (!!s.ui.rough === rough) return showChip(rough ? 'You are already in rough work. Say "back to answer" to return.' : 'You are already on your answer.', 'hint');
  await flushPending();
  const rk = roughKey(q.id);
  if (rough && !s.answers[rk]) s.answers = { ...s.answers, [rk]: emptyAnswer(rk) };
  if (!rough) takeBackEmptyDiagram(rk);
  const key = rough ? rk : q.id;
  const fallback = rough ? s.ui.modeByQuestion[q.id] ?? s.ui.mode : writingMode(q.mode);
  s.ui = { ...s.ui, rough, mode: s.ui.modeByQuestion[key] ?? fallback };
  session.value = { ...s };
  editHandlers.reset();
  await log({ type: 'command', questionId: key, utteranceId: u?.id, data: { command, question: q.id, via: u ? 'voice' : 'click' } });
  earcon('recognised');
  showChip(rough ? 'Rough work for this question: kept, but not marked. Say "back to answer" to return.' : 'Back to your answer.', 'info');
}

// ---------- notebook pages ----------

/** Adds an empty page at the end of the open notebook and moves to it. */
export async function addPage(u?: Utterance) {
  const s = session.value;
  if (!s || s.header.kind !== 'notebook') return;
  const n = s.paper.questions.length + 1;
  const q: Question = { id: `P${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`, number: n, marks: 0, lang: s.ui.lang, mode: 'text', text: `Page ${n}`, vocab: [] };
  s.paper = { ...s.paper, questions: [...s.paper.questions, q] };
  s.answers = { ...s.answers, [q.id]: emptyAnswer(q.id) };
  session.value = { ...s };
  await log({ type: 'command', questionId: q.id, utteranceId: u?.id, data: { command: 'new_page', page: n, via: u ? 'voice' : 'click' } });
  await goToQuestion(n - 1, undefined, `Added page ${n}. Speak to write on it.`);
}

/** Gives the current page a name ("rename page to photosynthesis"). */
export async function renamePage(title: string, u?: Utterance) {
  const s = session.value;
  const q = currentQuestion.value;
  if (!s || !q || s.header.kind !== 'notebook') return;
  const name = title.trim().replace(/[.!?]+$/, '');
  if (!name) return;
  const named = name.charAt(0).toUpperCase() + name.slice(1);
  s.paper = { ...s.paper, questions: s.paper.questions.map((x) => (x.id === q.id ? { ...x, text: named } : x)) };
  session.value = { ...s };
  await log({ type: 'command', questionId: q.id, utteranceId: u?.id, data: { command: 'rename_page', title: named, via: u ? 'voice' : 'click' } });
  showChip(`This page is now called "${named}".`, 'ok');
}

async function runCommand(id: CommandId, args: Record<string, string | number>, u: Utterance, explanation: string): Promise<void> {
  const s = session.value!;
  const q = currentQuestion.value!;
  const a = s.answers[q.id];
  const say = (text: string) => void speak(text, speechLangFor(text, s.ui.lang));
  const notebook = s.header.kind === 'notebook';

  // Commands that only make sense in a notebook, and exam commands a notebook does not have.
  if (['new_page', 'rename_page', 'close_notebook', 'export_notebook'].includes(id) && !notebook) {
    await logCommand(id, u);
    return showChip('That works in a notebook. This is an exam: say "next question" to move on.', 'hint');
  }
  if (notebook && (id === 'submit' || id === 'review' || id === 'time_left' || id === 'status_counts')) {
    await logCommand(id, u);
    return showChip(
      id === 'time_left' ? 'A notebook has no time limit.' : 'A notebook has nothing to submit: every page is saved as you speak. Say "close notebook" when you are done.',
      'info',
    );
  }

  switch (id) {
    case 'rough_work':
    case 'back_to_answer':
      return switchArea(id === 'rough_work', u);
    case 'new_page':
      return addPage(u);
    case 'rename_page':
      return renamePage(String(args.title ?? ''), u);
    case 'close_notebook':
      await logCommand(id, u);
      notebookActions.close?.();
      return;
    case 'export_notebook':
      await logCommand(id, u);
      showChip(explanation, 'info');
      navigate('/notebook/print');
      return;
    case 'scroll_down':
    case 'scroll_up':
    case 'scroll_top':
    case 'scroll_bottom': {
      await logCommand(id, u);
      const way = id.slice('scroll_'.length) as ScrollWay;
      const said = scrollView(way);
      return showChip(said, said.startsWith('Already') || said.startsWith('Everything') ? 'hint' : 'info');
    }
    case 'next':
      return goToQuestion(s.ui.current + 1, u, explanation);
    case 'save_next':
    case 'mark_next':
      return saveOrMarkAndNext(id === 'mark_next', u, explanation);
    case 'clear_response': {
      const pq = paperQuestion.value!;
      if (notebook) return showChip('That works in an exam. In a notebook, say "clear answer".', 'hint');
      await logCommand(id, u);
      if (s.ui.rough) await switchArea(false, u);
      const pa = session.value!.answers[pq.id];
      // An option or a number clears at once (undo brings it back); writing asks first, as "clear answer" does.
      if (pq.mode === 'mcq') return pa.choice ? runCommand('clear_choice', {}, u, explanation) : showChip('No option is ticked.', 'hint');
      if (pq.mode === 'msq') return chooseMany(pq, pa, 'set', [], u, explanation);
      if (pq.mode === 'nat') return setNumber(pq, pa, '', 'voice', u, explanation);
      return runCommand('clear', {}, u, explanation);
    }
    case 'status_counts': {
      await logCommand(id, u);
      const counts = statusCounts(s.paper.questions, s);
      showChip(STATUSES.map((st) => `${STATUS_LABEL[st]} ${counts[st]}`).join(' · '), 'info');
      void speak(countsToSpeech(counts, s.ui.lang), s.ui.lang);
      return;
    }
    case 'prev':
      return goToQuestion(s.ui.current - 1, u, explanation);
    case 'goto':
      return goToQuestion(Number(args.n) - 1, u, explanation);

    case 'read_question':
      await logCommand(id, u);
      showChip(explanation, 'info');
      readQuestionAloud(q);
      return;
    case 'describe_picture':
    case 'more_detail': {
      await logCommand(id, u);
      const detailed = id === 'more_detail' || pictureDescriptions.value === 'detailed';
      let text = pictureToSpeech(q, detailed ? 'detailed' : 'short') ?? NO_PICTURE;
      if (id === 'more_detail' && q.describe && !q.describeMore) text = `${NO_DETAIL} ${text}`;
      showChip(text === NO_PICTURE ? NO_PICTURE : explanation, text === NO_PICTURE ? 'hint' : 'info');
      void speak(text, speechLangFor(text, q.lang));
      return;
    }
    case 'settings':
    case 'close_settings':
      settingsOpen.value = id === 'settings';
      showChip(explanation, 'info');
      return;
    case 'nat_set':
    case 'nat_clear':
    case 'nat_backspace': {
      const value = id === 'nat_set' ? String(args.value) : id === 'nat_clear' ? '' : pressKey(a.number ?? '', 'backspace');
      return setNumber(q, a, value, 'voice', u, explanation);
    }
    case 'choose_many':
      return chooseMany(q, a, String(args.op) as 'set' | 'add' | 'remove', String(args.options).split(','), u, explanation);
    case 'choose':
    case 'clear_choice': {
      if (id === 'clear_choice' && paperQuestion.value?.mode === 'msq') return chooseMany(q, a, 'set', [], u, explanation);
      const letter = id === 'choose' ? String(args.option) : undefined;
      if (letter === a.choice) return showChip(letter ? `Option ${letter} is already ticked.` : 'No option is ticked.', 'hint');
      const next = { ...a };
      if (letter) next.choice = letter;
      else delete next.choice;
      setAnswer(q.id, next);
      await log({ type: 'command', questionId: q.id, utteranceId: u.id, data: { command: id, option: letter ?? null, before: a.choice ?? null } });
      earcon('recognised');
      showChip(explanation, 'ok', true);
      if (letter) void speak(`Option ${letter} ticked.`, 'en');
      return;
    }
    case 'describe_diagram': {
      await logCommand(id, u);
      // The diagram being drawn (rough work can have several).
      const d = diagramBlock(a);
      if (!d || !d.scene.items.length) return showChip('There is no drawing yet. Say "point A at C3" to start one.', 'hint');
      showChip(explanation, 'info');
      void speak(describeScene(d.scene), 'en');
      return;
    }
    case 'shape_numbers':
      showShapeNumbers.value = args.on === 'yes';
      showChip(explanation, 'info');
      return;
    case 'read_answer': {
      if (s.ui.mode === 'diagram') return runCommand('describe_diagram', {}, u, explanation);
      await logCommand(id, u);
      const text = `${ticked(a)}${answerToSpeech(a)}`.trim();
      showChip(explanation, 'info');
      void speak(text || 'Your answer is empty.', /[ऀ-ॿ]/.test(text) ? 'hi' : 'en');
      return;
    }
    case 'read_last': {
      await logCommand(id, u);
      const t = lastSentenceText(a);
      showChip(explanation, 'info');
      void speak(t ?? 'There is no sentence yet.', t && /[ऀ-ॿ]/.test(t) ? 'hi' : 'en');
      return;
    }
    case 'read_equation':
      return mathHandlers.read(q, u, explanation);

    case 'delete_sentence':
    case 'delete_word': {
      if (s.ui.mode === 'maths' && id === 'delete_sentence') return mathHandlers.deleteLine(q, u, explanation);
      // With the cursor in the middle of the answer, "delete last word" means the word just before it.
      if (id === 'delete_word' && s.ui.mode === 'text' && cursor.value) return editHandlers.run('delete_near', { dir: 'before', n: 1 }, u, explanation);
      const r = id === 'delete_sentence' ? deleteLastSentence(a) : deleteLastWord(a);
      if (r.removed === null) return showChip('There is nothing to delete yet.', 'hint');
      setAnswer(q.id, r.answer);
      await log({ type: 'edit', questionId: q.id, utteranceId: u.id, data: { op: id, removed: r.removed } });
      showChip(`${explanation}: "${r.removed}"`, 'ok', true);
      return;
    }
    case 'delete_term':
      return mathHandlers.deleteTerm(q, u, explanation);

    case 'undo':
    case 'redo': {
      const removed = id === 'undo' ? pauseStopIn.get(a) : undefined;
      const ok = id === 'undo' ? undo(q.id) : redo(q.id);
      if (!ok) return showChip(id === 'undo' ? 'Nothing to undo.' : 'Nothing to redo.', 'hint');
      const back = id === 'redo' ? pauseStopIn.get(session.value!.answers[q.id]) : undefined;
      await log({ type: 'edit', questionId: q.id, utteranceId: u.id, data: { op: id, ...pauseStopNote('undid', removed), ...pauseStopNote('redid', back) } });
      diagramHandlers.onUndoRedo(q.id);
      showChip(explanation, 'ok');
      return;
    }
    case 'scratch': {
      // Just after a pause, the full stop Bolpen added goes too, with the words before it.
      const stop = lastChange[q.id] === 'pause_stop' ? pauseStopIn.get(a) : undefined;
      const said = stop ? beforePauseStop[q.id] === 'content' : lastChange[q.id] === 'content';
      if (!said) return showChip('Scratch that removes only what you just said. Say "undo" to undo other changes.', 'hint');
      if (stop) undo(q.id);
      if (!undo(q.id)) return showChip('Scratch that removes only what you just said. Say "undo" to undo other changes.', 'hint');
      await log({ type: 'edit', questionId: q.id, utteranceId: u.id, data: { op: 'scratch', ...pauseStopNote('undid', stop) } });
      diagramHandlers.onUndoRedo(q.id);
      showChip(explanation, 'ok', true);
      return;
    }
    case 'replace':
      if (s.ui.mode === 'maths') return mathHandlers.replace(q, u, String(args.from), String(args.to));
      if (s.ui.mode !== 'text' &&!replaceLast(a, String(args.from), String(args.to)).found) return showChip(`I couldn't find "${args.from}" in this answer. Nothing was changed.`, 'hint');
      return editHandlers.run('replace', args, u, explanation);
    case 'replace_ask':
      if (s.ui.mode !== 'text') return showChip('Say "replace X with Y".', 'hint');
      return editHandlers.run('replace_ask', args, u, explanation);
    // Editing anywhere in the text (cursor, insert, select, correct).
    case 'move':
    case 'insert':
    case 'delete_phrase':
    case 'delete_sentence_n':
    case 'delete_sentences':
    case 'read_sentence':
    case 'select':
    case 'correct':
    case 'that_correct':
    case 'that_replace':
    case 'unselect':
    case 'delete_near':
    case 'select_near':
    case 'select_sentence':
      return editHandlers.run(id, args, u, explanation);
    case 'that_delete':
      // With nothing selected, "delete that" removes only the word just before the cursor,
      // never a whole sentence ("scratch that" removes everything you last said).
      if (!selection.value) return editHandlers.run('delete_near', { dir: 'before', n: 1 }, u, explanation);
      return editHandlers.run(id, args, u, explanation);
    case 'new_point': {
      if (s.ui.mode !== 'text') return showChip('Numbered points are for written answers. Say "text mode" first.', 'hint');
      const r = newPoint(a, typeof args.n === 'number' ? args.n : undefined);
      setAnswer(q.id, r.answer);
      await log({ type: 'edit', questionId: q.id, utteranceId: u.id, data: { op: 'new_point', n: r.n } });
      showChip(`Point ${r.n}: say it now.`, 'ok', true);
      return;
    }
    case 'new_paragraph':
    case 'new_line': {
      if (s.ui.mode === 'maths') return mathHandlers.nextStep(q, u, explanation);
      const next = newParagraph(a, id === 'new_line');
      if (next === a) return showChip('Say some text first, then start a new paragraph.', 'hint');
      setAnswer(q.id, next);
      await log({ type: 'edit', questionId: q.id, utteranceId: u.id, data: { op: id } });
      showChip(explanation, 'ok', true);
      return;
    }
    case 'next_step':
      return mathHandlers.nextStep(q, u, explanation);

    case 'time_left': {
      await logCommand(id, u);
      const mins = Math.ceil(remainingMs.value / 60_000);
      const lang = examLang(s.paper);
      const t = stringsFor(lang).youHaveMinutes(mins);
      showChip(`${explanation}: ${t}`, 'info');
      void speak(t, lang);
      return;
    }
    case 'pause':
      paused.value = true;
      await logCommand(id, u);
      earcon('paused');
      showChip(explanation, 'info');
      return;
    case 'resume':
      paused.value = false;
      await logCommand(id, u);
      earcon('on');
      showChip(explanation, 'info');
      return;
    case 'help':
      helpTopic.value = null;
      helpOpen.value = true;
      await logCommand(id, u);
      showChip(explanation, 'info');
      return;
    case 'help_topic':
      helpTopic.value = String(args.topic);
      helpOpen.value = true;
      await logCommand(id, u, { topic: args.topic });
      showChip(explanation, 'info');
      return;
    case 'close_help':
      helpOpen.value = false;
      helpTopic.value = null;
      settingsOpen.value = false;
      showChip(explanation, 'info');
      return;
    case 'bigger':
    case 'smaller':
      nudgeAnswerSize(id === 'bigger' ? 4 : -4);
      showChip(explanation, 'info');
      return;
    case 'paper':
    case 'theme':
      if (settingsFixed(s)) return showChip('Your settings are set for this exam. Text size and reading speed can still change.', 'hint');
      if (id === 'theme') theme.value = String(args.theme) as typeof theme.value;
      else {
        if (args.paper === 'next') cyclePaper();
        else paper.value = String(args.paper) as Paper;
        // The paper colour shows in the light and high-contrast themes, so leave the dark one.
        if (isDark()) theme.value = 'light';
      }
      await settingsChanged(id === 'theme' ? { theme: theme.value } : { theme: theme.value, paper: paper.value });
      showChip(id === 'paper' && args.paper === 'next' ? `${explanation}: ${PAPER_NAME[paper.value].toLowerCase()}` : explanation, 'info');
      return;
    case 'slower':
    case 'faster':
      speechRate.value = Math.round(Math.max(0.6, Math.min(1.6, speechRate.value + (id === 'faster' ? 0.15 : -0.15))) * 100) / 100;
      showChip(`${explanation} (${speechRate.value}x)`, 'info');
      say(id === 'faster' ? 'Speaking faster.' : 'Speaking slower.');
      return;
    case 'mode': {
      const mode = String(args.mode) as Mode;
      s.ui = { ...s.ui, mode, modeByQuestion: { ...s.ui.modeByQuestion, [q.id]: mode } };
      session.value = { ...s };
      await log({ type: 'mode_switch', questionId: q.id, utteranceId: u.id, data: { mode } });
      earcon('recognised');
      showChip(explanation, 'info');
      return;
    }
    case 'language': {
      const lang = String(args.lang) as Lang;
      if (!allowedLangs(s).includes(lang)) return showChip(`${LANGS[lang].name} is not allowed in this exam.`, 'hint');
      s.ui = { ...s.ui, lang };
      session.value = { ...s };
      engine.setLang(recogniserLang(lang));
      await log({ type: 'language_switch', questionId: q.id, utteranceId: u.id, data: { lang, recogniser: recogniserLang(lang) } });
      earcon('recognised');
      showChip(explanation, 'info');
      return;
    }
    case 'spell':
      spelling.value = '';
      await logCommand(id, u);
      showChip(explanation, 'info');
      return;
    case 'pause_full_stops': {
      const on = args.on === 'yes';
      const already = (s.pauseFullStops !== false) === on;
      if (!on) stopWaitingForPause();
      // Saved with the session (the log saves it), so it stays as set after a refresh.
      s.pauseFullStops = on;
      session.value = { ...s };
      await logCommand(id, u, { on });
      if (already)
        return showChip(on ? 'Full stops after pauses are already on.' : 'Full stops after pauses are already off.', 'info');
      earcon('recognised');
      showChip(explanation, 'info');
      return;
    }
    case 'end_spell': {
      const word = spelling.value ?? '';
      spelling.value = null;
      if (!word) return showChip('No letters were spelled.', 'hint');
      if (checkWords.active.value) return checkWords.spelled(word, u);
      if (await editHandlers.spelledIntoSelection(word, u)) return;
      const r = appendText(a, atSentenceStart(a) ? word.charAt(0).toUpperCase() + word.slice(1) : word, { utteranceIds: [u.id], spelled: true });
      setAnswer(q.id, r.answer, 'content');
      await log({ type: 'content_append', questionId: q.id, utteranceId: u.id, data: { text: word, spelled: true, sentenceIds: r.sentenceIds } });
      showChip(`Wrote the spelled word "${word}"`, 'ok', true);
      return;
    }
    case 'check_words':
      await logCommand(id, u);
      return checkWords.start(u);
    case 'focus':
      focusMode.value = !focusMode.value;
      showChip(focusMode.value ? 'Focus mode on' : 'Focus mode off', 'info');
      return;
    case 'review':
    case 'submit':
      await logCommand(id, u);
      // On the review page, handing in is asked for: now, and only now, "are you sure?".
      if (id === 'submit' && route.value.startsWith('/review')) return askSubmitConfirmation();
      return openReview(id === 'submit');
    case 'clear':
    case 'clear_diagram': {
      // Asked in the exam's language, naming replies the interpreter takes in it.
      const lang = examLang(s.paper);
      const c = confirmText(lang, id);
      confirmPrompt.value = { kind: id, text: c.shown };
      void speak(c.spoken, lang);
      showChip(explanation, 'hint');
      return;
    }
    case 'confirm_yes': {
      const kind = confirmPrompt.value?.kind;
      confirmPrompt.value = null;
      if (kind === 'submit') return void (await doSubmit(false, u));
      if (kind === 'clear') {
        setAnswer(q.id, clearAnswer(a));
        await log({ type: 'edit', questionId: q.id, utteranceId: u.id, data: { op: 'clear_answer' } });
        diagramHandlers.onUndoRedo(q.id);
        showChip('Cleared this answer. Say "undo" to bring it back.', 'ok', true);
      }
      if (kind === 'clear_diagram') return diagramHandlers.clear(q, u);
      return;
    }
    case 'confirm_no': {
      const kind = confirmPrompt.value?.kind;
      confirmPrompt.value = null;
      showChip('Cancelled. Nothing was changed.', 'info');
      if (kind === 'submit' && route.value.startsWith('/review')) navigate('/exam');
      return;
    }
  }
}

// ---------- review and submit ----------

export async function openReview(fromSubmit: boolean) {
  await flushPending();
  const q = currentQuestion.value!;
  await log({ type: 'review', questionId: q.id, data: { fromSubmit } });
  navigate('/review');
  // Nothing is asked on arrival: "are you sure?" waits for "hand in my answers".
  const s = session.value!;
  const lang = examLang(s.paper);
  void speak(`${countsToSpeech(statusCounts(s.paper.questions, s), lang)} ${stringsFor(lang).reviewNext}`, lang);
}

// "Are you sure?" belongs to the review page. Going back to the exam any other way than saying
// "no" (the Back to the exam button, the browser's Back) cancels it, so what the student says next
// is written again instead of waiting for "yes submit".
route.subscribe((r) => {
  if (confirmPrompt.peek()?.kind === 'submit' && !r.startsWith('/review')) confirmPrompt.value = null;
});

/** "Are you sure?", after the student asked to hand in. */
export function askSubmitConfirmation() {
  const s = session.value;
  // Shown and said in the exam's language, with the summary before it in the same language.
  const lang = examLang(s?.paper);
  const c = confirmText(lang, 'submit');
  confirmPrompt.value = { kind: 'submit', text: c.shown };
  // The counts were read aloud when the page opened.
  void speak(c.spoken, lang);
}

/**
 * Save and next, or Mark for review and next. Every word is already saved as it is said, so "save"
 * is the student's word that this answer is final: any review mark comes off. Marking puts one on.
 * Both are logged, then the next question opens (after the last, the first, as in GATE).
 */
async function saveOrMarkAndNext(mark: boolean, u: Utterance, explanation: string) {
  const s = session.value!;
  if (s.header.kind === 'notebook') return showChip('That works in an exam. In a notebook, say "next page".', 'hint');
  const q = paperQuestion.value!;
  await flushPending();
  const was = !!s.marked?.includes(q.id);
  s.marked = mark ? [...new Set([...(s.marked ?? []), q.id])] : (s.marked ?? []).filter((id) => id !== q.id);
  session.value = { ...s };
  await log({ type: 'command', questionId: q.id, utteranceId: u.id, data: { command: mark ? 'mark_next' : 'save_next', question: q.id, marked: mark, wasMarked: was } });
  const last = s.ui.current >= s.paper.questions.length - 1;
  await goToQuestion(last ? 0 : s.ui.current + 1, u, explanation);
}

let submitting = false;
export async function doSubmit(auto: boolean, u?: Utterance, endedBy?: 'invigilator') {
  if (submitting) return;
  submitting = true;
  try {
    await flushPending();
    stopSpeaking();
    earcon('submit');
    confirmPrompt.value = null;
    const result = await submitExam({ auto, utteranceId: u?.id, endedBy });
    engine.stop();
    // Another student's exam whose time ran out is handed in; their sheet is not shown here.
    if (isOwn(session.peek())) navigate(`/sheet`, true);
    return result;
  } finally {
    submitting = false;
  }
}

export function resetExamState(opts: { keepListening?: boolean } = {}) {
  // Moving between notebooks by voice keeps the microphone on.
  if (!opts.keepListening) {
    engine.stop();
    mic.close();
  }
  stopWaitingForPause();
  if (editStart) clearTimeout(editStart.timer);
  editStart = null;
  // A question still waiting ("with what?", "say a number") belongs to the session that asked it.
  editHandlers.reset();
  session.value = null;
  paused.value = false;
  confirmPrompt.value = null;
  spelling.value = null;
  pendingText.value = '';
  chip.value = null;
}
