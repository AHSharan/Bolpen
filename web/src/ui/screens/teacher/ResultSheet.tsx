import { useEffect, useState } from 'preact/hooks';
import type { Answer } from '@shared/answers';
import { verifyBundle, type Bundle } from '@shared/bundle';
import { keyMatches, markSheet, type AnswerKey } from '@shared/marks';
import { hasOptions, isObjective, OPTION_LETTERS, type Question } from '@shared/paper';
import { api, centreApi } from '../../../api';
import { navigate } from '../../../router';
import { whenText } from '../../../state/centre';
import { isAnswered } from '../../../state/editor';
import { useVoiceNav } from '../../../state/voice-nav';
import { playUtterances } from '../../../trust/playback';
import { Icon } from '../../components/Icon';
import { PageHead, SpaceShell, spaceCommands } from '../../components/SpaceShell';
import { AnswerView } from '../../exam/AnswerView';
import { problem } from '../../useLoad';
import '../../exam/cbt.css';
import './teacher.css';

/** One answer sheet inside the teacher's space: the answers, right or wrong against the key, and the marks. */
export function ResultSheet({ id }: { id: string }) {
  const [bundle, setBundle] = useState<Bundle | null>(null);
  const [key, setKey] = useState<AnswerKey>({});
  const [unchanged, setUnchanged] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const b: Bundle = await api.submission(id);
        setBundle(b);
        const trusted = await api.centreKey().then(
          (k) => k.publicKeyHex,
          () => null,
        );
        verifyBundle(b, trusted).then(
          (r) => setUnchanged(r.ok),
          () => setUnchanged(false),
        );
        // The key comes from the exam's paper on the centre, never from the sheet itself.
        const examId = b.events[0]?.data?.centreExam;
        if (typeof examId === 'string') {
          const exam = await centreApi.exam(examId).catch(() => null);
          const paper = exam && (await centreApi.papers()).find((p) => p.id === exam.paperId);
          if (paper?.key) setKey(paper.key);
        }
      } catch (e) {
        setError(problem(e));
      }
    })();
  }, [id]);

  useVoiceNav(
    [{ say: ['back to results', 'results', 'go back'], hint: 'Back to results', run: () => navigate('/teacher/results') }, ...spaceCommands('teacher')],
    [],
  );

  const marks = bundle ? markSheet(bundle.paper, bundle.answers, key) : null;
  const play = (ids: string[]) => bundle && void playUtterances(bundle, ids, 'server');

  return (
    <SpaceShell role="teacher">
      <PageHead
        title={bundle ? bundle.header.candidate.name : 'Answer sheet'}
        sub={
          bundle && `${bundle.paper.title} · Roll ${bundle.header.candidate.roll}${bundle.submission ? ` · ${whenText(bundle.submission.submittedAt)}` : ''}`
        }
      >
        <button class="btn" onClick={() => navigate('/teacher/results')} data-testid="back-to-results">
          Back to results
        </button>
        <button class="btn" onClick={() => navigate(`/sheet/${id}`)} data-testid="full-sheet">
          <Icon name="print" /> Full sheet
        </button>
      </PageHead>
      {error && (
        <p class="notice error" role="alert">
          {error}
        </p>
      )}
      {!bundle && !error && <p class="muted">Loading the answer sheet…</p>}
      {bundle && marks && (
        <>
          <div class="result-summary" data-testid="result-summary">
            {unchanged !== null && (
              <button
                class={`status ${unchanged ? 'live' : 'error'}`}
                onClick={() => navigate(`/verify/${id}#${bundle.finalHash}`)}
                data-testid="sheet-unchanged"
                title="See how this was checked"
              >
                <Icon name={unchanged ? 'check' : 'flag'} />
                {unchanged ? 'Sheet not changed' : 'Sheet changed: check it'}
              </button>
            )}
            <span data-testid="sheet-marks">
              {marks.autoOutOf ? (
                <>
                  Choice and number questions: <b>{marks.auto}</b> of {marks.autoOutOf}
                </>
              ) : (
                'This paper has no answer key, so nothing is marked yet.'
              )}
            </span>
            {marks.toMark > 0 && <span class="muted">{marks.toMark === 1 ? '1 written answer to mark' : `${marks.toMark} written answers to mark`}</span>}
          </div>
          {bundle.paper.questions.map((q) => (
            <QuestionResult key={q.id} q={q} a={bundle.answers[q.id]} answerKey={key[q.id]} onPlay={play} />
          ))}
        </>
      )}
    </SpaceShell>
  );
}

function QuestionResult({ q, a, answerKey, onPlay }: { q: Question; a: Answer | undefined; answerKey: string | undefined; onPlay: (ids: string[]) => void }) {
  const keyed = !!answerKey && isObjective(q.mode);
  const right = keyed && keyMatches(q.mode, answerKey, a);
  const given = q.mode === 'msq' ? a?.choices?.join(', ') : q.mode === 'mcq' ? a?.choice : q.mode === 'nat' ? a?.number?.replace(/^-/, '−') : undefined;
  return (
    <section class="card result-q" data-testid="result-question">
      <h2 class="result-q-head">
        <span>
          Q{q.number}{' '}
          <span class="muted small">
            [{q.marks} {q.marks === 1 ? 'mark' : 'marks'}]
          </span>
        </span>
        {keyed ? (
          <span class={`status ${right ? 'live' : 'error'}`} data-testid="result-verdict">
            {right ? `Right · ${q.marks} of ${q.marks}` : `Wrong · 0 of ${q.marks}`}
          </span>
        ) : (
          <span class="status">To mark</span>
        )}
      </h2>
      <p class="q-text" lang={q.lang}>
        {q.text}
      </p>
      {isObjective(q.mode) ? (
        <p>
          Answer given: <b class="ink">{given || 'none'}</b>
          {keyed && !right && (
            <span class="muted">
              {' '}
              · key: {hasOptions(q.mode) ? answerKey : answerKey.replace(/-/g, '−')}
              {hasOptions(q.mode) &&
                q.options &&
                ` (${answerKey
                  .split(',')
                  .map((l) => q.options![OPTION_LETTERS.indexOf(l)])
                  .join(', ')})`}
            </span>
          )}
        </p>
      ) : (
        <div class="ans">{a && isAnswered(a) ? <AnswerView answer={a} onPlay={onPlay} /> : <em>No answer.</em>}</div>
      )}
    </section>
  );
}
