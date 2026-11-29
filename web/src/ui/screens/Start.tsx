import { useState } from 'preact/hooks';
import { extractDigits } from '../../interpreter/numbers';
import { navigate } from '../../router';
import { listenOnce } from '../../speech/engine';
import { hasRecognition, recognitionSharesMic, UNSUPPORTED_MESSAGE } from '../../speech/support';
import { compensatoryMinutes, loadSetup, serverConfig } from '../../state/setup';
import { mic } from '../../state/exam';
import { beginExam } from '../begin';
import { AppHeader } from '../components/AppHeader';
import { Icon } from '../components/Icon';
import { MicMeter } from '../components/MicMeter';

const noAssist = { spellcheck: false, autocomplete: 'off', autocorrect: 'off', autocapitalize: 'off' } as const;

// One card, two checks, one button. Calibration is optional and one link away.
export function Start() {
  const setup = loadSetup();
  const [code, setCode] = useState('');
  const [codeOk, setCodeOk] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const [micState, setMicState] = useState<'idle' | 'asking' | 'ok' | 'denied' | 'none'>(mic.ready.value ? 'ok' : 'idle');
  const [busy, setBusy] = useState(false);

  if (!setup) {
    return (
      <main class="screen narrow">
        <AppHeader />
        <div class="card stack start-card">
          <h1>No exam is ready on this computer</h1>
          <p class="muted">Ask the invigilator to open Invigilator setup and start a session.</p>
          <div>
            <button class="btn primary" onClick={() => navigate('/setup')}>
              Invigilator setup
            </button>
          </div>
        </div>
      </main>
    );
  }

  function check(value: string) {
    const digits = extractDigits(value).slice(0, 4);
    setCode(digits);
    if (digits.length < 4) return setCodeOk(false);
    const ok = digits === setup!.code;
    setCodeOk(ok);
    setMsg(ok ? null : 'That code does not match this session. Check it with your invigilator.');
  }

  async function sayCode() {
    setListening(true);
    setMsg(null);
    try {
      const t = await listenOnce('en-IN');
      if (!t) setMsg('I did not hear a code. Try again, or type it.');
      else check(t);
    } catch (e: any) {
      setMsg(e?.message === 'not-allowed' ? 'The microphone is blocked. Type the code instead.' : 'Voice input is not available here. Type the code instead.');
    } finally {
      setListening(false);
    }
  }

  async function allowMic() {
    setMicState('asking');
    try {
      await mic.open();
      // A phone: permission is granted now; release the microphone for speech recognition.
      if (!recognitionSharesMic()) mic.close();
      setMicState('ok');
    } catch (e: any) {
      setMicState(e?.name === 'NotFoundError' ? 'none' : 'denied');
    }
  }

  const comp = compensatoryMinutes(setup.durationMin, setup.compensatory);

  return (
    <main class="screen narrow">
      <AppHeader />
      <section class="card stack start-card">
        <div>
          <span class="eyebrow">{setup.paper.title}</span>
          <h1 style={{ marginTop: '8px' }}>Start your exam</h1>
          <p class="muted" style={{ margin: 0 }}>
            {setup.candidateName} · {setup.roll} · {setup.paper.questions.length} questions · {setup.durationMin + comp} minutes
            {comp ? ` (includes ${comp} compensatory)` : ''}
          </p>
        </div>

        <hr class="rule" />

        <label class="field" htmlFor="code">
          Start code from your invigilator
        </label>
        <div class="row">
          <input
            id="code"
            type="text"
            inputMode="numeric"
            class="code-input"
            {...noAssist}
            value={code}
            maxLength={4}
            aria-label="Start code"
            data-testid="code-input"
            onInput={(e) => check(e.currentTarget.value)}
          />
          <button class="btn" onClick={sayCode} disabled={!hasRecognition || listening}>
            <Icon name="mic" />
            {listening ? 'Listening…' : 'Say it'}
          </button>
        </div>
        {serverConfig.value.demoMode && (
          <p class="small faint" style={{ margin: 0 }} data-testid="demo-code-start">
            Demo code: <strong class="mono">{setup.code}</strong>
          </p>
        )}
        {msg && (
          <p class="notice" role="status" style={{ margin: 0 }}>
            {msg}
          </p>
        )}

        <div class={`check-row${micState === 'ok' ? ' ok' : ''}`}>
          <span class="dot">
            <Icon name={micState === 'ok' ? 'check' : 'mic'} />
          </span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <strong>Microphone</strong>
            <div class="small muted">
              {micState === 'ok'
                ? recognitionSharesMic()
                  ? 'Working. Speak and watch the bar move.'
                  : 'Allowed. On a phone the microphone goes straight to speech recognition, so there is no level bar.'
                : micState === 'denied'
                  ? 'Blocked. Allow it from the lock icon in the address bar, or type your answers instead.'
                  : micState === 'none'
                    ? 'No microphone found. You can type your answers instead.'
                    : micState === 'asking'
                      ? 'Choose Allow in the browser prompt.'
                      : 'Speech is turned into text by your browser. Nothing else leaves this exam.'}
            </div>
            {micState === 'ok' && recognitionSharesMic() && (
              <div style={{ marginTop: '8px' }}>
                <MicMeter />
              </div>
            )}
          </div>
          {(micState === 'idle' || micState === 'asking') && (
            <button class="btn" onClick={allowMic} disabled={micState === 'asking'} data-testid="allow-mic">
              Allow
            </button>
          )}
        </div>

        {!hasRecognition && <p class="notice warn">{UNSUPPORTED_MESSAGE}</p>}

        <div class="row" style={{ marginTop: '6px' }}>
          <button
            class="btn primary big"
            disabled={!codeOk || busy}
            data-testid="begin-exam"
            onClick={async () => {
              setBusy(true);
              await beginExam();
            }}
          >
            Begin exam
            <Icon name="arrow" />
          </button>
          <span class="spacer" />
          <button class="link-btn" onClick={() => navigate('/calibrate')} disabled={!codeOk || !hasRecognition} data-testid="calibrate">
            Tune to my voice first (1 minute)
          </button>
        </div>
      </section>
    </main>
  );
}
