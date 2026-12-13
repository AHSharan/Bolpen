import { commandKey, tokens } from './normalise';
import { editDistance, phraseMatches, sameWord } from './fuzzy';
import { phraseToInteger, referenceNumber } from './numbers';
import { LETTER_NAMES, lettersFromSpeech } from './text';
import { editCommand, softKey } from './edit-commands';
import type { Action, CommandId, Ctx } from './types';
import { hasIndic, ordinalQuestion, romanCommandKey } from './hinglish';
import { KANNADA_COMMANDS } from './kannada';
import { scriptSound, soundIndex } from './phonetic';
import { LANGS } from '@shared/langs';

// Global and text commands in English, Hinglish (Latin script) and Hindi (Devanagari).
// Commands match the WHOLE utterance only, so words inside longer content never trigger them.

interface CommandDef {
  id: CommandId;
  phrases: string[];
  explain: string;
  args?: Record<string, string>;
  /** Destructive commands never use fuzzy matching and always ask for confirmation. */
  exactOnly?: boolean;
  /** Only available in these modes. */
  modes?: Ctx['mode'][];
}

const DEFS: CommandDef[] = [
  { id: 'next', phrases: ['next question', 'move on', 'skip this question', 'skip this one', 'go next', 'go to next', 'go to the next one', 'go to the next question', 'go to next question', 'move to the next question', 'next one', 'the next question', 'take me to the next question', 'next page', 'go to the next page', 'turn the page', 'agla prashn', 'agla prashna', 'agla sawal', 'agla savaal', 'अगला प्रश्न', 'अगला सवाल', 'agla question', 'agle question pe jao', 'agle question par jao', 'agle sawal pe jao', 'agle prashn par jao', 'next question pe jao', 'next question par jao', 'अगला क्वेश्चन', 'अगले प्रश्न पर जाओ', 'अगले सवाल पर जाओ', 'अगले क्वेश्चन पर जाओ'], explain: 'moved to the next question' },
  { id: 'prev', phrases: ['previous question', 'go back', 'go to the previous one', 'go to the previous question', 'go back to the previous question', 'go back a question', 'previous one', 'last question', 'go back to the last question', 'previous page', 'go to the previous page', 'go back a page', 'pichla prashn', 'pichla prashna', 'pichla sawal', 'पिछला प्रश्न', 'पिछला सवाल', 'pichla question', 'pichle question pe jao', 'pichle question par jao', 'pichle sawal pe jao', 'previous question pe jao', 'पिछला क्वेश्चन', 'पिछले प्रश्न पर जाओ', 'पिछले सवाल पर जाओ', 'पिछले क्वेश्चन पर जाओ'], explain: 'moved to the previous question' },
  // The buttons of a computer-based test (GATE, JEE), by voice.
  {
    id: 'save_next',
    phrases: ['save and next', 'save and next question', 'save and go next', 'save and go to the next question', 'save next', 'save and continue', 'save end next', 'save karo aur aage', 'save aur agla', 'सेव करो और आगे', 'सेव करें और आगे बढ़ें', 'सेव और अगला', 'सहेजें और आगे'],
    explain: 'saved and moved to the next question',
  },
  {
    id: 'mark_next',
    phrases: ['mark for review and next', 'mark for review', 'mark four review', 'mark for review end next', 'mark four review and next', 'mark four review end next', 'mark for review and go next', 'mark this for review', 'mark it for review', 'mark and next', 'review later', 'review ke liye mark karo', 'रिव्यू के लिए मार्क करो', 'समीक्षा के लिए चिह्नित करें', 'समीक्षा के लिए चिह्नित करो और आगे'],
    explain: 'marked for review and moved to the next question',
  },
  {
    id: 'clear_response',
    phrases: ['clear response', 'clear the response', 'clear my response', 'clear this response', 'response clear karo', 'रिस्पॉन्स क्लियर करो', 'उत्तर मिटाओ', 'उत्तर मिटाएं'],
    explain: 'clearing the response to this question',
    exactOnly: true,
  },
  {
    id: 'status_counts',
    phrases: ['how many are left', 'how many questions are left', 'how many left', 'how many have i answered', 'how many are answered', 'question status', 'status of questions', 'show the status', 'kitne baaki hain', 'kitne prashn baaki hain', 'कितने बाकी हैं', 'कितने प्रश्न बाकी हैं', 'कितने सवाल बाकी हैं', 'kitne bache hain', 'kitne question bache hain', 'kitne question baaki hain', 'kitne sawal bache hain', 'कितने बचे हैं', 'कितने क्वेश्चन बचे हैं', 'कितने प्रश्न बचे हैं', 'कितने सवाल बचे हैं'],
    explain: 'telling you how many questions are in each state',
  },
  { id: 'read_question', phrases: ['read question', 'read the question', 'repeat the question', 'read the question again', 'say the question again', 'what is the question', "what's the question", 'what was the question', 'prashn padho', 'prashna padho', 'sawal padho', 'प्रश्न पढ़ो', 'सवाल पढ़ो'], explain: 'reading the question aloud' },
  { id: 'read_answer', phrases: ['read my answer', 'read back my answer', 'read it back', 'read back', 'read it', 'read it to me', 'read what i wrote', 'read back what i wrote', 'read the whole answer', 'read everything', 'what have i written', 'what did i write', 'read answer', 'read the answer', 'mera uttar padho', 'jawab padho', 'uttar padho', 'मेरा उत्तर पढ़ो', 'जवाब पढ़ो', 'उत्तर पढ़ो', 'mera answer padho', 'answer padh ke sunao', 'mera answer padh ke sunao', 'mera answer sunao', 'मेरा आंसर पढ़ो', 'आंसर पढ़ के सुनाओ', 'उत्तर पढ़कर सुनाओ'], explain: 'reading your answer aloud' },
  { id: 'read_last', phrases: ['read last sentence', 'read the last sentence', 'read what i just wrote', 'read the last line', 'what did i just say', 'aakhri vakya padho', 'akhri vakya padho', 'आखिरी वाक्य पढ़ो'], explain: 'reading your last sentence aloud', modes: ['text', 'maths'] },
  { id: 'read_equation', phrases: ['read equation', 'read the equation', 'read my equation', 'read the working', 'read my working'], explain: 'reading the equation aloud' },
  {
    id: 'describe_diagram',
    phrases: ['describe the diagram', 'describe the drawing', 'describe my diagram', 'describe my drawing', 'read the diagram', 'read my diagram', 'read the drawing', 'read my drawing', 'what have i drawn', 'describe it', 'read the diagram aloud', 'chitra padho', 'चित्र पढ़ो'],
    explain: 'reading the drawing aloud',
  },
  // The question's picture, in the teacher's words ("describe the diagram" is the student's own drawing).
  {
    id: 'describe_picture',
    phrases: [
      'describe the picture',
      'describe picture',
      'describe the image',
      'describe the figure',
      'describe the question picture',
      'read the picture description',
      'what is in the picture',
      "what's in the picture",
      'what does the picture show',
      'chitra ka varnan karo',
      'chitra ka varnan',
      'tasveer ka varnan karo',
      'चित्र का वर्णन करो',
      'चित्र का वर्णन',
      'तस्वीर का वर्णन करो',
    ],
    explain: 'describing the picture',
  },
  {
    id: 'more_detail',
    phrases: [
      'more detail',
      'more details',
      'in more detail',
      'describe it in more detail',
      'describe the picture in more detail',
      'tell me more about the picture',
      'aur vistar se',
      'vistar se batao',
      'aur vistar se batao',
      'और विस्तार से',
      'विस्तार से बताओ',
      'और विस्तार से बताओ',
    ],
    explain: 'describing the picture in detail',
  },
  { id: 'settings', phrases: ['settings', 'open settings', 'open the settings', 'show settings', 'settings kholo', 'सेटिंग्स', 'सेटिंग्स खोलो'], explain: 'opened Settings' },
  { id: 'close_settings', phrases: ['close settings', 'close the settings', 'settings band karo', 'सेटिंग्स बंद करो'], explain: 'closed Settings' },
  { id: 'shape_numbers', args: { on: 'no' }, phrases: ['hide numbers', 'hide the numbers', 'hide shape numbers', 'numbers off'], explain: 'hid the shape numbers', modes: ['diagram'] },
  { id: 'shape_numbers', args: { on: 'yes' }, phrases: ['show numbers', 'show the numbers', 'show shape numbers', 'numbers on'], explain: 'showing the shape numbers', modes: ['diagram'] },
  { id: 'delete_sentence', phrases: ['delete last sentence', 'delete the last sentence', 'aakhri vakya hatao', 'akhri vakya hatao', 'आखिरी वाक्य हटाओ'], explain: 'deleted the last sentence', modes: ['text', 'maths'] },
  { id: 'delete_word', phrases: ['delete last word', 'delete the last word', 'aakhri shabd hatao', 'akhri shabd hatao', 'आखिरी शब्द हटाओ', 'last word delete karo', 'last word hatao', 'लास्ट वर्ड डिलीट करो', 'pichla mitao', 'pichla hatao', 'pichla shabd mitao', 'pichla shabd hatao', 'aakhri shabd mitao', 'पिछला मिटाओ', 'पिछला हटाओ', 'पिछला शब्द मिटाओ', 'पिछला शब्द हटाओ', 'पिछला वर्ड मिटाओ', 'पिछला वर्ड डिलीट करो', 'आखिरी शब्द मिटाओ', 'लास्ट वर्ड मिटाओ'], explain: 'deleted the last word', modes: ['text', 'maths'] },
  { id: 'delete_term', phrases: ['delete last term', 'delete the last term'], explain: 'deleted the last term', modes: ['maths'] },
  { id: 'undo', phrases: ['undo', 'undo that', 'undo it', 'undo the last change', 'go back one step', 'take that back', 'oops', 'oh no undo', 'wapas karo', 'vapas karo', 'वापस करो'], explain: 'undid the last change' },
  { id: 'redo', phrases: ['redo', 'redo that'], explain: 'redid the change' },
  { id: 'scratch', phrases: ['scratch that', 'strike that', 'delete what i just said', 'remove what i just said', 'erase what i just said', 'forget that', 'cancel that'], explain: 'removed what you last said' },
  { id: 'new_paragraph', phrases: ['new paragraph', 'next paragraph', 'new para', 'next para', 'start a new paragraph', 'naya paragraph', 'नया पैराग्राफ', 'नया पैरा', 'अगला पैराग्राफ', 'नया अनुच्छेद'], explain: 'started a new paragraph' },
  { id: 'new_line', phrases: ['new line', 'next line', 'line break', 'start a new line', 'nayi line', 'nai line', 'नई लाइन', 'अगली लाइन'], explain: 'started a new line' },
  { id: 'new_point', phrases: ['next point', 'first point', 'second point', 'point one', 'point 2', 'पहला पॉइंट', 'अगला पॉइंट', 'पुढचा मुद्दा', 'પછીનો મુદ્દો'], explain: 'started the next numbered point' },
  { id: 'next_step', phrases: ['next step', 'agla step', 'अगला स्टेप'], explain: 'started the next step', modes: ['maths'] },
  { id: 'time_left', phrases: ['time left', 'how much time is left', 'how much time left', 'how much time', 'how much time do i have', 'time remaining', 'how long is left', 'how many minutes left', 'kitna samay bacha', 'kitna samay bacha hai', 'कितना समय बचा', 'कितना समय बचा है'], explain: 'telling you the time left' },
  { id: 'pause', phrases: ['stop listening', 'pause', 'pause listening', 'hold on', 'mute', 'take a break', 'ruko', 'रुको', 'सुनना बंद करो'], explain: 'paused listening. Say "start listening" to continue' },
  { id: 'resume', phrases: ['start listening', 'resume', 'carry on', 'unmute', 'listen again', "i'm back", 'i am back', 'suno', 'सुनो'], explain: 'listening again' },
  { id: 'help', phrases: ['help', 'what can i say', 'show commands', 'show me the commands', 'what can i do', 'madad', 'मदद'], explain: 'showing all commands' },
  { id: 'close_help', phrases: ['close help', 'close', 'band karo', 'बंद करो'], explain: 'closed help' },
  { id: 'bigger', phrases: ['bigger text', 'bigger', 'larger text', 'zoom in', 'make the text bigger', 'increase text size', 'bada karo', 'अक्षर बड़ा करो', 'बड़ा करो'], explain: 'made the text bigger' },
  { id: 'smaller', phrases: ['smaller text', 'smaller', 'zoom out', 'make the text smaller', 'decrease text size', 'chhota karo', 'अक्षर छोटा करो', 'छोटा करो'], explain: 'made the text smaller' },
  { id: 'slower', phrases: ['speak slower', 'slower', 'dheere bolo', 'धीरे बोलो'], explain: 'Bolpen will speak slower' },
  { id: 'faster', phrases: ['speak faster', 'faster', 'jaldi bolo', 'जल्दी बोलो'], explain: 'Bolpen will speak faster' },
  { id: 'paper', args: { paper: 'cream' }, phrases: ['cream paper', 'cream background'], explain: 'the paper is cream' },
  { id: 'paper', args: { paper: 'peach' }, phrases: ['peach paper', 'peach background'], explain: 'the paper is peach' },
  { id: 'paper', args: { paper: 'yellow' }, phrases: ['yellow paper', 'yellow background'], explain: 'the paper is yellow' },
  { id: 'paper', args: { paper: 'white' }, phrases: ['white paper', 'white background'], explain: 'the paper is white' },
  { id: 'paper', args: { paper: 'next' }, phrases: ['paper colour', 'paper color', 'change the paper colour', 'change the paper color', 'change paper colour', 'change paper color'], explain: 'changed the paper colour' },
  { id: 'theme', args: { theme: 'dark' }, phrases: ['dark mode', 'dark theme'], explain: 'switched to the dark theme' },
  { id: 'theme', args: { theme: 'light' }, phrases: ['light mode', 'light theme'], explain: 'switched to the light theme' },
  { id: 'theme', args: { theme: 'contrast' }, phrases: ['high contrast', 'high contrast mode', 'high contrast theme'], explain: 'switched to high contrast' },
  { id: 'mode', args: { mode: 'maths' }, phrases: ['maths mode', 'math mode', 'mathematics mode', 'ganit mode', 'गणित मोड'], explain: 'switched to maths mode' },
  { id: 'mode', args: { mode: 'text' }, phrases: ['text mode', 'writing mode', 'टेक्स्ट मोड'], explain: 'switched to text mode' },
  { id: 'mode', args: { mode: 'diagram' }, phrases: ['diagram mode', 'drawing mode', 'chitra mode', 'आरेख मोड', 'चित्र मोड'], explain: 'switched to diagram mode' },
  // The words people say first ("create a diagram", "write in Hindi"). Exact only, so a sentence
  // such as "draw a diagram of the heart" or "the diagram shows" is still written.
  { id: 'mode', args: { mode: 'diagram' }, phrases: ['create a diagram', 'draw a diagram', 'make a diagram', 'start a diagram', 'open a diagram', 'open diagram', 'diagram banao', 'चित्र बनाओ', 'आरेख बनाओ'], explain: 'switched to diagram mode', exactOnly: true },
  { id: 'mode', args: { mode: 'maths' }, phrases: ['start maths', 'write maths', 'open maths', 'maths please', 'do maths', 'switch to maths', 'ganit likho', 'गणित लिखो'], explain: 'switched to maths mode', exactOnly: true },
  { id: 'mode', args: { mode: 'text' }, phrases: ['start writing', 'back to writing', 'write words', 'switch to writing', 'switch to text', 'likhna shuru karo', 'लिखना शुरू करो'], explain: 'switched to text mode', exactOnly: true },
  { id: 'language', args: { lang: 'hi' }, phrases: ['write in hindi', 'hindi please', 'answer in hindi'], explain: 'now writing in Hindi', exactOnly: true },
  { id: 'language', args: { lang: 'en' }, phrases: ['write in english', 'english please', 'answer in english'], explain: 'now writing in English', exactOnly: true },
  { id: 'language', args: { lang: 'mr' }, phrases: ['write in marathi', 'marathi please', 'answer in marathi'], explain: 'now writing in Marathi', exactOnly: true },
  { id: 'language', args: { lang: 'te' }, phrases: ['write in telugu', 'telugu please', 'answer in telugu'], explain: 'now writing in Telugu', exactOnly: true },
  { id: 'language', args: { lang: 'gu' }, phrases: ['write in gujarati', 'gujarati please', 'answer in gujarati'], explain: 'now writing in Gujarati', exactOnly: true },
  { id: 'language', args: { lang: 'kn' }, phrases: ['write in kannada', 'kannada please', 'answer in kannada'], explain: 'now writing in Kannada', exactOnly: true },
  { id: 'language', args: { lang: 'hi' }, phrases: ['switch to hindi', 'hindi mein likho', 'hindi me likho', 'हिंदी में लिखो'], explain: 'now writing in Hindi' },
  { id: 'language', args: { lang: 'en' }, phrases: ['switch to english', 'english mein likho', 'english me likho', 'इंग्लिश में लिखो', 'अंग्रेजी में लिखो', 'इंग्रजीत लिहा', 'इंग्रजी मध्ये लिहा', 'ఇంగ్లీష్ లో రాయి', 'ఇంగ్లీష్లో రాయి', 'ఇంగ్లీషులో రాయి', 'ఇంగ్లీష్ లో రాయండి', 'અંગ્રેજીમાં લખો', 'અંગ્રેજી માં લખો', 'ઇંગ્લિશમાં લખો', 'ઇંગ્લિશ માં લખો', 'ಇಂಗ್ಲಿಷ್‌ನಲ್ಲಿ ಬರೆ', 'ಇಂಗ್ಲಿಷ್ ನಲ್ಲಿ ಬರೆ', 'ಇಂಗ್ಲಿಷ್‌ನಲ್ಲಿ ಬರೆಯಿರಿ', 'ಇಂಗ್ಲೀಷ್‌ನಲ್ಲಿ ಬರೆ', 'ಆಂಗ್ಲದಲ್ಲಿ ಬರೆ'], explain: 'now writing in English' },
  { id: 'language', args: { lang: 'mr' }, phrases: ['switch to marathi', 'marathi madhe lihi', 'marathit lihi', 'मराठीत लिहा', 'मराठी मध्ये लिहा', 'मराठीमध्ये लिहा', 'मराठी में लिखो'], explain: 'now writing in Marathi' },
  { id: 'language', args: { lang: 'te' }, phrases: ['switch to telugu', 'telugu lo rayi', 'telugulo rayi', 'తెలుగులో రాయి', 'తెలుగులో రాయండి', 'తెలుగు లో రాయి', 'तेलुगु में लिखो'], explain: 'now writing in Telugu' },
  { id: 'language', args: { lang: 'gu' }, phrases: ['switch to gujarati', 'gujarati ma lakho', 'gujaratima lakho', 'ગુજરાતીમાં લખો', 'ગુજરાતી માં લખો', 'ગુજરાતીમાં લખ', 'गुजराती में लिखो'], explain: 'now writing in Gujarati' },
  { id: 'language', args: { lang: 'kn' }, phrases: ['switch to kannada', 'kannadadalli bari', 'kannada alli bari', 'ಕನ್ನಡದಲ್ಲಿ ಬರೆ', 'ಕನ್ನಡದಲ್ಲಿ ಬರೆಯಿರಿ', 'ಕನ್ನಡ ದಲ್ಲಿ ಬರೆ', 'कन्नड़ में लिखो'], explain: 'now writing in Kannada' },
  { id: 'spell', phrases: ['spell', 'spell word', 'spell a word', 'spelling'], explain: 'spelling mode. Say the letters, then "end spell"' },
  { id: 'end_spell', phrases: ['end spell', 'stop spelling', 'end spelling', 'done spelling'], explain: 'finished spelling' },
  // Never "add full stop" on its own: that could mean the punctuation itself.
  {
    id: 'pause_full_stops',
    args: { on: 'no' },
    phrases: [
      'turn off auto punctuation',
      'auto punctuation off',
      'stop auto punctuation',
      'no auto punctuation',
      'switch off auto punctuation',
      'stop adding full stops',
      'no full stops on pauses',
      'turn off full stops on pauses',
      'full stops on pauses off',
      "don't add full stops",
      'do not add full stops',
      'no automatic full stops',
    ],
    explain: 'full stops after pauses are off',
  },
  {
    id: 'pause_full_stops',
    args: { on: 'yes' },
    phrases: [
      'turn on auto punctuation',
      'auto punctuation on',
      'start auto punctuation',
      'switch on auto punctuation',
      'add full stops on pauses',
      'full stops on pauses',
      'turn on full stops on pauses',
      'full stops on pauses on',
      'start adding full stops',
      'add full stops when i pause',
    ],
    explain: 'full stops after pauses are on',
  },
  { id: 'check_words', phrases: ['check words', 'check the words', 'shabd jaancho', 'shabd jancho', 'शब्द जांचो'], explain: 'checking the words I was unsure about' },
  { id: 'focus', phrases: ['focus mode', 'focus'], explain: 'toggled focus mode' },
  { id: 'rough_work', phrases: ['rough work', 'go to rough work', 'open rough work', 'do rough work', 'rough paper', 'rough sheet', 'rough page', 'rough', 'kachcha kaam', 'rough kaam', 'रफ़ वर्क', 'रफ वर्क'], explain: 'opened rough work for this question', exactOnly: true },
  { id: 'back_to_answer', phrases: ['back to answer', 'back to my answer', 'back to the answer', 'go to my answer', 'go back to my answer', 'close rough work', 'my answer', 'answer wapas', 'उत्तर पर वापस'], explain: 'back to the answer', exactOnly: true },
  { id: 'new_page', phrases: ['new page', 'add a page', 'add page', 'add a new page', 'start a new page', 'make a new page', 'naya page', 'नया पेज'], explain: 'added a new page', exactOnly: true },
  { id: 'close_notebook', phrases: ['close notebook', 'close the notebook', 'close this notebook', 'back to notebooks', 'back to my notebooks', 'my notebooks'], explain: 'closed the notebook', exactOnly: true },
  { id: 'export_notebook', phrases: ['export', 'export notebook', 'export the notebook', 'export this notebook', 'print notebook', 'print this notebook', 'print the notebook', 'save as pdf', 'save it as pdf'], explain: 'opening the notebook to print or save as PDF', exactOnly: true },
  // Only phrases nobody would dictate as an answer: "down" or "top" alone could be one.
  { id: 'scroll_down', phrases: ['scroll down', 'page down', 'scroll down a bit', 'neeche jao', 'नीचे जाओ'], explain: 'scrolled down', exactOnly: true },
  { id: 'scroll_up', phrases: ['scroll up', 'page up', 'scroll up a bit', 'upar jao', 'ऊपर जाओ'], explain: 'scrolled up', exactOnly: true },
  { id: 'scroll_top', phrases: ['go to the top', 'scroll to the top', 'top of the page', 'back to the top', 'sabse upar', 'सबसे ऊपर'], explain: 'went to the top', exactOnly: true },
  { id: 'scroll_bottom', phrases: ['go to the bottom', 'scroll to the bottom', 'bottom of the page', 'end of the page', 'sabse neeche', 'सबसे नीचे'], explain: 'went to the bottom', exactOnly: true },
  { id: 'review', phrases: ['review answers', 'review my answers', 'review', 'finish exam', 'i am done', "i'm done", 'i have finished', 'check my answers'], explain: 'opening the review screen' },
  { id: 'submit', phrases: ['submit exam', 'submit', 'submit my exam', 'submit the exam', 'hand in my answers', 'hand in the exam', 'hand in my exam', 'hand in my paper', 'मेरे उत्तर जमा करें', 'मेरे उत्तर जमा करो', 'exam jama karo', 'परीक्षा जमा करो', 'परीक्षा जमा करें', 'exam submit karo', 'एग्जाम सबमिट करो'], explain: 'opening the review screen before you submit', exactOnly: true },
  { id: 'clear', phrases: ['clear answer', 'clear my answer', 'clear the answer', 'pura answer delete karo', 'pura answer mita do', 'पूरा आंसर डिलीट करो', 'पूरा उत्तर मिटा दो'], explain: 'asking before clearing this answer', exactOnly: true },
  { id: 'clear_diagram', phrases: ['clear diagram', 'clear the diagram', 'clear the drawing', 'clear everything', 'erase everything', 'delete everything', 'start the drawing again'], explain: 'asking before clearing the diagram', exactOnly: true, modes: ['diagram'] },
];

// Marathi, Telugu and Gujarati words for the commands used most, never a single word (a one-word
// answer must not be taken for a command). English commands work in all three too:
// Chrome writes them in the language's script and hinglish.ts reads them back.
// The Gujarati phrases await a native speaker's check. "આગળનો પ્રશ્ન" is taken as the next
// question, though "આગળનો" can also mean "the earlier one".
const MORE_PHRASES: Partial<Record<CommandId, string[]>> = {
  save_next: ['सेव्ह करा आणि पुढे', 'जतन करा आणि पुढे', 'सेव्ह करा आणि पुढचा प्रश्न', 'సేవ్ చేసి తదుపరి', 'సేవ్ చేసి తర్వాతి ప్రశ్న', 'భద్రపరిచి తదుపరి', 'સેવ કરો અને આગળ', 'સાચવો અને આગળ', 'સેવ કરો અને પછીનો પ્રશ્ન'],
  mark_next: ['पुनरावलोकनासाठी चिन्हांकित करा', 'रिव्ह्यूसाठी मार्क करा', 'पुनरावलोकनासाठी खूण करा', 'సమీక్ష కోసం గుర్తించు', 'రివ్యూ కోసం మార్క్ చేయి', 'సమీక్షకు గుర్తు పెట్టు', 'સમીક્ષા માટે ચિહ્નિત કરો', 'રિવ્યૂ માટે માર્ક કરો', 'સમીક્ષા માટે નિશાની કરો'],
  clear_response: ['उत्तर पुसा', 'प्रतिसाद पुसा', 'సమాధానం తుడిచివేయి', 'ప్రతిస్పందన తొలగించు', 'જવાબ ભૂંસો', 'પ્રતિભાવ સાફ કરો'],
  status_counts: ['किती बाकी आहेत', 'किती प्रश्न बाकी आहेत', 'ఎన్ని మిగిలాయి', 'ఎన్ని ప్రశ్నలు మిగిలాయి', 'કેટલા બાકી છે', 'કેટલા પ્રશ્નો બાકી છે'],
  next: ['पुढचा प्रश्न', 'पुढील प्रश्न', 'తదుపరి ప్రశ్న', 'తర్వాతి ప్రశ్న', 'తరువాతి ప్రశ్న', 'తర్వాత ప్రశ్న', 'પછીનો પ્રશ્ન', 'પછી નો પ્રશ્ન', 'આગળનો પ્રશ્ન', 'આગળ નો પ્રશ્ન'],
  prev: ['मागचा प्रश्न', 'मागील प्रश्न', 'आधीचा प्रश्न', 'మునుపటి ప్రశ్న', 'ముందటి ప్రశ్న', 'వెనుకటి ప్రశ్న', 'પાછલો પ્રશ્ન', 'પાછળનો પ્રશ્ન', 'પાછળ નો પ્રશ્ન', 'અગાઉનો પ્રશ્ન', 'પહેલાંનો પ્રશ્ન', 'પહેલાનો પ્રશ્ન'],
  read_question: ['प्रश्न वाचा', 'प्रश्न वाच', 'प्रश्न पुन्हा वाचा', 'ప్రశ్న చదువు', 'ప్రశ్న చదవండి', 'ప్రశ్నను చదువు', 'ప్రశ్న మళ్ళీ చదువు', 'પ્રશ્ન વાંચો', 'પ્રશ્ન વાંચ', 'પ્રશ્ન ફરી વાંચો', 'સવાલ વાંચો'],
  read_answer: ['माझे उत्तर वाचा', 'माझं उत्तर वाचा', 'उत्तर वाचा', 'నా సమాధానం చదువు', 'సమాధానం చదువు', 'సమాధానం చదవండి', 'నా జవాబు చదువు', 'జవాబు చదువు', 'મારો જવાબ વાંચો', 'જવાબ વાંચો', 'મારો ઉત્તર વાંચો', 'ઉત્તર વાંચો'],
  undo: ['पूर्ववत करा', 'मागे घ्या', 'రద్దు చేయి', 'వెనక్కి తీసుకో', 'પાછું કરો', 'પાછું લો', 'પૂર્વવત્ કરો', 'પૂર્વવત કરો', 'અન્ડુ કરો'],
  delete_sentence: ['शेवटचे वाक्य काढा', 'शेवटचं वाक्य काढा', 'शेवटचे वाक्य खोडा', 'చివరి వాక్యం తొలగించు', 'చివరి వాక్యం తీసేయి', 'చివరి వాక్యం తీసివేయి', 'છેલ્લું વાક્ય કાઢો', 'છેલ્લું વાક્ય કાઢી નાખો', 'છેલ્લું વાક્ય ભૂંસો'],
  new_paragraph: ['नवीन परिच्छेद', 'नवा परिच्छेद', 'కొత్త పేరా', 'కొత్త పేరాగ్రాఫ్', 'નવો ફકરો'],
  new_line: ['नवीन ओळ', 'नवी ओळ', 'కొత్త లైన్', 'కొత్త వరుస', 'નવી લીટી', 'નવી લાઇન', 'નવી લાઈન'],
  time_left: ['किती वेळ बाकी आहे', 'किती वेळ उरला आहे', 'किती वेळ उरला', 'ఎంత సమయం మిగిలింది', 'ఎంత టైం మిగిలింది', 'ఎంత సమయం ఉంది', 'કેટલો સમય બાકી છે', 'કેટલો સમય બાકી', 'કેટલો સમય બાકી રહ્યો છે', 'કેટલો ટાઇમ બાકી છે'],
  pause: ['ऐकणे थांबवा', 'ऐकणं थांबवा', 'వినడం ఆపు', 'వినడం ఆపండి', 'સાંભળવાનું બંધ કરો', 'સાંભળવાનું બંધ કર'],
  resume: ['पुन्हा ऐका', 'ऐकणे सुरू करा', 'మళ్ళీ విను', 'వినడం మొదలుపెట్టు', 'ફરી સાંભળો', 'સાંભળવાનું શરૂ કરો'],
  help: ['मदत', 'मदत करा', 'సహాయం', 'సహాయం చేయి', 'મદદ', 'મદદ કરો'],
  review: ['उत्तरे तपासा', 'माझी उत्तरे तपासा', 'సమాధానాలు చూడు', 'నా సమాధానాలు చూడు', 'જવાબો તપાસો', 'મારા જવાબો તપાસો'],
  submit: ['परीक्षा सबमिट करा', 'पेपर सबमिट करा', 'పరీక్ష సబ్మిట్ చేయి', 'పేపర్ సబ్మిట్ చేయి', 'పరీక్ష సమర్పించు', 'સબમિટ કરો', 'પરીક્ષા સબમિટ કરો', 'પેપર સબમિટ કરો'],
};
// The review page's button, in the words on it.
(MORE_PHRASES.submit ??= []).push('माझी उत्तरे जमा करा', 'నా సమాధానాలు సమర్పించు', 'મારા જવાબો જમા કરો', 'ನನ್ನ ಉತ್ತರಗಳನ್ನು ಸಲ್ಲಿಸಿ');
// Kannada's phrases live in kannada.ts.
for (const [id, phrases] of Object.entries(KANNADA_COMMANDS)) (MORE_PHRASES[id as CommandId] ??= []).push(...phrases);
for (const d of DEFS) if (!d.args) d.phrases.push(...(MORE_PHRASES[d.id] ?? []));

// Marathi, Telugu and Gujarati commands match only as listed, never as a near miss: in these
// languages the last word carries the meaning, so "शेवटचे वाक्य लिहा" (write the last sentence) or
// "నా సమాధానం ఇది" (my answer is this) must be written, not run as "delete the last sentence" or
// "read my answer". Marathi is written in Devanagari like Hindi, so its phrases are listed here.
const MARATHI_IN_DEFS = ['पुढचा मुद्दा', 'इंग्रजीत लिहा', 'इंग्रजी मध्ये लिहा', 'मराठीत लिहा', 'मराठी मध्ये लिहा', 'मराठीमध्ये लिहा'];
const EXACT_ONLY = new Set([...Object.values(MORE_PHRASES).flat(), ...MARATHI_IN_DEFS].map((p) => tokens(commandKey(p)).join(' ')));
const exactOnlyPhrase = (k: string[]) => EXACT_ONLY.has(k.join(' ')) || LANGS.te.script.test(k[0]) || LANGS.gu.script.test(k[0]) || LANGS.kn.script.test(k[0]);

const CONFIRM_YES: Record<string, string[]> = {
  submit: ['yes submit', 'haan jama karo', 'han jama karo', 'हां जमा करो', 'हो सबमिट करा', 'होय सबमिट करा', 'అవును సబ్మిట్ చేయి', 'అవును సబ్మిట్', 'હા સબમિટ કરો', 'હા સબમિટ', 'ಹೌದು ಸಲ್ಲಿಸು', 'ಹೌದು ಸಲ್ಲಿಸಿ', 'ಹೌದು ಸಬ್ಮಿಟ್', 'ಹೌದು ಸಬ್ಮಿಟ್ ಮಾಡಿ'],
  clear: ['yes clear', 'haan clear karo', 'yes', 'हो', 'होय', 'అవును', 'હા', 'ಹೌದು', 'ಹೌದು ಅಳಿಸು', 'ಹೌದು ಅಳಿಸಿ'],
  clear_diagram: ['yes clear', 'yes'],
};
const CONFIRM_NO = ['no', 'cancel', 'nahin', 'nahi', 'नहीं', 'no thanks', "don't submit", 'do not submit', 'नाही', 'नको', 'వద్దు', 'లేదు', 'కాదు', 'ના', 'નહીં', 'નહિ', 'રહેવા દો', 'ಬೇಡ', 'ಇಲ್ಲ'];

const RESUME = DEFS.find((d) => d.id === 'resume')!;

// Pre-normalised phrase tables, built once.
const TABLE = DEFS.map((d) => ({ def: d, keys: d.phrases.map((p) => tokens(commandKey(p))) }));

// The English words of the commands, for matching commands said in an Indian script by sound.
// Hinglish words are left out: they are Hindi, and Hindi dictation must never sound like a command.
const HINGLISH = new Set(
  ('agla agle aage aakhri akhri aur bacha bache baaki bada band batao bolo chhota chitra dheere ganit gujaratima haan han hai hain hatao jaancho jancho ' +
    'jama jao jaldi jawab ka kaam kachcha karo ke kholo kitna kitne lakho likho lihi liye lo ma madad madhe marathit mein mera mita mitao nahi nahin naya nayi nai neeche ' +
    'padh padho par pe pichla pichle prashn prashna pura rayi ruko sabse samay savaal sawal se shabd sunao suno tasveer telugulo upar uttar vakya vapas varnan vistar wapas').split(' '),
);
// Words of the commands that carry the student's words ("change X to Y", "delete X", "go to question 3").
const GRAMMAR = ['change', 'replace', 'with', 'to', 'delete', 'remove', 'erase', 'select', 'correct', 'insert', 'after', 'before', 'word', 'sentence', 'question', 'number', 'page'];
const NUMBER_WORDS = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth'];
const ENGLISH_WORDS = [...new Set([...TABLE.flatMap((t) => t.keys.flat()), ...GRAMMAR, ...NUMBER_WORDS, ...Object.values(CONFIRM_YES).flat().flatMap((p) => p.split(' ')), ...CONFIRM_NO.flatMap((p) => p.split(' '))])].filter(
  // Not the loose letters of "what's" or "don't".
  (w) => /^(?:[a-z]{2,}|a|i)$/.test(w) && !HINGLISH.has(w),
);
const soundsOf = soundIndex(ENGLISH_WORDS);

/** Polite or filler words around a command ("please go to the next question", "okay, undo that"). */
export function stripPrefix(key: string): string {
  return key
    .replace(/^(?:(?:bolpen|bol pen|बोलपेन|बोल पेन|please|can you|could you|would you|okay|ok|now|and|so|then|just|kindly|bolpen please)\s+)+/, '')
    .replace(/\s+(?:please|now|thanks|thank you)$/, '');
}

function make(def: CommandDef, heard: string): Action {
  return { type: 'command', id: def.id, args: def.args, explanation: explain(heard, def.explain) };
}

export function explain(heard: string, what: string): string {
  return `Heard "${heard}" → ${what}`;
}

/** Commands with parameters: go to question N, replace X with Y. */
function parameterised(key: string, heard: string, ctx: Ctx): Action | null {
  // "number" after the question word: "પ્રશ્ન નંબર ત્રણ" is read back as "પ્રશ્ન number three".
  let m =/^(?:go to |goto |jump to |move to |open |go back to |take me to )?(?:question number |question no |question |page number |page |prashn |prashna |sawal |प्रश्न |सवाल |ప్రశ్న |પ્રશ્ન |સવાલ |ಪ್ರಶ್ನೆ )(?:number )?(.+?)(?: par jao| pe jao| पर जाओ| पे जाओ| वर जा| कडे जा| కి వెళ్ళు| కు వెళ్ళు| కి వెళ్లు| కు వెళ్లు| પર જાઓ| પર જાવ| પર જા| ?(?:ಕ್ಕೆ|ಗೆ)? ಹೋಗು| ?(?:ಕ್ಕೆ|ಗೆ)? ಹೋಗಿ)?$/.exec(key);
  if (m) {
    const n = phraseToInteger(m[1], true);
    const what = /^(?:go to |goto |jump to |move to |open |go back to |take me to )?page /.test(key) ? 'page' : 'question';
    if (n !== null && n > 0) return { type: 'command', id: 'goto', args: { n }, explanation: explain(heard, `moved to ${what} ${n}`) };
  }
  // Help on one topic: "help drawing", "help with maths", "how do I draw", "notebook help".
  // Only short requests: a longer sentence that happens to contain "help" is part of an answer.
  m = wordCount(key) <= 6 ? /^(?:(?:help|show help|open help|help me)(?: (?:with|for|on|about))?(?: the)? (.+)|how (?:do|can|should) i (.+)|(.+?) help)$/.exec(key) : null;
  if (m) {
    const words = (m[1] ?? m[2] ?? m[3]).split(' ');
    const topic = words.map(helpTopicFor).find(Boolean);
    if (topic) return { type: 'command', id: 'help_topic', args: { topic }, explanation: explain(heard, `showing help on ${topic.toLowerCase()}`) };
    if (m[1]) return { type: 'command', id: 'help', explanation: explain(heard, 'showing all commands') };
  }
  // Notebooks: "rename page to photosynthesis", "call this page light".
  m = /^(?:rename (?:this |the )?page(?: to| as)?|call this page|name this page|page title) (.+)$/.exec(key);
  if (m && wordCount(m[1]) <= 8) {
    const title = softKey(heard).split(' ').slice(-wordCount(m[1])).join(' ');
    return { type: 'command', id: 'rename_page', args: { title }, explanation: explain(heard, `named this page "${title}"`) };
  }
  if (ctx.mode === 'diagram') return null;
  // "replace be in sentence 2 with letter B", "in sentence 2 change be to B", "change be to B in
  // sentence 2". Chrome hears "sentence two" as "sentence to" and "one" as "on". A bare
  // "paragraph" said first is dropped ("paragraph replace what in sentence on").
  const ek = key.replace(/^paragraph (?=(?:replace|change|in (?:sentence|line)) )/, '');
  const inSentence = (from: string, toSaid: string, n: number): Action => {
    const to = spokenLetter(toSaid);
    return { type: 'command', id: 'replace', args: { from, to, sentence: n }, explanation: explain(heard, `replaced "${from}" with "${to}" in sentence ${n}`) };
  };
  m = /^(?:(?:replace|change) (.+?) in (?:sentence|line) (\S+)|in (?:sentence|line) (\S+),? (?:replace|change) (.+?)) (?:with|to|by) (.+)$/.exec(ek);
  if (m) {
    const from = (m[1] ?? m[4]).trim();
    const n = referenceNumber(m[2] ?? m[3]);
    if (n !== null && n > 0 && wordCount(from) <= 6 && wordCount(m[5]) <= 8) return inSentence(from, softKey(heard).split(' ').slice(-wordCount(m[5])).join(' '), n);
  }
  m = /^(?:replace|change) (.+?) (?:with|to|by) (.+?) in (?:sentence|line) (\S+)$/.exec(ek);
  if (m) {
    const n = referenceNumber(m[3]);
    const w = wordCount(m[2]);
    if (n !== null && n > 0 && wordCount(m[1]) <= 6 && w <= 8) return inSentence(m[1], softKey(heard).split(' ').slice(-(w + 3), -3).join(' '), n);
  }
  // "replace what in sentence 2" with no new words: Bolpen selects it and asks "with what?".
  m = ctx.mode === 'text' ? /^(?:replace|change) (.+?) in (?:sentence|line) (\S+)$/.exec(ek) : null;
  if (m) {
    const n = referenceNumber(m[2]);
    if (n !== null && n > 0 && wordCount(m[1]) <= 6) return { type: 'command', id: 'replace_ask', args: { from: m[1], sentence: n }, explanation: explain(heard, `replace "${m[1]}" in sentence ${n} with what?`) };
  }
  m = /^(?:replace|change) (.+?) (?:with|to|by) (.+)$/.exec(key);
  if (m && !/^(?:that|it|this|the selection|selection)$/.test(m[1]) && wordCount(m[1]) <= 6 && wordCount(m[2]) <= 8) {
    // The new words keep the case they were said in ("Earth", "Rayleigh").
    const said = softKey(heard).split(' ');
    return replaceAction(m[1], spokenLetter(said.slice(-wordCount(m[2])).join(' ')), heard);
  }
  m = /^(.+?) (?:ki jagah|ke jagah|की जगह) (.+?) (?:likho|लिखो)$/.exec(key);
  if (m && wordCount(m[1]) <= 6 && wordCount(m[2]) <= 8) return replaceAction(m[1], m[2], heard);
  return null;
}

/**
 * A letter said by name ("letter B" → "B", "capital b" → "B", "small B" → "b"), or a word spelled
 * out letter by letter ("r a y s", "R-A-Y-S", "rays spelled r a y s" → "rays"). Anything else is
 * unchanged.
 */
export function spokenLetter(to: string): string {
  const t = to.trim();
  const m = /^(?:the )?(capital letter|small letter|capital|small|letter) ([a-z])$/i.exec(t);
  if (m) {
    const kind = m[1].toLowerCase();
    return kind.startsWith('capital') ? m[2].toUpperCase() : kind.startsWith('small') ? m[2].toLowerCase() : m[2];
  }
  return spelledWord(t) ?? to;
}

/** A word spelled out letter by letter, joined up; null when the words are not spelling. */
export function spelledWord(said: string): string | null {
  const after = /(?:^|\s)(?:spelled|spelt|spelling|spell)\s+(.+)$/i.exec(said);
  const parts = (after ? after[1] : said).split(/[\s.,-]+/).filter(Boolean);
  if (parts.length < 2) return null;
  const single = parts.filter((p) => /^[a-z]$/i.test(p)).length;
  const named = (p: string) => /^[a-z]$/i.test(p) || p.toLowerCase() in LETTER_NAMES || /^(?:double|capital|small)$/i.test(p);
  // Mostly single letters, so "are you sure" is never read as spelling.
  if (!parts.every(named) || single * 2 < parts.length) return null;
  return lettersFromSpeech(parts.join(' '));
}

/** The help section a spoken word asks about ("drawing" → Diagrams), if any. */
const HELP_TOPICS: [RegExp, string][] = [
  [/^(?:draw|drawing|drawings|diagram|diagrams|circuit|circuits|graph|graphs|construct|construction|constructions|shape|shapes|label|labels|labelling)$/, 'Diagrams'],
  [/^(?:maths|math|mathematics|equation|equations|formula|formulas|formulae|algebra|working)$/, 'Maths'],
  [/^(?:fix|fixing|mistake|mistakes|correct|correcting|correction|corrections|undo|delete|deleting)$/, 'Fixing'],
  [/^(?:edit|editing|cursor|insert|inserting|move|moving)$/, 'Editing anywhere'],
  [/^(?:write|writing|punctuation|sentences|paragraphs|spell|spelling)$/, 'Writing'],
  [/^(?:navigation|navigate|questions|question)$/, 'Moving around'],
  [/^(?:notebook|notebooks|notes|page|pages|export|print)$/, 'Notebooks'],
  [/^(?:reading|read|listening|listen|time)$/, 'Listening and reading'],
  [/^(?:modes|mode|display|screen|size)$/, 'Modes and display'],
];

export function helpTopicFor(word: string): string | undefined {
  return HELP_TOPICS.find(([re]) => re.test(word))?.[1];
}

function replaceAction(from: string, to: string, heard: string): Action {
  return { type: 'command', id: 'replace', args: { from, to }, explanation: explain(heard, `replaced "${from}" with "${to}"`) };
}

const wordCount = (s: string) => s.split(' ').length;

/**
 * Tries to read the utterance as a command. Returns null if it is not one.
 * `heard` is the original text, used in the explanation.
 */
export function matchCommand(text: string, ctx: Ctx, opts: { fuzzy: boolean } = { fuzzy: true }): Action | null {
  const direct = matchKey(text, stripPrefix(commandKey(text)), ctx, opts);
  if (!hasIndic(text) || (direct && direct.type !== 'ignored')) return direct;
  // On a Hindi, Marathi, Telugu or Gujarati question, English commands arrive in that script: try them read back as English.
  const roman = stripPrefix(romanCommandKey(commandKey(text)));
  const again = roman !== stripPrefix(commandKey(text)) ? matchKey(text, roman, ctx, opts) : null;
  if (again && again.type === 'command') return again;
  // Then by sound, for the spellings the word table does not have ("स्क्रॉल डाउन", "ಸಬ್ಮಿಟ್ ದ ಎಕ್ಸಾಮ್").
  return matchBySound(text, ctx, opts) ?? direct;
}

// Arguments that hold the student's own words ("change X to Y", "delete X"): given back as heard.
const SAID_ARGS = ['from', 'to', 'phrase', 'text', 'title'];

/**
 * English commands said in Hindi, Marathi, Gujarati, Telugu or Kannada script, matched by sound.
 * Each word that sounds like an English command word is read as that word (the script of the text
 * decides, not the language chosen); the others stay as heard. Then the usual matching runs, so:
 * - one word alone is never a command;
 * - at least one word must sound distinctly English (three letters of sound or more: "scroll",
 *   "settings", "submit"), as short words sound like everyday words ("करा आणि" is not "carry on");
 * - destructive and exact-only commands need every word to sound the same, never a near miss;
 * - a word left in the script must be one the command carries ("चेंज ब्लू टू वायलेट" replaces
 *   ब्लू with वायलेट), so a sentence with a word or two that sound English is still written.
 */
function matchBySound(text: string, ctx: Ctx, opts: { fuzzy: boolean }): Action | null {
  const keyWords = tokens(commandKey(text));
  if (keyWords.length < 2 || keyWords.length > 12) return null;
  // The words as said line up with the key's words, so a word the command carries is given back as said.
  const heard = saidWords(text);
  const said = heard.length === keyWords.length ? heard : keyWords;
  const options = keyWords.map((w) => {
    if (!hasIndic(w)) return [w];
    const known = romanCommandKey(w);
    if (known !== w) return [known];
    const like = soundsOf(w);
    return like.length ? like : [w];
  });
  if (options.every((o, i) => o.length === 1 && o[0] === keyWords[i])) return null;
  const left = keyWords.map((w, i) => hasIndic(w) && options[i].length === 1 && options[i][0] === w);
  if (!keyWords.some((w, i) => hasIndic(w) && !left[i] && scriptSound(w).length >= 3)) return null;
  for (const words of combinations(options, 24)) {
    const line = words.join(' ');
    const key = stripPrefix(line);
    if (tokens(key).length < 2) continue;
    const hit = matchKey(line, key, ctx, opts);
    if (!hit || hit.type !== 'command') continue;
    const back = giveBack(hit, words, said, text.trim());
    if (left.every((l, i) => !l || back.covered.has(i))) return back.action;
  }
  return null;
}

/** The words of an utterance as said, without end-of-word punctuation. */
function saidWords(text: string): string[] {
  return text
    .normalize('NFC')
    .replace(/[“”"]/g, '')
    .replace(/[,;:!?।.]+(?=\s|$)/g, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

/** Every way of reading the words, the first choices first, at most `max`. */
function* combinations(options: string[][], max: number): Generator<string[]> {
  const at = options.map(() => 0);
  for (let n = 0; n < max; n++) {
    yield options.map((o, i) => o[at[i]]);
    let i = options.length - 1;
    while (i >= 0 && ++at[i] === options[i].length) at[i--] = 0;
    if (i < 0) return;
  }
}

/**
 * The command with the student's words put back as they were said: the answer is in that script,
 * so "ब्लू" must be found there, not "blue". Also says which word positions the command carries.
 */
function giveBack(hit: Extract<Action, { type: 'command' }>, words: string[], said: string[], heard: string): { action: Action; covered: Set<number> } {
  const covered = new Set<number>();
  let explanation = hit.explanation.replace(`Heard "${words.join(' ')}"`, `Heard "${heard}"`);
  if (!hit.args) return { action: { ...hit, explanation }, covered };
  const args = { ...hit.args };
  for (const name of SAID_ARGS) {
    const v = args[name];
    if (typeof v !== 'string' || !v) continue;
    const want = v.toLowerCase().split(' ');
    // The new words come last ("change X to Y"); the others straight after the command word.
    const at = findWords(words, want, name === 'to' || name === 'text' || name === 'title');
    if (at < 0) continue;
    for (let k = 0; k < want.length; k++) covered.add(at + k);
    const was = said.slice(at, at + want.length).join(' ');
    if (was !== v) {
      args[name] = was;
      explanation = explanation.replace(`"${v}"`, `"${was}"`);
    }
  }
  return { action: { ...hit, args, explanation }, covered };
}

/** Where `want` occurs in `words` after the first word: the first place, or the last. -1 if nowhere. */
function findWords(words: string[], want: string[], last: boolean): number {
  const found: number[] = [];
  for (let i = 1; i + want.length <= words.length; i++) if (want.every((w, k) => words[i + k] === w)) found.push(i);
  return found.length ? (last ? found[found.length - 1] : found[0]) : -1;
}

function matchKey(text: string, key: string, ctx: Ctx, opts: { fuzzy: boolean }): Action | null {
  const heard = text.trim();
  if (!key) return null;
  const toks = tokens(key);

  // A pending confirmation takes the next utterance.
  if (ctx.awaiting) {
    const yes = CONFIRM_YES[ctx.awaiting].some((p) => commandKey(p) === key);
    if (yes) return { type: 'command', id: 'confirm_yes', explanation: explain(heard, 'confirmed') };
    if (CONFIRM_NO.some((p) => commandKey(p) === key)) return { type: 'command', id: 'confirm_no', explanation: explain(heard, 'cancelled') };
    const say = ctx.awaiting === 'submit' ? 'yes submit' : 'yes clear';
    return { type: 'ignored', reason: 'awaiting confirmation', explanation: explain(heard, `waiting for "${say}" or "no"`) };
  }

  // While paused only "resume" is honoured.
  if (ctx.paused) {
    const hit = RESUME.phrases.some((p) => phraseMatches(toks, tokens(commandKey(p))));
    return hit ? make(RESUME, heard) : { type: 'ignored', reason: 'paused', explanation: explain(heard, 'ignored while paused. Say "start listening"') };
  }

  const nth = ordinalQuestion(key);
  if (nth !== null) return { type: 'command', id: 'goto', args: { n: nth }, explanation: explain(heard, `moved to question ${nth}`) };
  const param = parameterised(key, heard, ctx);
  if (param) return param;

  // Exact matches first.
  for (const { def, keys } of TABLE) {
    if (def.modes && !def.modes.includes(ctx.mode)) continue;
    if (keys.some((k) => k.join(' ') === key)) return make(def, heard);
  }
  // Editing anywhere in the text: move, insert, delete, select, correct.
  if (ctx.mode === 'text') {
    const e = editCommand(text);
    if (e) return e;
  }
  if (!opts.fuzzy) return null;
  // Then the closest fuzzy match (never for destructive commands).
  let best: { def: CommandDef; d: number } | null = null;
  for (const { def, keys } of TABLE) {
    if (def.exactOnly || (def.modes && !def.modes.includes(ctx.mode))) continue;
    for (const k of keys) {
      // Marathi, Telugu and Gujarati phrases match only as listed (see EXACT_ONLY).
      if (exactOnlyPhrase(k)) continue;
      // Hindi and Hinglish phrases only word for word, each word nearly the same: a word dropped or
      // swapped changes the meaning ("मेरा आंसर यह" is "my answer is this", "और पानी से" is "and
      // from water").
      if (hasIndic(k.join(' ')) || k.some((w) => HINGLISH.has(w))) {
        const d = k.length > 1 && k.length === toks.length && k.every((w, i) => nearlySame(toks[i], w)) ? k.filter((w, i) => w !== toks[i]).length : Infinity;
        if (d < (best?.d ?? Infinity)) best = { def, d };
        continue;
      }
      // The first word carries the meaning ("delete" vs "read"): it must match.
      if (k.length > 1 && !sameWord(toks[0] ?? '', k[0])) continue;
      if (!phraseMatches(toks, k)) continue;
      const d = editDistance(toks, k, sameWord);
      if (!best || d < best.d) best = { def, d };
    }
  }
  return best ? make(best.def, heard) : null;
}

/**
 * The same word, a long word one letter off ("prashn", "prashna"), or a short word with or without
 * its nasal sound (है, हैं, hai, hain). A short word's vowel is never forgiven: पढ़ो is "read!",
 * पढ़ा "was read".
 */
function nearlySame(said: string, want: string): boolean {
  const bare = (w: string) => w.replace(/ं/g, '').replace(/(?<=[aeiou])n$/, '');
  return sameWord(said, want) || bare(said) === bare(want);
}

/** All command phrases, for the help overlay and for speech-engine word boosting. */
export function commandPhrases(): { id: CommandId; phrases: string[]; explain: string; modes?: string[] }[] {
  return DEFS.map((d) => ({ id: d.id, phrases: d.phrases, explain: d.explain, modes: d.modes }));
}
