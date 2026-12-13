import { useEffect, useRef } from 'preact/hooks';
import type { Question } from '@shared/paper';
import { partName, partsOf } from '@shared/parts';
import { goToQuestion, session, submitTyped } from '../../state/exam';
import { inParts } from '../../state/exam-parts';
import { STATUSES, statusCounts, statusOf, type Status } from '../../state/palette';
import { examLang, stringsFor, type Strings } from '../i18n';
import './parts.css';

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

/** The numbered shapes of some of the questions, each opening its question. */
function Shapes({ questions }: { questions: Question[] }) {
  const s = session.value!;
  const tr = stringsFor(examLang(s.paper));
  return (
    <ol class="cbt-palette">
      {questions.map((q) => {
        const i = s.paper.questions.indexOf(q);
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
  );
}

export function QuestionPalette() {
  const s = session.value;
  const nav = useRef<HTMLElement>(null);
  const currentId = s?.paper.questions[s.ui.current]?.id;
  // A long paper's groups scroll on their own: the question on screen stays in view there.
  useEffect(() => {
    const box = nav.current;
    const at = box?.querySelector<HTMLElement>('[aria-current="step"]');
    if (!box || !at || box.scrollHeight <= box.clientHeight) return;
    const b = box.getBoundingClientRect();
    const r = at.getBoundingClientRect();
    if (r.top >= b.top + 30 && r.bottom <= b.bottom - 8) return;
    // Its part's name goes to the top; a part longer than the panel shows the question in the middle.
    const part = at.closest('.palette-part')?.getBoundingClientRect() ?? r;
    const toTop = r.bottom - part.top <= b.height - 8;
    box.scrollTop += toTop ? part.top - b.top - 6 : r.top - b.top - b.height / 2;
  }, [currentId]);
  if (!s) return null;
  const qs = s.paper.questions;
  const tr = stringsFor(examLang(s.paper));
  return (
    <section class="qpanel" aria-label={tr.paletteLabel} data-testid="palette">
      <nav aria-label={tr.questions} class={inParts(s.paper) ? 'in-parts' : undefined} ref={nav}>
        {inParts(s.paper) ? (
          partsOf(s.paper).map((p, i, all) => (
            <section class="palette-part" key={i} data-testid={`palette-part-${i + 1}`}>
              {all.length > 1 && <h3>{partName(p, i)}</h3>}
              {p.sections.map((x, k) => (
                <div key={k}>
                  {x.title && <h4>{x.title}</h4>}
                  <Shapes questions={qs.filter((q) => x.questions.includes(q.id))} />
                </div>
              ))}
            </section>
          ))
        ) : (
          <Shapes questions={qs} />
        )}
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
