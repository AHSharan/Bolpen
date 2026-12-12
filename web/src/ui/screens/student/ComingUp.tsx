import { useEffect, useState } from 'preact/hooks';
import type { CentreExam, Student } from '@shared/centre';
import { centreApi } from '../../../api';
import { navigate } from '../../../router';
import { accounts, signOut } from '../../../state/account';
import { comingUp, lengthText, whenText } from '../../../state/centre';
import { resetExamState } from '../../../state/exam';
import { examInProgress } from '../../../state/notebooks';
import { loadSetup } from '../../../state/setup';
import { clearSession } from '../../../trust/db';
import { useVoiceNav } from '../../../state/voice-nav';
import { beginExam, beginGuidedDemo } from '../../begin';
import { Icon } from '../../components/Icon';
import { Empty, PageHead, SpaceShell, spaceCommands } from '../../components/SpaceShell';
import { useLoad } from '../../useLoad';

const enterRoom = (e: CentreExam) => navigate(`/exam-room/${encodeURIComponent(e.id)}`);

/** The student's home: exams set for them (each one opens the exam room's login), and a sample exam to try. */
export function ComingUp() {
  const me = accounts.value.student!;
  const exams = useLoad(() => (me.studentId ? centreApi.exams(me.studentId) : Promise.resolve([] as CentreExam[])), [me.studentId], 5000);
  const record = useLoad(() => (me.studentId ? centreApi.students().then((all) => all.find((s) => s.id === me.studentId) ?? null) : Promise.resolve(null)), [me.studentId]);
  const [inProgress, setInProgress] = useState(false);
  // Only a real exam (joined from the centre) blocks joining another; a practice or sample exam can be closed.
  const openIsPractice = inProgress && !loadSetup()?.centre;
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void examInProgress().then(setInProgress);
  }, []);

  const list = exams.data ?? [];
  const live = list.filter((e) => e.status === 'live');
  const later = comingUp(list);
  const done = list.filter((e) => e.status === 'ended');
  const student: Student | null = record.data ?? null;
  // Why the buttons are greyed out, said beside them: only one exam can be open on a computer.
  const why = inProgress ? (openIsPractice ? 'Close the practice exam first.' : 'Finish your open exam first.') : null;

  async function closePractice() {
    if (!confirm('Close the practice exam on this computer? Its answers are not kept.')) return;
    resetExamState();
    await clearSession();
    setInProgress(false);
  }

  async function sample(guided: boolean) {
    setBusy(true);
    resetExamState();
    if (guided) await beginGuidedDemo();
    else await beginExam(undefined, { demoPaper: true });
  }

  const next = live[0] ?? later[0];
  useVoiceNav(
    [
      {
        say: ['join an exam', 'join the exam', 'join exam', 'start an exam'],
        hint: 'Join an exam',
        run: () => {
          if (inProgress) return void navigate('/exam');
          if (live.length) return void enterRoom(live[0]);
          navigate('/start');
        },
      },
      {
        say: ['enter the exam room', 'enter exam room', 'go to the exam room', 'exam room'],
        hint: next ? 'Enter the exam room' : undefined,
        run: () => (next ? void enterRoom(next) : 'No exam is set for you right now.'),
      },
      ...(inProgress ? [{ say: ['continue your exam', 'continue my exam', 'continue the exam'], hint: 'Continue your exam', run: () => navigate('/exam') }] : []),
      { say: ['try a sample exam', 'sample exam', 'try it now', 'guided demo', 'take the tour'], hint: 'Try a sample exam', run: () => void sample(true) },
      { say: ['sample exam on my own', 'try the sample exam on my own'], run: () => void sample(false) },
      ...spaceCommands('student'),
    ],
    [list, inProgress],
  );

  return (
    <SpaceShell role="student">
      <PageHead title={`Hello, ${me.name.split(' ')[0]}`} />

      {inProgress && (
        <div class="notice warn row" role="status" data-testid="exam-running">
          <span style={{ flex: 1 }}>
            <b>{openIsPractice ? 'A practice exam is open on this computer.' : 'An exam is in progress on this computer.'}</b>
          </span>
          {openIsPractice && (
            <button class="btn" onClick={() => void closePractice()} data-testid="close-practice">
              Close it
            </button>
          )}
          <button class="btn primary" onClick={() => navigate('/exam')} data-testid="continue-exam-link">
            Continue your exam
          </button>
        </div>
      )}

      {exams.error && (
        <p class="notice error" role="alert">
          {exams.error}
        </p>
      )}

      {live.map((e) => (
        <LiveExamCard key={e.id} exam={e} student={student} disabled={inProgress || busy} why={why} />
      ))}

      <section class="section" aria-labelledby="coming-h">
        <h2 id="coming-h">Coming up</h2>
        {!me.studentId ? (
          <Empty text="Signed in as a guest.">
            <button class="btn" onClick={() => signOut('student', '/student')}>
              Choose my name
            </button>
          </Empty>
        ) : exams.data && !later.length ? (
          <Empty text="Nothing coming up." testid="nothing-coming" />
        ) : (
          <>
            {why && later.length > 0 && <Why id="coming-why" text={why} />}
            <ul class="exam-list" data-testid="coming-up">
              {later.map((e) => (
                <li key={e.id} class="exam-row" data-testid="coming-exam">
                  <span class="exam-when">
                    <Icon name="calendar" />
                    {whenText(e.startsAt)}
                  </span>
                  <span class="exam-title">{e.title}</span>
                  <span class="muted small">{lengthText(e, student?.compensatory)}</span>
                  <button class="btn small-btn" disabled={inProgress || busy} aria-describedby={why ? 'coming-why' : undefined} onClick={() => enterRoom(e)} data-testid="enter-room">
                    Enter the exam room
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <section class="card try-card" aria-labelledby="try-h">
        <div>
          <h2 id="try-h">Try a sample exam</h2>
          {why && <Why id="try-why" text={why} />}
        </div>
        <div class="row">
          <button class="btn primary" disabled={busy || inProgress} aria-describedby={why ? 'try-why' : undefined} onClick={() => void sample(true)} data-testid="student-guide">
            Start with the guide
            <Icon name="arrow" />
          </button>
          <button class="btn" disabled={busy || inProgress} aria-describedby={why ? 'try-why' : undefined} onClick={() => void sample(false)} data-testid="student-sample">
            On my own
          </button>
        </div>
      </section>

      {done.length > 0 && (
        <section class="section" aria-labelledby="done-h">
          <h2 id="done-h">Finished</h2>
          <ul class="exam-list quiet">
            {done.map((e) => (
              <li key={e.id} class="exam-row">
                <span class="exam-when">{whenText(e.startsAt)}</span>
                <span class="exam-title">{e.title}</span>
                <span class="status ended">Ended</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <p class="small muted">
        <button class="link-btn small" onClick={() => navigate('/start')} data-testid="join-laptop">
          Start with this laptop's code
        </button>
      </p>
    </SpaceShell>
  );
}

/** Why the buttons beside it are greyed out. */
function Why({ id, text }: { id: string; text: string }) {
  return (
    <p class="small muted why-off" id={id} data-testid="why-disabled">
      {text}
    </p>
  );
}

/** A live exam: straight to the exam room's login. */
function LiveExamCard({ exam, student, disabled, why }: { exam: CentreExam; student: Student | null; disabled: boolean; why: string | null }) {
  return (
    <section class="card live-card" aria-labelledby={`live-${exam.id}`} data-testid="live-exam">
      <div class="live-head">
        <span class="status live">
          <span class="pulse" aria-hidden="true" />
          Live now
        </span>
        <h2 id={`live-${exam.id}`}>{exam.title}</h2>
        <p class="muted">{lengthText(exam, student?.compensatory)}</p>
      </div>
      <div class="row">
        <button class="btn primary big" disabled={disabled} aria-describedby={why ? `live-why-${exam.id}` : undefined} onClick={() => enterRoom(exam)} data-testid="enter-room">
          Enter the exam room
          <Icon name="arrow" />
        </button>
      </div>
      {why && <Why id={`live-why-${exam.id}`} text={why} />}
    </section>
  );
}
