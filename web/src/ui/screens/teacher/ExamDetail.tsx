import { centreApi } from '../../../api';
import { paperTitleLang } from '../../i18n';
import { navigate } from '../../../router';
import { examLabel, lengthText, whenText } from '../../../state/centre';
import { examActions, resultsFor } from '../../../state/results';
import { useVoiceNav } from '../../../state/voice-nav';
import { Icon } from '../../components/Icon';
import { PageHead, SpaceShell, spaceCommands } from '../../components/SpaceShell';
import { LiveBoard } from '../../invigilator/LiveBoard';
import { useLoad } from '../../useLoad';
import { ExamFlags } from './Exams';

/** One exam in the teacher's space: when it is, the live board while it can run, and its results. */
export function ExamDetail({ id }: { id: string }) {
  const exam = useLoad(() => centreApi.exam(id), [id], 10_000);
  const e = exam.data;
  const actions = e ? examActions(e.status) : [];
  useVoiceNav(
    [
      { say: ['back to exams', 'exams', 'go back'], hint: 'Back to exams', run: () => navigate('/teacher/exams') },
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
        {actions.includes('results') && (
          <button class="btn primary" onClick={() => navigate(resultsFor(id))} data-testid="exam-detail-results">
            <Icon name="shield" /> Results
          </button>
        )}
      </PageHead>
      {exam.error && (
        <p class="notice error" role="alert">
          {exam.error}
        </p>
      )}
      {e && <ExamFlags exam={e} />}
      {e && actions.includes('watch') && <LiveBoard examId={id} inRoom />}
      {e && !actions.includes('watch') && <p class="muted">This exam has ended. The answer sheets are in Results.</p>}
    </SpaceShell>
  );
}
