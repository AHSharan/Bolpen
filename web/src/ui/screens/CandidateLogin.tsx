import { useEffect, useRef, useState } from 'preact/hooks';
import { centreApi } from '../../api';
import { navigate } from '../../router';
import { accounts } from '../../state/account';
import { dobText, lengthText, whenText } from '../../state/centre';
import { examInProgress } from '../../state/notebooks';
import { serverConfig } from '../../state/setup';
import { loginToCentreExam } from '../begin';
import { problem, useLoad } from '../useLoad';
import '../exam/cbt.css';

const noAssist = { spellcheck: false, autocomplete: 'off', autocorrect: 'off', autocapitalize: 'off' } as const;

/**
 * The candidate login on a centre computer, like a test centre's: roll number and date of birth.
 * After it the computer is locked in the waiting room until the invigilator starts the exam (or,
 * once the exam has started, goes straight into it).
 */
export function CandidateLogin({ id }: { id: string }) {
  const exam = useLoad(() => centreApi.exam(id), [id]);
  const students = useLoad(() => (serverConfig.value.demoMode ? centreApi.students() : Promise.resolve([])), [id]);
  const [roll, setRoll] = useState('');
  const [dob, setDob] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [inProgress, setInProgress] = useState(false);
  const first = useRef<HTMLInputElement>(null);
  const e = exam.data;

  useEffect(() => {
    void examInProgress().then(setInProgress);
  }, []);
  useEffect(() => first.current?.focus(), [e?.id]);

  // In the demo: the details of the student signed in here, or of the first student on the exam.
  const mine = accounts.value.student?.studentId;
  const demo = e && students.data ? (students.data.find((s) => s.id === mine && e.studentIds.includes(s.id)) ?? students.data.find((s) => e.studentIds.includes(s.id))) : null;

  async function login(ev: Event) {
    ev.preventDefault();
    if (busy || !roll.trim()) return;
    setBusy(true);
    setMsg(null);
    try {
      await loginToCentreExam(id, roll, dob);
    } catch (err) {
      setMsg(problem(err));
      setBusy(false);
    }
  }

  return (
    <div class="cbt">
      <header class="cbt-bar">
        <span class="cbt-centre">{serverConfig.value.centreName}</span>
        <span class="cbt-title">{e?.title ?? ''}</span>
      </header>
      <main class="cbt-login" id="main">
        <form class="cbt-login-card" onSubmit={login} data-testid="candidate-login">
          <div>
            <span class="eyebrow">Candidate login</span>
            <h1 style={{ marginTop: '6px' }} data-testid="login-exam">
              {e?.title ?? (exam.error ? 'Exam not found' : '…')}
            </h1>
            {e && (
              <p class="small muted" style={{ margin: '4px 0 0' }}>
                {whenText(e.startsAt)} · {lengthText(e)}
              </p>
            )}
          </div>
          {exam.error && !e && (
            <p class="notice error" role="alert">
              {exam.error}
            </p>
          )}
          {e?.status === 'ended' ? (
            <p class="notice" role="status">
              This exam has ended.
            </p>
          ) : inProgress ? (
            <>
              <p class="notice warn" role="status">
                An exam is in progress on this computer.
              </p>
              <button class="btn primary big" type="button" onClick={() => navigate('/exam')} data-testid="login-continue">
                Continue the exam
              </button>
            </>
          ) : (
            <>
              <label class="field">
                Roll number
                <input ref={first} type="text" {...noAssist} value={roll} onInput={(x) => setRoll(x.currentTarget.value)} data-testid="login-roll" />
              </label>
              <label class="field">
                Date of birth
                <input type="date" value={dob} max={new Date().toISOString().slice(0, 10)} onInput={(x) => setDob(x.currentTarget.value)} data-testid="login-dob" />
              </label>
              {msg && (
                <p class="notice error" role="alert" data-testid="login-msg">
                  {msg}
                </p>
              )}
              <button class="btn primary big" type="submit" disabled={busy || !e || !roll.trim()} data-testid="login-submit">
                {busy ? 'Signing in…' : 'Sign in'}
              </button>
              {demo && (
                <p class="cbt-demo" data-testid="login-demo">
                  Demo: roll number <strong class="mono">{demo.roll}</strong>
                  {demo.dob ? (
                    <>
                      , date of birth <strong>{dobText(demo.dob)}</strong>
                    </>
                  ) : null}
                  .{' '}
                  <button
                    class="link-btn small"
                    type="button"
                    onClick={() => {
                      setRoll(demo.roll);
                      setDob(demo.dob ?? '');
                    }}
                    data-testid="login-demo-fill"
                  >
                    Fill in
                  </button>
                </p>
              )}
            </>
          )}
          <button class="link-btn small" type="button" onClick={() => navigate(accounts.value.student ? '/student' : '/')} style={{ alignSelf: 'flex-start' }}>
            ← Back
          </button>
        </form>
      </main>
    </div>
  );
}
