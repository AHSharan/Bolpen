import { useEffect, useRef, useState } from 'preact/hooks';
import { extractDigits } from '../../interpreter/numbers';
import { navigate } from '../../router';
import { hasRecognition, recognitionSharesMic, UNSUPPORTED_MESSAGE } from '../../speech/support';
import { askCamera, cameraNote, cameraState } from '../../state/camera';
import { engine, mic, startListening } from '../../state/exam';
import { asSignedIn } from '../../state/account';
import { compensatoryMinutes, loadSetup, saveSetup, serverConfig } from '../../state/setup';
import { matchCode, spokenName, spokenRoll } from '../../state/voice-match';
import { useVoiceNav } from '../../state/voice-nav';
import { beginExam } from '../begin';
import { AppHeader } from '../components/AppHeader';
import { Icon } from '../components/Icon';
import { MicMeter } from '../components/MicMeter';
import { OfflineReady, paperLangs } from '../components/OfflineReady';
import { VoiceBar } from '../components/VoiceBar';
import { paperTitleLang } from '../i18n';

const noAssist = { spellcheck: false, autocomplete: 'off', autocorrect: 'off', autocapitalize: 'off' } as const;

// Joining an exam by voice: the screen listens from the start, the student says the code, checks
// their details and says "begin exam". Typing and the button still work for the invigilator.
export function Start() {
  // An exam set by the centre has no code: it starts from the exam room, never from here.
  const [setup, setSetup] = useState(() => {
    const s = loadSetup();
    return !s || s.centre ? null : asSignedIn(s);
  });
  const [code, setCode] = useState('');
  const [codeOk, setCodeOk] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [micState, setMicState] = useState<'idle' | 'asking' | 'ok' | 'denied' | 'none'>(mic.ready.value ? 'ok' : 'idle');
  const [busy, setBusy] = useState(false);
  // Digits said so far, when a code is said in two goes ("7 2" … "6 8").
  const partial = useRef('');
  // What the voice commands read: kept current at once, so words said in the moment before the
  // screen redraws see the code as accepted.
  const live = useRef({ codeOk, setup });
  live.current.setup = setup;
  const listening = engine.state.value !== 'off' && engine.state.value !== 'error';
  const cam = cameraState.value;
  const cameraWanted = !!setup?.camera && cam !== 'on';

  // Listen straight away when the microphone is already allowed (the invigilator allowed it, or
  // the student came here by voice); otherwise one click on Allow does it.
  useEffect(() => {
    if (!hasRecognition || !setup || engine.state.value !== 'off') return;
    void navigator.permissions
      ?.query({ name: 'microphone' as PermissionName })
      .then((p) => {
        if (p.state !== 'granted') return;
        setMicState('ok');
        void startListening();
      })
      .catch(() => {});
  }, []);

  function accept(digits: string) {
    live.current.codeOk = true;
    setCode(digits);
    setCodeOk(true);
    setMsg(null);
    partial.current = '';
  }

  async function begin() {
    if (busy) return;
    setBusy(true);
    await beginExam();
  }

  function setDetails(change: { candidateName?: string; roll?: string }) {
    const next = { ...live.current.setup!, ...change };
    live.current.setup = next;
    saveSetup(next);
    setSetup(next);
  }

  useVoiceNav(
    setup
      ? [
          {
            say: ['begin exam', 'begin the exam', 'start exam', 'start the exam', 'begin', 'start my exam', 'yes begin'],
            hint: codeOk ? 'Begin exam' : undefined,
            run: () => {
              if (!live.current.codeOk) return 'First say the start code from your invigilator.';
              void begin();
              return 'Starting your exam.';
            },
          },
          {
            sayWith: ['my name is', 'name is', 'my name', 'change my name to', 'name'],
            hint: codeOk ? 'My name is …' : undefined,
            run: (rest) => {
              if (!live.current.codeOk) return 'First say the start code from your invigilator.';
              const name = spokenName(rest);
              if (!name) return 'Say "my name is" and then your name.';
              setDetails({ candidateName: name });
              return `Name: ${name}. If that is right, say "begin exam".`;
            },
          },
          {
            sayWith: ['my roll number is', 'roll number is', 'my roll number', 'roll number', 'my roll is', 'roll no', 'roll'],
            hint: codeOk ? 'My roll number is …' : undefined,
            run: (rest) => {
              if (!live.current.codeOk) return 'First say the start code from your invigilator.';
              const roll = spokenRoll(rest);
              if (!roll) return 'Say "my roll number is" and then the number.';
              setDetails({ roll });
              return `Roll number: ${roll.split('').join(' ')}. If that is right, say "begin exam".`;
            },
          },
          {
            say: ['turn on the camera', 'turn on camera', 'turn the camera on', 'camera on', 'start the camera', 'allow the camera'],
            hint: cameraWanted ? 'Turn on the camera' : undefined,
            run: () => {
              if (!live.current.setup?.camera) return 'This exam does not use the camera.';
              void askCamera();
              return 'Turning on the camera. Choose Allow if the browser asks.';
            },
          },
          {
            say: ['tune to my voice', 'tune to my voice first', 'calibrate', 'tune my voice'],
            run: () => {
              if (!live.current.codeOk) return 'First say the start code from your invigilator.';
              navigate('/calibrate#exam');
            },
          },
          {
            hint: codeOk ? undefined : 'My code is …',
            run: () => undefined,
            // The code, said on its own or after "my code is", in one go or two.
            listen: (said) => {
              if (live.current.codeOk) return null;
              const r = matchCode(said, setup.code, partial.current);
              if (!r) return null;
              if (r.ok) {
                accept(r.digits);
                return { text: 'Code accepted. Check your details, then say "begin exam".', ok: true };
              }
              const spaced = r.digits.split('').join(' ');
              if (r.digits.length < setup.code.length) {
                partial.current = r.digits;
                setCode(r.digits);
                return { text: `Heard ${spaced}. Carry on with the rest of the code.`, ok: true };
              }
              partial.current = '';
              setCode('');
              const text = `Heard ${spaced}. That is not the code for this exam. Say it again, one number at a time.`;
              setMsg(text);
              return { text, ok: false };
            },
          },
        ]
      : [],
    [codeOk, setup, cameraWanted],
  );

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

  function typed(value: string) {
    const digits = extractDigits(value).slice(0, setup!.code.length);
    setCode(digits);
    const ok = digits === setup!.code;
    live.current.codeOk = ok;
    setCodeOk(ok);
    if (digits.length < setup!.code.length) return;
    setMsg(ok ? null : 'That code does not match this session. Check it with your invigilator.');
  }

  async function allowMic() {
    setMicState('asking');
    try {
      await mic.open();
      // A phone: permission is granted now; release the microphone for speech recognition.
      if (!recognitionSharesMic()) mic.close();
      setMicState('ok');
      void startListening();
    } catch (e: any) {
      setMicState(e?.name === 'NotFoundError' ? 'none' : 'denied');
    }
  }

  const comp = compensatoryMinutes(setup.durationMin, setup.compensatory);
  const step = codeOk ? 2 : 1;

  return (
    <main class="screen narrow has-voicebar">
      <AppHeader />
      <section class="card stack start-card">
        <div>
          <h1>Start your exam</h1>
          <p class="muted" style={{ margin: 0 }}>
            <span lang={paperTitleLang(setup.paper)}>{setup.paper.title}</span> · {setup.paper.questions.length} questions · {setup.durationMin + comp} minutes
            {comp ? ` (includes ${comp} compensatory)` : ''}
            {hasRecognition ? ' · everything here can be done by voice' : ''}
          </p>
        </div>

        <hr class="rule" />

        {/* 1. The code */}
        <div class={`check-row join-step${codeOk ? ' ok' : ' now'}`} data-testid="step-code">
          <span class="dot">{codeOk ? <Icon name="check" /> : '1'}</span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <label class="field" htmlFor="code" style={{ margin: 0 }}>
              {codeOk ? 'Start code accepted' : 'Say the start code from your invigilator'}
            </label>
            <div class="small muted">{codeOk ? '' : 'One number at a time, for example "my code is 4 7 1 9". Or type it.'}</div>
            <div class="row" style={{ marginTop: '8px' }}>
              <input
                id="code"
                type="text"
                inputMode="numeric"
                class="code-input"
                {...noAssist}
                value={code}
                maxLength={setup.code.length}
                aria-label="Start code"
                data-testid="code-input"
                onInput={(e) => typed(e.currentTarget.value)}
              />
              {serverConfig.value.demoMode && (
                <p class="small faint" style={{ margin: 0 }} data-testid="demo-code-start">
                  Demo code: <strong class="mono">{setup.code}</strong>
                </p>
              )}
            </div>
          </div>
        </div>

        {/* 2. The student's details */}
        <div class={`check-row join-step${step === 2 ? ' now' : ''}`} data-testid="step-details">
          <span class="dot">2</span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <strong>Check your details</strong>
            <div class="join-details" data-testid="join-details">
              <span data-testid="join-name">{setup.candidateName || '(no name yet)'}</span> · Roll <span class="mono" data-testid="join-roll">{setup.roll || '(none yet)'}</span>
            </div>
            <div class="small muted">Not right? Say "my name is …" or "my roll number is …".</div>
          </div>
        </div>

        {setup.camera && (
          <div class={`check-row${cam === 'on' ? ' ok' : ''}`} data-testid="step-camera">
            <span class="dot">
              <Icon name={cam === 'on' ? 'check' : 'shield'} />
            </span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <strong>This exam uses your camera</strong>
              <div class="small muted" data-testid="camera-note">
                {cam === 'on'
                  ? 'Camera on.'
                  : cam === 'denied'
                    ? 'Not allowed. Your invigilator will see that the camera is off.'
                    : cam === 'none'
                      ? 'No camera found. Your invigilator will see that the camera is off.'
                      : cam === 'asking'
                        ? 'Choose Allow in the browser prompt.'
                        : cameraNote(!!setup.centre)}
              </div>
            </div>
            {cam !== 'on' && cam !== 'none' && (
              <button class="btn" onClick={() => void askCamera()} disabled={cam === 'asking'} data-testid="camera-allow">
                Turn on camera
              </button>
            )}
          </div>
        )}

        {/* 3. Begin */}
        <div class={`check-row join-step${step === 2 ? ' now' : ''}`}>
          <span class="dot">3</span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <strong>Say "begin exam"</strong>
            <div class="small muted">The first question is read out. Say "what can I say" at any time.</div>
          </div>
          <button class="btn primary" disabled={!codeOk || busy} data-testid="begin-exam" onClick={() => void begin()}>
            Begin exam
            <Icon name="arrow" />
          </button>
        </div>

        {msg && (
          <p class="notice" role="status" style={{ margin: 0 }} data-testid="start-msg">
            {msg}
          </p>
        )}

        {(!listening || micState !== 'ok') && (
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
                        : 'Allow the microphone once, and everything here is done by voice. Speech is turned into text by your browser.'}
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
        )}

        {!hasRecognition && <p class="notice warn">{UNSUPPORTED_MESSAGE}</p>}

        <OfflineReady langs={paperLangs(setup.paper)} />

        <div class="row">
          <span class="spacer" />
          <button class="link-btn" onClick={() => navigate('/calibrate#exam')} disabled={!codeOk || !hasRecognition} data-testid="calibrate">
            Tune to my voice first (1 minute)
          </button>
        </div>
      </section>
      <VoiceBar />
    </main>
  );
}
