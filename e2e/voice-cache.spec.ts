import { expect, Page, test } from '@playwright/test';
import { FAKE } from './fake-speech';
import { tinyVoiceConfig, tinyVoiceModel } from './tiny-voice';

// A reading voice downloads once and stays: Hugging Face is replaced by a tiny real ONNX voice
// (e2e/tiny-voice.ts), so Bolpen's own engine (ONNX Runtime and the espeak-ng phonemizer) really
// runs and the page really plays sound. After a reload with no network, the voice still plays
// from this laptop's copy. Then Compare voices, and Remove.

test.use({
  serviceWorkers: 'allow',
  launchOptions: { args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'] },
});

/** Counts sound played by the page, and the requests to keep this site's storage. */
const COUNTERS = () => {
  const w = window as any;
  w.__played = 0;
  w.__persist = 0;
  const start = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function (this: AudioBufferSourceNode, ...a: any[]) {
    w.__played++;
    return (start as any).apply(this, a);
  };
  const storage = navigator.storage as any;
  if (storage?.persist) {
    const persist = storage.persist.bind(storage);
    storage.persist = () => {
      w.__persist++;
      return persist();
    };
  }
};

const played = (page: Page) => page.evaluate(() => (window as any).__played as number);
const cacheKeys = (page: Page, name: string) => page.evaluate(async (n) => (await (await caches.open(n)).keys()).map((r) => r.url.split('/').pop()), name);

test('a voice downloads once, plays from this laptop after a reload with no internet, compares by ear, and is removed', async ({ page, context }) => {
  const asked: string[] = [];
  await context.route('https://huggingface.co/**', (route) => {
    const file = route.request().url().split('/').pop()!;
    asked.push(file);
    const headers = { 'Access-Control-Allow-Origin': '*' };
    if (file.endsWith('.onnx.json'))
      return route.fulfill({ status: 200, contentType: 'application/json', headers, body: JSON.stringify(tinyVoiceConfig(file.slice(0, 2))) });
    return route.fulfill({ status: 200, contentType: 'application/octet-stream', headers, body: tinyVoiceModel() });
  });
  const engine: string[] = [];
  page.on('request', (r) => {
    if (/\/assets\/(?:ort-wasm|piper_phonemize)/.test(r.url())) engine.push(r.url());
  });
  await page.addInitScript(FAKE);
  await page.addInitScript(COUNTERS);

  await page.goto('/');
  await page.evaluate(async () => {
    localStorage.clear();
    for (const k of await caches.keys()) if (k.startsWith('piper-')) await caches.delete(k);
  });
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller), { timeout: 30_000 }).toBe(true);
  // Nothing downloads when a page opens.
  expect(asked).toEqual([]);
  expect(engine).toEqual([]);

  // Settings > Reading: choosing Cori downloads her with the engine, then she reads the sample.
  await page.getByTestId('settings-open').click();
  await page.getByTestId('set-voice').selectOption('piper:en_GB-cori-medium');
  await expect(page.getByTestId('set-saved-en_GB-cori-medium')).toContainText('Cori · English63 MBRemove', { timeout: 60_000 });
  await expect(page.getByTestId('set-saved')).toContainText('Voice engine34 MB');
  await expect.poll(() => played(page), { timeout: 30_000 }).toBeGreaterThan(0);
  expect(await page.evaluate(() => (window as any).__fake.spoken as string[])).toEqual([]);
  expect(asked).toEqual(['en_GB-cori-medium.onnx.json', 'en_GB-cori-medium.onnx']);
  // The browser is asked once to keep the voices.
  expect(await page.evaluate(() => (window as any).__persist)).toBe(1);
  expect(await cacheKeys(page, 'piper-voices')).toEqual(['en_GB-cori-medium.onnx', 'en_GB-cori-medium.onnx.json']);
  expect((await cacheKeys(page, 'piper-engine')).length).toBe(3);

  // No internet, and the page reloaded: the app, the engine and the voice come from this laptop.
  await context.setOffline(true);
  await page.reload();
  await page.getByTestId('settings-open').click();
  await expect(page.getByTestId('set-voice')).toHaveValue('piper:en_GB-cori-medium');
  await page.getByTestId('set-compare').click();
  await expect(page).toHaveURL(/\/voices#en$/);
  await expect(page.getByRole('heading', { name: 'Compare voices' })).toBeVisible();
  const third = page.getByTestId('voices-sentence').nth(2);
  await expect(third).toContainText('The speed of light is 3 × 10⁸ m/s.');
  await expect(third.getByTestId('voices-said')).toContainText('The speed of light is 3 times 10 to the power 8 metres per second.');
  const before = await played(page);
  await third.getByRole('button', { name: 'Play with Cori' }).click();
  await expect.poll(() => played(page), { timeout: 30_000 }).toBeGreaterThan(before);
  await expect(page.getByTestId('voices-status')).toHaveText('');
  // A sentence read wrongly is noted, with the voice.
  await third.getByTestId('voices-wrong-2').click();
  await expect(page.getByTestId('voices-noted')).toContainText('Read wrongly (1)');
  await expect(page.getByTestId('voices-noted')).toContainText('· Cori');
  expect(JSON.parse((await page.evaluate(() => localStorage.getItem('bolpen.misread'))) ?? '[]')[0]).toMatchObject({
    lang: 'en',
    voice: 'piper:en_GB-cori-medium',
  });
  expect(asked).toHaveLength(2);
  await context.setOffline(false);

  // Remove: the voice and, with the last voice, the engine leave this laptop.
  await page.getByTestId('settings-open').click();
  await page.getByTestId('set-remove-en_GB-cori-medium').click();
  await expect(page.getByTestId('set-saved')).toHaveCount(0);
  await expect(page.getByTestId('set-voice')).toHaveValue('');
  expect(await cacheKeys(page, 'piper-voices')).toEqual([]);
  expect(await page.evaluate(() => caches.has('piper-engine'))).toBe(false);
});
