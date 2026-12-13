import { useState } from 'preact/hooks';
import type { CentreExam, Student } from '@shared/centre';
import { api, centreApi, type SheetSummary } from '../../../api';
import { navigate } from '../../../router';
import { accounts, signOut } from '../../../state/account';
import { lengthText, studentExams, whenSlashes } from '../../../state/centre';
import { resetExamState } from '../../../state/exam';
import { findByName, useVoiceNav } from '../../../state/voice-nav';
import { beginExam, beginGuidedDemo, loginToCentreExam } from '../../begin';
import { OpenExamNotice, openExamCommands, useOpenExam } from '../../components/OpenExamNotice';
import { Empty, PageHead, SpaceShell, spaceCommands } from '../../components/SpaceShell';
import { titleLang } from '../../i18n';
import { useLoad } from '../../useLoad';
import './exams.css';

/** The student's home: exams set for them (each one opens its waiting room, or the exam once it has started), and a sample exam to try. */
export function ComingUp() {
  const me = accounts.value.student!;
  const exams = useLoad(() => (me.studentId ? centreApi.exams(me.studentId) : Promise.resolve([] as CentreExam[])), [me.studentId], 5000);
  const record = useLoad(() => (me.studentId ? centreApi.students().then((all) => all.find((s) => s.id === me.studentId) ?? null) : Promise.resolve(null)), [me.studentId]);
  const sheets = useLoad(() => (me.roll ? api.sheets(me.roll) : Promise.resolve([] as SheetSummary[])), [me.roll]);
  const { open, leave } = useOpenExam();
  const inProgress = !!open;
  const [busy, setBusy] = useState(false);

  const list = exams.data ?? [];
  const { next, later, finished: done } = studentExams(list, sheets.data ?? []);
  const opened = done.filter((d) => d.sheet);
  const student: Student | null = record.data ?? null;
  // Why the buttons are greyed out, said beside them: only one exam can be open on a computer.
  const why = open ? (open.canLeave ? 'Leave the open exam first.' : 'Finish your open exam first.') : null;

  async function sample(guided: boolean) {
    setBusy(true);
    resetExamState();
    if (guided) await beginGuidedDemo();
    else await beginExam(undefined, { demoPaper: true });
  }

  // The student is already signed in here, so the class list's details log them in: they are not
  // asked twice. If that fails, the exam room asks, and says what is wrong.
  async function enterRoom(e: CentreExam) {
    if (busy) return;
    setBusy(true);
    try {
      const who = student ?? (await centreApi.students()).find((s) => s.id === me.studentId);
      if (!who) throw new Error('not on the class list');
      await loginToCentreExam(e.id, who.roll, who.dob ?? '');
    } catch {
      setBusy(false);
      navigate(`/exam-room/${encodeURIComponent(e.id)}`);
    }
  }

  useVoiceNav(
    [
      {
        say: ['join an exam', 'join the exam', 'join exam', 'start an exam'],
        hint: 'Join an exam',
        run: () => {
          if (open) return open.mine ? void navigate('/exam') : `${open.heading} Say "leave the exam" first.`;
          if (next?.status === 'live') return void enterRoom(next);
          navigate('/start');
        },
      },
      {
        say: ['enter the exam room', 'enter exam room', 'go to the exam room', 'exam room'],
        hint: next ? 'Enter the exam room' : undefined,
        run: () => why ?? (next ? void enterRoom(next) : 'No exam is set for you right now.'),
      },
      ...openExamCommands(open, leave),
      ...(opened.length
        ? [
            {
              sayWith: ['open my sheet for', 'open the sheet for', 'open my answer sheet for', 'open'],
              hint: 'Open my sheet for …',
              run: (rest: string) => {
                const f = findByName(opened, (d) => d.title, rest);
                if (f.item) return void navigate(`/sheet/${f.item.sheet!.id}`);
                return f.many ? `Which one: ${f.many.map((d) => `"${d.title}"`).join(' or ')}? Say the full name.` : `There is no answer sheet for "${rest}".`;
              },
            },
          ]
        : []),
      { say: ['try a sample exam', 'sample exam', 'try it now', 'guided demo', 'take the tour'], hint: 'Try a sample exam', run: () => why ?? void sample(true) },
      { say: ['sample exam on my own', 'try the sample exam on my own'], run: () => why ?? void sample(false) },
      ...spaceCommands('student'),
    ],
    [list, open, sheets.data],
  );

  return (
    <SpaceShell role="student">
      <PageHead title={`Hello, ${me.name.split(' ')[0]}`} />

      {open && <OpenExamNotice open={open} leave={leave} />}

      {exams.error && (
        <p class="notice error" role="alert">
          {exams.error}
        </p>
      )}

      <section class="next-exam" aria-labelledby="next-h">
        <h2 id="next-h">Next exam</h2>
        {!me.studentId ? (
          <Empty text="Signed in as a guest.">
            <button class="btn" onClick={() => signOut('student', '/student')}>
              Choose my name
            </button>
          </Empty>
        ) : next ? (
          <div class={`next-card${next.status === 'live' ? ' live' : ''}`} data-testid={next.status === 'live' ? 'live-exam' : 'coming-exam'}>
            <p class="next-title" lang={titleLang(next.title)}>
              {next.title}
            </p>
            <p class="next-facts">
              {next.status === 'live' ? <b>Started</b> : whenSlashes(next.startsAt)} · {lengthText(next, student?.compensatory)}
            </p>
            <button class="btn primary big" disabled={inProgress || busy} aria-describedby={why ? 'next-why' : 'next-note'} onClick={() => void enterRoom(next)} data-testid="enter-room">
              Enter the exam room
            </button>
            <p class="small muted" id="next-note">
              {next.status === 'live' ? 'The exam has started: you go straight in, with the time that is left.' : 'You go straight to the waiting room. The exam opens when the invigilator starts it.'}
            </p>
            {why && <Why id="next-why" text={why} />}
          </div>
        ) : (
          exams.data && <Empty text="No exam is set for you right now." testid="nothing-coming" />
        )}
      </section>

      {later.length > 0 && (
        <section class="section" aria-labelledby="coming-h">
          <h2 id="coming-h">Later</h2>
          {why && <Why id="coming-why" text={why} />}
          <ul class="exam-lines" data-testid="coming-up">
            {later.map((e) => (
              <li key={e.id} data-testid="coming-exam">
                <span class="exam-lines-when">{e.status === 'live' ? 'Started' : whenSlashes(e.startsAt)}</span>
                <span class="exam-lines-title" lang={titleLang(e.title)}>
                  {e.title}
                </span>
                <span class="muted small">{lengthText(e, student?.compensatory)}</span>
                <button class="link-btn" disabled={inProgress || busy} aria-describedby={why ? 'coming-why' : undefined} aria-label={`Enter the exam room for ${e.title}`} onClick={() => void enterRoom(e)} data-testid="enter-room">
                  Enter the exam room
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section class="try-line" aria-labelledby="try-h">
        <div>
          <h2 id="try-h">Try a sample exam</h2>
          {why && <Why id="try-why" text={why} />}
        </div>
        <div class="row">
          <button class="btn" disabled={busy || inProgress} aria-describedby={why ? 'try-why' : undefined} onClick={() => void sample(true)} data-testid="student-guide">
            Start with the guide
          </button>
          <button class="btn" disabled={busy || inProgress} aria-describedby={why ? 'try-why' : undefined} onClick={() => void sample(false)} data-testid="student-sample">
            On my own
          </button>
          <button class="btn" onClick={() => navigate('/calibrate')} data-testid="student-tune">
            Tune to my voice
          </button>
        </div>
      </section>

      {done.length > 0 && (
        <section class="section" aria-labelledby="done-h">
          <h2 id="done-h">Finished</h2>
          <ul class="exam-lines" data-testid="finished">
            {done.map(({ exam: e, sheet }) => (
              <li key={e.id} data-testid="finished-exam">
                <span class="exam-lines-when">{whenSlashes(e.startsAt)}</span>
                <span class="exam-lines-title" lang={titleLang(e.title)}>
                  {e.title}
                </span>
                <span class={sheet ? 'handed-in' : 'missed'} data-testid="finished-how">
                  {sheet ? 'Handed in' : 'Missed'}
                </span>
                {sheet ? (
                  <button class="link-btn" onClick={() => navigate(`/sheet/${sheet.id}`)} aria-label={`Open my sheet for ${e.title}`} data-testid="finished-sheet">
                    Open my sheet
                  </button>
                ) : (
                  <span />
                )}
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
