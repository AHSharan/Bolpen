import AxeBuilder from '@axe-core/playwright';
import { expect, Page, test } from '@playwright/test';
import { FAKE } from './fake-speech';

// The blind or low-vision student's whole path, by keyboard alone, checked against WCAG 2.2 A/AA:
// the candidate login, the waiting room, the question read aloud with its picture's description,
// answering, submitting, and the end. Priya (00004) has high contrast, large print, questions read
// aloud and detailed picture descriptions on her profile.

test.use({ launchOptions: { args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] } });

test.afterAll(async ({ request }) => {
  await request.post('/api/centre/reset');
});

async function audit(page: Page, name: string) {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  const problems = r.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.length} × ${v.nodes[0]?.target.join(' ')}`);
  expect(problems, `${name}: ${problems.join('; ')}`).toEqual([]);
}

const spoken = (page: Page) => page.evaluate(() => ((window as any).__fake.spoken as string[]).join(' | '));
/** The element the keyboard is on, and whether its focus is drawn. */
const focused = (page: Page) =>
  page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    if (!el || el === document.body) return { name: '', visible: false };
    const s = getComputedStyle(el);
    const ring = (s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 2) || s.boxShadow !== 'none';
    return { name: `${el.tagName.toLowerCase()} ${el.getAttribute('aria-label') ?? el.textContent?.trim().slice(0, 40) ?? ''}`, visible: ring };
  });

test("Priya's exam by keyboard alone: login, waiting room, the question read aloud, answering, submitting", async ({ page }) => {
  await page.addInitScript(FAKE);
  // No fades or colour transitions while the checks read the colours.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.request.post('/api/centre/reset');
  await page.goto('/exam-room/e-today');

  // The login: the roll number box has the focus; Tab to the date of birth; Enter signs in.
  await expect(page.getByTestId('login-roll')).toBeFocused();
  await audit(page, 'candidate login');
  await page.keyboard.type('00004');
  await page.keyboard.press('Tab');
  await expect(page.getByTestId('login-dob')).toBeFocused();
  await page.keyboard.type('01012010');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('waiting-room')).toBeVisible();
  // The English demo exam uses the camera: she is asked first, with the focus on the answer,
  // even though the browser already allows the camera. "No thanks" by keyboard, and she still writes.
  const consent = page.getByTestId('camera-consent');
  await expect(consent).toBeVisible();
  await expect(page.getByTestId('camera-on')).toBeFocused();
  await expect(page.getByTestId('camera-without')).toContainText('you can still write the exam');
  await audit(page, 'camera consent, high contrast, large print');
  await page.keyboard.press('Tab');
  await expect(page.getByTestId('camera-decline')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(consent).toHaveCount(0);
  await expect(page.getByTestId('selfview-off')).toBeVisible();
  // Her profile is in place from the login: high contrast and large print.
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'contrast');
  await audit(page, 'waiting room, high contrast, large print');

  // The invigilator starts: the question is read aloud, and screen readers are told.
  expect((await page.request.post('/api/centre/exams/e-today/start')).ok()).toBe(true);
  await expect(page.getByTestId('question-text')).toBeVisible({ timeout: 10_000 });
  await expect.poll(() => spoken(page), { timeout: 10_000 }).toContain('Question 1, 3 marks.');
  await audit(page, 'exam, high contrast, large print');

  // Every control is reached with Tab, and the focus is always drawn.
  const seen: string[] = [];
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press('Tab');
    const f = await focused(page);
    if (!f.name) continue;
    expect(f.visible, `focus not drawn on ${f.name}`).toBe(true);
    seen.push(f.name);
  }
  const all = seen.join(' / ');
  for (const want of ['Read the question aloud', 'Type instead', 'Save and next', 'Question 2']) expect(all).toContain(want);
  // Going round with Tab never takes the focus out of the page, so it never locks the exam.
  await expect(page.getByTestId('lock-screen')).toHaveCount(0);
  for (let i = 0; i < 3; i++) await page.keyboard.press('Shift+Tab');
  await expect(page.getByTestId('lock-screen')).toHaveCount(0);

  // Answering by typing (the same pipeline as speech), and asking for the picture.
  // The keyboard button opens the typing box (it may already be open) and puts the cursor in it.
  if (!(await page.getByTestId('type-input').isVisible())) {
    await page.getByTestId('type-toggle').focus();
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('type-input')).toBeFocused();
  } else await page.getByTestId('type-input').focus();
  await page.keyboard.type('the clear sky appears blue because of Rayleigh scattering full stop');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('answer')).toContainText('The clear sky appears blue because of Rayleigh scattering.');
  await page.keyboard.type('describe the picture');
  await page.keyboard.press('Enter');
  await expect.poll(() => spoken(page)).toContain('This question has no picture.');

  // Submitting: the summary is read, then "hand in my answers" and "yes submit"; the exam is over.
  await page.keyboard.type('submit exam');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('review')).toBeVisible();
  await expect.poll(() => spoken(page)).toContain('hand in my answers');
  await audit(page, 'review');
  await page.getByTestId('type-input').focus();
  await page.keyboard.type('hand in my answers');
  await page.keyboard.press('Enter');
  await expect.poll(() => spoken(page)).toContain('Are you sure? Say yes submit, or no.');
  await page.keyboard.type('yes submit');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('exam-over-sent')).toHaveText('Your answers are saved and sent.', { timeout: 15_000 });
  await audit(page, 'exam over');
});

test('the front page, the GATE exam screen and the board pass WCAG 2.2 A/AA in light, dark and high contrast', async ({ page }) => {
  await page.addInitScript(FAKE);
  // No colour transitions while the checks read the colours.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.request.post('/api/centre/reset');
  // The theme as Settings keeps it, so the page applies it (and its paper colour) itself.
  for (const theme of ['light', 'dark', 'contrast'] as const) {
    await page.evaluate((t) => localStorage.setItem('bolpen.theme', JSON.stringify(t)), theme);
    await page.goto('/');
    await expect(page.getByTestId('demo-exam')).toHaveCount(7);
    await audit(page, `front page, ${theme}`);
  }
  await page.evaluate(() => localStorage.setItem('bolpen.theme', JSON.stringify('light')));
  // The invigilator's board before the start.
  await page.getByTestId('role-invigilator').click();
  await page.getByTestId('signin-submit').click();
  await page.goto('/invigilator/exams/e-gate');
  await expect(page.getByTestId('start-exam')).toBeVisible();
  await audit(page, 'board, before the start');
  // The GATE paper on one laptop: the palette and the keypad.
  await page.goto('/setup');
  await page.getByTestId('sample-paper').selectOption('gate');
  await page.getByTestId('start-session').click();
  const code = (await page.getByTestId('start-code').innerText()).trim();
  await page.getByRole('button', { name: 'Hand over to the student' }).click();
  await page.getByTestId('code-input').fill(code);
  await page.getByTestId('begin-exam').click();
  await expect(page.getByTestId('palette')).toBeVisible();
  // In the exam the theme changes by voice, as a student would change it.
  if (!(await page.getByTestId('type-input').isVisible())) await page.getByTestId('type-toggle').click();
  for (const [said, theme] of [['light mode', 'light'], ['dark mode', 'dark'], ['high contrast', 'contrast']] as const) {
    await page.getByTestId('type-input').fill(said);
    await page.getByTestId('type-input').press('Enter');
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
    await audit(page, `GATE exam, multiple choice, ${theme}`);
  }
  await page.getByTestId('palette-4').click();
  await expect(page.getByTestId('nat')).toBeVisible();
  await audit(page, 'GATE exam, numerical answer keypad');
});
