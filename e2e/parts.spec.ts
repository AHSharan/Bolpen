import { expect, Page, test } from '@playwright/test';
import { FAKE, sayWhenListening } from './fake-speech';

// A paper in parts: the tabs, the palette grouped by part and moving by voice in the JEE
// Main-style demo exam; and a teacher making such a paper from a pattern.

test.use({ launchOptions: { args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] } });

test.beforeEach(async ({ page }) => {
  await page.request.post('/api/centre/reset');
});
test.afterAll(async ({ request }) => {
  await request.post('/api/centre/reset');
});

const said = sayWhenListening;
const line = (page: Page) => page.getByTestId('question-line');

test('the JEE Main-style exam: tabs, the palette by part, and "go to part B", "next section", "chemistry"', async ({ page }) => {
  await page.addInitScript(FAKE);
  await page.goto('/exam-room/e-jee');
  await page.getByTestId('login-demo-fill').click();
  await page.getByTestId('login-submit').click();
  await expect(page.getByTestId('waiting-room')).toBeVisible();
  expect((await page.request.post('/api/centre/exams/e-jee/start')).ok()).toBe(true);
  await expect(page.getByTestId('question-text')).toContainText('A ball is thrown', { timeout: 10_000 });

  const tab = (n: number) => page.getByTestId(`part-tab-${n}`);
  await expect(tab(1)).toContainText('Physics');
  await expect(tab(2)).toContainText('Chemistry');
  await expect(tab(3)).toContainText('Mathematics');
  await expect(tab(1)).toHaveAttribute('aria-current', 'true');
  await expect(line(page)).toContainText('4 marks (−1 if wrong)');
  // For a screen reader: its name has the words it shows, then what the numbers mean.
  await expect(tab(1)).toHaveAccessibleName('Physics 0/6');
  await expect(tab(1)).toHaveAccessibleDescription('0 of 6 answered');
  await expect(page.getByTestId('section-name')).toHaveText('Section A, Multiple choice');
  for (const n of [1, 2, 3]) await expect(page.getByTestId(`palette-part-${n}`).locator('.cbt-palette > li')).toHaveCount(6);

  await said(page, 'option B');
  await expect(tab(1)).toContainText('1/6');
  await said(page, 'next section');
  await expect(line(page)).toContainText('Q5');
  await expect(page.getByTestId('section-name')).toHaveText('Section B, Numerical value');
  await said(page, 'go to part B');
  await expect(line(page)).toContainText('Q7');
  await expect(tab(2)).toHaveAttribute('aria-current', 'true');
  await said(page, 'mathematics');
  await expect(line(page)).toContainText('Q13');
  await said(page, 'section B of chemistry');
  await expect(line(page)).toContainText('Q11');
  await tab(1).click();
  await expect(line(page)).toContainText('Q1 ');

  // The same headings before handing in.
  await said(page, 'submit exam');
  await expect(page.getByTestId('review-part').first()).toContainText('Physics');
  await expect(page.getByTestId('review-part')).toHaveCount(6);
});

test('a teacher starts from the JEE Main pattern, writes a question, changes a section and adds a part', async ({ page }) => {
  page.on('dialog', (d) => void d.accept());
  await page.goto('/');
  await page.getByTestId('role-teacher').click();
  await page.getByTestId('signin-submit').click();
  await expect(page.getByTestId('signed-in-as')).toBeVisible();
  await page.goto('/teacher/papers/new');
  await page.getByTestId('way-type').click();
  await page.getByTestId('paper-pattern').selectOption('jee');
  await expect(page.getByTestId('paper-summary')).toContainText('75 questions, 300 marks');
  await expect(page.getByTestId('paper-errors')).toHaveText('75 questions are still to write.');
  await expect(page.getByTestId('save-paper')).toBeDisabled();

  await page.getByTestId('edit-q-1').click();
  await page.getByTestId('question-words').fill('The SI unit of charge is');
  await page.getByTestId('question-options').fill('ampere\ncoulomb\nvolt\nohm');
  await page.getByTestId('question-answer').fill('B');
  await page.getByTestId('question-save').click();
  // Straight on to the next one.
  await expect(page.getByTestId('question-form')).toContainText('Question 2');
  await expect(page.getByTestId('outline-q-1')).toContainText('answer B');
  await expect(page.getByTestId('paper-errors')).toHaveText('74 questions are still to write.');

  // The second heading is Physics, Section A.
  await page.getByTestId('edit-heading-2').click();
  await page.getByTestId('heading-marks').fill('5');
  await page.getByTestId('heading-save').click();
  await expect(page.getByTestId('paper-summary')).toContainText('75 questions, 320 marks');

  await page.getByTestId('add-part').click();
  await expect(page.getByTestId('paper-summary')).toContainText('76 questions');
  await expect(page.getByTestId('question-form')).toContainText('Question 76');
});

test('a paper made with the buttons alone saves, and its parts are kept', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('role-teacher').click();
  await page.getByTestId('signin-submit').click();
  await expect(page.getByTestId('signed-in-as')).toBeVisible();
  await page.goto('/teacher/papers/new');
  await page.getByTestId('way-type').click();
  for (const words of ['State Ohm’s law.', 'What is a catalyst?']) {
    await page.getByTestId('add-part').click();
    await page.getByTestId('question-words').fill(words);
    await page.getByTestId('question-save').click();
  }
  await page.getByTestId('paper-title').fill('Two parts');
  await page.getByTestId('save-paper').click();
  await expect(page).toHaveURL(/\/teacher\/papers$/);
  const papers = (await (await page.request.get('/api/centre/papers')).json()) as { title: string; source: string }[];
  expect(papers.find((p) => p.title === 'Two parts')!.source).toBe('part: Part A\nQ1: State Ohm’s law.\npart: Part B\nQ2: What is a catalyst?');
});
