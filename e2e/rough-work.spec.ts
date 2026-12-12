import { expect, Page, test } from '@playwright/test';

// Rough work in an exam: every question has a rough-work area, by voice or by the switch. It is
// kept in the signed record and shown on the answer sheet, crossed through, as not marked.

async function freshExam(page: Page) {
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
  await expect(page.getByTestId('answer')).toBeVisible();
}

async function type(page: Page, line: string) {
  const input = page.getByTestId('type-input');
  if (!(await input.isVisible())) await page.getByTestId('type-toggle').click();
  await input.fill(line);
  await input.press('Enter');
}

test('rough work for any question: kept, crossed through, never the answer', async ({ page }) => {
  await freshExam(page);
  const answer = page.getByTestId('answer');
  await expect(answer).toHaveAttribute('data-area', 'answer');

  // By voice: rough work opens on squared paper, and what is said goes there.
  await type(page, 'rough work');
  await expect(answer).toHaveAttribute('data-area', 'rough');
  await expect(page.getByTestId('rough-label')).toContainText('not marked');
  await type(page, 'blue is about 450 nanometres and red about 700 full stop');
  await expect(answer).toContainText('Blue is about 450 nanometres and red about 700.');

  // Back to the answer: the rough work is not in it.
  await type(page, 'back to answer');
  await expect(answer).toHaveAttribute('data-area', 'answer');
  await expect(answer).not.toContainText('nanometres');
  await type(page, 'the sky is blue because of Rayleigh scattering full stop');

  // The switch does the same, and moving to another question lands on its answer.
  await page.getByTestId('area-rough').click();
  await expect(answer).toContainText('450 nanometres');
  await type(page, 'next question');
  await expect(answer).toHaveAttribute('data-area', 'answer');

  // On the signed answer sheet: the answer, and the rough work crossed through as not marked.
  await type(page, 'submit exam');
  await expect(page.getByTestId('confirm-bar')).toContainText('yes submit');
  await type(page, 'yes submit');
  await expect(page).toHaveURL(/\/sheet$/, { timeout: 30_000 });
  const rough = page.getByTestId('sheet-rough');
  await expect(rough).toHaveCount(1);
  await expect(rough).toContainText('Rough work (not marked)');
  await expect(rough).toContainText('450 nanometres');
  await expect(page.locator('section.q').first()).toContainText('The sky is blue because of Rayleigh scattering.');
});

test('rough work: diagrams on a grid, another diagram, maths, then back to words', async ({ page }) => {
  await freshExam(page);
  const answer = page.getByTestId('answer');
  await type(page, 'rough work');
  await expect(answer).toHaveAttribute('data-area', 'rough');

  // "add a diagram" shows a live grid; diagram commands draw on it.
  await type(page, 'add a diagram');
  await expect(page.getByTestId('board')).toBeVisible();
  await type(page, 'point A at B2');
  await expect(page.getByTestId('diagram')).toHaveCount(1);

  // "next diagram" adds a second grid; the first stays as a drawing above it.
  await type(page, 'next diagram');
  await type(page, 'point B at C3');
  await expect(page.getByTestId('diagram')).toHaveCount(2);

  // "maths" for the working, then "back to writing" for words, all in the rough work.
  await type(page, 'maths');
  await type(page, 'x equals 4');
  await expect(page.getByTestId('math-block')).toHaveCount(1);
  await type(page, 'back to writing');
  await type(page, 'so x is four full stop');
  await expect(answer).toContainText('So x is four.');

  // The answer itself has none of it.
  await type(page, 'back to answer');
  await expect(answer).toHaveAttribute('data-area', 'answer');
  await expect(page.getByTestId('diagram')).toHaveCount(0);
  await expect(page.getByTestId('math-block')).toHaveCount(0);

  // On the answer sheet both diagrams and the maths are in the rough work, not marked.
  await type(page, 'submit exam');
  await type(page, 'yes submit');
  await expect(page).toHaveURL(/\/sheet$/, { timeout: 30_000 });
  const rough = page.getByTestId('sheet-rough');
  await expect(rough.getByTestId('diagram')).toHaveCount(2);
  await expect(rough.getByTestId('math-block')).toHaveCount(1);
  await expect(rough).toContainText('So x is four.');
});
