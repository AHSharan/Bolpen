import { expect, Page, test } from '@playwright/test';
import { FAKE, say } from './fake-speech';

// Signing in at the exam room by voice: the roll number and the date of birth, each read back and
// confirmed; a wrong date is refused and asked for again. Then the same at a computer the board
// gave to a student, who says only their date of birth.

test.use({ launchOptions: { args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] } });

test.beforeEach(async ({ page }) => {
  await page.request.post('/api/centre/reset');
});
test.afterAll(async ({ request }) => {
  await request.post('/api/centre/reset');
});

const asked = (page: Page) => page.getByTestId('signin-voice-ask');
/** Says the line and waits until Bolpen asks `next`. */
async function turn(page: Page, line: string, next: RegExp) {
  await expect.poll(() => say(page, line), { timeout: 5000 }).toBe(true);
  await expect(asked(page)).toHaveText(next);
}

test('roll number and date of birth by voice, each confirmed; a wrong date is asked for again', async ({ page }) => {
  await page.addInitScript(FAKE);
  await page.goto('/exam-room/e-today');
  // Typing stays on the page, next to the voice button.
  await expect(page.getByTestId('login-roll')).toBeVisible();
  await page.getByTestId('signin-voice').click();
  await expect(asked(page)).toHaveText('Say your roll number.');

  await turn(page, 'zero zero zero zero seven', /^Roll number 0, 0, 0, 0, 7\. Is that right\?/);
  await turn(page, 'no', /Say your roll number\.$/);
  await turn(page, 'zero zero zero zero one', /^Roll number 0, 0, 0, 0, 1\./);
  await expect(page.getByTestId('login-roll')).toHaveValue('00001');
  await turn(page, 'yes', /^Say your date of birth/);
  await turn(page, '2 January 2010', /^2 January 2010\. Is that right\?/);
  await turn(page, 'yes', /^The roll number or date of birth is wrong\. Say your roll number\.$/);

  await turn(page, 'zero zero zero zero one', /^Roll number/);
  await turn(page, 'yes', /^Say your date of birth/);
  await turn(page, '1 January 2010', /^1 January 2010/);
  await expect.poll(() => say(page, 'yes'), { timeout: 5000 }).toBe(true);
  await expect(page).toHaveURL(/\/exam$/);
});

test('"stop" ends it, and the boxes still work', async ({ page }) => {
  await page.addInitScript(FAKE);
  await page.goto('/exam-room/e-today');
  await page.getByTestId('signin-voice').click();
  await expect(asked(page)).toBeVisible();
  await expect.poll(() => say(page, 'stop'), { timeout: 5000 }).toBe(true);
  await expect(asked(page)).toBeHidden();
  await page.getByTestId('login-roll').fill('00001');
  await page.getByTestId('login-dob').fill('01/01/2010');
  await page.getByTestId('login-submit').click();
  await expect(page).toHaveURL(/\/exam$/);
});

test('the board gives a computer its student, who says only the date of birth', async ({ page, browser }) => {
  // The candidate's computer, at the login page, showing its name.
  const context = await browser.newContext({ baseURL: test.info().project.use.baseURL });
  const computer = await context.newPage();
  await computer.addInitScript(FAKE);
  await computer.goto('/exam-room/e-today');
  const name = (await computer.getByTestId('seat-name').innerText()).trim();
  expect(name).toMatch(/^[A-Z0-9]{4}$/);

  // The student has already begun, so Bolpen is asking for a roll number.
  await computer.getByTestId('signin-voice').click();
  await expect(asked(computer)).toHaveText('Say your roll number.');

  await page.goto('/');
  await page.getByTestId('role-invigilator').click();
  await page.getByTestId('signin-submit').click();
  await page.goto('/invigilator/exams/e-today');
  const seat = page.locator(`[data-testid=seat][data-computer="${name}"]`);
  await expect(seat).toBeVisible({ timeout: 10_000 });
  await seat.getByTestId('seat-student').selectOption({ label: '00005 · Kabir Singh' });

  await expect(computer.getByTestId('seat-for')).toContainText('Kabir Singh', { timeout: 10_000 });
  await expect(computer.getByTestId('login-roll')).toBeHidden();
  // It changes its question by itself: the roll number is known now.
  await expect(asked(computer)).toHaveText(/^Kabir Singh, say your date of birth/);
  await turn(computer, '1 January 2010', /^1 January 2010/);
  expect(await say(computer, 'yes')).toBe(true);
  await expect(computer).toHaveURL(/\/exam$/);
  // At their exam now, so the computer is no longer at the login page.
  await expect(seat).toBeHidden({ timeout: 25_000 });
  await context.close();
});
