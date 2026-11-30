import AxeBuilder from '@axe-core/playwright';
import { expect, Page, test } from '@playwright/test';

// Automated accessibility checks (WCAG 2.1 A and AA rules from axe-core) on every main screen.
// The board and maths are rendered by JSXGraph and KaTeX; their inner SVG and MathML are
// checked for contrast, names and roles like everything else.

async function fresh(page: Page) {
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
}

async function audit(page: Page, name: string) {
  await page.waitForTimeout(400);
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  const problems = r.violations.map((v) => `${name}: ${v.id} (${v.impact}) ${v.help} → ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`);
  expect(problems, problems.join('\n')).toEqual([]);
}

test('home, guided exam, diagram, sheet and verify pass the WCAG A/AA checks', async ({ page }) => {
  await fresh(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await audit(page, 'home');

  await page.getByTestId('start-guide').click();
  await expect(page.getByTestId('coach')).toBeVisible();
  await page.getByTestId('coach-show').click();
  await expect(page.getByTestId('coach')).toHaveClass(/is-done/, { timeout: 30_000 });
  await audit(page, 'exam (text, with the guide)');

  const say = async (line: string) => {
    if (!(await page.getByTestId('type-input').isVisible())) await page.getByTestId('type-toggle').click();
    await page.getByTestId('type-input').fill(line);
    await page.getByTestId('type-input').press('Enter');
    await page.waitForTimeout(250);
  };
  await say('go to question 3');
  await say('by Pythagoras theorem comma AC square equals AB square plus BC square');
  await audit(page, 'exam (maths)');
  await say('go to question 5');
  await say('wire from B3 to I3');
  await say('cell at B5');
  await say('label all parts');
  await page.waitForTimeout(500);
  await audit(page, 'exam (diagram)');

  await say('help');
  await audit(page, 'help overlay');
  await say('close help');

  await say('submit exam');
  await audit(page, 'review');
  await say('yes submit');
  await expect(page).toHaveURL(/sheet$/);
  await page.waitForTimeout(800);
  await audit(page, 'answer sheet');
  await page.getByTestId('open-verify').click();
  await expect(page.getByTestId('verdict')).toBeVisible();
  await audit(page, 'verify');
});

test('dark, high-contrast and every paper colour pass the colour-contrast check on the exam screen', async ({ page }) => {
  for (const theme of ['dark', 'contrast', 'light:cream', 'light:peach', 'light:yellow']) {
    await fresh(page);
    const [t, paper] = theme.split(':');
    await page.evaluate(([t, p]) => {
      localStorage.setItem('bolpen.theme', JSON.stringify(t));
      if (p) localStorage.setItem('bolpen.paper', JSON.stringify(p));
    }, [t, paper] as const);
    await page.reload();
    await page.getByTestId('try-demo').click();
    await expect(page.getByTestId('question-text')).toBeVisible();
    await page.waitForTimeout(400);
    const r = await new AxeBuilder({ page }).withRules(['color-contrast']).analyze();
    const problems = r.violations.flatMap((v) => v.nodes.slice(0, 5).map((n) => `${theme}: ${n.target.join(' ')} ${n.failureSummary?.split('\n')[1] ?? ''}`));
    expect(problems, problems.join('\n')).toEqual([]);
  }
});
