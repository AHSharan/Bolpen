import { expect, Page, test } from '@playwright/test';

// The on-screen calculator in an exam that allows it: keys, the keyboard and voice. While it is
// open, what is said goes only to the calculator: the ticked option stays as it was.

const PAPER = [
  'title: GATE practice',
  'Q1 [1 marks] [mode: mcq]: The SI unit of charge is',
  'options: A) ampere | B) coulomb | C) volt | D) ohm',
  'Q2 [2 marks] [mode: nat]: 6 V across 3 ohm drives a current, in amperes, of',
].join('\n');

async function examWith(page: Page, calculator: boolean) {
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
  await page.getByLabel('Question paper text').fill(PAPER);
  if (calculator) await page.getByTestId('calculator-mode').check();
  await page.getByTestId('start-session').click();
  const code = (await page.getByTestId('start-code').innerText()).trim();
  await page.getByRole('button', { name: 'Hand over to the student' }).click();
  await page.getByTestId('code-input').fill(code);
  await page.getByTestId('begin-exam').click();
  await expect(page.getByTestId('answer')).toBeVisible();
}

async function say(page: Page, line: string) {
  const input = page.getByTestId('type-input');
  await expect(async () => {
    if (!(await input.isVisible())) await page.getByTestId('type-toggle').click();
    await expect(input).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 10_000 });
  await input.fill(line);
  await input.press('Enter');
  await page.waitForTimeout(250);
}

test('the calculator: keys, the keyboard and voice, and it never touches the answer', async ({ page }) => {
  await examWith(page, true);
  const result = page.getByTestId('calc-result');

  // Keys.
  await page.getByTestId('calc-toggle').click();
  await expect(page.getByTestId('calc-panel')).toBeVisible();
  for (const key of ['sine', '3', '0', 'close-bracket', 'plus', '4', '5', 'divide', '3', 'equals']) await page.getByTestId(`calc-${key}`).click();
  await expect(result).toHaveText('15.5');

  // The keyboard: * and / are shown as × and ÷; Enter works it out, Escape closes.
  await page.getByTestId('calc-line').fill('');
  await page.getByTestId('calc-line').pressSequentially('2*3-4/0');
  await page.getByTestId('calc-line').press('Enter');
  await expect(page.getByTestId('calc-line')).toHaveValue('2×3−4÷0');
  await expect(result).toHaveText('Cannot divide by zero.');
  await page.getByTestId('calc-line').press('Escape');
  await expect(page.getByTestId('calc-panel')).toHaveCount(0);
  await expect(page.getByTestId('calc-toggle')).toBeFocused();

  // Voice: while it is open, "option C" is not a tick.
  await say(page, 'option B');
  await expect(page.getByTestId('option-B')).toHaveAttribute('aria-pressed', 'true');
  await say(page, 'calculate 45 divided by 3');
  await expect(page.getByTestId('calc-panel')).toBeVisible();
  await expect(page.getByTestId('calc-line')).toHaveValue('45 ÷ 3');
  await expect(result).toHaveText('15');
  await say(page, 'option C');
  await expect(page.getByTestId('option-B')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('option-C')).not.toHaveAttribute('aria-pressed', 'true');
  await say(page, 'close calculator');
  await expect(page.getByTestId('calc-panel')).toHaveCount(0);
  await say(page, 'option C');
  await expect(page.getByTestId('option-C')).toHaveAttribute('aria-pressed', 'true');
});

test('an exam that does not allow the calculator has no Calculator button', async ({ page }) => {
  await examWith(page, false);
  await expect(page.getByTestId('calc-toggle')).toHaveCount(0);
  await say(page, 'calculator');
  await expect(page.getByTestId('calc-panel')).toHaveCount(0);
});
