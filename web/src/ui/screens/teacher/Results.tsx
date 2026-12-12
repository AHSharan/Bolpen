import { useEffect } from 'preact/hooks';
import { paperTitleLang } from '../../i18n';
import { api, centreApi } from '../../../api';
import { navigate } from '../../../router';
import { whenText } from '../../../state/centre';
import { groupResults, marksText, statusOf } from '../../../state/results';
import { useVoiceNav } from '../../../state/voice-nav';
import { Icon } from '../../components/Icon';
import { Empty, PageHead, SpaceShell, spaceCommands } from '../../components/SpaceShell';
import { useLoad } from '../../useLoad';
import type { SheetSummary } from '../../../api';
import './teacher.css';

const openSheet = (s: SheetSummary) => navigate(`/teacher/results/${s.id}`);

/** Submitted answer sheets, grouped by exam, with the marks the answer key gives. Open shows the answers. */
export function Results() {
  const sheets = useLoad(() => api.sheets(), [], 15_000);
  const exams = useLoad(() => centreApi.exams());
  const list = sheets.data ?? [];
  const groups = groupResults(list, exams.data ?? []);
  // Opened from an exam card (#exam-<id>): go to that exam's sheets once they are drawn.
  const ready = !!sheets.data && !!exams.data;
  useEffect(() => {
    const at = location.hash.slice(1);
    if (ready && at) document.getElementById(at)?.scrollIntoView({ block: 'start' });
  }, [ready]);
  useVoiceNav(
    [
      { say: ['check a sheet file', 'check a sheet', 'check an answer sheet', 'verify a sheet'], hint: 'Check a sheet file', run: () => navigate('/verify') },
      ...(list.length ? [{ say: ['open the latest', 'open the latest sheet', 'latest sheet'], hint: 'Open the latest', run: () => openSheet(list[0]) }] : []),
      ...spaceCommands('teacher'),
    ],
    [list],
  );
  return (
    <SpaceShell role="teacher">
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
      {sheets.data && !list.length ? (
        <Empty text="No answer sheets yet. They appear here when students submit." testid="no-results" />
      ) : (
        list.length > 0 && (
          <div data-testid="results">
            {groups.map((g) => {
              const table = <ResultTable sheets={g.sheets} label={g.title} />;
              const toMark = g.sheets.filter((s) => statusOf(s) === 'To mark').length;
              const head = (
                <>
                  <span lang={paperTitleLang({ title: g.title })}>{g.title}</span>{' '}
                  <span class="muted small">
                    · {g.sheets.length} {g.sheets.length === 1 ? 'sheet' : 'sheets'}
                    {toMark ? `, ${toMark} to mark` : ''}
                  </span>
                </>
              );
              // Practice and demo sheets pile up; they stay folded so the exams come first.
              return g.practice ? (
                <details key={g.title} class="section result-group" data-testid="result-group">
                  <summary>
                    <h2>{head}</h2>
                  </summary>
                  {table}
                </details>
              ) : (
                <section
                  key={g.examId ?? g.title}
                  id={g.examId && `exam-${g.examId}`}
                  class="section result-group"
                  aria-label={g.title}
                  data-testid="result-group"
                >
                  <h2>{head}</h2>
                  {table}
                </section>
              );
            })}
          </div>
        )
      )}
    </SpaceShell>
  );
}

function ResultTable({ sheets, label }: { sheets: SheetSummary[]; label: string }) {
  return (
    <div class="table-wrap" tabIndex={0} role="region" aria-label={`Answer sheets: ${label}`}>
      <table class="table">
        <thead>
          <tr>
            <th scope="col">Student</th>
            <th scope="col">Roll number</th>
            <th scope="col">Submitted</th>
            <th scope="col">Marks</th>
            <th scope="col">Status</th>
            <th scope="col">
              <span class="sr-only">Open</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {sheets.map((s) => {
            const status = statusOf(s);
            return (
              <tr key={s.id} data-testid="result-row">
                <th scope="row">{s.candidate}</th>
                <td class="mono">{s.roll}</td>
                <td>{whenText(s.submittedAt)}</td>
                <td class="mono" data-testid="result-marks">
                  {marksText(s)}
                </td>
                <td>
                  <span class={`status ${status === 'Marked' ? 'live' : 'scheduled'}`} data-testid="result-status">
                    {status}
                  </span>
                </td>
                <td class="cell-actions">
                  <button class="btn small-btn" onClick={() => openSheet(s)} aria-label={`Open the sheet of ${s.candidate}`} data-testid="open-result">
                    Open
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
