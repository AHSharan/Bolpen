import { useEffect, useRef, useState } from 'preact/hooks';
import { effect } from '@preact/signals';
import { navigate, route } from '../../router';
import { hasHindiVoice } from '../../speech/speaker';
import { loudness, QuietWatch } from '../../speech/quiet';
import { hasRecognition, recognitionSharesMic, UNSUPPORTED_MESSAGE } from '../../speech/support';
import { pitchHz, SpeechTimes, VoiceMeter, wordsPerMinute } from '../../speech/voice-measure';
import { accounts, asSignedIn } from '../../state/account';
import { deriveCorrections, heardRight, misheard, pauseWindow, SENTENCES, snrDb, wordsOf, type Misheard } from '../../state/calibration';
import { loadCalibration, saveCalibration, type CalibrationProfile } from '../../state/calibration-types';
import { engine, mic, startListening } from '../../state/exam';
import { demoSetup, loadSetup } from '../../state/setup';
import { wantsEleven } from '../../state/speech-engine';
import { beginExam } from '../begin';
import { NOTHING, ProfileCard, type Measured } from '../calibrate/ProfileCard';
import { Scope, type Live } from '../calibrate/Scope';
import { AppHeader } from '../components/AppHeader';
import { Icon } from '../components/Icon';
import { useOpenExam } from '../components/OpenExamNotice';
import '../calibrate/calibrate.css';

// "Tune to my voice": the room for two seconds, then three short sentences read aloud. Bolpen
// measures the room's noise, how loud, high and fast the student speaks, how well the speech engine
// understands them, and its own delay. Every number is measured here, from the microphone's sound
// and the engine's results; one that could not be measured says so. Saved per roll number.

const QUIET_MS = 2400;
/** Nothing heard for this long: the sentence is asked for again. */
const WAIT_MS = 12_000;
/** After enough of the sentence has come back, and after only a part of it. */
const ENOUGH_MS = 250;
const PART_MS = 2600;

type Phase = 'intro' | 'quiet' | 'read' | 'done';

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

function engineName(): string {
  if (engine.eleven.value) return 'ElevenLabs';
  if (engine.usingOnDevice.value) return 'On this laptop';
  return /Edg\//.test(navigator.userAgent) ? 'Microsoft Edge' : 'Chrome';
}

export function Calibrate() {
  // From the start screen the student goes on to the exam they have a code for; from anywhere else,
  // to the sample exam.
  const fromStart = route.value.endsWith('#exam') && !!loadSetup();
  const roll = asSignedIn(fromStart ? loadSetup()! : demoSetup()).roll;
  const { open } = useOpenExam();
  const [phase, setPhase] = useState<Phase>('intro');
  const [index, setIndex] = useState(0);
  const [words, setWords] = useState('');
  const [m, setM] = useState<Measured>(NOTHING);
  const [toScreen, setToScreen] = useState<number | null>(null);
  const [toEnd, setToEnd] = useState<number | null>(null);
  const [note, setNote] = useState('');
  const live = useRef<Live>({ level: 0, line: 1, room: null });
  const run = useRef<{ stop: boolean } | null>(null);
  /** Where the engine's finished sentences go while this screen is open. */
  const hear = useRef<(text: string) => void>(() => {});
  const next = useRef<() => void>(() => {});
  /** The finished part of this sentence. */
  const soFar = useRef('');
  const handedOver = useRef(false);
  /** Stops the wave, which goes on after the result. */
  const finishUp = useRef<() => void>(() => {});
  const wasListening = useRef(engine.listening);
  const shared = !recognitionSharesMic() && !wantsEleven();

  // What is said here is for the calibration only: it never reaches an answer or another screen.
  useEffect(() => {
    const before = engine.onFinal;
    engine.onFinal = (r) => hear.current(r.transcript);
    return () => {
      engine.onFinal = before;
      if (run.current) run.current.stop = true;
      finishUp.current();
      if (!handedOver.current && !wasListening.current) engine.stop();
    };
  }, []);

  // Between the sentences, the buttons can be said.
  useEffect(() => {
    if (phase !== 'intro' && phase !== 'done') return;
    hear.current = (text) => {
      const t = wordsOf(text).join(' ');
      if (phase === 'intro' && /^(?:begin|start|go|tune to my voice|calibrate voice)$/.test(t)) void calibrate();
      else if (phase === 'done' && /^(?:start(?: the| my)?(?: sample)? exam|start|begin)$/.test(t)) void go();
      else if (phase === 'done' && /^(?:try )?again$/.test(t)) void calibrate();
      else if (/^(?:go )?back$/.test(t)) leave();
    };
  }, [phase, open]);

  async function calibrate() {
    close();
    const me = (run.current = { stop: false });
    setNote('');
    setM(NOTHING);
    setWords('');
    setToScreen(null);
    setToEnd(null);
    setIndex(0);
    live.current = { level: 0, line: 1, room: null };
    engine.stop();
    const meter = new VoiceMeter();
    const times = new SpeechTimes();
    const watch = new QuietWatch();
    if (!shared) {
      try {
        await mic.open();
      } catch {
        setNote('The microphone is not available. Allow it for this site, then try again.');
        setPhase('intro');
        return;
      }
    }

    // The room on its own.
    setPhase('quiet');
    let reading = false;
    let over = false;
    /** The first and last moment of voice in this sentence. */
    const voice = { from: 0, to: 0 };
    const off = shared
      ? () => {}
      : mic.onChunk((chunk) => {
          const level = loudness(chunk);
          const ms = (chunk.length / mic.sampleRate) * 1000;
          const speaking = watch.hear(level, ms) && reading;
          live.current.level = level;
          live.current.line = reading || over ? watch.line : 1;
          if (over) return;
          if (!reading) return meter.hearRoom(level);
          meter.hearVoice(level, ms, speaking, speaking ? pitchHz(chunk, mic.sampleRate) : null);
          if (!speaking) return;
          const now = performance.now();
          voice.from ||= now - ms;
          voice.to = now;
          times.voice(now);
        });
    // Words from the engine, to words painted: measured for every change of them.
    const unwatch = effect(() => {
      const text = engine.interim.value;
      if (!text || !reading) return;
      const at = performance.now();
      watch.words();
      setWords(`${soFar.current} ${text}`.trim());
      requestAnimationFrame(() =>
        setTimeout(() => {
          times.words(at, performance.now());
          if (!me.stop) setToScreen(times.toScreen);
        }, 0),
      );
    });
    const tidy = () => {
      off();
      unwatch();
    };
    await pause(shared ? 300 : QUIET_MS);
    if (me.stop) return tidy();
    const room = meter.room;
    live.current.room = room;
    setM((x) => ({ ...x, room }));

    // The three sentences, through the same engine and settings as an exam.
    await startListening();
    engine.setLang('en-IN');
    if (me.stop) return tidy();
    setPhase('read');
    const heard: string[] = [];
    const learned: Misheard[] = [];
    let spokenMs = 0;
    let spokenWords = 0;
    for (let i = 0; i < SENTENCES.length && !me.stop; i++) {
      setIndex(i);
      setWords('');
      voice.from = voice.to = 0;
      reading = true;
      const got = await sentence(SENTENCES[i].say, times, me);
      reading = false;
      if (me.stop) break;
      heard.push(got);
      // The words that were read are known: the rate does not depend on how many the engine caught,
      // as long as it caught enough to show the sentence was read.
      const asked = wordsOf(SENTENCES[i].say).length;
      if (voice.to > voice.from && wordsOf(got).length >= asked / 2) {
        spokenMs += voice.to - voice.from;
        spokenWords += asked;
      }
      if (got) learned.push(...misheard(SENTENCES[i].say, got).filter((w) => !learned.some((l) => l.word === w.word)));
      const s = meter.summary();
      setM((x) => ({
        ...x,
        ...s,
        room,
        engine: got ? engineName() : x.engine,
        wordsPerMinute: wordsPerMinute(spokenWords, spokenMs) ?? x.wordsPerMinute,
      }));
      // A moment to see the words before the next sentence; the result comes at once.
      if (i < SENTENCES.length - 1) await pause(500);
    }
    unwatch();
    over = true;
    if (me.stop) return tidy();
    // The wave goes on moving with the student's voice beside the result.
    finishUp.current = tidy;

    const all = meter.summary();
    const right = SENTENCES.map((s, i) => heardRight(s, heard[i]));
    const accuracy = heard.some(Boolean) ? right.reduce((a, b) => a + b, 0) / right.length : null;
    if (accuracy === null) {
      setNote(engine.error.value ?? 'No words were heard. Check the microphone, then try again.');
      setPhase('intro');
      return;
    }
    const maths = SENTENCES.findIndex((s) => s.kind === 'maths');
    const old = loadCalibration(roll);
    const levels = room !== null && all.voice ? { room, voice: all.voice } : null;
    const wpm = wordsPerMinute(spokenWords, spokenMs);
    const profile: CalibrationProfile = {
      roll,
      createdAt: new Date().toISOString(),
      langEn: old?.langEn ?? 'en-IN',
      langHi: 'hi-IN',
      pauseMs: pauseWindow(spokenWords, all.speechMs),
      corrections: deriveCorrections(SENTENCES[maths].say, heard[maths]),
      scores: { english: round((right[0] + right[1]) / 2), maths: round(right[maths]) },
      snrDb: levels ? snrDb(levels.voice, levels.room) : null,
      levels,
      pitch: all.pitch ? { hz: all.pitch, low: all.pitchLow!, high: all.pitchHigh! } : null,
      wordsPerMinute: wpm,
      hindiVoice: hasHindiVoice(),
      onDevice: loadSetup()?.onDeviceStatus ?? 'not checked',
      // The speech engine is told to listen for these from now on.
      learnedWords: learned.map((w) => w.word),
    };
    saveCalibration(profile);
    setM({ ...all, room, accuracy, learned, engine: engineName(), wordsPerMinute: wpm });
    setToScreen(times.toScreen);
    setToEnd(times.toEnd);
    if (profile.snrDb !== null && profile.snrDb < 10) setNote('The room is noisy for this microphone. Moving closer to it will help.');
    setPhase('done');
  }

  /** One sentence read aloud: what was heard of it, once enough has come back or the student has stopped. */
  function sentence(text: string, times: SpeechTimes, me: { stop: boolean }): Promise<string> {
    return new Promise((resolve) => {
      const want = wordsOf(text).length;
      let got = '';
      let asked = 0;
      soFar.current = '';
      let timer: ReturnType<typeof setTimeout>;
      const finish = () => {
        clearTimeout(timer);
        unwatch();
        hear.current = () => {};
        next.current = () => {};
        resolve(got);
      };
      const wait = (ms: number) => {
        clearTimeout(timer);
        timer = setTimeout(() => {
          if (got || me.stop || ++asked > 2) return finish();
          setNote('I did not hear that. Read the sentence once more.');
          wait(WAIT_MS);
        }, ms);
      };
      // Still speaking: the sentence is not over.
      const unwatch = effect(() => void (engine.interim.value && wait(WAIT_MS)));
      hear.current = (part) => {
        times.sentence(performance.now());
        setToEnd(times.toEnd);
        setNote('');
        got = soFar.current = `${got} ${part}`.trim();
        setWords(got);
        wait(wordsOf(got).length >= want * 0.8 ? ENOUGH_MS : PART_MS);
      };
      next.current = finish;
      wait(WAIT_MS);
    });
  }

  function close() {
    if (run.current) run.current.stop = true;
    finishUp.current();
    next.current();
  }

  async function go() {
    close();
    if (open) return navigate(open.mine ? '/exam' : '/student');
    handedOver.current = true;
    const profile = loadCalibration(roll);
    await beginExam(profile, fromStart ? {} : { demoPaper: true });
  }

  function leave() {
    close();
    if (fromStart) {
      handedOver.current = true;
      void beginExam();
    } else navigate(accounts.value.student ? '/student' : '/');
  }

  const s = SENTENCES[index];
  const steps = ['Room', 'Sentence 1', 'Sentence 2', 'Sentence 3'];
  const at = phase === 'intro' ? -1 : phase === 'quiet' ? 0 : phase === 'read' ? index + 1 : steps.length;

  return (
    <main class="screen tune" data-phase={phase}>
      <AppHeader>
        <button class="btn quiet" onClick={leave} data-testid="calibration-skip">
          {fromStart ? 'Skip and begin' : 'Back'}
        </button>
      </AppHeader>
      <div class="tune-page">
        <section class="tune-stage" aria-labelledby="tune-h">
          <ol class="tune-steps" aria-label="Steps">
            {steps.map((name, i) => (
              <li key={name} class={i < at ? 'past' : i === at ? 'now' : ''} aria-current={i === at ? 'step' : undefined}>
                {i < at && <Icon name="check" size={13} />}
                {name}
              </li>
            ))}
          </ol>

          <div class="tune-ask">
            {phase === 'intro' && (
              <>
                <h1 id="tune-h">Tune to my voice</h1>
                <p>Stay quiet for a moment, then read three short sentences. It takes about 30 seconds.</p>
                <button class="btn primary big" onClick={() => void calibrate()} disabled={!hasRecognition && !wantsEleven()} data-testid="calibration-begin">
                  <Icon name="mic" /> Begin
                </button>
                {!hasRecognition && !wantsEleven() && <p class="notice warn">{UNSUPPORTED_MESSAGE}</p>}
              </>
            )}
            {phase === 'quiet' && (
              <>
                <h1 id="tune-h">Stay quiet…</h1>
                <p>Listening to the room.</p>
              </>
            )}
            {phase === 'read' && (
              <>
                <p class="tune-do">
                  Read this aloud
                  <button class="link-btn small" onClick={() => next.current()} data-testid="tune-next">
                    Skip this sentence
                  </button>
                </p>
                <h1 id="tune-h" data-testid="tune-sentence">
                  {s.show}
                </h1>
              </>
            )}
            {phase === 'done' && (
              <div data-testid="calibration-result" role="status">
                <h1 id="tune-h">
                  <span class="tune-stamp">Calibrated ✓</span> — ready for your exam
                </h1>
                <p class="tune-go">
                  <button class="btn primary big" onClick={() => void go()} data-testid="calibration-continue">
                    {open ? (open.mine ? 'Back to my exam' : 'Back') : fromStart ? 'Start my exam' : 'Start the sample exam'} <Icon name="arrow" />
                  </button>
                  <button class="btn" onClick={() => void calibrate()} data-testid="calibration-again">
                    Try again
                  </button>
                </p>
              </div>
            )}
          </div>

          <Scope key={phase === 'intro' ? 'waiting' : 'live'} live={live} on={phase !== 'intro' && !shared} />

          <p class={`tune-heard${words ? ' ink' : ''}`} aria-live="polite" data-testid="tune-heard">
            {words || (phase === 'read' && !note ? 'Your words appear here as you speak.' : '')}
            {note && (
              <span class="tune-note" data-testid="tune-note">
                {note}
              </span>
            )}
          </p>

          <dl class="tune-times">
            <div>
              <dt>Speech to screen</dt>
              <dd class="big" data-testid="tune-latency">
                {toScreen ?? '–'}
                <small>ms</small>
              </dd>
              <dd>from words heard to words shown</dd>
            </div>
            <div>
              <dt>Sentence ends after</dt>
              <dd class="big" data-testid="tune-end">
                {toEnd ?? '–'}
                <small>ms</small>
              </dd>
              <dd>from your last sound to the finished sentence</dd>
            </div>
          </dl>
        </section>
        <ProfileCard key={phase === 'done' ? 'done' : 'now'} m={m} finished={phase === 'done'} shared={shared} />
      </div>
    </main>
  );
}

const round = (v: number) => Math.max(0, Math.round(v * 100) / 100);
