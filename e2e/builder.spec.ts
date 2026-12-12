import { expect, test } from '@playwright/test';

// The paper builder: a photo of a printed paper becomes questions with pictures, and the
// student sees the picture beside the question's words.

test('a question paper made from a photo: cut out a question, start the session, the student sees it', async ({ page }) => {
  page.on('console', (m) => m.type() === 'error' && console.log('console error:', m.text()));
  page.on('pageerror', (e) => console.log('page error:', e.message));
  await page.goto('/');
  await page.evaluate(async () => {
    localStorage.clear();
    sessionStorage.clear();
    await new Promise((r) => {
      const q = indexedDB.deleteDatabase('bolpen');
      q.onsuccess = q.onerror = q.onblocked = r;
    });
  });
  // A stand-in for a photo of a printed page.
  const png = await page.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = 1200;
    c.height = 1600;
    const g = c.getContext('2d')!;
    g.fillStyle = '#fff';
    g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = '#000';
    g.font = '48px serif';
    g.fillText('Q1. State Ohm’s law. [2 marks]', 80, 160);
    g.fillText('Q2. Draw a circuit with a cell and a bulb.', 80, 400);
    return c.toDataURL('image/png').split(',')[1];
  });
  await page.goto('/setup');
  await page.getByTestId('builder-files').setInputFiles({ name: 'page1.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
  const stage = page.getByTestId('builder-stage');
  await expect(stage).toBeVisible();
  await stage.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  const box = (await stage.boundingBox())!;
  // Drag a box around the first question.
  await page.mouse.move(box.x + box.width * 0.04, box.y + box.height * 0.05);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.9, box.y + box.height * 0.13, { steps: 6 });
  await page.mouse.up();
  await expect(page.getByTestId('builder-question')).toHaveCount(1);
  await page.getByTestId('builder-question').getByTestId('builder-words').fill('State Ohm’s law.');
  await page.getByTestId('builder-apply').click();
  await expect(page.getByTestId('paper-summary')).toContainText('1 with pictures');

  await page.getByTestId('start-session').click();
  const code = (await page.getByTestId('start-code').innerText()).trim();
  await page.getByRole('button', { name: 'Hand over to the student' }).click();
  await page.getByTestId('code-input').fill(code);
  await page.getByTestId('begin-exam').click();
  await expect(page.getByTestId('question-text')).toContainText('State Ohm’s law.');
  const img = page.getByTestId('question-image');
  await expect(img).toBeVisible();
  expect(await img.evaluate((el: HTMLImageElement) => el.naturalWidth > 100 && el.src.startsWith('data:image/jpeg'))).toBe(true);
});

test('multiple choice: tick by voice, rough work stays rough work, the sheet shows the tick', async ({ page }) => {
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
  await page.getByLabel('Question paper text').fill(
    ['title: Quick check', 'Q1 [1 marks] [lang: en] [mode: mcq]: The SI unit of resistance is', 'options: A) volt | B) ohm | C) ampere | D) watt', 'Q2 [2 marks] [lang: en] [mode: text]: State Ohm’s law.'].join('\n'),
  );
  await page.getByTestId('start-session').click();
  const code = (await page.getByTestId('start-code').innerText()).trim();
  await page.getByRole('button', { name: 'Hand over to the student' }).click();
  await page.getByTestId('code-input').fill(code);
  await page.getByTestId('begin-exam').click();
  await expect(page.getByTestId('mode-pill')).toHaveText('Multiple choice');
  if (!(await page.getByTestId('type-input').isVisible())) await page.getByTestId('type-toggle').click();
  const say = async (line: string) => {
    await page.getByTestId('type-input').fill(line);
    await page.getByTestId('type-input').press('Enter');
    await page.waitForTimeout(300);
  };
  await say('V equals I R so resistance is V over I full stop');
  await say('the answer is option B');
  await expect(page.getByTestId('option-B')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('option-A')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByTestId('answer')).toContainText('resistance is');
  // Changing your mind.
  await say('option C');
  await expect(page.getByTestId('option-C')).toHaveAttribute('aria-pressed', 'true');
  await say('option B');
  await say('submit exam');
  await say('hand in my answers');
  await say('yes submit');
  await expect(page).toHaveURL(/\/sheet$/);
  const sheet = page.getByTestId('sheet-mcq');
  await expect(sheet.locator('li.on')).toContainText('ohm');
  await expect(sheet.locator('li.on')).toContainText('ticked');
  await expect(page.getByTestId('sheet')).toContainText('Rough work');
  await page.getByTestId('open-verify').click();
  await expect(page.getByTestId('verdict')).toHaveAttribute('data-ok', 'true');
});
