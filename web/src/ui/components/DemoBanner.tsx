import { serverConfig } from '../../state/setup';
import { resetDemo } from '../../state/reset';

export function DemoBanner() {
  if (!serverConfig.value.demoMode) return null;
  return (
    <div class="demo-banner no-print" role="note">
      <strong>Demo mode</strong>
      <span class="muted">A sample paper is loaded. Nothing here is a real exam.</span>
      <span class="spacer" />
      <button
        class="btn quiet"
        onClick={async () => {
          if (confirm('Reset the demo? This clears the session, answers and calibration saved in this browser.')) await resetDemo();
        }}
      >
        Reset demo
      </button>
    </div>
  );
}
