import { useEffect, useState } from 'preact/hooks';
import { navigate } from '../../router';
import { speak } from '../../speech/speaker';
import { answerToSpeech, isAnswered, uncertainList } from '../../state/editor';
import { askSubmitConfirmation, confirmPrompt, goToQuestion, resumeSession, session } from '../../state/exam';
import { checkWords } from '../../state/exam-check';
import { Wordmark } from '../components/Wordmark';
import { ConfirmBar, Dock } from './Exam';

export function Review() {
  const [ready, setReady] = useState(!!session.value);
  useEffect(() => {
    if (!session.value) resumeSession().then((ok) => (ok ? setReady(true) : navigate('/', true)));
  }, []);
  if (!ready || !session.value) return <main class="screen">Loading…</main>;
  const s = session.value;
  if (s.submitted) {
    navigate('/sheet', true);
    return null;
  }
  const qs = s.paper.questions;
  const empty = qs.filter((q) => !isAnswered(s.answers[q.id]));
  const unsure = qs.flatMap((q) => uncertainList(s.answers[q.id]).map((u) => ({ q, ...u })));

  return (
    <div class="exam">
      <header class="topbar">
        <Wordmark small />
        <strong>Review before you submit</strong>
        <span class="spacer" />
        <button class="btn" onClick={() => navigate('/exam')}>
          Back to the exam
        </button>
      </header>
      <main class="exam-main">
        <div class="exam-inner">
          <section class="card stack" data-testid="review">
            <h2>{empty.length ? `${empty.length} question${empty.length > 1 ? 's have' : ' has'} no answer` : 'Every question has an answer'}</h2>
            <ul class="review-list">
              {qs.map((q, i) => {
                const a = s.answers[q.id];
                const n = uncertainList(a).length;
                return (
                  <li key={q.id}>
                    <span class={`pill ${isAnswered(a) ? 'accent' : 'warn'}`}>Q{q.number}</span>
                    <span style={{ flex: 1 }} lang={q.lang}>
                      {q.text}
                    </span>
                    <span class="small muted">{isAnswered(a) ? (n ? `${n} word${n > 1 ? 's' : ''} to check` : 'answered') : 'no answer'}</span>
                    {isAnswered(a) && (
                      <button class="btn" onClick={() => speak(answerToSpeech(a), q.lang)}>
                        Read my answer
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
                      Go to Q{q.number}
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>

          {unsure.length > 0 && (
            <section class="card stack">
              <h2>Words Bolpen was unsure about</h2>
              <p class="small muted">These have a dotted amber underline. Say "check words" to hear each one and keep, replace or spell it.</p>
              <ul class="small">
                {unsure.map((u) => (
                  <li key={u.sentenceId + u.word}>
                    Q{u.q.number}: <span class="uncertain">{u.word}</span> in "{u.sentence}"
                  </li>
                ))}
              </ul>
              <div>
                <button class="btn" onClick={() => checkWords.start()}>
                  Check words
                </button>
              </div>
            </section>
          )}

          <section class="card stack">
            <h2>Submit</h2>
            <p>When you submit, your answers are fingerprinted, signed by the centre and can no longer be changed.</p>
            <div>
              <button class="btn primary big" onClick={askSubmitConfirmation} data-testid="review-submit">
                Submit exam
              </button>
            </div>
          </section>
        </div>
      </main>
      <Dock />
      <ConfirmBar />
    </div>
  );
}
