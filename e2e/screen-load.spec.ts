import { expect, Page, test } from '@playwright/test';

// The exam's own files not arriving at first, as when the Wi-Fi in the hall drops for a moment:
// the page must not stay blank, and the exam must open with its styles.

// The offline worker would answer from its saved copy: here the files have to come from the server.
test.use({ serviceWorkers: 'block' });

/** Lets the files matching `what` fail `times` times. Returns how often they were asked for. */
async function drop(page: Page, what: RegExp, times: number) {
  const seen = { asked: 0 };
  await page.route(what, async (route) => (++seen.asked <= times ? route.abort() : route.continue()));
  return seen;
}
const EXAM_JS = /\/assets\/Exam-[^/]*\.js$/;
const EXAM_CSS = /\/assets\/Exam-[^/]*\.css$/;

test('the exam opens although its code failed to arrive twice', async ({ page }) => {
  const js = await drop(page, EXAM_JS, 2);
  await page.goto('/');
  await page.getByTestId('try-demo').click();
  await expect(page.getByTestId('answer')).toBeVisible();
  expect(js.asked).toBeGreaterThan(2);
});

test('the exam opens with its styles although they failed to arrive', async ({ page }) => {
  const css = await drop(page, EXAM_CSS, 2);
  await page.goto('/');
  await page.getByTestId('try-demo').click();
  await expect(page.getByTestId('answer')).toBeVisible();
  expect(css.asked).toBeGreaterThan(2);
  // From exam.css: the palette is a panel with its own border, beside the paper.
  await expect(page.getByTestId('palette')).toHaveCSS('border-top-style', 'solid');
});

test('when nothing arrives the page says so, and opens by itself once the connection is back', async ({ page }) => {
  let down = true;
  await page.route(EXAM_JS, (route) => (down ? route.abort() : route.continue()));
  await page.goto('/');
  await page.getByTestId('try-demo').click();
  await expect(page.getByTestId('screen-failed')).toContainText('This page has not loaded yet', { timeout: 15_000 });
  down = false;
  await page.getByTestId('screen-again').click();
  await expect(page.getByTestId('answer')).toBeVisible();
});

test('the exam opens although its code arrives in the moment between drawing the empty page and looking for it', async ({ page }) => {
  // A busy computer: what a page does after it is drawn comes late (the screens' own timer is 35 ms).
  await page.addInitScript(() => {
    const later = window.setTimeout.bind(window);
    window.setTimeout = ((run: TimerHandler, ms?: number, ...rest: unknown[]) => later(run, ms === 35 ? 500 : ms, ...rest)) as typeof window.setTimeout;
    window.requestAnimationFrame = () => 0;
  });
  await page.route(EXAM_JS, async (route) => {
    await page.waitForURL('**/exam');
    await route.continue();
  });
  await page.goto('/');
  // The front page asks for the exam's code in the background, before the click.
  await Promise.all([page.waitForRequest(EXAM_JS), page.getByTestId('try-demo').click()]);
  await expect(page.getByTestId('answer')).toBeVisible();
});
