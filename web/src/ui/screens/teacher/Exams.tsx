import { useState } from 'preact/hooks';
import type { CentreExam } from '@shared/centre';
import { centreApi } from '../../../api';
import { navigate } from '../../../router';
import { paperTitleLang } from '../../i18n';
import { examLabel, lengthText, whenText } from '../../../state/centre';
import { examActions, resultsFor } from '../../../state/results';
import { keepList, keptList, savedFlash } from '../../../state/teacher';
import { useSavedFlash } from './Papers';
import { useVoiceNav } from '../../../state/voice-nav';
import { Icon } from '../../components/Icon';
import { Empty, PageHead, SpaceShell, spaceCommands } from '../../components/SpaceShell';
import { problem, useLoad } from '../../useLoad';
import './teacher.css';
import './exam-detail.css';

/** Every exam the teacher has set: live, coming up and finished. */
export function Exams() {
  // The last list stays on screen while the new one loads (see Papers).
  const exams = useLoad(() => centreApi.exams(), [], 10_000, keptList('exam'));
  const papers = useLoad(() => centreApi.papers());
  const [msg, setMsg] = useState<string | null>(null);
  const list = exams.data ?? [];
  if (exams.data) keepList('exam', exams.data);
  const flash = savedFlash.value?.kind === 'exam' ? savedFlash.value : null;
  useSavedFlash(flash?.id);
  const paperTitle = (id: string) => papers.data?.find((p) => p.id === id)?.title ?? '';
  const groups: { title: string; items: CentreExam[] }[] = [
    { title: 'Live now', items: list.filter((e) => e.status === 'live') },
    { title: 'Scheduled', items: list.filter((e) => examLabel(e) === 'Scheduled') },
    // Past their start time but never started: not "Scheduled" any more.
    { title: 'Not started', items: list.filter((e) => examLabel(e) === 'Not started').reverse() },
    { title: 'Ended', items: list.filter((e) => e.status === 'ended').reverse() },
  ];

  async function remove(e: CentreExam) {
    if (!confirm(`Delete the exam "${e.title}"?`)) return;
    try {
      await centreApi.deleteExam(e.id);
      exams.reload();
    } catch (err) {
      setMsg(problem(err));
    }
  }

  useVoiceNav(
    [
      { say: ['set an exam', 'set exam', 'new exam', 'schedule an exam'], hint: 'Set an exam', run: () => navigate('/teacher/exams/new') },
      ...spaceCommands('teacher'),
    ],
    [],
  );

  return (
    <SpaceShell role="teacher">
      <PageHead title="Exams">
        <button class="btn primary" onClick={() => navigate('/teacher/exams/new')} data-testid="set-exam">
          <Icon name="plus" /> Set an exam
        </button>
      </PageHead>
      {(exams.error || msg) && (
        <p class="notice error" role="alert">
          {msg ?? exams.error}
        </p>
      )}
      {flash && (
        <p class="notice ok saved-toast" role="status" data-testid="saved-toast">
          <Icon name="check" /> {flash.text}
        </p>
      )}
      {exams.data && !list.length ? (
        <Empty text="No exams set yet." testid="no-exams">
          <button class="btn primary" onClick={() => navigate('/teacher/exams/new')}>
            Set an exam
          </button>
        </Empty>
      ) : (
        groups
          .filter((g) => g.items.length)
          .map((g) => (
            <section key={g.title} class="section" aria-label={g.title}>
              <h2>{g.title}</h2>
              <ul class="item-list">
                {g.items.map((e) => (
                  <li key={e.id} id={`exam-${e.id}`} class={`card item${flash?.id === e.id ? ' just-saved' : ''}`} data-testid="exam-item">
                    <div class="item-main">
                      <span class="exam-when">
                        <Icon name="calendar" />
                        {whenText(e.startsAt)}
                      </span>
                      <h3 class="item-title" lang={paperTitleLang({ title: e.title })}>
                        <a
                          href={`/teacher/exams/${e.id}`}
                          class="exam-open"
                          onClick={(ev) => {
                            ev.preventDefault();
                            navigate(`/teacher/exams/${e.id}`);
                          }}
                          data-testid="exam-open"
                        >
                          {e.title}
                        </a>
                      </h3>
                      <p class="muted small">
                        {paperTitle(e.paperId)} · {e.studentIds.length} {e.studentIds.length === 1 ? 'student' : 'students'} · {lengthText(e)}
                      </p>
                      <ExamFlags exam={e} />
                    </div>
                    <div class="item-actions">
                      <span class={`status ${e.status}`}>{examLabel(e)}</span>
                      {examActions(e.status).includes('watch') && (
                        <button class="btn" onClick={() => navigate(`/teacher/exams/${e.id}`)} aria-label={`Watch live: ${e.title}`} data-testid="exam-watch">
                          Watch live
                        </button>
                      )}
                      {examActions(e.status).includes('results') && (
                        <button class="btn" onClick={() => navigate(resultsFor(e.id))} aria-label={`Results of ${e.title}`} data-testid="exam-results">
                          Results
                        </button>
                      )}
                      {e.status !== 'live' && (
                        <button class="btn quiet" onClick={() => void remove(e)} aria-label={`Delete ${e.title}`}>
                          Delete
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ))
      )}
    </SpaceShell>
  );
}

/** The exam's switches that are on, as small tags. In the exam room only the two the invigilator needs. */
export function ExamFlags({ exam, room = false }: { exam: CentreExam; room?: boolean }) {
  const tags = [
    exam.compensatory && 'Compensatory time',
    exam.locked && 'Lock mode',
    !room && exam.camera && 'Camera',
    !room && exam.calculator && 'Calculator',
  ].filter(Boolean) as string[];
  if (!tags.length) return null;
  return (
    <ul class="tags" aria-label="Settings">
      {tags.map((t) => (
        <li key={t} class="tag">
          {t}
        </li>
      ))}
    </ul>
  );
}
