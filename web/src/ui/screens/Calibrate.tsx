import { useEffect, useRef, useState } from 'preact/hooks';
import { sha256Canonical } from '@shared/hash';
import { interpret } from '../../interpreter';
import { navigate } from '../../router';
import { rms } from '../../speech/audio';
import { listenOnce } from '../../speech/engine';
import { hasHindiVoice, voicesReady } from '../../speech/speaker';
import { getRecognitionCtor, recognitionSharesMic } from '../../speech/support';
import { deriveCorrections, mathsWer, pauseWindow, PROMPTS, snrDb, wer, wordsOf } from '../../state/calibration';
import { CalibrationProfile, saveCalibration } from '../../state/calibration-types';
import { calibration, mic } from '../../state/exam';
import { asSignedIn } from '../../state/account';
import { loadSetup } from '../../state/setup';
import { MicMeter } from '../components/MicMeter';
import { AppHeader } from '../components/AppHeader';
import { beginExam } from '../begin';

// About 60 seconds, skippable: the student reads five prompts. Bolpen measures how well the
// speech engine understands them, picks the best language setting, the pause window, and
// personal corrections for maths and commands. Results are saved per roll number.

interface Take {
  heard: string;
  pcm: Float32Array | null;
  speechMs: number;
  speechRms: number;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Records PCM from the shared microphone while `fn` runs. */
async function recordWhile<T>(fn: () => Promise<T>): Promise<{ result: T; pcm: Float32Array }> {
  const chunks: Float32Array[] = [];
  const off = mic.onChunk((c) => chunks.push(c.slice()));
  try {
    const result = await fn();
    return { result, pcm: concat(chunks) };
  } finally {
    off();
  }
}

function concat(chunks: Float32Array[]): Float32Array {
  const out = new Float32Array(chunks.reduce((n, c) => n + c.length, 0));
  let o = 0;
  for (const c of chunks) {
    out.set(c, o);
    o += c.length;
  }
  return out;
}

/** Only the loud part of a recording, for speech level and duration. */
function speechPart(pcm: Float32Array, rate: number): { ms: number; level: number } {
  const win = Math.round(rate * 0.03);
  const levels: number[] = [];
  for (let i = 0; i + win <= pcm.length; i += win) levels.push(rms(pcm.subarray(i, i + win)));
  if (!levels.length) return { ms: 0, level: 0 };
  const peak = Math.max(...levels);
  const loud = levels.filter((l) => l > peak * 0.18);
  return { ms: loud.length * 30, level: loud.reduce((a, b) => a + b, 0) / Math.max(1, loud.length) };
}

/**
 * Replays a recording into a recogniser through a MediaStreamTrack (newer Chrome only).
 * Returns null if this browser cannot take an audio track.
 */
async function recogniseRecording(pcm: Float32Array, rate: number, lang: string): Promise<string | null> {
  const Ctor = getRecognitionCtor();
  if (!Ctor || pcm.length < rate * 0.3) return null;
  const ctx = new AudioContext({ sampleRate: rate });
  try {
    const buf = ctx.createBuffer(1, pcm.length, rate);
    buf.copyToChannel(pcm as Float32Array<ArrayBuffer>, 0);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const dest = ctx.createMediaStreamDestination();
    src.connect(dest);
    const track = dest.stream.getAudioTracks()[0];
    const rec = new Ctor();
    rec.lang = lang;
    rec.continuous = true;
    rec.interimResults = false;
    const finals: string[] = [];
    const done = new Promise<void>((res) => {
      rec.onresult = (e: any) => {
        for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) finals.push(e.results[i][0].transcript);
      };
      rec.onend = () => res();
      rec.onerror = () => res();
    });
    try {
      rec.start(track);
    } catch {
      return null;
    }
    src.start();
    await sleep((pcm.length / rate) * 1000 + 1200);
    try {
      rec.stop();
    } catch {
      /* fine */
    }
    await Promise.race([done, sleep(2500)]);
    return finals.join(' ').trim();
  } finally {
    ctx.close().catch(() => {});
  }
}

type Phase = 'intro' | 'noise' | 'prompt' | 'analysing' | 'result';

export function Calibrate() {
  // Saved under the signed-in student's own roll number, which their sample exam uses too.
  const saved = loadSetup();
  const setup = saved && asSignedIn(saved);
  const vocab = (setup?.paper.questions ?? []).filter((q) => q.lang === 'en').flatMap((q) => q.vocab).slice(0, 6);
  const prompts = PROMPTS(vocab);
  const [phase, setPhase] = useState<Phase>('intro');
  const [index, setIndex] = useState(0);
  const [heard, setHeard] = useState('');
  const [profile, setProfile] = useState<CalibrationProfile | null>(null);
  const [notes, setNotes] = useState<string[]>([]);
  const stop = useRef(false);

  useEffect(() => () => void (stop.current = true), []);
  if (!setup) {
    navigate('/start', true);
    return null;
  }

  async function run() {
    stop.current = false;
    // A phone gives the microphone to one listener, so there only the recogniser listens:
    // no noise floor, no speaking speed and no replay with other settings.
    const shared = recognitionSharesMic();
    if (shared) {
      try {
        await mic.open();
      } catch {
        setNotes(['The microphone is not available, so calibration cannot run. You can skip it.']);
        return;
      }
    } else mic.close();
    const rate = mic.sampleRate;
    // 1. Two seconds of quiet for the noise floor.
    let noise = 0;
    if (shared) {
      setPhase('noise');
      const quiet = await recordWhile(() => sleep(2000));
      noise = rms(quiet.pcm);
    }

    // 2. The five prompts, each in its natural language.
    const takes: Take[] = [];
    setPhase('prompt');
    for (let i = 0; i < prompts.length; i++) {
      if (stop.current) return;
      setIndex(i);
      setHeard('');
      const { result, pcm } = await recordWhile(() => listenOnce(prompts[i].lang, 9000).catch(() => ''));
      const sp = speechPart(pcm, rate);
      takes.push({ heard: result, pcm, speechMs: sp.ms, speechRms: sp.level });
      setHeard(result ? `Heard: "${result}"` : 'Nothing heard.');
      await sleep(700);
    }

    // 3. Which English recogniser understands this voice best? (needs start(audioTrack))
    setPhase('analysing');
    const englishIdx = [0, 2, 3, 4];
    const score = (i: number, text: string) => (prompts[i].kind === 'maths' ? mathsWer(prompts[i].text, text) : wer(wordsOf(prompts[i].text), wordsOf(text)));
    const totals: Record<string, number> = { 'en-IN': englishIdx.reduce((n, i) => n + score(i, takes[i].heard), 0) };
    let replayWorks = true;
    for (const lang of ['en-US', 'en-GB']) {
      if (!replayWorks || stop.current) break;
      let sum = 0;
      for (const i of englishIdx) {
        const t = await recogniseRecording(takes[i].pcm!, rate, lang);
        // If replay gives nothing where live speech gave words, the browser ignored the track.
        if (t === null || (!t && takes[i].heard)) {
          replayWorks = false;
          break;
        }
        sum += score(i, t);
      }
      if (replayWorks) totals[lang] = sum;
    }
    const langEn = Object.entries(totals).sort((a, b) => a[1] - b[1])[0][0];

    // 4. Settings and scores.
    const totalWords = takes.reduce((n, t) => n + wordsOf(t.heard).length, 0);
    const totalMs = takes.reduce((n, t) => n + t.speechMs, 0);
    const speechLevel = takes.filter((t) => t.speechRms).reduce((n, t) => n + t.speechRms, 0) / Math.max(1, takes.filter((t) => t.speechRms).length);
    const cmd = interpret(takes[4].heard || '', { mode: 'text', lang: 'en', paused: false, awaiting: null, spelling: false });
    const corrections = { ...deriveCorrections(prompts[3].text, takes[3].heard), ...deriveCorrections(prompts[4].text, takes[4].heard) };
    await voicesReady();
    const p: CalibrationProfile = {
      roll: setup!.roll,
      createdAt: new Date().toISOString(),
      langEn,
      langHi: 'hi-IN',
      pauseMs: pauseWindow(totalWords, totalMs),
      corrections,
      scores: {
        english: round(1 - (score(0, takes[0].heard) + score(2, takes[2].heard)) / 2),
        hindi: round(1 - wer(wordsOf(prompts[1].text), wordsOf(takes[1].heard))),
        maths: round(1 - mathsWer(prompts[3].text, takes[3].heard)),
        commands: cmd.type === 'command' && cmd.id === 'next' ? 1 : round(1 - score(4, takes[4].heard)),
      },
      snrDb: snrDb(speechLevel, noise),
      hindiVoice: hasHindiVoice(),
      onDevice: loadSetup()?.onDeviceStatus ?? 'not checked',
      learnedWords: vocab.filter((v) => wordsOf(takes[2].heard).includes(wordsOf(v)[0])),
    };
    const n: string[] = [];
    if (!shared) n.push('On a phone, Bolpen measured only how well each line was understood, not the microphone level or your speaking speed.');
    else if (!replayWorks) n.push('This browser could not compare speech settings, so each prompt was tested once in its own language.');
    if (p.snrDb !== null && p.snrDb < 10) n.push('The room is noisy for the microphone. Move closer to it or reduce background noise.');
    if (!p.hindiVoice) n.push('This computer has no Hindi voice. Bolpen will show Hindi on screen and play a tone instead of speaking it.');
    setNotes(n);
    setProfile(p);
    setPhase('result');
  }

  async function accept() {
    if (!profile) return;
    saveCalibration(profile);
    calibration.value = profile;
    await beginExam(profile);
  }

  function forget() {
    if (!profile) return;
    const p = { ...profile, corrections: {} };
    setProfile(p);
  }

  const skip = () => {
    stop.current = true;
    void beginExam();
  };

  return (
    <main class="screen narrow">
      <AppHeader>
        <button class="btn quiet" onClick={skip} data-testid="calibration-skip">
          Skip and begin
        </button>
      </AppHeader>
      {phase === 'intro' && (
        <section class="card stack">
          <h1>Calibration</h1>
          <p>Read five short lines aloud, in your normal voice. It takes about a minute.</p>
          <p class="small muted">
            Bolpen learns which speech setting understands you best and how long to wait when you pause. It also learns how you say maths words, but
            only for maths and commands, never for your answer text.
          </p>
          {recognitionSharesMic() && <MicMeter />}
          <div>
            <button class="btn primary big" onClick={run} data-testid="calibration-begin">
              Begin
            </button>
          </div>
          {notes.map((n) => (
            <p class="notice warn" key={n}>
              {n}
            </p>
          ))}
        </section>
      )}
      {phase === 'noise' && (
        <section class="card stack" style={{ textAlign: 'center' }}>
          <h1>Stay quiet for two seconds</h1>
          <p class="muted">Measuring the background noise.</p>
          {recognitionSharesMic() && <MicMeter />}
        </section>
      )}
      {phase === 'prompt' && (
        <section class="stack">
          <div class="progress-steps" aria-label={`Prompt ${index + 1} of ${prompts.length}`}>
            {prompts.map((_, i) => (
              <span key={i} class={i <= index ? 'done' : ''} />
            ))}
          </div>
          <p class="muted">Read this aloud ({index + 1} of {prompts.length}):</p>
          <div class="card prompt-card" lang={prompts[index].kind === 'hindi' ? 'hi' : 'en'}>
            {prompts[index].text}
            {'roman' in prompts[index] && <span class="roman">{(prompts[index] as any).roman}</span>}
          </div>
          {recognitionSharesMic() && <MicMeter />}
          <p class="small" aria-live="polite">
            {heard || 'Listening…'}
          </p>
        </section>
      )}
      {phase === 'analysing' && (
        <section class="card stack" style={{ textAlign: 'center' }}>
          <h1>Working out your settings…</h1>
          <p class="muted">Comparing speech settings. This takes a few seconds.</p>
        </section>
      )}
      {phase === 'result' && profile && (
        <section class="card stack" data-testid="calibration-result">
          <h1>How well Bolpen understands you</h1>
          <div class="bars">
            {(
              [
                ['English', profile.scores.english],
                ['Hindi', profile.scores.hindi],
                ['Maths', profile.scores.maths],
                ['Commands', profile.scores.commands],
              ] as const
            ).map(([k, v]) => (
              <div class="bar-row" key={k}>
                <span>{k}</span>
                <div class="bar">
                  <div style={{ width: `${Math.round(v * 100)}%` }} />
                </div>
                <span>{Math.round(v * 100)}%</span>
              </div>
            ))}
          </div>
          <table class="small" style={{ borderCollapse: 'collapse' }}>
            <tbody>
              <tr>
                <td style={{ paddingRight: '16px' }}>Speech setting for English</td>
                <td>
                  <strong>{profile.langEn}</strong>
                </td>
              </tr>
              <tr>
                <td>Pause before a sentence is written</td>
                <td>
                  <strong>{(profile.pauseMs / 1000).toFixed(2)} s</strong>
                </td>
              </tr>
              <tr>
                <td>Microphone signal to noise</td>
                <td>{profile.snrDb === null ? 'not measured' : `${profile.snrDb} dB`}</td>
              </tr>
              <tr>
                <td>Speech engine</td>
                <td>{profile.onDevice === 'available' ? 'On-device available' : 'Cloud (browser speech service)'}</td>
              </tr>
              <tr>
                <td>Corrections learned (maths and commands only)</td>
                <td>
                  {Object.keys(profile.corrections).length
                    ? Object.entries(profile.corrections)
                        .map(([h, e]) => `"${h}" means "${e}"`)
                        .join(', ')
                    : 'none needed'}
                </td>
              </tr>
            </tbody>
          </table>
          {notes.map((n) => (
            <p class="notice warn small" key={n}>
              {n}
            </p>
          ))}
          <div class="row">
            <button class="btn primary big" onClick={accept} data-testid="calibration-continue">
              Continue
            </button>
            <button class="btn" onClick={() => (setPhase('intro'), setProfile(null))}>
              Retry
            </button>
            {Object.keys(profile.corrections).length > 0 && (
              <button class="btn quiet" onClick={forget}>
                Forget corrections
              </button>
            )}
          </div>
        </section>
      )}
    </main>
  );
}

const round = (v: number) => Math.max(0, Math.round(v * 100) / 100);

export async function profileHash(p: CalibrationProfile) {
  return sha256Canonical(p);
}
