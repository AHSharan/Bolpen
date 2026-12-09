import { goToQuestion, session, submitTyped } from '../../state/exam';
import { STATUS_LABEL, STATUSES, statusCounts, statusOf, type Status } from '../../state/palette';

// The computer-based-test controls under the paper, as in GATE and JEE: the five buttons, then
// the question palette with a legend. Each button says the same words as its voice command and
// goes through the same pipeline, so a tap is logged like speech. Every status has its own shape,
// colour and name.

/** The shape for a status: a square, a pentagon pointing down or up, or a circle (with a tick when answered). */
export function StatusShape({ status, n }: { status: Status; n?: number }) {
  return (
    <span class={`st-shape st-${status}`} aria-hidden="true">
      {n}
    </span>
  );
}

const BUTTONS: { say: string; label: string; testid: string; primary?: boolean }[] = [
  { say: 'mark for review and next', label: 'Mark for review and next', testid: 'gate-mark-next' },
  { say: 'clear response', label: 'Clear response', testid: 'gate-clear' },
  { say: 'previous question', label: 'Previous', testid: 'gate-prev' },
  { say: 'save and next', label: 'Save and next', testid: 'gate-save-next', primary: true },
];

export function QuestionPalette() {
  const s = session.value;
  if (!s) return null;
  const qs = s.paper.questions;
  const counts = statusCounts(qs, s);
  return (
    <section class="cbt" aria-label="Question palette" data-testid="palette">
      <div class="cbt-actions" role="group" aria-label="Question actions">
        {BUTTONS.map((b) => (
          <button key={b.testid} class={`btn${b.primary ? ' primary' : ''}`} onClick={() => submitTyped(b.say, 'tap')} data-testid={b.testid}>
            {b.label}
          </button>
        ))}
        <span class="spacer" />
        <button class="btn" onClick={() => submitTyped('submit exam', 'tap')} data-testid="gate-submit">
          Submit
        </button>
      </div>
      <ol class="cbt-palette" aria-label="Questions">
        {qs.map((q, i) => {
          const st = statusOf(q, s);
          const current = i === s.ui.current;
          return (
            <li key={q.id}>
              <button
                class={`st-shape st-${st}${current ? ' current' : ''}`}
                aria-label={`Question ${q.number}, ${STATUS_LABEL[st].toLowerCase()}`}
                aria-current={current ? 'step' : undefined}
                onClick={() => goToQuestion(i)}
                data-testid={`palette-${q.number}`}
                data-status={st}
              >
                {q.number}
              </button>
            </li>
          );
        })}
      </ol>
      <ul class="cbt-legend" aria-label="What the shapes mean" data-testid="palette-legend">
        {STATUSES.map((st) => (
          <li key={st}>
            <StatusShape status={st} n={counts[st]} />
            <span data-testid={`count-${st}`} data-count={counts[st]}>
              {STATUS_LABEL[st]}
              <span class="sr-only">: {counts[st]}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
