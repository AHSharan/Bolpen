import AxeBuilder from '@axe-core/playwright';
import { Browser, expect, Page, test } from '@playwright/test';
import { FAKE, say } from './fake-speech';

// The exam centre end to end, like a computer-based test centre: a teacher makes a paper, adds a
// student and sets an exam; at each computer a candidate logs in with roll number and date of
// birth and waits, locked; the invigilator starts every computer at once from the exam room,
// locks and unlocks them, and ends the exam, which submits every computer's answers. No code.

// The microphone check in the waiting room needs a microphone: Chromium's stand-in.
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
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  const problems = r.violations.map((v) => `${name}: ${v.id} (${v.impact}) ${v.help} → ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`);
  expect(problems, problems.join('\n')).toEqual([]);
}

test.afterAll(async ({ request }) => {
  await request.post('/api/centre/reset');
});

/** Another computer in the room: a browser of its own (its own storage), signed in as a student from the class list. */
async function computer(browser: Browser, name: string): Promise<Page> {
  const context = await browser.newContext({ baseURL: test.info().project.use.baseURL, viewport: { width: 1366, height: 768 }, locale: 'en-IN', colorScheme: 'light' });
  const page = await context.newPage();
  await page.addInitScript(FAKE);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.getByTestId('role-student').click();
  await page.getByTestId('signin-pick').filter({ hasText: name }).click();
  return page;
}

const isFullscreen = (page: Page) => page.evaluate(() => !!document.fullscreenElement);

test('teacher sets an exam; candidates log in and wait; the invigilator starts, locks and ends every computer', async ({ page, browser }) => {
  await fresh(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });

  // The front page: three ways in.
  await expect(page.getByTestId('role-student')).toBeVisible();
  await expect(page.getByTestId('role-teacher')).toBeVisible();
  await expect(page.getByTestId('role-invigilator')).toContainText('Runs the exam room');

  // Teacher: sign in, then a new paper.
  await page.getByTestId('role-teacher').click();
  await expect(page).toHaveURL(/\/teacher$/);
  await audit(page, 'teacher sign-in');
  await page.getByTestId('signin-submit').click();
  await expect(page.getByTestId('signed-in-as')).toContainText('Kavita Deshpande');
  // The teacher's home is Today: exams today and what needs the teacher.
  await expect(page.getByTestId('today-strip')).toBeVisible();
  await expect(page.getByTestId('needs-you')).toBeVisible();
  await audit(page, 'teacher today');
  await page.getByTestId('nav-papers').click();
  await expect(page).toHaveURL(/\/teacher\/papers$/);
  await expect(page.getByTestId('paper')).toHaveCount(8);
  await audit(page, 'papers');

  await page.getByTestId('new-paper').click();
  await expect(page).toHaveURL(/\/teacher\/papers\/new$/);
  await expect(page.getByTestId('save-paper')).toBeDisabled();
  await page.getByTestId('way-type').click();
  await openAdvanced(page);
  await page.getByTestId('paper-text').fill('title: Light, unit test\nQ1 [2 marks]: What is refraction?\nQ2 [3 marks] [mode: maths]: Solve x + 2 = 5.');
  await expect(page.getByTestId('paper-summary')).toContainText('2 questions, 5 marks');
  await audit(page, 'new paper');
  await page.getByTestId('save-paper').click();
  await expect(page).toHaveURL(/\/teacher\/papers$/);
  await expect(page.getByTestId('paper').first()).toContainText('Light, unit test');

  // A new student with compensatory time.
  await page.getByTestId('nav-students').click();
  await expect(page.getByTestId('student-row')).toHaveCount(8);
  await page.getByTestId('add-student').click();
  await page.getByTestId('student-name').fill('Asha Rao');
  await page.getByTestId('student-roll').fill('10A-21');
  await page.getByTestId('student-dob').fill('2010-09-02');
  await page.getByTestId('student-comp').check();
  await page.getByTestId('student-save').click();
  await expect(page.getByTestId('student-row')).toHaveCount(9);
  await expect(page.getByTestId('student-row').last()).toContainText('20 min per hour');
  await expect(page.getByTestId('student-row').last()).toContainText('2 Sept 2010');
  await audit(page, 'students');

  // Set the exam for two students.
  await page.getByTestId('nav-exams').click();
  await page.getByTestId('set-exam').click();
  await page.getByTestId('exam-paper').selectOption({ label: 'Light, unit test' });
  await expect(page.getByTestId('chosen-count')).toHaveText('9 of 9 selected');
  await page.getByTestId('select-all').uncheck();
  await expect(page.getByTestId('chosen-count')).toHaveText('0 of 9 selected');
  await expect(page.getByTestId('assign-exam')).toBeDisabled();
  await page.locator('label.check-card', { hasText: 'Asha Rao' }).getByRole('checkbox').check();
  await page.locator('label.check-card', { hasText: 'Ananya Iyer' }).getByRole('checkbox').check();
  await expect(page.getByTestId('chosen-count')).toHaveText('2 of 9 selected');
  await page.getByTestId('exam-title').fill('Light, Friday test');
  await page.getByTestId('exam-duration').fill('30');
  await audit(page, 'set an exam');
  await page.getByTestId('assign-exam').click();
  await expect(page).toHaveURL(/\/teacher\/exams$/);
  await expect(page.getByTestId('exam-item').filter({ hasText: 'Light, Friday test' })).toContainText('Light, unit test · 2 students');
  await audit(page, 'exams');

  // Signing out goes back to the front page.
  await page.getByTestId('sign-out').click();
  await expect(page).toHaveURL(/\/$/);

  // Invigilator: today's exams, then the exam room. No code: candidates log in at their computers.
  await page.getByTestId('role-invigilator').click();
  await page.getByTestId('signin-submit').click();
  await expect(page.getByTestId('today-exam').filter({ hasText: 'Light, Friday test' })).toBeVisible();
  await audit(page, "today's exams");
  await page.getByTestId('today-exam').filter({ hasText: 'Light, Friday test' }).click();
  await expect(page).toHaveURL(/\/invigilator\/exams\/e-[0-9a-f]+$/);
  const examId = page.url().split('/').pop()!;
  await expect(page.getByTestId('room-status')).toHaveText(/Scheduled/);
  await expect(page.getByTestId('room-ready')).toHaveText('0 of 2 ready');
  await expect(page.getByTestId('board-card')).toHaveCount(2);
  await expect(page.getByTestId('board-state')).toHaveText(['Not logged in', 'Not logged in']);
  await expect(page.getByTestId('pause-all')).toHaveCount(0);
  await expect(page.locator('.tags .tag')).toHaveText(['Compensatory time', 'Lock mode']);
  await audit(page, 'exam room, before the start');

  // Asha's computer: her exam is coming up; the exam room asks for her roll number and date of birth.
  const asha = await computer(browser, 'Asha Rao');
  const coming = asha.getByTestId('coming-exam').filter({ hasText: 'Light, Friday test' });
  await expect(coming).toContainText('30 min + 10 min compensatory');
  // At a computer where nobody has signed in, the exam room asks who is there.
  await expect(coming.getByTestId('enter-room')).toBeEnabled();
  await asha.goto(`/exam-room/${examId}`);
  await expect(asha.getByTestId('login-exam')).toHaveText('Light, Friday test');
  await expect(asha.getByTestId('login-demo')).toContainText('10A-21');
  await expect(asha.getByTestId('login-demo')).toContainText('02/09/2010');
  await audit(asha, 'candidate login');
  await asha.getByTestId('login-roll').fill('10A-21');
  await asha.getByTestId('login-dob').fill('2010-09-03');
  await asha.getByTestId('login-submit').click();
  await expect(asha.getByTestId('login-msg')).toHaveText('The roll number or date of birth is wrong.');
  await asha.getByTestId('login-dob').fill('2010-09-02');
  await asha.getByTestId('login-submit').click();

  // The waiting room: full screen and locked, her details, no code anywhere.
  await expect(asha).toHaveURL(/\/exam$/);
  const waiting = asha.getByTestId('waiting-room');
  await expect(waiting).toBeVisible();
  await expect(asha.getByTestId('room-name')).toHaveText('Asha Rao');
  await expect(asha.getByTestId('room-roll')).toHaveText('10A-21');
  await expect(asha.getByTestId('room-duration')).toHaveText('40 min (includes 10 min compensatory time)');
  await expect(asha.getByTestId('waiting-status')).toHaveText('Waiting for the invigilator to start the exam');
  await expect.poll(() => isFullscreen(asha)).toBe(true);
  await expect(asha.getByTestId('question-text')).toHaveCount(0);
  await asha.getByTestId('room-mic-test').click();
  await expect(asha.getByTestId('room-mic')).toContainText('Working');
  await audit(asha, 'waiting room');
  const setup = await asha.evaluate(() => JSON.parse(localStorage.getItem('bolpen.setup') || '{}'));
  expect(setup).toMatchObject({ candidateName: 'Asha Rao', roll: '10A-21', durationMin: 30, compensatory: true, pauseFullStops: true, lock: true, camera: false, code: '' });
  expect(setup.centre.examId).toBe(examId);

  // The board: Asha is ready, Ananya is not logged in. Starting asks first.
  const card = (name: string) => page.getByTestId('board-card').filter({ hasText: name });
  await expect(card('Asha Rao').getByTestId('board-state')).toHaveText('Ready', { timeout: 8000 });
  await expect(page.getByTestId('room-ready')).toHaveText('1 of 2 ready');
  await expect(page.getByTestId('board-counts')).toContainText('1 of 2 ready');
  await page.getByTestId('start-exam').click();
  await expect(page.getByTestId('start-confirm')).toContainText('1 candidate is not ready. Start anyway?');
  await audit(page, 'exam room, starting');
  await page.getByTestId('start-yes').click();
  await expect(page.getByTestId('room-status')).toHaveText(/Live now/);

  // Asha's computer starts by itself, her clock counting from the start.
  await expect(asha.getByTestId('question-text')).toContainText('What is refraction?', { timeout: 8000 });
  await expect(asha.getByTestId('timer')).toContainText(/^(40|39):/);
  await expect(card('Asha Rao').getByTestId('board-state')).toHaveText('Writing', { timeout: 8000 });

  // Ananya enters after the start, by voice: already signed in, so straight into the exam, with the time left.
  const ananya = await computer(browser, 'Ananya Iyer');
  await ananya.getByTestId('voice-on').click();
  await expect(ananya.getByTestId('voice-orb')).toBeVisible();
  expect(await say(ananya, 'enter the exam room')).toBe(true);
  await expect(ananya.getByTestId('question-text')).toContainText('What is refraction?');
  await expect(ananya.getByTestId('waiting-room')).toHaveCount(0);
  await expect(ananya.getByTestId('timer')).toContainText(/^(30|29):/);

  // Lock all: every computer is covered, with no code box; only the board unlocks it.
  await page.getByTestId('lock-all').click();
  const lock = asha.getByTestId('lock-screen');
  await expect(lock).toContainText('Your invigilator locked this computer.', { timeout: 8000 });
  await expect(asha.getByTestId('unlock-code')).toHaveCount(0);
  await expect(ananya.getByTestId('lock-screen')).toBeVisible({ timeout: 8000 });
  await expect(card('Asha Rao').getByTestId('board-state')).toHaveText('Locked', { timeout: 8000 });
  await expect(page.getByTestId('board-alert')).toHaveCount(0);
  await page.getByTestId('unlock-all').click();
  await expect(lock).toBeHidden({ timeout: 8000 });
  await expect(ananya.getByTestId('lock-screen')).toBeHidden({ timeout: 8000 });

  // Asha leaves full screen: locked at once, the board is told, and unlocks her.
  await asha.waitForTimeout(1600);
  await asha.evaluate(() => document.exitFullscreen());
  await expect(lock).toContainText('Exam paused');
  await expect(lock).toContainText('Your invigilator has been told.');
  await expect(asha.getByTestId('unlock-code')).toHaveCount(0);
  await audit(asha, 'lock screen, centre exam');
  const alert = page.getByTestId('board-alert');
  await expect(alert).toContainText('Asha Rao', { timeout: 8000 });
  await expect(alert).toContainText('left full screen');
  await alert.getByRole('button', { name: 'Unlock Asha Rao' }).click();
  await expect(lock).toBeHidden({ timeout: 8000 });

  // End exam for all: every computer submits, and says the exam is over.
  await page.getByTestId('end-all').click();
  await page.getByTestId('end-yes').click();
  for (const p of [asha, ananya]) {
    await expect(p.getByTestId('exam-over')).toContainText('Your exam is over', { timeout: 10_000 });
    await expect(p.getByTestId('exam-over-sent')).toHaveText('Your answers are saved and sent.', { timeout: 10_000 });
  }
  await audit(asha, 'exam over');
  await asha.goBack();
  await expect(asha.getByTestId('exam-over')).toBeVisible();
  await expect(page.getByTestId('room-status')).toHaveText(/Ended/, { timeout: 8000 });
  await expect(card('Asha Rao').getByTestId('board-state')).toHaveText('Submitted', { timeout: 8000 });

  // Asha's answer sheet at the centre: the invigilator started, locked and ended it.
  const sheets = (await (await page.request.get('/api/submissions?roll=10A-21')).json()) as { id: string }[];
  await page.goto(`/sheet/${sheets[0].id}`);
  await expect(page.getByTestId('sheet')).toContainText('the invigilator ended the exam');
  await expect(page.getByTestId('cover-left-window')).toContainText("1 time, locked for");
  await expect(page.getByTestId('cover-left-window')).toContainText("unlocked 1 time from the invigilator's board");
  await expect(page.getByTestId('cover-invigilator')).toContainText('locked this computer 1 time');
  await asha.context().close();
  await ananya.context().close();
});

test('a student who is not on the list continues as a guest, and practice still works', async ({ page }) => {
  await fresh(page);
  await page.getByTestId('role-student').click();
  await page.getByTestId('signin-guest').click();
  await expect(page.getByTestId('signed-in-as')).toContainText('Guest');
  await page.getByTestId('nav-sheets').click();
  await expect(page.getByTestId('no-sheets')).toBeVisible();
  await page.getByTestId('nav-notebooks').click();
  await expect(page.getByTestId('new-notebook')).toBeEnabled();
  // The name opens the student's menu: no staff spaces and no demo reset in either menu.
  await page.getByTestId('app-menu').click();
  await expect(page.getByRole('menuitem', { name: /Teacher|Invigilator|Reset/ })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await page.getByTestId('signed-in-as').click();
  await page.getByTestId('sign-out').click();
  await expect(page).toHaveURL(/\/$/);
  // Signed out: the space asks who you are again.
  await page.getByTestId('role-student').click();
  await expect(page.getByTestId('signin-student')).toBeVisible();
});
