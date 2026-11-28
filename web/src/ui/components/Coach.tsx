import { useEffect, useState } from 'preact/hooks';
import { navigate, route } from '../../router';
import { resetExamState } from '../../state/exam';
import { autoplay, endGuide, guidePlaying, guideStep, setGuideStep, showMe, STEPS, stopAutoplay } from '../../state/guide';
import { beginExam } from '../begin';
import { Icon } from './Icon';

// The guided demo's coach: one small card beside the exam paper. One step at a time, the
// words to say, and "Show me" for anyone without a microphone.

const TOUR_PAGES = /^\/(exam|review|sheet|verify)/;

const click = (testid: string) => document.querySelector<HTMLElement>(`[data-testid="${testid}"]`)?.click();

export function Coach() {
  const n = guideStep.value;
  const [open, setOpen] = useState(true);
  const active = n !== null && TOUR_PAGES.test(route.value);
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
          <button class="icon-btn small" onClick={endGuide} aria-label="Close the guided demo">
            ×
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

  if (!open)
    return (
      <button class="coach-pill" onClick={() => setOpen(true)} data-testid="coach-open">
        Guided demo · step {n + 1} of {total}
      </button>
    );

  return (
    <aside class={`coach${done ? ' is-done' : ''}`} aria-label="Guided demo" aria-live="polite" data-testid="coach" data-step={step.id}>
      <div class="coach-head">
        <span class="coach-kicker">
          Guided demo · step {n + 1} of {total}
        </span>
        <span class="spacer" />
        <button class="icon-btn small" onClick={() => setOpen(false)} aria-label="Hide the guide for now" title="Hide for now">
          –
        </button>
        <button class="icon-btn small" onClick={endGuide} aria-label="End the guided demo" title="End the tour">
          ×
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

      {step.say.length > 0 && (
        <div class="coach-say">
          <span class="coach-say-label">Say{step.say.length > 1 ? ', one line at a time' : ''}:</span>
          <ol class={step.say.length > 4 ? 'compact' : ''}>
            {step.say.map((line) => (
              <li key={line}>“{line}”</li>
            ))}
          </ol>
        </div>
      )}

      {wrongPage && step.page === 'exam' ? (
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
            {n + 1 === total ? 'Finish' : done ? 'Next step' : 'Skip'}
            <Icon name="arrow" />
          </button>
          {n > 0 && (
            <button class="link-btn" onClick={() => setGuideStep(n - 1)} disabled={playing}>
              Back
            </button>
          )}
        </div>
      )}
      {step.page === 'exam' && !done && <p class="coach-foot">Have a microphone? Just say the line. Bolpen is listening.</p>}
    </aside>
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
