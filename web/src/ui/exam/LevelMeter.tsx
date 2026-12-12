import { computed } from '@preact/signals';
import { mic, paused } from '../../state/exam';

const BARS = 5;
/** Whole bars only, so the header is drawn again when a bar changes, not on every sound sample. */
const lit = computed(() => (mic.ready.value && !paused.value ? Math.min(BARS, Math.ceil(Math.max(0, mic.level.value - 0.06) * BARS * 1.3)) : 0));

/**
 * Five small bars beside "Listening" that follow the voice, so the student can see the microphone
 * hears them. Decoration only: the word carries the state, for everyone and for screen readers.
 */
export function LevelMeter() {
  // A phone gives the microphone to speech recognition alone: there is no level to show.
  if (!mic.ready.value) return null;
  return (
    <span class="level" aria-hidden="true" data-testid="level-meter" data-level={lit.value}>
      {Array.from({ length: BARS }, (_, i) => (
        <i key={i} class={i < lit.value ? 'on' : ''} />
      ))}
    </span>
  );
}
