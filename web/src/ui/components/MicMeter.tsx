import { mic } from '../../state/exam';

export function MicMeter() {
  const pct = Math.round(mic.level.value * 100);
  return (
    <div class="meter" role="meter" aria-label="Microphone level" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
      <div style={{ width: `${pct}%` }} />
    </div>
  );
}
