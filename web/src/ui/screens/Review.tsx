import { useEffect, useState } from 'preact/hooks';
import { navigate } from '../../router';
import { speak } from '../../speech/speaker';
import { answerToSpeech, hasAnswer, uncertainList } from '../../state/editor';
import { askSubmitConfirmation, confirmPrompt, goToQuestion, session } from '../../state/exam';
import { blocked, resumeExam } from '../../state/lock';
import { checkWords } from '../../state/exam-check';
import { Icon } from '../components/Icon';
import { Wordmark } from '../components/Wordmark';
import { ExamGuard } from '../exam/ExamGuard';
import { ConfirmBar, Dock } from './Exam';
import { STATUS_LABEL, STATUSES, statusCounts } from '../../state/palette';
import { StatusShape } from '../exam/QuestionPalette';

// Before submitting: what is missing, what to double-check, then one button.
export function Review() {
  const [ready, setReady] = useState(!!session.value);
  useEffect(() => {
    if (!session.value) resumeExam().then((ok) => (ok ? setReady(true) : navigate('/', true)));
  }, []);
  if (!ready || !session.value) return <main class="screen">Loading…</main>;
  const s = session.value;
  if (s.submitted) {
    navigate('/sheet', true);
    return null;
  }
  const qs = s.paper.questions;
  const empty = qs.filter((q) => !hasAnswer(q, s.answers[q.id]));
  const unsure = qs.flatMap((q) => uncertainList(s.answers[q.id]).map((u) => ({ q, ...u })));
  const counts = statusCounts(qs, s);

  return (
    <div class="exam" inert={blocked}>
      <header class="topbar">
        <Wordmark small />
        <span class="spacer" />
        <button class="btn quiet" onClick={() => navigate('/exam')}>
          Back to the exam
        </button>
      </header>
      <main class="exam-main">
        <article class="paper" data-testid="review">
          <header class="paper-head">
            <div>
              <div class="meta">
                <span>Review</span>
                <span>
                  {qs.length - empty.length} of {qs.length} answered
                </span>
              </div>
              <div class="qtext">{empty.length ? `${empty.length} question${empty.length > 1 ? 's have' : ' has'} no answer yet` : 'Every question has an answer'}</div>
            </div>
          </header>
          <div style={{ padding: '10px 30px 26px' }}>
            <table class="submit-summary" data-testid="submit-summary">
              <caption>Exam summary</caption>
              <thead>
                <tr>
                  <th scope="col">Status</th>
                  <th scope="col">Questions</th>
                </tr>
              </thead>
              <tbody>
                {STATUSES.map((st) => (
                  <tr key={st}>
                    <th scope="row">
                      <StatusShape status={st} />
                      {STATUS_LABEL[st]}
                    </th>
                    <td data-testid={`summary-${st}`}>{counts[st]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <ul class="review-list">
              {qs.map((q, i) => {
                const a = s.answers[q.id];
                const n = uncertainList(a).length;
                const done = hasAnswer(q, a);
                return (
                  <li key={q.id}>
                    <span class={`qn${done ? '' : ' empty'}`}>{q.number}</span>
                    <span style={{ flex: 1, minWidth: 0 }} lang={q.lang}>
                      <span style={{ display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{q.text}</span>
                      <span class="small faint">{done ? (n ? `${n} word${n > 1 ? 's' : ''} to check` : 'Answered') : 'No answer'}</span>
                    </span>
                    {done && (
                      <button class="icon-btn" onClick={() => speak(answerToSpeech(a), q.lang)} aria-label={`Read my answer to question ${q.number}`} title="Read my answer">
                        <Icon name="speaker" />
                      </button>
                    )}
                    <button
                      class="btn quiet"
                      onClick={async () => {
                        navigate('/exam');
                        confirmPrompt.value = null;
                        await goToQuestion(i);
                      }}
                    >
                      Open
                    </button>
                  </li>
                );
              })}
            </ul>

            {unsure.length > 0 && (
              <div class="notice warn" style={{ marginTop: '16px' }}>
                <strong>
                  {unsure.length} word{unsure.length > 1 ? 's' : ''} Bolpen was unsure about.
                </strong>{' '}
                Say "check words" to hear each one and keep, replace or spell it.{' '}
                <button class="link-btn" onClick={() => checkWords.start()}>
                  Check words
                </button>
              </div>
            )}

            <div class="row" style={{ marginTop: '22px' }}>
              <button class="btn primary big" onClick={askSubmitConfirmation} data-testid="review-submit">
                Submit exam
              </button>
              <span class="small muted">Your answers are then fingerprinted and signed, and can no longer change.</span>
            </div>
          </div>
        </article>
      </main>
      <Dock />
      <ConfirmBar />
      <ExamGuard />
    </div>
  );
}
