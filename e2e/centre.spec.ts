import AxeBuilder from '@axe-core/playwright';
import { expect, Page, test } from '@playwright/test';

// The exam centre end to end, in its three spaces: a teacher makes a paper, adds a student and
// sets an exam; the invigilator starts it and reads out the code; the student joins with the code
// and the exam opens with their allowances; the invigilator sees them on the board and ends it.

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

test('teacher sets an exam, the invigilator starts it, the student joins with the code', async ({ page }) => {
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
  await expect(page.getByTestId('paper')).toHaveCount(5);
  await audit(page, 'papers');

  await page.getByTestId('new-paper').click();
  await expect(page).toHaveURL(/\/teacher\/papers\/new$/);
  await expect(page.getByTestId('save-paper')).toBeDisabled();
  await page.getByTestId('way-type').click();
  await page.getByTestId('paper-text').fill('title: Light, unit test\nQ1 [2 marks]: What is refraction?\nQ2 [3 marks] [mode: maths]: Solve x + 2 = 5.');
  await expect(page.getByTestId('paper-summary')).toContainText('2 questions, 5 marks');
  await audit(page, 'new paper');
  await page.getByTestId('save-paper').click();
  await expect(page).toHaveURL(/\/teacher$/);
  await expect(page.getByTestId('paper').first()).toContainText('Light, unit test');

  // A new student with compensatory time.
  await page.getByTestId('nav-students').click();
  await expect(page.getByTestId('student-row')).toHaveCount(8);
  await page.getByTestId('add-student').click();
  await page.getByTestId('student-name').fill('Asha Rao');
  await page.getByTestId('student-roll').fill('10A-21');
  await page.getByTestId('student-comp').check();
  await page.getByTestId('student-save').click();
  await expect(page.getByTestId('student-row')).toHaveCount(9);
  await expect(page.getByTestId('student-row').last()).toContainText('20 min per hour');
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

  // Invigilator: today's exams, start one, the code shows large.
  await page.getByTestId('role-invigilator').click();
  await page.getByTestId('signin-submit').click();
  await expect(page.getByTestId('today-exam').filter({ hasText: 'Light, Friday test' })).toBeVisible();
  await audit(page, "today's exams");
  await page.getByTestId('today-exam').filter({ hasText: 'Light, Friday test' }).click();
  await expect(page).toHaveURL(/\/invigilator\/exams\/e-[0-9a-f]+$/);
  const room = page.url();
  await page.getByTestId('start-exam').click();
  await expect(page.getByTestId('room-status')).toHaveText(/Live now/);
  const code = (await page.getByTestId('exam-code').innerText()).replace(/\D/g, '');
  expect(code).toMatch(/^\d{6}$/);
  await audit(page, 'exam room');

  // Student: choose your name; the live exam is at the top.
  await page.goto('/');
  await page.getByTestId('role-student').click();
  await audit(page, 'student sign-in');
  await page.getByTestId('signin-pick').filter({ hasText: 'Asha Rao' }).click();
  await expect(page.getByTestId('live-exam')).toContainText('Light, Friday test');
  await expect(page.getByTestId('live-exam')).toContainText('30 min + 10 min compensatory');
  await audit(page, 'coming up');

  // A wrong code is refused; the right one opens the exam with her name and time.
  const wrong = code === '000000' ? '111111' : '000000';
  await page.getByTestId('join-code').fill(wrong);
  await page.getByTestId('join-begin').click();
  await expect(page.getByTestId('join-msg')).toContainText('not the start code');
  await page.getByTestId('join-code').fill(code);
  await page.getByTestId('join-begin').click();
  await expect(page).toHaveURL(/\/exam$/);
  await expect(page.getByTestId('question-text')).toContainText('What is refraction?');
  await expect(page.getByTestId('timer')).toContainText(/^(40|39):/);
  const setup = await page.evaluate(() => JSON.parse(localStorage.getItem('bolpen.setup') || '{}'));
  expect(setup).toMatchObject({ candidateName: 'Asha Rao', roll: '10A-21', durationMin: 30, compensatory: true, pauseFullStops: true, lock: true, camera: false });
  expect(setup.centre.examId).toBe(room.split('/').pop());

  // The invigilator sees her on the board, then ends the exam.
  await page.goto(room);
  await expect(page.getByTestId('live-board')).toContainText('Asha Rao');
  page.once('dialog', (d) => void d.accept());
  await page.getByTestId('end-exam').click();
  await expect(page.getByTestId('room-status')).toHaveText(/Ended/);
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
  await page.getByTestId('sign-out').click();
  await expect(page).toHaveURL(/\/$/);
  // Signed out: the space asks who you are again.
  await page.getByTestId('role-student').click();
  await expect(page.getByTestId('signin-student')).toBeVisible();
});
