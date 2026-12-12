import { INDIC } from '@shared/langs';
import { KANNADA_ORDINALS, KANNADA_WORDS } from './kannada';

// While Bolpen listens in Hindi or Marathi, English commands come back written in Devanagari
// ("नेक्स्ट क्वेश्चन" for "next question"), in Telugu script while it listens in Telugu
// ("నెక్స్ట్ క్వశ్చన్"), in Gujarati script while it listens in Gujarati ("નેક્સ્ટ ક્વેશ્ચન"), and in
// Kannada script while it listens in Kannada ("ನೆಕ್ಸ್ಟ್ ಕ್ವೆಶ್ಚನ್", see kannada.ts).
// For commands only, these words are read back as English, so every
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
  గుజరాతీ: 'gujarati', गुजराती: 'gujarati',
  // Gujarati: English words in Gujarati script, and Gujarati numbers. Awaiting a native speaker's
  // check: these are the spellings Chrome is expected to write, not yet heard from it. The command
  // key already writes ૅ as ે and ૉ as ો ("બૅક" is "બેક"), so only the plain spelling is listed.
  નેક્સ્ટ: 'next', નેક્સટ: 'next', ક્વેશ્ચન: 'question', ક્વેસ્ચન: 'question', ક્વેશન: 'question', ક્વેશ્ચન્સ: 'question', પ્રીવિયસ: 'previous', પ્રિવિયસ: 'previous',
  ગો: 'go', ટુ: 'to', બેક: 'back', લાસ્ટ: 'last', ફર્સ્ટ: 'first', નંબર: 'number', સબમિટ: 'submit', એક્ઝામ: 'exam', એગ્ઝામ: 'exam', એક્ઝામિનેશન: 'exam',
  યસ: 'yes', યેસ: 'yes', નો: 'no', કેન્સલ: 'cancel', અન્ડુ: 'undo', અનડુ: 'undo', અંડુ: 'undo', ધેટ: 'that', રિપીટ: 'repeat',
  ધ: 'the', ધી: 'the', રીડ: 'read', માય: 'my', આન્સર: 'answer', ડિલીટ: 'delete', વર્ડ: 'word', સેન્ટેન્સ: 'sentence', સ્ક્રેચ: 'scratch',
  સ્ટોપ: 'stop', સ્ટાર્ટ: 'start', લિસનિંગ: 'listening', લિસ્નિંગ: 'listening', પોઝ: 'pause', રિઝ્યુમ: 'resume', રિઝ્યૂમ: 'resume',
  ટાઇમ: 'time', ટાઈમ: 'time', હાઉ: 'how', મચ: 'much', ઇઝ: 'is', ઈઝ: 'is', લેફ્ટ: 'left', ક્લિયર: 'clear', રિપ્લેસ: 'replace', વિથ: 'with', હેલ્પ: 'help',
  એન્ડ: 'end', મૂવ: 'move', આફ્ટર: 'after', મેથ્સ: 'maths', મોડ: 'mode', ટેક્સ્ટ: 'text', ડાયાગ્રામ: 'diagram', ડાયગ્રામ: 'diagram',
  ઓપ્શન: 'option', એ: 'a', બી: 'b', સી: 'c', ડી: 'd', સ્વિચ: 'switch', ઇંગ્લિશ: 'english', ઇંગ્લીશ: 'english', અંગ્રેજી: 'english',
  હિન્દી: 'hindi', હિંદી: 'hindi', મરાઠી: 'marathi', તેલુગુ: 'telugu', ગુજરાતી: 'gujarati', સ્ક્રોલ: 'scroll', ડાઉન: 'down', અપ: 'up', પેજ: 'page',
  ન્યૂ: 'new', ન્યુ: 'new', પેરાગ્રાફ: 'paragraph', લાઇન: 'line', લાઈન: 'line', ઓપન: 'open', ક્લોઝ: 'close', રિવ્યૂ: 'review', રિવ્યુ: 'review',
  ફિનિશ: 'finish',
  // The exam screen's buttons and multiple select, said in English and written in each script
  // ("సేవ్ అండ్ నెక్స్ట్", "मार्क फॉर रिव्यू"). "and" is written like "end" in Devanagari (एंड) and
  // Gujarati (એન્ડ), and Gujarati "for" like "four" (ફોર): those stay as they are, and the
  // commands list those spellings too ("save end next").
  सेव: 'save', सेव्ह: 'save', अंड: 'and', ऐंड: 'and', मार्क: 'mark', फॉर: 'for', फ़ॉर: 'for', रिव्यू: 'review', रिव्ह्यू: 'review',
  रिस्पॉन्स: 'response', रिस्पांस: 'response', मेनी: 'many', आर: 'are', ऑप्शंस: 'options', ऑप्शन्स: 'options', ऐड: 'add', एड: 'add', रिमूव: 'remove', अनटिक: 'untick',
  సేవ్: 'save', అండ్: 'and', మార్క్: 'mark', ఫర్: 'for', ఫార్: 'for', రిస్పాన్స్: 'response', రెస్పాన్స్: 'response', మెనీ: 'many', ఆర్: 'are',
  ఆప్షన్స్: 'options', యాడ్: 'add', రిమూవ్: 'remove',
  સેવ: 'save', માર્ક: 'mark', ફર: 'for', રિસ્પોન્સ: 'response', રિસ્પોન્સ્: 'response', મેની: 'many', આર: 'are', ઓપ્શન્સ: 'options', એડ: 'add', રિમૂવ: 'remove',
  એક: 'one', બે: 'two', ત્રણ: 'three', ચાર: 'four', પાંચ: 'five', છ: 'six', સાત: 'seven', આઠ: 'eight', નવ: 'nine', દસ: 'ten', દશ: 'ten',
  વન: 'one', ટૂ: 'two', થ્રી: 'three', ફોર: 'four', ફાઇવ: 'five', ફાઈવ: 'five', સિક્સ: 'six', સેવન: 'seven', એઇટ: 'eight', એટ: 'eight',
  // Teens, tens and the big numbers, when Chrome writes a number as a word (it usually writes digits).
  ग्यारह: 'eleven', बारह: 'twelve', तेरह: 'thirteen', चौदह: 'fourteen', पंद्रह: 'fifteen', सोलह: 'sixteen', सत्रह: 'seventeen', अठारह: 'eighteen', उन्नीस: 'nineteen',
  बीस: 'twenty', तीस: 'thirty', चालीस: 'forty', पचास: 'fifty', साठ: 'sixty', सत्तर: 'seventy', अस्सी: 'eighty', नब्बे: 'ninety',
  सौ: 'hundred', हज़ार: 'thousand', हजार: 'thousand', लाख: 'lakh', करोड़: 'crore', करोड: 'crore',
  अकरा: 'eleven', बारा: 'twelve', तेरा: 'thirteen', चौदा: 'fourteen', पंधरा: 'fifteen', सोळा: 'sixteen', सतरा: 'seventeen', अठरा: 'eighteen', एकोणीस: 'nineteen',
  वीस: 'twenty', चाळीस: 'forty', पन्नास: 'fifty', ऐंशी: 'eighty', नव्वद: 'ninety', शंभर: '100',
  పదకొండు: 'eleven', పన్నెండు: 'twelve', పదమూడు: 'thirteen', పద్నాలుగు: 'fourteen', పదిహేను: 'fifteen', పదహారు: 'sixteen', పదిహేడు: 'seventeen', పద్దెనిమిది: 'eighteen', పందొమ్మిది: 'nineteen',
  ఇరవై: 'twenty', ముప్పై: 'thirty', నలభై: 'forty', యాభై: 'fifty', అరవై: 'sixty', డెబ్బై: 'seventy', ఎనభై: 'eighty', తొంభై: 'ninety', వంద: '100', వెయ్యి: '1000', లక్ష: 'lakh', కోటి: 'crore',
  અગિયાર: 'eleven', બાર: 'twelve', તેર: 'thirteen', ચૌદ: 'fourteen', પંદર: 'fifteen', સોળ: 'sixteen', સત્તર: 'seventeen', અઢાર: 'eighteen', ઓગણીસ: 'nineteen',
  વીસ: 'twenty', ત્રીસ: 'thirty', ચાલીસ: 'forty', પચાસ: 'fifty', સાઠ: 'sixty', સિત્તેર: 'seventy', એંસી: 'eighty', નેવું: 'ninety', સો: 'hundred', હજાર: 'thousand', લાખ: 'lakh', કરોડ: 'crore',
  कन्नड: 'kannada', ...KANNADA_WORDS,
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

/** "pehla prashn", "पहला प्रश्न", "ત્રીજો પ્રશ્ન", "first question": the question number from an ordinal. */
const ORDINALS: [RegExp, number][] = [
  [/^(?:first|pehla|pahla|phala|pehle|pahle|pehli|पहला|पहले|पहली|પહેલો|પહેલા|પહેલું|પ્રથમ)$/, 1],
  [/^(?:second|doosra|dusra|doosre|dusre|दूसरा|दूसरे|दूसरी|બીજો|બીજા|બીજું)$/, 2],
  [/^(?:third|teesra|tisra|teesre|tisre|तीसरा|तीसरे|तीसरी|ત્રીજો|ત્રીજા|ત્રીજું)$/, 3],
  [/^(?:fourth|chautha|chauthe|चौथा|चौथे|चौथी|ચોથો|ચોથા|ચોથું)$/, 4],
  [/^(?:fifth|panchva|paanchva|panchwa|पांचवा|पांचवां|पांचवें|पांचवे|પાંચમો|પાંચમા|પાંચમું)$/, 5],
  [/^(?:sixth|chhatha|chhata|chatha|छठा|छठे|छठी|છઠ્ઠો|છઠ્ઠા|છઠ્ઠું)$/, 6],
  [/^(?:seventh|saatva|satva|saatwa|सातवां|सातवा|सातवें|सातवे|સાતમો|સાતમા|સાતમું)$/, 7],
  [/^(?:eighth|aathva|athva|आठवां|आठवा|आठवें|આઠમો|આઠમા|આઠમું)$/, 8],
  ...KANNADA_ORDINALS,
];
const Q_WORD = '(?:question|prashn|prashna|prashan|prasn|prasna|prasun|prashun|sawal|savaal|sawaal|savaal|प्रश्न|प्रशन|सवाल|પ્રશ્ન|સવાલ|ಪ್ರಶ್ನೆ|ಪ್ರಶ್ನೆಗೆ)';
const ORDINAL_GOTO = new RegExp(`^(?:go to |goto |jump to |take me to |go back to )?(?:the )?([^ ]+) ${Q_WORD}(?: (?:par|pe|pr) (?:jao|jaao|chalo)| पर जाओ| पे जाओ| पर चलो| પર જાઓ| પર જાવ| ಹೋಗು| ಹೋಗಿ)?$`);

export function ordinalQuestion(key: string): number | null {
  const m = ORDINAL_GOTO.exec(key);
  if (!m) return null;
  for (const [re, n] of ORDINALS) if (re.test(m[1])) return n;
  return null;
}
