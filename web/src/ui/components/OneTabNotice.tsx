import { effect, signal } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import { engine, session } from '../../state/exam';
import { isBusy, joinTabs, otherTabBusy } from '../../state/one-tab';
import './one-tab.css';

// Shown while another Bolpen tab in this browser is listening or has an exam open (see
// one-tab.ts). It only informs: it takes no focus and stops nothing, so an exam in either tab
// carries on.

/** Closed by the student: hidden until no other tab is busy, then shown the next time one is. */
const closed = signal(false);
effect(() => {
  if (!otherTabBusy.value) closed.value = false;
});

/** Listening counts while it is wanted, even between Chrome's sessions; a failed start does not. */
function listening() {
  const state = engine.state.value;
  // Read too, so a start that fails while the state is already 'error' is still noticed.
  void engine.errorKind.value;
  return state !== 'off' && engine.listening;
}

export function OneTabNotice() {
  useEffect(() => joinTabs(() => isBusy(listening(), session.value)), []);
  return (
    <div class="one-tab-live no-print" role="status">
      {otherTabBusy.value && !closed.value && (
        <div class="one-tab notice warn" data-testid="one-tab-notice">
          <p>Bolpen is open in another tab. Use one tab per browser; for a second role use an incognito window or another browser.</p>
          <button class="btn" onClick={() => (closed.value = true)} data-testid="one-tab-close">
            Close
          </button>
        </div>
      )}
    </div>
  );
}
