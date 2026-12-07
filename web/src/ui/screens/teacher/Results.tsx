import { api } from '../../../api';
import { navigate } from '../../../router';
import { whenText } from '../../../state/centre';
import { useVoiceNav } from '../../../state/voice-nav';
import { Icon } from '../../components/Icon';
import { Empty, PageHead, SpaceShell, spaceCommands } from '../../components/SpaceShell';
import { useLoad } from '../../useLoad';

/** Submitted answer sheets: open any of them to play the student's voice and check the signature. */
export function Results() {
  const sheets = useLoad(() => api.sheets(), [], 15_000);
  const list = sheets.data ?? [];
  useVoiceNav(
    [
      { say: ['check a sheet file', 'check a sheet', 'check an answer sheet', 'verify a sheet'], hint: 'Check a sheet file', run: () => navigate('/verify') },
      ...(list.length ? [{ say: ['open the latest', 'open the latest sheet', 'latest sheet'], hint: 'Open the latest', run: () => navigate(`/verify/${list[0].id}`) }] : []),
      ...spaceCommands('teacher'),
    ],
    [list],
  );
  return (
    <SpaceShell role="teacher">
      <PageHead title="Results" sub="Answer sheets submitted to this centre, newest first.">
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
          <div class="table-wrap" tabIndex={0} role="region" aria-label="Submitted answer sheets">
            <table class="table" data-testid="results">
              <thead>
                <tr>
                  <th scope="col">Student</th>
                  <th scope="col">Roll number</th>
                  <th scope="col">Paper</th>
                  <th scope="col">Submitted</th>
                  <th scope="col">
                    <span class="sr-only">Open</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {list.map((s) => (
                  <tr key={s.id} data-testid="result-row">
                    <th scope="row">{s.candidate}</th>
                    <td class="mono">{s.roll}</td>
                    <td>{s.paperTitle}</td>
                    <td>{whenText(s.submittedAt)}</td>
                    <td class="cell-actions">
                      <button class="btn small-btn" onClick={() => navigate(`/verify/${s.id}`)} aria-label={`Open the sheet of ${s.candidate}`} data-testid="open-result">
                        Open
                        <Icon name="arrow" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}
    </SpaceShell>
  );
}
