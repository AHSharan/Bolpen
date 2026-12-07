import { expect, test } from '@playwright/test';

// Speak the paper: a teacher dictates the whole paper (here typed, as Wispr Flow types it into the
// box), sees the questions, uses it, and the exam opens on the spoken questions.

test('a spoken paper becomes the exam', async ({ page }) => {
  await page.goto('/setup');
  await page
    .getByTestId('speak-paper-input')
    .fill('Science test. Question 1, 2 marks. Define refraction. Question 2, 1 mark, multiple choice. Which is a metal? Option A, iron. Option B, wood.');
  const list = page.getByTestId('speak-paper-list');
  await expect(list.locator(':scope > li')).toHaveCount(2);
  await expect(list).toContainText('Define refraction.');
  await expect(list).toContainText('Multiple choice');
  await page.getByTestId('speak-paper-use').click();
  await expect(page.getByTestId('paper-summary')).toContainText('2 questions, 3 marks');
  await page.getByTestId('start-session').click();
  const code = (await page.getByTestId('start-code').innerText()).trim();
  await page.getByRole('button', { name: 'Hand over to the student' }).click();
  await page.getByTestId('code-input').fill(code);
  await page.getByTestId('begin-exam').click();
  await expect(page.getByTestId('question-text')).toContainText('Define refraction.');
});
