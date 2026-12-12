import { commandKey, normaliseContent, removeFillers } from '../interpreter/normalise';
import type { Lang } from '@shared/langs';
import type { Font, LineSpacing, PaperColour, TextSize, Theme } from '@shared/access';

// Every setting by voice. Only these exact phrases, said on their own, change a setting: nothing
// here is matched loosely, so a sentence of an answer can never change the screen.

export type Setting =
  | { do: 'text'; by: 1 | -1 }
  | { do: 'textSize'; value: TextSize }
  | { do: 'theme'; value: Theme }
  | { do: 'paper'; value: PaperColour | 'next' }
  | { do: 'spacing'; value: LineSpacing | 'more' | 'less' }
  | { do: 'font'; value: Font }
  | { do: 'colourSafe' | 'reduceMotion' | 'focus' | 'readAloud'; on: boolean }
  | { do: 'rate'; by: 1 | -1 }
  | { do: 'lang'; value: Lang };

type Row = [Setting, string[]];

const ROWS: Row[] = [
  [{ do: 'text', by: 1 }, ['bigger text', 'bigger', 'larger text', 'make the text bigger', 'increase the font', 'increase the font size', 'increase font size', 'increase the text size', 'increase text size', 'bigger font', 'zoom in', 'font bada karo', 'font badhao', 'akshar bade karo', 'फॉन्ट बड़ा करो', 'फॉन्ट बढ़ाओ', 'अक्षर बड़े करो', 'अक्षर बड़ा करो']],
  [{ do: 'text', by: -1 }, ['smaller text', 'smaller', 'make the text smaller', 'decrease the font', 'decrease the font size', 'decrease font size', 'decrease the text size', 'decrease text size', 'smaller font', 'zoom out', 'font chhota karo', 'akshar chhote karo', 'फॉन्ट छोटा करो', 'अक्षर छोटे करो', 'अक्षर छोटा करो']],
  [{ do: 'textSize', value: 'large' }, ['large print', 'large print 18 point', 'large text', 'bade akshar', 'बड़े अक्षर']],
  [{ do: 'textSize', value: 'larger' }, ['extra large print', 'larger print', 'large print 24 point', 'large print 24 point bold', 'bahut bade akshar', 'बहुत बड़े अक्षर']],
  [{ do: 'textSize', value: 'standard' }, ['standard text', 'standard text size', 'normal text', 'normal text size', 'normal print', 'saamaanya akshar', 'सामान्य अक्षर']],
  [{ do: 'theme', value: 'light' }, ['light mode', 'light theme', 'लाइट मोड']],
  [{ do: 'theme', value: 'dark' }, ['dark mode', 'dark theme', 'डार्क मोड']],
  [{ do: 'theme', value: 'contrast' }, ['high contrast', 'high contrast mode', 'high contrast theme', 'हाई कॉन्ट्रास्ट']],
  [{ do: 'theme', value: 'auto' }, ['automatic theme', 'automatic mode']],
  [{ do: 'paper', value: 'white' }, ['white paper', 'white background', 'सफेद कागज', 'safed kaagaz']],
  [{ do: 'paper', value: 'cream' }, ['cream paper', 'cream background', 'क्रीम कागज']],
  [{ do: 'paper', value: 'peach' }, ['peach paper', 'peach background']],
  [{ do: 'paper', value: 'yellow' }, ['yellow paper', 'yellow background', 'पीला कागज', 'peela kaagaz']],
  [{ do: 'paper', value: 'blue' }, ['blue paper', 'blue background', 'नीला कागज', 'neela kaagaz']],
  [{ do: 'paper', value: 'next' }, ['paper colour', 'paper color', 'change the paper colour', 'change the paper color', 'change paper colour', 'change paper color', 'कागज का रंग बदलो']],
  [{ do: 'spacing', value: 'more' }, ['more line spacing', 'increase the line spacing', 'increase line spacing', 'more space between lines', 'लाइन की दूरी बढ़ाओ']],
  [{ do: 'spacing', value: 'less' }, ['less line spacing', 'decrease the line spacing', 'decrease line spacing', 'less space between lines', 'लाइन की दूरी कम करो']],
  [{ do: 'spacing', value: 1 }, ['single line spacing', 'single spacing', 'normal line spacing', 'line spacing 1', 'line spacing one']],
  [{ do: 'spacing', value: 1.5 }, ['line spacing 1.5', 'line spacing 1 point 5', 'line spacing one point five', 'one and a half line spacing']],
  [{ do: 'spacing', value: 2 }, ['double line spacing', 'double spacing', 'line spacing 2', 'line spacing two']],
  [{ do: 'font', value: 'legible' }, ['easier to read font', 'easy to read font', 'easy read font', 'readable font', 'dyslexia font', 'atkinson font', 'aasaan font', 'आसान फॉन्ट']],
  [{ do: 'font', value: 'standard' }, ['standard font', 'normal font', 'saamaanya font', 'सामान्य फॉन्ट']],
  [{ do: 'colourSafe', on: true }, ['colour blind mode', 'color blind mode', 'colour blind colours', 'color blind colors', 'colour blind safe colours', 'color blind safe colors', 'colour blind mode on', 'color blind mode on', 'कलर ब्लाइंड मोड']],
  [{ do: 'colourSafe', on: false }, ['normal colours', 'normal colors', 'standard colours', 'standard colors', 'colour blind mode off', 'color blind mode off', 'सामान्य रंग']],
  [{ do: 'reduceMotion', on: true }, ['reduce motion', 'less motion', 'stop the motion', 'stop animations', 'no animations', 'reduce motion on', 'एनिमेशन बंद करो']],
  [{ do: 'reduceMotion', on: false }, ['normal motion', 'allow motion', 'reduce motion off', 'show animations', 'एनिमेशन चालू करो']],
  [{ do: 'focus', on: true }, ['focus mode on', 'turn on focus mode', 'फोकस मोड चालू करो']],
  [{ do: 'focus', on: false }, ['focus mode off', 'turn off focus mode', 'exit focus mode', 'फोकस मोड बंद करो']],
  [{ do: 'readAloud', on: true }, ['read aloud on', 'turn on read aloud', 'read questions aloud', 'read the questions aloud', 'read questions aloud automatically', 'प्रश्न पढ़कर सुनाओ']],
  [{ do: 'readAloud', on: false }, ['read aloud off', 'turn off read aloud', 'stop reading questions aloud', 'stop reading the questions aloud', 'प्रश्न पढ़ना बंद करो']],
  [{ do: 'rate', by: -1 }, ['slower', 'speak slower', 'speak more slowly', 'read slower', 'dheere bolo', 'धीरे बोलो']],
  [{ do: 'rate', by: 1 }, ['faster', 'speak faster', 'read faster', 'jaldi bolo', 'जल्दी बोलो']],
];

const LANG_WORDS: [Lang, string[]][] = [
  ['en', ['english', 'अंग्रेजी', 'इंग्लिश', 'angrezi']],
  ['hi', ['hindi', 'हिंदी', 'हिन्दी']],
  ['mr', ['marathi', 'मराठी']],
  ['te', ['telugu', 'తెలుగు', 'तेलुगु']],
  ['gu', ['gujarati', 'ગુજરાતી', 'गुजराती']],
  ['kn', ['kannada', 'ಕನ್ನಡ', 'कन्नड़']],
];

// With Settings open, the words on its own buttons are enough ("dark", "cream").
const IN_PANEL: Row[] = [
  // "Make it bigger" is about the drawing when Settings is closed.
  [{ do: 'text', by: 1 }, ['make it bigger']],
  [{ do: 'text', by: -1 }, ['make it smaller']],
  [{ do: 'theme', value: 'auto' }, ['automatic']],
  [{ do: 'theme', value: 'light' }, ['light']],
  [{ do: 'theme', value: 'dark' }, ['dark']],
  [{ do: 'paper', value: 'white' }, ['white']],
  [{ do: 'paper', value: 'cream' }, ['cream']],
  [{ do: 'paper', value: 'peach' }, ['peach']],
  [{ do: 'paper', value: 'yellow' }, ['yellow']],
  [{ do: 'paper', value: 'blue' }, ['blue']],
  [{ do: 'font', value: 'legible' }, ['atkinson hyperlegible']],
  ...LANG_WORDS.map(([l, words]): Row => [{ do: 'lang', value: l }, words.flatMap((w) => [w, `answer in ${w}`, `write in ${w}`, `${w} में लिखो`])]),
];

const table = (rows: Row[]) => new Map(rows.flatMap(([s, phrases]) => phrases.map((p) => [commandKey(p), s] as const)));
const EVERYWHERE = table(ROWS);
const PANEL = table(IN_PANEL);

/** The words as one key: "Bigger text, please." is "bigger text". */
export const settingKey = (said: string) => commandKey(removeFillers(normaliseContent(said))).replace(/^please /, '').replace(/ please$/, '');

/** The setting a whole utterance names, or null. `panel`: Settings is open, so its button words count too. */
export function settingFromSpeech(said: string, panel = false): Setting | null {
  const key = settingKey(said);
  return EVERYWHERE.get(key) ?? (panel ? (PANEL.get(key) ?? null) : null);
}

/** Every phrase, for the tests and the help. */
export const SETTING_PHRASES = ROWS;

export type PanelWord = 'close' | 'settings' | 'help' | 'down' | 'up' | 'top' | 'bottom' | 'pause' | 'resume';
const PANEL_WORDS = new Map<string, PanelWord>(
  (
    [
      ['close', ['close', 'close settings', 'close the settings', 'close help', 'close the help', 'close it', 'done', 'go back', 'back to the exam', 'settings band karo', 'band karo', 'सेटिंग्स बंद करो', 'बंद करो']],
      ['settings', ['settings', 'open settings', 'open the settings', 'show settings', 'settings kholo', 'सेटिंग्स', 'सेटिंग्स खोलो']],
      ['help', ['help', 'what can i say', 'show commands', 'madad', 'मदद']],
      ['down', ['scroll down', 'page down', 'go down', 'down', 'neeche', 'नीचे', 'नीचे जाओ']],
      ['up', ['scroll up', 'page up', 'go up', 'up', 'upar', 'ऊपर', 'ऊपर जाओ']],
      ['top', ['go to the top', 'scroll to the top', 'back to the top', 'top']],
      ['bottom', ['go to the bottom', 'scroll to the bottom', 'bottom']],
      ['pause', ['stop listening', 'pause listening', 'pause', 'सुनना बंद करो']],
      ['resume', ['start listening', 'listen again', 'resume', 'सुनो']],
    ] as [PanelWord, string[]][]
  ).flatMap(([w, phrases]) => phrases.map((p) => [commandKey(p), w] as [string, PanelWord])),
);

/** What an open panel itself is told to do, or null. */
export const panelWord = (said: string): PanelWord | null => PANEL_WORDS.get(settingKey(said)) ?? null;
