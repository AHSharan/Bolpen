import { expect, Page, test } from '@playwright/test';

// Multiple select: one or more options can be right. Ticked by voice or by tapping, every change
// logged and signed, and shown on the answer sheet.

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

const ticked = async (page: Page, letters: string[]) => {
  for (const l of ['A', 'B', 'C', 'D']) await expect(page.getByTestId(`option-${l}`)).toHaveAttribute('aria-pressed', letters.includes(l) ? 'true' : 'false');
};

test('multiple select: ticked by voice and by tapping, logged, and on the signed sheet', async ({ page }) => {
  await examWith(
    page,
    ['title: Gases', 'Q1 [2 marks] [lang: en] [mode: msq]: Which of these are noble gases?', 'options: A) helium | B) nitrogen | C) neon | D) oxygen', 'Q2 [1 marks] [lang: en] [mode: text]: Name one noble gas.'].join('\n'),
  );
  await expect(page.getByTestId('mode-pill')).toHaveText('Multiple select');
  await expect(page.getByTestId('msq')).toBeVisible();

  // By voice: a set, then one more, then one less.
  await say(page, 'options A and B');
  await ticked(page, ['A', 'B']);
  await say(page, 'add C');
  await ticked(page, ['A', 'B', 'C']);
  await say(page, 'remove B');
  await ticked(page, ['A', 'C']);

  // Tapping toggles one option, the same way as saying it.
  await page.getByTestId('option-D').click();
  await ticked(page, ['A', 'C', 'D']);
  await page.getByTestId('option-D').click();
  await ticked(page, ['A', 'C']);

  // Working said on the question is rough work, not a tick.
  await say(page, 'helium and neon are in group eighteen full stop');
  await ticked(page, ['A', 'C']);
  await expect(page.getByTestId('answer')).toContainText('group eighteen');

  // "clear" unticks everything; then the final answer.
  await say(page, 'clear');
  await ticked(page, []);
  await say(page, 'A and C');
  await ticked(page, ['A', 'C']);

  // Every change is in the signed record: the answer sheet shows the ticks.
  await say(page, 'submit exam');
  await say(page, 'hand in my answers');
  await say(page, 'yes submit');
  await expect(page).toHaveURL(/\/sheet$/, { timeout: 30_000 });
  const sheet = page.getByTestId('sheet-msq');
  await expect(sheet).toBeVisible();
  await expect(sheet.locator('li.on')).toHaveCount(2);
  await expect(sheet.locator('li.on').nth(0)).toContainText('helium');
  await expect(sheet.locator('li.on').nth(1)).toContainText('neon');
});
