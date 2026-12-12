import { useEffect, useState } from 'preact/hooks';
import { paperTitleLang } from '../../i18n';
import type { LiveStatus } from '@shared/centre';
import { api, centreApi } from '../../../api';
import { navigate } from '../../../router';
import { dateText } from '../../../state/centre';
import { todaySummary } from '../../../state/results';
import { useLoad } from '../../useLoad';

/** One quiet strip on the teacher home: today's exams with one next step each, sheets to mark, flags. */
export function TodayStrip() {
  const exams = useLoad(() => centreApi.exams(), [], 30_000);
  const sheets = useLoad(() => api.sheets(), [], 30_000);
  const [live, setLive] = useState<Record<string, LiveStatus[]>>({});
  const liveIds = (exams.data ?? []).filter((e) => e.status === 'live').map((e) => e.id);

  // Flags come from the live board of each exam running now.
  useEffect(() => {
    let alive = true;
    Promise.all(
      liveIds.map((id) =>
        centreApi.live(id).then(
          (l) => [id, l] as const,
          () => [id, []] as const,
        ),
      ),
    ).then((pairs) => alive && setLive(Object.fromEntries(pairs)));
    return () => {
      alive = false;
    };
  }, [liveIds.join()]);

  if (!exams.data || !sheets.data) return null;
  const t = todaySummary(exams.data, sheets.data, live);
  return (
    <section class="today-strip" aria-labelledby="today-h" data-testid="today-strip">
      <h2 id="today-h">
        Today <span class="muted small">{dateText(new Date().toISOString())}</span>
      </h2>
      {t.exams.length ? (
        <ul class="today-exams">
          {t.exams.map((x) => (
            <li key={x.exam.id} data-testid="today-exam">
              <span class="today-title" lang={paperTitleLang({ title: x.exam.title })}>
                {x.exam.title}
              </span>
              <button class="link-btn" onClick={() => navigate(x.to)}>
                {x.step}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p class="muted small">No exams today.</p>
      )}
      <p class="small today-counts">
        <button class="link-btn" onClick={() => navigate('/teacher/results')} data-testid="today-to-mark">
          {t.toMark === 1 ? '1 sheet to mark' : `${t.toMark} sheets to mark`}
        </button>
        {' · '}
        <span class={t.flags ? 'today-flag' : 'muted'} data-testid="today-flags">
          {t.flags === 1 ? '1 flag' : `${t.flags} flags`}
          {t.flags > 0 && ': a computer locked or left the exam'}
        </span>
      </p>
    </section>
  );
}
