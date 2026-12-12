import { expect, Page, test } from '@playwright/test';
import { FAKE, say } from './fake-speech';

// Picture descriptions in seconds: the teacher taps the microphone and says what the picture
// shows (the short description), taps again for the detail, and hears it the way the student
// will (through the reading layer, in the chosen voice). Bolpen's own recognition, simulated.

test.use({ launchOptions: { args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] } });

/** The paper's text box sits under "Advanced" in New paper: open it (if it is not open) before using the box. */
async function openAdvanced(page: Page) {
  const adv = page.getByTestId('paper-advanced');
  if (!(await adv.evaluate((d) => (d as HTMLDetailsElement).open))) await adv.locator('summary').click();
  await expect(page.getByTestId('paper-text')).toBeVisible();
}

const spoken = (page: Page) => page.evaluate(() => ((window as any).__fake.spoken as string[]).join(' '));

test('a teacher describes a picture by speaking, in two taps, and hears it as the student will', async ({ page }) => {
  await page.addInitScript(FAKE);
  await page.goto('/');
  await page.request.post('/api/centre/reset');
  await page.evaluate(() => {
    localStorage.clear();
    sessionStorage.clear();
  });
  await page.reload();
  const png = await page.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = 900;
    c.height = 600;
    const g = c.getContext('2d')!;
    g.fillStyle = '#fff';
    g.fillRect(0, 0, c.width, c.height);
    g.strokeStyle = '#000';
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(100, 500);
    g.lineTo(800, 120);
    g.stroke();
    return c.toDataURL('image/png').split(',')[1];
  });

  await page.getByTestId('role-teacher').click();
  await page.getByTestId('signin-submit').click();
  await page.getByTestId('new-paper').click();
  await page.getByTestId('way-photos').click();
  await page.getByTestId('builder-files').setInputFiles({ name: 'graph.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
  await page.getByRole('button', { name: 'Use the whole page as one question' }).click();
  const q = page.getByTestId('builder-question');
  await q.getByTestId('builder-words').fill('The graph shows the distance a trolley travels. Find its speed.');

  // First tap: the spoken words become the short description; listening ends when she stops.
  const sayIt = q.getByTestId('desc-say-1');
  await expect(sayIt).toHaveText('Say what the picture shows');
  await sayIt.click();
  await expect(q.getByTestId('desc-listening-1')).toHaveText('Listening for the short description…');
  await expect.poll(() => say(page, 'a straight line graph of distance against time')).toBe(true);
  await expect(q.getByTestId('desc-short-1')).toHaveValue('A straight line graph of distance against time.');
  await expect(q.getByTestId('desc-listening-1')).toHaveText('', { timeout: 8000 });

  // Second tap: the detailed description.
  await expect(sayIt).toHaveText('Say the detail');
  await sayIt.click();
  await expect(q.getByTestId('desc-listening-1')).toHaveText('Listening for the detailed description…');
  await expect.poll(() => say(page, 'the x axis shows time from 0 to 10 seconds')).toBe(true);
  await expect.poll(() => say(page, 'the line rises steadily')).toBe(true);
  await expect(q.getByTestId('desc-more-1')).toHaveValue('The x axis shows time from 0 to 10 seconds. The line rises steadily.');
  await sayIt.click();
  await expect(q.getByTestId('desc-listening-1')).toHaveText('');
  await expect(q.getByTestId('desc-short-1')).toHaveValue('A straight line graph of distance against time.');

  // Hear it: as the student hears it, through the reading layer.
  await q.getByTestId('desc-hear-short-1').click();
  await expect.poll(() => spoken(page)).toContain('Picture: A straight line graph of distance against time.');
  await q.getByTestId('desc-more-1').fill('Speed 5 m/s, then 0 m/s after 10 s.');
  await q.getByTestId('desc-hear-more-1').click();
  await expect.poll(() => spoken(page)).toContain('Picture: Speed 5 metres per second, then 0 metres per second after 10 seconds.');

  // Into the paper.
  await page.getByTestId('builder-apply').click();
  await openAdvanced(page);
  await expect(page.getByTestId('paper-text')).toHaveValue(/describe: A straight line graph of distance against time\./);
  await expect(page.getByTestId('paper-text')).toHaveValue(/describe-more: Speed 5 m\/s, then 0 m\/s after 10 s\./);
});
