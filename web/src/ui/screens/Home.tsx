import { useEffect, useState } from 'preact/hooks';
import { navigate } from '../../router';
import { hasRecognition, UNSUPPORTED_MESSAGE } from '../../speech/support';
import { resetExamState } from '../../state/exam';
import { ensureDemoSetup, serverConfig } from '../../state/setup';
import { loadSession } from '../../trust/db';
import { beginExam, beginFinishedDemo, beginGuidedDemo } from '../begin';
import { preloadExam } from './lazy';
import { AppHeader } from '../components/AppHeader';
import { HeroArt } from '../components/HeroArt';
import { Icon } from '../components/Icon';
import { ScreenVoice } from '../components/ScreenVoice';
import type { NavCommand } from '../../state/voice-nav';

// The first screen keeps one decision (the guided demo). Below it, for anyone who scrolls:
// what a student can say, why it matters, how Bolpen compares, and the exam rules it follows.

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
  { what: 'Cost', cells: [y('Free, open source'), p('A trained person per student'), y('Free'), p('Commercial'), p('Free or paid')] },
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
    await beginExam();
  }

  async function finished() {
    setBusy(true);
    resetExamState();
    await beginFinishedDemo();
  }

  // The same words as the buttons, so the home page works by voice too (after "go home" or Back).
  const continueWords = ['continue your exam', 'continue my exam', 'continue the exam'];
  const voice: NavCommand[] = [
    ...(demo
      ? [
          { say: ['try it now', 'try it', 'guided demo', 'start the guided demo', 'show me how it works', 'take the tour'], hint: 'Try it now', run: () => void guided() },
          {
            say: inProgress ? continueWords : ['try the sample exam', 'try the sample exam on my own', 'sample exam', 'try the sample exam on your own'],
            hint: inProgress ? 'Continue your exam' : 'Try the sample exam',
            run: () => void own(),
          },
          { say: ['see a finished answer sheet', 'finished answer sheet', 'show a finished answer sheet'], run: () => void finished() },
        ]
      : [{ say: inProgress ? continueWords : ['start your exam', 'start my exam', 'start the exam', 'join an exam'], hint: inProgress ? 'Continue your exam' : 'Start your exam', run: () => void own() }]),
    { say: ['student', "i'm a student", 'i am a student', 'student space'], hint: 'Student', run: () => navigate('/student') },
    { say: ['teacher', "i'm a teacher", 'i am a teacher', 'teacher space', 'invigilator'], hint: 'Teacher', run: () => navigate('/teacher') },
    { say: ['check a sheet', 'check an answer sheet', 'check a answer sheet', 'verify a sheet'], hint: 'Check a sheet', run: () => navigate('/verify') },
    { say: ['accuracy', 'show accuracy', 'accuracy check', 'how accurate is it'], run: () => navigate('/accuracy') },
  ];

  return (
    <main class="screen home">
      <AppHeader />
      <section class="hero">
        <div>
          <span class="eyebrow">{demo ? 'Demo · a voice scribe for exams' : 'A voice scribe for exams'}</span>
          <h1>
            Writes exactly what you say. <em>Nothing more.</em>
          </h1>
          <p class="lede">For students who cannot hold a pen: answers, science, maths and diagrams by voice, with proof that nothing was added.</p>
          {demo ? (
            <>
              <button class="btn primary cta" onClick={guided} disabled={busy} data-testid="start-guide">
                Try it now
                <Icon name="arrow" />
              </button>
              <p class="micro">
                A sample exam with a step-by-step guide, about 5 minutes. Say each line, or press <b>Show me</b> if you have no microphone.
              </p>
              <div class="role-pills" role="group" aria-label="Or go to your space">
                <span class="muted">Or go to</span>
                <button class="btn small" onClick={() => navigate('/student')} data-testid="pill-student">
                  Student
                </button>
                <button class="btn small" onClick={() => navigate('/teacher')} data-testid="pill-teacher">
                  Teacher
                </button>
                <button class="btn small" onClick={() => navigate('/verify')} data-testid="pill-check">
                  Check a sheet
                </button>
              </div>
              <ul class="trust-row" aria-label="What Bolpen promises">
                <li>
                  <Icon name="shield" size={16} /> No AI writes anything
                </li>
                <li>
                  <Icon name="check" size={16} /> Every word signed
                </li>
                <li>
                  <Icon name="mic" size={16} /> English and Hindi
                </li>
                <li>
                  <Icon name="pencil" size={16} /> Free and open source
                </li>
              </ul>
              <p class="micro">
                <button class="link-btn" onClick={own} disabled={busy} data-testid="try-demo">
                  {inProgress ? 'Continue your exam' : 'Try the sample exam on your own'}
                </button>
                <span class="muted"> · </span>
                <button
                  class="link-btn"
                  disabled={busy}
                  data-testid="see-finished"
                  title="The whole paper fills itself in, in about 20 seconds"
                  onClick={finished}
                >
                  See a finished answer sheet
                </button>
              </p>
            </>
          ) : (
            <>
              <button class="btn primary cta" onClick={own} disabled={busy} data-testid="try-demo">
                {inProgress ? 'Continue your exam' : 'Start your exam'}
                <Icon name="arrow" />
              </button>
              <p class="micro">{inProgress ? 'Your answers are saved. You will carry on where you stopped.' : 'You will need the start code from your invigilator.'}</p>
              <ul class="trust-row" aria-label="What Bolpen promises">
                <li>
                  <Icon name="shield" size={16} /> No AI writes anything
                </li>
                <li>
                  <Icon name="check" size={16} /> Every word signed
                </li>
                <li>
                  <Icon name="mic" size={16} /> English and Hindi
                </li>
                <li>
                  <Icon name="pencil" size={16} /> Free and open source
                </li>
              </ul>
            </>
          )}
          {!hasRecognition && (
            <p class="notice warn" role="status" style={{ marginTop: '16px', maxWidth: '44ch' }}>
              {UNSUPPORTED_MESSAGE}
            </p>
          )}
        </div>
        <HeroArt />
      </section>

      <section class="roles" aria-labelledby="roles-h">
        <h2 id="roles-h">Or choose how you use Bolpen</h2>
        <div class="role-grid">
          <button class="card role-card" onClick={() => navigate('/student')} data-testid="role-student">
            <span class="role-title">I'm a student</span>
            <span class="muted">Notebooks for notes, rough work and essays, and joining an exam. Everything by voice.</span>
            <Icon name="arrow" />
          </button>
          <button class="card role-card" onClick={() => navigate('/teacher')} data-testid="role-teacher">
            <span class="role-title">I'm a teacher or invigilator</span>
            <span class="muted">Make a question paper from photos, set each student's allowances, and start the exam.</span>
            <Icon name="arrow" />
          </button>
          <button class="card role-card" onClick={() => navigate('/verify')} data-testid="role-check">
            <span class="role-title">Check an answer sheet</span>
            <span class="muted">Play any sentence in the student's own voice, and verify that nothing was changed.</span>
            <Icon name="arrow" />
          </button>
        </div>
      </section>

      <section class="steps" aria-label="How it works">
        <div>
          <b>1. Speak</b>
          <span>Answer in English or Hindi. Say "full stop", "x square", "lambda to the power 4", "point A at C3".</span>
        </div>
        <div>
          <b>2. Bolpen writes</b>
          <span>Text, science, maths and diagrams appear as you speak. No AI adds or changes a word.</span>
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

      <section class="home-section" aria-labelledby="why-h">
        <span class="eyebrow">Why it matters</span>
        <h2 id="why-h">A scribe is hard to find, and can change the answer</h2>
        <div class="why-grid">
          <div class="why-card">
            <b>Scribes are scarce</b>
            <p>A Chennai college publicly appealed for scribes for 94 blind students, as well as students with cerebral palsy and orthopaedic conditions.</p>
            <span class="src">The Statesman</span>
          </div>
          <div class="why-card">
            <b>The scribe shapes the marks</b>
            <p>“The scribe’s writing style, their level of comprehension, everything affects our marks.”</p>
            <span class="src">India Development Review</span>
          </div>
          <div class="why-card">
            <b>The rules already allow a computer</b>
            <p>Candidates should get the option to write “in Braille or in the computer or in large print or even by recording the answers”.</p>
            <span class="src">DEPwD guidelines, 2018</span>
          </div>
        </div>
      </section>

      <section class="home-section" aria-labelledby="compare-h">
        <span class="eyebrow">How Bolpen compares</span>
        <h2 id="compare-h">Built for exams, not adapted to them</h2>
        <p class="section-lede">Voice typing and maths dictation are good everyday tools. They were not made to prove, to an examiner, that nobody added a word.</p>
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

      <section class="home-section" aria-labelledby="a11y-h">
        <span class="eyebrow">Accessible by design</span>
        <h2 id="a11y-h">Nothing needs a hand</h2>
        <ul class="chip-list">
          <li>Every action by voice, including settings</li>
          <li>Large text, up to 40 px</li>
          <li>Light, dark and high contrast</li>
          <li>Cream, peach or yellow paper</li>
          <li>Read back aloud, slower or faster</li>
          <li>Compensatory time</li>
          <li>Screen reader friendly</li>
          <li>Works on Android phones over https</li>
          <li>Calm recovery when the microphone fails</li>
        </ul>
      </section>

      {demo && (
        <section class="home-cta" aria-labelledby="cta-h">
          <div>
            <h2 id="cta-h">Try it in five minutes</h2>
            <p>Start the guided demo and say each line, or press Show me. To run it yourself: <code>docker compose up</code>, then open localhost:3000 in Chrome.</p>
          </div>
          <div class="home-cta-actions">
            <button class="btn primary" onClick={guided} disabled={busy}>
              Start the guided demo
              <Icon name="arrow" />
            </button>
            <a class="btn" href="https://github.com/AHSharan/Bolpen" target="_blank" rel="noopener noreferrer">
              Source on GitHub
            </a>
          </div>
        </section>
      )}

      <footer class="home-foot no-print">
        {demo && (
          <button class="link-btn" onClick={() => navigate('/start')} data-testid="choice-student">
            I have a start code
          </button>
        )}
        <button class="link-btn" onClick={() => navigate('/setup')} data-testid="choice-setup">
          Invigilator setup
        </button>
        <button class="link-btn" onClick={() => navigate('/verify')} data-testid="choice-verify">
          Verify an answer sheet
        </button>
        <button class="link-btn" onClick={() => navigate('/accuracy')} data-testid="choice-accuracy">
          Accuracy
        </button>
        <span class="spacer" />
        <span>{demo ? 'This is the demo mode: sample paper, demo centre key. ' : ''}Chrome or Edge on a computer, or Chrome on Android.</span>
      </footer>
      <ScreenVoice commands={voice} path="/" />
    </main>
  );
}
