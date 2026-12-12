import { useEffect, useState } from 'preact/hooks';
import { paperTitleLang } from '../../i18n';
import { api, centreApi } from '../../../api';
import { navigate } from '../../../router';
import { dateText, whenText } from '../../../state/centre';
import {
  actionOf,
  chosenGroup,
  filterSheets,
  groupId,
  groupResults,
  markText,
  RESULT_FILTERS,
  resultStats,
  stampOf,
  totalsOf,
  type ResultFilter,
  type ResultGroup,
  type TeacherSheet,
} from '../../../state/results';
import { useVoiceNav } from '../../../state/voice-nav';
import { Icon } from '../../components/Icon';
import { Empty, PageHead, SpaceShell, spaceCommands } from '../../components/SpaceShell';
import { useLoad } from '../../useLoad';
import './teacher.css';
import './results.css';

/** Mark and Review open the marking view; Open shows the answers and marks. */
export const openSheet = (s: TeacherSheet) => navigate(actionOf(s) === 'Open' ? `/teacher/results/${s.id}` : `/teacher/results/${s.id}/mark`);

/** Submitted answer sheets of one exam at a time: the four numbers, filters, and a row per sheet with one button. */
export function Results() {
  const sheets = useLoad(() => api.sheets() as Promise<TeacherSheet[]>, [], 15_000);
  const exams = useLoad(() => centreApi.exams());
  const [hash, setHash] = useState(location.hash);
  const [filter, setFilter] = useState<ResultFilter>('all');
  const list = sheets.data ?? [];
  const groups: ResultGroup[] = groupResults(list, exams.data ?? []);
  // Opened from an exam with no sheets yet: say so, rather than show another exam.
  const asked = exams.data?.find((e) => `#exam-${e.id}` === hash);
  if (asked && !groups.some((g) => g.examId === asked.id)) groups.unshift({ title: asked.title, examId: asked.id, sheets: [] });
  const group = chosenGroup(groups, hash);
  const shown = group ? filterSheets(group.sheets, filter) : [];
  const stats = resultStats(group?.sheets ?? []);
  const exam = group?.examId ? exams.data?.find((e) => e.id === group.examId) : undefined;
  const next = group?.sheets.find((s) => actionOf(s) === 'Mark');

  useEffect(() => {
    const onHash = () => setHash(location.hash);
    addEventListener('hashchange', onHash);
    return () => removeEventListener('hashchange', onHash);
  }, []);
  const pick = (id: string) => {
    history.replaceState(history.state, '', `#${id}`);
    setHash(`#${id}`);
    setFilter('all');
  };

  useVoiceNav(
    [
      { say: ['check a sheet file', 'check a sheet', 'check an answer sheet', 'verify a sheet'], hint: 'Check a sheet file', run: () => navigate('/verify') },
      ...(next ? [{ say: ['mark the next sheet', 'start marking', 'mark next', 'next sheet'], hint: 'Mark the next sheet', run: () => openSheet(next) }] : []),
      ...(list.length ? [{ say: ['open the latest', 'open the latest sheet', 'latest sheet'], hint: 'Open the latest', run: () => openSheet(list[0]) }] : []),
      ...RESULT_FILTERS.map((f) => ({ say: [`show ${f.text.toLowerCase()}`], hint: `Show ${f.text.toLowerCase()}`, run: () => setFilter(f.id) })),
      ...spaceCommands('teacher'),
    ],
    [list, next?.id],
  );

  return (
    <SpaceShell role="teacher" wide>
      <PageHead title="Results">
        <button class="btn" onClick={() => navigate('/verify')} data-testid="teacher-verify">
          <Icon name="upload" /> Check a sheet file
        </button>
      </PageHead>
      {sheets.error && (
        <p class="notice error" role="alert">
          {sheets.error}
        </p>
      )}
      {sheets.data && !list.length && !asked ? (
        <Empty text="No answer sheets yet. They appear here when students submit." testid="no-results" />
      ) : (
        group && (
          <div data-testid="results">
            <div class="results-pick">
              <label>
                <span class="results-label">Exam</span>
                <select value={groupId(group)} onChange={(e) => pick((e.target as HTMLSelectElement).value)} data-testid="results-exam">
                  {groups.map((g) => (
                    <option key={groupId(g)} value={groupId(g)} lang={paperTitleLang({ title: g.title })}>
                      {g.title} ({g.sheets.length})
                    </option>
                  ))}
                </select>
              </label>
              <span class="muted small">
                {exam ? `${dateText(exam.startsAt)} · ` : ''}
                {group.sheets.length} {group.sheets.length === 1 ? 'sheet' : 'sheets'}
              </span>
              {next && (
                <button class="btn primary" onClick={() => openSheet(next)} data-testid="mark-next-sheet">
                  Mark the next sheet <Icon name="arrow" />
                </button>
              )}
            </div>

            <dl class="results-stats" data-testid="results-stats">
              <div data-testid="stat-marked">
                <dt>Sheets marked</dt>
                <dd>
                  {stats.marked} <small>of {stats.sheets}</small>
                </dd>
              </div>
              <div data-testid="stat-average">
                <dt>Average</dt>
                <dd>
                  {stats.average === null ? (
                    '–'
                  ) : (
                    <>
                      {markText(stats.average)} <small>of {stats.outOf}</small>
                    </>
                  )}
                </dd>
              </div>
              <div data-testid="stat-written-left">
                <dt>Written answers left</dt>
                <dd>{stats.writtenLeft}</dd>
              </div>
              <div data-testid="stat-flagged" class={stats.flagged ? 'warn' : ''}>
                <dt>Flagged</dt>
                <dd>{stats.flagged}</dd>
              </div>
            </dl>

            <div class="results-filters" role="group" aria-label="Show">
              {RESULT_FILTERS.map((f) => (
                <button key={f.id} class="filter-chip" aria-pressed={filter === f.id} onClick={() => setFilter(f.id)} data-testid={`results-filter-${f.id}`}>
                  {f.text} <span class="filter-count">{filterSheets(group.sheets, f.id).length}</span>
                </button>
              ))}
            </div>

            <section id={groupId(group)} class="section result-group" aria-label={group.title} data-testid="result-group">
              {shown.length ? (
                <ResultTable sheets={shown} label={group.title} />
              ) : (
                <p class="muted">
                  {group.sheets.length ? 'No sheets match this filter.' : 'No sheets from this exam yet. They appear here when students submit.'}
                </p>
              )}
            </section>
          </div>
        )
      )}
    </SpaceShell>
  );
}

function ResultTable({ sheets, label }: { sheets: TeacherSheet[]; label: string }) {
  return (
    <div class="table-wrap" tabIndex={0} role="region" aria-label={`Answer sheets: ${label}`}>
      <table class="table results-table">
        <thead>
          <tr>
            <th scope="col">Student</th>
            <th scope="col" class="num">
              Choice<span class="sr-only"> questions, marked by the key</span>
            </th>
            <th scope="col" class="num">
              Written
            </th>
            <th scope="col" class="num">
              Total
            </th>
            <th scope="col">Sheet</th>
            <th scope="col">Status</th>
            <th scope="col">
              <span class="sr-only">Mark, review or open</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {sheets.map((s) => {
            const t = totalsOf(s);
            const stamp = stampOf(s);
            const action = actionOf(s);
            return (
              <tr key={s.id} data-testid="result-row">
                <th scope="row">
                  <span class="result-name">{s.candidate}</span>
                  <span class="muted small result-sub">
                    <span class="mono">{s.roll}</span> · {whenText(s.submittedAt)}
                    {(s.extraMin ?? 0) > 0 && ` · +${s.extraMin} min`}
                  </span>
                  {!!s.flags?.length && (
                    <span class="result-flags small" data-testid="result-flags">
                      {s.flags.join(' · ')}
                    </span>
                  )}
                </th>
                <td class="num mono">{t.choice ? `${markText(t.choice.got)} / ${t.choice.outOf}` : '–'}</td>
                <td class="num mono" data-testid="result-written">
                  {!t.written ? (
                    '–'
                  ) : t.written.left && !t.written.got ? (
                    <span class="muted">{t.written.left} left</span>
                  ) : (
                    <>
                      {markText(t.written.got)} / {t.written.outOf}
                      {t.written.left > 0 && <span class="muted small"> · {t.written.left} left</span>}
                    </>
                  )}
                </td>
                <td class="num mono" data-testid="result-marks">
                  <b>{markText(t.got)}</b> / {t.outOf}
                </td>
                <td data-testid="result-unchanged">
                  {s.unchanged === undefined ? (
                    <span class="muted small">Checking…</span>
                  ) : s.unchanged ? (
                    <span class="sheet-check ok">
                      <Icon name="check" /> Not changed
                    </span>
                  ) : (
                    <span class="sheet-check bad">
                      <Icon name="flag" /> Changed
                    </span>
                  )}
                </td>
                <td>
                  <span class={`stamp ${stamp === 'To mark' ? 'to-mark' : stamp.toLowerCase()}`} data-testid="result-status">
                    {stamp}
                  </span>
                </td>
                <td class="cell-actions">
                  <button
                    class={`btn small-btn${action === 'Mark' ? ' primary' : ''}`}
                    onClick={() => openSheet(s)}
                    aria-label={`${action} the sheet of ${s.candidate}`}
                    data-testid="open-result"
                  >
                    {action}
                    <Icon name="arrow" />
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
