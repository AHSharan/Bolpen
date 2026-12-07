import { useEffect, useState } from 'preact/hooks';
import { navigate } from '../../router';
import { hasRecognition, UNSUPPORTED_MESSAGE } from '../../speech/support';
import { resetExamState } from '../../state/exam';
import { ensureDemoSetup, loadSetup, serverConfig } from '../../state/setup';
import { loadSession } from '../../trust/db';
import { beginExam, beginFinishedDemo, beginGuidedDemo } from '../begin';
import { preloadExam } from './lazy';
import { AppHeader } from '../components/AppHeader';
import { Icon, IconName } from '../components/Icon';
import { ScreenVoice } from '../components/ScreenVoice';
import type { NavCommand } from '../../state/voice-nav';

// The front page: what Bolpen is, then one choice, who you are. Each way in leads to that
// person's own space. The demos stay one small line below; the details are further down.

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

type Cell = { v: 'yes' | 'no' | 'part' | 'na'; t: string };
const y = (t = 'Yes'): Cell => ({ v: 'yes', t });
const n = (t = 'No'): Cell => ({ v: 'no', t });
const p = (t: string): Cell => ({ v: 'part', t });
const na = (t = 'Not for exams'): Cell => ({ v: 'na', t });

const TOOLS = ['Bolpen', 'A human scribe', 'Voice typing (Google Docs, Windows)', 'Maths dictation (EquatIO)', 'AI chatbots'];
const ROWS: { what: string; cells: Cell[] }[] = [
  { what: 'Writes only the student’s words', cells: [y(), p('Depends on the scribe'), y(), y(), n('No, it writes its own')] },
  { what: 'Maths the way Indian students say it (“x square”, “under root”, “whole square”)', cells: [y(), y(), n('No maths'), p('Not in its command list'), na()] },
  { what: 'Diagrams by voice: circuits, graphs, constructions', cells: [y(), p('The scribe draws'), n(), n(), na()] },
  { what: 'Fix any word by voice', cells: [y(), p('By asking the scribe'), y(), n('No edit commands listed'), na()] },
  { what: 'Refuses “write the answer for me”', cells: [y('Yes, and records it'), p('Should refuse'), n('Types it as words'), n(), n('Writes the answer')] },
  { what: 'A signed, tamper-evident record of every word', cells: [y(), n(), n(), n(), n()] },
  { what: 'Each sentence playable in the student’s own voice', cells: [y(), n(), n(), n(), n()] },
  { what: 'Cost', cells: [y('Free for students'), p('A trained person per student'), y('Free'), p('Commercial'), p('Free or paid')] },
];

const MARK = { yes: '✓', no: '✕', part: '~', na: '–' } as const;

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
      <section class="front-head">
        <span class="eyebrow">A voice scribe for exams</span>
        <h1>
          Writes exactly what you say. <em>Nothing more.</em>
        </h1>
        <p class="lede">For students who cannot write with a pen: answers, maths and diagrams by voice, with a signed record of every word.</p>
      </section>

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
          <Icon name="pencil" size={16} /> Free and open source
        </li>
      </ul>

      {!hasRecognition && (
        <p class="notice warn" role="status" style={{ marginTop: '16px', maxWidth: '60ch' }}>
          {UNSUPPORTED_MESSAGE}
        </p>
      )}

      <section class="steps" aria-label="How it works">
        <div>
          <b>1. Speak</b>
          <span>Answer in English, Hindi, Marathi, Telugu or Gujarati. Say "full stop", "x square", "point A at C3".</span>
        </div>
        <div>
          <b>2. Bolpen writes</b>
          <span>Text, science, maths and diagrams appear as you speak. Nothing adds or changes a word.</span>
        </div>
        <div>
          <b>3. A signed sheet</b>
          <span>Every word is logged with your voice and signed, so anyone can check that nothing changed.</span>
        </div>
      </section>

      <section class="home-section" aria-labelledby="say-h">
        <span class="eyebrow">What a student can say</span>
        <h2 id="say-h">Every part of a board answer, by voice</h2>
        <div class="say-grid">
          {SAY.map((s) => (
            <div class="say-card" key={s.said}>
              <span class="say-kind">{s.kind}</span>
              <p class="say-said">“{s.said}”</p>
              <p class={`say-wrote${s.math ? ' math' : ''}`}>
                <Icon name="arrow" size={14} />
                <span>{s.wrote}</span>
              </p>
            </div>
          ))}
        </div>
      </section>

      <section class="home-section" aria-labelledby="compare-h">
        <span class="eyebrow">How Bolpen compares</span>
        <h2 id="compare-h">Built for exams, not adapted to them</h2>
        <div class="compare-wrap" tabIndex={0} role="region" aria-labelledby="compare-h">
          <table class="compare" data-testid="compare">
            <caption class="sr-only">Bolpen compared with a human scribe, voice typing, maths dictation and AI chatbots</caption>
            <thead>
              <tr>
                <th scope="col">
                  <span class="sr-only">Feature</span>
                </th>
                {TOOLS.map((t, i) => (
                  <th scope="col" key={t} class={i === 0 ? 'ours' : ''}>
                    {t}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ROWS.map((r) => (
                <tr key={r.what}>
                  <th scope="row">{r.what}</th>
                  {r.cells.map((c, i) => (
                    <td key={i} class={`${c.v}${i === 0 ? ' ours' : ''}`}>
                      <span class="mark" aria-hidden="true">
                        {MARK[c.v]}
                      </span>
                      {c.t}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p class="small muted compare-note">From each product’s public documentation, November 2026. EquatIO’s speech commands list “open bracket” and “fraction”, but not “under root” or “whole square”.</p>
      </section>

      <section class="home-section" aria-labelledby="rules-h">
        <span class="eyebrow">Exam rules</span>
        <h2 id="rules-h">Follows the scribe’s rule: write exactly what is said</h2>
        <div class="why-grid">
          <div class="why-card">
            <b>The same instruction as a scribe</b>
            <p>“I must write/type exactly what you say” is the scribe’s instruction in Cambridge International exams. Bolpen has no other way to work.</p>
          </div>
          <div class="why-card">
            <b>Checked by anyone</b>
            <p>The centre signs the record. An examiner opens the verify page: green means untouched, and a single changed character names the exact event.</p>
          </div>
          <div class="why-card">
            <b>Honest about where it stands</b>
            <p>No exam board has approved Bolpen yet. The plan is a pilot at our college’s disability cell, with a human scribe as fallback, then state boards.</p>
          </div>
        </div>
      </section>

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
