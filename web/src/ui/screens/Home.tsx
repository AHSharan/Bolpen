import { useEffect, useState } from 'preact/hooks';
import type { QuestionMode } from '@shared/paper';
import { centreApi } from '../../api';
import { parsePaper } from '../../paper/parse';
import { navigate } from '../../router';
import { isToday, STATUS_TEXT } from '../../state/centre';
import { hasRecognition, UNSUPPORTED_MESSAGE } from '../../speech/support';
import { resetExamState } from '../../state/exam';
import { ensureDemoSetup, loadSetup, serverConfig } from '../../state/setup';
import { clearSession, loadSession } from '../../trust/db';
import { beginExam, beginFinishedDemo, beginGuidedDemo } from '../begin';
import { preloadExam } from './lazy';
import { AppHeader } from '../components/AppHeader';
import { Icon, IconName } from '../components/Icon';
import { ScreenVoice } from '../components/ScreenVoice';
import { useLoad } from '../useLoad';
import type { NavCommand } from '../../state/voice-nav';

// The front page: what Bolpen is and one choice, who you are; beside it, the demo exam room
// (in the demo) or what a student says and what Bolpen writes.

const WAYS: { role: 'student' | 'teacher' | 'invigilator'; title: string; text: string; icon: IconName; testid: string }[] = [
  { role: 'student', title: 'Student', text: 'Take exams and practise, by voice', icon: 'pencil', testid: 'role-student' },
  { role: 'teacher', title: 'Teacher', text: 'Make papers, manage students, set exams', icon: 'book', testid: 'role-teacher' },
  { role: 'invigilator', title: 'Invigilator', text: 'Runs the exam room', icon: 'room', testid: 'role-invigilator' },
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
  const [inProgress, setInProgress] = useState(false);
  const [busy, setBusy] = useState(false);
  const demo = serverConfig.value.demoMode;

  useEffect(() => {
    preloadExam();
    ensureDemoSetup();
    loadSession().then((s) => setInProgress(!!s && !s.submitted));
  }, [demo]);

  async function guided() {
    setBusy(true);
    resetExamState();
    await beginGuidedDemo();
  }

  async function own() {
    if (inProgress) return navigate('/exam');
    if (!demo) return navigate('/start');
    setBusy(true);
    // An exam joined from the centre is not the sample: the sample paper is used instead.
    await beginExam(undefined, { demoPaper: !!loadSetup()?.centre });
  }

  async function finished() {
    setBusy(true);
    resetExamState();
    await beginFinishedDemo();
  }

  // The same words as the buttons, so the front page works by voice too (after "go home" or Back).
  const continueWords = ['continue your exam', 'continue my exam', 'continue the exam'];
  const voice: NavCommand[] = [
    { say: ['student', "i'm a student", 'i am a student', 'student space'], hint: 'Student', run: () => navigate('/student') },
    { say: ['teacher', "i'm a teacher", 'i am a teacher', 'teacher space'], hint: 'Teacher', run: () => navigate('/teacher') },
    { say: ['invigilator', "i'm the invigilator", 'i am the invigilator', 'administrator', 'exam room'], hint: 'Invigilator', run: () => navigate('/invigilator') },
    ...(inProgress ? [{ say: continueWords, hint: 'Continue your exam', run: () => void own() }] : []),
    ...(demo
      ? [
          { say: ['try it now', 'try it', 'guided demo', 'guided tour', 'start the guided demo', 'show me how it works', 'take the tour'], hint: 'Guided tour', run: () => void guided() },
          { say: ['try the sample exam', 'try the sample exam on my own', 'sample exam', 'try the sample exam on your own'], run: () => void own() },
          { say: ['see a finished answer sheet', 'finished answer sheet', 'show a finished answer sheet'], run: () => void finished() },
        ]
      : [{ say: ['start your exam', 'start my exam', 'start the exam', 'join an exam', 'i have a start code'], hint: 'I have a start code', run: () => void own() }]),
    { say: ['check a sheet', 'check an answer sheet', 'check a answer sheet', 'verify a sheet'], hint: 'Check a sheet', run: () => navigate('/verify') },
    { say: ['accuracy', 'show accuracy', 'accuracy check', 'how accurate is it'], run: () => navigate('/accuracy') },
  ];

  return (
    <main class="screen home front">
      <AppHeader />
      <div class="front-grid">
        <section class="front-main" aria-labelledby="front-h">
          <h1 id="front-h">
            Writes exactly what you say. <span class="front-h-2">Nothing more.</span>
          </h1>
          <p class="lede">For students who cannot write with a pen: answers, maths and diagrams by voice, with a signed record of every word.</p>
          {inProgress && (
            <div class="notice warn front-continue" role="status">
              <span>An exam is in progress on this laptop.</span>
              <button class="btn primary" onClick={() => navigate('/exam')} data-testid="continue-front">
                Continue your exam
              </button>
            </div>
          )}

          <nav class="ways" aria-label="Who are you?">
            {WAYS.map((w) => (
              <button key={w.role} class={`way accent-${w.role}`} onClick={() => navigate(`/${w.role}`)} data-testid={w.testid}>
                <span class="way-icon" aria-hidden="true">
                  <Icon name={w.icon} />
                </span>
                <span class="way-text">
                  <span class="way-title">{w.title}</span>
                  <span class="way-sub">{w.text}</span>
                </span>
                <Icon name="arrow" />
              </button>
            ))}
          </nav>

          {demo ? (
            <p class="front-try">
              <span class="muted">New here?</span>
              <button class="link-btn strong" onClick={guided} disabled={busy} data-testid="start-guide">
                Take the 5-minute guided tour
              </button>
              <span class="muted" aria-hidden="true">
                ·
              </span>
              <button class="link-btn" onClick={own} disabled={busy} data-testid="try-demo">
                {inProgress ? 'Continue your exam' : 'Try the sample exam'}
              </button>
              <span class="muted" aria-hidden="true">
                ·
              </span>
              <button class="link-btn" disabled={busy} data-testid="see-finished" title="The whole paper fills itself in, in about 20 seconds" onClick={finished}>
                See a finished answer sheet
              </button>
            </p>
          ) : (
            <p class="front-try">
              <button class="link-btn strong" onClick={own} disabled={busy} data-testid="try-demo">
                {inProgress ? 'Continue your exam' : 'I have a start code'}
              </button>
            </p>
          )}

          <ul class="trust-row" aria-label="What Bolpen promises">
            <li>
              <Icon name="shield" size={16} /> No generative AI writes answers
            </li>
            <li>
              <Icon name="check" size={16} /> Every word signed
            </li>
            <li>
              <Icon name="mic" size={16} /> English, हिंदी, मराठी, తెలుగు, ગુજરાતી
            </li>
            <li>
              <Icon name="pencil" size={16} /> Free for students
            </li>
          </ul>

          {!hasRecognition && (
            <p class="notice warn" role="status" style={{ marginTop: '16px', maxWidth: '60ch' }}>
              {UNSUPPORTED_MESSAGE}
            </p>
          )}
        </section>
        {demo ? <DemoRoom /> : <SaySheet />}
      </div>

      {demo && (
        <section class="home-section" aria-labelledby="say-h">
          <h2 id="say-h">What a student says, and what Bolpen writes</h2>
          <div class="say-grid">
            {SAY.map((s) => (
              <SayCard s={s} key={s.said} />
            ))}
          </div>
        </section>
      )}

      <footer class="home-foot no-print">
        <button class="link-btn" onClick={() => navigate('/start')} data-testid="choice-student">
          I have a start code
        </button>
        <button class="link-btn" onClick={() => navigate('/setup')} data-testid="choice-setup">
          Set up one laptop
        </button>
        <button class="link-btn" onClick={() => navigate('/verify')} data-testid="choice-verify">
          Verify an answer sheet
        </button>
        <button class="link-btn" onClick={() => navigate('/accuracy')} data-testid="choice-accuracy">
          Accuracy
        </button>
        <a class="link-btn" href="https://github.com/AHSharan/Bolpen" target="_blank" rel="noopener noreferrer">
          Source on GitHub
        </a>
        <span class="spacer" />
        <span>{demo ? 'Demo mode: sample centre and demo key. ' : ''}Chrome or Edge on a computer, or Chrome on Android.</span>
      </footer>
      <ScreenVoice commands={voice} path="/" />
    </main>
  );
}

type Say = (typeof SAY)[number];

function SayCard({ s }: { s: Say }) {
  return (
    <div class="say-card">
      <span class="say-kind">{s.kind}</span>
      <p class="say-said">“{s.said}”</p>
      <p class={`say-wrote${s.math ? ' math' : ''}`}>
        <Icon name="arrow" size={14} />
        <span>{s.wrote}</span>
      </p>
    </div>
  );
}

/** Outside the demo: what a student says beside what Bolpen writes. */
function SaySheet() {
  return (
    <aside class="front-side say-sheet" aria-label="What a student says, and what Bolpen writes">
      {SAY.slice(0, 5).map((s) => (
        <SayCard s={s} key={s.said} />
      ))}
    </aside>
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
 * In the demo: today's exams, each one an exam computer here and an invigilator's board in a
 * second window, so a whole exam runs start to end on one laptop.
 */
function DemoRoom() {
  const exams = useLoad(() => centreApi.exams(), [], 5_000);
  const papers = useLoad(() => centreApi.papers(), []);
  const [resetting, setResetting] = useState(false);
  const today = (exams.data ?? []).filter((e) => e.status === 'live' || isToday(e.startsAt));
  const source = (id: string) => papers.data?.find((p) => p.id === id)?.source;

  async function reset() {
    if (!confirm('Start the demo again? Every exam goes back to Scheduled, the students, papers and exams go back to the sample, and the exam on this laptop is cleared.')) return;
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
    <aside class="front-side demo-room" aria-labelledby="demo-room-h" data-testid="demo-room">
      <header class="dr-head">
        <h2 id="demo-room-h">Demo exam room</h2>
        <span class="dr-cred">
          Roll <b class="mono">00001</b>–<b class="mono">00008</b> · born <b class="mono">01-01-2010</b>
        </span>
      </header>
      {exams.error && (
        <p class="notice error" role="alert">
          {exams.error}
        </p>
      )}
      <ul class="dr-list">
        {today.map((e) => (
          <li key={e.id} class="dr-row" data-testid="demo-exam">
            <span class="dr-main">
              <span class="dr-title">{e.title}</span>
              <span class="dr-meta">{paperTypes(source(e.paperId))}</span>
            </span>
            <span class={`status ${e.status}`}>{STATUS_TEXT[e.status]}</span>
            <a class="btn small" href={`/invigilator/exams/${encodeURIComponent(e.id)}`} target="_blank" rel="noopener" data-testid="demo-board">
              Invigilate <Icon name="arrow" size={14} />
            </a>
            <button class="btn small primary" onClick={() => navigate(`/exam-room/${encodeURIComponent(e.id)}`)} disabled={e.status === 'ended'} data-testid="demo-sit">
              Sit
            </button>
          </li>
        ))}
      </ul>
      <footer class="dr-foot">
        <button class="link-btn small" onClick={reset} disabled={resetting} data-testid="demo-reset">
          {resetting ? 'Starting again…' : 'Start the demo again'}
        </button>
      </footer>
    </aside>
  );
}
