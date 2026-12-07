import type { CentreExam } from '@shared/centre';
import { centreApi } from '../../../api';
import { navigate } from '../../../router';
import { isToday, lengthText, STATUS_TEXT, timeText, whenText } from '../../../state/centre';
import { findByName, useVoiceNav } from '../../../state/voice-nav';
import { Icon } from '../../components/Icon';
import { Empty, PageHead, SpaceShell, spaceCommands } from '../../components/SpaceShell';
import { useLoad } from '../../useLoad';

/** The invigilator's home: today's exams, each one click from its exam room. */
export function Today() {
  const exams = useLoad(() => centreApi.exams(), [], 10_000);
  const list = exams.data ?? [];
  const today = list.filter((e) => e.status === 'live' || isToday(e.startsAt));
  const later = list.filter((e) => e.status === 'scheduled' && !isToday(e.startsAt) && new Date(e.startsAt) > new Date());
  const open = (e: CentreExam) => navigate(`/invigilator/exams/${e.id}`);

  useVoiceNav(
    [
      ...(today.length ? [{ say: ['open the exam', 'open the first exam', 'open it'], hint: `Open ${today[0].title}`, run: () => open(today[0]) }] : []),
      {
        sayWith: ['open'],
        run: (rest: string) => {
          const f = findByName(list, (e) => e.title, rest);
          if (f.item) return void open(f.item);
          return f.many ? `Which one: ${f.many.map((e) => e.title).join(' or ')}?` : `There is no exam called "${rest}".`;
        },
      },
      { say: ['one laptop', 'set up one laptop', 'set up this laptop'], hint: 'Set up one laptop', run: () => navigate('/setup') },
      ...spaceCommands('invigilator'),
    ],
    [list],
  );

  return (
    <SpaceShell role="invigilator">
      <PageHead title="Today's exams" sub={new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}>
        <button class="btn" onClick={() => navigate('/setup')} data-testid="inv-setup">
          <Icon name="setup" /> Set up one laptop
        </button>
      </PageHead>
      {exams.error && (
        <p class="notice error" role="alert">
          {exams.error}
        </p>
      )}
      {exams.data && !today.length ? (
        <Empty text="No exams today." testid="no-exams-today" />
      ) : (
        <ul class="room-list" data-testid="today">
          {today.map((e) => (
            <li key={e.id}>
              <button class={`card room-card ${e.status}`} onClick={() => open(e)} data-testid="today-exam">
                <span class="room-time">{timeText(e.startsAt)}</span>
                <span class="room-main">
                  <span class="room-title">{e.title}</span>
                  <span class="muted small">
                    {e.studentIds.length} students · {lengthText(e)}
                  </span>
                </span>
                <span class={`status ${e.status}`}>{STATUS_TEXT[e.status]}</span>
                <Icon name="arrow" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {later.length > 0 && (
        <section class="section" aria-labelledby="later-h">
          <h2 id="later-h">Later</h2>
          <ul class="exam-list quiet">
            {later.map((e) => (
              <li key={e.id} class="exam-row">
                <span class="exam-when">{whenText(e.startsAt)}</span>
                <span class="exam-title">{e.title}</span>
                <button class="link-btn" onClick={() => open(e)}>
                  Open
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </SpaceShell>
  );
}
