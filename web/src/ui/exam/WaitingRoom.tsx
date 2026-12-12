import { useEffect, useState } from 'preact/hooks';
import { LANGS } from '@shared/langs';
import { initials } from '../../state/account';
import { whenSlashes } from '../../state/centre';
import { announce, mic, session } from '../../state/exam';
import { blocked } from '../../state/lock';
import { recognitionSharesMic } from '../../speech/support';
import { serverConfig } from '../../state/setup';
import { Icon } from '../components/Icon';
import { MicMeter } from '../components/MicMeter';
import { SettingsButton } from '../components/Settings';
import { ExamGuard } from './ExamGuard';
import { HelpOverlay } from './HelpOverlay';
import { examLang, localeFor, stringsFor, whenIn } from '../i18n';
import './cbt.css';

// A centre computer after the candidate logged in and before the invigilator starts the exam: who
// is sitting here, the exam, its start time, what to do and a microphone check. Full screen and locked like
// the exam itself; the exam opens on every computer at once when the invigilator starts it.

type MicCheck = 'idle' | 'asking' | 'ok' | 'denied' | 'none';

export function WaitingRoom() {
  const s = session.value!;
  const h = s.header;
  const centre = s.centre;
  const [clock, setClock] = useState(() => new Date());
  const [micCheck, setMicCheck] = useState<MicCheck>('idle');
  // In the paper's language, with the languages by their own names ("हिंदी"); English as before.
  const lang = examLang(s.paper);
  const tr = stringsFor(lang);
  const langs = [...new Set(s.paper.questions.map((q) => q.lang))].map((l) => (lang === 'en' ? LANGS[l]?.name : LANGS[l]?.native) ?? l).join(', ');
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
    <div class="cbt" inert={blocked.value} data-testid="waiting-room" lang={lang === 'en' ? undefined : lang}>
      <header class="cbt-bar">
        <span class="cbt-centre">{serverConfig.value.centreName}</span>
        <span class="cbt-title">{centre?.title ?? h.paperTitle}</span>
        <span class="cbt-clock mono" aria-label={tr.timeNow}>
          {clock.toLocaleTimeString(localeFor(lang), { hour: 'numeric', minute: '2-digit', second: '2-digit' })}
        </span>
        <SettingsButton />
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
              <dt>{tr.rollNumber}</dt>
              <dd class="mono" data-testid="room-roll">
                {h.candidate.roll}
              </dd>
            </div>
            <div>
              <dt>{tr.exam}</dt>
              <dd>{centre?.title ?? h.paperTitle}</dd>
            </div>
            <div>
              <dt>{tr.paperLanguage}</dt>
              <dd>{langs}</dd>
            </div>
            <div>
              <dt>{tr.answerLanguage}</dt>
              <dd lang={s.ui.lang} data-testid="room-answer-lang">
                {lang === 'en' ? LANGS[s.ui.lang].name : LANGS[s.ui.lang].native}
              </dd>
            </div>
            <div>
              <dt>{tr.duration}</dt>
              <dd data-testid="room-duration">
                {tr.minutes(total)}
                {h.compensatoryMin ? tr.includesCompensatory(h.compensatoryMin) : ''}
              </dd>
            </div>
            {centre?.startsAt && (
              <div>
                <dt>{tr.starts}</dt>
                <dd>{lang === 'en' ? whenSlashes(centre.startsAt) : whenIn(lang, centre.startsAt)}</dd>
              </div>
            )}
          </dl>
          <div class="cbt-before">
            <h2>{tr.beforeYouBegin}</h2>
            <ul>
              {tr.rules.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          </div>
          <div class={`check-row cbt-mic${micCheck === 'ok' ? ' ok' : ''}`} data-testid="room-mic">
            <span class="dot">
              <Icon name={micCheck === 'ok' ? 'check' : 'mic'} />
            </span>
            <div class="cbt-mic-text">
              <strong>{tr.microphone}</strong>
              {micCheck !== 'idle' && (
                <span class="small muted">
                  {micCheck === 'ok' ? tr.micWorking : micCheck === 'denied' ? tr.micBlocked : micCheck === 'none' ? tr.micNone : tr.micAsking}
                </span>
              )}
              {micCheck === 'ok' && recognitionSharesMic() && <MicMeter />}
            </div>
            {(micCheck === 'idle' || micCheck === 'asking') && (
              <button class="btn" onClick={() => void testMic()} disabled={micCheck === 'asking'} data-testid="room-mic-test">
                {tr.testMicrophone}
              </button>
            )}
          </div>
        </section>
      </main>

      <div class="cbt-status" role="status" data-testid="waiting-status">
        <span class="pulse" aria-hidden="true" />
        {tr.waitingForInvigilator}
      </div>
      <div class="sr-only" aria-live="polite" aria-atomic="true">
        {announce.value}
      </div>
      <HelpOverlay />
      <ExamGuard />
    </div>
  );
}
