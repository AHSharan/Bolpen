import { expect, Page, test } from '@playwright/test';
import { FAKE } from './fake-speech';

// Lock mode on one laptop: leaving the exam (out of full screen, another tab) covers it at once
// and stops listening; the invigilator types the start code to unlock; the answer sheet says so.

async function fresh(page: Page) {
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
}

const isFullscreen = (page: Page) => page.evaluate(() => !!document.fullscreenElement);
const listening = (page: Page) => page.evaluate(() => !!(window as any).__fake.active);

async function type(page: Page, line: string) {
  if (!(await page.getByTestId('type-input').isVisible())) await page.getByTestId('type-toggle').click();
  await page.getByTestId('type-input').fill(line);
  await page.getByTestId('type-input').press('Enter');
  await page.waitForTimeout(300);
}

/** The browser hides the tab (another tab, or the window minimised). */
const switchTab = (page: Page) =>
  page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    delete (document as any).visibilityState;
  });

test('a locked exam: leaving locks it, the start code unlocks it, and the answer sheet records each lock', async ({ page }) => {
  await fresh(page);
  await page.goto('/setup');
  await expect(page.getByTestId('lock-mode')).toBeChecked();
  await page.getByTestId('start-session').click();
  const code = ((await page.getByTestId('start-code').innerText()).match(/\d{4}/) ?? [''])[0];
  await expect(page.getByTestId('lock-note')).toBeVisible();
  await page.getByRole('button', { name: /Hand over to the student/ }).click();
  await page.getByTestId('code-input').fill(code);
  await page.getByTestId('begin-exam').click();
  await expect(page).toHaveURL(/\/exam$/);
  await expect.poll(() => isFullscreen(page)).toBe(true);
  await expect.poll(() => listening(page)).toBe(true);
  await type(page, 'the sky is blue full stop');
  await expect(page.getByTestId('answer')).toContainText('The sky is blue.');

  // Esc: out of full screen. The exam is covered at once and listening stops.
  await page.evaluate(() => document.exitFullscreen());
  const lock = page.getByTestId('lock-screen');
  await expect(lock).toBeVisible();
  await expect(lock).toContainText('Exam paused');
  await expect(page.getByTestId('lock-reason')).toContainText('You left full screen');
  await expect.poll(() => listening(page)).toBe(false);
  expect(await page.locator('.exam').evaluate((el) => (el as HTMLElement).inert)).toBe(true);
  await expect(page.getByTestId('unlock-code')).toBeFocused();

  // A wrong code does nothing; the start code unlocks, back in full screen and listening.
  await page.getByTestId('unlock-code').fill('0000');
  await page.getByTestId('unlock').click();
  await expect(page.getByTestId('unlock-msg')).toContainText('not the start code');
  await expect(lock).toBeVisible();
  await page.getByTestId('unlock-code').fill(code);
  await page.getByTestId('unlock').click();
  await expect(lock).toBeHidden();
  await expect.poll(() => isFullscreen(page)).toBe(true);
  await expect.poll(() => listening(page)).toBe(true);
  await expect(page.getByTestId('last-action')).toContainText('Unlocked');

  // Copying is blocked and recorded; Back is caught.
  await page.evaluate(() => document.dispatchEvent(new ClipboardEvent('copy', { bubbles: true, cancelable: true })));
  await expect(page.getByTestId('last-action')).toContainText('Copying is blocked');
  await page.goBack();
  await expect(page).toHaveURL(/\/exam$/);
  await expect(page.getByTestId('last-action')).toContainText('Going back is blocked');

  // Another tab: locked again. This time the invigilator adds five minutes while unlocking.
  await page.waitForTimeout(1600);
  await switchTab(page);
  await expect(lock).toBeVisible();
  await expect(page.getByTestId('lock-reason')).toContainText('You switched to another tab');
  await page.getByTestId('unlock-code').fill(code);
  await page.getByTestId('unlock-add-time').selectOption('5');
  await page.getByTestId('unlock').click();
  await expect(lock).toBeHidden();

  await type(page, 'submit exam');
  await type(page, 'hand in my answers');
  await type(page, 'yes submit');
  await expect(page).toHaveURL(/\/sheet$/);
  await expect(page.getByTestId('cover-left-window')).toContainText(/2 times, locked for \d+ s/);
  await expect(page.getByTestId('cover-left-window')).toContainText('unlocked 2 times with the start code');
  await expect(page.getByTestId('cover-lock-mode')).toContainText('1 copy or drop attempts blocked');
  await expect(page.getByTestId('cover-lock-mode')).toContainText('1 wrong unlock codes');
  await expect(page.getByTestId('cover-invigilator')).toContainText('added 5 min');
  // The record still verifies.
  await page.getByTestId('open-verify').click();
  await expect(page.getByTestId('verdict')).toHaveAttribute('data-ok', 'true');
});

test('a reload in lock mode opens the exam locked', async ({ page }) => {
  await fresh(page);
  await page.goto('/setup');
  await page.getByTestId('start-session').click();
  const code = ((await page.getByTestId('start-code').innerText()).match(/\d{4}/) ?? [''])[0];
  await page.getByRole('button', { name: /Hand over to the student/ }).click();
  await page.getByTestId('code-input').fill(code);
  await page.getByTestId('begin-exam').click();
  await expect(page).toHaveURL(/\/exam$/);
  // Closing or reloading asks first (the browser's own "Leave site?"); here the student leaves anyway.
  page.on('dialog', (d) => void d.accept());
  await page.reload();
  await expect(page.getByTestId('lock-screen')).toBeVisible();
  await expect(page.getByTestId('lock-reason')).toContainText('reloaded or closed the exam page');
  await page.getByTestId('unlock-code').fill(code);
  await page.getByTestId('unlock').click();
  await expect(page.getByTestId('lock-screen')).toBeHidden();
  await expect(page.getByTestId('question-text')).toBeVisible();
});

test('the guided demo has no lock: leaving is only recorded', async ({ page }) => {
  await fresh(page);
  await page.goto('/');
  await page.getByTestId('try-demo').click();
  await expect(page.getByTestId('question-text')).toBeVisible();
  await page.evaluate(() => document.fullscreenElement && document.exitFullscreen());
  await switchTab(page);
  await page.waitForTimeout(500);
  await expect(page.getByTestId('lock-screen')).toHaveCount(0);
});
