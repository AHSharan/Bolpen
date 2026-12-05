import { expect, Page, test } from '@playwright/test';

// The voice path with a simulated recogniser. A fake SpeechRecognition (and a fake
// speechSynthesis) is injected before the app loads, so these tests drive the real
// engine: auto-restart, error backoff, the echo guard, pause merging, unsure words,
// "check words", the no-microphone fallback and submitting by voice. Chrome's fake
// microphone supplies audio, so per-utterance recordings are tested too.

test.use({ launchOptions: { args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] } });

const FAKE = () => {
  const w = window as any;
  const fake = (w.__fake = { starts: 0, active: null as any, spoken: [] as string[] });
  class FakeRecognition {
    continuous = false;
    interimResults = false;
    maxAlternatives = 1;
    lang = 'en-US';
    results: any[] = [];
    running = false;
    onstart: any = null;
    onend: any = null;
    onerror: any = null;
    onresult: any = null;
    onspeechstart: any = null;
    onspeechend: any = null;
    start() {
      fake.starts++;
      this.running = true;
      fake.active = this;
      setTimeout(() => this.onstart?.({}), 10);
    }
    stop() {
      this.finish();
    }
    abort() {
      this.finish();
    }
    finish() {
      if (!this.running) return;
      this.running = false;
      if (fake.active === this) fake.active = null;
      setTimeout(() => this.onend?.({}), 5);
    }
  }
  w.SpeechRecognition = FakeRecognition;
  w.webkitSpeechRecognition = FakeRecognition;
  w.__say = (text: string, alts: string[] = [], confidence = 0.9) => {
    const r = fake.active;
    if (!r) return false;
    r.onspeechstart?.({});
    if (r.interimResults) {
      const interim: any = [{ transcript: text.split(' ').slice(0, 2).join(' '), confidence: 0 }];
      interim.isFinal = false;
      r.onresult?.({ resultIndex: r.results.length, results: [...r.results, interim] });
    }
    const final: any = [text, ...alts].map((t) => ({ transcript: t, confidence }));
    final.isFinal = true;
    r.results.push(final);
    r.onresult?.({ resultIndex: r.results.length - 1, results: r.results });
    r.onspeechend?.({});
    return true;
  };
  // Words still being heard: an interim result with no final yet.
  w.__hear = (text: string) => {
    const r = fake.active;
    if (!r || !r.interimResults) return false;
    const interim: any = [{ transcript: text, confidence: 0 }];
    interim.isFinal = false;
    r.onresult?.({ resultIndex: r.results.length, results: [...r.results, interim] });
    return true;
  };
  w.__endSession = () => fake.active?.finish();
  w.__error = (kind: string) => {
    const r = fake.active;
    r?.onerror?.({ error: kind });
    r?.finish();
  };
  // A text-to-speech voice that takes 600 ms to "speak".
  const voice = { lang: 'en-IN', name: 'Fake en-IN', voiceURI: 'fake', localService: true, default: true };
  w.SpeechSynthesisUtterance = class {
    text: string;
    voice: any = null;
    lang = '';
    rate = 1;
    onend: any = null;
    onerror: any = null;
    constructor(t: string) {
      this.text = t;
    }
  };
  const synth = {
    speaking: false,
    getVoices: () => [voice],
    addEventListener() {},
    cancel() {},
    speak(u: any) {
      synth.speaking = true;
      fake.spoken.push(u.text);
      setTimeout(() => {
        synth.speaking = false;
        u.onend?.({});
      }, 600);
    },
  };
  Object.defineProperty(w, 'speechSynthesis', { value: synth, configurable: true });
};

async function freshDemo(page: Page) {
  await page.addInitScript(FAKE);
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
  // One click on the home page starts the exam.
  await page.getByTestId('try-demo').click();
  await expect(page.getByTestId('mic-orb')).toHaveAttribute('data-state', 'listening');
}

const say = (page: Page, text: string, alts: string[] = [], confidence = 0.9) => page.evaluate(([t, a, c]) => (window as any).__say(t, a, c), [text, alts, confidence] as const);
const starts = (page: Page) => page.evaluate(() => (window as any).__fake.starts as number);
const active = (page: Page) => page.evaluate(() => !!(window as any).__fake.active);

test('voice: merging, unsure words, restarts, echo guard, check words, submit with audio', async ({ page }) => {
  await freshDemo(page);
  const answer = page.getByTestId('answer');
  const chip = page.getByTestId('last-action');

  // The first-run tip shows until something is said.
  await expect(page.getByTestId('first-tip')).toContainText('the sky is blue full stop');

  // Two quick finals ("... most" + "full stop") merge into one formatted sentence.
  expect(await say(page, 'blue light scatters most')).toBe(true);
  expect(await say(page, 'full stop')).toBe(true);
  await expect(answer).toContainText('Blue light scatters most.');
  await expect(page.getByTestId('first-tip')).toHaveCount(0);

  // Alternatives disagree on "molecules": it gets the amber underline.
  await say(page, 'it is scattered by tiny molecules full stop', ['it is scattered by tiny molecule full stop']);
  await expect(answer.locator('.uncertain')).toHaveText('molecules');

  // Chrome stops by itself: the engine starts again.
  const before = await starts(page);
  await page.evaluate(() => (window as any).__endSession());
  await expect.poll(() => starts(page)).toBeGreaterThan(before);
  await expect.poll(() => active(page)).toBe(true);

  // A network error shows the honest message, backs off and recovers.
  const beforeErr = await starts(page);
  await page.evaluate(() => (window as any).__error('network'));
  await expect(page.getByTestId('status-line')).toContainText('Speech service unreachable');
  await expect.poll(() => starts(page), { timeout: 8000 }).toBeGreaterThan(beforeErr);
  await expect.poll(() => active(page)).toBe(true);

  // Echo guard: while Bolpen speaks, recognition is stopped, so its own voice is never written.
  await say(page, 'read my answer');
  await expect.poll(() => page.evaluate(() => (window as any).__fake.spoken.length)).toBeGreaterThan(0);
  await expect.poll(() => active(page)).toBe(false);
  expect(await say(page, 'blue light scatters most molecules')).toBe(false);
  await expect.poll(() => active(page), { timeout: 5000 }).toBe(true);
  await expect(answer).not.toContainText('most molecules');

  // Check words: Bolpen reads the unsure word; the student replaces it.
  await say(page, 'check words');
  await expect(chip).toContainText('Word 1 of 1: "molecules"');
  await expect.poll(() => active(page), { timeout: 5000 }).toBe(true);
  await say(page, 'replace with particles');
  await expect(answer).toContainText('tiny particles.');
  await expect(answer.locator('.uncertain')).toHaveCount(0);

  // Submit by voice.
  await expect.poll(() => active(page), { timeout: 5000 }).toBe(true);
  await say(page, 'submit exam');
  await expect(page.getByTestId('review')).toBeVisible();
  await expect.poll(() => active(page), { timeout: 5000 }).toBe(true);
  await say(page, 'yes submit');
  await expect(page).toHaveURL(/\/sheet$/);
  await expect(page.getByTestId('cover-summary')).not.toContainText(' 0 spoken utterances');
  await expect(page.getByTestId('sheet')).toContainText('Blue light scatters most.');

  // The student's own audio was recorded, uploaded and can be played back.
  await page.getByTestId('open-verify').click();
  await expect(page.getByTestId('verdict')).toHaveAttribute('data-ok', 'true');
  await expect(page.getByTestId('verdict')).toContainText('recorded by voice');
  const id = new URL(page.url()).pathname.split('/').pop()!;
  const audio = await page.evaluate(async (sid) => {
    const b = await (await fetch(`/api/submissions/${sid}`)).json();
    if (!b.audioIndex.length) return { count: 0, status: 0, type: '' };
    const r = await fetch(`/api/submissions/${sid}/audio/${b.audioIndex[0].sha256}`);
    return { count: b.audioIndex.length, status: r.status, type: r.headers.get('content-type') ?? '' };
  }, id);
  expect(audio.count).toBeGreaterThan(0);
  expect(audio.status).toBe(200);
  expect(audio.type).toContain('audio/wav');
});

test("voice: Bolpen's own time for each line is shown in milliseconds", async ({ page }) => {
  await freshDemo(page);
  const speed = page.getByTestId('speed');
  // Nothing to show before the first line.
  await expect(speed).toHaveCount(0);
  for (const line of ['the sky is blue full stop', 'light scatters in the air full stop', 'next question']) expect(await say(page, line)).toBe(true);
  await expect(speed).toContainText(/written in \d+ ms/);
  const ms = Number((await speed.locator('b').innerText()).replace(/\D/g, ''));
  // Logging, interpreting and drawing a line must stay well under the speech engine's own delay.
  expect(ms).toBeLessThan(250);
  await expect(speed).toHaveAttribute('title', /over 3 lines/);
});

const hear = (page: Page, text: string) => page.evaluate((t) => (window as any).__hear(t), text);

test('voice: words being heard appear where they will be written, in text, maths and diagrams', async ({ page }) => {
  await freshDemo(page);
  const answer = page.getByTestId('answer');
  const interim = page.getByTestId('interim');

  // Text: the live words continue the last paragraph, then settle into it.
  expect(await say(page, 'the sky is blue full stop')).toBe(true);
  await expect(answer).toContainText('The sky is blue.');
  expect(await hear(page, 'light scatters')).toBe(true);
  await expect(interim).toHaveText('light scatters');
  await expect(answer.locator('p', { has: interim })).toContainText('The sky is blue.');
  expect(await say(page, 'light scatters in the air full stop')).toBe(true);
  await expect(interim).toHaveCount(0);
  await expect(answer).toContainText('Light scatters in the air.');

  // With a cursor in the middle, the live words appear at the cursor.
  expect(await say(page, 'move after sky')).toBe(true);
  await expect(page.getByTestId('cursor')).toHaveCount(1);
  expect(await hear(page, 'clear')).toBe(true);
  await expect(answer.locator('[data-sentence]', { has: interim })).toContainText('The sky');
  expect(await say(page, 'go to the end')).toBe(true);

  // Maths: the line of working is drawn as it will be written, while it is still being said.
  expect(await say(page, 'go to question 3')).toBe(true);
  expect(await hear(page, 'x square plus 2 x')).toBe(true);
  await expect(page.getByTestId('math-preview')).toBeVisible();
  await expect(page.getByTestId('math-preview').locator('.katex')).toHaveCount(1);
  // Half a formula does not parse yet, so the words are shown instead.
  expect(await hear(page, 'x square plus')).toBe(true);
  await expect(page.getByTestId('math-preview')).toHaveCount(0);
  await expect(interim).toHaveText('x square plus');
  expect(await say(page, 'x square plus 2 x equals 0')).toBe(true);
  await expect(page.getByTestId('math-preview')).toHaveCount(0);
  await expect(page.getByTestId('math-block')).toBeVisible();

  // Diagrams: the shape appears as a dashed ghost on the board, then is drawn for real.
  expect(await say(page, 'go to question 5')).toBe(true);
  await expect(page.getByTestId('board')).toBeVisible();
  expect(await hear(page, 'circle centre E5 radius 3')).toBe(true);
  await expect(page.getByTestId('ghost').locator('circle')).toHaveCount(1);
  expect(await say(page, 'circle centre E5 radius 3')).toBe(true);
  await expect(page.getByTestId('ghost')).toHaveCount(0);
  await expect(page.getByTestId('last-action')).toContainText('circle');
});

test('voice editing: cursor, insert, numbered choices, select, correct, delete, fillers', async ({ page }) => {
  await freshDemo(page);
  const answer = page.getByTestId('answer');
  const chip = page.getByTestId('last-action');
  const live = () => expect.poll(() => active(page), { timeout: 5000 }).toBe(true);

  // Text appears straight away (no waiting window).
  await say(page, 'the sky is blue because the planet spins full stop');
  await expect(answer).toContainText('The sky is blue because the planet spins.', { timeout: 1500 });
  await say(page, 'light scatters off tiny molecules full stop', ['light scatters off tiny particles full stop']);
  await say(page, 'the planet is round full stop');
  await expect(answer).toContainText('The planet is round.');

  // Move the cursor into the middle, dictate there, go back to the end.
  await say(page, 'move after because');
  await expect(page.getByTestId('cursor')).toBeVisible();
  await say(page, 'um sunlight scatters in the air and');
  await expect(answer).toContainText('because sunlight scatters in the air and the planet spins.');
  await say(page, 'go to the end');
  await expect(page.getByTestId('cursor')).toHaveCount(0);

  // "planet" is in sentences 1 and 3, and the cursor is in sentence 2: numbers appear, the student picks one.
  await say(page, 'go to sentence 2');
  await expect(page.getByTestId('cursor')).toBeVisible();
  await say(page, 'select planet');
  await expect(answer.locator('.choice-n')).toHaveCount(2);
  // Bolpen asks "Which one? Say a number" aloud; it listens again once it has finished speaking.
  await live();
  await say(page, 'number 2');
  await expect(page.getByTestId('selection')).toHaveText('planet');
  await live();
  await say(page, 'replace that with Earth');
  await expect(answer).toContainText('The Earth is round.');
  await expect(answer).toContainText('the planet spins.');

  // Correct a word from the speech engine's own other guesses.
  await live();
  await say(page, 'correct molecules');
  await expect(page.getByTestId('choice-list')).toContainText('particles');
  await live();
  await say(page, '1');
  await expect(answer).toContainText('off tiny particles.');

  // Delete a phrase, read a sentence by number, and a lone filler writes nothing.
  await live();
  await say(page, 'delete in the air');
  await expect(answer).toContainText('because sunlight scatters and the planet spins.');
  await say(page, 'uh');
  await expect(chip).toContainText('only a hesitation sound');
  await say(page, 'insert comma after blue');
  await expect(answer).toContainText('The sky is blue, because');
  await say(page, 'undo');
  await expect(answer).toContainText('The sky is blue because');
});

test.describe('on a phone', () => {
  test.use({ userAgent: 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Mobile Safari/537.36' });

  test('voice on Android: recognition gets the microphone to itself, one utterance per session, repeats dropped', async ({ page }) => {
    await page.addInitScript(() => {
      const w = window as any;
      w.__tracks = [];
      const md = navigator.mediaDevices;
      const orig = md.getUserMedia.bind(md);
      md.getUserMedia = async (c: MediaStreamConstraints) => {
        const s = await orig(c);
        w.__tracks.push(...s.getTracks());
        return s;
      };
    });
    await freshDemo(page);
    const answer = page.getByTestId('answer');

    // No microphone stream is held while recognition listens, and continuous mode is off.
    expect(await page.evaluate(() => (window as any).__tracks.filter((t: MediaStreamTrack) => t.readyState === 'live').length)).toBe(0);
    expect(await page.evaluate(() => (window as any).__fake.active.continuous)).toBe(false);

    // Chrome on Android sends the same final twice: it is written once.
    await say(page, 'the sky is blue full stop');
    await say(page, 'the sky is blue full stop');
    await expect(answer).toContainText('The sky is blue.');
    await page.waitForTimeout(1500);
    expect((await answer.innerText()).match(/The sky is blue\./g)?.length).toBe(1);

    // The session ends after the utterance; the next one starts by itself and is written.
    const before = await starts(page);
    await page.evaluate(() => (window as any).__endSession());
    await expect.poll(() => starts(page)).toBeGreaterThan(before);
    await expect.poll(() => active(page)).toBe(true);
    await say(page, 'blue light scatters most full stop');
    await expect(answer).toContainText('Blue light scatters most.');
  });
});

test('voice: the speech service failing again and again opens typing, while listening keeps trying', async ({ page }) => {
  await freshDemo(page);
  for (let k = 0; k < 3; k++) {
    await expect.poll(() => active(page), { timeout: 10_000 }).toBe(true);
    await page.evaluate(() => (window as any).__error('network'));
  }
  await expect(page.getByTestId('type-input')).toBeVisible();
  await expect(page.getByTestId('status-line')).toContainText('Type below while it keeps trying');
  // It recovers by itself: the next result clears the warning.
  await expect.poll(() => active(page), { timeout: 10_000 }).toBe(true);
  await say(page, 'the sky is blue full stop');
  await expect(page.getByTestId('answer')).toContainText('The sky is blue.');
  await expect(page.getByTestId('status-line')).not.toContainText('keeps trying');
});

test('voice: no microphone permission switches calmly to typing', async ({ page }) => {
  await freshDemo(page);
  await page.evaluate(() => (window as any).__error('not-allowed'));
  await expect(page.getByTestId('mic-orb')).toHaveAttribute('data-state', 'nomic');
  await expect(page.getByTestId('status-line')).toContainText('No microphone, so voice is off');
  await expect(page.getByTestId('status-line')).not.toHaveClass(/err/);
  await expect(page.getByTestId('type-input')).toBeVisible();
  await expect(page.getByTestId('type-input')).toBeFocused();
  await page.getByTestId('type-input').fill('the sky is blue full stop');
  await page.getByTestId('type-input').press('Enter');
  await expect(page.getByTestId('answer')).toContainText('The sky is blue.');
});
