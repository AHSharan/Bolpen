import { expect, Page, test } from '@playwright/test';
import { FAKE, say } from './fake-speech';

// The microphone stays on as the student moves around, by voice or with the browser's Back
// button, and every screen answers it: the home page and the teacher's screens included. Any
// screen scrolls by voice.

test.use({ launchOptions: { args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] } });

async function listeningOnStudent(page: Page) {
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
  await page.getByTestId('role-student').click();
  await page.getByTestId('signin-pick').first().click();
  await expect(page).toHaveURL(/\/student$/);
  await page.getByTestId('voice-on').click();
  await expect(page.getByTestId('voice-orb')).toBeVisible();
}

test('voice keeps working after going home and back, by voice and by the Back button', async ({ page }) => {
  await listeningOnStudent(page);
  const result = page.getByTestId('voice-result');

  // "go home": the home page now listens and shows the voice bar.
  expect(await say(page, 'go home')).toBe(true);
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByTestId('voicebar')).toBeVisible();
  expect(await say(page, 'teacher')).toBe(true);
  await expect(page).toHaveURL(/\/teacher$/);
  await expect(page.getByTestId('voicebar')).toBeVisible();

  // "go back" by voice, then the browser's Back button: still listening on each screen.
  expect(await say(page, 'go back')).toBe(true);
  await expect(page).toHaveURL(/\/$/);
  expect(await say(page, 'student')).toBe(true);
  await expect(page).toHaveURL(/\/student$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByTestId('voice-orb')).toBeVisible();
  expect(await say(page, 'check a sheet')).toBe(true);
  await expect(page).toHaveURL(/\/verify$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/$/);
  expect(await say(page, 'notebooks')).toBe(true);
  await expect(page).toHaveURL(/\/student\/practice$/);

  // Words that are not commands are answered, not ignored.
  await page.goBack();
  expect(await say(page, 'the sky is green')).toBe(true);
  await expect(result).toContainText('not a command');
});

test('scrolling by voice on the home page', async ({ page }) => {
  await listeningOnStudent(page);
  expect(await say(page, 'go home')).toBe(true);
  await expect(page).toHaveURL(/\/$/);
  const y = () => page.evaluate(() => scrollY);

  expect(await say(page, 'scroll down')).toBe(true);
  await expect.poll(y).toBeGreaterThan(100);
  const once = await y();
  expect(await say(page, 'scroll down')).toBe(true);
  await expect.poll(y).toBeGreaterThan(once);
  expect(await say(page, 'go to the bottom')).toBe(true);
  await expect.poll(() => page.evaluate(() => Math.abs(scrollY + innerHeight - document.documentElement.scrollHeight) < 6)).toBe(true);
  expect(await say(page, 'scroll down')).toBe(true);
  await expect(page.getByTestId('voice-result')).toContainText('Already at the bottom');
  expect(await say(page, 'scroll up')).toBe(true);
  expect(await say(page, 'go to the top')).toBe(true);
  await expect.poll(y).toBeLessThan(4);
  expect(await say(page, 'scroll up')).toBe(true);
  await expect(page.getByTestId('voice-result')).toContainText('Already at the top');
});

test('"scroll down" in a notebook scrolls and writes nothing', async ({ page }) => {
  await listeningOnStudent(page);
  expect(await say(page, 'practice')).toBe(true);
  await expect(page).toHaveURL(/\/student\/practice$/);
  expect(await say(page, 'new notebook history')).toBe(true);
  await expect(page).toHaveURL(/\/notebook$/);
  for (let i = 1; i <= 25; i++) expect(await say(page, `line ${i} of a long page new paragraph`)).toBe(true);
  await expect(page.getByTestId('answer')).toContainText('Line 25');
  expect(await say(page, 'go to the top')).toBe(true);
  expect(await say(page, 'scroll down')).toBe(true);
  await expect(page.getByTestId('last-action')).toContainText(/Scrolled down|already showing/);
  await expect(page.getByTestId('answer')).not.toContainText('scroll');
  await expect(page.getByTestId('answer')).not.toContainText('Scroll');
});

test('with Settings open, "scroll down" scrolls Settings, not the page behind it', async ({ page }) => {
  await listeningOnStudent(page);
  expect(await say(page, 'go home')).toBe(true);
  await expect(page).toHaveURL(/\/$/);
  expect(await say(page, 'open settings')).toBe(true);
  await expect(page.getByTestId('settings')).toBeVisible();
  const inside = () => page.evaluate(() => document.querySelector('.settings-in')?.scrollTop ?? -1);
  expect(await say(page, 'scroll down')).toBe(true);
  await expect.poll(inside).toBeGreaterThan(50);
  expect(await page.evaluate(() => scrollY)).toBeLessThan(4);
  expect(await say(page, 'go to the top')).toBe(true);
  await expect.poll(inside).toBeLessThan(4);
  expect(await say(page, 'close')).toBe(true);
  await expect(page.getByTestId('settings')).toBeHidden();
});
