import { Browser, chromium, expect, Page, test } from '@playwright/test';
import { FAKE } from './fake-speech';

// Two candidates on two separate browsers (two processes, as on two computers in the room) and
// one invigilator. Start, Lock all, Unlock all and End reach both; leaving the window (Alt+Tab)
// on one computer locks only that one.

const ARGS = ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'];
test.use({ launchOptions: { args: ARGS } });

test.afterAll(async ({ request }) => {
  await request.post('/api/centre/reset');
});

/** A candidate's computer: a browser of its own, signed in from the class list, then logged into the exam room. */
async function candidate(browser: Browser, name: string, roll: string, dob: string, examId: string): Promise<Page> {
  const context = await browser.newContext({ baseURL: test.info().project.use.baseURL, viewport: { width: 1366, height: 768 }, locale: 'en-IN', colorScheme: 'light' });
  const page = await context.newPage();
  await page.addInitScript(FAKE);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.getByTestId('role-student').click();
  await page.getByTestId('signin-pick').filter({ hasText: name }).click();
  await page.getByTestId('coming-exam').filter({ hasText: 'Two computers' }).getByTestId('enter-room').click();
  await expect(page).toHaveURL(new RegExp(`/exam-room/${examId}$`));
  await page.getByTestId('login-roll').fill(roll);
  await page.getByTestId('login-dob').fill(dob);
  await page.getByTestId('login-submit').click();
  await expect(page.getByTestId('waiting-room')).toBeVisible();
  return page;
}

test('two candidates on two browsers: Start, Lock all, Unlock all and End reach both; Alt+Tab locks only the one who left', async ({ page }) => {
  await page.goto('/');
  await page.request.post('/api/centre/reset');
  const set = await page.request.post('/api/centre/exams', {
    data: { paperId: 'p-gate', title: 'Two computers', studentIds: ['s01', 's02'], startsAt: new Date(Date.now() + 60 * 60_000).toISOString(), durationMin: 30, locked: true },
  });
  expect(set.ok()).toBe(true);
  const examId = ((await set.json()) as { id: string }).id;

  const one = await chromium.launch({ args: ARGS });
  const two = await chromium.launch({ args: ARGS });
  try {
    const aarav = await candidate(one, 'Aarav Sharma', '10A-01', '2010-03-14', examId);
    const ananya = await candidate(two, 'Ananya Iyer', '10A-02', '2010-07-02', examId);
    const both = [aarav, ananya];

    // The invigilator's exam room: both ready, then Start.
    await page.getByTestId('role-invigilator').click();
    await page.getByTestId('signin-submit').click();
    await page.goto(`/invigilator/exams/${examId}`);
    const card = (name: string) => page.getByTestId('board-card').filter({ hasText: name });
    await expect(page.getByTestId('room-ready')).toHaveText('2 of 2 ready', { timeout: 10_000 });
    await page.getByTestId('start-exam').click();
    if (await page.getByTestId('start-yes').isVisible()) await page.getByTestId('start-yes').click();
    for (const p of both) await expect(p.getByTestId('question-text')).toContainText('Section A', { timeout: 10_000 });
    await expect(card('Aarav Sharma').getByTestId('board-state')).toHaveText('Writing', { timeout: 10_000 });
    await expect(card('Ananya Iyer').getByTestId('board-state')).toHaveText('Writing', { timeout: 10_000 });

    // Lock all, then Unlock all: both computers, each in its own browser.
    await page.getByTestId('lock-all').click();
    for (const p of both) await expect(p.getByTestId('lock-screen')).toContainText('Your invigilator locked this computer.', { timeout: 10_000 });
    await page.getByTestId('unlock-all').click();
    for (const p of both) await expect(p.getByTestId('lock-screen')).toBeHidden({ timeout: 10_000 });

    // Alt+Tab on Aarav's computer: his locks, Ananya's does not, and the board names him.
    await aarav.waitForTimeout(1600);
    await aarav.evaluate(() => window.dispatchEvent(new Event('blur')));
    await expect(aarav.getByTestId('lock-screen')).toContainText('Exam paused');
    await expect(page.getByTestId('board-alert')).toContainText('Aarav Sharma', { timeout: 10_000 });
    await expect(card('Aarav Sharma').getByTestId('board-state')).toHaveText('Locked', { timeout: 10_000 });
    await expect(ananya.getByTestId('lock-screen')).toHaveCount(0);
    await expect(card('Ananya Iyer').getByTestId('board-state')).toHaveText('Writing');
    await page.getByTestId('board-alert').getByRole('button', { name: 'Unlock Aarav Sharma' }).click();
    await expect(aarav.getByTestId('lock-screen')).toBeHidden({ timeout: 10_000 });

    // End: both computers submit and say the exam is over.
    await page.getByTestId('end-all').click();
    await page.getByTestId('end-yes').click();
    for (const p of both) {
      await expect(p.getByTestId('exam-over')).toContainText('Your exam is over', { timeout: 15_000 });
      await expect(p.getByTestId('exam-over-sent')).toHaveText('Your answers are saved and sent.', { timeout: 15_000 });
    }
    await expect(page.getByTestId('room-status')).toHaveText(/Ended/, { timeout: 10_000 });
  } finally {
    await one.close();
    await two.close();
  }
});
