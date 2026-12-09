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
  const problems = r.violations.map(
    (v) =>
      `${name}: ${v.id} (${v.impact}) ${v.help} → ${v.nodes
        .slice(0, 3)
        .map((n) => n.target.join(' '))
        .join(' | ')}`,
  );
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

test('Compare voices passes the WCAG A/AA checks, in English and Hindi, with a sentence noted as read wrongly', async ({ page }) => {
  await page.addInitScript(() => {
    // One browser voice that can read English, so a sentence can be played and noted.
    const voice = { lang: 'en-IN', name: 'Test voice', voiceURI: 'test', localService: true, default: true };
    const synth = { speaking: false, getVoices: () => [voice], addEventListener() {}, cancel() {}, speak: (u: any) => setTimeout(() => u.onend?.({}), 50) };
    Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
  });
  await fresh(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/voices');
  await expect(page.getByTestId('voices-sentence').first()).toBeVisible();
  await audit(page, 'compare voices');
  await page.getByTestId('voices-lang-hi').check();
  await expect(page.getByTestId('voices-sentence').first()).toContainText('प्रकाश संश्लेषण');
  await audit(page, 'compare voices, Hindi');
  await page.getByTestId('voices-lang-en').check();
  await page.getByTestId('voices-sentence').first().getByRole('button', { name: 'Play with Test voice' }).click();
  await page.getByTestId('voices-wrong-0').click();
  await expect(page.getByTestId('voices-noted')).toContainText('Read wrongly (1)');
  await audit(page, 'compare voices, a sentence noted');
});

test('dark, high-contrast, every paper colour and the colour-blind-safe colours pass the colour-contrast check on the exam screen', async ({ page }) => {
  const combos: Record<string, unknown>[] = [
    { theme: 'dark' },
    { theme: 'contrast' },
    ...['cream', 'peach', 'yellow', 'blue', 'white'].map((paper) => ({ theme: 'light', paper })),
    { theme: 'light', paper: 'cream', colourSafe: true },
    { theme: 'dark', colourSafe: true },
    { theme: 'contrast', paper: 'yellow', colourSafe: true },
  ];
  for (const combo of combos) {
    await fresh(page);
    await page.evaluate((c) => {
      for (const [k, v] of Object.entries(c)) localStorage.setItem(`bolpen.${k}`, JSON.stringify(v));
    }, combo);
    await page.reload();
    await page.getByTestId('try-demo').click();
    await expect(page.getByTestId('question-text')).toBeVisible();
    await page.waitForTimeout(400);
    const r = await new AxeBuilder({ page }).withRules(['color-contrast']).analyze();
    const name = JSON.stringify(combo);
    const problems = r.violations.flatMap((v) => v.nodes.slice(0, 5).map((n) => `${name}: ${n.target.join(' ')} ${n.failureSummary?.split('\n')[1] ?? ''}`));
    expect(problems, problems.join('\n')).toEqual([]);
  }
});

test('high contrast in large print on every paper colour: the exam and the Settings panel pass the WCAG checks and nothing is cut off', async ({ page }) => {
  for (const paper of ['white', 'cream', 'peach', 'yellow', 'blue']) {
    await fresh(page);
    await page.evaluate((p) => {
      localStorage.setItem('bolpen.theme', JSON.stringify('contrast'));
      localStorage.setItem('bolpen.paper', JSON.stringify(p));
      // 18 pt on two colours, 24 pt bold on the rest.
      localStorage.setItem('bolpen.textSize', JSON.stringify(p === 'cream' || p === 'blue' ? 'large' : 'larger'));
      if (p === 'peach') localStorage.setItem('bolpen.lineSpacing', JSON.stringify(2));
      if (p === 'yellow') localStorage.setItem('bolpen.font', JSON.stringify('legible'));
    }, paper);
    await page.reload();
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(page.locator('html')).toHaveAttribute('data-paper', paper);
    await page.getByTestId('try-demo').click();
    await expect(page.getByTestId('question-text')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await audit(page, `exam, high contrast, large print, ${paper} paper`);
    await page.getByTestId('settings-open').click();
    await expect(page.getByTestId('settings')).toBeVisible();
    await audit(page, `settings, high contrast, large print, ${paper} paper`);
    await page.getByTestId('settings-close').click();
  }
});
