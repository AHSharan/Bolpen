import { expect, Page, test } from '@playwright/test';

// The GATE/JEE exam screen: the question palette with its five statuses (shape, colour and
// name), the five buttons and their voice commands, "how many are left?", and the summary
// before submitting.

async function examWith(page: Page, paperText: string) {
  await page.goto('/');
  await page.evaluate(async () => {
    localStorage.clear();
    sessionStorage.clear();
    await new Promise((r) => {
      const q = indexedDB.deleteDatabase('bolpen');
      q.onsuccess = q.onerror = q.onblocked = r;
    });
  });
  await page.goto('/setup');
  await page.getByLabel('Question paper text').fill(paperText);
  await page.getByTestId('start-session').click();
  const code = (await page.getByTestId('start-code').innerText()).trim();
  await page.getByRole('button', { name: 'Hand over to the student' }).click();
  await page.getByTestId('code-input').fill(code);
  await page.getByTestId('begin-exam').click();
  await expect(page.getByTestId('answer')).toBeVisible();
}

async function say(page: Page, line: string) {
  const input = page.getByTestId('type-input');
  // Without a microphone the typing box opens by itself a moment after the exam opens: a click
  // on the keyboard button just as it opens would close it again, so check it stayed open.
  await expect(async () => {
    if (!(await input.isVisible())) await page.getByTestId('type-toggle').click();
    await expect(input).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 10_000 });
  await input.fill(line);
  await input.press('Enter');
  await page.waitForTimeout(250);
}

const status = (page: Page, n: number) => page.getByTestId(`palette-${n}`);
const count = (page: Page, st: string) => page.getByTestId(`count-${st}`);

const PAPER = [
  'title: GATE practice',
  'Q1 [1 marks] [mode: mcq]: The SI unit of charge is',
  'options: A) ampere | B) coulomb | C) volt | D) ohm',
  'Q2 [2 marks] [mode: msq]: Which are vectors?',
  'options: A) force | B) mass | C) velocity | D) time',
  'Q3 [2 marks] [mode: nat]: 6 V across 3 ohm drives a current, in amperes, of',
  'Q4 [1 marks] [mode: mcq]: Light is',
  'options: A) a wave | B) a sound',
  'Q5 [2 marks] [mode: text]: State Ohm’s law.',
].join('\n');

test('the GATE exam screen: five statuses, the five buttons by voice and by tap, and the summary before submitting', async ({ page }) => {
  await examWith(page, PAPER);
  const palette = page.getByTestId('palette');
  await expect(palette).toBeVisible();

  // At the start: Q1 is open (not answered), the rest not visited.
  await expect(status(page, 1)).toHaveAttribute('data-status', 'not_answered');
  await expect(status(page, 1)).toHaveAttribute('aria-current', 'step');
  for (const n of [2, 3, 4, 5]) await expect(status(page, n)).toHaveAttribute('data-status', 'not_visited');
  await expect(count(page, 'not_visited')).toHaveAttribute('data-count', '4');
  // Every status is named, not just coloured.
  await expect(status(page, 2)).toHaveAttribute('aria-label', 'Question 2, not visited');
  for (const name of ['Answered', 'Not answered', 'Not visited', 'Marked for review', 'Answered and marked for review']) await expect(page.getByTestId('palette-legend')).toContainText(name);

  // The question's line: plain text, in one line.
  await expect(page.getByTestId('question-line')).toHaveText('Q1 · 1 mark · Multiple choice · English');

  // The buttons under the answer, in the NTA's order, then Submit at the end of the palette.
  const buttons = page.getByRole('group', { name: 'Question actions' }).getByRole('button');
  await expect(buttons).toHaveText(['Back', 'Clear response', 'Mark for review and next', 'Save and next']);
  await expect(palette.getByRole('button').last()).toHaveText('Submit');

  // What the shapes mean: one line on a laptop.
  expect(new Set(await page.getByTestId('palette-legend').locator('li').evaluateAll((all) => all.map((li) => Math.round(li.getBoundingClientRect().top)))).size).toBe(1);

  // Q1 answered, then "save and next" by voice.
  await say(page, 'option B');
  await say(page, 'save and next');
  await expect(status(page, 1)).toHaveAttribute('data-status', 'answered');
  await expect(status(page, 2)).toHaveAttribute('aria-current', 'step');

  // Q2 answered and marked for review, by the button.
  await say(page, 'options A and C');
  await page.getByTestId('gate-mark-next').click();
  await expect(status(page, 2)).toHaveAttribute('data-status', 'answered_marked');
  await expect(status(page, 3)).toHaveAttribute('aria-current', 'step');

  // Q3 marked without an answer.
  await say(page, 'mark for review and next');
  await expect(status(page, 3)).toHaveAttribute('data-status', 'marked');

  // Q4: answer, then "clear response" clears it; Back goes back to Q3.
  await say(page, 'option A');
  await expect(status(page, 4)).toHaveAttribute('data-status', 'answered');
  await page.getByTestId('gate-clear').click();
  await expect(page.getByTestId('option-A')).toHaveAttribute('aria-pressed', 'false');
  await expect(status(page, 4)).toHaveAttribute('data-status', 'not_answered');
  await page.getByTestId('gate-prev').click();
  await expect(status(page, 3)).toHaveAttribute('aria-current', 'step');

  // Q3 answered on the keypad, then saved: the review mark comes off.
  await page.getByTestId('nat-key-2').click();
  await page.getByTestId('gate-save-next').click();
  await expect(status(page, 3)).toHaveAttribute('data-status', 'answered');

  // The counts, on screen and said aloud.
  await expect(count(page, 'answered')).toHaveAttribute('data-count', '2');
  await expect(count(page, 'answered_marked')).toHaveAttribute('data-count', '1');
  await expect(count(page, 'not_answered')).toHaveAttribute('data-count', '1');
  await expect(count(page, 'not_visited')).toHaveAttribute('data-count', '1');
  await say(page, 'how many are left');
  await expect(page.getByTestId('last-action')).toContainText('Answered 2 · Not answered 1 · Not visited 1 · Marked for review 0 · Answered and marked for review 1');

  // The palette moves to any question, and the written question still has its rough work.
  await status(page, 5).click();
  await expect(page.getByTestId('area-rough')).toBeVisible();

  // Submit: first the summary, then the confirmation.
  await page.getByTestId('gate-submit').click();
  await expect(page.getByTestId('submit-summary')).toBeVisible();
  await expect(page.getByTestId('summary-answered')).toHaveText('2');
  await expect(page.getByTestId('summary-not_answered')).toHaveText('2');
  await expect(page.getByTestId('summary-not_visited')).toHaveText('0');
  await expect(page.getByTestId('summary-answered_marked')).toHaveText('1');
  // Nothing is asked on arrival; each row says what is there.
  await expect(page.getByTestId('confirm-bar')).toHaveCount(0);
  await expect(page.getByTestId('review-heading')).toContainText('3 of 5 answered');
  await expect(page.getByTestId('wrote-1')).toHaveText('B');
  await expect(page.getByTestId('review-who')).toBeVisible();
  await say(page, 'hand in my answers');
  await expect(page.getByTestId('confirm-bar')).toContainText('yes submit');
  await say(page, 'yes submit');
  await expect(page).toHaveURL(/\/sheet$/, { timeout: 30_000 });
});

test('the palette is reachable by keyboard', async ({ page }) => {
  await examWith(page, PAPER);
  await page.getByTestId('palette-3').focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('palette-3')).toHaveAttribute('aria-current', 'step');
  await expect(page.getByTestId('mode-pill')).toHaveText('Numerical answer');
});

test('the GATE-style sample paper: loaded from Setup, two parts of MCQ, MSQ and NAT, taken by voice', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(async () => {
    localStorage.clear();
    sessionStorage.clear();
    await new Promise((r) => {
      const q = indexedDB.deleteDatabase('bolpen');
      q.onsuccess = q.onerror = q.onblocked = r;
    });
  });
  await page.goto('/setup');
  await page.getByTestId('sample-paper').selectOption('gate');
  await expect(page.getByLabel('Question paper text')).toHaveValue(/Multiple select and numerical answers lose nothing/);
  await expect(page.getByTestId('paper-summary')).toContainText('10 questions, 15 marks');
  await page.getByTestId('start-session').click();
  const code = (await page.getByTestId('start-code').innerText()).trim();
  await page.getByRole('button', { name: 'Hand over to the student' }).click();
  await page.getByTestId('code-input').fill(code);
  await page.getByTestId('begin-exam').click();

  await expect(page.getByTestId('palette').locator('.cbt-palette > li')).toHaveCount(10);
  // Its two parts are tabs, with the marking rule printed before the first question.
  await expect(page.getByTestId('part-tab-1')).toContainText('General Aptitude');
  await expect(page.getByTestId('part-tab-1')).toHaveAttribute('aria-current', 'true');
  await expect(page.getByTestId('part-tab-2')).toContainText('Engineering Mathematics');
  await expect(page.getByTestId('section-note')).toContainText('loses one third of its marks');
  await expect(page.getByTestId('question-line')).toContainText('−1/3 if wrong');
  await expect(page.getByTestId('question-text')).toContainText('Despite the heavy rain');
  await say(page, 'option A');
  await say(page, 'save and next');
  await say(page, 'question 3');
  await expect(page.getByTestId('mode-pill')).toHaveText('Multiple select');
  await say(page, 'options B and C');
  await say(page, 'save and next');
  await expect(page.getByTestId('mode-pill')).toHaveText('Numerical answer');
  await say(page, '72');
  await expect(page.getByTestId('nat-input')).toHaveValue('72');
  await expect(page.getByTestId('count-answered')).toHaveAttribute('data-count', '3');
});

test('rough work alone never makes a question answered, and buttons still work while listening is paused', async ({ page }) => {
  await examWith(page, PAPER);
  // Working said on a multiple-choice question is rough work: the question stays not answered.
  await say(page, 'charge is current times time full stop');
  await expect(page.getByTestId('answer')).toContainText('Charge is current times time.');
  await expect(status(page, 1)).toHaveAttribute('data-status', 'not_answered');

  // "Stop listening" pauses the microphone, not the student's hands.
  await say(page, 'stop listening');
  await page.getByTestId('option-B').click();
  await expect(page.getByTestId('option-B')).toHaveAttribute('aria-pressed', 'true');
  await page.getByTestId('gate-save-next').click();
  await expect(status(page, 1)).toHaveAttribute('data-status', 'answered');
  await expect(status(page, 2)).toHaveAttribute('aria-current', 'step');
});
