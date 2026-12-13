import { useEffect, useState } from 'preact/hooks';
import type { LiveStatus } from '@shared/centre';
import { paperTitleLang } from '../../i18n';
import { api, centreApi } from '../../../api';
import { navigate } from '../../../router';
import { dateText, examLabel, timeText } from '../../../state/centre';
import { todaySummary, type TeacherSheet } from '../../../state/results';
import { needsYou, type Need } from '../../../state/teacher-today';
import { useVoiceNav } from '../../../state/voice-nav';
import { Icon } from '../../components/Icon';
import { PageHead, SpaceShell, spaceCommands } from '../../components/SpaceShell';
import { useLoad } from '../../useLoad';
import './teacher.css';
import './results.css';
import './today.css';

const SHOWN = 8;

/** The teacher's home: today's exams with one next step each, and what needs the teacher. */
export function TeacherToday() {
  const exams = useLoad(() => centreApi.exams(), [], 30_000);
  const sheets = useLoad(() => api.sheets() as Promise<TeacherSheet[]>, [], 30_000);
  const students = useLoad(() => centreApi.students(), [], 60_000);
  const [live, setLive] = useState<Record<string, LiveStatus[]>>({});
  const [all, setAll] = useState(false);
  const liveIds = (exams.data ?? []).filter((e) => e.status === 'live').map((e) => e.id);

  // Locked computers and students who left come from the live board of each exam running now.
  useEffect(() => {
    let alive = true;
    const load = () =>
      Promise.all(
        liveIds.map((id) =>
          centreApi.live(id).then(
            (l) => [id, l] as const,
            () => [id, []] as const,
          ),
        ),
      ).then((pairs) => alive && setLive(Object.fromEntries(pairs)));
    void load();
    const t = liveIds.length ? setInterval(load, 10_000) : undefined;
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [liveIds.join()]);

  const ready = exams.data && sheets.data;
  const t = ready ? todaySummary(exams.data!, sheets.data!, live) : null;
  const needs: Need[] = ready ? needsYou(exams.data!, sheets.data!, live, students.data ?? []) : [];
  const shown = all ? needs : needs.slice(0, SHOWN);

  useVoiceNav(
    [
      { say: ['new paper', 'make a paper', 'new question paper'], hint: 'New paper', run: () => navigate('/teacher/papers/new') },
      { say: ['set an exam', 'new exam'], hint: 'Set an exam', run: () => navigate('/teacher/exams/new') },
      ...(t?.exams.length ? [{ say: ['first exam', 'open the first exam'], hint: 'First exam', run: () => navigate(t.exams[0].to) }] : []),
      ...(needs.length ? [{ say: ['first thing', 'what needs me', 'needs you'], hint: 'First thing', run: () => navigate(needs[0].to) }] : []),
      ...spaceCommands('teacher'),
    ],
    [t?.exams.length, needs.length],
  );

  return (
    <SpaceShell role="teacher" wide>
      <PageHead title="Today" sub={dateText(new Date().toISOString())}>
        <button class="btn" onClick={() => navigate('/teacher/exams/new')} data-testid="today-set-exam">
          <Icon name="calendar" /> Set an exam
        </button>
        <button class="btn primary" onClick={() => navigate('/teacher/papers/new')} data-testid="new-paper">
          <Icon name="plus" /> New paper
        </button>
      </PageHead>
      {(exams.error || sheets.error) && (
        <p class="notice error" role="alert">
          {exams.error || sheets.error}
        </p>
      )}
      {!ready && !exams.error && <p class="muted">Loading today…</p>}
      {t && (
        <div class="today-page">
          <section class="today-block" aria-labelledby="today-exams-h" data-testid="today-strip">
            <h2 id="today-exams-h">Exams today</h2>
            {t.exams.length ? (
              <ul class="today-list">
                {t.exams.map((x) => (
                  <li key={x.exam.id} class="today-row" data-testid="today-exam">
                    <span class="today-time mono">{x.exam.status === 'live' ? 'Now' : timeText(x.exam.startsAt)}</span>
                    <span class="today-what">
                      <button
                        class="link-btn today-title"
                        onClick={() => navigate(`/teacher/exams/${x.exam.id}`)}
                        lang={paperTitleLang({ title: x.exam.title })}
                      >
                        {x.exam.title}
                      </button>
                      <span class="muted small">
                        {x.exam.studentIds.length} {x.exam.studentIds.length === 1 ? 'student' : 'students'} ·{' '}
                        <span class={`stamp ${x.exam.status}`}>{examLabel(x.exam)}</span>
                      </span>
                    </span>
                    <button class={`btn small-btn${x.exam.status === 'live' ? ' primary' : ''}`} onClick={() => navigate(x.to)} data-testid="today-step">
                      {x.step} <Icon name="arrow" />
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p class="muted">
                No exams today.{' '}
                <button class="link-btn" onClick={() => navigate('/teacher/exams')}>
                  See all exams
                </button>
              </p>
            )}
          </section>

          <section class="today-block" aria-labelledby="needs-h" data-testid="needs-you">
            <h2 id="needs-h">
              Needs you{' '}
              <span class="muted small today-counts">
                <button class="link-btn" onClick={() => navigate('/teacher/results')} data-testid="today-to-mark">
                  {t.toMark === 1 ? '1 sheet to mark' : `${t.toMark} sheets to mark`}
                </button>
                {' · '}
                <span class={t.flags ? 'today-flag' : ''} data-testid="today-flags">
                  {t.flags === 1 ? '1 computer to look at' : `${t.flags} computers to look at`}
                </span>
              </span>
            </h2>
            {needs.length ? (
              <>
                <ul class="today-list">
                  {shown.map((n, i) => (
                    <li key={i} class={`today-row need ${n.kind}`} data-testid={`need-${n.kind}`}>
                      <Icon name={n.kind === 'to-mark' ? 'file' : n.kind === 'no-dob' ? 'people' : 'flag'} />
                      <span class="today-what">{n.text}</span>
                      <button class="btn small-btn" onClick={() => navigate(n.to)}>
                        {n.act} <Icon name="arrow" />
                      </button>
                    </li>
                  ))}
                </ul>
                {needs.length > SHOWN && (
                  <button class="link-btn" onClick={() => setAll(!all)} aria-expanded={all}>
                    {all ? 'Show fewer' : `Show all ${needs.length}`}
                  </button>
                )}
              </>
            ) : (
              <p class="muted" data-testid="needs-none">
                Nothing needs you right now.
              </p>
            )}
          </section>
        </div>
      )}
    </SpaceShell>
  );
}
