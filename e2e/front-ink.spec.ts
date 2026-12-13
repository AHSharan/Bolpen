import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

// The front page's one live example: a spoken phrase in grey, then written in blue ink on a ruled
// line, three examples in turn; a pause button; still under reduced motion.

test('the live example inks each phrase, pauses, and is still with reduced motion', async ({ page }) => {
  await page.goto('/');
  const demo = page.getByTestId('ink-demo');
  await expect(demo).toBeVisible();
  await expect(demo.getByTestId('ink-said')).toContainText('light bends when it passes from air into glass full stop');
  await expect(demo.getByTestId('ink-written')).toHaveText('Light bends when it passes from air into glass.', { timeout: 4000 });
  // The next example comes on its own.
  await expect(demo.getByTestId('ink-said')).toContainText('x square plus 2x minus 15 equals 0', { timeout: 8000 });
  await expect(demo.getByTestId('ink-written')).toHaveText('x² + 2x − 15 = 0', { timeout: 4000 });
  // Paused, it stays on that example.
  await demo.getByTestId('ink-pause').click();
  await expect(demo.getByTestId('ink-pause')).toHaveAttribute('aria-pressed', 'true');
  await page.waitForTimeout(5000);
  await expect(demo.getByTestId('ink-written')).toHaveText('x² + 2x − 15 = 0');
  await demo.getByTestId('ink-pause').click();
  await expect(demo.getByTestId('ink-pause')).toHaveAttribute('aria-pressed', 'false');
  // The role cards still show without scrolling at 1280 x 720.
  await page.setViewportSize({ width: 1280, height: 720 });
  await expect(page.getByTestId('role-student')).toBeInViewport();
  const r = await new AxeBuilder({ page }).include('[data-testid=ink-demo]').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  expect(r.violations.map((v) => v.id)).toEqual([]);
});

test('with reduced motion the example is written already and nothing moves', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const demo = page.getByTestId('ink-demo');
  await expect(demo.getByTestId('ink-written')).toHaveText('Light bends when it passes from air into glass.');
  await expect(demo.getByTestId('ink-pause')).toHaveCount(0);
  await page.waitForTimeout(5000);
  await expect(demo.getByTestId('ink-written')).toHaveText('Light bends when it passes from air into glass.');
});

test('the front page is for tapping: no words to say on it, and the role cards still work', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('ink-demo')).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Writes exactly what you say.');
  await expect(page.getByText('Say or tap')).toHaveCount(0);
  await expect(page.getByText('Say your role or tap a card')).toHaveCount(0);
  for (const role of ['student', 'teacher', 'invigilator']) await expect(page.getByTestId(`role-${role}`)).not.toContainText('say "');
  // Nobody listening here, so no voice bar either.
  await expect(page.getByTestId('voicebar')).toHaveCount(0);
  await page.getByTestId('role-teacher').click();
  await expect(page).toHaveURL(/\/teacher/);
});
