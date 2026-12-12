import { goToQuestion, session, submitTyped } from '../../state/exam';
import { STATUSES, statusCounts, statusOf, type Status } from '../../state/palette';
import { examLang, stringsFor, type Strings } from '../i18n';

// The computer-based-test controls, as in GATE and JEE: four buttons under the answer, and the
// question palette beside the paper, with Submit at its end. Each button goes through the same
// pipeline as its voice command, so a tap is logged like speech. Every status has its own shape,
// colour and name.

/** The shape for a status: a square, a pentagon pointing down or up, or a circle (with a tick when answered). */
export function StatusShape({ status, n }: { status: Status; n?: number }) {
  return (
    <span class={`st-shape st-${status}`} aria-hidden="true">
      {n}
    </span>
  );
}

// In the order of the NTA's tests. A tap sends the English command, which works on an exam in any
// language; the button shows the exam's own name for it.
export const BUTTONS: { say: string; label: keyof Strings; testid: string; primary?: boolean }[] = [
  { say: 'previous question', label: 'previous', testid: 'gate-prev' },
  { say: 'clear response', label: 'clearResponse', testid: 'gate-clear' },
  { say: 'mark for review and next', label: 'markNext', testid: 'gate-mark-next' },
  { say: 'save and next', label: 'saveNext', testid: 'gate-save-next', primary: true },
];

/** Back, Clear response, Mark for review and next, Save and next: at the foot of the paper. */
export function ExamActions({ words: tr }: { words: Strings }) {
  return (
    <div class="cbt-actions" role="group" aria-label={tr.actionsLabel}>
      {BUTTONS.map((b) => (
        <button key={b.testid} class={`btn${b.primary ? ' primary' : ''}`} onClick={() => submitTyped(b.say, 'tap')} data-testid={b.testid}>
          {tr[b.label] as string}
        </button>
      ))}
    </div>
  );
}

export function QuestionPalette() {
  const s = session.value;
  if (!s) return null;
  const qs = s.paper.questions;
  const tr = stringsFor(examLang(s.paper));
  return (
    <section class="qpanel" aria-label={tr.paletteLabel} data-testid="palette">
      <nav aria-label={tr.questions}>
        <ol class="cbt-palette">
          {qs.map((q, i) => {
            const st = statusOf(q, s);
            const current = i === s.ui.current;
            return (
              <li key={q.id}>
                <button
                  class={`st-shape st-${st}${current ? ' current' : ''}`}
                  aria-label={tr.questionStatus(q.number, tr.status[st])}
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
      </nav>
      {/* The one way to hand the exam in: it opens the summary, which asks "are you sure?". */}
      <div class="qpanel-submit" data-testid="finish">
        <button class="btn" onClick={() => submitTyped('submit exam', 'tap')} data-testid="gate-submit">
          {tr.submit}
        </button>
      </div>
    </section>
  );
}

/** What each shape means and how many questions have it: one line under the paper and the palette. */
export function PaletteLegend() {
  const s = session.value;
  if (!s) return null;
  const counts = statusCounts(s.paper.questions, s);
  const tr = stringsFor(examLang(s.paper));
  return (
    <ul class="cbt-legend" aria-label={tr.shapesLabel} data-testid="palette-legend">
      {STATUSES.map((st) => (
        <li key={st}>
          <StatusShape status={st} n={counts[st]} />
          <span data-testid={`count-${st}`} data-count={counts[st]}>
            {tr.status[st]}
            <span class="sr-only">: {counts[st]}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}
