import AxeBuilder from '@axe-core/playwright';
import { Browser, expect, Page, test } from '@playwright/test';
import { FAKE, say } from './fake-speech';

// Settings and accessibility profiles, and picture descriptions: one Settings panel on every
// screen (the gear, or "settings" said aloud); a teacher describes a question's picture and sets a
// student's profile; at the exam computer the profile applies from the login, the invigilator
// changes a waiting candidate's text size from the board, and the student hears the picture.

test.use({ launchOptions: { args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] } });

/** The paper's text box sits under "Advanced" in New paper: open it (if it is not open) before using the box. */
async function openAdvanced(page: Page) {
  const adv = page.getByTestId('paper-advanced');
  if (!(await adv.evaluate((d) => (d as HTMLDetailsElement).open))) await adv.locator('summary').click();
  await expect(page.getByTestId('paper-text')).toBeVisible();
}

async function fresh(page: Page) {
  await page.goto('/');
  await page.request.post('/api/centre/reset');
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
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  const problems = r.violations.map(
    (v) =>
      `${name}: ${v.id} (${v.impact}) ${v.help} → ${v.nodes
        .slice(0, 3)
        .map((n) => n.target.join(' '))
        .join(' | ')}`,
  );
  expect(problems, problems.join('\n')).toEqual([]);
}

const html = (page: Page) => page.locator('html');
/** Says it as soon as Bolpen is listening again (it rests while it speaks). */
const tell = (page: Page, text: string) => expect.poll(() => say(page, text), { timeout: 8000 }).toBe(true);
/** Once Bolpen has finished speaking: forgets what it said so far, then says the words. */
async function ask(page: Page, text: string) {
  await expect(page.getByTestId('mic-orb')).toHaveAttribute('data-state', 'listening', { timeout: 20_000 });
  await page.evaluate(() => ((window as any).__fake.spoken.length = 0));
  await tell(page, text);
}
const spoken = (page: Page) => page.evaluate(() => ((window as any).__fake.spoken as string[]).join(' '));

test.afterAll(async ({ request }) => {
  await request.post('/api/centre/reset');
});

test('Settings: the gear and the voice open it; high contrast and large print apply at once and stay after a reload', async ({ page }) => {
  await page.addInitScript(FAKE);
  await fresh(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });

  // The gear on the front page opens one panel, as a dialog, with the focus inside it.
  await page.getByTestId('settings-open').click();
  const panel = page.getByRole('dialog', { name: 'Settings' });
  await expect(panel).toBeVisible();
  await expect(panel.getByRole('heading', { name: 'Display' })).toBeVisible();
  await expect(panel.getByRole('heading', { name: 'Reading' })).toBeVisible();
  await expect(panel.getByRole('heading', { name: 'Voice' })).toBeVisible();
  expect(await page.evaluate(() => !!document.activeElement?.closest('dialog.settings'))).toBe(true);
  await audit(page, 'settings panel');

  // By keyboard: the theme choices are radio buttons.
  await panel.getByTestId('set-theme-contrast').focus();
  await page.keyboard.press('Space');
  await expect(html(page)).toHaveAttribute('data-theme', 'contrast');
  await panel.getByTestId('set-text-large').check();
  await expect(html(page)).toHaveAttribute('data-text', 'large');
  await panel.getByTestId('set-font-legible').check();
  await expect(html(page)).toHaveAttribute('data-font', 'legible');
  await panel.getByTestId('set-colour-safe').check();
  await expect(html(page)).toHaveAttribute('data-colours', 'safe');
  await audit(page, 'settings panel, high contrast and large print');
  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();
  await expect(page.getByTestId('settings-open')).toBeFocused();

  // The menu keeps only places, the answer sheet check and the demo reset.
  await page.getByTestId('app-menu').click();
  await expect(page.getByRole('menuitem', { name: /Theme|Paper colour|Reading voice|Reading speed/ })).toHaveCount(0);
  await page.keyboard.press('Escape');

  // Kept after a reload.
  await page.reload();
  await expect(html(page)).toHaveAttribute('data-theme', 'contrast');
  await expect(html(page)).toHaveAttribute('data-text', 'large');
  await expect(html(page)).toHaveAttribute('data-font', 'legible');

  // In the exam, by voice: "settings" opens it, already showing the choices made.
  await page.getByTestId('try-demo').click();
  // The microphone can take a few seconds to open on a busy computer.
  await expect(page.getByTestId('mic-orb')).toHaveAttribute('data-state', 'listening', { timeout: 20_000 });
  await expect(page.getByTestId('question-text')).toHaveCSS('font-size', '24px');
  expect(await say(page, 'settings')).toBe(true);
  await expect(panel).toBeVisible();
  await expect(panel.getByTestId('set-text-large')).toBeChecked();
  // With no ElevenLabs key on the server there is no choice of speech engine.
  await expect(panel.getByTestId('set-speech-engine')).toHaveCount(0);
  await expect(panel.getByTestId('set-theme-contrast')).toBeChecked();
  await expect(panel.getByTestId('set-answer-size')).toHaveText('28 px');
  // Large print 24 pt bold, by click, while the panel is open: the question grows behind it.
  await panel.getByTestId('set-text-larger').check();
  await expect(html(page)).toHaveAttribute('data-text', 'larger');
  await expect(page.getByTestId('question-text')).toHaveCSS('font-size', '32px');
  await expect(page.getByTestId('question-text')).toHaveCSS('font-weight', '700');
  // With Settings open, speech is for Settings only: it says so, and nothing is written behind it.
  await expect(panel.getByTestId('panel-voice')).toContainText('Settings is open');
  expect(await say(page, 'the sky is blue full stop')).toBe(true);
  await expect(page.getByTestId('answer')).not.toContainText('sky is blue.');
  expect(await say(page, 'yellow')).toBe(true);
  await expect(html(page)).toHaveAttribute('data-paper', 'yellow');
  await expect(panel.getByTestId('panel-voice')).toContainText('Paper: Yellow');
  await expect(panel.getByTestId('set-lang').getByRole('radio')).toHaveCount(6);
  expect(await say(page, 'close settings')).toBe(true);
  await expect(panel).toBeHidden();
  // The exam's menu keeps only writing; display and speech are in Settings.
  await page.getByTestId('exam-menu').click();
  await expect(page.getByRole('menuitem', { name: /Theme|Paper colour|Bigger text|Reading speed/ })).toHaveCount(0);
  await page.keyboard.press('Escape');

  // Nothing cut off or overlapping at 1366 by 768 in large print: the header fits.
  const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
  expect(await fits()).toBe(true);
  await expect(page.getByTestId('timer')).toBeInViewport({ ratio: 1 });
});

test('Settings on a phone: large print in high contrast fits at 390 px, on the front page, the panel and the exam', async ({ browser }) => {
  const context = await browser.newContext({
    baseURL: test.info().project.use.baseURL,
    viewport: { width: 390, height: 844 },
    locale: 'en-IN',
    colorScheme: 'light',
  });
  const page = await context.newPage();
  await page.addInitScript(FAKE);
  await fresh(page);
  await page.evaluate(() => {
    localStorage.setItem('bolpen.theme', JSON.stringify('contrast'));
    localStorage.setItem('bolpen.textSize', JSON.stringify('larger'));
    localStorage.setItem('bolpen.lineSpacing', JSON.stringify(2));
  });
  await page.reload();
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  expect(await overflow()).toBeLessThanOrEqual(0);
  await page.getByTestId('settings-open').click();
  const panel = page.getByRole('dialog', { name: 'Settings' });
  await expect(panel).toBeVisible();
  expect(await panel.evaluate((el) => el.getBoundingClientRect().width <= innerWidth && el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  await page.getByTestId('settings-close').click();
  await page.getByTestId('try-demo').click();
  await expect(page.getByTestId('question-text')).toBeVisible();
  expect(await overflow()).toBeLessThanOrEqual(0);
  await expect(page.getByTestId('timer')).toBeInViewport({ ratio: 1 });
  await expect(page.getByTestId('settings-open')).toBeInViewport({ ratio: 1 });
  await context.close();
});

/** Another computer in the room: its own browser, signed in as a student from the class list. */
async function computer(browser: Browser, name: string): Promise<Page> {
  const context = await browser.newContext({
    baseURL: test.info().project.use.baseURL,
    viewport: { width: 1366, height: 768 },
    locale: 'en-IN',
    colorScheme: 'light',
  });
  const page = await context.newPage();
  await page.addInitScript(FAKE);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.getByTestId('role-student').click();
  await page.getByTestId('signin-pick').filter({ hasText: name }).click();
  return page;
}

test('a teacher describes a picture and sets a profile; the invigilator changes a waiting candidate’s text size; the candidate hears the picture', async ({
  page,
  browser,
}) => {
  await fresh(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });

  // A photo of a printed page, with a graph on it.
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
    g.moveTo(100, 50);
    g.lineTo(100, 500);
    g.lineTo(850, 500);
    g.moveTo(100, 500);
    g.lineTo(800, 120);
    g.stroke();
    return c.toDataURL('image/png').split(',')[1];
  });

  // Teacher: a paper from photos, the first picture described, the second not.
  await page.getByTestId('role-teacher').click();
  await page.getByTestId('signin-submit').click();
  await page.getByTestId('new-paper').click();
  await page.getByTestId('way-photos').click();
  await page.getByTestId('builder-files').setInputFiles({ name: 'graph.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
  const whole = page.getByRole('button', { name: 'Use the whole page as one question' });
  await whole.click();
  await whole.click();
  const qs = page.getByTestId('builder-question');
  await expect(qs).toHaveCount(2);
  await qs.nth(0).getByTestId('builder-words').fill('The graph shows the distance a trolley travels. Find its speed.');
  await qs.nth(1).getByTestId('builder-words').fill('Copy the graph and mark where the trolley stops.');
  await expect(qs.nth(0).getByTestId('desc-guideline')).toHaveText('Written by a subject expert. Do not give away the answer.');
  await qs.nth(0).getByTestId('desc-short-1').fill('A straight-line graph of distance against time.');
  // The graph template, then the teacher's own words in it.
  await qs.nth(0).getByTestId('desc-template-1').selectOption('Graph');
  await expect(qs.nth(0).getByTestId('desc-more-1')).toHaveValue(/^Title: … The x-axis shows/);
  await qs
    .nth(0)
    .getByTestId('desc-more-1')
    .fill(
      'Title: Distance and time. The x-axis shows time from 0 to 10 seconds. The y-axis shows distance from 0 to 50 metres. Key points: the line starts at 0 and rises steadily to 50 metres at 10 seconds.',
    );
  await page.getByTestId('builder-apply').click();

  // The paper text has the descriptions; the check shows each picture with its words.
  await openAdvanced(page);
  await expect(page.getByTestId('paper-text')).toHaveValue(/describe: A straight-line graph of distance against time\./);
  await expect(page.getByTestId('paper-text')).toHaveValue(/describe-more: Title: Distance and time\./);
  await expect(page.getByTestId('desc-item')).toHaveCount(2);
  await expect(page.getByTestId('desc-short-1')).toHaveValue('A straight-line graph of distance against time.');
  await page.getByTestId('paper-title').fill('Motion graphs');
  await audit(page, 'new paper with pictures');
  await page.getByTestId('save-paper').click();
  await expect(page).toHaveURL(/\/teacher\/papers$/);
  const saved = page.getByTestId('paper').filter({ hasText: 'Motion graphs' });
  await expect(saved.getByTestId('paper-undescribed')).toHaveText('No picture description: Q2');

  // Students: Ananya's profile, set next to her compensatory time.
  await page.getByTestId('nav-students').click();
  await page.getByTestId('student-row').filter({ hasText: 'Ananya Iyer' }).getByRole('button', { name: 'Edit Ananya Iyer' }).click();
  await page.getByTestId('student-access-theme').selectOption('contrast');
  await page.getByTestId('student-access-pictureDescriptions').selectOption('short');
  await page.getByTestId('student-access-readAloud').check();
  await audit(page, 'student form with accessibility');
  await page.getByTestId('student-save').click();
  const ananyaRow = page.getByTestId('student-row').filter({ hasText: 'Ananya Iyer' });
  await expect(ananyaRow.getByTestId('student-access-summary')).toContainText('High contrast');
  await expect(ananyaRow.getByTestId('student-access-summary')).toContainText('Picture descriptions: short');

  // The exam, for Ananya.
  await page.getByTestId('nav-exams').click();
  await page.getByTestId('set-exam').click();
  await page.getByTestId('exam-paper').selectOption({ label: 'Motion graphs' });
  await page.getByTestId('select-all').uncheck();
  await page.locator('label.check-card', { hasText: 'Ananya Iyer' }).getByRole('checkbox').check();
  await page.getByTestId('exam-title').fill('Motion, unit test');
  await page.getByTestId('assign-exam').click();
  await expect(page).toHaveURL(/\/teacher\/exams$/);
  await page.getByTestId('sign-out').click();

  // Invigilator: the exam room.
  await page.getByTestId('role-invigilator').click();
  await page.getByTestId('signin-submit').click();
  await page.getByTestId('today-exam').filter({ hasText: 'Motion, unit test' }).click();
  const card = page.getByTestId('board-card').filter({ hasText: 'Ananya Iyer' });

  // Ananya logs in: her profile is in use from the login on, in the waiting room.
  const ananya = await computer(browser, 'Ananya Iyer');
  await ananya.getByTestId('coming-exam').filter({ hasText: 'Motion, unit test' }).getByTestId('enter-room').click();
  await expect(ananya.getByTestId('waiting-room')).toBeVisible();
  await expect(html(ananya)).toHaveAttribute('data-theme', 'contrast');
  await expect(html(ananya)).not.toHaveAttribute('data-text', /./);

  // The board shows her settings; the invigilator makes her text 24 pt bold before the start.
  await expect(card.getByTestId('board-state')).toHaveText('Ready', { timeout: 8000 });
  await expect(card.getByTestId('board-access-fact').first()).toHaveText('High contrast', { timeout: 8000 });
  await card.getByTestId('board-settings').click();
  const dialog = page.getByRole('dialog', { name: 'Settings for Ananya Iyer' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByTestId('board-access-theme')).toHaveValue('contrast');
  await dialog.getByTestId('board-access-textSize').selectOption('larger');
  await audit(page, 'board, a candidate’s settings');
  await dialog.getByTestId('board-settings-save').click();
  await expect(dialog).toBeHidden();
  await expect(html(ananya)).toHaveAttribute('data-text', 'larger', { timeout: 8000 });
  await expect(html(ananya)).toHaveAttribute('data-theme', 'contrast');
  await expect(card.getByTestId('board-access-fact')).toContainText(['High contrast', 'Large print 24 pt bold'], { timeout: 8000 });
  await audit(ananya, 'waiting room, high contrast, large print');

  // The start: the first question is read aloud, with its picture's short description.
  await page.getByTestId('start-exam').click();
  await expect(ananya.getByTestId('question-text')).toContainText('Find its speed.', { timeout: 8000 });
  await expect(ananya.getByTestId('question-image')).toHaveAttribute('alt', 'A straight-line graph of distance against time.');
  await expect
    .poll(() => spoken(ananya), { timeout: 8000 })
    .toMatch(
      /Question 1, \d marks?\. The graph shows the distance a trolley travels\. Find its speed\. Picture: A straight-line graph of distance against time\./,
    );
  // No settings button once the exam has started.
  await expect(card.getByTestId('board-settings')).toHaveCount(0, { timeout: 8000 });

  // By voice: the picture again, then in detail.
  await ask(ananya, 'describe the picture');
  await expect.poll(() => spoken(ananya)).toBe('Picture: A straight-line graph of distance against time.');
  await ask(ananya, 'more detail');
  await expect.poll(() => spoken(ananya)).toContain('Picture: Title: Distance and time. The x-axis shows time from 0 to 10 seconds.');
  await ask(ananya, 'चित्र का वर्णन करो');
  await expect.poll(() => spoken(ananya)).toBe('Picture: A straight-line graph of distance against time.');

  // The second picture has no description: she is told so plainly.
  await ask(ananya, 'next question');
  await expect(ananya.getByTestId('question-text')).toContainText('mark where the trolley stops');
  await expect
    .poll(() => spoken(ananya))
    .toMatch(/Question 2, \d marks?\. Copy the graph and mark where the trolley stops\. This picture has no description\./);

  // After the start her settings stay as they are; text size and reading speed can still change.
  await ananya.getByTestId('settings-open').click();
  const panel = ananya.getByRole('dialog', { name: 'Settings' });
  await expect(panel.getByTestId('settings-fixed')).toBeVisible();
  await expect(panel.getByTestId('set-theme-light')).toBeDisabled();
  await expect(panel.getByTestId('set-text-large')).toBeEnabled();
  await panel.getByTestId('set-text-large').check();
  await expect(html(ananya)).toHaveAttribute('data-text', 'large');
  await audit(ananya, 'exam settings, high contrast');
  await panel.getByTestId('settings-close').click();

  // The end: the record holds each settings change.
  await page.getByTestId('end-all').click();
  await page.getByTestId('end-yes').click();
  await expect(ananya.getByTestId('exam-over')).toBeVisible({ timeout: 10_000 });
  await expect(ananya.getByTestId('exam-over-sent')).toHaveText('Your answers are saved and sent.', { timeout: 10_000 });
  const sheets = (await (await page.request.get('/api/submissions?roll=00002')).json()) as { id: string }[];
  const bundle = (await (await page.request.get(`/api/submissions/${sheets[0].id}`)).json()) as { paper: any; events: { type: string; data: any }[] };
  const applied = bundle.events.filter((e) => e.type === 'settings_applied');
  expect(applied.map((e) => e.data.via)).toEqual(['login', 'invigilator', 'student']);
  expect(applied[0].data.profile).toMatchObject({ theme: 'contrast', pictureDescriptions: 'short', readAloud: true, textSize: 'standard' });
  expect(applied[1].data.profile).toMatchObject({ theme: 'contrast', textSize: 'larger' });
  expect(applied[2].data.change).toEqual({ textSize: 'large' });
  expect(bundle.paper.questions[0]).toMatchObject({ describe: 'A straight-line graph of distance against time.' });
  await ananya.context().close();
});
