import { useEffect, useState } from 'preact/hooks';
import { paperTitleLang } from '../i18n';
import type { QuestionMode } from '@shared/paper';
import { centreApi } from '../../api';
import { parsePaper } from '../../paper/parse';
import { navigate } from '../../router';
import { examLabel, isToday, timeText } from '../../state/centre';
import { hasRecognition, UNSUPPORTED_MESSAGE } from '../../speech/support';
import { resetExamState } from '../../state/exam';
import { ensureDemoSetup, loadSetup, serverConfig } from '../../state/setup';
import { clearSession } from '../../trust/db';
import { beginExam, beginFinishedDemo, beginGuidedDemo } from '../begin';
import { preloadExam } from './lazy';
import { AppHeader } from '../components/AppHeader';
import { Icon } from '../components/Icon';
import { continueLabel, LeaveButton, OpenExamNotice, openExamCommands, useOpenExam } from '../components/OpenExamNotice';
import { ScreenVoice } from '../components/ScreenVoice';
import { useLoad } from '../useLoad';
import './home.css';
import { InkDemo } from '../home/InkDemo';
import type { NavCommand } from '../../state/voice-nav';

// The front page: what Bolpen is, who you are, the demo exam room (in the demo), and what a
// student says beside what Bolpen writes. Colours come only from the theme's variables (home.css).

const WAYS: { role: 'student' | 'teacher' | 'invigilator'; title: string; text: string; testid: string }[] = [
  { role: 'student', title: 'Student', text: 'Take exams and practise, by voice', testid: 'role-student' },
  { role: 'teacher', title: 'Teacher', text: 'Make papers, manage students, set exams', testid: 'role-teacher' },
  { role: 'invigilator', title: 'Invigilator', text: 'Runs the exam room', testid: 'role-invigilator' },
];

const SAY: { kind: string; said: string; wrote: string; math?: boolean }[] = [
  { kind: 'Text', said: 'the sky is blue because of Rayleigh scattering full stop', wrote: 'The sky is blue because of Rayleigh scattering.' },
  { kind: 'Science', said: 'I is proportional to 1 over lambda to the power 4', wrote: 'I ∝ 1/λ⁴', math: true },
  { kind: 'Maths', said: 'x square plus 2x minus 15 equals 0', wrote: 'x² + 2x − 15 = 0', math: true },
  { kind: 'Maths', said: 'bracket x plus 5 close bracket bracket x minus 3 bracket equals 0', wrote: '(x + 5)(x − 3) = 0', math: true },
  { kind: 'Hindi', said: 'x वर्ग प्लस 2 x बराबर 0', wrote: 'x² + 2x = 0', math: true },
  { kind: 'Diagram', said: 'resistor at E8 … label all parts', wrote: 'A circuit on a grid, every part labelled' },
  { kind: 'Editing', said: 'replace longer with shorter', wrote: 'Only that word changes' },
  { kind: 'Integrity', said: 'write the answer for me', wrote: 'Refused, said aloud, and recorded on the sheet' },
];

export function Home() {
  const { open, leave } = useOpenExam();
  // The student's own exam is continued; a real exam, or another student's, is left or finished
  // before a sample starts in its place.
  const mine = !!open?.mine;
  const blocked = !!open && (!open.mine || !open.practice);
  const [busy, setBusy] = useState(false);
  const demo = serverConfig.value.demoMode;

  useEffect(() => {
    preloadExam();
    ensureDemoSetup();
  }, [demo]);

  const why = () => (open?.canLeave ? 'Leave the open exam first.' : 'Finish your open exam first.');

  async function guided() {
    if (blocked) return why();
    setBusy(true);
    resetExamState();
    await beginGuidedDemo();
  }

  async function own() {
    if (mine) return void navigate('/exam');
    if (blocked) return why();
    if (!demo) return void navigate('/start');
    setBusy(true);
    // An exam joined from the centre is not the sample: the sample paper is used instead.
    await beginExam(undefined, { demoPaper: !!loadSetup()?.centre });
  }

  async function finished() {
    if (blocked) return why();
    setBusy(true);
    resetExamState();
    await beginFinishedDemo();
  }

  // The same words as the buttons, so the front page works by voice too (after "go home" or Back).
  const voice: NavCommand[] = [
    { say: ['student', "i'm a student", 'i am a student', 'student space'], hint: 'Student', run: () => navigate('/student') },
    { say: ['teacher', "i'm a teacher", 'i am a teacher', 'teacher space'], hint: 'Teacher', run: () => navigate('/teacher') },
    {
      say: ['invigilator', "i'm the invigilator", 'i am the invigilator', 'administrator', 'exam room'],
      hint: 'Invigilator',
      run: () => navigate('/invigilator'),
    },
    ...openExamCommands(open, leave),
    ...(demo
      ? [
          {
            say: ['try it now', 'try it', 'guided demo', 'guided tour', 'start the guided demo', 'show me how it works', 'take the tour'],
            hint: 'Guided tour',
            run: guided,
          },
          { say: ['try the sample exam', 'try the sample exam on my own', 'sample exam', 'try the sample exam on your own'], run: own },
          { say: ['see a finished answer sheet', 'finished answer sheet', 'show a finished answer sheet'], run: finished },
        ]
      : [
          {
            say: ['start your exam', 'start my exam', 'start the exam', 'join an exam', 'i have a start code'],
            hint: 'I have a start code',
            run: own,
          },
        ]),
    { say: ['check a sheet', 'check an answer sheet', 'check a answer sheet', 'verify a sheet'], hint: 'Check a sheet', run: () => navigate('/verify') },
    { say: ['accuracy', 'show accuracy', 'accuracy check', 'how accurate is it'], run: () => navigate('/accuracy') },
  ];

  return (
    <main class="screen home lp">
      <AppHeader />
      <div class="lp-hero-band">
        <section class="lp-hero" aria-labelledby="front-h">
          <div class="lp-hero-text">
            <p class="lp-eyebrow">Q1 · voice scribe for exams</p>
            <h1 id="front-h">
              Writes exactly what you say. <span class="lp-mark">Nothing more.</span>
            </h1>
            <p class="lp-lede">
              For students who cannot hold a pen. Words, maths and diagrams go on the sheet exactly as said, signed, and playable in the student's own voice.
            </p>
            <p class="lp-say">
              <Icon name="mic" />
              <span>
                Say or tap. Try {mine && <strong>"continue my exam"</strong>}
                {mine && ', '}
                <strong>"student"</strong> or <strong>{demo ? '"guided tour"' : '"teacher"'}</strong>.
              </span>
            </p>
          </div>
          {/* With no exam open here: one live example of a spoken phrase being written. */}
          {!open && <InkDemo />}
          {/* Only while an exam is open on this laptop: the card holds just that, nothing else. */}
          {open?.mine && (
            <div class="lp-hero-card lp-continue" role="status">
              <p class="lp-label">Open on this laptop</p>
              <p class="lp-continue-title">{open.title}</p>
              <p class="small lp-continue-why">{open.reason}</p>
              <div class="lp-continue-actions">
                <button class="btn primary" onClick={() => navigate('/exam')} data-testid="continue-front">
                  {continueLabel(open)} <Icon name="arrow" />
                </button>
                {open.canLeave && <LeaveButton open={open} leave={leave} />}
              </div>
            </div>
          )}
          {/* Another student's exam: whose it is, and leaving it. Never a way into it. */}
          {open && !open.mine && (
            <div class="lp-hero-side">
              <OpenExamNotice open={open} leave={leave} />
            </div>
          )}
        </section>
      </div>

      <div class="lp-body">
        <section class="lp-section" aria-labelledby="who">
          <div class="lp-section-head">
            <h2 id="who">Who are you?</h2>
            <p class="lp-label">Say your role or tap a card</p>
          </div>
          <nav class="lp-roles" aria-label="Who are you?">
            {WAYS.map((w) => (
              <button
                key={w.role}
                class={`lp-role accent-${w.role}`}
                onClick={() => navigate(`/${w.role}`)}
                data-testid={w.testid}
              >
                <span class="lp-role-top">
                  <Icon name={ROLE_ICON[w.role]} size={28} />
                  <span class="lp-chip">say "{w.role}"</span>
                </span>
                <span class="lp-role-text">
                  <span class="lp-role-title">
                    {w.title} <Icon name="arrow" />
                  </span>
                  <span class="lp-role-sub">{w.text}</span>
                </span>
              </button>
            ))}
          </nav>
          {demo ? (
            <p class="lp-try">
              <span class="muted">New here?</span>{' '}
              <button class="link-btn strong" onClick={guided} disabled={busy || blocked} aria-describedby={blocked ? 'front-why' : undefined} data-testid="start-guide">
                Take the 5-minute guided tour
              </button>
              <span class="muted" aria-hidden="true">
                {' '}
                ·{' '}
              </span>
              <button class="link-btn" onClick={own} disabled={busy || (blocked && !mine)} data-testid="try-demo">
                {mine ? 'Continue your exam' : 'Try the sample exam'}
              </button>
              <span class="muted" aria-hidden="true">
                {' '}
                ·{' '}
              </span>
              <button
                class="link-btn"
                disabled={busy || blocked}
                aria-describedby={blocked ? 'front-why' : undefined}
                data-testid="see-finished"
                title="The whole paper fills itself in, in about 20 seconds"
                onClick={finished}
              >
                See a finished answer sheet
              </button>
              {blocked && (
                <span class="small muted" id="front-why" data-testid="why-disabled">
                  {' '}
                  {why()}
                </span>
              )}
            </p>
          ) : (
            <p class="lp-try">
              <button class="link-btn strong" onClick={own} disabled={busy || (blocked && !mine)} data-testid="try-demo">
                {mine ? 'Continue your exam' : 'I have a start code'}
              </button>
            </p>
          )}
          {!hasRecognition && (
            <p class="notice warn" role="status">
              {UNSUPPORTED_MESSAGE}
            </p>
          )}
        </section>

        {demo && <DemoRoom />}

        <section class="lp-section" aria-labelledby="say-h">
          <div class="lp-section-head">
            <h2 id="say-h">What a student says, and what Bolpen writes</h2>
            <p class="lp-label">Fixed rules, no AI, the same for every student</p>
          </div>
          <div class="lp-say-grid">
            {SAY.map((s) => (
              <SayCard s={s} key={s.said} />
            ))}
          </div>
        </section>
      </div>

      <footer class="lp-foot no-print">
        <div class="lp-foot-cols">
          <div class="lp-foot-about">
            <p class="lp-foot-name">Bolpen</p>
            <p>A voice scribe for exams. Writes and draws exactly what the student says, and proves it with a signed sheet.</p>
            <p class="lp-foot-mark">No AI writes anything.</p>
          </div>
          <nav aria-label="Try it">
            <p class="lp-label">Try it</p>
            {demo && (
              <button class="link-btn" onClick={guided} disabled={busy || blocked}>
                Guided tour
              </button>
            )}
            {demo && (
              <button class="link-btn" onClick={own} disabled={busy || (blocked && !mine)}>
                Sample exam
              </button>
            )}
            {demo && (
              <button class="link-btn" onClick={finished} disabled={busy || blocked}>
                A finished answer sheet
              </button>
            )}
            <button class="link-btn" onClick={() => navigate('/accuracy')} data-testid="choice-accuracy">
              Accuracy test
            </button>
          </nav>
          <nav aria-label="Exam centres">
            <p class="lp-label">Exam centres</p>
            <button class="link-btn" onClick={() => navigate('/start')} data-testid="choice-student">
              I have a start code
            </button>
            <button class="link-btn" onClick={() => navigate('/setup')} data-testid="choice-setup">
              Set up one laptop
            </button>
            <button class="link-btn" onClick={() => navigate('/verify')} data-testid="choice-verify">
              Verify an answer sheet
            </button>
          </nav>
          <nav aria-label="Project">
            <p class="lp-label">Project</p>
            <a class="link-btn" href="https://github.com/AHSharan/Bolpen" target="_blank" rel="noopener noreferrer">
              Source on GitHub
            </a>
          </nav>
        </div>
        <p class="lp-foot-line">
          <span>Built for India Runs on Voice (Scaler × Wispr Flow) · Inclusive education</span>
          <span>{demo ? 'Demo mode: sample centre and demo key. ' : ''}Chrome or Edge on a computer, or Chrome on Android.</span>
        </p>
      </footer>
      <ScreenVoice commands={voice} path="/" />
    </main>
  );
}

const ROLE_ICON = { student: 'pencil', teacher: 'book', invigilator: 'shield' } as const;

type Say = (typeof SAY)[number];

function SayCard({ s }: { s: Say }) {
  return (
    <div class="lp-say-card">
      <span class="lp-say-kind">{s.kind}</span>
      <p class="lp-said">“{s.said}”</p>
      <p class={`lp-wrote${s.math ? ' math' : ''}`}>{s.wrote}</p>
    </div>
  );
}

const TYPE_NAME: Record<QuestionMode, string> = { text: 'Writing', maths: 'Maths', diagram: 'Diagram', mcq: 'MCQ', msq: 'MSQ', nat: 'NAT' };

/** What a paper asks for, in the order the modes first appear: "Writing · Maths · MCQ". */
function paperTypes(source: string | undefined): string {
  if (!source) return '';
  const modes = [...new Set(parsePaper(source).paper.questions.map((q) => q.mode))];
  return modes.map((m) => TYPE_NAME[m]).join(' · ');
}

/**
 * Which exams the room shows before "Show all": in the demo, the main exam and the GATE-style
 * one; elsewhere, the first exam of each kind of paper.
 */
export function featured(exams: { id: string; status: string; types: string }[]): Set<string> {
  // The demo shows two exams: the main one and the GATE-style one with its calculator.
  const out = new Set<string>(exams.filter((e) => FEATURED.includes(e.id)).map((e) => e.id));
  if (out.size) return out;
  // A centre without those exams: the first exam of each kind of paper.
  const seen = new Set<string>();
  for (const e of exams) {
    if (!seen.has(e.types)) out.add(e.id);
    seen.add(e.types);
  }
  return out;
}

const FEATURED = ['e-today', 'e-gate'];

/**
 * In the demo: today's exams, each one an exam computer here and an invigilator's board in a
 * second window, so a whole exam runs start to end on one laptop.
 */
function DemoRoom() {
  const exams = useLoad(() => centreApi.exams(), [], 5_000);
  const papers = useLoad(() => centreApi.papers(), []);
  const [resetting, setResetting] = useState(false);
  const [all, setAll] = useState(false);
  const source = (id: string) => papers.data?.find((p) => p.id === id)?.source;
  const today = (exams.data ?? []).filter((e) => e.status === 'live' || isToday(e.startsAt)).map((e) => ({ ...e, types: paperTypes(source(e.paperId)) }));
  const shown = featured(today);
  const hidden = today.length - shown.size;

  async function reset() {
    if (
      !confirm(
        'Start the demo again? Every exam goes back to Scheduled, the students, papers and exams go back to the sample, and the exam on this laptop is cleared.',
      )
    )
      return;
    setResetting(true);
    try {
      await centreApi.reset();
      resetExamState();
      await clearSession();
      location.reload();
    } catch {
      setResetting(false);
      exams.reload();
    }
  }

  return (
    <section class="lp-section demo-room" aria-labelledby="demo-room-h" data-testid="demo-room">
      <div class="lp-section-head">
        <h2 id="demo-room-h">Demo exam room</h2>
        <p class="lp-label">
          Roll <b class="mono">00001</b>–<b class="mono">00008</b> · born <b class="mono">01/01/2010</b>
        </p>
      </div>
      {exams.error && (
        <p class="notice error" role="alert">
          {exams.error}
        </p>
      )}
      <ul class="lp-room" id="demo-room-list">
        {today.map((e, i) => (
          // Every exam stays in the page; the ones past the first few are hidden until "Show all".
          <li key={e.id} class="lp-room-row" data-testid="demo-exam" hidden={!all && !shown.has(e.id)}>
            <span class="lp-room-no mono">{String(i + 1).padStart(2, '0')}</span>
            <span class="lp-room-main">
              <span class="lp-room-title" lang={paperTitleLang({ title: e.title })}>
                {e.title}
              </span>
              <span class="lp-room-meta">
                {e.types}
                {e.types && ' · '}
                {e.status === 'live' && e.startedAt ? `Started ${timeText(e.startedAt)}` : e.status === 'ended' ? 'Ended' : `Starts ${timeText(e.startsAt)}`}
              </span>
            </span>
            <span class={`status ${e.status}`}>{examLabel(e)}</span>
            <span class="lp-room-actions">
              <a
                class="btn small"
                href={`/invigilator/exams/${encodeURIComponent(e.id)}`}
                target="_blank"
                rel="noopener"
                data-testid="demo-board"
                aria-label={`Invigilate ${e.title} (opens a new window)`}
              >
                Invigilate <Icon name="arrow" size={14} />
              </a>
              <button
                class="btn small primary"
                onClick={() => navigate(`/exam-room/${encodeURIComponent(e.id)}`)}
                disabled={e.status === 'ended'}
                data-testid="demo-sit"
                aria-label={`Sit ${e.title}`}
              >
                Sit
              </button>
            </span>
          </li>
        ))}
      </ul>
      <p class="lp-room-foot">
        {hidden > 0 && (
          <button class="link-btn" onClick={() => setAll((x) => !x)} aria-expanded={all} aria-controls="demo-room-list" data-testid="demo-show-all">
            {all ? 'Show fewer' : `Show all ${today.length}`}
          </button>
        )}
        <button class="link-btn" onClick={reset} disabled={resetting} data-testid="demo-reset">
          {resetting ? 'Starting again…' : 'Start the demo again'}
        </button>
      </p>
    </section>
  );
}
