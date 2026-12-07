import { expect, Page, test } from '@playwright/test';

// A student's notebooks: created from the student space, written by voice (typed here, through
// the same pipeline), several pages, renamed, closed and reopened, exported, and locked while an
// exam is running on the same laptop.

async function fresh(page: Page) {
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
}

async function type(page: Page, line: string) {
  const input = page.getByTestId('type-input');
  if (!(await input.isVisible())) await page.getByTestId('type-toggle').click();
  await input.fill(line);
  await input.press('Enter');
}

test('a notebook: pages written by voice, renamed, saved, reopened and exported', async ({ page }) => {
  await fresh(page);
  // The student space: choose your name, then Practice.
  await page.getByTestId('role-student').click();
  await page.getByTestId('signin-pick').first().click();
  await expect(page).toHaveURL(/\/student$/);
  await page.getByTestId('nav-notebooks').click();
  await expect(page).toHaveURL(/\/student\/practice$/);
  await expect(page.getByTestId('spacenav')).toContainText('Practice');
  await expect(page.getByTestId('no-notebooks')).toBeVisible();

  await page.getByTestId('new-notebook').click();
  await page.getByTestId('notebook-name').fill('Physics');
  await page.getByTestId('create-notebook').click();
  await expect(page).toHaveURL(/\/notebook$/);
  if (await page.getByTestId('start-writing').isVisible().catch(() => false)) await page.getByTestId('start-writing').click();
  await expect(page.getByTestId('notebook-title')).toHaveText('Physics');
  // A notebook has no timer and nothing to submit.
  await expect(page.getByTestId('timer')).toHaveCount(0);
  await expect(page.getByTestId('finish')).toHaveCount(0);

  const answer = page.getByTestId('answer');
  await type(page, 'light travels in straight lines full stop');
  await expect(answer).toContainText('Light travels in straight lines.');
  await type(page, 'submit exam');
  await expect(page.getByTestId('last-action')).toContainText('nothing to submit');

  // A second page, by voice, then named.
  await type(page, 'new page');
  await expect(page.getByTestId('question-text')).toHaveText('Page 2');
  await type(page, 'rename page to reflection');
  await expect(page.getByTestId('question-text')).toHaveText('Reflection');
  await type(page, 'the angle of incidence equals the angle of reflection full stop');
  await type(page, 'previous page');
  await expect(answer).toContainText('Light travels in straight lines.');

  // Closing saves it; it appears in the list and opens again where it was.
  await type(page, 'close notebook');
  await expect(page).toHaveURL(/\/student\/practice$/);
  await expect(page.getByTestId('notebook-card')).toContainText('Physics');
  await expect(page.getByTestId('notebook-card')).toContainText('2 pages');
  await page.reload();
  await page.getByTestId('open-notebook').click();
  if (await page.getByTestId('start-writing').isVisible().catch(() => false)) await page.getByTestId('start-writing').click();
  await type(page, 'go to page 2');
  await expect(page.getByTestId('answer')).toContainText('The angle of incidence equals the angle of reflection.');

  // Export: every page, ready to print or save as PDF.
  await type(page, 'export');
  await expect(page).toHaveURL(/\/notebook\/print$/);
  await expect(page.getByTestId('print-page')).toHaveCount(2);
  await expect(page.getByTestId('print-page').nth(1)).toContainText('Reflection');
});

test('notebooks stay closed while an exam is running on the laptop', async ({ page }) => {
  await fresh(page);
  await page.getByTestId('try-demo').click();
  await expect(page.getByTestId('answer')).toBeVisible();
  await page.goto('/student/practice');
  await page.getByTestId('signin-pick').first().click();
  await expect(page.getByTestId('exam-lock')).toBeVisible();
  await expect(page.getByTestId('new-notebook')).toBeDisabled();
  await expect(page.getByTestId('join-exam')).toBeDisabled();
  // In the demo, the sample exam can be left to try the notebooks.
  await page.getByTestId('leave-demo-exam').click();
  await expect(page.getByTestId('exam-lock')).toHaveCount(0);
  await expect(page.getByTestId('new-notebook')).toBeEnabled();
});
