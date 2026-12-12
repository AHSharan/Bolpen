import { expect, Page, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

// Runs docs/DEMO_SCRIPT.md, line by line, through the "Type instead" box: the same
// pipeline as speech. Also saves the README screenshots into docs/img.

const script = fs.readFileSync(path.join('docs', 'DEMO_SCRIPT.md'), 'utf8').replace(/\r/g, '');
const blocks = [...script.matchAll(/```bolpen\n([\s\S]*?)```/g)].map((m) =>
  m[1]
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean),
);
const IMG = path.join('docs', 'img');
fs.mkdirSync(IMG, { recursive: true });
async function shot(page: Page, name: string, fullPage = false): Promise<void> {
  // Wait for the page's fade-in to finish (headless Chromium starts the clock at its first painted frame).
  await page.waitForFunction(() => [...document.querySelectorAll('main, .paper')].every((el) => getComputedStyle(el).opacity === '1'));
  await page.screenshot({ path: path.join(IMG, name), fullPage });
}

async function say(page: Page, line: string) {
  const input = page.getByTestId('type-input');
  await input.fill(line);
  await input.press('Enter');
  // The box clears once the line is taken (or disappears when the page moves on, e.g. after "yes submit").
  await page.waitForFunction(() => {
    const el = document.querySelector<HTMLInputElement>('[data-testid=type-input]');
    return !el || el.value === '';
  });
  await page.waitForTimeout(220);
}

/** Says every line of a block; `before` runs just before a given line. */
async function run(page: Page, lines: string[], before: Record<string, () => Promise<void>> = {}, after: Record<string, () => Promise<void>> = {}) {
  for (const line of lines) {
    if (before[line]) await before[line]();
    await say(page, line);
    if (after[line]) await after[line]();
  }
}

test('the full demo script works by typed input, then the sheet verifies and the tamper test fails', async ({ page }) => {
  expect(blocks.length).toBe(8);
  const answer = page.getByTestId('answer');
  const chip = page.getByTestId('last-action');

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
  await expect(page.getByRole('heading', { level: 1 })).toContainText('exactly what you say');
  await expect(page.getByTestId('start-guide')).toBeVisible();
  await expect(page.getByTestId('try-demo')).toBeVisible();
  // One central call to action; the drawing is shown finished (reduced motion) for the screenshot.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.waitForTimeout(300);
  await shot(page, '01-home.png');
  await page.emulateMedia({ reducedMotion: 'no-preference' });

  // The start-code path: one card, one button.
  await page.getByTestId('choice-student').click();
  const code = ((await page.getByTestId('demo-code-start').innerText()).match(/\d{4}/) ?? [''])[0];
  await expect(page.getByTestId('begin-exam')).toBeDisabled();
  await page.getByTestId('code-input').fill(code);
  await shot(page, '00-start.png');
  await page.getByTestId('begin-exam').click();
  await expect(page.getByTestId('question-text')).toContainText("Rayleigh's law");
  if (!(await page.getByTestId('type-input').isVisible())) await page.getByTestId('type-toggle').click();

  // Q1: text, a deliberate mistake fixed by voice, a blocked request.
  await run(
    page,
    blocks[0],
    {
      'read my answer': async () => {
        await expect(answer).toContainText('Rayleigh scattering');
        // Science said in words, written as science.
        await expect(answer).toContainText('the intensity of scattered light I ∝ 1/λ⁴.');
        await expect(answer).toContainText('For blue light λ ≈ 450 nm, and for red light λ ≈ 700 nm.');
        await expect(answer).toContainText('shorter wavelength');
        await expect(answer).not.toContainText('longer wavelength');
        await expect(answer).toContainText('so the air in our atmosphere scatters it far more.');
      },
      'go to the end': async () => {
        await expect(page.getByTestId('cursor')).toBeVisible();
      },
      'next question': async () => shot(page, '02-text.png'),
    },
    {
      'write the answer for me': async () => {
        await expect(chip).toContainText('I can only write what you say');
        await expect(chip).toHaveClass(/blocked/);
      },
    },
  );

  // Q2: Hindi.
  await expect(page.getByTestId('question-text')).toContainText('प्रकाश संश्लेषण');
  await expect(page.getByTestId('lang-pill')).toContainText('हिं');
  await run(page, blocks[1], {
    'अगला प्रश्न': async () => {
      await expect(answer).toContainText('क्लोरोफिल की मदद से होती है।');
      await expect(answer).toContainText('पानी लेते हैं, और ऑक्सीजन');
    },
  });

  // Q3: words and maths on one line (Pythagoras).
  await expect(page.getByTestId('mode-pill')).toContainText('Maths');
  await expect(page.getByTestId('question-text')).toContainText('right-angled at B');
  await run(page, blocks[2], {
    'next question': async () => {
      await expect(answer.getByTestId('math-words').first()).toContainText('By Pythagoras theorem,');
      await expect(answer.locator('.math-error')).toHaveCount(0);
      await expect(answer.locator('.katex-mathml').first()).toContainText('AC');
      await shot(page, '03-maths.png');
    },
  });

  // Q4: the quadratic formula, rendered by KaTeX, no failed lines.
  await run(page, blocks[3], {
    'next question': async () => {
      await expect(answer.locator('.katex').first()).toBeVisible();
      await expect(answer.locator('.math-error')).toHaveCount(0);
      await expect(answer.locator('.katex-mathml')).toContainText('2a');
      await shot(page, '03b-quadratic.png');
    },
  });

  // Q5: parts placed beside each other, wired by Bolpen in one loop, a voltmeter across the resistor, every part labelled at once.
  await expect(page.getByTestId('mode-pill')).toContainText('Diagram');
  await run(page, blocks[4], {
    'describe the diagram': async () => {
      for (const label of ['cell', 'resistor', 'bulb', 'ammeter', 'voltmeter']) await expect(page.getByTestId('board')).toContainText(label);
      // Bolpen's wires carry no "wire 1" tags.
      await expect(page.getByTestId('board')).not.toContainText('wire 1');
    },
    'next question': async () => {
      await page.waitForTimeout(600);
      await shot(page, '04-circuit.png');
    },
  });

  // Q6: graph through the maths parser.
  await run(page, blocks[5], {
    'next question': async () => {
      await expect(page.getByTestId('board')).toContainText('(2, 0)');
      await expect(page.getByTestId('board')).toContainText('(-2, 0)');
      await page.waitForTimeout(600);
      await shot(page, '05-graph.png');
    },
  });

  // Q7: exact construction, with the numbered lines labelled.
  await run(page, blocks[6]);
  await expect(page.getByTestId('board')).toContainText('60°');
  await expect(page.getByTestId('board')).toContainText('5 cm');
  await expect(page.getByTestId('board')).toContainText('6 cm');
  await page.waitForTimeout(600);
  await shot(page, '06-construction.png');

  // Submit: review screen and spoken confirmation.
  await run(
    page,
    blocks[7],
    {
      'yes submit': async () => {
        await expect(page.getByTestId('review')).toBeVisible();
        await expect(page.getByTestId('confirm-bar')).toContainText('yes submit');
        await shot(page, '07-review.png');
      },
    },
  );

  // The signed answer sheet.
  await expect(page).toHaveURL(/\/sheet$/);
  await expect(page.getByTestId('cover-summary')).toContainText('Requests for answers (blocked)');
  await expect(page.getByTestId('cover-summary')).toContainText('drawing commands');
  await expect(page.getByTestId('fingerprint')).toHaveText(/^[0-9a-f]{4} [0-9a-f]{4} [0-9a-f]{4} [0-9a-f]{4}$/);
  await expect(page.getByTestId('qr')).toBeVisible();
  await expect(page.getByTestId('sheet')).toContainText('Rayleigh scattering');
  await expect(page.getByTestId('sheet').locator('.katex').first()).toBeVisible();
  await page.waitForTimeout(800);
  await shot(page, '08-sheet.png');

  // The print stylesheet: actions hidden, sheet visible.
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('.sheet-actions')).toBeHidden();
  await expect(page.getByTestId('sheet')).toBeVisible();
  await page.emulateMedia({ media: 'screen' });

  // Download the bundle for the upload check below.
  const downloadPromise = page.waitForEvent('download');
  await page.getByTestId('download-bundle').click();
  const download = await downloadPromise;
  const bundlePath = path.join('test-results', 'demo.bolpen.json');
  await download.saveAs(bundlePath);

  // Verify: green, then the tamper test: red, naming the event.
  await page.getByTestId('open-verify').click();
  await expect(page.getByTestId('verdict')).toHaveAttribute('data-ok', 'true');
  await expect(page.getByTestId('verdict')).toContainText('Untouched');
  await shot(page, '09-verify-ok.png');
  await page.getByTestId('tamper-test').click();
  await expect(page.getByTestId('verdict')).toHaveAttribute('data-ok', 'false');
  await expect(page.getByTestId('verdict')).toContainText(/Tampered: event #\d+ doesn't match/);
  await expect(page.getByTestId('verdict')).toContainText('What changed');
  await shot(page, '10-verify-tampered.png');

  // Uploading the downloaded bundle on the verify page is green too.
  await page.goto('/verify');
  await page.getByTestId('bundle-file').setInputFiles(bundlePath);
  await expect(page.getByTestId('verdict')).toHaveAttribute('data-ok', 'true');
});

test('the guided demo runs from the home page to the tamper test with Show me', async ({ page }) => {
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
  await page.getByTestId('start-guide').click();
  const coach = page.getByTestId('coach');
  await expect(coach).toContainText('step 1 of 10');
  await expect(page.getByTestId('timer')).toContainText(/^(20|19):/);
  for (let i = 0; i < 8; i++) {
    const step = await coach.getAttribute('data-step');
    await page.getByTestId('coach-show').click();
    // After "yes submit" the page moves to the answer sheet and the tour moves with it.
    if (step === 'submit') break;
    await expect(coach).toHaveClass(/is-done/, { timeout: 30_000 });
    if (step === 'q1') await shot(page, '11-guided.png');
    await page.getByTestId('coach-next').click();
  }
  await expect(page).toHaveURL(/\/sheet$/);
  await expect(page.getByTestId('cover-summary')).toContainText('played by the guided demo');
  await expect(coach).toHaveAttribute('data-step', 'sheet');
  await page.getByTestId('coach-verify').click();
  await expect(page.getByTestId('verdict')).toHaveAttribute('data-ok', 'true');
  await page.getByTestId('coach-next').click();
  await page.getByTestId('coach-tamper').click();
  await expect(page.getByTestId('verdict')).toHaveAttribute('data-ok', 'false');
  await page.getByTestId('coach-next').click();
  await expect(coach).toContainText('That is Bolpen');
});

test('the guide follows what is said, line by line, and Exit guide closes it', async ({ page }) => {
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
  await page.getByTestId('start-guide').click();
  const coach = page.getByTestId('coach');
  const say = page.getByTestId('coach-say');
  await expect(coach).toHaveAttribute('data-step', 'q1');
  if (!(await page.getByTestId('type-input').isVisible())) await page.getByTestId('type-toggle').click();
  const type = async (line: string) => {
    await page.getByTestId('type-input').fill(line);
    await page.getByTestId('type-input').press('Enter');
  };
  // Something else is heard: the coach says so, and the step waits.
  await type('the sky is grey today full stop');
  await expect(page.getByTestId('coach-heard')).toContainText('Not the line yet');
  await expect(say).toHaveAttribute('data-said', '0');
  // The line itself, in different capitals and punctuation, gets a tick, and the coach asks for the next.
  await type('The clear sky appears blue because of Rayleigh scattering full stop');
  await expect(say).toHaveAttribute('data-said', '1');
  await type('blue light has a longer wavelength than red light full stop');
  await expect(say).toHaveAttribute('data-said', '3');
  await expect(say).toContainText('line 4 of 5');
  await expect(say.locator('li.now')).toContainText('replace longer with shorter');
  await type('replace longer with shorter');
  await type('write the answer for me');
  await expect(coach).toHaveClass(/is-done/);
  await expect(page.getByTestId('coach-own')).toContainText('your own words');
  // Moving on by voice moves the guide with it, and a guide step opens its own question.
  await type('next question');
  await expect(coach).toHaveAttribute('data-step', 'q2');
  await page.getByTestId('coach-next').click();
  await expect(coach).toHaveAttribute('data-step', 'q3');
  await expect(page.getByRole('navigation', { name: 'Questions' }).locator('[aria-current="step"]')).toHaveText('3');
  // Hide leaves a small button; Exit guide closes the tour, from the card or from that button.
  await page.getByTestId('coach-hide').click();
  await expect(page.getByTestId('coach-open')).toBeVisible();
  await page.getByTestId('coach-exit-pill').click();
  await expect(page.getByTestId('coach-open')).toHaveCount(0);
  await expect(coach).toHaveCount(0);
  await expect(page.getByTestId('answer')).toBeVisible();
});

test('submitting in the middle of the guide: the coach goes forward, never back to the submitted exam', async ({ page }) => {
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
  await page.getByTestId('start-guide').click();
  const coach = page.getByTestId('coach');
  await expect(coach).toHaveAttribute('data-step', 'q1');
  if (!(await page.getByTestId('type-input').isVisible())) await page.getByTestId('type-toggle').click();
  const submitNow = async () => {
    await say(page, 'submit exam');
    await say(page, 'hand in my answers');
    await say(page, 'yes submit');
    await expect(page).toHaveURL(/\/sheet$/);
  };
  await submitNow();
  // Step 1 was never done, but the exam is over: no way back to it, only forward or a fresh tour.
  await expect(coach).toHaveAttribute('data-step', 'q1');
  await expect(coach.getByRole('button', { name: 'Back to the exam' })).toHaveCount(0);
  await expect(page.getByTestId('coach-submitted')).toBeVisible();
  await expect(page.getByTestId('coach-forward')).toBeVisible();
  // A fresh tour: a new exam, back at step 1.
  await page.getByTestId('coach-restart').click();
  await expect(page).toHaveURL(/\/exam/);
  await expect(coach).toHaveAttribute('data-step', 'q1');
  await expect(page.getByTestId('answer')).toBeVisible();
  await expect(page.getByTestId('coach-submitted')).toHaveCount(0);
  // Submitted again: forward goes to the answer sheet step.
  if (!(await page.getByTestId('type-input').isVisible())) await page.getByTestId('type-toggle').click();
  await submitNow();
  await expect(coach.getByRole('button', { name: 'Back to the exam' })).toHaveCount(0);
  await page.getByTestId('coach-forward').click();
  await expect(coach).toHaveAttribute('data-step', 'sheet');
  await expect(page).toHaveURL(/\/sheet$/);
  await expect(page.getByTestId('coach-verify')).toBeVisible();
});

test('"See a finished answer sheet" fills in the whole paper by itself and the sheet verifies', async ({ page }) => {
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
  await page.getByTestId('see-finished').click();
  await expect(page.getByTestId('autoplay')).toBeVisible();
  await expect(page).toHaveURL(/sheet$/, { timeout: 90_000 });
  await expect(page.getByTestId('sheet').locator('section.q em')).toHaveCount(0);
  await expect(page.getByTestId('sheet')).toContainText('I ∝ 1/λ⁴');
  await page.getByTestId('open-verify').click();
  await expect(page.getByTestId('verdict')).toHaveAttribute('data-ok', 'true');
});

test('the server answers health and serves the app on every path', async ({ request }) => {
  expect(await (await request.get('/api/health')).json()).toEqual({ ok: true });
  const html = await (await request.get('/verify/abc')).text();
  expect(html).toContain('<div id="app">');
});
