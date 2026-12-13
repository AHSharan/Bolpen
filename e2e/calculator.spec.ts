import { expect, Page, test } from '@playwright/test';

// The on-screen calculator in an exam that allows it: keys, the keyboard and voice. While it is
// open, what is said goes only to the calculator: the ticked option stays as it was.

const PAPER = [
  'title: GATE practice',
  'Q1 [1 marks] [mode: mcq]: The SI unit of charge is',
  'options: A) ampere | B) coulomb | C) volt | D) ohm',
  'Q2 [2 marks] [mode: nat]: 6 V across 3 ohm drives a current, in amperes, of',
].join('\n');

async function examWith(page: Page, calculator: boolean, prefs: Record<string, string> = {}) {
  await page.goto('/');
  await page.evaluate(async () => {
    localStorage.clear();
    sessionStorage.clear();
    await new Promise((r) => {
      const q = indexedDB.deleteDatabase('bolpen');
      q.onsuccess = q.onerror = q.onblocked = r;
    });
  });
  // Display settings saved on this computer.
  await page.evaluate((p) => Object.entries(p).forEach(([k, v]) => localStorage.setItem(k, JSON.stringify(v))), prefs);
  await page.goto('/setup');
  await page.getByLabel('Question paper text').fill(PAPER);
  // The front page may already have put its sample exam, which has the calculator, in this form.
  await page.getByTestId('calculator-mode').setChecked(calculator);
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

const box = async (page: Page, testid: string) => (await page.getByTestId(testid).boundingBox())!;
type Box = { x: number; y: number; width: number; height: number };
const apart = (a: Box, b: Box) => a.x + a.width <= b.x + 1 || b.x + b.width <= a.x + 1 || a.y + a.height <= b.y + 1 || b.y + b.height <= a.y + 1;

for (const [name, prefs] of [
  ['as it opens', {}],
  ['in large print, 24 point bold, and high contrast', { 'bolpen.textSize': 'larger', 'bolpen.theme': 'contrast' }],
] as const) {
  test(`the calculator is beside the answer and the palette, never over them, ${name}`, async ({ page }) => {
    await examWith(page, true, prefs);
    if ('bolpen.textSize' in prefs) {
      await expect(page.locator('html')).toHaveAttribute('data-text', 'larger');
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'contrast');
    }
    await say(page, 'go to question 2');
    const before = await box(page, 'palette');
    await say(page, 'calculate 6 divided by 3');
    await expect(page.getByTestId('calc-result')).toHaveText('2');
    const panel = await box(page, 'calc-panel');
    const right = (b: Box) => Math.round(b.x + b.width);
    // To the right of the question and the answer, and the palette still at the right edge.
    for (const t of ['question-text', 'nat-input', 'answer']) expect(right(await box(page, t)), t).toBeLessThanOrEqual(panel.x);
    const palette = await box(page, 'palette');
    expect(right(panel)).toBeLessThanOrEqual(palette.x);
    expect(right(palette)).toBeGreaterThanOrEqual(right(before));
    // All of it is on the screen, clear of the header's button and the typing box, with every key in it.
    for (const t of ['calc-toggle', 'timer', 'type-input', 'gate-submit', 'gate-save-next']) expect(apart(panel, await box(page, t)), t).toBe(true);
    for (const t of ['calc-close', 'calc-memory-clear', 'calc-equals', 'calc-plus']) await expect(page.getByTestId(t)).toBeInViewport({ ratio: 1 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.getByTestId('calc-close').click();
    await expect(page.getByTestId('calc-panel')).toHaveCount(0);
    await expect(page.getByTestId('calc-toggle')).toBeFocused();
  });
}

test('on a phone the calculator is under the answer, in view, and no wider than the screen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await examWith(page, true);
  await page.getByTestId('calc-toggle').click();
  await expect(page.getByTestId('calc-line')).toBeInViewport();
  await expect(page.getByTestId('calc-equals')).toBeInViewport();
  expect(apart(await box(page, 'calc-panel'), await box(page, 'answer'))).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('in the guided tour the calculator and its button are clear of the guide', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => {
    localStorage.clear();
    sessionStorage.clear();
  });
  await page.goto('/');
  await page.getByTestId('start-guide').click();
  await expect(page.getByTestId('coach')).toBeVisible();
  await page.getByTestId('calc-toggle').click();
  const panel = await box(page, 'calc-panel');
  expect(apart(panel, await box(page, 'coach'))).toBe(true);
  expect(apart(panel, await box(page, 'answer'))).toBe(true);
});
