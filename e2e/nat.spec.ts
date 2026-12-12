import { expect, Page, test } from '@playwright/test';

// Numerical answer: the answer is one number, said, entered on the on-screen keypad or typed.
// Every change is logged and signed, and the answer sheet shows the number.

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
  if (!(await input.isVisible())) await page.getByTestId('type-toggle').click();
  await input.fill(line);
  await input.press('Enter');
  await page.waitForTimeout(250);
}

test('numerical answer: said, entered on the keypad or typed, logged, and on the signed sheet', async ({ page }) => {
  await examWith(page, ['title: Circuits', 'Q1 [2 marks] [lang: en] [mode: nat]: A 6 V cell drives 2.4 A through a resistor. Its resistance in ohms is', 'Q2 [1 marks] [lang: en] [mode: text]: State Ohm’s law.'].join('\n'));
  await expect(page.getByTestId('mode-pill')).toHaveText('Numerical answer');
  const box = page.getByTestId('nat-input');
  await expect(box).toHaveValue('');

  // By voice: digits, words, "point" and "minus".
  await say(page, 'two point five');
  await expect(box).toHaveValue('2.5');
  await say(page, 'minus 3.75');
  await expect(box).toHaveValue('−3.75');
  await say(page, 'backspace');
  await expect(box).toHaveValue('−3.7');
  await say(page, 'clear');
  await expect(box).toHaveValue('');

  // Working said on the question is rough work, not the answer.
  await say(page, 'R equals V over I so 6 over 2.4 full stop');
  await expect(box).toHaveValue('');
  await expect(page.getByTestId('answer')).toContainText('R = V/I so 6/2.4.');

  // The keypad, as in GATE: digits, the point, the minus sign, backspace and clear.
  for (const k of ['1', '2', 'point', '5', '0']) await page.getByTestId(`nat-key-${k}`).click();
  await expect(box).toHaveValue('12.50');
  await page.getByTestId('nat-backspace').click();
  await page.getByTestId('nat-key-minus').click();
  await expect(box).toHaveValue('−12.5');
  await page.getByTestId('nat-clear').click();
  await expect(box).toHaveValue('');

  // The keyboard: Tab to a key and press Enter, or type into the box.
  await page.getByTestId('nat-key-7').focus();
  await page.keyboard.press('Enter');
  await expect(box).toHaveValue('7');
  await box.fill('');
  await box.pressSequentially('2.5x');
  await expect(box).toHaveValue('2.5');

  // On the signed answer sheet.
  await say(page, 'submit exam');
  await say(page, 'hand in my answers');
  await say(page, 'yes submit');
  await expect(page).toHaveURL(/\/sheet$/, { timeout: 30_000 });
  await expect(page.getByTestId('sheet-nat')).toContainText('Answer: 2.5');
});
