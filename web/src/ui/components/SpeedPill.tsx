import { lastSpeed, speedStats } from '../../state/speed';

/**
 * Bolpen's own time for the last line: from the words being confirmed to the change on screen.
 * It is deliberately not a live region: a screen reader would announce it after every sentence.
 */
export function SpeedPill() {
  const last = lastSpeed.value;
  const st = speedStats.value;
  if (!last || !st) return null;
  const detail = `Bolpen's own time, from the words being confirmed to the change on screen. Median ${st.median} ms, slowest 1 in 20 above ${st.p95} ms, over ${st.count} ${st.count === 1 ? 'line' : 'lines'}.`;
  return (
    <span class="speed" key={last.at} title={detail} aria-label={`Written in ${last.ms} milliseconds. ${detail}`} data-testid="speed">
      written in <b>{last.ms} ms</b>
    </span>
  );
}
