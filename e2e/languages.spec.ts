import { expect, Page, test } from '@playwright/test';
import { FAKE, say } from './fake-speech';

// A whole exam in one language: the teacher loads the Telugu (Gujarati, Kannada, Marathi) sample paper, the
// student joins and answers by voice in that language. Chrome listens in the paper's language.

test.use({ launchOptions: { args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] } });

async function examIn(page: Page, paper: 'te' | 'mr' | 'gu' | 'kn') {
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
  await page.goto('/setup');
  await page.getByTestId('sample-paper').selectOption(paper);
  await expect(page.getByTestId('paper-summary')).toContainText('6 questions');
  await page.getByTestId('start-session').click();
  const code = ((await page.getByTestId('start-code').innerText()).match(/\d{4}/) ?? [''])[0];
  await page.getByRole('button', { name: /Hand over to the student/ }).click();
  await expect(page).toHaveURL(/\/start$/);
  await page.getByTestId('code-input').fill(code);
  await page.getByTestId('begin-exam').click();
  await expect(page).toHaveURL(/\/exam$/);
  await expect(page.getByTestId('question-text')).toBeVisible();
}

const recogniserLang = (page: Page) => page.evaluate(() => (window as any).__fake.active?.lang);
// Bolpen stops listening while it speaks (it never transcribes itself): say it once it listens again.
const speak = (page: Page, text: string) => expect.poll(() => say(page, text)).toBe(true);

test('a whole exam in Telugu, by voice', async ({ page }) => {
  await examIn(page, 'te');
  await expect(page.getByTestId('lang-pill')).toHaveText('తెలుగు');
  await expect(page.getByTestId('question-text')).toContainText('కిరణజన్య సంయోగక్రియ');
  await expect.poll(() => recogniserLang(page)).toBe('te-IN');

  // An answer in Telugu with a spoken full stop and comma.
  await speak(page, 'మొక్కలు సూర్యకాంతి కామా నీరు సహాయంతో ఆహారం తయారు చేసుకుంటాయి ఫుల్ స్టాప్');
  await expect(page.getByTestId('answer')).toContainText('మొక్కలు సూర్యకాంతి, నీరు సహాయంతో ఆహారం తయారు చేసుకుంటాయి.');

  // Commands in Telugu, and English ones as Chrome writes them in Telugu script.
  await speak(page, 'తదుపరి ప్రశ్న');
  await expect(page.getByTestId('question-text')).toContainText('ఆకాశం');
  await speak(page, 'ప్రశ్న మూడు');
  await expect(page.getByTestId('question-text')).toContainText('నీటి రసాయన సూత్రం');
  await speak(page, 'ఆప్షన్ బీ');
  await expect(page.getByTestId('option-B')).toHaveAttribute('aria-pressed', 'true');
  await speak(page, 'ప్రీవియస్ క్వశ్చన్');
  await expect(page.getByTestId('question-text')).toContainText('ఆకాశం');

  // "Read the question": this browser has no Telugu voice (Chrome on most laptops has none) and
  // no Piper Telugu voice saved (tests never download one), so the question is shown in the
  // "Bolpen says" panel instead, never read in an English voice. e2e/piper.spec.ts has the rest.
  await speak(page, 'ప్రశ్న చదువు');
  await expect(page.locator('.spoken-note')).toContainText('ఆకాశం');
  expect(await page.evaluate(() => (window as any).__fake.spoken.join(' '))).not.toContain('ఆకాశం');
  await speak(page, 'ప్రశ్న ఒకటి');
  await expect(page.getByTestId('answer')).toContainText('ఆహారం తయారు చేసుకుంటాయి.');
});

test('a whole exam in Gujarati, by voice', async ({ page }) => {
  await examIn(page, 'gu');
  await expect(page.getByTestId('lang-pill')).toHaveText('ગુજરાતી');
  await expect(page.getByTestId('question-text')).toContainText('પ્રકાશસંશ્લેષણ');
  await expect.poll(() => recogniserLang(page)).toBe('gu-IN');

  // An answer in Gujarati with a spoken comma and full stop.
  await speak(page, 'વનસ્પતિ સૂર્યપ્રકાશ અલ્પવિરામ પાણીની મદદથી ખોરાક બનાવે છે પૂર્ણવિરામ');
  await expect(page.getByTestId('answer')).toContainText('વનસ્પતિ સૂર્યપ્રકાશ, પાણીની મદદથી ખોરાક બનાવે છે.');

  // Commands in Gujarati, and English ones as Chrome writes them in Gujarati script.
  await speak(page, 'પછીનો પ્રશ્ન');
  await expect(page.getByTestId('question-text')).toContainText('સ્વચ્છ આકાશ');
  await speak(page, 'પ્રશ્ન ત્રણ');
  await expect(page.getByTestId('question-text')).toContainText('પાણીનું રાસાયણિક સૂત્ર');
  await speak(page, 'ઓપ્શન બી');
  await expect(page.getByTestId('option-B')).toHaveAttribute('aria-pressed', 'true');
  await speak(page, 'પ્રીવિયસ ક્વેશ્ચન');
  await expect(page.getByTestId('question-text')).toContainText('સ્વચ્છ આકાશ');

  // No Gujarati voice in this browser and no Piper voice saved: the question is shown, never read in an English voice.
  await speak(page, 'પ્રશ્ન વાંચો');
  await expect(page.locator('.spoken-note')).toContainText('સ્વચ્છ આકાશ');
  expect(await page.evaluate(() => (window as any).__fake.spoken.join(' '))).not.toContain('સ્વચ્છ આકાશ');
  await speak(page, 'પ્રશ્ન એક');
  await expect(page.getByTestId('answer')).toContainText('ખોરાક બનાવે છે.');
});

test('a whole exam in Kannada, by voice', async ({ page }) => {
  await examIn(page, 'kn');
  await expect(page.getByTestId('lang-pill')).toHaveText('ಕನ್ನಡ');
  await expect(page.getByTestId('question-text')).toContainText('ದ್ಯುತಿಸಂಶ್ಲೇಷಣೆ');
  await expect.poll(() => recogniserLang(page)).toBe('kn-IN');

  // An answer in Kannada with a spoken comma and full stop.
  await speak(page, 'ಸಸ್ಯಗಳು ಸೂರ್ಯನ ಬೆಳಕು ಅಲ್ಪ ವಿರಾಮ ನೀರಿನ ಸಹಾಯದಿಂದ ಆಹಾರ ತಯಾರಿಸುತ್ತವೆ ಪೂರ್ಣ ವಿರಾಮ');
  await expect(page.getByTestId('answer')).toContainText('ಸಸ್ಯಗಳು ಸೂರ್ಯನ ಬೆಳಕು, ನೀರಿನ ಸಹಾಯದಿಂದ ಆಹಾರ ತಯಾರಿಸುತ್ತವೆ.');

  // Commands in Kannada, and English ones as Chrome writes them in Kannada script.
  await speak(page, 'ಮುಂದಿನ ಪ್ರಶ್ನೆ');
  await expect(page.getByTestId('question-text')).toContainText('ಶುಭ್ರವಾದ ಆಕಾಶ');
  await speak(page, 'ಪ್ರಶ್ನೆ ಮೂರು');
  await expect(page.getByTestId('question-text')).toContainText('ನೀರಿನ ರಾಸಾಯನಿಕ ಸೂತ್ರ');
  await speak(page, 'ಆಪ್ಷನ್ ಬಿ');
  await expect(page.getByTestId('option-B')).toHaveAttribute('aria-pressed', 'true');
  await speak(page, 'ಪ್ರೀವಿಯಸ್ ಕ್ವೆಶ್ಚನ್');
  await expect(page.getByTestId('question-text')).toContainText('ಶುಭ್ರವಾದ ಆಕಾಶ');

  // No Kannada voice in this browser and no Piper voice saved: the question is shown, never read in an English voice.
  await speak(page, 'ಪ್ರಶ್ನೆ ಓದು');
  await expect(page.locator('.spoken-note')).toContainText('ಶುಭ್ರವಾದ ಆಕಾಶ');
  expect(await page.evaluate(() => (window as any).__fake.spoken.join(' '))).not.toContain('ಶುಭ್ರವಾದ ಆಕಾಶ');
  await speak(page, 'ಪ್ರಶ್ನೆ ಒಂದು');
  await expect(page.getByTestId('answer')).toContainText('ಆಹಾರ ತಯಾರಿಸುತ್ತವೆ.');
});

test('a whole exam in Marathi, by voice', async ({ page }) => {
  await examIn(page, 'mr');
  await expect(page.getByTestId('lang-pill')).toHaveText('मराठी');
  await expect.poll(() => recogniserLang(page)).toBe('mr-IN');

  // Marathi writes "." for a full stop, not the Hindi "।".
  await speak(page, 'वनस्पती सूर्यप्रकाशात अन्न तयार करतात पूर्णविराम');
  await expect(page.getByTestId('answer')).toContainText('वनस्पती सूर्यप्रकाशात अन्न तयार करतात.');
  await speak(page, 'पुढचा प्रश्न');
  await expect(page.getByTestId('question-text')).toContainText('निरभ्र आकाश');
  await speak(page, 'प्रश्न 3 वर जा');
  await expect(page.getByTestId('question-text')).toContainText('पाण्याचे रासायनिक सूत्र');
  await speak(page, 'ऑप्शन बी');
  await expect(page.getByTestId('option-B')).toHaveAttribute('aria-pressed', 'true');

  // Switching to English mid-exam changes what Chrome listens for.
  await speak(page, 'switch to english');
  await expect.poll(() => recogniserLang(page)).toBe('en-IN');
  await expect(page.getByTestId('lang-pill')).toHaveText('English');
});
