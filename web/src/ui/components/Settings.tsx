import { useEffect, useRef, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import {
  FONT_NAME,
  FONTS,
  LINE_SPACINGS,
  PAPER_NAME,
  PAPERS,
  PICTURE_DESCRIPTIONS,
  PICTURE_NAME,
  TEXT_SIZE_NAME,
  TEXT_SIZES,
  THEME_NAME,
  THEMES,
} from '@shared/access';
import type { AccessProfile } from '@shared/access';
import { LANGS, type Lang } from '@shared/langs';
import { allowedLangs } from '../../state/languages';
import { navigate, route } from '../../router';
import { bestVoiceLabel, chooseRate, chooseReadingVoice, voicesFor } from '../../speech/speaker';
import {
  downloadBytes,
  ENGINE_BYTES,
  engineStored,
  piperProgress,
  piperStored,
  piperSupported,
  progressText,
  refreshStored,
  removeVoice,
} from '../../speech/piper';
import { mb, piperChoice, PIPER_VOICES, piperVoicesFor, type PiperVoice } from '../../speech/piper-voices';
import { recognitionSharesMic } from '../../speech/support';
import { voiceLabel } from '../../speech/voices';
import { onDeviceAvailability } from '../../speech/engine';
import { engine, helpOpen, mic, onDeviceStatus, session, setAnswerLanguage, settingsChanged, settingsFixed, toggleOnDevice } from '../../state/exam';
import { loadSetup, saveSetup } from '../../state/setup';
import { blocked } from '../../state/lock';
import {
  answerSize,
  ANSWER_MAX,
  ANSWER_MIN,
  colourSafe,
  focusMode,
  font,
  isDark,
  lineSpacing,
  nudgeAnswerSize,
  paper,
  pictureDescriptions,
  readAloud,
  reduceMotion,
  setTextSize,
  settingsOpen,
  speechRate,
  textSize,
  theme,
  voiceChoice,
} from '../../state/prefs';
import { navHelpOpen } from '../../state/voice-nav';
import { Icon } from './Icon';
import { MicMeter } from './MicMeter';
import { PanelVoice } from './PanelVoice';
import { SpeechEngineChoice } from './SpeechEngineChoice';
import './settings.css';

// One place for every setting: Display, Reading and Voice. A panel at the side of the screen,
// opened with the gear on every screen or by saying "settings". Everything applies at once.

/** The gear: opens Settings. */
export function SettingsButton() {
  return (
    <button
      class="icon-btn"
      onClick={() => (settingsOpen.value = true)}
      aria-label="Settings"
      title='Settings (say "settings")'
      aria-haspopup="dialog"
      aria-expanded={settingsOpen.value}
      data-testid="settings-open"
    >
      <Icon name="gear" />
    </button>
  );
}

const SWATCH: Record<(typeof PAPERS)[number], string> = { white: '#ffffff', cream: '#f5ead0', peach: '#f6d5b5', yellow: '#f6ee9e', blue: '#c9def1' };
const RATES = [0.75, 0.9, 1, 1.15, 1.3, 1.5];

/** A row of choices, one of which is on (radio buttons: arrow keys move between them). */
function Choice<T extends string | number>({
  label,
  name,
  value,
  options,
  onPick,
  disabled,
  render,
}: {
  label: string;
  name: string;
  value: T;
  options: readonly T[];
  onPick: (v: T) => void;
  disabled?: boolean;
  render?: (v: T) => ComponentChildren;
}) {
  return (
    <fieldset class="set-group" disabled={disabled} data-testid={`set-${name}`}>
      <legend>{label}</legend>
      <div class="set-opts">
        {options.map((o) => (
          <label key={String(o)} class={`set-opt${o === value ? ' on' : ''}`}>
            <input type="radio" name={`set-${name}`} value={String(o)} checked={o === value} onChange={() => onPick(o)} data-testid={`set-${name}-${o}`} />
            {render ? render(o) : String(o)}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function Check({ label, on, onChange, disabled, testid }: { label: string; on: boolean; onChange: (on: boolean) => void; disabled?: boolean; testid: string }) {
  return (
    <label class="toggle set-check">
      <input type="checkbox" checked={on} disabled={disabled} onChange={(e) => onChange(e.currentTarget.checked)} data-testid={testid} />
      {label}
    </label>
  );
}

type MicCheck = 'idle' | 'asking' | 'ok' | 'denied' | 'none';

/** The Settings panel itself, once for the whole app. */
export function SettingsPanel() {
  const ref = useRef<HTMLDialogElement>(null);
  const open = settingsOpen.value;
  const s = session.value;
  const here = route.value.split('#')[0];
  // In an exam (the waiting room too) or a notebook; writing once it has started: the exam's own settings show too.
  const inExam = !!s && !s.submitted && (here === '/exam' || here === '/notebook');
  const writing = inExam && !s!.waiting;
  const exam = inExam && s!.header.kind !== 'notebook';
  const fixed = writing && settingsFixed(s);
  const lang: Lang = writing ? s!.ui.lang : 'en';
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [micCheck, setMicCheck] = useState<MicCheck>('idle');
  // The microphone opened only for the test here is closed again with the panel.
  const micOpenedHere = useRef(false);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      d.showModal?.();
      setMicCheck('idle');
    } else if (!open && d.open) d.close?.();
    if (!open && micOpenedHere.current) {
      micOpenedHere.current = false;
      if (engine.state.value === 'off') mic.close();
    }
  }, [open]);

  // The voices that read the language being written, and the voices saved on this laptop.
  useEffect(() => {
    if (open) void voicesFor(lang).then(setVoices);
  }, [open, lang]);
  useEffect(() => {
    if (open) void refreshStored();
  }, [open]);

  // A locked exam covers everything, Settings too.
  useEffect(() => {
    if (blocked.value && settingsOpen.peek()) settingsOpen.value = false;
  }, [blocked.value]);

  /** A change made here; in an exam it goes in the record. */
  const change = (c: AccessProfile, apply: () => void) => {
    apply();
    if (exam) void settingsChanged(c);
  };

  async function testMic() {
    setMicCheck('asking');
    try {
      if (!mic.track) {
        await mic.open();
        micOpenedHere.current = true;
      }
      setMicCheck('ok');
    } catch (e: any) {
      setMicCheck(e?.name === 'NotFoundError' ? 'none' : 'denied');
    }
  }

  // Piper's natural voices first (saved on this laptop, or the size to download), then the browser's.
  const pipers = piperSupported() ? piperVoicesFor(lang) : [];
  const choice = voiceChoice.value[lang] ?? '';
  const voiceValue = pipers.some((v) => piperChoice(v) === choice) || voices.some((v) => v.name === choice) ? choice : '';
  const progress = piperProgress.value?.voice.lang === lang ? piperProgress.value : null;
  const saved = PIPER_VOICES.filter((v) => piperStored.value.has(v.id));

  /** Removes a saved voice; a language that chose it goes back to the best available voice. */
  async function removeSaved(v: PiperVoice) {
    await removeVoice(v);
    if (voiceChoice.value[v.lang] === piperChoice(v)) {
      const next = { ...voiceChoice.value };
      delete next[v.lang];
      voiceChoice.value = next;
    }
  }
  const rates = RATES.includes(speechRate.value) ? RATES : [...RATES, speechRate.value].sort((a, b) => a - b);

  return (
    <dialog
      ref={ref}
      class="settings"
      aria-labelledby="settings-title"
      onClose={() => (settingsOpen.value = false)}
      onClick={(e) => e.target === e.currentTarget && (settingsOpen.value = false)}
      data-testid="settings"
    >
      {open && (
        <div class="settings-in">
          <header class="settings-head">
            <h2 id="settings-title">Settings</h2>
            <button
              class="icon-btn"
              onClick={() => (settingsOpen.value = false)}
              aria-label="Close settings"
              title='Close (say "close settings")'
              data-testid="settings-close"
            >
              <span aria-hidden="true" class="settings-x">
                ×
              </span>
            </button>
            <PanelVoice panel="settings" />
          </header>
          {fixed && (
            <p class="notice small" role="status" data-testid="settings-fixed">
              Set for this exam. Text size and reading speed can still change.
            </p>
          )}

          {writing && (
            // Only the languages this exam allows. The reading voice below follows the one chosen.
            <section class="settings-sec set-langs" aria-labelledby="set-language">
              <h3 id="set-language">Language</h3>
              <Choice
                label="Answer language"
                name="lang"
                value={lang}
                options={allowedLangs(s)}
                onPick={(l) => void setAnswerLanguage(l)}
                render={(l) => (
                  <span lang={l}>
                    {LANGS[l].native}
                    {l !== 'en' && <span class="muted"> · {LANGS[l].name}</span>}
                  </span>
                )}
              />
            </section>
          )}

          <section class="settings-sec" aria-labelledby="set-display">
            <h3 id="set-display">Display</h3>
            <Choice
              label="Theme"
              name="theme"
              value={theme.value}
              options={THEMES}
              disabled={fixed}
              onPick={(t) => change({ theme: t }, () => (theme.value = t))}
              render={(t) => THEME_NAME[t]}
            />
            <Choice
              label="Paper colour"
              name="paper"
              value={paper.value}
              options={PAPERS}
              disabled={fixed}
              onPick={(p) =>
                change({ paper: p }, () => {
                  paper.value = p;
                  // The paper shows in the light and high-contrast themes.
                  if (isDark()) theme.value = 'light';
                })
              }
              render={(p) => (
                <>
                  <span class="swatch" style={{ background: SWATCH[p] }} aria-hidden="true" />
                  {PAPER_NAME[p]}
                </>
              )}
            />
            <Choice
              label="Text size"
              name="text"
              value={textSize.value}
              options={TEXT_SIZES}
              onPick={(t) => change({ textSize: t }, () => setTextSize(t))}
              render={(t) => TEXT_SIZE_NAME[t]}
            />
            {writing && (
              <div class="set-group set-row" role="group" aria-labelledby="set-answer-size">
                <span id="set-answer-size" class="set-label">
                  Answer text
                </span>
                <span class="mono" data-testid="set-answer-size">
                  {answerSize.value} px
                </span>
                <button class="btn small" onClick={() => nudgeAnswerSize(-4)} disabled={answerSize.value <= ANSWER_MIN} aria-label="Smaller answer text">
                  Smaller
                </button>
                <button class="btn small" onClick={() => nudgeAnswerSize(4)} disabled={answerSize.value >= ANSWER_MAX} aria-label="Bigger answer text">
                  Bigger
                </button>
              </div>
            )}
            <Choice
              label="Line spacing"
              name="spacing"
              value={lineSpacing.value}
              options={LINE_SPACINGS}
              disabled={fixed}
              onPick={(l) => change({ lineSpacing: l }, () => (lineSpacing.value = l))}
            />
            <Choice
              label="Font"
              name="font"
              value={font.value}
              options={FONTS}
              disabled={fixed}
              onPick={(f) => change({ font: f }, () => (font.value = f))}
              render={(f) => <span class={f === 'legible' ? 'font-legible' : ''}>{FONT_NAME[f]}</span>}
            />
            <Check
              label="Colour-blind-safe colours"
              on={colourSafe.value}
              disabled={fixed}
              onChange={(on) => change({ colourSafe: on }, () => (colourSafe.value = on))}
              testid="set-colour-safe"
            />
            <Check
              label="Reduce motion"
              on={reduceMotion.value}
              disabled={fixed}
              onChange={(on) => change({ reduceMotion: on }, () => (reduceMotion.value = on))}
              testid="set-reduce-motion"
            />
            {writing && <Check label="Focus mode" on={focusMode.value} onChange={(on) => (focusMode.value = on)} testid="set-focus" />}
          </section>

          <section class="settings-sec" aria-labelledby="set-reading">
            <h3 id="set-reading">Reading</h3>
            <label class="field">
              Reading voice
              <select value={voiceValue} disabled={fixed} onChange={(e) => chooseReadingVoice(lang, e.currentTarget.value || null)} data-testid="set-voice">
                <option value="">{bestVoiceLabel(lang)}</option>
                {pipers.map((v) => (
                  <option key={v.id} value={piperChoice(v)}>
                    {v.name} (natural{piperStored.value.has(v.id) ? '' : `, ${mb(downloadBytes(v))} to download`})
                  </option>
                ))}
                {voices.map((v) => (
                  <option key={v.name} value={v.name}>
                    {voiceLabel(v)}
                  </option>
                ))}
              </select>
            </label>
            {progress && (
              <p class="small muted" data-testid="set-voice-progress">
                {progressText(progress)}
              </p>
            )}
            <label class="field">
              Reading speed
              <select value={String(speechRate.value)} onChange={(e) => chooseRate(Number(e.currentTarget.value), lang)} data-testid="set-rate">
                {rates.map((r) => (
                  <option key={r} value={String(r)}>
                    {r}×
                  </option>
                ))}
              </select>
            </label>
            <Check
              label="Read questions aloud automatically"
              on={readAloud.value}
              disabled={fixed}
              onChange={(on) => change({ readAloud: on }, () => (readAloud.value = on))}
              testid="set-read-aloud"
            />
            <Choice
              label="Picture descriptions"
              name="pictures"
              value={pictureDescriptions.value}
              options={PICTURE_DESCRIPTIONS}
              disabled={fixed}
              onPick={(p) => change({ pictureDescriptions: p }, () => (pictureDescriptions.value = p))}
              render={(p) => PICTURE_NAME[p]}
            />
            {!writing && saved.length > 0 && (
              <div class="set-group" role="group" aria-labelledby="set-saved-title" data-testid="set-saved">
                <span id="set-saved-title" class="set-label">
                  Voices on this laptop
                </span>
                <ul class="set-saved">
                  {saved.map((v) => (
                    <li key={v.id} data-testid={`set-saved-${v.id}`}>
                      <span>
                        {v.name} <span class="muted">· {LANGS[v.lang].name}</span>
                      </span>
                      <span class="muted mono">{mb(v.bytes)}</span>
                      <button class="btn small" onClick={() => void removeSaved(v)} aria-label={`Remove ${v.name}`} data-testid={`set-remove-${v.id}`}>
                        Remove
                      </button>
                    </li>
                  ))}
                  {engineStored.value && (
                    <li>
                      <span>Voice engine</span>
                      <span class="muted mono">{mb(ENGINE_BYTES)}</span>
                      <span />
                    </li>
                  )}
                </ul>
              </div>
            )}
            {!inExam && (
              <button
                class="btn"
                onClick={() => {
                  settingsOpen.value = false;
                  navigate(`/voices#${lang}`);
                }}
                data-testid="set-compare"
              >
                <Icon name="speaker" /> Compare voices
              </button>
            )}
          </section>

          <section class="settings-sec" aria-labelledby="set-voice-title">
            <h3 id="set-voice-title">Voice</h3>
            <div class={`check-row set-mic${micCheck === 'ok' ? ' ok' : ''}`} data-testid="set-mic">
              <span class="dot">
                <Icon name={micCheck === 'ok' ? 'check' : 'mic'} />
              </span>
              <div class="set-mic-text">
                <strong>Microphone</strong>
                {micCheck !== 'idle' && (
                  <span class="small muted" role="status">
                    {micCheck === 'ok'
                      ? 'Working'
                      : micCheck === 'denied'
                        ? 'Blocked by the browser'
                        : micCheck === 'none'
                          ? 'No microphone found'
                          : 'Choose Allow in the browser prompt.'}
                  </span>
                )}
                {micCheck === 'ok' && recognitionSharesMic() && <MicMeter />}
              </div>
              {micCheck !== 'ok' && (
                <button class="btn small" onClick={() => void testMic()} disabled={micCheck === 'asking'} data-testid="set-mic-test">
                  Test microphone
                </button>
              )}
            </div>
            {/* Not while writing in an exam or a notebook: it takes the microphone and the whole page. */}
            {!writing && !fixed && (
              <button
                class="btn"
                onClick={() => {
                  settingsOpen.value = false;
                  navigate('/calibrate');
                }}
                data-testid="set-tune"
              >
                <Icon name="mic" /> Tune to my voice
              </button>
            )}
            <SpeechEngineChoice disabled={fixed} />
            {writing &&
              !engine.eleven.value &&
              (onDeviceStatus.value === 'available' ? (
                <Check label="On-device speech" on={engine.usingOnDevice.value} onChange={() => void toggleOnDevice()} testid="set-on-device" />
              ) : (
                <div class="set-row">
                  <button
                    class="btn"
                    onClick={async () => {
                      const st = await onDeviceAvailability(engine.lang);
                      onDeviceStatus.value = st;
                      const setup = loadSetup();
                      if (setup) saveSetup({ ...setup, onDeviceStatus: st });
                    }}
                    data-testid="set-on-device-check"
                  >
                    Check for on-device speech
                  </button>
                  {onDeviceStatus.value !== 'unknown' && (
                    <span class="small muted" role="status">
                      Not available in this browser
                    </span>
                  )}
                </div>
              ))}
            <button
              class="btn"
              onClick={() => {
                settingsOpen.value = false;
                if (writing) helpOpen.value = true;
                else navHelpOpen.value = true;
              }}
              data-testid="set-help"
            >
              <Icon name="help" /> What can I say?
            </button>
          </section>
        </div>
      )}
    </dialog>
  );
}
