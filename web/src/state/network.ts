import { signal } from '@preact/signals';

// Whether this laptop has internet, and whether the app itself is saved on it for offline use.

const hasWindow = typeof window !== 'undefined';

/** The browser's own idea of the connection: false means certainly offline. */
export const online = signal(hasWindow ? navigator.onLine !== false : true);

/** The service worker is active, so the whole app opens with no internet. */
export const appCached = signal(false);

if (hasWindow) {
  window.addEventListener('online', () => (online.value = true));
  window.addEventListener('offline', () => (online.value = false));
}

/** Production builds only: the dev server has no service worker (sw.js is made by the build). */
export function registerServiceWorker() {
  if (!hasWindow || !import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  const sw = navigator.serviceWorker;
  appCached.value = !!sw.controller;
  // A page opened from the saved copy (the server was slow or waking up) keeps the old version even
  // after the new one installs. When a newer worker takes over, show the new version at once, never
  // while a student is writing: a reload during an exam is safe but would interrupt them.
  const hadController = !!sw.controller;
  let reloaded = false;
  sw.addEventListener('controllerchange', () => {
    appCached.value = !!sw.controller;
    if (hadController && !reloaded && !/^\/(?:exam|review|notebook)/.test(location.pathname)) {
      reloaded = true;
      location.reload();
    }
  });
  const register = () =>
    sw
      .register('/sw.js', { scope: '/' })
      .then(() => sw.ready)
      .then((r) => (appCached.value = !!r.active))
      .catch(() => {
        /* offline use is a bonus: the app works the same without it */
      });
  if (document.readyState === 'complete') void register();
  else window.addEventListener('load', () => void register(), { once: true });
}

/** Plain words for the readiness check. */
export const serviceWorkerSupported = () => hasWindow && 'serviceWorker' in navigator;
export const isDevBuild = () => !import.meta.env.PROD;
