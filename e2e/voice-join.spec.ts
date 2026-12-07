import { expect, Page, test } from '@playwright/test';
import { FAKE, say } from './fake-speech';

// Joining an exam by voice alone, through the real speech engine (simulated recogniser): the
// start code (with Chrome's best guess one digit off), the student's details, "begin exam".

test.use({ launchOptions: { args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] } });

async function listeningOnStart(page: Page) {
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
  // No centre exam is live, so "join an exam" opens this laptop's own exam.
  await page.request.post('/api/centre/reset');
  await page.getByTestId('role-student').click();
  await page.getByTestId('signin-pick').first().click();
  await page.getByTestId('voice-on').click();
  await expect(page.getByTestId('voice-orb')).toBeVisible();
  expect(await say(page, 'join an exam')).toBe(true);
  await expect(page).toHaveURL(/\/start$/);
  return ((await page.getByTestId('demo-code-start').innerText()).match(/\d{4}/) ?? [''])[0];
}

const offByOne = (code: string) => code.slice(0, 2) + String((Number(code[2]) + 3) % 10) + code[3];
const spoken = (code: string) => code.split('').join(' ');

test('join an exam by voice: code, details, begin', async ({ page }) => {
  const code = await listeningOnStart(page);
  const begin = page.getByTestId('begin-exam');
  await expect(begin).toBeDisabled();

  // A wrong code is read back, and nothing opens.
  expect(await say(page, `my code is ${spoken(offByOne(code))}`)).toBe(true);
  await expect(page.getByTestId('start-msg')).toContainText('not the code for this exam');
  await expect(begin).toBeDisabled();

  // Chrome's best guess is one digit off, but its second guess is right: accepted.
  expect(await say(page, `my code is ${spoken(offByOne(code))}`, [`my code is ${spoken(code)}`])).toBe(true);
  await expect(page.getByTestId('voice-result')).toContainText('Code accepted');
  await expect(begin).toBeEnabled();

  // Details by voice.
  expect(await say(page, 'my name is asha rao')).toBe(true);
  await expect(page.getByTestId('join-name')).toHaveText('Asha Rao');
  expect(await say(page, 'my roll number is a one two three')).toBe(true);
  await expect(page.getByTestId('join-roll')).toHaveText('A123');

  expect(await say(page, 'begin exam')).toBe(true);
  await expect(page).toHaveURL(/\/exam$/);
  await expect(page.getByTestId('question-text')).toBeVisible();
});

test('a code said in two goes, and "begin exam" before the code', async ({ page }) => {
  const code = await listeningOnStart(page);
  expect(await say(page, 'begin exam')).toBe(true);
  await expect(page.getByTestId('voice-result')).toContainText('First say the start code');
  await expect(page).toHaveURL(/\/start$/);
  expect(await say(page, spoken(code.slice(0, 2)))).toBe(true);
  await expect(page.getByTestId('voice-result')).toContainText('Carry on');
  expect(await say(page, spoken(code.slice(2)))).toBe(true);
  await expect(page.getByTestId('begin-exam')).toBeEnabled();
});
