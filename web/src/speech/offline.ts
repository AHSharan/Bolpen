import { signal } from '@preact/signals';
import { LANGS, type Lang } from '@shared/langs';
import { onDeviceAvailability, type OnDeviceState, type SpeechEngine } from './engine';

// Keeps the student writing by voice when the internet drops: cloud speech stops working, so
// Bolpen switches to the speech recognition built into Chrome on this laptop, for the language
// being spoken, if the laptop has it. If not, it says so plainly and the typing box opens.

export type OfflineTrigger = 'network-error' | 'offline' | 'online';

export type OfflineDecision =
  /** Turn on-device recognition on and restart: words already written stay as they are. */
  | { action: 'switch' }
  /** No internet and no offline speech for this language: say so, and offer typing. */
  | { action: 'warn'; message: string }
  /** Back online: clear the warning and try cloud speech again straight away. */
  | { action: 'retry' }
  | { action: 'none' };

/** "hi-IN" -> "Hindi"; any tag Bolpen does not know is shown as it is. */
export function langName(bcp47: string): string {
  const code = bcp47.toLowerCase().split('-')[0];
  return code in LANGS ? LANGS[code as Lang].name : bcp47;
}

export const noOfflineSpeechMessage = (bcp47: string) =>
  `No internet, and this laptop has no offline speech for ${langName(bcp47)}. Type instead, or reconnect.`;

/**
 * What to do when the connection changes or the speech service fails. Pure, so it is tested
 * on its own. `availability` is Chrome's answer for on-device recognition of `lang` (null when
 * it was not asked, which is only when it is not needed).
 */
export function decideOffline(input: {
  trigger: OfflineTrigger;
  online: boolean;
  usingOnDevice: boolean;
  availability: OnDeviceState | null;
  lang: string;
}): OfflineDecision {
  const { trigger, online, usingOnDevice, availability, lang } = input;
  if (trigger === 'online') return usingOnDevice ? { action: 'none' } : { action: 'retry' };
  // Already listening on this laptop: nothing to change.
  if (usingOnDevice) return { action: 'none' };
  if (availability === 'available') return { action: 'switch' };
  // The language pack is not on this laptop ('downloadable' cannot be fetched with no internet).
  if (!online) return { action: 'warn', message: noOfflineSpeechMessage(lang) };
  // Online, but the speech service failed (a blip, or a browser that blocks it): the usual
  // "unreachable" message and retries.
  return { action: 'none' };
}

/** Shown in the dock when there is no internet and no offline speech for the language. */
export const offlineWarning = signal<string | null>(null);

/**
 * Wires the decision to the engine: the recogniser's 'network' error, the browser's offline
 * and online events, and starting to listen while offline. Chrome is asked about on-device
 * speech only then, when it is needed.
 */
export function watchOffline(engine: SpeechEngine, hooks: { switched: (lang: string) => void }) {
  if (typeof window === 'undefined') return;
  let checking: Promise<void> | null = null;

  const handle = (trigger: OfflineTrigger) => {
    if (trigger === 'online') {
      offlineWarning.value = null;
      const d = decideOffline({ trigger, online: true, usingOnDevice: engine.usingOnDevice.peek(), availability: null, lang: engine.lang });
      if (d.action === 'retry') engine.retryNow();
      return;
    }
    if (!engine.listening || checking) return;
    checking = (async () => {
      const lang = engine.lang;
      const usingOnDevice = engine.usingOnDevice.peek() && engine.preferOnDevice;
      const availability = usingOnDevice ? null : await onDeviceAvailability(lang);
      const d = decideOffline({ trigger, online: navigator.onLine !== false, usingOnDevice, availability, lang });
      if (d.action === 'switch') {
        offlineWarning.value = null;
        engine.networkFails.value = 0;
        engine.setOnDevice(true);
        hooks.switched(lang);
      } else if (d.action === 'warn') offlineWarning.value = d.message;
    })().finally(() => (checking = null));
  };

  engine.onNetworkLost = (why) => handle(why);
  window.addEventListener('offline', () => handle('offline'));
  window.addEventListener('online', () => handle('online'));
}
