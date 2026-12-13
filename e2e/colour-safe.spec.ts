import { expect, Page, test } from '@playwright/test';
import { statusProblems } from '../tests/colour-math';

// "Colour-blind-safe colours" switched on in Settings, then the real status colours read off the
// screens: the exam's palette, the review page, the live board, Results and the exam stamps. In
// each place no two statuses may share a hue family, none may be red against green, and every
// pair must still look different with protanopia, deuteranopia and tritanopia (simulated).

const PAPER = [
  'title: Colours',
  'Q1 [2 marks]: Why is the sky blue?',
  'Q2 [2 marks] [mode: maths]: Solve x + 2 = 5.',
  'Q3 [1 marks] [mode: mcq]: The SI unit of charge is',
  'options: A) ampere | B) coulomb | C) volt | D) ohm',
  'Q4 [1 marks] [mode: nat]: 6 V across 3 ohm drives a current, in amperes, of',
  'Q5 [2 marks]: State Ohm’s law.',
].join('\n');

async function type(page: Page, line: string) {
  const input = page.getByTestId('type-input');
  await expect(async () => {
    if (!(await input.isVisible())) await page.getByTestId('type-toggle').click();
    await expect(input).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 10_000 });
  await input.fill(line);
  await input.press('Enter');
  await page.waitForTimeout(300);
}

/** A colour actually drawn: never a transparent one, which would compare as black. */
async function drawn(value: Promise<string>, what: string): Promise<string> {
  const v = await value;
  expect(v, `${what} has no colour of its own`).not.toMatch(/rgba\([^)]*,\s*0\)|transparent/);
  return v;
}
const before = (page: Page, sel: string) =>
  drawn(
    page
      .locator(sel)
      .first()
      .evaluate((el) => getComputedStyle(el, '::before').backgroundColor),
    sel,
  );
const colourOf = (page: Page, sel: string) =>
  drawn(
    page
      .locator(sel)
      .first()
      .evaluate((el) => getComputedStyle(el).color),
    sel,
  );
const token = (page: Page, name: string) => page.evaluate((n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim(), name);

for (const theme of ['light', 'dark', 'contrast']) {
  test(`colour-blind-safe colours, ${theme}: every status on every screen is told apart without red and green`, async ({ page }) => {
    await page.goto('/');
    await page.evaluate(async (t) => {
      localStorage.clear();
      localStorage.setItem('bolpen.theme', JSON.stringify(t));
      await new Promise((r) => {
        const q = indexedDB.deleteDatabase('bolpen');
        q.onsuccess = q.onerror = q.onblocked = r;
      });
    }, theme);
    await page.goto('/setup');
    await page.getByLabel('Question paper text').fill(PAPER);
    await page.getByTestId('start-session').click();
    const code = (await page.getByTestId('start-code').innerText()).trim();
    await page.getByRole('button', { name: 'Hand over to the student' }).click();
    await page.getByTestId('code-input').fill(code);
    await page.getByTestId('begin-exam').click();
    await expect(page.getByTestId('answer')).toBeVisible();

    // Q1 answered (and left mid-sentence), Q2 marked for review, Q3 answered and marked, Q4 seen, Q5 not seen.
    await type(page, 'light scatters because');
    await type(page, 'go to question 2');
    await type(page, 'mark for review');
    await type(page, 'go to question 3');
    await type(page, 'option B');
    await type(page, 'mark for review');
    await type(page, 'go to question 4');

    // The setting, switched on where a student switches it.
    await page.getByTestId('settings-open').click();
    await page.getByTestId('set-colour-safe').check();
    await page.getByTestId('settings-close').click();
    await expect(page.locator('html')).toHaveAttribute('data-colours', 'safe');

    const accent = await token(page, '--accent');
    const palette = {
      'not answered': await before(page, '.cbt-palette .st-not_answered'),
      answered: await before(page, '.cbt-palette .st-answered'),
      marked: await before(page, '.cbt-palette .st-marked'),
      'the current question': accent,
    };
    expect(statusProblems(palette), `palette ${JSON.stringify(palette)}`).toEqual([]);

    // The review page: the same shapes, "no answer", and "may be unfinished".
    await type(page, 'review my answers');
    await expect(page).toHaveURL(/\/review$/);
    const review = {
      'not answered': await before(page, '.submit-summary .st-not_answered'),
      answered: await before(page, '.submit-summary .st-answered'),
      marked: await before(page, '.submit-summary .st-marked'),
      'may be unfinished': await colourOf(page, '.review-check'),
    };
    expect(await colourOf(page, '.review-none')).toBe(review['not answered']);
    expect(statusProblems(review), `review ${JSON.stringify(review)}`).toEqual([]);

    // The live board, with the centre stood in for: writing, locked, paused and handed in.
    const at = new Date().toISOString();
    const states = ['writing', 'locked', 'paused', 'submitted'];
    const students = states.map((s, i) => ({ id: `s${i}`, name: `Student ${s}`, roll: `10${i}`, group: '10 A', compensatory: false, lang: 'en' }));
    const exam = { id: 'X1', paperId: 'P1', title: 'Colours', studentIds: students.map((s) => s.id), status: 'live', locked: true, camera: false };
    await page.route('**/api/centre/**', (route) => {
      const path = new URL(route.request().url()).pathname.replace('/api/centre', '');
      if (path === '/students') return route.fulfill({ json: students });
      if (path === '/exams') return route.fulfill({ json: [exam] });
      if (path === '/exams/X1') return route.fulfill({ json: exam });
      if (path === '/exams/X1/live')
        return route.fulfill({
          json: states.map((state, i) => ({
            examId: 'X1',
            studentId: `s${i}`,
            state,
            question: 1,
            questions: 5,
            words: 10,
            secondsLeft: 600,
            leftWindow: 0,
            seenAt: at,
          })),
        });
      if (path === '/exams/X1/log') return route.fulfill({ json: [] });
      return route.continue();
    });
    await page.goto('/board/X1');
    await expect(page.getByTestId('board-card')).toHaveCount(4);
    await expect(page.locator('html')).toHaveAttribute('data-colours', 'safe');
    const board = {
      writing: await colourOf(page, '.lb-state.is-writing'),
      locked: await colourOf(page, '.lb-state.is-locked'),
      paused: await colourOf(page, '.lb-state.is-paused'),
      'handed in': await colourOf(page, '.lb-state.is-submitted'),
    };
    expect(statusProblems(board), `board ${JSON.stringify(board)}`).toEqual([]);
    await page.unroute('**/api/centre/**');

    // Results: To mark, Flagged and Marked, and the sheet's unchanged check.
    const sheet = (id: string, more: object) => ({
      id,
      candidate: `Student ${id}`,
      roll: id,
      paperTitle: 'Colours',
      submittedAt: at,
      questions: 5,
      examId: 'X1',
      marks: { auto: 1, autoOutOf: 1, toMark: 0 },
      extraMin: 0,
      flags: [],
      unchanged: true,
      ...more,
    });
    await page.route('**/api/submissions', (route) =>
      route.fulfill({
        json: [
          sheet('a1', { written: { given: 0, marked: 0, left: 2, outOf: 4 } }),
          sheet('a2', { written: { given: 4, marked: 4, left: 0, outOf: 4 }, flags: ['Left the exam 2 times'] }),
          sheet('a3', { written: { given: 4, marked: 4, left: 0, outOf: 4 }, unchanged: false }),
        ],
      }),
    );
    await page.route('**/api/centre/exams', (route) => route.fulfill({ json: [{ ...exam, startsAt: at, status: 'ended' }] }));
    await page.goto('/');
    await page.getByTestId('role-teacher').click();
    await page.getByTestId('signin-submit').click();
    await expect(page.getByTestId('signed-in-as')).toBeAttached();
    await page.goto('/teacher/results');
    await expect(page.getByTestId('result-row')).toHaveCount(3);
    const results = {
      'to mark': await colourOf(page, '.stamp.to-mark'),
      flagged: await colourOf(page, '.stamp.flagged'),
      marked: await colourOf(page, '.stamp.marked'),
    };
    expect(statusProblems(results), `results ${JSON.stringify(results)}`).toEqual([]);
    const check = { unchanged: await colourOf(page, '.sheet-check.ok'), changed: await colourOf(page, '.sheet-check.bad') };
    expect(statusProblems(check), `sheet check ${JSON.stringify(check)}`).toEqual([]);

    // The exam stamps: live, scheduled and ended.
    const stamps = await page.evaluate(() => {
      const out: Record<string, string> = {};
      for (const s of ['live', 'scheduled']) {
        const el = document.createElement('span');
        el.className = `status ${s}`;
        el.textContent = s;
        document.body.append(el);
        out[s] = getComputedStyle(el).color;
        el.remove();
      }
      return out;
    });
    expect(statusProblems(stamps), `stamps ${JSON.stringify(stamps)}`).toEqual([]);
  });
}
