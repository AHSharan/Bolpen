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

// One screen, one decision. In the demo the main action is the guided tour; everything else
// is a quiet link (progressive disclosure).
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
                Start the guided demo
                <Icon name="arrow" />
              </button>
              <p class="micro">
                About 5 minutes, step by step. Say each line, or press <b>Show me</b> if you have no microphone.
              </p>
              <p class="micro">
                <button class="link-btn" onClick={own} disabled={busy} data-testid="try-demo">
                  {inProgress ? 'Continue your exam' : 'Or try the demo exam on your own'}
                </button>{' '}
                <span class="muted">· 7 questions · 15 minutes</span>
              </p>
              <p class="micro">
                <button
                  class="link-btn"
                  disabled={busy}
                  data-testid="see-finished"
                  onClick={async () => {
                    setBusy(true);
                    resetExamState();
                    await beginFinishedDemo();
                  }}
                >
                  See a finished answer sheet
                </button>{' '}
                <span class="muted">· the whole paper fills itself in, in about 20 seconds</span>
              </p>
            </>
          ) : (
            <>
              <button class="btn primary cta" onClick={own} disabled={busy} data-testid="try-demo">
                {inProgress ? 'Continue your exam' : 'Start your exam'}
                <Icon name="arrow" />
              </button>
              <p class="micro">{inProgress ? 'Your answers are saved. You will carry on where you stopped.' : 'You will need the start code from your invigilator.'}</p>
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
        <span class="spacer" />
        <span>{demo ? 'This is the demo mode: sample paper, demo centre key. ' : ''}Chrome or Edge on a computer.</span>
      </footer>
    </main>
  );
}
