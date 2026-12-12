import type { Answer } from '@shared/answers';
import type { Bundle } from '@shared/bundle';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { api } from '../../api';
import { getAudio } from '../../trust/db';
import { AnswerView } from '../exam/AnswerView';
import { answerLabel, buildReplay, replayDiffers, type ReplayStep } from './replay';

// The exam replay on the answer sheet: a timeline of every step, each answer as it stood then, and
// the student's own voice for each line. It only reads the signed log; the sheet above is the record.

/** How long a step without a recording stays on screen while playing. */
const STEP_MS = 900;

/** The student's clip for a step: from this computer first, else from the centre. */
async function clipUrl(bundle: Bundle, sha: string, source: 'local' | 'server'): Promise<{ url: string; revoke: boolean } | null> {
  if (source === 'local') {
    const a = await getAudio(sha).catch(() => undefined);
    if (a) return { url: URL.createObjectURL(a.wav), revoke: true };
  }
  return bundle.submission ? { url: api.audioUrl(bundle.submission.id, sha), revoke: false } : null;
}

const time = (ts: string) => new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

/** The answer a step shows: the one it was about, else the last one changed before it. */
function shownKey(steps: ReplayStep[], i: number): string | null {
  for (let j = i; j >= 0; j--) if (steps[j].questionId && steps[j].answers[steps[j].questionId!]) return steps[j].questionId;
  return null;
}

export function Replay({ bundle, source }: { bundle: Bundle; source: 'local' | 'server' }) {
  const notebook = bundle.header.kind === 'notebook';
  const steps = useMemo(() => buildReplay(bundle.paper, bundle.events, notebook), [bundle]);
  const differs = useMemo(() => replayDiffers(steps, bundle.answers), [steps]);
  const [at, setAt] = useState(steps.length - 1);
  const [playing, setPlaying] = useState(false);
  const audio = useRef<HTMLAudioElement | null>(null);
  const run = useRef(0);

  function stop() {
    run.current++;
    audio.current?.pause();
    audio.current = null;
    setPlaying(false);
  }
  useEffect(() => stop, []);

  /** Plays from step `from`: each step's clip in turn, or a short wait when it was typed. */
  async function play(from: number) {
    const mine = ++run.current;
    setPlaying(true);
    for (let i = from; i < steps.length && run.current === mine; i++) {
      setAt(i);
      const sha = steps[i].audioSha256;
      const clip = sha ? await clipUrl(bundle, sha, source) : null;
      if (run.current !== mine) break;
      if (clip) {
        const el = new Audio(clip.url);
        audio.current = el;
        await new Promise<void>((res) => {
          el.onended = el.onerror = el.onpause = () => res();
          el.play().catch(() => res());
        });
        if (clip.revoke) URL.revokeObjectURL(clip.url);
      } else await new Promise((r) => setTimeout(r, STEP_MS));
    }
    if (run.current === mine) setPlaying(false);
  }

  function go(i: number) {
    stop();
    setAt(Math.max(0, Math.min(steps.length - 1, i)));
  }

  function onKey(e: KeyboardEvent) {
    const k = e.key;
    // A focused button already acts on Space by itself.
    if ((k === ' ' || k === 'Enter') && (e.target as HTMLElement).tagName === 'BUTTON') return;
    if (k === ' ' || k === 'Spacebar') playing ? stop() : play(at >= steps.length - 1 ? 0 : at);
    else if (k === 'ArrowLeft' || k === 'ArrowDown') go(at - 1);
    else if (k === 'ArrowRight' || k === 'ArrowUp') go(at + 1);
    else if (k === 'Home') go(0);
    else if (k === 'End') go(steps.length - 1);
    else return;
    e.preventDefault();
  }

  if (!steps.length) return null;
  const step = steps[at];
  const key = shownKey(steps, at);
  const answer: Answer | undefined = key ? step.answers[key] : undefined;

  return (
    <section class="replay no-print" data-testid="replay" aria-label="Exam replay" onKeyDown={onKey}>
      <h2>Exam replay</h2>
      <p class="small" style={{ margin: '0 0 8px' }}>
        Drag the slider to see each answer as it stood at that moment. Space plays the student’s voice line by line; the arrow keys step.
      </p>
      <div class="row" style={{ alignItems: 'center', gap: '10px' }}>
        <button class="btn" onClick={() => (playing ? stop() : play(at >= steps.length - 1 ? 0 : at))} data-testid="replay-play" aria-pressed={playing}>
          {playing ? 'Pause' : 'Play'}
        </button>
        <input
          type="range"
          min={0}
          max={steps.length - 1}
          value={at}
          onInput={(e) => go(Number((e.target as HTMLInputElement).value))}
          aria-label="Replay step"
          aria-valuetext={`Step ${at + 1} of ${steps.length}, ${time(step.ts)}`}
          data-testid="replay-slider"
          style={{ flex: 1 }}
        />
        <span class="small" data-testid="replay-pos">
          {at + 1} / {steps.length} · {time(step.ts)}
        </span>
      </div>
      <div aria-live="polite" data-testid="replay-step" data-step={at}>
        <p style={{ margin: '8px 0 4px' }}>
          {step.questionId && <b>{answerLabel(bundle.paper, step.questionId, notebook)}: </b>}
          {step.said != null && (
            <span data-testid="replay-said">
              {step.typed ? 'typed' : 'said'} “{step.said}”
            </span>
          )}
        </p>
        {step.did.length > 0 && <p class="small" style={{ margin: '0 0 6px' }}>{step.did.join(' · ')}</p>}
      </div>
      <div class="ans" data-testid="replay-answer">
        {answer ? (
          <>
            {answer.choice && <p>Ticked: {answer.choice}</p>}
            {answer.choices?.length ? <p>Ticked: {answer.choices.join(', ')}</p> : null}
            {answer.number && <p>Answer: {answer.number}</p>}
            <AnswerView answer={answer} freshId={step.freshId} />
          </>
        ) : (
          <em>Nothing written yet.</em>
        )}
      </div>
      {differs.length > 0 && (
        <p class="notice warn small" data-testid="replay-differs">
          The replay of {differs.map((k) => answerLabel(bundle.paper, k, notebook)).join(', ')} does not end exactly as signed (an edit named words that appear more than once).
          The signed answers above are the record.
        </p>
      )}
    </section>
  );
}
