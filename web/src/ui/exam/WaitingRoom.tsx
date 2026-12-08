import { useEffect, useState } from 'preact/hooks';
import { LANGS } from '@shared/langs';
import { initials } from '../../state/account';
import { timeText, whenText } from '../../state/centre';
import { mic, session } from '../../state/exam';
import { blocked } from '../../state/lock';
import { recognitionSharesMic } from '../../speech/support';
import { serverConfig } from '../../state/setup';
import { Icon } from '../components/Icon';
import { MicMeter } from '../components/MicMeter';
import { ExamGuard } from './ExamGuard';
import './cbt.css';

// A centre computer after the candidate logged in and before the invigilator starts the exam: who
// is sitting here, the exam, how to answer, a microphone check. Full screen and locked like the
// exam itself; the exam opens on every computer at once when the invigilator starts it.

type MicCheck = 'idle' | 'asking' | 'ok' | 'denied' | 'none';

export function WaitingRoom() {
  const s = session.value!;
  const h = s.header;
  const centre = s.centre;
  const [clock, setClock] = useState(() => new Date());
  const [micCheck, setMicCheck] = useState<MicCheck>('idle');
  const langs = [...new Set(s.paper.questions.map((q) => q.lang))].map((l) => LANGS[l]?.name ?? l).join(', ');
  const total = h.durationMin + h.compensatoryMin;

  useEffect(() => {
    const t = setInterval(() => setClock(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  async function testMic() {
    setMicCheck('asking');
    try {
      await mic.open();
      // A phone gives the microphone to speech recognition: nothing to show here.
      if (!recognitionSharesMic()) mic.close();
      setMicCheck('ok');
    } catch (e: any) {
      setMicCheck(e?.name === 'NotFoundError' ? 'none' : 'denied');
    }
  }

  return (
    <div class="cbt" inert={blocked.value} data-testid="waiting-room">
      <header class="cbt-bar">
        <span class="cbt-centre">{serverConfig.value.centreName}</span>
        <span class="cbt-title">{centre?.title ?? h.paperTitle}</span>
        <span class="cbt-clock mono" aria-label="Time now">
          {clock.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', second: '2-digit' })}
        </span>
      </header>

      <main class="cbt-main" id="main">
        <section class="cbt-card cbt-candidate" aria-labelledby="candidate-name">
          <span class="cbt-avatar" aria-hidden="true">
            {initials(h.candidate.name)}
          </span>
          <h1 id="candidate-name" data-testid="room-name">
            {h.candidate.name}
          </h1>
          <dl class="cbt-facts">
            <div>
              <dt>Roll number</dt>
              <dd class="mono" data-testid="room-roll">
                {h.candidate.roll}
              </dd>
            </div>
            <div>
              <dt>Exam</dt>
              <dd>{centre?.title ?? h.paperTitle}</dd>
            </div>
            <div>
              <dt>Paper language</dt>
              <dd>{langs}</dd>
            </div>
            <div>
              <dt>Duration</dt>
              <dd data-testid="room-duration">
                {total} min{h.compensatoryMin ? ` (includes ${h.compensatoryMin} min compensatory time)` : ''}
              </dd>
            </div>
            {centre?.startsAt && (
              <div>
                <dt>Starts</dt>
                <dd>{whenText(centre.startsAt)}</dd>
              </div>
            )}
          </dl>
        </section>

        <section class="cbt-card" aria-labelledby="before-h">
          <h2 id="before-h">Before you begin</h2>
          <ul class="cbt-rules">
            <li>Answer by speaking. Bolpen writes exactly what you say.</li>
            <li>Say "help" at any time to see the commands.</li>
            <li>Say "next question" or "go to question 3" to move between questions.</li>
            <li>Say "submit exam" when you have finished.</li>
            <li>Need help? Raise your hand. Do not leave this window: the exam locks.</li>
          </ul>
          <div class={`check-row cbt-mic${micCheck === 'ok' ? ' ok' : ''}`} data-testid="room-mic">
            <span class="dot">
              <Icon name={micCheck === 'ok' ? 'check' : 'mic'} />
            </span>
            <div class="cbt-mic-text">
              <strong>Microphone</strong>
              <span class="small muted">
                {micCheck === 'ok'
                  ? recognitionSharesMic()
                    ? 'Working. Speak and watch the bar move.'
                    : 'Allowed.'
                  : micCheck === 'denied'
                    ? 'Blocked. Raise your hand.'
                    : micCheck === 'none'
                      ? 'No microphone found. Raise your hand.'
                      : micCheck === 'asking'
                        ? 'Choose Allow in the browser prompt.'
                        : 'Check it before the exam starts.'}
              </span>
              {micCheck === 'ok' && recognitionSharesMic() && <MicMeter />}
            </div>
            {(micCheck === 'idle' || micCheck === 'asking') && (
              <button class="btn" onClick={() => void testMic()} disabled={micCheck === 'asking'} data-testid="room-mic-test">
                Test microphone
              </button>
            )}
          </div>
        </section>
      </main>

      <div class="cbt-status" role="status" data-testid="waiting-status">
        <span class="pulse" aria-hidden="true" />
        Waiting for the invigilator to start the exam.
        {centre?.startsAt && new Date(centre.startsAt) > clock && <span class="muted"> Scheduled for {timeText(centre.startsAt)}.</span>}
      </div>
      <ExamGuard />
    </div>
  );
}
