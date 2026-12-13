import AxeBuilder from '@axe-core/playwright';
import { expect, Page, test } from '@playwright/test';

// New paper as a visual builder: a card per question (type, marks, language, words, options and
// the right answer), moved, duplicated and deleted; a live preview of the question as the student
// sees it; and the paper's text under Advanced, always the same paper as the cards.

test.beforeEach(async ({ page }) => {
  await page.request.post('/api/centre/reset');
});
test.afterAll(async ({ request }) => {
  await request.post('/api/centre/reset');
});

async function newPaper(page: Page, theme?: string) {
  await page.goto('/');
  // Signed out, with this theme (each run of the loop below starts again).
  await page.evaluate((t) => {
    localStorage.clear();
    if (t) localStorage.setItem('bolpen.theme', JSON.stringify(t));
  }, theme ?? null);
  await page.reload();
  await page.getByTestId('role-teacher').click();
  await page.getByTestId('signin-submit').click();
  await expect(page.getByTestId('signed-in-as')).toBeVisible();
  await page.goto('/teacher/papers/new');
  // Building it is where New paper opens.
  await expect(page.getByTestId('way-type')).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByTestId('paper-empty')).toBeVisible();
}

const text = (page: Page) => page.getByTestId('paper-text');

async function openAdvanced(page: Page) {
  const adv = page.getByTestId('paper-advanced');
  if (!(await adv.evaluate((d) => (d as HTMLDetailsElement).open))) await adv.locator('summary').click();
  await expect(text(page)).toBeVisible();
}

test('a teacher builds a paper with cards, and the text and the preview follow', async ({ page }) => {
  await newPaper(page);
  await page.getByTestId('paper-title').fill('Light, unit test');

  // Q1: a written question, 3 marks.
  await page.getByTestId('add-question').click();
  const q1 = page.getByTestId('outline-q-1');
  await q1.getByTestId('question-words').fill('What is refraction?');
  await q1.getByRole('button', { name: 'One mark more for question 1' }).click();
  await q1.getByRole('button', { name: 'One mark more for question 1' }).click();
  await expect(q1.getByTestId('question-marks')).toHaveValue('3');
  await expect(page.getByTestId('preview-text')).toHaveText('What is refraction?');
  await expect(page.getByTestId('preview-question')).toContainText('Q1 · 3 marks · Text · English');

  // Q2: multiple choice, B is right.
  await page.getByTestId('add-question').click();
  const q2 = page.getByTestId('outline-q-2');
  await q2.getByTestId('q-type-mcq').check();
  await q2.getByTestId('question-words').fill('Which lens is thicker in the middle?');
  await q2.getByTestId('question-option-A').fill('concave');
  await q2.getByTestId('question-option-B').fill('convex');
  await q2.getByTestId('question-right-B').check();
  await expect(page.getByTestId('preview-options')).toContainText('convex');

  // Q3: numerical, in Hindi.
  await page.getByTestId('add-question').click();
  const q3 = page.getByTestId('outline-q-3');
  await q3.getByTestId('q-type-nat').check();
  await q3.getByTestId('question-lang').selectOption('hi');
  await q3.getByTestId('question-words').fill('2 और 3 का योग?');
  await q3.getByTestId('question-answer').fill('5');
  await expect(page.getByTestId('preview-question')).toContainText('हिंदी');

  await openAdvanced(page);
  await expect(text(page)).toHaveValue(
    [
      'Q1 [3 marks]: What is refraction?',
      'Q2 [mode: mcq]: Which lens is thicker in the middle?',
      'options: A) concave | B) convex',
      'answer: B',
      'Q3 [mode: nat] [lang: hi]: 2 और 3 का योग?',
      'answer: 5',
    ].join('\n'),
  );
  await expect(page.getByTestId('paper-summary')).toContainText('3 questions, 5 marks');

  // Move Q3 up, duplicate it, delete the copy and bring it back.
  await q3.getByTestId('q-up-3').click();
  await expect(page.getByTestId('outline-q-2').getByTestId('question-words')).toHaveValue('2 और 3 का योग?');
  await expect(text(page)).toHaveValue(/Q2 \[mode: nat\] \[lang: hi\]: 2 और 3 का योग\?\nanswer: 5\nQ3 \[mode: mcq\]/);
  await page.getByTestId('outline-q-1').getByTestId('q-copy-1').click();
  await expect(page.getByTestId('paper-summary')).toContainText('4 questions, 8 marks');
  await page.getByTestId('outline-q-2').getByTestId('question-delete').click();
  await expect(page.getByTestId('paper-summary')).toContainText('3 questions, 5 marks');
  await page.getByTestId('question-undo-btn').click();
  await expect(page.getByTestId('paper-summary')).toContainText('4 questions, 8 marks');

  // A change in the text shows on the cards at once.
  await text(page).fill('Q1 [2 marks]: State Snell’s law.\nQ2 [mode: msq]: Which are vectors?\noptions: speed | velocity | force\nanswer: B, C');
  await expect(page.getByTestId('outline-q-1').getByTestId('question-words')).toHaveValue('State Snell’s law.');
  await expect(page.getByTestId('outline-q-2').getByTestId('question-right-C')).toBeChecked();
  await expect(page.getByTestId('outline-q-2').getByTestId('q-type-msq')).toBeChecked();

  await page.getByTestId('save-paper').click();
  await expect(page).toHaveURL(/\/teacher\/papers$/);
  const papers = (await (await page.request.get('/api/centre/papers')).json()) as { title: string }[];
  expect(papers.some((p) => p.title === 'Light, unit test')).toBe(true);
});

test('the builder and its fields pass the WCAG checks in light, dark and high contrast', async ({ page }) => {
  for (const theme of ['light', 'dark', 'contrast']) {
    await newPaper(page, theme);
    await page.getByTestId('add-question').click();
    await page.getByTestId('outline-q-1').getByTestId('q-type-mcq').check();
    await page.getByTestId('outline-q-1').getByTestId('question-words').fill('Which is a vector?');
    await openAdvanced(page);
    await page.waitForTimeout(300);
    const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    const problems = r.violations.map(
      (v) =>
        `${theme}: ${v.id} ${v.help} → ${v.nodes
          .slice(0, 3)
          .map((n) => n.target.join(' '))
          .join(' | ')}`,
    );
    expect(problems, problems.join('\n')).toEqual([]);
    // A field with focus shows the teal line, and the edge is clear.
    const words = page.getByTestId('outline-q-1').getByTestId('question-words');
    await words.focus();
    // 1.5 px is rounded to whole screen pixels on some displays: the edge must simply be there.
    expect(parseFloat(await words.evaluate((el) => getComputedStyle(el).borderTopWidth))).toBeGreaterThanOrEqual(1);
    expect(await words.evaluate((el) => getComputedStyle(el).boxShadow)).toContain('inset');
  }
});
