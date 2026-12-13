import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { FAKE, hear, sayWhenListening } from './fake-speech';

// "Tune to my voice": opened from the student's home, from Practice, from Settings and by voice; the
// room, three sentences, the profile filling in, and on to the sample exam. The microphone is the
// browser's own test tone, so the sound is really measured.

test.use({ permissions: ['microphone'], launchOptions: { args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] } });

async function student(page: Page, prefs: Record<string, string> = {}) {
  await page.addInitScript(FAKE);
  await page.goto('/');
  await page.evaluate((p) => {
    localStorage.clear();
    sessionStorage.clear();
    Object.entries(p).forEach(([k, v]) => localStorage.setItem(k, JSON.stringify(v)));
  }, prefs);
  await page.goto('/student');
  await page.getByTestId('signin-pick').first().click();
  await expect(page.getByTestId('spacenav')).toBeVisible();
}

async function audit(page: Page, name: string) {
  // The rows and the stamp have finished moving.
  await page.waitForTimeout(1200);
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  expect(r.violations.map((v) => `${name}: ${v.id} ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
}

for (const [name, prefs] of [
  ['as it opens', {}],
  ['in large print and high contrast', { 'bolpen.textSize': 'larger', 'bolpen.theme': 'contrast' }],
] as const) {
  test(`calibrating: the room, three sentences, the profile, then the sample exam, ${name}`, async ({ page }) => {
    await student(page, prefs);
    await page.getByTestId('student-tune').click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Tune to my voice');
    await audit(page, 'before');
    const known = (id: string) => expect(page.getByTestId(`profile-${id}`)).toHaveAttribute('data-known', 'true');
    // Nothing is shown before it is measured.
    await expect(page.locator('[data-known="true"]')).toHaveCount(0);
    await expect(page.getByTestId('tune-latency')).toContainText('–');

    await page.getByTestId('calibration-begin').click();
    await expect(page.getByTestId('tune-sentence')).toContainText('We see lightning');
    await known('noise');
    await expect.poll(() => hear(page, 'we see lightning')).toBe(true);
    await expect(page.getByTestId('tune-heard')).toContainText('we see lightning');
    await expect(page.getByTestId('tune-latency')).toContainText(/\d/);
    await sayWhenListening(page, 'we see lightning before we hear thunder');
    await expect(page.getByTestId('tune-sentence')).toContainText('Light travels');
    await known('engine');
    await audit(page, 'reading');
    await sayWhenListening(page, 'light travels much fester than sound');
    await expect(page.getByTestId('tune-sentence')).toContainText('x square');
    await sayWhenListening(page, 'x square plus 2 x equals 15');

    await expect(page.getByTestId('calibration-result')).toContainText('ready for your exam');
    await expect(page.getByTestId('profile-accuracy')).toContainText('94%');
    await expect(page.getByTestId('profile-learned')).toContainText('faster');
    await expect(page.getByTestId('profile-learned')).toContainText('fester');
    await audit(page, 'result');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('bolpen.calibration.00001') ?? 'null'));
    expect(saved).toMatchObject({ roll: '00001', learnedWords: ['faster'], scores: { maths: 1 } });

    await page.getByTestId('calibration-continue').click();
    await expect(page).toHaveURL(/\/exam$/);
    await expect(page.getByTestId('question-text')).toContainText('lightning');
    // Speech goes to the exam again.
    await sayWhenListening(page, 'light is faster than sound full stop');
    await expect(page.getByTestId('answer')).toContainText('Light is faster than sound.');
  });
}

test('it opens without a start code, from Practice, from Settings, and by voice', async ({ page }) => {
  await student(page);
  await page.getByTestId('nav-notebooks').click();
  await page.getByTestId('practice-tune').click();
  await expect(page).toHaveURL(/\/calibrate$/);
  await page.getByTestId('calibration-skip').click();
  await expect(page).toHaveURL(/\/student$/);

  await page.getByTestId('signed-in-as').click();
  await page.getByTestId('me-settings').click();
  await page.getByTestId('set-tune').click();
  await expect(page).toHaveURL(/\/calibrate$/);

  await page.goto('/calibrate');
  await expect(page.getByTestId('calibration-begin')).toBeVisible();

  await page.goto('/student');
  await page.getByTestId('voice-on').click();
  await sayWhenListening(page, 'tune to my voice');
  await expect(page).toHaveURL(/\/calibrate$/);
  await sayWhenListening(page, 'begin');
  await expect(page.locator('main')).toHaveAttribute('data-phase', /quiet|read/);
});
