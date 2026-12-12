import { expect, test } from '@playwright/test';
import { FAKE, say } from './fake-speech';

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
    // The new front page puts the headline first; the tour link is further down on a phone.
    await page.getByTestId('start-guide').scrollIntoViewIfNeeded();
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

// The exam on a small laptop: everything in view with nothing to scroll, the answer taking the free
// height, and the newest words of a long answer above the buttons.
for (const [w, h] of [
  [1366, 768],
  [1280, 720],
]) {
  test(`the exam fills a ${w} by ${h} screen with no scrolling`, async ({ page }) => {
    await page.addInitScript(FAKE);
    await page.setViewportSize({ width: w, height: h });
    await page.goto('/');
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await page.getByTestId('try-demo').click();
    await expect(page.getByTestId('mic-orb')).toHaveAttribute('data-state', 'listening', { timeout: 20_000 });
    const left = () => page.evaluate(() => document.querySelector('main')!.scrollHeight - document.querySelector('main')!.clientHeight + document.documentElement.scrollHeight - innerHeight);
    const box = async (id: string) => (await page.getByTestId(id).boundingBox())!;
    expect(await left()).toBeLessThanOrEqual(1);
    for (const id of ['question-text', 'answer', 'gate-prev', 'gate-save-next', 'palette-7', 'gate-submit', 'mic-orb']) await expect(page.getByTestId(id)).toBeInViewport({ ratio: 1 });
    // The answer reaches down to the buttons, and the paper to the bar below.
    const answer = await box('answer');
    const save = await box('gate-save-next');
    expect(save.y - (answer.y + answer.height)).toBeLessThan(16);
    expect(answer.height).toBeGreaterThan(200);

    // A drawing: the whole board is in view too.
    expect(await say(page, 'go to question 5')).toBe(true);
    expect(await say(page, 'cell at C7')).toBe(true);
    await expect(page.getByTestId('diagram')).toBeVisible();
    await expect.poll(left).toBeLessThanOrEqual(1);

    // A long answer scrolls by itself to the words just written; "go to the top" goes back up.
    expect(await say(page, 'go to question 1')).toBe(true);
    for (let i = 0; i < 9; i++) expect(await say(page, 'blue light has a shorter wavelength than red light so the air scatters it far more in every direction full stop')).toBe(true);
    await expect(page.locator('.caret').last()).toBeInViewport({ ratio: 1 });
    const caret = (await page.locator('.caret').last().boundingBox())!;
    expect(caret.y + caret.height).toBeLessThanOrEqual((await box('gate-save-next')).y);
    expect(await say(page, 'go to the top')).toBe(true);
    await expect(page.getByTestId('question-text')).toBeInViewport({ ratio: 1 });
  });
}
