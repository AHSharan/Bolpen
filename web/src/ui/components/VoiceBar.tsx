import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { hasRecognition } from '../../speech/support';
import { engine, startListening } from '../../state/exam';
import { handleNav, navAsk, navCommands, navConfirm, navHelpOpen, navMessage, navPaused, navTake } from '../../state/voice-nav';
import { Icon } from './Icon';
import { PanelVoice } from './PanelVoice';

/** The bar's height, its distance from the bottom of the window, and a gap above it. */
export const roomFor = (height: number) => Math.ceil(height) + 16 + 24;

/**
 * Every page keeps as much room at its end as the bar takes (it grows with long hints, large
 * print and the typing box), so it never covers the last button or heading: see --voicebar-room.
 */
function useRoomFor(bar: { current: HTMLElement | null }, docked: boolean) {
  useLayoutEffect(() => {
    const el = bar.current;
    if (!el || docked) return;
    const root = document.documentElement.style;
    const measure = () => root.setProperty('--voicebar-room', `${roomFor(el.offsetHeight)}px`);
    measure();
    const watch = typeof ResizeObserver === 'function' ? new ResizeObserver(measure) : null;
    watch?.observe(el);
    return () => {
      watch?.disconnect();
      root.removeProperty('--voicebar-room');
    };
  }, []);
}

/**
 * The bar at the bottom of the student screens that are not for writing: the microphone, what
 * was heard and what it did, and what can be said here. Typing a command works the same way,
 * for anyone without a microphone.
 */
/** `docked`: the bar has its own row on the page, so the page need not leave room for it. */
export function VoiceBar({ docked = false }: { docked?: boolean } = {}) {
  const bar = useRef<HTMLElement>(null);
  useRoomFor(bar, docked);
  const cmds = navCommands.value ?? [];
  const [typing, setTyping] = useState(!hasRecognition);
  const [text, setText] = useState('');
  const off = engine.state.value === 'off';
  const paused = navPaused.value;
  const msg = navMessage.value;
  // A question waiting for an answer: "yes delete", or a new notebook's name.
  const ask = navTake.value ?? navConfirm.value ?? navAsk.value;
  const hints = cmds.filter((c) => c.hint).map((c) => c.hint!);
  return (
    <>
      <footer class={`voicebar no-print${docked ? ' docked' : ''}`} ref={bar} data-testid="voicebar">
        <div class="voicebar-row">
          {off && hasRecognition ? (
            <button class="btn primary" onClick={() => void startListening()} data-testid="voice-on">
              <Icon name="mic" /> Turn on voice
            </button>
          ) : hasRecognition ? (
            <button
              class={`voice-orb${paused ? ' paused' : ''}`}
              onClick={() => (navPaused.value = !paused)}
              aria-label={paused ? 'Start listening' : 'Stop listening'}
              title={paused ? 'Start listening' : 'Stop listening'}
              data-testid="voice-orb"
            >
              <Icon name={paused ? 'micOff' : 'mic'} />
            </button>
          ) : null}
          <div class="voicebar-mid" aria-live="polite">
            {ask ? (
              <p class="voice-ask" data-testid="voice-ask">
                {ask.text}
              </p>
            ) : engine.interim.value && !paused ? (
              <p>
                <span class="interim">{engine.interim.value}</span>
              </p>
            ) : msg ? (
              <p class={msg.ok ? '' : 'voice-miss'} data-testid="voice-result">
                {msg.text.startsWith('Heard "') || !msg.heard ? msg.text : `Heard "${msg.heard}" → ${msg.text}`}
              </p>
            ) : (
              <p class="muted">{paused ? 'Paused. Say "start listening" to carry on.' : off && hasRecognition ? 'Turn on voice to do everything here by speaking.' : 'Listening. Say any button\'s words.'}</p>
            )}
            {navTake.value ? (
              // Only its own answers count now, so the page's commands are not offered.
              <p class="hints">
                Say <b>"stop"</b> to type instead.
              </p>
            ) : hints.length > 0 && (
              <p class="hints">
                You can say:{' '}
                {hints.map((h, i) => (
                  <>
                    {i ? ' · ' : ''}
                    <b>"{h}"</b>
                  </>
                ))}
              </p>
            )}
          </div>
          <button class="icon-btn" onClick={() => (navHelpOpen.value = true)} aria-label="What can I say?" title="What can I say?">
            <Icon name="help" />
          </button>
          <button class="icon-btn" onClick={() => setTyping(!typing)} aria-pressed={typing} aria-label="Type a command" title="Type a command" data-testid="voice-type-toggle">
            <Icon name="keyboard" />
          </button>
        </div>
        {typing && (
          <form
            class="voicebar-type"
            onSubmit={(e) => {
              e.preventDefault();
              const t = text.trim();
              if (!t) return;
              setText('');
              void handleNav(t);
            }}
          >
            <input type="text" value={text} onInput={(e) => setText(e.currentTarget.value)} placeholder='Type a command, e.g. "open physics"' aria-label="Type a command" data-testid="voice-type" />
            <button class="btn primary" type="submit">
              Do it
            </button>
          </form>
        )}
      </footer>
      {navHelpOpen.value && <NavHelp />}
    </>
  );
}

/** Everything that can be said on this screen. */
function NavHelp() {
  const cmds = navCommands.value ?? [];
  const lines = cmds
    .map((c) => ({ main: c.hint ?? c.say?.[0] ?? (c.sayWith ? `${c.sayWith[0]} …` : ''), alt: [...(c.say ?? []).slice(c.hint ? 0 : 1, 3), ...(c.sayWith ?? []).slice(0, 2).map((p) => `${p} …`)] }))
    .filter((l) => l.main);
  return (
    <div class="overlay" role="dialog" aria-modal="true" aria-label="What you can say here" onClick={(e) => e.target === e.currentTarget && (navHelpOpen.value = false)}>
      <div class="panel" data-testid="nav-help">
        <div class="row" style={{ marginBottom: '14px' }}>
          <h2 style={{ margin: 0 }}>What you can say here</h2>
          <span class="spacer" />
          <button class="btn" onClick={() => (navHelpOpen.value = false)} autoFocus>
            Close (say "close help")
          </button>
        </div>
        <PanelVoice panel="help" />
        <p class="small muted">Say the words on any button. Where you see …, say a name: "open Physics".</p>
        <ul class="nav-help-list">
          {lines.map((l) => (
            <li key={l.main}>
              <strong>{l.main}</strong>
              {l.alt.length > 0 && <span class="alt"> · {l.alt.join(' · ')}</span>}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
