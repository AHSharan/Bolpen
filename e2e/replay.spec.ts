import { expect, Page, test } from '@playwright/test';

// The exam replay on the answer sheet: dragging the slider shows each answer as it stood then,
// and the keyboard steps through it.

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

test('replay: the slider rebuilds the answer as it stood, and the keys step', async ({ page }) => {
  await freshExam(page);
  const answer = page.getByTestId('answer');
  await type(page, 'the sky is red full stop');
  await expect(answer).toContainText('The sky is red.');
  await type(page, 'replace red with blue');
  await expect(answer).toContainText('The sky is blue.');

  await type(page, 'submit exam');
  await type(page, 'hand in my answers');
  await expect(page.getByTestId('confirm-bar')).toContainText('yes submit');
  await type(page, 'yes submit');
  await expect(page).toHaveURL(/\/sheet$/, { timeout: 30_000 });

  const replay = page.getByTestId('replay');
  const slider = page.getByTestId('replay-slider');
  const shown = page.getByTestId('replay-answer');
  await replay.scrollIntoViewIfNeeded();
  // It opens at the end: the answer as signed.
  await expect(shown).toContainText('The sky is blue.');

  // Drag back to the start, then forward until the first sentence appears with "red".
  const box = (await slider.boundingBox())!;
  await page.mouse.move(box.x + box.width - 4, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + 2, box.y + box.height / 2, { steps: 8 });
  await page.mouse.up();
  await expect(page.getByTestId('replay-step')).toHaveAttribute('data-step', '0');
  await expect(shown).not.toContainText('The sky is blue.');

  await slider.focus();
  for (let i = 0; i < 40 && !(await shown.textContent())?.includes('The sky is red.'); i++) await page.keyboard.press('ArrowRight');
  await expect(shown).toContainText('The sky is red.');
  await expect(page.getByTestId('replay-said')).toContainText('the sky is red');

  // End jumps to the signed answer again.
  await page.keyboard.press('End');
  await expect(shown).toContainText('The sky is blue.');
  await expect(page.getByTestId('replay-differs')).toHaveCount(0);
});
