import { useEffect, useState } from 'preact/hooks';
import { isLang, LANG_CODES, LANGS, type Lang } from '@shared/langs';
import { route } from '../../router';
import { COMPARE_SENTENCES } from '../../speech/compare-sentences';
import { downloadBytes, downloadVoice, piperProgress, piperStored, piperSupported, progressText, refreshStored } from '../../speech/piper';
import { mb, piperChoice, piperVoicesFor } from '../../speech/piper-voices';
import { sayable } from '../../speech/reading';
import { speakWith, speaking, stopSpeaking, voicesFor } from '../../speech/speaker';
import { voiceLabel } from '../../speech/voices';
import { forgetMisread, misreadReport, misreads, noteMisread } from '../../state/misread';
import { AppHeader } from '../components/AppHeader';
import { Icon } from '../components/Icon';

// Compare voices: real exam sentences in each language, each with a play button for every
// voice that can read it (Piper's and the browser's), the sentence as written and as it will be
// said, and "This was read wrongly" to note a sentence a voice got wrong.

interface VoiceChoice {
  /** "piper:<id>" or the browser voice's name. */
  id: string;
  name: string;
  /** A Piper voice not yet on this laptop: its download size. */
  download: string | null;
}

export function Voices() {
  const fromRoute = route.value.split('#')[1] ?? '';
  const [lang, setLang] = useState<Lang>(isLang(fromRoute) ? fromRoute : 'en');
  const [browser, setBrowser] = useState<SpeechSynthesisVoice[]>([]);
  const [last, setLast] = useState<{ text: string; voice: VoiceChoice } | null>(null);
  const [status, setStatus] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    void refreshStored();
    return () => stopSpeaking();
  }, []);
  useEffect(() => {
    let alive = true;
    void voicesFor(lang).then((v) => alive && setBrowser(v));
    setLast(null);
    setStatus('');
    return () => {
      alive = false;
    };
  }, [lang]);

  const pipers = piperSupported() ? piperVoicesFor(lang) : [];
  const choices: VoiceChoice[] = [
    ...pipers.map((v) => ({ id: piperChoice(v), name: v.name, download: piperStored.value.has(v.id) ? null : mb(downloadBytes(v)) })),
    ...browser.map((v) => ({ id: v.name, name: voiceLabel(v), download: null })),
  ];
  const progress = piperProgress.value?.voice.lang === lang ? piperProgress.value : null;

  async function play(text: string, voice: VoiceChoice) {
    setLast({ text, voice });
    setStatus('');
    if (!(await speakWith(text, lang, voice.id))) setStatus(`${voice.name} could not read this on this laptop.`);
  }

  async function download(id: string) {
    const v = pipers.find((p) => piperChoice(p) === id);
    if (v && !(await downloadVoice(v))) setStatus(`${v.name} could not be downloaded. Check the internet and try again.`);
  }

  const noted = misreads.value;

  return (
    <main class="screen voices">
      <AppHeader />
      <h1>Compare voices</h1>

      <div class="voices-bar">
        <fieldset class="set-group">
          <legend>Language</legend>
          <div class="set-opts">
            {LANG_CODES.map((l) => (
              <label key={l} class={`set-opt${l === lang ? ' on' : ''}`}>
                <input type="radio" name="voices-lang" value={l} checked={l === lang} onChange={() => setLang(l)} data-testid={`voices-lang-${l}`} />
                {LANGS[l].name}
                {l !== 'en' && <span lang={l}> · {LANGS[l].native}</span>}
              </label>
            ))}
          </div>
        </fieldset>
        <button class="btn" onClick={() => stopSpeaking()} disabled={!speaking.value} data-testid="voices-stop">
          Stop
        </button>
      </div>

      {choices.some((c) => c.download) && (
        <div class="voices-downloads">
          {choices
            .filter((c) => c.download)
            .map((c) => (
              <button key={c.id} class="btn" onClick={() => void download(c.id)} disabled={!!progress} data-testid="voices-download">
                <Icon name="download" /> Download {c.name} ({c.download})
              </button>
            ))}
          {progress && (
            <span class="small muted" data-testid="voices-progress">
              {progressText(progress)}
            </span>
          )}
        </div>
      )}
      {!choices.length && <p class="notice">No voice on this laptop can read {LANGS[lang].name}.</p>}
      <p class="small voices-status" role="status" data-testid="voices-status">
        {status}
      </p>

      <ol class="voices-list">
        {COMPARE_SENTENCES[lang].map((text, i) => {
          const mine = last?.text === text ? last.voice : null;
          return (
            <li key={text} class="card voices-item" data-testid="voices-sentence">
              <p class="voices-written" lang={lang}>
                {text}
              </p>
              <p class="voices-said small" lang={lang} data-testid="voices-said">
                <span class="muted">Said as: </span>
                {sayable(text, lang)}
              </p>
              <div class="voices-play">
                {choices.map((c, k) => (
                  <button
                    key={c.id}
                    class={`btn small${mine?.id === c.id ? ' primary' : ''}`}
                    onClick={() => void play(text, c)}
                    disabled={!!c.download}
                    aria-label={`Play with ${c.name}`}
                    data-voice={c.id}
                    data-testid={`voices-play-${i}-${k}`}
                  >
                    <Icon name="play" /> {c.name}
                  </button>
                ))}
                <button
                  class="btn small quiet"
                  disabled={!mine}
                  onClick={() => mine && noteMisread({ lang, text, said: sayable(text, lang), voice: mine.id, voiceName: mine.name })}
                  data-testid={`voices-wrong-${i}`}
                >
                  <Icon name="flag" /> This was read wrongly
                </button>
              </div>
            </li>
          );
        })}
      </ol>

      {noted.length > 0 && (
        <section class="card stack voices-noted" aria-labelledby="voices-noted-h" data-testid="voices-noted">
          <h2 id="voices-noted-h">Read wrongly ({noted.length})</h2>
          <ul>
            {noted.map((m) => (
              <li key={`${m.voice}|${m.text}`}>
                <span lang={m.lang}>{m.text}</span> <span class="muted small">· {m.voiceName}</span>{' '}
                <button class="link-btn" onClick={() => forgetMisread(m)}>
                  Remove
                </button>
              </li>
            ))}
          </ul>
          <div class="row">
            <button
              class="btn"
              onClick={() =>
                void navigator.clipboard?.writeText(misreadReport(noted)).then(
                  () => setCopied(true),
                  () => setCopied(false),
                )
              }
              data-testid="voices-copy"
            >
              Copy the list
            </button>
            {copied && (
              <span class="small muted" role="status">
                Copied
              </span>
            )}
          </div>
        </section>
      )}
    </main>
  );
}
