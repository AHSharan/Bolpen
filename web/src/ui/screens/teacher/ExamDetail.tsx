import type { Student } from '@shared/centre';
import { centreApi } from '../../../api';
import { paperTitleLang } from '../../i18n';
import { navigate } from '../../../router';
import { examLabel, lengthText, whenText } from '../../../state/centre';
import { examActions, resultsFor } from '../../../state/results';
import { supportNeeds } from '../../../state/teacher';
import { useVoiceNav } from '../../../state/voice-nav';
import { Icon } from '../../components/Icon';
import { PageHead, SpaceShell, spaceCommands } from '../../components/SpaceShell';
import { LiveBoard } from '../../invigilator/LiveBoard';
import { useLoad } from '../../useLoad';
import { ExamFlags } from './Exams';
import './exam-detail.css';

const watch = () =>
  document
    .getElementById('exam-live')
    ?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });

/** One exam in the teacher's space: when it is, who sits it, the live board while it can run, and its results. */
export function ExamDetail({ id }: { id: string }) {
  const exam = useLoad(() => centreApi.exam(id), [id], 10_000);
  const papers = useLoad(() => centreApi.papers(), []);
  const students = useLoad(() => centreApi.students(), []);
  const e = exam.data;
  const actions = e ? examActions(e.status) : [];
  const paper = e && papers.data?.find((p) => p.id === e.paperId);
  const sitting = e ? e.studentIds.map((sid) => students.data?.find((s) => s.id === sid)).filter((s): s is Student => !!s) : [];
  useVoiceNav(
    [
      { say: ['back to exams', 'exams', 'go back'], hint: 'Back to exams', run: () => navigate('/teacher/exams') },
      ...(actions.includes('watch') ? [{ say: ['watch live', 'live board', 'watch'], hint: 'Watch live', run: watch }] : []),
      ...(actions.includes('results') ? [{ say: ['results', 'show results', 'answer sheets'], hint: 'Results', run: () => navigate(resultsFor(id)) }] : []),
      ...spaceCommands('teacher'),
    ],
    [actions.join()],
  );
  return (
    <SpaceShell role="teacher" wide>
      <PageHead
        lang={e ? paperTitleLang({ title: e.title }) : undefined}
        title={e?.title ?? 'Exam'}
        sub={e && `${whenText(e.startsAt)} · ${lengthText(e)} · ${e.studentIds.length} ${e.studentIds.length === 1 ? 'student' : 'students'} · ${examLabel(e)}`}
      >
        <button class="btn" onClick={() => navigate('/teacher/exams')} data-testid="back-to-exams">
          Back to exams
        </button>
        {actions.includes('watch') && (
          <button class={`btn${e?.status === 'live' ? ' primary' : ''}`} onClick={watch} data-testid="exam-detail-watch">
            <Icon name="room" /> Watch live
          </button>
        )}
        {actions.includes('results') && (
          <button class={`btn${e?.status === 'ended' ? ' primary' : ''}`} onClick={() => navigate(resultsFor(id))} data-testid="exam-detail-results">
            <Icon name="shield" /> Results
          </button>
        )}
      </PageHead>
      {exam.error && (
        <p class="notice error" role="alert">
          {exam.error}
        </p>
      )}
      {e && (
        <div class="exam-facts" data-testid="exam-facts">
          <dl>
            <div>
              <dt>Paper</dt>
              <dd lang={paper ? paperTitleLang({ title: paper.title }) : undefined}>{paper?.title ?? '…'}</dd>
            </div>
            <div>
              <dt>When</dt>
              <dd>{whenText(e.startsAt)}</dd>
            </div>
            <div>
              <dt>Length</dt>
              <dd>{lengthText(e)}</dd>
            </div>
            <div>
              <dt>Status</dt>
              <dd>
                <span class={`stamp ${e.status}`}>{examLabel(e)}</span>
              </dd>
            </div>
          </dl>
          <ExamFlags exam={e} />
          {sitting.length > 0 && (
            <details class="exam-sitting" data-testid="exam-students">
              <summary>
                {sitting.length} {sitting.length === 1 ? 'student' : 'students'}
                {sitting.some((s) => supportNeeds(s).length) && ` · ${sitting.filter((s) => supportNeeds(s).length).length} with exam support`}
              </summary>
              <ul>
                {sitting.map((s) => (
                  <li key={s.id}>
                    <span class="exam-student">{s.name}</span> <span class="mono small muted">{s.roll}</span>
                    {supportNeeds(s).length > 0 && <span class="small muted"> · {supportNeeds(s).join(' · ')}</span>}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
      )}
      {e && actions.includes('watch') && (
        <section id="exam-live" class="exam-live" aria-label="Live board">
          <LiveBoard examId={id} inRoom />
        </section>
      )}
      {e && !actions.includes('watch') && (
        <p class="muted">
          This exam has ended.{' '}
          <button class="link-btn" onClick={() => navigate(resultsFor(id))}>
            The answer sheets are in Results.
          </button>
        </p>
      )}
    </SpaceShell>
  );
}
