import { api, SheetSummary } from '../../../api';
import { navigate } from '../../../router';
import { accounts } from '../../../state/account';
import { whenText } from '../../../state/centre';
import { useVoiceNav } from '../../../state/voice-nav';
import { Icon } from '../../components/Icon';
import { Empty, PageHead, SpaceShell, spaceCommands } from '../../components/SpaceShell';
import { useLoad } from '../../useLoad';

/** The student's submitted answer sheets, signed by the centre. */
export function MySheets() {
  const me = accounts.value.student!;
  const sheets = useLoad(() => (me.roll ? api.sheets(me.roll) : Promise.resolve([] as SheetSummary[])), [me.roll]);
  const list = sheets.data ?? [];
  useVoiceNav(
    [
      ...(list.length ? [{ say: ['open the latest', 'open the last sheet', 'open my last sheet', 'latest sheet'], hint: 'Open the latest', run: () => navigate(`/sheet/${list[0].id}`) }] : []),
      ...spaceCommands('student'),
    ],
    [list],
  );
  return (
    <SpaceShell role="student">
      <PageHead title="My sheets" sub="Your submitted answer sheets. Each one is signed by the exam centre, and every sentence plays in your own voice." />
      {sheets.error && (
        <p class="notice error" role="alert">
          {sheets.error}
        </p>
      )}
      {sheets.data && !list.length ? (
        <Empty text={me.roll ? 'No answer sheets yet. They appear here after you submit an exam.' : 'Guests have no answer sheets.'} testid="no-sheets">
          <button class="btn" onClick={() => navigate('/student')}>
            See what is coming up
          </button>
        </Empty>
      ) : (
        <ul class="sheet-list" data-testid="my-sheets">
          {list.map((s) => (
            <li key={s.id}>
              <button class="card sheet-row" onClick={() => navigate(`/sheet/${s.id}`)} data-testid="my-sheet">
                <Icon name="file" />
                <span class="sheet-main">
                  <span class="sheet-title">{s.paperTitle}</span>
                  <span class="muted small">
                    Submitted {whenText(s.submittedAt)} · {s.questions} questions
                  </span>
                </span>
                <span class="status ended">Signed</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </SpaceShell>
  );
}
