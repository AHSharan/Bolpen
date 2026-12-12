import { expect, test } from '@playwright/test';
import { FAKE, say } from './fake-speech';

// The Accuracy page: Bolpen's score on the 150 phrases, worked out in the browser, and a voice
// session through the (simulated) recogniser, saved as a file for tests/accuracy/recordings.

test.use({ launchOptions: { args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] } });

test('Bolpen\'s score, and every phrase with its result', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('choice-accuracy').click();
  await expect(page).toHaveURL(/\/accuracy$/);
  // Every phrase is right: one line, and the score by area is kept for screen readers.
  await expect(page.getByTestId('acc-score')).toHaveText('150 of 150 phrases right');
  await expect(page.getByRole('list', { name: 'Score by area' }).getByRole('listitem').first()).toContainText(/\d+\/\d+/);
  await page.getByText('See every phrase').click();
  await expect(page.getByTestId('acc-table').locator('tbody tr')).toHaveCount(150);
  await page.getByTestId('acc-filter').selectOption('Maths');
  // 23: two maths phrases made room for Kannada, keeping the total at 150.
  await expect(page.getByTestId('acc-table').locator('tbody tr')).toHaveCount(23);
  // Maths is shown as maths.
  await expect(page.getByTestId('acc-table').locator('.katex').first()).toBeVisible();
});

test('a voice session: one line right, one misheard, then saved', async ({ page }) => {
  await page.addInitScript(FAKE);
  await page.goto('/accuracy');
  await page.evaluate(() => localStorage.removeItem('bolpen.accuracy.sessions'));
  await page.getByTestId('voice-test-start').click();
  const prompt = page.getByTestId('voice-prompt');
  const speak = async (text: string) => expect.poll(() => say(page, text)).toBe(true);

  // Read the line exactly: right.
  await speak(await prompt.innerText());
  await expect(page.getByTestId('voice-take')).toContainText('✓ Right');
  await expect(page.getByTestId('voice-take')).toContainText('100% of the words');

  // It moves on by itself; the next line, misheard: not right, and the summary counts both.
  await expect(page.getByTestId('voice-take')).toHaveCount(0, { timeout: 5000 });
  await speak('banana');
  await expect(page.getByTestId('voice-take')).toContainText('✗ Not right');
  await expect(page.getByTestId('voice-summary')).toContainText('50% right end to end over 2 lines');

  await page.getByRole('button', { name: 'Stop' }).click();
  const download = page.waitForEvent('download');
  await page.getByTestId('voice-save').click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^accuracy-.*\.json$/);
  const saved = JSON.parse((await page.evaluate(() => localStorage.getItem('bolpen.accuracy.sessions'))) ?? '[]');
  expect(saved[0].takes).toHaveLength(2);
  expect(saved[0].takes[0].pass).toBe(true);
  expect(saved[0].takes[1].pass).toBe(false);
});
