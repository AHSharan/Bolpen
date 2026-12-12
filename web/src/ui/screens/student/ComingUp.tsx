import { useState } from 'preact/hooks';
import type { CentreExam, Student } from '@shared/centre';
import { api, centreApi, type SheetSummary } from '../../../api';
import { navigate } from '../../../router';
import { accounts, signOut } from '../../../state/account';
import { comingUp, lengthText, whenSlashes } from '../../../state/centre';
import { resetExamState } from '../../../state/exam';
import { findByName, useVoiceNav } from '../../../state/voice-nav';
import { beginExam, beginGuidedDemo, loginToCentreExam } from '../../begin';
import { Icon } from '../../components/Icon';
import { OpenExamNotice, openExamCommands, useOpenExam } from '../../components/OpenExamNotice';
import { Empty, PageHead, SpaceShell, spaceCommands } from '../../components/SpaceShell';
import { useLoad } from '../../useLoad';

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
  const live = list.filter((e) => e.status === 'live');
  const later = comingUp(list);
  // Each finished exam with the answer sheet the student submitted in it, if any.
  const done = list.filter((e) => e.status === 'ended').map((exam) => ({ exam, title: exam.title, sheet: sheets.data?.find((s) => s.examId === exam.id) }));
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

  const next = live[0] ?? later[0];
  useVoiceNav(
    [
      {
        say: ['join an exam', 'join the exam', 'join exam', 'start an exam'],
        hint: 'Join an exam',
        run: () => {
          if (open) return open.mine ? void navigate('/exam') : `${open.heading} Say "leave the exam" first.`;
          if (live.length) return void enterRoom(live[0]);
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

      {live.map((e) => (
        <LiveExamCard key={e.id} exam={e} enter={() => void enterRoom(e)} student={student} disabled={inProgress || busy} why={why} />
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
                    {whenSlashes(e.startsAt)}
                  </span>
                  <span class="exam-title">{e.title}</span>
                  <span class="muted small">{lengthText(e, student?.compensatory)}</span>
                  <button class="btn small-btn" disabled={inProgress || busy} aria-describedby={why ? 'coming-why' : undefined} onClick={() => void enterRoom(e)} data-testid="enter-room">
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
            {done.map(({ exam: e, sheet }) => (
              <li key={e.id} class="exam-row" data-testid="finished-exam">
                <span class="exam-when">{whenSlashes(e.startsAt)}</span>
                <span class="exam-title">{e.title}</span>
                {sheet ? (
                  <button class="btn small-btn" onClick={() => navigate(`/sheet/${sheet.id}`)} aria-label={`Open my sheet for ${e.title}`} data-testid="finished-sheet">
                    Open my sheet
                  </button>
                ) : (
                  <span class="status ended">Ended</span>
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

/** A live exam: straight into it. */
function LiveExamCard({ exam, enter, student, disabled, why }: { exam: CentreExam; enter: () => void; student: Student | null; disabled: boolean; why: string | null }) {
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
        <button class="btn primary big" disabled={disabled} aria-describedby={why ? `live-why-${exam.id}` : undefined} onClick={enter} data-testid="enter-room">
          Enter the exam room
          <Icon name="arrow" />
        </button>
      </div>
      {why && <Why id={`live-why-${exam.id}`} text={why} />}
    </section>
  );
}
