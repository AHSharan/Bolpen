import { expect, Page, test } from '@playwright/test';
import { FAKE, say } from './fake-speech';

// Piper reading voices, with Hugging Face replaced by a stand-in: a real-looking voice config and
// a few kilobytes instead of a 63 MB model. Nothing is downloaded from the internet. The engine
// (ONNX Runtime and the phonemizer) is Bolpen's own, from the test server. The stand-in model
// cannot run, which is exactly the fallback to check: the browser's voice, or the words on
// screen, said once. The download button, its size, the progress in the dock, Settings and the
// offline list are the real ones.

test.use({ launchOptions: { args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] } });

/** Answers every Hugging Face request with a stand-in; returns the file names asked for. */
async function standInVoices(page: Page, modelDelayMs = 0): Promise<string[]> {
  const asked: string[] = [];
  await page.route('https://huggingface.co/**', async (route) => {
    const url = route.request().url();
    const file = url.split('/').pop()!;
    asked.push(file);
    if (file.endsWith('.onnx.json')) {
      const lang = file.slice(0, 2);
      const config = {
        audio: { sample_rate: 22050 },
        espeak: { voice: lang === 'en' ? 'en-gb-x-rp' : lang },
        inference: { noise_scale: 0.5, length_scale: 1, noise_w: 0.333 },
        phoneme_id_map: { _: [0], '^': [1], $: [2], ' ': [3] },
        num_speakers: 1,
      };
      return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(config) });
    }
    if (modelDelayMs) await new Promise((r) => setTimeout(r, modelDelayMs));
    return route.fulfill({
      status: 200,
      contentType: 'application/octet-stream',
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: Buffer.alloc(4096, 7),
    });
  });
  return asked;
}

async function fresh(page: Page) {
  await page.addInitScript(FAKE);
  await page.goto('/');
  await page.evaluate(async () => {
    localStorage.clear();
    sessionStorage.clear();
    for (const k of await caches.keys()) if (k.startsWith('piper-')) await caches.delete(k);
    await new Promise((r) => {
      const q = indexedDB.deleteDatabase('bolpen');
      q.onsuccess = q.onerror = q.onblocked = r;
    });
  });
}

/** The teacher starts the sample paper; returns the start code. */
async function startPaper(page: Page, paper: 'te' | 'gu') {
  await page.goto('/setup');
  await page.getByTestId('sample-paper').selectOption(paper);
  await page.getByTestId('start-session').click();
  return ((await page.getByTestId('start-code').innerText()).match(/\d{4}/) ?? [''])[0];
}

async function join(page: Page, code: string) {
  await page.getByRole('button', { name: /Hand over to the student/ }).click();
  await expect(page).toHaveURL(/\/start$/);
  await page.getByTestId('code-input').fill(code);
  await page.getByTestId('begin-exam').click();
  await expect(page).toHaveURL(/\/exam$/);
  await expect(page.getByTestId('question-text')).toBeVisible();
  // The first visit also saves the app for offline, which can slow the start of listening.
  await expect(page.getByTestId('mic-orb')).toHaveAttribute('data-state', 'listening', { timeout: 30_000 });
}

const speak = (page: Page, text: string) => expect.poll(() => say(page, text)).toBe(true);
const spoken = (page: Page) => page.evaluate(() => (window as any).__fake.spoken.join(' ') as string);

test('Get ready for offline: the Telugu voice with its size and a download; in the exam it cannot start, so the words are shown, said once', async ({
  page,
}) => {
  const asked = await standInVoices(page);
  await fresh(page);
  const code = await startPaper(page, 'te');
  // Nothing is downloaded until it is needed.
  expect(asked).toEqual([]);

  await page.getByTestId('offline-ready').locator('summary').click();
  const item = page.getByTestId('ready-voice-te');
  await expect(item).toContainText('No Telugu reading voice on this laptop');
  await expect(item).toContainText('Padmavathi can read Telugu aloud once it is saved on this laptop.');
  // The voice (64 MB) and, the first time, Bolpen's voice engine (34 MB).
  await expect(page.getByTestId('piper-download-te')).toHaveText('Download the Telugu voice (97 MB)');
  await page.getByTestId('piper-download-te').click();
  await expect(item).toContainText('Telugu is read aloud by Padmavathi, a voice saved on this laptop. It works with no internet.', { timeout: 60_000 });
  expect(asked).toEqual(['te_IN-padmavathi-medium.onnx.json', 'te_IN-padmavathi-medium.onnx']);

  await join(page, code);
  // The download's news stayed on the setup screen.
  await expect(page.getByText('on this laptop now')).toHaveCount(0);
  await page.getByTestId('settings-open').click();
  await expect(page.getByTestId('set-voice').locator('option').first()).toHaveText('Best available: Padmavathi (on this laptop)');
  await page.getByTestId('settings-close').click();

  // "Read the question": Piper tries, cannot start (a stand-in model), and the question is shown.
  await speak(page, 'ప్రశ్న చదువు');
  await expect(page.getByTestId('last-action')).toContainText(
    'The Telugu voice Padmavathi could not start on this laptop, so Bolpen shows the words on screen instead.',
    {
      timeout: 30_000,
    },
  );
  await expect(page.locator('.spoken-note')).toContainText('కిరణజన్య సంయోగక్రియ');
  expect(await spoken(page)).not.toContain('కిరణజన్య');
  // Once only: the next question is shown straight away, with no second message.
  await speak(page, 'తదుపరి ప్రశ్న');
  await speak(page, 'ప్రశ్న చదువు');
  await expect(page.locator('.spoken-note')).toContainText('ఆకాశం');
  await expect(page.getByText('could not start')).toHaveCount(0);
  expect(asked).toHaveLength(2);
});

test('Reading voice in Settings during the exam: the Gujarati voice downloads with progress in Settings and the dock', async ({ page }) => {
  const asked = await standInVoices(page, 2500);
  await fresh(page);
  await join(page, await startPaper(page, 'gu'));
  expect(asked).toEqual([]);

  await page.getByTestId('settings-open').click();
  await expect(page.getByTestId('set-voice').locator('option', { hasText: 'Gujarati voice' })).toHaveText('Gujarati voice (natural, 110 MB to download)');
  await page.getByTestId('set-voice').selectOption('piper:gu_IN-google-medium');
  await expect(page.getByTestId('set-voice-progress')).toContainText(/Downloading the Gujarati voice, \d+ of 110 MB/);
  await page.getByTestId('settings-close').click();
  await expect(page.getByTestId('voice-download')).toContainText(/Downloading the Gujarati voice, \d+ of 110 MB/);
  await expect(page.getByTestId('voice-download')).toHaveCount(0, { timeout: 60_000 });
  expect(asked).toEqual(['gu_IN-google-medium.onnx.json', 'gu_IN-google-medium.onnx']);
  // The new voice is heard at once; the stand-in cannot start, so its sample is shown instead.
  await expect(page.locator('.spoken-note')).toContainText('હું તમારા પ્રશ્નો આ અવાજમાં વાંચીશ.', { timeout: 30_000 });
});

test('English: nothing downloads on page load; a Piper voice that cannot start falls back to the browser voice, and the choice is kept', async ({ page }) => {
  const asked = await standInVoices(page);
  const engine: string[] = [];
  page.on('request', (r) => {
    if (/\/assets\/(?:ort-wasm|piper_phonemize)/.test(r.url())) engine.push(r.url());
  });
  await fresh(page);
  await page.reload();
  await page.getByTestId('settings-open').click();
  const voice = page.getByTestId('set-voice');
  await expect(voice.locator('option').first()).toHaveText('Best available: Fake en-IN');
  await expect(voice.locator('option[value="piper:en_GB-cori-medium"]')).toHaveText('Cori (natural, 97 MB to download)');
  expect(asked).toEqual([]);
  expect(engine).toEqual([]);

  // Choosing the Piper voice downloads it, then its sample is read by the browser voice.
  await voice.selectOption('piper:en_GB-cori-medium');
  await expect.poll(() => spoken(page), { timeout: 60_000 }).toContain('This is how I will read your questions.');
  expect(asked).toEqual(['en_GB-cori-medium.onnx.json', 'en_GB-cori-medium.onnx']);
  expect(engine.length).toBeGreaterThanOrEqual(3);
  expect(await page.evaluate(() => localStorage.getItem('bolpen.voice'))).toBe('{"en":"piper:en_GB-cori-medium"}');
  await expect(voice.locator('option[value="piper:en_GB-cori-medium"]')).toHaveText('Cori (natural)');

  // Choosing the browser voice goes back to it, and that is remembered.
  await voice.selectOption('Fake en-IN');
  await expect(voice).toHaveValue('Fake en-IN');
  expect(await page.evaluate(() => localStorage.getItem('bolpen.voice'))).toBe('{"en":"Fake en-IN"}');
});
