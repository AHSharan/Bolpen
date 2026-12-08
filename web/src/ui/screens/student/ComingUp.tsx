import { useEffect, useRef, useState } from 'preact/hooks';
import type { CentreExam, Student } from '@shared/centre';
import { centreApi } from '../../../api';
import { extractDigits } from '../../../interpreter/numbers';
import { navigate } from '../../../router';
import { accounts, signOut } from '../../../state/account';
import { lengthText, whenText } from '../../../state/centre';
import { resetExamState } from '../../../state/exam';
import { examInProgress } from '../../../state/notebooks';
import { loadSetup } from '../../../state/setup';
import { clearSession } from '../../../trust/db';
import { useVoiceNav } from '../../../state/voice-nav';
import { beginExam, beginGuidedDemo, joinCentreExam } from '../../begin';
import { Icon } from '../../components/Icon';
import { Empty, PageHead, SpaceShell, spaceCommands } from '../../components/SpaceShell';
import { problem, useLoad } from '../../useLoad';

const noAssist = { spellcheck: false, autocomplete: 'off', autocorrect: 'off', autocapitalize: 'off' } as const;

/** The student's home: exams set for them (join a live one with the start code), and a sample exam to try. */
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
  const later = list.filter((e) => e.status === 'scheduled');
  const done = list.filter((e) => e.status === 'ended');
  const student: Student | null = record.data ?? null;

  async function sample(guided: boolean) {
    setBusy(true);
    resetExamState();
    if (guided) await beginGuidedDemo();
    else await beginExam(undefined, { demoPaper: true });
  }

  // Code said for the first live exam, by voice.
  const codeFor = useRef<(digits: string) => void>(() => {});
  useVoiceNav(
    [
      {
        say: ['join an exam', 'join the exam', 'join exam', 'start an exam'],
        hint: 'Join an exam',
        run: () => {
          if (inProgress) return void navigate('/exam');
          if (live.length) return 'Say the start code your invigilator reads out, for example "my code is 4 7 1 9 2 3".';
          navigate('/start');
        },
      },
      {
        sayWith: ['my code is', 'the code is', 'code is', 'start code', 'code'],
        hint: live.length ? 'My code is …' : undefined,
        run: (rest) => {
          if (!live.length) return 'No exam is live for you right now.';
          const digits = extractDigits(rest);
          if (digits.length !== 6) return `Heard ${digits.split('').join(' ') || 'no numbers'}. The code has six numbers. Say it again, one number at a time.`;
          codeFor.current(digits);
          return `Code ${digits.split('').join(' ')}. Starting your exam.`;
        },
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

      {live.map((e, i) => (
        <LiveExamCard
          key={e.id}
          exam={e}
          student={student}
          disabled={inProgress || busy}
          openElsewhere={inProgress}
          onClosePractice={
            openIsPractice
              ? async () => {
                  if (!confirm('Close the practice exam on this laptop? Its answers are not kept.')) return;
                  resetExamState();
                  await clearSession();
                  setInProgress(false);
                }
              : undefined
          } onCode={i === 0 ? (fn) => (codeFor.current = fn) : undefined} />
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
                <span class="status scheduled">Not started</span>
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

/** A live exam: the code the invigilator reads out, then the exam starts. */
function LiveExamCard({
  exam,
  student,
  disabled,
  openElsewhere = false,
  onClosePractice,
  onCode,
}: {
  exam: CentreExam;
  student: Student | null;
  disabled: boolean;
  openElsewhere?: boolean;
  onClosePractice?: () => Promise<void>;
  onCode?: (fn: (digits: string) => void) => void;
}) {
  const [code, setCode] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function join(digits = code) {
    if (!student || busy) return;
    if (digits.length !== 6) return setMsg('The start code has six numbers.');
    setBusy(true);
    setMsg(null);
    try {
      await joinCentreExam(exam.id, student, digits);
    } catch (e) {
      setMsg(problem(e));
      setBusy(false);
    }
  }
  onCode?.((digits) => {
    setCode(digits);
    void join(digits);
  });

  return (
    <section class="card live-card" aria-labelledby={`live-${exam.id}`} data-testid="live-exam">
      <div class="live-head">
        <span class="status live">
          <span class="pulse" aria-hidden="true" />
          Live now
        </span>
        <h2 id={`live-${exam.id}`}>{exam.title}</h2>
        <p class="muted">
          {lengthText(exam, student?.compensatory)}
          {exam.locked ? ' · lock mode' : ''}
          {exam.camera ? ' · camera on' : ''}
        </p>
      </div>
      <form
        class="join-form"
        onSubmit={(e) => {
          e.preventDefault();
          void join();
        }}
      >
        <label class="field">
          Start code from your invigilator
          <input
            type="text"
            inputMode="numeric"
            class="code-input"
            {...noAssist}
            maxLength={6}
            value={code}
            onInput={(e) => setCode(extractDigits(e.currentTarget.value).slice(0, 6))}
            data-testid="join-code"
            disabled={disabled}
          />
        </label>
        <button class="btn primary big" type="submit" disabled={disabled || busy || code.length !== 6 || !student} data-testid="join-begin">
          {busy ? 'Starting…' : 'Begin exam'}
          <Icon name="arrow" />
        </button>
      </form>
      {openElsewhere &&
        (onClosePractice ? (
          <p class="small muted row">
            A practice exam is open on this laptop.{' '}
            <button class="btn" onClick={() => void onClosePractice()} data-testid="close-practice">
              Close it
            </button>
          </p>
        ) : (
          <p class="small muted">Another exam is open on this laptop. Finish it first.</p>
        ))}
      {msg && (
        <p class="notice error" role="alert" data-testid="join-msg">
          {msg}
        </p>
      )}
    </section>
  );
}
