import { useEffect, useState } from 'preact/hooks';
import { motionReduced } from '../../state/prefs';
import { Icon } from '../components/Icon';
import './ink-demo.css';

// The front page's one live example: what a student says appears in grey, then is written in blue
// ink on a ruled line (about 600 ms), three examples in turn. A pause button stops it; with
// reduced motion it is one still example. The moving part is hidden from screen readers, which
// get all three examples as a list.

export interface InkExample {
  said: string;
  wrote: string;
  lang?: string;
  math?: boolean;
}

export const INK_EXAMPLES: InkExample[] = [
  { said: 'light bends when it passes from air into glass full stop', wrote: 'Light bends when it passes from air into glass.' },
  { said: 'x square plus 2x minus 15 equals 0', wrote: 'x² + 2x − 15 = 0', math: true },
  { said: 'पौधे सूरज की रोशनी से भोजन बनाते हैं पूर्ण विराम', wrote: 'पौधे सूरज की रोशनी से भोजन बनाते हैं।', lang: 'hi' },
];

/** How long each step shows: the words heard, then the ink, then a pause on the written line. */
export const INK_TIMING = { heard: 1400, ink: 600, hold: 2600 };

export type InkPhase = 'heard' | 'inked';

/** The step after this one: the same example inked, or the next example heard. */
export function nextStep(i: number, phase: InkPhase, n = INK_EXAMPLES.length): { i: number; phase: InkPhase; wait: number } {
  return phase === 'heard' ? { i, phase: 'inked', wait: INK_TIMING.ink + INK_TIMING.hold } : { i: (i + 1) % n, phase: 'heard', wait: INK_TIMING.heard };
}

export function InkDemo({ examples = INK_EXAMPLES }: { examples?: InkExample[] }) {
  const still = motionReduced();
  const [i, setI] = useState(0);
  const [phase, setPhase] = useState<InkPhase>(still ? 'inked' : 'heard');
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (still || paused) return;
    const wait = phase === 'heard' ? INK_TIMING.heard : INK_TIMING.ink + INK_TIMING.hold;
    const t = setTimeout(() => {
      const n = nextStep(i, phase, examples.length);
      setI(n.i);
      setPhase(n.phase);
    }, wait);
    return () => clearTimeout(t);
  }, [i, phase, paused, still]);

  const ex = examples[i];
  return (
    <figure class={`ink-demo${paused ? ' is-paused' : ''}${still ? ' is-still' : ''}`} aria-labelledby="ink-demo-cap" data-testid="ink-demo">
      <figcaption id="ink-demo-cap" class="ink-cap">
        Said, then written
      </figcaption>
      <div class="ink-stage" aria-hidden="true">
        <p class={`ink-said${phase === 'inked' ? ' is-done' : ''}`} key={`s${i}`} lang={ex.lang} data-testid="ink-said">
          <Icon name="mic" />
          <span>“{ex.said}”</span>
        </p>
        <p class="ink-line" lang={ex.lang} data-testid="ink-line">
          {phase === 'inked' && (
            <span class={`ink-text${ex.math ? ' is-math' : ''}`} key={`w${i}`} data-testid="ink-written">
              {ex.wrote}
            </span>
          )}
        </p>
      </div>
      <ul class="sr-only">
        {examples.map((e) => (
          <li key={e.said} lang={e.lang}>
            Said: {e.said}. Written: {e.wrote}
          </li>
        ))}
      </ul>
      {!still && (
        <button
          class="ink-pause"
          aria-pressed={paused}
          onClick={() => setPaused(!paused)}
          data-testid="ink-pause"
          aria-label={paused ? 'Play the example' : 'Pause the example'}
        >
          <Icon name={paused ? 'play' : 'pause'} />
          <span>{paused ? 'Play' : 'Pause'}</span>
        </button>
      )}
    </figure>
  );
}
