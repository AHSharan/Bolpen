import { expect, Page, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

// The longer sample paper (Set up one laptop, Load a sample paper): the lines for it in
// docs/DEMO_SCRIPT.md, typed one by one through the same pipeline as speech. An answer in Hindi, a
// proof, the quadratic formula, a circuit, a graph and an exact construction.

const script = fs.readFileSync(path.join('docs', 'DEMO_SCRIPT.md'), 'utf8').replace(/\r/g, '');
const blocks = [...script.matchAll(/```bolpen-longer\n([\s\S]*?)```/g)].map((m) =>
  m[1]
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean),
);
const IMG = path.join('docs', 'img');
fs.mkdirSync(IMG, { recursive: true });
async function shot(page: Page, name: string): Promise<void> {
  await page.waitForFunction(() => [...document.querySelectorAll('main, .paper')].every((el) => getComputedStyle(el).opacity === '1'));
  await page.screenshot({ path: path.join(IMG, name) });
}

async function say(page: Page, line: string) {
  const input = page.getByTestId('type-input');
  await input.fill(line);
  await input.press('Enter');
  await page.waitForFunction(() => {
    const el = document.querySelector<HTMLInputElement>('[data-testid=type-input]');
    return !el || el.value === '';
  });
  await page.waitForTimeout(220);
}

/** Says every line of a block; `before` runs just before a given line. */
async function run(page: Page, lines: string[], before: Record<string, () => Promise<void>> = {}) {
  for (const line of lines) {
    if (before[line]) await before[line]();
    await say(page, line);
  }
}

test('the longer sample: Hindi, a proof, the quadratic formula, a circuit, a graph and a construction', async ({ page }) => {
  expect(blocks.length).toBe(6);
  const answer = page.getByTestId('answer');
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
  // Set up one laptop starts with the easy paper; the longer one is a choice.
  await expect(page.getByLabel('Question paper text')).toHaveValue(/lightning before we hear thunder[\s\S]*2x \+ 6 = 14/);
  await page.getByTestId('sample-paper').selectOption('demo');
  await page.getByTestId('lock-mode').uncheck();
  await page.getByTestId('start-session').click();
  const code = ((await page.getByTestId('start-code').innerText()).match(/\d{4}/) ?? [''])[0];
  await page.getByRole('button', { name: /Hand over to the student/ }).click();
  await page.getByTestId('code-input').fill(code);
  await page.getByTestId('begin-exam').click();
  await expect(page.getByTestId('question-text')).toContainText('lightning');
  if (!(await page.getByTestId('type-input').isVisible())) await page.getByTestId('type-toggle').click();
  await say(page, 'next question');

  // Q2: Hindi.
  await expect(page.getByTestId('question-text')).toContainText('प्रकाश संश्लेषण');
  await expect(page.getByTestId('lang-pill')).toContainText('हिं');
  await run(page, blocks[0], {
    'अगला प्रश्न': async () => {
      await expect(answer).toContainText('क्लोरोफिल की मदद से होती है।');
      await expect(answer).toContainText('पानी लेते हैं, और ऑक्सीजन');
    },
  });

  // Q3: words and maths on one line (Pythagoras).
  await expect(page.getByTestId('mode-pill')).toContainText('Maths');
  await expect(page.getByTestId('question-text')).toContainText('right-angled at B');
  await run(page, blocks[1], {
    'next question': async () => {
      await expect(answer.getByTestId('math-words').first()).toContainText('By Pythagoras theorem,');
      await expect(answer.locator('.math-error')).toHaveCount(0);
      await expect(answer.locator('.katex-mathml').first()).toContainText('AC');
    },
  });

  // Q4: the quadratic formula, rendered by KaTeX, no failed lines.
  await run(page, blocks[2], {
    'next question': async () => {
      await expect(answer.locator('.katex').first()).toBeVisible();
      await expect(answer.locator('.math-error')).toHaveCount(0);
      await expect(answer.locator('.katex-mathml')).toContainText('2a');
      await shot(page, '03b-quadratic.png');
    },
  });

  // Q5: parts placed beside each other, wired by Bolpen in one loop, a voltmeter across the resistor, every part labelled at once.
  await expect(page.getByTestId('mode-pill')).toContainText('Diagram');
  await run(page, blocks[3], {
    'describe the diagram': async () => {
      for (const label of ['cell', 'resistor', 'bulb', 'ammeter', 'voltmeter']) await expect(page.getByTestId('board')).toContainText(label);
      // Bolpen's wires carry no "wire 1" tags.
      await expect(page.getByTestId('board')).not.toContainText('wire 1');
    },
    'next question': async () => {
      await page.waitForTimeout(600);
      await shot(page, '04-circuit.png');
    },
  });

  // Q6: graph through the maths parser.
  await run(page, blocks[4], {
    'next question': async () => {
      await expect(page.getByTestId('board')).toContainText('(2, 0)');
      await expect(page.getByTestId('board')).toContainText('(-2, 0)');
      await page.waitForTimeout(600);
      await shot(page, '05-graph.png');
    },
  });

  // Q7: exact construction, with the numbered lines labelled.
  await run(page, blocks[5]);
  await expect(page.getByTestId('board')).toContainText('60°');
  await expect(page.getByTestId('board')).toContainText('5 cm');
  await expect(page.getByTestId('board')).toContainText('6 cm');
  await page.waitForTimeout(600);
  await shot(page, '06-construction.png');
});
