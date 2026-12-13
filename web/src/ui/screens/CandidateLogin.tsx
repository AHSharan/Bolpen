import { useEffect, useRef, useState } from 'preact/hooks';
import { centreApi } from '../../api';
import { navigate } from '../../router';
import { accounts } from '../../state/account';
import { dobSlashes, lengthText, typedDob, whenSlashes } from '../../state/centre';
import { compensatoryMinutes } from '../../state/setup';
import { engine } from '../../state/exam';
import { serverConfig } from '../../state/setup';
import { spokenDate, spokenRoll } from '../../state/voice-match';
import { useVoiceNav } from '../../state/voice-nav';
import { loginToCentreExam } from '../begin';
import { OpenExamNotice, openExamCommands, useOpenExam } from '../components/OpenExamNotice';
import { VoiceBar } from '../components/VoiceBar';
import { problem, useLoad } from '../useLoad';
import { stringsFor, titleLang, whenIn } from '../i18n';
import { SpokenSignIn, useSeat } from '../../signin/SpokenSignIn';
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
  // The student signed in here needs to give only their date of birth.
  const [roll, setRoll] = useState(accounts.value.student?.roll ?? '');
  const [dob, setDob] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { open, leave } = useOpenExam(id);
  const first = useRef<HTMLInputElement>(null);
  const second = useRef<HTMLInputElement>(null);
  const e = exam.data;
  // Only the exam's title is known before login: a title in Hindi (or named "हिंदी · …") makes the
  // page Hindi, and so on. English titles keep the English page.
  const lang = titleLang(e?.title);
  const tr = stringsFor(lang);

  useEffect(() => (roll ? second : first).current?.focus(), [e?.id]);

  // The invigilator's board can give this computer its candidate: then only the date of birth is asked.
  const asking = !!e && e.status !== 'ended' && open === null;
  const seat = useSeat(id, asking);
  const seated = useRef('');
  useEffect(() => {
    if (seat.student) {
      setRoll(seat.student.roll);
      second.current?.focus();
    } else if (seated.current) setRoll('');
    seated.current = seat.student?.roll ?? '';
    setDob('');
  }, [seat.student?.roll]);

  // In the demo: the details of whoever the board put here, of the student signed in here, or of the
  // first student on the exam.
  const mine = accounts.value.student?.studentId;
  const demo =
    e && students.data
      ? (students.data.find((s) => s.roll === seat.student?.roll) ?? students.data.find((s) => s.id === mine && e.studentIds.includes(s.id)) ?? students.data.find((s) => e.studentIds.includes(s.id)))
      : null;

  async function login(r = roll, d = dob): Promise<string | void> {
    if (busy || !r.trim()) return;
    setBusy(true);
    setMsg(null);
    try {
      await loginToCentreExam(id, r, d);
    } catch (err) {
      setMsg(problem(err));
      setBusy(false);
      return problem(err);
    }
  }

  // The same by voice: "my roll number is …", "my date of birth is …", "sign in".
  const said = useRef({ roll, dob });
  said.current = { roll, dob };
  useVoiceNav(
    [
      ...openExamCommands(open, leave),
      {
        sayWith: ['my roll number is', 'roll number is', 'my roll number', 'roll number', 'my roll is', 'roll'],
        hint: 'My roll number is …',
        run: (rest) => {
          const r = spokenRoll(rest);
          if (!r) return 'Say "my roll number is" and then the number.';
          setRoll(r);
          said.current.roll = r;
          return `Roll number ${r.split('').join(' ')}. Now say your date of birth.`;
        },
      },
      {
        sayWith: ['my date of birth is', 'date of birth is', 'my date of birth', 'date of birth', 'i was born on', 'born on'],
        hint: 'My date of birth is …',
        run: (rest) => {
          const d = spokenDate(rest);
          if (!d) return 'Say the date like "14 March 2010".';
          const shown = dobSlashes(d);
          setDob(shown);
          said.current.dob = shown;
          return `Date of birth ${shown}. Say "sign in".`;
        },
      },
      {
        say: ['sign in', 'sign me in', 'log in', 'login', 'enter'],
        hint: 'Sign in',
        run: async () => {
          if (!said.current.roll) return 'First say your roll number.';
          return (await login(said.current.roll, said.current.dob)) ?? undefined;
        },
      },
    ],
    [id, busy, open],
  );

  return (
    <div class="cbt" lang={lang === 'en' ? undefined : lang}>
      <header class="cbt-bar">
        <span class="cbt-centre">{serverConfig.value.centreName}</span>
        <span class="cbt-title">{e?.title ?? ''}</span>
        {asking && (
          <span class="seat-name">
            {tr.thisComputer}: <b class="mono" data-testid="seat-name">{seat.computer}</b>
          </span>
        )}
      </header>
      <main class="cbt-login" id="main">
        <form
          class="cbt-login-card"
          onSubmit={(ev) => {
            ev.preventDefault();
            void login();
          }}
          data-testid="candidate-login"
        >
          <div>
            <h1 style={{ marginTop: 0 }} data-testid="login-exam">
              {e?.title ?? (exam.error ? tr.examNotFound : '…')}
            </h1>
            {e && (
              <p class="small muted" style={{ margin: '4px 0 0' }}>
                {lang === 'en' ? `${whenSlashes(e.startsAt)} · ${lengthText(e)}` : `${whenIn(lang, e.startsAt)} · ${tr.examLength(e.durationMin, e.compensatory ? compensatoryMinutes(e.durationMin, true) : 0)}`}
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
              {tr.examEnded}
            </p>
          ) : open && (!open.mine || open.canLeave) ? (
            <OpenExamNotice open={open} leave={leave} continueId="login-continue" />
          ) : open ? (
            <>
              <p class="notice warn" role="status">
                {tr.examInProgress}{' '}
                <strong data-testid="login-open-name">
                  {open.name} ({open.roll})
                </strong>
              </p>
              <button class="btn primary big" type="button" onClick={() => navigate('/exam')} data-testid="login-continue">
                {tr.continueTheExam}
              </button>
            </>
          ) : (
            <>
              {seat.student && (
                <p class="seat-for" data-testid="seat-for">
                  <b>{seat.student.name}</b> <span class="mono">{seat.student.roll}</span>
                </p>
              )}
              <SpokenSignIn
                lang={lang}
                roll={roll}
                seat={seat.student}
                fill={(f) => {
                  if (f.roll !== undefined) setRoll(f.roll);
                  if (f.dob !== undefined) setDob(f.dob);
                }}
                submit={login}
              />
              <p class="signin-or">{tr.orType}</p>
              {/* The board gave this computer its candidate: their roll number is known. */}
              <label class="field" hidden={!!seat.student}>
                {tr.rollNumber}
                <input ref={first} type="text" {...noAssist} value={roll} onInput={(x) => setRoll(x.currentTarget.value)} data-testid="login-roll" />
              </label>
              <label class="field">
                {tr.dateOfBirth}
                {/* Not the browser's date box: that one is month first on a computer set to US English. */}
                <input
                  ref={second}
                  type="text"
                  inputMode="numeric"
                  {...noAssist}
                  placeholder="dd/mm/yyyy"
                  maxLength={10}
                  value={dob}
                  onInput={(x) => {
                    const next = typedDob(x.currentTarget.value, dob);
                    x.currentTarget.value = next;
                    setDob(next);
                  }}
                  aria-describedby="dob-form"
                  data-testid="login-dob"
                />
                <span class="small muted" id="dob-form">
                  dd/mm/yyyy
                </span>
              </label>
              {msg && (
                <p class="notice error" role="alert" data-testid="login-msg">
                  {msg}
                </p>
              )}
              <button class="btn primary big" type="submit" disabled={busy || !e || !roll.trim()} data-testid="login-submit">
                {busy ? tr.signingIn : tr.signIn}
              </button>
              {demo && (
                <p class="cbt-demo" data-testid="login-demo">
                  <span>
                    {tr.demo} <strong class="mono">{demo.roll}</strong>
                    {demo.dob ? (
                      <>
                        {' · '}
                        <strong>{dobSlashes(demo.dob)}</strong>
                      </>
                    ) : null}
                  </span>
                  <button
                    class="link-btn small"
                    type="button"
                    onClick={() => {
                      setRoll(demo.roll);
                      setDob(demo.dob ? dobSlashes(demo.dob) : '');
                    }}
                    data-testid="login-demo-fill"
                  >
                    {tr.fillIn}
                  </button>
                </p>
              )}
            </>
          )}
          <button class="link-btn small" type="button" onClick={() => navigate(accounts.value.student ? '/student' : '/')} style={{ alignSelf: 'flex-start' }}>
            {tr.back}
          </button>
        </form>
      </main>
      {engine.state.value !== 'off' && (
        <>
          <div class="voicebar-spacer" aria-hidden="true" />
          <VoiceBar />
        </>
      )}
    </div>
  );
}
