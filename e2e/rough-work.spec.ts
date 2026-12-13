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
  await type(page, 'hand in my answers');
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
  await type(page, 'hand in my answers');
  await type(page, 'yes submit');
  await expect(page).toHaveURL(/\/sheet$/, { timeout: 30_000 });
  const rough = page.getByTestId('sheet-rough');
  await expect(rough.getByTestId('diagram')).toHaveCount(2);
  await expect(rough.getByTestId('math-block')).toHaveCount(1);
  await expect(rough).toContainText('So x is four.');
});

test('rough work on choice and number questions: Writing, Maths and Diagram, and the answer never changes', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.goto('/setup');
  await page.getByLabel('Question paper text').fill(
    [
      'title: Rough work',
      'Q1 [1 marks] [mode: mcq]: 45 divided by 3 is',
      'options: A) 12 | B) 15 | C) 18 | D) 5',
      'Q2 [2 marks] [mode: msq]: Which are vectors?',
      'options: A) force | B) mass | C) velocity | D) time',
      'Q3 [2 marks] [mode: nat]: A cell of 12 V drives 4 A. Find the resistance in ohm.',
    ].join('\n'),
  );
  await page.getByTestId('start-session').click();
  const code = (await page.getByTestId('start-code').innerText()).trim();
  await page.getByRole('button', { name: 'Hand over to the student' }).click();
  await page.getByTestId('code-input').fill(code);
  await page.getByTestId('begin-exam').click();
  const answer = page.getByTestId('answer');
  await expect(answer).toBeVisible();

  const questions = [
    { go: 'go to question 1', give: 'option B', holds: () => expect(page.getByTestId('option-B')).toHaveAttribute('aria-pressed', 'true') },
    { go: 'go to question 2', give: 'options A and C', holds: () => expect(page.getByTestId('option-C')).toHaveAttribute('aria-pressed', 'true') },
    { go: 'go to question 3', give: '3', holds: () => expect(page.getByTestId('nat-input')).toHaveValue('3') },
  ];
  for (const q of questions) {
    await type(page, q.go);
    await type(page, q.give);
    await q.holds();
    // Writing is on at first; a tap changes it, and the one in use says so.
    await expect(page.getByTestId('rough-text')).toHaveAttribute('aria-pressed', 'true');
    await page.getByTestId('rough-maths').click();
    await expect(page.getByTestId('rough-maths')).toHaveAttribute('aria-pressed', 'true');
    await type(page, '45 divided by 3 equals 15');
    await expect(answer.getByTestId('math-block').locator('.katex').first()).toContainText('÷');
    await page.getByTestId('rough-diagram').click();
    await type(page, 'cell at C7');
    await expect(answer.getByTestId('diagram')).toBeVisible();
    await page.getByTestId('rough-text').click();
    await type(page, 'so it is fifteen full stop');
    await expect(answer).toContainText('So it is fifteen.');
    await q.holds();
  }

  // On the sheet: each answer as given, and the working under it as not marked.
  await type(page, 'submit exam');
  await type(page, 'hand in my answers');
  await expect(page.getByTestId('confirm-bar')).toContainText('yes submit');
  await type(page, 'yes submit');
  await expect(page).toHaveURL(/\/sheet$/, { timeout: 30_000 });
  await expect(page.locator('section.q').filter({ hasText: 'Rough work (not marked)' })).toHaveCount(3);
  await expect(page.locator('section.q').first()).toContainText('✓ ticked');
  await expect(page.locator('section.q').first().getByTestId('math-block')).toHaveCount(1);
  await expect(page.getByTestId('sheet-nat')).toContainText('3');
});

// These two are about the typing box itself, where a computer has no microphone.
test('a press on the typing button just as the box opens by itself leaves it open', async ({ page }) => {
  await page.addInitScript(() => {
    // The unlucky press: at the very moment the box appears.
    new MutationObserver((_, watch) => {
      if (!document.querySelector('[data-testid="type-input"]')) return;
      watch.disconnect();
      document.querySelector<HTMLElement>('[data-testid="type-toggle"]')!.click();
      (window as any).__pressed = true;
    }).observe(document, { childList: true, subtree: true });
  });
  await freshExam(page);
  await expect.poll(() => page.evaluate(() => (window as any).__pressed)).toBe(true);
  await page.waitForTimeout(300);
  await expect(page.getByTestId('type-input')).toBeVisible();
  // Later presses close it and open it, as before.
  await page.waitForTimeout(800);
  await page.getByTestId('type-toggle').click();
  await expect(page.getByTestId('type-input')).toHaveCount(0);
  await page.getByTestId('type-toggle').click();
  await expect(page.getByTestId('type-input')).toBeVisible();
});

test('words half typed when the review page opens are still in the box', async ({ page }) => {
  await freshExam(page);
  const input = page.getByTestId('type-input');
  await expect(input).toBeVisible();
  await input.fill('hand in my answers');
  await page.getByTestId('gate-submit').click();
  await expect(page.getByTestId('review')).toBeVisible();
  await expect(input).toHaveValue('hand in my answers');
  await input.press('Enter');
  await expect(page.getByTestId('confirm-bar')).toContainText('yes submit');
  await expect(input).toHaveValue('');
});

test('letters typed while the review page opens all reach its box', async ({ page }) => {
  await freshExam(page);
  const input = page.getByTestId('type-input');
  await expect(input).toBeVisible();
  await input.fill('submit exam');
  await input.press('Enter');
  // Straight on, without looking: the page changes under these keys.
  await page.keyboard.type('hand in my answers', { delay: 8 });
  await expect(page.getByTestId('review')).toBeVisible();
  await expect(input).toHaveValue('hand in my answers');
  await expect(input).toBeFocused();
});
