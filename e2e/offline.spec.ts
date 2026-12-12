import { expect, Page, test } from '@playwright/test';
import { FAKE, say } from './fake-speech';

// Offline: the internet drops in the middle of an exam. The app still opens, speech moves to
// the laptop (simulated here: Chrome's on-device recognition is reported as installed), and a
// sheet submitted with no internet is sent and signed when it comes back.

test.use({ serviceWorkers: 'allow', launchOptions: { args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] } });

/** The simulated recogniser, with on-device speech reported as `availability`. */
async function withOnDevice(page: Page, availability: string) {
  await page.addInitScript(FAKE);
  await page.addInitScript((a) => {
    const R = (window as any).SpeechRecognition;
    R.available = async () => a;
    R.install = async () => true;
    Object.defineProperty(R.prototype, 'processLocally', { value: false, writable: true });
  }, availability);
}

async function freshDemo(page: Page) {
  await page.goto('/');
  await page.evaluate(async () => {
    localStorage.clear();
    sessionStorage.clear();
    await new Promise((r) => {
      const q = indexedDB.deleteDatabase('bolpen');
      q.onsuccess = q.onerror = q.onblocked = r;
    });
  });
  await page.reload();
  await page.getByTestId('try-demo').click();
  await expect(page.getByTestId('mic-orb')).toHaveAttribute('data-state', 'listening');
}

const active = (page: Page) => page.evaluate(() => !!(window as any).__fake.active);
const local = (page: Page) => page.evaluate(() => !!(window as any).__fake.active?.processLocally);
/** The service worker has saved every built file and controls the page. */
const cached = (page: Page) => expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller), { timeout: 30_000 }).toBe(true);

test('offline: the app opens with no internet after one visit', async ({ page, context }) => {
  await page.goto('/');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await cached(page);
  await context.setOffline(true);
  await page.goto('/start');
  await expect(page.locator('#app')).not.toBeEmpty();
  await page.goto('/');
  await expect(page.getByTestId('try-demo')).toBeVisible();
  // The lazy screens come from the saved copy too.
  await page.goto('/setup');
  await expect(page.getByRole('heading', { name: 'Set up an exam' })).toBeVisible();
  await context.setOffline(false);
});

test('offline: speech moves to this laptop and the student keeps answering by voice', async ({ page, context }) => {
  await withOnDevice(page, 'available');
  await freshDemo(page);
  const answer = page.getByTestId('answer');
  await say(page, 'the sky is blue full stop');
  await expect(answer).toContainText('The sky is blue.');

  await context.setOffline(true);
  await expect(page.getByTestId('engine-pill')).toContainText('Offline · speech on this laptop');
  await expect.poll(() => active(page)).toBe(true);
  expect(await local(page)).toBe(true);
  await say(page, 'light scatters full stop');
  // Sentence numbers sit between sentences on screen, so each sentence is checked on its own.
  await expect(answer).toContainText('The sky is blue.');
  await expect(answer).toContainText('Light scatters.');
  await context.setOffline(false);
});

test('offline: no offline speech for the language is said plainly, and typing opens', async ({ page, context }) => {
  await withOnDevice(page, 'downloadable');
  await freshDemo(page);
  await context.setOffline(true);
  await page.evaluate(() => (window as any).__error('network'));
  await expect(page.getByTestId('status-line')).toContainText('No internet, and this laptop has no offline speech for English. Type instead, or reconnect.');
  await expect(page.getByTestId('type-input')).toBeVisible();
  await context.setOffline(false);
  await expect(page.getByTestId('status-line')).not.toContainText('No internet');
});

test('offline: a sheet submitted with no internet is sent and signed when it is back', async ({ page, context }) => {
  await withOnDevice(page, 'available');
  await freshDemo(page);
  await cached(page);
  await say(page, 'blue light scatters most full stop');
  await expect(page.getByTestId('answer')).toContainText('Blue light scatters most.');

  await context.setOffline(true);
  await expect.poll(() => active(page), { timeout: 5000 }).toBe(true);
  await say(page, 'submit exam');
  await expect(page.getByTestId('review')).toBeVisible();
  await expect.poll(() => active(page), { timeout: 5000 }).toBe(true);
  await say(page, 'hand in my answers');
  await say(page, 'yes submit');
  await expect(page).toHaveURL(/\/sheet$/);
  const status = page.getByTestId('upload-status');
  await expect(status).toHaveAttribute('data-status', 'waiting');
  await expect(status).toContainText('Saved on this laptop. It will be sent when the internet is back.');

  // The sheet survives a reload with no internet.
  await page.reload();
  await expect(page.getByTestId('upload-status')).toContainText('Saved on this laptop');

  await context.setOffline(false);
  await expect(page.getByTestId('open-verify')).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId('upload-status')).toHaveCount(0);
  const left = await page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        const open = indexedDB.open('bolpen');
        open.onsuccess = () => {
          const req = open.result.transaction('outbox').objectStore('outbox').count();
          req.onsuccess = () => resolve(req.result);
        };
      }),
  );
  expect(left).toBe(0);
  await page.getByTestId('open-verify').click();
  await expect(page.getByTestId('verdict')).toHaveAttribute('data-ok', 'true');
});
