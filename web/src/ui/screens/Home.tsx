import { useEffect, useState } from 'preact/hooks';
import { navigate } from '../../router';
import { hasRecognition, UNSUPPORTED_MESSAGE } from '../../speech/support';
import { ensureDemoSetup, serverConfig } from '../../state/setup';
import { loadSession } from '../../trust/db';
import { beginExam } from '../begin';
import { AppHeader } from '../components/AppHeader';
import { HeroArt } from '../components/HeroArt';
import { Icon } from '../components/Icon';

// One screen, one decision: start. Everything else is a quiet link (progressive disclosure).
export function Home() {
  const [inProgress, setInProgress] = useState(false);
  const [busy, setBusy] = useState(false);
  const demo = serverConfig.value.demoMode;

  useEffect(() => {
    ensureDemoSetup();
    loadSession().then((s) => setInProgress(!!s && !s.submitted));
  }, [demo]);

  async function start() {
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
          <span class="eyebrow">A voice scribe for exams</span>
          <h1>
            Writes exactly what you say. <em>Nothing more.</em>
          </h1>
          <p class="lede">For students who cannot hold a pen: answers, maths and diagrams by voice, with proof that nothing was added.</p>
          <button class="btn primary cta" onClick={start} disabled={busy} data-testid="try-demo">
            {inProgress ? 'Continue your exam' : demo ? 'Start the demo exam' : 'Start your exam'}
            <Icon name="arrow" />
          </button>
          <p class="micro">
            {inProgress
              ? 'Your answers are saved. You will carry on where you stopped.'
              : demo
                ? 'Six sample questions. About five minutes. No microphone? You can type instead.'
                : 'You will need the start code from your invigilator.'}
          </p>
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
          <span>Answer in English or Hindi. Say "full stop", "x square", "point A at C3".</span>
        </div>
        <div>
          <b>2. Bolpen writes</b>
          <span>Text, maths and diagrams appear as you speak. No AI adds or changes a word.</span>
        </div>
        <div>
          <b>3. A signed sheet</b>
          <span>Every word is logged with your voice and signed, so anyone can verify it.</span>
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
        <span>Chrome or Edge on a computer. No AI writes anything.</span>
      </footer>
    </main>
  );
}
