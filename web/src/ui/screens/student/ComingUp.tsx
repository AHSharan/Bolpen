import { useEffect, useState } from 'preact/hooks';
import type { CentreExam, Student } from '@shared/centre';
import { centreApi } from '../../../api';
import { navigate } from '../../../router';
import { accounts, signOut } from '../../../state/account';
import { lengthText, whenText } from '../../../state/centre';
import { resetExamState } from '../../../state/exam';
import { examInProgress } from '../../../state/notebooks';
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
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void examInProgress().then(setInProgress);
  }, []);

  const list = exams.data ?? [];
  const live = list.filter((e) => e.status === 'live');
  const later = list.filter((e) => e.status === 'scheduled');
  const done = list.filter((e) => e.status === 'ended');
  const student: Student | null = record.data ?? null;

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
      <PageHead title={`Hello, ${me.name.split(' ')[0]}`} sub="Your exams, and a sample exam to practise on." />

      {inProgress && (
        <div class="notice warn row" role="status" data-testid="exam-running">
          <span style={{ flex: 1 }}>
            <b>An exam is in progress on this laptop.</b> Your answers are saved.
          </span>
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
        <LiveExamCard key={e.id} exam={e} student={student} disabled={inProgress || busy} />
      ))}

      <section class="section" aria-labelledby="coming-h">
        <h2 id="coming-h">Coming up</h2>
        {!me.studentId ? (
          <Empty text="Exams are set for students on the class list. You are using Bolpen as a guest.">
            <button class="btn" onClick={() => signOut('student', '/student')}>
              Choose my name
            </button>
          </Empty>
        ) : exams.data && !later.length ? (
          <Empty text={live.length ? 'Nothing else is coming up.' : 'Nothing is coming up. Your teacher sets exams here.'} testid="nothing-coming" />
        ) : (
          <ul class="exam-list" data-testid="coming-up">
            {later.map((e) => (
              <li key={e.id} class="exam-row" data-testid="coming-exam">
                <span class="exam-when">
                  <Icon name="calendar" />
                  {whenText(e.startsAt)}
                </span>
                <span class="exam-title">{e.title}</span>
                <span class="muted small">{lengthText(e, student?.compensatory)}</span>
                <button class="btn small-btn" disabled={inProgress || busy} onClick={() => enterRoom(e)} data-testid="enter-room">
                  Enter the exam room
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section class="card try-card" aria-labelledby="try-h">
        <div>
          <h2 id="try-h">Try a sample exam</h2>
          <p class="muted">A short science and maths paper, with a guide that shows what to say. Nothing is marked.</p>
        </div>
        <div class="row">
          <button class="btn primary" disabled={busy || inProgress} onClick={() => void sample(true)} data-testid="student-guide">
            Start with the guide
            <Icon name="arrow" />
          </button>
          <button class="btn" disabled={busy || inProgress} onClick={() => void sample(false)} data-testid="student-sample">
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
        Has the invigilator set up this laptop for you?{' '}
        <button class="link-btn small" onClick={() => navigate('/start')} data-testid="join-laptop">
          Start with this laptop's code
        </button>
      </p>
    </SpaceShell>
  );
}

/** A live exam: straight to the exam room's login. */
function LiveExamCard({ exam, student, disabled }: { exam: CentreExam; student: Student | null; disabled: boolean }) {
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
        <button class="btn primary big" disabled={disabled} onClick={() => enterRoom(exam)} data-testid="enter-room">
          Enter the exam room
          <Icon name="arrow" />
        </button>
      </div>
      {disabled && <p class="small muted">Another exam is open on this computer. Finish it first.</p>}
    </section>
  );
}
