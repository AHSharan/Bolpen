import { expect, test } from '@playwright/test';
import { FAKE, say } from './fake-speech';

// Two Bolpen tabs in one browser share its storage, and Chrome lets only one of them listen.
// When one tab is listening or has an exam open, the others say so; the board alone, or the
// front page, never does. The notice only informs: the exam in the other tab carries on.

const ARGS = ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'];
test.use({ launchOptions: { args: ARGS } });

const TEXT = 'Bolpen is open in another tab. Use one tab per browser; for a second role use an incognito window or another browser.';

test.afterAll(async ({ request }) => {
  await request.post('/api/centre/reset');
});

test('two tabs in one browser: an exam in one tab is named in the others, the board alone never is', async ({ page, context }) => {
  await page.goto('/');
  await page.request.post('/api/centre/reset');
  await page.evaluate(async () => {
    localStorage.clear();
    sessionStorage.clear();
    await new Promise((r) => {
      const q = indexedDB.deleteDatabase('bolpen');
      q.onsuccess = q.onerror = q.onblocked = r;
    });
  });
  const set = await page.request.post('/api/centre/exams', {
    data: {
      paperId: 'p-gate',
      title: 'Two tabs',
      studentIds: ['s01'],
      startsAt: new Date(Date.now() + 60 * 60_000).toISOString(),
      durationMin: 30,
      locked: true,
    },
  });
  expect(set.ok()).toBe(true);
  const examId = ((await set.json()) as { id: string }).id;

  // Tab one: the invigilator's board.
  await page.reload();
  await page.getByTestId('role-invigilator').click();
  await page.getByTestId('signin-submit').click();
  await page.goto(`/invigilator/exams/${examId}`);
  await expect(page.getByTestId('room-status')).toBeVisible();

  // Tab two: the front page. Nothing is listening and no exam is open: no notice in either tab.
  const student = await context.newPage();
  await student.addInitScript(FAKE);
  await student.goto('/');
  await expect(student.getByTestId('try-demo')).toBeVisible();
  await student.waitForTimeout(800);
  await expect(student.getByTestId('one-tab-notice')).toHaveCount(0);
  await expect(page.getByTestId('one-tab-notice')).toHaveCount(0);

  // The sample exam in tab two, listening. The board's tab says so; the exam's own tab does not.
  await student.getByTestId('try-demo').click();
  await expect(student.getByTestId('mic-orb')).toHaveAttribute('data-state', 'listening');
  const notice = page.getByTestId('one-tab-notice');
  await expect(notice).toContainText(TEXT);
  await expect(page.getByRole('status').filter({ hasText: TEXT })).toBeVisible();
  await expect(student.getByTestId('one-tab-notice')).toHaveCount(0);
  // It takes no focus.
  expect(await page.evaluate(() => !document.activeElement?.closest('[data-testid=one-tab-notice]'))).toBe(true);

  // A tab opened now hears of the exam at once.
  const third = await context.newPage();
  await third.goto('/');
  await expect(third.getByTestId('one-tab-notice')).toContainText(TEXT);

  // Close hides it in that tab only.
  await page.getByTestId('one-tab-close').click();
  await expect(notice).toHaveCount(0);
  await expect(third.getByTestId('one-tab-notice')).toBeVisible();

  // The exam carries on in its own tab: it still writes what is said.
  expect(await say(student, 'blue light scatters the most')).toBe(true);
  await expect(student.getByTestId('answer')).toContainText('Blue light scatters the most', { timeout: 4000 });
  await expect(student.getByTestId('lock-screen')).toHaveCount(0);

  // The exam's tab goes to the front page (no exam open there, not listening): the notice goes.
  await student.goto('/');
  await expect(third.getByTestId('one-tab-notice')).toHaveCount(0);
  await expect(page.getByTestId('one-tab-notice')).toHaveCount(0);

  await student.close();
  await third.close();
});
