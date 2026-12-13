import { Fragment } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { headingsBefore } from '@shared/parts';
import { navigate } from '../../router';
import { speak } from '../../speech/speaker';
import { answerToSpeech, hasAnswer, uncertainList } from '../../state/editor';
import type { Answer } from '@shared/answers';
import { isObjective, type Paper, type Question } from '@shared/paper';
import { askSubmitConfirmation, confirmPrompt, goToQuestion, remainingMs, session } from '../../state/exam';
import { mayBeUnfinished, wrote } from '../../state/review-summary';
import { blocked, resumeExam } from '../../state/lock';
import { checkWords } from '../../state/exam-check';
import { isOwn } from '../../state/account';
import { openExam } from '../../state/open-exam';
import { Icon } from '../components/Icon';
import { Wordmark } from '../components/Wordmark';
import { ExamGuard } from '../exam/ExamGuard';
import { ConfirmBar, Dock } from './Exam';
import { STATUSES, statusCounts } from '../../state/palette';
import { examLang, stringsFor, type Strings } from '../i18n';
import { StatusShape } from '../exam/QuestionPalette';
import './review.css';
import '../exam/parts.css';

const two = (n: number) => String(n).padStart(2, '0');
/** "19:57", or "1:05:00" for an hour or more. */
const clockText = (ms: number) => {
  const t = Math.ceil(ms / 1000);
  const h = Math.floor(t / 3600);
  return `${h ? `${h}:${two(Math.floor((t % 3600) / 60))}` : Math.floor(t / 60)}:${two(t % 60)}`;
};

/** What is in one answer: "23 words", "4 steps", "6 parts drawn", the ticked option or the number. */
function Wrote({ q, a, words: tr }: { q: Question; a: Answer; words: Strings }) {
  const w = wrote(q, a);
  if (isObjective(q.mode)) return <b class="ink-given">{w.given}</b>;
  const parts = [w.words ? tr.wroteWords(w.words) : '', w.steps ? tr.wroteSteps(w.steps) : '', w.parts + w.labels ? tr.wroteParts(w.parts + w.labels) : ''].filter(Boolean);
  return (
    <>
      {parts.join(' · ')}
      {w.start && (
        <span class="review-start" lang={q.lang}>
          {w.start}
        </span>
      )}
    </>
  );
}

/** The part and section a question begins, as headings in the list. Nothing on a paper without parts. */
function PartHeading({ paper, questionId }: { paper: Paper; questionId: string }) {
  const heads = headingsBefore(paper, questionId).filter((h) => h.title);
  if (!heads.length) return null;
  return (
    <li class="review-part" data-testid="review-part">
      {heads.map((h) => (h.kind === 'part' ? <b key="p">{h.title}</b> : <span key="s">{h.title}</span>))}
    </li>
  );
}

// Before handing in: what is there, what may be unfinished, then one button. "Are you sure?"
// comes only after that button, never on arrival.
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
  const unfinished = qs.filter((q) => mayBeUnfinished(q, s.answers[q.id]));
  const counts = statusCounts(qs, s);
  const left = remainingMs.value;
  // In the exam's language, like the exam screen; English as before.
  const lang = s.header.kind === 'notebook' ? 'en' : examLang(s.paper);
  const tr = stringsFor(lang);

  return (
    <div class="exam" inert={blocked} lang={lang === 'en' ? undefined : lang}>
      <header class="topbar review-top">
        <Wordmark small />
        {/* Who is handing in, so a wrong name is seen before it is too late, and the time left. */}
        <span class="review-who" data-testid="review-who">
          <b>{s.header.candidate.name}</b> <span class="mono">{s.header.candidate.roll}</span>
        </span>
        <span class="spacer" />
        <span class="timer" role="timer" aria-label={tr.timeLeft(clockText(left))} data-testid="review-timer">
          <Icon name="clock" size={16} />
          {clockText(left)}
        </span>
        <button class="btn quiet" onClick={() => navigate('/exam')}>
          {tr.backToExam}
        </button>
      </header>
      <main class="exam-main">
        <article class="paper" data-testid="review">
          <header class="paper-head">
            <div>
              <p class="review-kicker">{tr.review}</p>
              <h1 class="qtext" data-testid="review-heading">
                {tr.answeredOf(qs.length - empty.length, qs.length)}
                {unfinished.length > 0 && <span class="review-unfinished">{tr.mayBeUnfinished(unfinished.length)}</span>}
              </h1>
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
                  <Fragment key={q.id}>
                  <PartHeading paper={s.paper} questionId={q.id} />
                  <li>
                    <span class={`qn${done ? '' : ' empty'}`}>{q.number}</span>
                    <span style={{ flex: 1, minWidth: 0 }} lang={q.lang}>
                      <span style={{ display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{q.text}</span>
                      <span class="review-wrote" data-testid={`wrote-${q.number}`}>
                        {done ? <Wrote q={q} a={a} words={tr} /> : <span class="review-none">{tr.noAnswer}</span>}
                        {n > 0 && <span> · {tr.wordsToCheck(n)}</span>}
                      </span>
                    </span>
                    {mayBeUnfinished(q, a) && (
                      <span class="review-check" data-testid={`unfinished-${q.number}`}>
                        {tr.unfinished}
                      </span>
                    )}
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
                  </Fragment>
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
                {tr.handIn}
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
