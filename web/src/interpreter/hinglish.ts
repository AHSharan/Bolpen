// While Bolpen listens in Hindi, English commands come back written in Devanagari
// ("नेक्स्ट क्वेश्चन" for "next question"). For commands only, these words are read back as
// English, so every English command also works on a Hindi question. Dictation is untouched.

const WORDS: Record<string, string> = {
  नेक्स्ट: 'next', नेक्सट: 'next', क्वेश्चन: 'question', क्वेश्चंस: 'question', क्वेस्चन: 'question', क्वेशन: 'question', क्वैश्चन: 'question',
  गो: 'go', टू: 'to', तो: 'to', बैक: 'back', प्रीवियस: 'previous', लास्ट: 'last', फर्स्ट: 'first', नंबर: 'number',
  सबमिट: 'submit', एग्जाम: 'exam', एग्ज़ाम: 'exam', एक्जाम: 'exam', इग्जाम: 'exam', यस: 'yes', नो: 'no', कैंसल: 'cancel',
  अनडू: 'undo', अंडू: 'undo', दैट: 'that', रिपीट: 'repeat', द: 'the', दी: 'the', रीड: 'read', माय: 'my', आंसर: 'answer', आन्सर: 'answer',
  डिलीट: 'delete', वर्ड: 'word', सेंटेंस: 'sentence', स्क्रैच: 'scratch', स्टॉप: 'stop', स्टार्ट: 'start', लिसनिंग: 'listening',
  पॉज: 'pause', रिज्यूम: 'resume', टाइम: 'time', हाउ: 'how', मच: 'much', इज: 'is', लेफ्ट: 'left', क्लियर: 'clear', रिप्लेस: 'replace', विद: 'with',
  हेल्प: 'help', एंड: 'end', मूव: 'move', आफ्टर: 'after', मैथ्स: 'maths', मैथ: 'maths', मोड: 'mode', टेक्स्ट: 'text', डायग्राम: 'diagram',
  ऑप्शन: 'option', ओप्शन: 'option', ए: 'a', बी: 'b', सी: 'c', डी: 'd',
  एक: 'one', दो: 'two', तीन: 'three', चार: 'four', पांच: 'five', छह: 'six', छः: 'six', सात: 'seven', आठ: 'eight', नौ: 'nine', दस: 'ten',
  वन: 'one', थ्री: 'three', फोर: 'four', फाइव: 'five', सिक्स: 'six', सेवन: 'seven', एट: 'eight',
};
const DIGITS = '०१२३४५६७८९';

/** The command key with Devanagari-written English words read back as English. */
export function romanCommandKey(key: string): string {
  return key
    .replace(/[०-९]/g, (d) => String(DIGITS.indexOf(d)))
    .split(' ')
    .map((w) => WORDS[w] ?? w)
    .join(' ');
}

export const hasDevanagari = (s: string) => /[ऀ-ॿ]/.test(s);

/** "pehla prashn", "पहला प्रश्न", "first question": the question number from an ordinal. */
const ORDINALS: [RegExp, number][] = [
  [/^(?:first|pehla|pahla|phala|pehle|pahle|pehli|पहला|पहले|पहली)$/, 1],
  [/^(?:second|doosra|dusra|doosre|dusre|दूसरा|दूसरे|दूसरी)$/, 2],
  [/^(?:third|teesra|tisra|teesre|tisre|तीसरा|तीसरे|तीसरी)$/, 3],
  [/^(?:fourth|chautha|chauthe|चौथा|चौथे|चौथी)$/, 4],
  [/^(?:fifth|panchva|paanchva|panchwa|पांचवा|पांचवां|पांचवें|पांचवे)$/, 5],
  [/^(?:sixth|chhatha|chhata|chatha|छठा|छठे|छठी)$/, 6],
  [/^(?:seventh|saatva|satva|saatwa|सातवां|सातवा|सातवें|सातवे)$/, 7],
  [/^(?:eighth|aathva|athva|आठवां|आठवा|आठवें)$/, 8],
];
const Q_WORD = '(?:question|prashn|prashna|prashan|prasn|prasna|prasun|prashun|sawal|savaal|sawaal|savaal|प्रश्न|प्रशन|सवाल)';
const ORDINAL_GOTO = new RegExp(`^(?:go to |goto |jump to |take me to |go back to )?(?:the )?([^ ]+) ${Q_WORD}(?: (?:par|pe|pr) (?:jao|jaao|chalo)| पर जाओ| पे जाओ| पर चलो)?$`);

export function ordinalQuestion(key: string): number | null {
  const m = ORDINAL_GOTO.exec(key);
  if (!m) return null;
  for (const [re, n] of ORDINALS) if (re.test(m[1])) return n;
  return null;
}
