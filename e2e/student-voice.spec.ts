import { expect, Page, test } from '@playwright/test';
import { FAKE, say } from './fake-speech';

// The student space by voice, through the real speech engine (simulated recogniser): on the
// notebook list, speech moves around the app and is never written into a notebook; inside a
// notebook it writes. Help can be opened on one topic.

test.use({ launchOptions: { args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] } });

async function freshStudent(page: Page) {
  await page.addInitScript(FAKE);
  await page.goto('/');
  await page.evaluate(async () => {
    localStorage.clear();
    sessionStorage.clear();
    await new Promise((r) => {
      const q = indexedDB.deleteDatabase('bolpen');
      q.onsuccess = q.onerror = q.onblocked = r;
    });
  });
  await page.reload();
  await page.getByTestId('role-student').click();
  await page.getByTestId('signin-pick').first().click();
  await page.getByTestId('nav-notebooks').click();
  await expect(page).toHaveURL(/\/student\/practice$/);
  await page.getByTestId('voice-on').click();
  await expect(page.getByTestId('voice-orb')).toBeVisible();
}

test('student by voice: notebooks created, opened, written in and deleted, without hands', async ({ page }) => {
  await freshStudent(page);
  const result = page.getByTestId('voice-result');

  // Create a notebook by voice; it opens ready to write.
  expect(await say(page, 'new notebook physics')).toBe(true);
  await expect(page).toHaveURL(/\/notebook$/);
  await expect(page.getByTestId('notebook-title')).toHaveText('Physics');
  expect(await say(page, 'light travels in straight lines full stop')).toBe(true);
  await expect(page.getByTestId('answer')).toContainText('Light travels in straight lines.');
  expect(await say(page, 'close notebook')).toBe(true);
  await expect(page).toHaveURL(/\/student\/practice$/);

  // On the list, speech is never written into the notebook.
  expect(await say(page, 'the sky is green full stop')).toBe(true);
  await expect(result).toContainText('not a command');
  expect(await say(page, 'what can i say')).toBe(true);
  await expect(page.getByTestId('nav-help')).toContainText('Open …');
  expect(await say(page, 'close help')).toBe(true);
  await expect(page.getByTestId('nav-help')).toHaveCount(0);

  // Open it by name (a small slip still finds it), and the sentence said on the list is not there.
  expect(await say(page, 'open the physics')).toBe(true);
  await expect(page).toHaveURL(/\/notebook$/);
  await expect(page.getByTestId('answer')).toContainText('Light travels in straight lines.');
  await expect(page.getByTestId('answer')).not.toContainText('green');

  // Help on one topic.
  expect(await say(page, 'help drawing')).toBe(true);
  await expect(page.getByTestId('help')).toHaveAttribute('data-topic', 'Diagrams');
  await expect(page.getByTestId('help')).toContainText('circle centre E5 radius 3');
  expect(await say(page, 'close help')).toBe(true);
  expect(await say(page, 'close notebook')).toBe(true);
  await expect(page).toHaveURL(/\/student\/practice$/);

  // Deleting asks first, by voice.
  expect(await say(page, 'delete physics')).toBe(true);
  await expect(page.getByTestId('voice-ask')).toContainText('Delete "Physics"?');
  expect(await say(page, 'yes delete')).toBe(true);
  await expect(page.getByTestId('no-notebooks')).toBeVisible();

  // Pausing: only "start listening" works.
  expect(await say(page, 'stop listening')).toBe(true);
  expect(await say(page, 'new notebook chemistry')).toBe(true);
  await expect(page.getByTestId('no-notebooks')).toBeVisible();
  expect(await say(page, 'start listening')).toBe(true);
  await expect(result).toContainText('Listening again');
});

test('a new notebook is named by the next thing said', async ({ page }) => {
  await freshStudent(page);
  expect(await say(page, 'new notebook')).toBe(true);
  await expect(page.getByTestId('voice-ask')).toContainText('What should the new notebook be called?');
  // Whatever is said next is the name, even words that are also commands elsewhere.
  expect(await say(page, 'call it organic chemistry')).toBe(true);
  await expect(page).toHaveURL(/\/notebook$/);
  await expect(page.getByTestId('notebook-title')).toHaveText('Organic chemistry');
});
