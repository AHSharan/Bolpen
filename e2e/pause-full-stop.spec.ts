import { expect, Page, test } from '@playwright/test';
import { FAKE, hear, say } from './fake-speech';

// Dictating a whole paragraph without saying "full stop": a pause ends the sentence. The
// added full stop shows like any other, the dock says so, "undo" removes it, and the answer
// sheet lists every full stop Bolpen added.

test.use({ launchOptions: { args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] } });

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
  await page.getByTestId('try-demo').click();
  await expect(page.getByTestId('mic-orb')).toHaveAttribute('data-state', 'listening');
}

const active = (page: Page) => page.evaluate(() => !!(window as any).__fake.active);

test('full stops on pauses: added, shown, undone, turned off and on, and on the answer sheet', async ({ page }) => {
  await freshDemo(page);
  const answer = page.getByTestId('answer');
  const chip = page.getByTestId('last-action');

  // A pause after a sentence ends it; the next words start with a capital.
  expect(await say(page, 'blue light scatters the most')).toBe(true);
  await expect(answer).toContainText('Blue light scatters the most.', { timeout: 4000 });
  await expect(chip).toContainText('Full stop added after a pause. Say "undo" to remove it.');
  expect(await say(page, 'its wavelength is short')).toBe(true);
  // Sentence numbers sit between sentences on screen, so each sentence is checked on its own.
  await expect(answer).toContainText('Blue light scatters the most.');
  await expect(answer).toContainText('Its wavelength is short');

  // Speaking again before the pause is over: no full stop in the middle.
  expect(await hear(page, 'compared')).toBe(true);
  await page.waitForTimeout(800);
  expect(await say(page, 'compared with red light')).toBe(true);
  await expect(answer).toContainText('Its wavelength is short compared with red light.', { timeout: 4000 });
  await expect(answer).not.toContainText('short. Compared');

  // "undo" removes it, and it does not come back by itself.
  expect(await say(page, 'undo')).toBe(true);
  await expect(chip).toContainText('Removed the full stop Bolpen added after the pause.');
  await page.waitForTimeout(2000);
  await expect(answer).toContainText('compared with red light');
  await expect(answer).not.toContainText('red light.');

  // A spoken full stop still works, once.
  expect(await say(page, 'full stop')).toBe(true);
  await expect(answer).toContainText('compared with red light.');
  await expect(answer).not.toContainText('light..');

  // A short fragment is left open.
  expect(await say(page, 'the sky')).toBe(true);
  await page.waitForTimeout(2000);
  await expect(answer).not.toContainText('The sky.');

  // Off by voice, then on again.
  expect(await say(page, 'stop adding full stops')).toBe(true);
  await expect(chip).toContainText('full stops on pauses are off');
  expect(await say(page, 'looks blue in the day')).toBe(true);
  await page.waitForTimeout(2000);
  await expect(answer).toContainText('The sky looks blue in the day');
  await expect(answer).not.toContainText('in the day.');
  expect(await say(page, 'add full stops on pauses')).toBe(true);
  await expect(chip).toContainText('full stops on pauses are on');
  expect(await say(page, 'and red at sunset')).toBe(true);
  await expect(answer).toContainText('The sky looks blue in the day and red at sunset.', { timeout: 4000 });

  // Never in maths.
  expect(await say(page, 'go to question 3')).toBe(true);
  expect(await say(page, 'by Pythagoras theorem AC square equals AB square plus BC square')).toBe(true);
  await page.waitForTimeout(2000);
  await expect(chip).not.toContainText('Full stop added');

  // The answer sheet says which full stops Bolpen added, and which one the student removed.
  await expect.poll(() => active(page), { timeout: 5000 }).toBe(true);
  await say(page, 'submit exam');
  await expect(page.getByTestId('review')).toBeVisible();
  await expect.poll(() => active(page), { timeout: 5000 }).toBe(true);
  await say(page, 'yes submit');
  await expect(page).toHaveURL(/\/sheet$/);
  await expect(page.getByTestId('cover-pause-stops')).toContainText('Yes: 3, of which 1 removed again by the candidate');
  const note = page.getByTestId('sheet-pause-stops').first();
  await expect(note).toContainText('Full stops added by Bolpen after a pause');
  await expect(note).toContainText('Blue light scatters the most');
  await expect(note).toContainText('(removed again by the candidate)');
  await expect(page.getByTestId('sheet')).toContainText('The sky looks blue in the day and red at sunset.');
});

test('full stops on pauses can be turned off by the invigilator', async ({ page }) => {
  await page.addInitScript(FAKE);
  await page.goto('/setup');
  const box = page.getByTestId('pause-full-stops');
  await expect(box).toBeChecked();
  await box.uncheck();
  await page.getByTestId('start-session').click();
  const code = ((await page.getByTestId('start-code').innerText()).match(/\d{4}/) ?? [''])[0];
  await page.getByRole('button', { name: /Hand over to the student/ }).click();
  await page.getByTestId('code-input').fill(code);
  await page.getByTestId('begin-exam').click();
  await expect(page).toHaveURL(/\/exam$/);
  await expect.poll(() => active(page), { timeout: 5000 }).toBe(true);
  expect(await say(page, 'blue light scatters the most')).toBe(true);
  await page.waitForTimeout(2500);
  await expect(page.getByTestId('answer')).toContainText('Blue light scatters the most');
  await expect(page.getByTestId('answer')).not.toContainText('the most.');
});
