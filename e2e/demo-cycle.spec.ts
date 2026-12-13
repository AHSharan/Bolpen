import { expect, Page, test } from '@playwright/test';
import { FAKE } from './fake-speech';

// The demo on one laptop: the front page's demo exam room lists today's exams; Sit opens the
// candidate login, the invigilator's Start (on the board in another window) opens the exam, and
// the computer is not locked for having been away while the invigilator pressed Start. Once the
// student is back at it, leaving locks it as usual.

test.afterAll(async ({ request }) => {
  await request.post('/api/centre/reset');
});

const hide = (page: Page) =>
  page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    delete (document as any).visibilityState;
  });

test('one laptop: the demo exam room, Sit, Start from the board, and no lock for being on the board at the start', async ({ page }) => {
  await page.addInitScript(FAKE);
  await page.goto('/');
  await page.request.post('/api/centre/reset');
  await page.reload();

  const room = page.getByTestId('demo-room');
  await expect(room.getByTestId('demo-exam')).toHaveCount(8); // one shown, the rest under "Show all"
  for (const title of ['Science and Maths', 'हिंदी', 'मराठी', 'తెలుగు', 'ગુજરાતી', 'ಕನ್ನಡ', 'GATE-style', 'JEE Main-style']) await expect(room).toContainText(title);
  await expect(room.getByTestId('demo-exam').filter({ hasText: 'GATE-style' })).toContainText('MCQ · MSQ · NAT');
  await expect(room.getByTestId('demo-board').first()).toHaveAttribute('target', '_blank');

  // Sit: the candidate login, filled in with the demo candidate, then the waiting room.
  await room.getByTestId('demo-show-all').click(); // the demo shows its main exam; the rest are under Show all
  await room.getByTestId('demo-exam').filter({ hasText: 'GATE-style' }).getByTestId('demo-sit').click();
  await expect(page).toHaveURL(/\/exam-room\/e-gate$/);
  await page.getByTestId('login-demo-fill').click();
  await expect(page.getByTestId('login-roll')).toHaveValue('00001');
  await page.getByTestId('login-submit').click();
  await expect(page.getByTestId('waiting-room')).toBeVisible();

  // Over to the board before the start: recorded, but nothing locks.
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await page.waitForTimeout(400);
  await expect(page.getByTestId('lock-screen')).toHaveCount(0);

  // Still away when the invigilator presses Start, and the window only now reported as hidden.
  await page.evaluate(() => (document.hasFocus = () => false));
  expect((await page.request.post('/api/centre/exams/e-gate/start')).ok()).toBe(true);
  await expect(page.getByTestId('question-text')).toContainText('Despite the heavy rain', { timeout: 10_000 });
  await page.waitForTimeout(1600);
  await hide(page);
  await page.waitForTimeout(400);
  await expect(page.getByTestId('lock-screen')).toHaveCount(0);

  // The two demo exams have no lock mode, so a demo on one laptop can switch windows freely:
  // leaving does not lock (lock mode itself is tested on locked exams in live-board.spec.ts).
  await page.evaluate(() => {
    delete (document as any).hasFocus;
    window.dispatchEvent(new Event('focus'));
  });
  await page.waitForTimeout(1600);
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await page.waitForTimeout(2000);
  await expect(page.getByTestId('lock-screen')).toHaveCount(0);
});

test('after End, the demo laptop goes on to the signed answer sheet or the front page', async ({ page }) => {
  await page.addInitScript(FAKE);
  await page.goto('/');
  await page.request.post('/api/centre/reset');
  await page.reload();
  await page.getByTestId('demo-show-all').click();
  await page.getByTestId('demo-exam').filter({ hasText: 'GATE-style' }).getByTestId('demo-sit').click();
  await page.getByTestId('login-demo-fill').click();
  await page.getByTestId('login-submit').click();
  await expect(page.getByTestId('waiting-room')).toBeVisible();
  expect((await page.request.post('/api/centre/exams/e-gate/start')).ok()).toBe(true);
  await expect(page.getByTestId('question-text')).toContainText('Despite the heavy rain', { timeout: 10_000 });
  await page.getByTestId('option-A').click();
  await expect(page.getByTestId('option-A')).toHaveAttribute('aria-pressed', 'true');
  expect((await page.request.post('/api/centre/exams/e-gate/end')).ok()).toBe(true);
  await expect(page.getByTestId('exam-over-sent')).toHaveText('Your answers are saved and sent.', { timeout: 15_000 });
  await expect(page.getByTestId('exam-over-home')).toBeVisible();
  await page.getByTestId('exam-over-sheet').click();
  // The cover summary is one line; Details opens it.
  await expect(page.getByTestId('cover-line')).toContainText(/, \d+ flags?$/);
  await expect(page.getByTestId('cover-summary')).toBeHidden();
  await page.getByTestId('cover-details').click();
  await expect(page.getByTestId('cover-summary')).toBeVisible();
  await expect(page.getByTestId('cover-roll')).toHaveAttribute('data-value', '00001');
  await expect(page.getByTestId('cover-centre-code')).toHaveAttribute('data-value', '000001');
  await expect(page.getByTestId('sheet-mcq').first()).toContainText('went ahead');
  await page.goto('/');
  await expect(page.getByTestId('continue-front')).toHaveCount(0);
});

test('Start the demo again: every exam back to Scheduled and this laptop free for the next candidate', async ({ page }) => {
  await page.addInitScript(FAKE);
  await page.goto('/');
  await page.request.post('/api/centre/reset');
  expect((await page.request.post('/api/centre/exams/e-hindi/start')).ok()).toBe(true);
  await page.reload();
  const hindi = page.getByTestId('demo-exam').filter({ hasText: 'हिंदी' });
  await expect(hindi).toContainText('Live now');

  page.once('dialog', (d) => d.accept());
  await page.getByTestId('demo-reset').click();
  await expect(hindi).toContainText('Scheduled', { timeout: 10_000 });
  await expect(page.getByTestId('demo-exam')).toHaveCount(8);
});
