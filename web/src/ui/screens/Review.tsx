import { useEffect, useState } from 'preact/hooks';
import { navigate } from '../../router';
import { speak } from '../../speech/speaker';
import { answerToSpeech, hasAnswer, uncertainList } from '../../state/editor';
import { askSubmitConfirmation, confirmPrompt, goToQuestion, session } from '../../state/exam';
import { blocked, resumeExam } from '../../state/lock';
import { checkWords } from '../../state/exam-check';
import { isOwn } from '../../state/account';
import { openExam } from '../../state/open-exam';
import { Icon } from '../components/Icon';
import { Wordmark } from '../components/Wordmark';
import { ExamGuard } from '../exam/ExamGuard';
import { ConfirmBar, Dock } from './Exam';
import { STATUSES, statusCounts } from '../../state/palette';
import { examLang, stringsFor } from '../i18n';
import { StatusShape } from '../exam/QuestionPalette';

// Before submitting: what is missing, what to double-check, then one button.
export function Review() {
  const [ready, setReady] = useState(!!session.value && isOwn(session.value));
  useEffect(() => {
    void openExam().then((open) => {
      // Another student's exam: the exam page says whose it is.
      if (open && !open.mine) navigate('/exam', true);
      else if (!session.value) void resumeExam().then((ok) => (ok ? setReady(true) : navigate('/', true)));
    });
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
  // In the exam's language, like the exam screen; English as before.
  const lang = s.header.kind === 'notebook' ? 'en' : examLang(s.paper);
  const tr = stringsFor(lang);

  return (
    <div class="exam" inert={blocked} lang={lang === 'en' ? undefined : lang}>
      <header class="topbar">
        <Wordmark small />
        <span class="spacer" />
        <button class="btn quiet" onClick={() => navigate('/exam')}>
          {tr.backToExam}
        </button>
      </header>
      <main class="exam-main">
        <article class="paper" data-testid="review">
          <header class="paper-head">
            <div>
              <div class="meta">
                <span>{tr.review}</span>
                {empty.length > 0 && <span>{tr.answeredOf(qs.length - empty.length, qs.length)}</span>}
              </div>
              <div class="qtext">{empty.length ? tr.noAnswerYet(empty.length) : tr.allWritten(qs.length)}</div>
            </div>
          </header>
          <div style={{ padding: '10px 30px 26px' }}>
            <table class="submit-summary" data-testid="submit-summary">
              <caption>{tr.examSummary}</caption>
              <thead>
                <tr>
                  <th scope="col">{tr.statusCol}</th>
                  <th scope="col">{tr.questionsCol}</th>
                </tr>
              </thead>
              <tbody>
                {STATUSES.map((st) => (
                  <tr key={st}>
                    <th scope="row">
                      <StatusShape status={st} />
                      {tr.status[st]}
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
                      <span class="small faint">{done ? (n ? tr.wordsToCheck(n) : tr.answered) : tr.noAnswer}</span>
                    </span>
                    {done && (
                      <button class="icon-btn" onClick={() => speak(answerToSpeech(a), q.lang)} aria-label={tr.readMyAnswerTo(q.number)} title={tr.readMyAnswer}>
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
                      {tr.open}
                    </button>
                  </li>
                );
              })}
            </ul>

            {unsure.length > 0 && (
              <div class="notice warn" style={{ marginTop: '16px' }}>
                <strong>{tr.unsure(unsure.length)}</strong> {tr.unsureHelp}{' '}
                <button class="link-btn" onClick={() => checkWords.start()}>
                  {tr.checkWords}
                </button>
              </div>
            )}

            <div class="row" style={{ marginTop: '22px' }}>
              <button class="btn primary big" onClick={askSubmitConfirmation} data-testid="review-submit">
                {tr.submitExam}
              </button>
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
