import { expect, test } from '@playwright/test';

// Nothing wider than the screen on a phone or a small tablet: home, the exam with the guide, the answer sheet.
for (const [w, h] of [
  [390, 844],
  [768, 1024],
]) {
  test(`no sideways scrolling at ${w}px`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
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
    const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    await expect(page.getByTestId('start-guide')).toBeInViewport();
    expect(await overflow()).toBeLessThanOrEqual(0);
    await page.getByTestId('start-guide').click();
    await expect(page.getByTestId('coach')).toBeVisible();
    expect(await overflow()).toBeLessThanOrEqual(0);
    // The header fits: the time and the settings are never cut off.
    await expect(page.getByTestId('timer')).toBeInViewport({ ratio: 1 });
    await expect(page.getByTestId('settings-open')).toBeInViewport({ ratio: 1 });
    await expect(page.getByTestId('coach-show')).toBeInViewport();
    // Submit, at the end of the palette, is reached by scrolling down, never sideways.
    await page.getByTestId('finish').scrollIntoViewIfNeeded();
    await expect(page.getByTestId('gate-submit')).toBeInViewport({ ratio: 1 });
    expect(await overflow()).toBeLessThanOrEqual(0);
  });
}
