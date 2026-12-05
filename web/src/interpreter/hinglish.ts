import { INDIC } from '@shared/langs';

// While Bolpen listens in Hindi or Marathi, English commands come back written in Devanagari
// ("नेक्स्ट क्वेश्चन" for "next question"), and in Telugu script while it listens in Telugu
// ("నెక్స్ట్ క్వశ్చన్"). For commands only, these words are read back as English, so every
// English command also works on any question. Dictation is untouched.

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
  // Marathi numbers, and English words as Chrome writes them while listening in Marathi.
  दोन: 'two', पाच: 'five', सहा: 'six', नऊ: 'nine', दहा: 'ten', स्विच: 'switch', इंग्लिश: 'english', इंग्रजी: 'english', मराठी: 'marathi', तेलुगु: 'telugu', तेलगू: 'telugu', हिंदी: 'hindi',
  स्क्रोल: 'scroll', डाउन: 'down', अप: 'up', पेज: 'page', न्यू: 'new', पैराग्राफ: 'paragraph', पॅराग्राफ: 'paragraph', लाइन: 'line', ओपन: 'open', क्लोज: 'close',
  // Telugu: English words in Telugu script, and Telugu numbers.
  నెక్స్ట్: 'next', క్వశ్చన్: 'question', క్వెశ్చన్: 'question', క్వశ్చన్స్: 'question', ప్రీవియస్: 'previous', గో: 'go', టు: 'to', బ్యాక్: 'back',
  లాస్ట్: 'last', ఫస్ట్: 'first', నంబర్: 'number', సబ్మిట్: 'submit', ఎగ్జామ్: 'exam', ఎగ్జాం: 'exam', యెస్: 'yes', ఎస్: 'yes', నో: 'no', క్యాన్సల్: 'cancel',
  అన్డు: 'undo', అండు: 'undo', దట్: 'that', రిపీట్: 'repeat', ద: 'the', రీడ్: 'read', మై: 'my', ఆన్సర్: 'answer', డిలీట్: 'delete', వర్డ్: 'word',
  సెంటెన్స్: 'sentence', స్క్రాచ్: 'scratch', స్టాప్: 'stop', స్టార్ట్: 'start', లిజనింగ్: 'listening', లిసనింగ్: 'listening', పాజ్: 'pause', రెజ్యూమ్: 'resume',
  టైమ్: 'time', టైం: 'time', హౌ: 'how', మచ్: 'much', ఈజ్: 'is', లెఫ్ట్: 'left', క్లియర్: 'clear', రీప్లేస్: 'replace', విత్: 'with', హెల్ప్: 'help', ఎండ్: 'end',
  మూవ్: 'move', ఆఫ్టర్: 'after', మ్యాథ్స్: 'maths', మోడ్: 'mode', టెక్స్ట్: 'text', డయాగ్రామ్: 'diagram', ఆప్షన్: 'option', ఏ: 'a', బీ: 'b', సీ: 'c', డీ: 'd',
  స్విచ్: 'switch', ఇంగ్లీష్: 'english', ఇంగ్లిష్: 'english', హిందీ: 'hindi', మరాఠీ: 'marathi', తెలుగు: 'telugu', స్క్రోల్: 'scroll', డౌన్: 'down', అప్: 'up',
  పేజ్: 'page', పేజీ: 'page', న్యూ: 'new', పేరాగ్రాఫ్: 'paragraph', లైన్: 'line', ఓపెన్: 'open', క్లోజ్: 'close', రివ్యూ: 'review', ఫినిష్: 'finish',
  ఒకటి: 'one', రెండు: 'two', మూడు: 'three', నాలుగు: 'four', ఐదు: 'five', ఆరు: 'six', ఏడు: 'seven', ఎనిమిది: 'eight', తొమ్మిది: 'nine', పది: 'ten',
  వన్: 'one', టూ: 'two', త్రీ: 'three', ఫోర్: 'four', ఫైవ్: 'five', సిక్స్: 'six', సెవెన్: 'seven', ఎయిట్: 'eight',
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

/** Text in any Indian script. */
export const hasIndic = (s: string) => INDIC.test(s);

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
