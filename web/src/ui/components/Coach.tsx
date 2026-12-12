import { useEffect, useState } from 'preact/hooks';
import { navigate, route } from '../../router';
import { hasRecognition } from '../../speech/support';
import { engine, resetExamState, session } from '../../state/exam';
import { SAMPLE_PAPER } from '../../paper/sample';
import { autoplay, endGuide, guideInterim, guidePlaying, guideStep, sayState, setGuideStep, showMe, STEPS, stopAutoplay } from '../../state/guide';
import { beginExam, beginGuidedDemo } from '../begin';
import { Icon } from './Icon';

// The guided demo's coach: one small card beside the exam paper. One step at a time, the
// words to say, and "Show me" for anyone without a microphone.

const TOUR_PAGES = /^\/(exam|review|sheet|verify)/;
const NO_MIC = ['not-allowed', 'service-not-allowed', 'audio-capture', 'unsupported'];

const click = (testid: string) => document.querySelector<HTMLElement>(`[data-testid="${testid}"]`)?.click();

export function Coach() {
  const n = guideStep.value;
  const [open, setOpen] = useState(true);
  // The guide belongs to the demo paper only: on any other paper it stays out of the way.
  const active = n !== null && TOUR_PAGES.test(route.value) && session.value?.paper.title === SAMPLE_PAPER.title;
  // Room for the coach beside the page on wide screens.
  useEffect(() => {
    document.body.classList.toggle('guided', active && open);
    return () => document.body.classList.remove('guided');
  }, [active, open]);
  // Submitting moves to the answer sheet: the tour moves with it.
  useEffect(() => {
    if (n !== null && STEPS[n]?.id === 'submit' && STEPS[n].done() && route.value.startsWith('/sheet')) setGuideStep(n + 1);
  }, [n, route.value, STEPS[n ?? 0]?.done()]);
  if (n === null || !active) return null;
  const total = STEPS.length;

  if (n >= total) {
    return (
      <aside class="coach" aria-label="Guided demo" data-testid="coach">
        <div class="coach-head">
          <span class="coach-kicker">Guided demo · done</span>
          <span class="spacer" />
          <button class="coach-head-btn" onClick={endGuide} data-testid="coach-exit">
            Exit guide
          </button>
        </div>
        <h2 class="coach-title">That is Bolpen</h2>
        <ul class="coach-list">
          <li>Writes exactly what the student says, in English or Hindi</li>
          <li>Science, maths with words, and exact diagrams by voice</li>
          <li>No AI: requests for answers are refused and recorded</li>
          <li>Every word is in a signed, tamper-evident record</li>
        </ul>
        <div class="coach-actions">
          <button
            class="btn primary"
            data-testid="coach-try"
            onClick={async () => {
              endGuide();
              resetExamState();
              await beginExam();
            }}
          >
            Try it on your own
            <Icon name="arrow" />
          </button>
          <button
            class="btn quiet"
            onClick={() => {
              endGuide();
              navigate('/');
            }}
          >
            Home
          </button>
        </div>
      </aside>
    );
  }

  const step = STEPS[n];
  const done = step.done();
  const playing = guidePlaying.value;
  const here = route.value.split('#')[0];
  const wrongPage = !done && (step.page === 'exam' ? !/^\/(exam|review)/.test(here) : step.page === 'sheet' ? !here.startsWith('/sheet') : !here.startsWith('/verify'));
  // Once the paper is submitted the exam cannot be opened again: an exam step left undone
  // points forward to the answer sheet, or to a fresh tour, never back to the exam.
  const pastExam = !!session.value?.submitted && step.page === 'exam' && !done;
  const afterExam = STEPS.findIndex((x) => x.page !== 'exam');

  if (!open)
    return (
      <div class="coach-pill">
        <button class="coach-pill-open" onClick={() => setOpen(true)} data-testid="coach-open">
          Guided demo · step {n + 1} of {total}
        </button>
        <button class="coach-pill-exit" onClick={endGuide} aria-label="Exit the guided demo" title="Exit the guided demo" data-testid="coach-exit-pill">
          ×
        </button>
      </div>
    );

  return (
    <aside class={`coach${done ? ' is-done' : ''}`} aria-label="Guided demo" aria-live="polite" data-testid="coach" data-step={step.id}>
      <div class="coach-head">
        <span class="coach-kicker">
          Guide · step {n + 1} of {total}
        </span>
        <span class="spacer" />
        <button class="coach-head-btn" onClick={() => setOpen(false)} data-testid="coach-hide">
          Hide
        </button>
        <button class="coach-head-btn" onClick={endGuide} data-testid="coach-exit">
          Exit guide
        </button>
      </div>
      <div class="coach-progress" aria-hidden="true">
        {STEPS.map((s, i) => (
          <i key={s.id} class={i < n ? 'past' : i === n ? 'now' : ''} />
        ))}
      </div>
      <h2 class="coach-title">
        {done && (
          <span class="coach-check" role="img" aria-label="Done">
            <Icon name="check" size={16} />
          </span>
        )}
        {step.title}
      </h2>
      <p class="coach-body">{step.body}</p>

      {step.say.length > 0 && <SayBox n={n} done={done} />}
      {done && step.question !== undefined && (
        <p class="coach-own" data-testid="coach-own">
          <strong>Now try your own words.</strong> Say anything for this question: Bolpen writes it exactly.{' '}
          {STEPS[n + 1]?.question !== undefined ? 'Say “next question” when you are ready, and the guide moves with you.' : 'Press Next step when you are ready.'}
        </p>
      )}

      {pastExam ? (
        <div class="coach-actions">
          <p class="coach-body" data-testid="coach-submitted">
            The paper is already submitted, so this step can no longer be tried.
          </p>
          <button
            class="btn primary"
            data-testid="coach-forward"
            onClick={() => {
              setGuideStep(afterExam);
              if (!here.startsWith('/sheet')) navigate('/sheet');
            }}
          >
            Go to the answer sheet
            <Icon name="arrow" />
          </button>
          <button
            class="btn quiet"
            data-testid="coach-restart"
            onClick={async () => {
              resetExamState();
              await beginGuidedDemo();
            }}
          >
            Start the tour again
          </button>
        </div>
      ) : wrongPage && step.page === 'exam' ? (
        <div class="coach-actions">
          <button class="btn primary" onClick={() => navigate('/exam')}>
            Back to the exam
          </button>
        </div>
      ) : (
        <div class="coach-actions">
          {step.page === 'exam' && !done && (
            <button class="btn primary" onClick={showMe} disabled={playing} data-testid="coach-show">
              <Icon name="speaker" />
              {playing ? 'Playing…' : 'Show me'}
            </button>
          )}
          {step.id === 'sheet' && !done && (
            <button class="btn primary" onClick={() => click('open-verify')} data-testid="coach-verify">
              <Icon name="shield" />
              Verify this sheet
            </button>
          )}
          {step.id === 'tamper' && !done && (
            <button class="btn primary" onClick={() => click('tamper-test')} data-testid="coach-tamper">
              Change one character
            </button>
          )}
          <button class={`btn${done ? ' primary' : ' quiet'}`} onClick={() => setGuideStep(n + 1)} disabled={playing} data-testid="coach-next">
            {n + 1 === total ? 'Finish' : done ? (step.question !== undefined && STEPS[n + 1]?.question !== undefined ? 'Next question' : 'Next step') : 'Skip'}
            <Icon name="arrow" />
          </button>
          {n > 0 && (
            <button class="link-btn" onClick={() => setGuideStep(n - 1)} disabled={playing}>
              Back
            </button>
          )}
        </div>
      )}
      {step.page === 'exam' && !done && (
        <p class="coach-foot">
          {NO_MIC.includes(engine.errorKind.value ?? '') || !hasRecognition
            ? 'No microphone here: press Show me, or type the line in the box below.'
            : 'Have a microphone? Just say the line. Bolpen is listening.'}
        </p>
      )}
    </aside>
  );
}

/**
 * The words to say: the line to say now stands out, lines already said get a tick, and
 * what Bolpen is hearing shows underneath, so the student knows at once that it is listening.
 */
function SayBox({ n, done }: { n: number; done: boolean }) {
  const lines = STEPS[n].say;
  const st = sayState.value;
  const said = done ? lines.length : st.step === n ? Math.min(st.said, lines.length) : 0;
  const live = guideInterim.value || engine.interim.value;
  // Long lists stay short: earlier lines fold into one row, and only the next few are shown.
  // On a phone, only the line to say and the next one, so the answer stays in view.
  const phone = typeof matchMedia === 'function' && matchMedia('(max-width: 600px)').matches;
  const from = done ? Math.max(0, lines.length - (phone ? 1 : 3)) : Math.max(0, said - (phone ? 0 : 1));
  const to = done ? lines.length : Math.min(lines.length, said + (phone ? 2 : 3));
  const many = lines.length > 1;
  return (
    <div class="coach-say" data-testid="coach-say" data-said={said}>
      <div class="coach-say-head">
        <span class="coach-say-label">
          <Icon name="mic" size={14} />
          {done ? 'Said' : 'Say this'}
        </span>
        {many && !done && (
          <span class="coach-say-count">
            line {said + 1} of {lines.length}
          </span>
        )}
      </div>
      {from > 0 && (
        <p class="coach-say-fold">
          <Icon name="check" size={13} /> {from} {from === 1 ? 'line' : 'lines'} said
        </p>
      )}
      <ol>
        {lines.slice(from, to).map((line, k) => {
          const i = from + k;
          const cls = i < said ? 'said' : i === said ? 'now' : 'next';
          return (
            <li key={i} class={cls} aria-current={cls === 'now' ? 'step' : undefined}>
              {cls === 'said' && <Icon name="check" size={13} />}
              <span>“{line}”</span>
            </li>
          );
        })}
      </ol>
      {to < lines.length && <p class="coach-say-fold">then {lines.length - to} more</p>}
      {!done &&
        (live ? (
          <p class="coach-heard live" aria-hidden="true">
            <span class="coach-heard-dot" />
            Hearing: {live}
          </p>
        ) : st.step === n && st.heard ? (
          <p class={`coach-heard ${st.matched ? 'ok' : 'miss'}`} data-testid="coach-heard">
            Heard: “{st.heard}”{st.matched ? '' : '. Not the line yet: say it again, or press Show me.'}
          </p>
        ) : null)}
    </div>
  );
}

/** While the whole demo fills itself in: progress and a way to stop. */
export function AutoplayBar() {
  const a = autoplay.value;
  if (!a) return null;
  return (
    <div class="autoplay-bar" role="status" data-testid="autoplay">
      <span class="autoplay-dot" />
      <span>
        Filling in the demo paper by itself, then submitting: line {Math.min(a.done + 1, a.total)} of {a.total}
      </span>
      <span class="autoplay-track" aria-hidden="true">
        <i style={{ width: `${Math.round((a.done / a.total) * 100)}%` }} />
      </span>
      <button class="btn quiet" onClick={stopAutoplay}>
        Stop
      </button>
    </div>
  );
}
