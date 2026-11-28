import { useState } from 'preact/hooks';
import { extractDigits } from '../../interpreter/numbers';
import { navigate } from '../../router';
import { listenOnce, onDeviceAvailability } from '../../speech/engine';
import { hasRecognition, UNSUPPORTED_MESSAGE } from '../../speech/support';
import { demoCalibration, loadCalibration } from '../../state/calibration-types';
import { calibration, engine, mic } from '../../state/exam';
import { loadSetup, saveSetup, serverConfig } from '../../state/setup';
import { DemoBanner } from '../components/DemoBanner';
import { Wordmark } from '../components/Wordmark';
import { MicMeter } from '../components/MicMeter';

const noAssist = { spellcheck: false, autocomplete: 'off', autocorrect: 'off', autocapitalize: 'off' } as const;

export function Start() {
  const setup = loadSetup();
  const [step, setStep] = useState<'code' | 'mic'>('code');
  const [code, setCode] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const [micState, setMicState] = useState<'idle' | 'asking' | 'ok' | 'denied' | 'none'>(mic.ready.value ? 'ok' : 'idle');
  const [heard, setHeard] = useState('');
  // The on-device check is never automatic: in some Chromium builds the API crashes the tab,
  // so it only runs when someone asks for it, before the exam starts.
  const [onDevice, setOnDevice] = useState<string>(setup?.onDeviceStatus ?? 'unknown');
  const saved = setup ? loadCalibration(setup.roll) : null;

  async function checkOnDevice() {
    setOnDevice('checking');
    const status = await onDeviceAvailability('en-IN');
    setOnDevice(status);
    const cur = loadSetup();
    if (cur) saveSetup({ ...cur, onDeviceStatus: status });
  }

  if (!setup) {
    return (
      <main class="screen narrow">
        <div class="header">
          <Wordmark />
        </div>
        <h1>No exam session is ready</h1>
        <p class="muted">Ask the invigilator to open "Invigilator setup" on this computer and start a session.</p>
        <button class="btn primary" onClick={() => navigate('/setup')}>
          Invigilator setup
        </button>
      </main>
    );
  }

  function check(value: string) {
    const digits = extractDigits(value).slice(0, 4);
    setCode(digits);
    if (digits.length === 4) {
      if (digits === setup!.code) {
        setMsg(null);
        setStep('mic');
      } else setMsg('That code does not match this session. Check the code with your invigilator.');
    }
  }

  async function sayCode() {
    setListening(true);
    setMsg(null);
    try {
      const t = await listenOnce('en-IN');
      if (!t) setMsg('I did not hear a code. Try again, or type it.');
      else {
        setMsg(`Heard "${t}"`);
        check(t);
      }
    } catch (e: any) {
      setMsg(e?.message === 'not-allowed' ? 'Microphone permission was blocked. You can type the code instead.' : 'Voice input is not available. Type the code instead.');
    } finally {
      setListening(false);
    }
  }

  async function allowMic() {
    setMicState('asking');
    try {
      await mic.open();
      setMicState('ok');
    } catch (e: any) {
      setMicState(e?.name === 'NotFoundError' ? 'none' : 'denied');
    }
  }

  async function testRecognition() {
    setHeard('Listening...');
    try {
      const t = await listenOnce('en-IN', 7000);
      setHeard(t ? `Heard: "${t}"` : 'Nothing heard. Speak a little louder or closer.');
    } catch (e: any) {
      setHeard(e?.message === 'network' ? 'Speech service unreachable. Check internet or switch to on-device.' : `Speech error: ${e?.message ?? 'unknown'}`);
    }
  }

  function begin(profile: 'saved' | 'demo' | 'none') {
    const p = profile === 'saved' ? saved : profile === 'demo' ? demoCalibration(setup!.roll) : null;
    calibration.value = p;
    sessionStorage.setItem('bolpen.pendingStart', '1');
    navigate('/exam');
  }

  function toggleOnDevice(on: boolean) {
    saveSetup({ ...setup!, preferOnDevice: on });
    engine.preferOnDevice = on;
  }

  return (
    <main class="screen narrow">
      <div class="header">
        <Wordmark />
        <span class="muted small">
          {setup.candidateName} · {setup.roll}
        </span>
      </div>
      <DemoBanner />

      {step === 'code' && (
        <section class="card stack">
          <h1>Enter your start code</h1>
          <p class="muted">Your invigilator has a 4-digit code. Say it ("code four seven one nine") or type it.</p>
          {serverConfig.value.demoMode && (
            <p class="notice small" data-testid="demo-code-start">
              Demo code: <strong class="mono">{setup.code}</strong>
            </p>
          )}
          <input
            type="text"
            inputMode="numeric"
            {...noAssist}
            value={code}
            maxLength={4}
            aria-label="Start code"
            data-testid="code-input"
            style={{ fontSize: '2rem', letterSpacing: '0.4em', textAlign: 'center', maxWidth: '260px' }}
            onInput={(e) => check(e.currentTarget.value)}
          />
          <div class="row">
            <button class="btn" onClick={sayCode} disabled={!hasRecognition || listening}>
              {listening ? 'Listening...' : 'Say the code'}
            </button>
            {!hasRecognition && <span class="small muted">{UNSUPPORTED_MESSAGE}</span>}
          </div>
          {msg && (
            <p class="notice" role="status">
              {msg}
            </p>
          )}
        </section>
      )}

      {step === 'mic' && (
        <section class="card stack">
          <h1>Your microphone</h1>
          <p>
            Bolpen writes what you say, so it needs your microphone. When the browser asks, choose <strong>Allow</strong>.
          </p>
          <p class="small muted">
            Speech is turned into text by your browser's speech service. In Chrome this is a cloud service by default, so your voice goes to Google for
            recognition. Your answers and audio are stored only on this computer and this exam centre's server.
          </p>

          {micState === 'idle' && (
            <button class="btn primary big" onClick={allowMic} data-testid="allow-mic">
              Allow microphone
            </button>
          )}
          {micState === 'asking' && <p class="notice">Waiting for permission. Look for the prompt near the address bar.</p>}
          {micState === 'denied' && (
            <div class="notice error" role="alert">
              <strong>The microphone is blocked.</strong> Click the lock or settings icon left of the address bar, set Microphone to Allow, then reload this
              page. You can also continue with "Type instead".
            </div>
          )}
          {micState === 'none' && (
            <div class="notice error" role="alert">
              No microphone found. Plug one in and try again, or continue with "Type instead".
            </div>
          )}
          {micState === 'ok' && (
            <div class="stack">
              <div>
                <div class="small muted" style={{ marginBottom: '6px' }}>
                  Test microphone: speak and watch the bar move.
                </div>
                <MicMeter />
              </div>
              <div class="row">
                <button class="btn" onClick={testRecognition} disabled={!hasRecognition}>
                  Test speech recognition
                </button>
                <span class="small" aria-live="polite">
                  {heard}
                </span>
              </div>
            </div>
          )}

          {(onDevice === 'unknown' || onDevice === 'checking') && hasRecognition && (
            <div>
              <button class="btn quiet" onClick={checkOnDevice} disabled={onDevice === 'checking'} data-testid="check-on-device">
                {onDevice === 'checking' ? 'Checking…' : 'Check for on-device speech (optional, private)'}
              </button>
            </div>
          )}
          {(onDevice === 'unavailable' || onDevice === 'unsupported') && <p class="small muted">On-device speech is not available in this browser, so Bolpen uses cloud speech.</p>}
          {(onDevice === 'available' || onDevice === 'downloadable') && (
            <label class="toggle">
              <input type="checkbox" checked={setup.preferOnDevice} onChange={(e) => toggleOnDevice(e.currentTarget.checked)} />
              On-device speech (private, works offline){onDevice === 'downloadable' ? ' – the language pack will download first' : ''}
            </label>
          )}

          <hr style={{ border: 0, borderTop: '1px solid var(--line)', width: '100%' }} />
          <h2>Calibration</h2>
          <p class="small muted">About 60 seconds. Bolpen learns your pace and which speech setting understands you best. You can skip it.</p>
          <div class="row">
            <button class="btn primary" onClick={() => navigate('/calibrate')} disabled={micState !== 'ok' || !hasRecognition} data-testid="calibrate">
              Calibrate (60 seconds)
            </button>
            {saved && (
              <button class="btn" onClick={() => begin('saved')} data-testid="use-saved">
                Use my saved calibration
              </button>
            )}
            {serverConfig.value.demoMode && (
              <button class="btn" onClick={() => begin('demo')} data-testid="use-demo-calibration">
                Use demo calibration
              </button>
            )}
            <button class="btn quiet" onClick={() => begin('none')} data-testid="skip-calibration">
              Skip calibration
            </button>
          </div>
        </section>
      )}
    </main>
  );
}
