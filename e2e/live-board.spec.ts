import AxeBuilder from '@axe-core/playwright';
import { expect, Page, Route, test } from '@playwright/test';
import type { Control, LiveStatus } from '../shared/centre';
import { FAKE } from './fake-speech';

// The exam centre's live view, both ends. The centre's server is stood in for by Playwright
// (page.route), so these tests cover the board and the student's laptop on their own.

test.use({ launchOptions: { args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] } });

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

async function audit(page: Page, name: string) {
  await page.waitForTimeout(300);
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  const problems = r.violations.map(
    (v) =>
      `${name}: ${v.id} (${v.impact}) ${v.help} -> ${v.nodes
        .slice(0, 3)
        .map((n) => n.target.join(' '))
        .join(' | ')}`,
  );
  expect(problems, problems.join('\n')).toEqual([]);
}

test('the live board: a card per student, an alert when one locks, and the controls', async ({ page }) => {
  const at = () => new Date().toISOString();
  const base = { examId: 'X1', questions: 6, seenAt: at() };
  const live: Record<string, Omit<LiveStatus, 'seenAt'> & { stale?: boolean }> = {
    s1: { ...base, studentId: 's1', state: 'writing', question: 2, words: 120, secondsLeft: 2400, leftWindow: 0, cameraOn: true, snapshot: PNG },
    s2: { ...base, studentId: 's2', state: 'writing', question: 4, words: 310, secondsLeft: 2390, leftWindow: 0, cameraOn: false },
    s3: { ...base, studentId: 's3', state: 'writing', question: 1, words: 12, secondsLeft: 2500, leftWindow: 0, stale: true },
    s4: { ...base, studentId: 's4', state: 'submitted', question: 6, words: 540, secondsLeft: 900, leftWindow: 2 },
  };
  const students = [
    { id: 's1', name: 'Asha Rao', roll: '101', group: '10 A', compensatory: true, lang: 'en' },
    { id: 's2', name: 'Ravi Kumar', roll: '102', group: '10 A', compensatory: false, lang: 'hi' },
    { id: 's3', name: 'Meera Shah', roll: '103', group: '10 A', compensatory: true, lang: 'gu' },
    { id: 's4', name: 'Kabir Das', roll: '104', group: '10 A', compensatory: false, lang: 'en' },
    { id: 's5', name: 'Zoya Ali', roll: '105', group: '10 A', compensatory: false, lang: 'en' },
  ];
  const exam = { id: 'X1', paperId: 'P1', title: 'Science, Term 2', studentIds: ['s1', 's2', 's3', 's4', 's5'], status: 'live', locked: true, camera: true };
  const sent: { studentId?: string; do: Control['do'] }[] = [];
  const roomLog: { id: string; studentId: string; kind: string; note?: string; at: string }[] = [];
  let ended = false;

  await page.route('**/api/centre/**', async (route: Route) => {
    const path = new URL(route.request().url()).pathname.replace('/api/centre', '');
    if (path === '/students') return route.fulfill({ json: students });
    if (path === '/exams') return route.fulfill({ json: [exam] });
    if (path === '/exams/X1') return route.fulfill({ json: exam });
    if (path === '/exams/X1/live')
      return route.fulfill({
        json: Object.values(live).map(({ stale, ...st }) => ({ ...st, seenAt: stale ? new Date(Date.now() - 60_000).toISOString() : at() })),
      });
    if (path === '/exams/X1/control') {
      const body = route.request().postDataJSON();
      sent.push(body);
      // The laptops would apply it with their next status; the stand-in applies it at once.
      for (const st of Object.values(live)) {
        if (body.studentId && body.studentId !== st.studentId) continue;
        if (st.state === 'submitted') continue;
        if (body.do.action === 'lock') Object.assign(st, { state: 'locked', lockReason: 'locked by the invigilator' });
        if (body.do.action === 'unlock' && st.state === 'locked') st.state = 'writing';
        if (body.do.action === 'pause') st.state = 'paused';
        if (body.do.action === 'resume' && st.state === 'paused') st.state = 'writing';
        if (body.do.action === 'add_time') st.secondsLeft += body.do.minutes * 60;
        if (body.do.action === 'help_done') delete st.help;
      }
      return route.fulfill({ json: { id: `c${sent.length}`, examId: 'X1', at: at(), by: 'invigilator', ...body } });
    }
    if (path === '/exams/X1/log') {
      if (route.request().method() !== 'POST') return route.fulfill({ json: roomLog });
      const e = { id: `l${roomLog.length}`, examId: 'X1', at: at(), ...route.request().postDataJSON() };
      roomLog.push(e);
      return route.fulfill({ status: 201, json: e });
    }
    if (path === '/exams/X1/end') {
      ended = true;
      return route.fulfill({ json: { ...exam, status: 'ended' } });
    }
    return route.fulfill({ status: 404, json: { error: 'not found' } });
  });

  await page.goto('/board/X1');
  await expect(page.getByRole('heading', { name: 'Science, Term 2' })).toBeVisible();
  const card = (id: string) => page.locator(`[data-testid=board-card][data-student=${id}]`);
  await expect(page.getByTestId('board-card')).toHaveCount(5);
  await expect(card('s1')).toContainText('Asha Rao');
  await expect(card('s1')).toContainText('Question 2 of 6');
  await expect(card('s1')).toContainText('120 words');
  await expect(card('s1')).toContainText('40:00 left');
  await expect(card('s1').getByRole('img', { name: 'Camera picture of Asha Rao' })).toBeVisible();
  await expect(card('s2').getByTestId('board-camera-off')).toBeVisible();
  await expect(card('s3').getByTestId('board-state')).toHaveText('Not connected');
  await expect(card('s4').getByTestId('board-state')).toHaveText('Submitted');
  await expect(card('s5').getByTestId('board-state')).toHaveText('Not logged in');
  await expect(page.getByTestId('unlock-all')).toHaveCount(0);
  await expect(page.getByTestId('board-alert')).toHaveCount(0);
  await audit(page, 'live board');

  // Ravi leaves the exam: the alert comes to the top, with Unlock.
  Object.assign(live.s2, { state: 'locked', lockReason: 'left full screen', leftWindow: 1 });
  const alert = page.getByTestId('board-alert');
  await expect(alert).toHaveCount(1, { timeout: 6000 });
  await expect(alert).toContainText('Ravi Kumar');
  await expect(alert).toContainText('left full screen');
  await expect(card('s2').getByTestId('board-state')).toHaveText('Locked');
  await expect(card('s2')).toContainText('Left the window 1 time');
  await audit(page, 'live board with an alert');
  await alert.getByRole('button', { name: 'Unlock Ravi Kumar' }).click();
  await expect(alert).toHaveCount(0);
  expect(sent.at(-1)).toEqual({ studentId: 's2', do: { action: 'unlock' } });
  await expect(card('s2').getByTestId('board-state')).toHaveText('Writing');

  // One student: pause, resume, five more minutes.
  await card('s1').getByRole('button', { name: 'Pause Asha Rao' }).click();
  await expect(card('s1').getByTestId('board-state')).toHaveText('Paused');
  await card('s1').getByRole('button', { name: 'Resume Asha Rao' }).click();
  await expect(card('s1').getByTestId('board-state')).toHaveText('Writing');
  await card('s1').getByRole('button', { name: '+5 min for Asha Rao' }).click();
  await expect(card('s1')).toContainText('45:00 left');
  expect(sent.slice(-3)).toEqual([
    { studentId: 's1', do: { action: 'pause' } },
    { studentId: 's1', do: { action: 'resume' } },
    { studentId: 's1', do: { action: 'add_time', minutes: 5 } },
  ]);

  // Needs from the student's record, even before logging in, and when each computer was last heard from.
  await expect(card('s1').getByTestId('board-needs')).toContainText(/Compensatory time|Extra time/);
  await expect(card('s5').getByTestId('board-needs')).toHaveCount(0);
  await expect(card('s1').getByTestId('board-seen')).toHaveText('Seen just now');
  await expect(card('s3').getByTestId('board-seen')).toHaveText('Last seen 1 min ago');

  // Ravi asks for the invigilator: his card comes first, with a red border, until Done.
  live.s2.help = at();
  await expect(page.getByTestId('board-card').first()).toHaveAttribute('data-student', 's2', { timeout: 6000 });
  await expect(card('s2')).toHaveClass(/is-help/);
  await expect(card('s2').getByTestId('board-help')).toContainText('Asking for help');
  await audit(page, 'live board, a student asking for help');
  await card('s2').getByTestId('board-help-done').click();
  await expect(card('s2').getByTestId('board-help')).toHaveCount(0);
  expect(sent.at(-1)).toEqual({ studentId: 's2', do: { action: 'help_done' } });

  // Zoya never came: one tap marks her absent. An incident for Asha, in the room log.
  await card('s5').getByTestId('board-absent').click();
  await expect(card('s5').getByTestId('board-state')).toHaveText('Absent');
  await card('s1').getByTestId('board-incident').click();
  await card('s1').getByRole('button', { name: 'Unwell' }).click();
  await card('s1').getByTestId('board-incident-save').click();
  await expect(card('s1').getByTestId('board-incident-form')).toHaveCount(0);
  await page.getByTestId('board-log').locator('summary').click();
  await expect(page.getByTestId('board-log-entry')).toContainText(['Asha Rao: Unwell', 'Zoya Ali: marked absent', 'Ravi Kumar: helped']);
  await audit(page, 'live board, the room log');
  expect(roomLog.map((e) => [e.studentId, e.kind, e.note])).toEqual([
    ['s2', 'help_done', undefined],
    ['s5', 'absent', undefined],
    ['s1', 'incident', 'Unwell'],
  ]);

  // Lock all: every computer that is writing; no alerts, since the invigilator did it. Then unlock all.
  await page.getByTestId('lock-all').click();
  await expect(card('s1').getByTestId('board-state')).toHaveText('Locked');
  await expect(page.getByTestId('board-alert')).toHaveCount(0);
  await expect(page.getByTestId('lock-all')).toBeDisabled();
  await page.getByTestId('unlock-all').click();
  await expect(card('s1').getByTestId('board-state')).toHaveText('Writing');
  await expect(page.getByTestId('unlock-all')).toHaveCount(0);
  expect(sent.slice(-2)).toEqual([{ do: { action: 'lock' } }, { do: { action: 'unlock' } }]);

  // Everyone.
  await page.getByTestId('pause-all').click();
  await expect(page.getByTestId('resume-all')).toBeVisible();
  await page.getByTestId('resume-all').click();
  await page.getByTestId('add-all').click();
  expect(sent.slice(-3)).toEqual([{ do: { action: 'pause' } }, { do: { action: 'resume' } }, { do: { action: 'add_time', minutes: 10 } }]);

  // Ending asks first.
  await page.getByTestId('end-all').click();
  await expect(page.getByTestId('end-confirm')).toContainText('End the exam for everyone?');
  await audit(page, 'live board, ending');
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByTestId('end-confirm')).toHaveCount(0);
  const before = sent.length;
  await page.getByTestId('end-all').click();
  await page.getByTestId('end-yes').click();
  await expect.poll(() => ended).toBe(true);
  expect(sent.slice(before)).toEqual([{ do: { action: 'end' } }]);
});

test.afterAll(async ({ request }) => {
  await request.post('/api/centre/reset');
});

test('a centre exam: live status, camera pictures to the centre only, and the board’s controls', async ({ page }) => {
  await page.addInitScript(FAKE);
  await page.goto('/');
  await page.request.post('/api/centre/reset');
  await page.evaluate(async () => {
    localStorage.clear();
    await new Promise((r) => {
      const q = indexedDB.deleteDatabase('bolpen');
      q.onsuccess = q.onerror = q.onblocked = r;
    });
  });
  // An exam with lock mode and the camera, already started: Aarav logs in after the start.
  const set = await page.request.post('/api/centre/exams', {
    data: { paperId: 'p-demo', title: 'Camera check', studentIds: ['s01'], startsAt: new Date().toISOString(), durationMin: 30, locked: true, camera: true },
  });
  const examId = ((await set.json()) as { id: string }).id;
  await page.request.post(`/api/centre/exams/${examId}/start`);

  // The centre's live status is stood in for here; the invigilator's controls come from this queue.
  const posted: (Omit<LiveStatus, 'seenAt'> & { url: string })[] = [];
  const queue: Control[] = [];
  const otherBodies: string[] = [];
  let n = 0;
  const give = (d: Control['do']) => queue.push({ id: `c${++n}`, examId, studentId: 's01', at: new Date().toISOString(), by: 'invigilator', do: d });
  await page.route('**/api/centre/live', async (route) => {
    posted.push({ ...route.request().postDataJSON(), url: route.request().url() });
    await route.fulfill({ json: { controls: queue.splice(0) } });
  });
  page.on('request', (r) => {
    if (!r.url().includes('/api/centre/live')) otherBodies.push(r.postData() ?? '');
  });

  await page.goto(`/exam-room/${examId}`);
  await page.getByTestId('login-roll').fill('00001');
  await page.getByTestId('login-dob').fill('2010-01-01');
  await page.getByTestId('login-submit').click();
  await expect(page).toHaveURL(/\/exam$/);
  await expect(page.getByTestId('camera-consent')).toContainText('Your invigilator sees a small picture every 30 seconds.');
  await page.getByTestId('camera-on').click();
  await expect(page.getByTestId('selfview')).toBeVisible();
  await expect(page.getByTestId('question-text')).toBeVisible();

  // The status goes out at once, then every 5 seconds; the first picture comes a moment later.
  await expect.poll(() => posted.length).toBeGreaterThan(0);
  expect(posted[0]).toMatchObject({ examId, studentId: 's01', state: 'writing', question: 1, leftWindow: 0 });
  await expect.poll(() => posted.some((p) => p.cameraOn && p.snapshot?.startsWith('data:image/jpeg')), { timeout: 10_000 }).toBe(true);
  await audit(page, 'centre exam with the camera');

  // Leaving locks, and the board hears at once.
  await expect.poll(() => page.evaluate(() => !!document.fullscreenElement)).toBe(true);
  await page.evaluate(() => document.exitFullscreen());
  await expect(page.getByTestId('lock-screen')).toContainText('Your invigilator has been told.');
  await expect(page.getByTestId('unlock-code')).toHaveCount(0);
  await expect.poll(() => posted.at(-1)?.state).toBe('locked');
  expect(posted.at(-1)).toMatchObject({ lockReason: 'left full screen', leftWindow: 1 });
  await audit(page, 'lock screen');

  give({ action: 'unlock' });
  await expect(page.getByTestId('lock-screen')).toBeHidden({ timeout: 8000 });
  await expect(page.getByTestId('last-action')).toContainText('Your invigilator unlocked the exam.');

  give({ action: 'pause' });
  await expect(page.getByTestId('hold-screen')).toBeVisible({ timeout: 8000 });
  await expect.poll(() => posted.at(-1)?.state).toBe('paused');
  give({ action: 'resume' });
  give({ action: 'add_time', minutes: 5 });
  await expect(page.getByTestId('hold-screen')).toBeHidden({ timeout: 8000 });
  await expect(page.getByTestId('last-action')).toContainText('Your invigilator added 5 minutes.');

  // The end: the answers are submitted and sent, and the computer says the exam is over.
  give({ action: 'end' });
  await expect(page).toHaveURL(/\/sheet$/, { timeout: 10_000 });
  await expect(page.getByTestId('exam-over')).toContainText('Your exam is over');
  await expect(page.getByTestId('exam-over-sent')).toHaveText('Your answers are saved and sent.', { timeout: 10_000 });
  await expect.poll(() => posted.at(-1)?.state).toBe('submitted');
  // The answer sheet at the centre says what happened.
  const sheets = (await (await page.request.get('/api/submissions?roll=00001')).json()) as { id: string }[];
  await page.goto(`/sheet/${sheets[0].id}`);
  await expect(page.getByTestId('sheet')).toContainText('the invigilator ended the exam');
  await expect(page.getByTestId('cover-left-window')).toContainText('1 time, locked for');
  await expect(page.getByTestId('cover-left-window')).toContainText("unlocked 1 time from the invigilator's board");
  await expect(page.getByTestId('cover-invigilator')).toContainText('added 5 min');
  await expect(page.getByTestId('cover-invigilator')).toContainText('paused the exam 1 time');
  await expect(page.getByTestId('cover-camera')).toContainText('pictures sent to the invigilator');
  // The pictures went to the centre's live status only: never in the answer sheet or anywhere else.
  expect(otherBodies.some((b) => b.includes('data:image/jpeg'))).toBe(false);
  expect(otherBodies.some((b) => b.includes('camera_snapshot'))).toBe(true);
});
