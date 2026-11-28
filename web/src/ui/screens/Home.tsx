import { useEffect, useState } from 'preact/hooks';
import { navigate } from '../../router';
import { hasRecognition, UNSUPPORTED_MESSAGE } from '../../speech/support';
import { ensureDemoSetup, serverConfig, SetupConfig } from '../../state/setup';
import { loadSession } from '../../trust/db';
import { demoCalibration } from '../../state/calibration-types';
import { calibration } from '../../state/exam';
import { DemoBanner } from '../components/DemoBanner';
import { ThemeButton } from '../components/ThemeButton';
import { Wordmark } from '../components/Wordmark';

export function Home() {
  const [setup, setSetup] = useState<SetupConfig | null>(null);
  const [inProgress, setInProgress] = useState(false);

  useEffect(() => {
    setSetup(ensureDemoSetup());
    loadSession().then((s) => setInProgress(!!s && !s.submitted));
  }, [serverConfig.value.demoMode]);

  return (
    <main class="screen">
      <div class="header">
        <Wordmark />
        <ThemeButton />
      </div>
      <DemoBanner />
      <section class="hero">
        <h1>Bolpen writes and draws exactly what you say. Nothing more.</h1>
        <p>A voice scribe for exams. It never adds a word, never forgets one, treats every student the same, and proves it.</p>
        {serverConfig.value.demoMode && setup && !inProgress && (
          <div class="row" style={{ marginTop: '18px' }}>
            <button
              class="btn primary big"
              data-testid="try-demo"
              onClick={() => {
                // Skips the code and calibration steps; the full flow is still under "Start exam".
                calibration.value = demoCalibration(setup.roll);
                sessionStorage.setItem('bolpen.pendingStart', '1');
                navigate('/exam');
              }}
            >
              Try the demo now
            </button>
            <span class="small muted">Six sample questions. Speak, or type if you have no microphone.</span>
          </div>
        )}
      </section>

      {!hasRecognition && (
        <p class="notice warn" role="status" style={{ marginBottom: '20px' }}>
          {UNSUPPORTED_MESSAGE}
        </p>
      )}

      <div class="choices">
        <button class="choice" onClick={() => navigate(inProgress ? '/exam' : '/start')} data-testid="choice-student">
          <span class="num">Student</span>
          <strong>{inProgress ? 'Continue exam' : 'Start exam'}</strong>
          <span>{inProgress ? 'Your answers are saved. Pick up where you left off.' : 'Enter the start code from your invigilator, test your microphone, and begin.'}</span>
        </button>
        <button class="choice" onClick={() => navigate('/setup')} data-testid="choice-setup">
          <span class="num">Invigilator</span>
          <strong>Invigilator setup</strong>
          <span>Load the paper, set the time and compensatory time, and get a start code.</span>
        </button>
        <button class="choice" onClick={() => navigate('/verify')} data-testid="choice-verify">
          <span class="num">Examiner</span>
          <strong>Verify a sheet</strong>
          <span>Check that an answer sheet is untouched and hear the student's own voice.</span>
        </button>
      </div>

      {serverConfig.value.demoMode && setup && (
        <p class="notice" style={{ marginTop: '24px' }} data-testid="demo-code">
          Demo start code: <strong class="mono" style={{ fontSize: '1.1rem' }}>{setup.code}</strong> for {setup.candidateName} ({setup.roll}),{' '}
          {setup.paper.title}.
        </p>
      )}

      <p class="footer-note">
        Bolpen uses no AI to write. Every conversion is a fixed rule, the same for every student. Voice works in Chrome or Edge on a computer.
      </p>
    </main>
  );
}
