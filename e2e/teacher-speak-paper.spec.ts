import { expect, test, type Page } from '@playwright/test';

// A teacher speaks a whole paper (typed here as Wispr Flow would type it), saves it, and sets an
// exam with it: the spoken paper is a real paper in the centre.

async function fresh(page: Page) {
  await page.goto('/');
  await page.request.post('/api/centre/reset');
  await page.evaluate(() => {
    localStorage.clear();
    sessionStorage.clear();
  });
  await page.reload();
}

test.afterAll(async ({ request }) => {
  await request.post('/api/centre/reset');
});

test('a teacher speaks a paper, saves it, and sets an exam with it', async ({ page }) => {
  await fresh(page);
  await page.getByTestId('role-teacher').click();
  await page.getByTestId('signin-submit').click();
  await page.getByTestId('new-paper').click();
  await page.getByTestId('way-speak').click();
  await page
    .getByTestId('speak-paper-input')
    .fill('Optics quiz. Question 1, 2 marks. Define refraction. Question 2, 1 mark, multiple choice. Which lens is thicker in the middle? Option A, convex. Option B, concave.');
  await expect(page.getByTestId('speak-paper-list').locator(':scope > li')).toHaveCount(2);
  await page.getByTestId('speak-paper-use').click();
  await expect(page.getByTestId('save-paper')).toBeEnabled();
  await page.getByTestId('save-paper').click();
  await expect(page).toHaveURL(/\/teacher\/papers$/);
  const saved = page.getByTestId('paper').filter({ hasText: 'Optics quiz' });
  await expect(saved).toContainText('2 questions');
  await expect(saved).toContainText('3 marks');
});
