import { commandKey, tokens } from './normalise';
import { editDistance, phraseMatches, sameWord } from './fuzzy';
import { phraseToInteger } from './numbers';
import { LETTER_NAMES, lettersFromSpeech } from './text';
import { editCommand, softKey } from './edit-commands';
import type { Action, CommandId, Ctx } from './types';
import { hasDevanagari, ordinalQuestion, romanCommandKey } from './hinglish';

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
  { id: 'next', phrases: ['next question', 'move on', 'skip this question', 'skip this one', 'go next', 'go to next', 'go to the next one', 'go to the next question', 'go to next question', 'move to the next question', 'next one', 'the next question', 'take me to the next question', 'next page', 'go to the next page', 'turn the page', 'agla prashn', 'agla prashna', 'agla sawal', 'agla savaal', 'अगला प्रश्न', 'अगला सवाल'], explain: 'moved to the next question' },
  { id: 'prev', phrases: ['previous question', 'go back', 'go to the previous one', 'go to the previous question', 'go back to the previous question', 'go back a question', 'previous one', 'last question', 'go back to the last question', 'previous page', 'go to the previous page', 'go back a page', 'pichla prashn', 'pichla prashna', 'pichla sawal', 'पिछला प्रश्न', 'पिछला सवाल'], explain: 'moved to the previous question' },
  { id: 'read_question', phrases: ['read question', 'read the question', 'repeat the question', 'read the question again', 'say the question again', 'what is the question', "what's the question", 'what was the question', 'prashn padho', 'prashna padho', 'sawal padho', 'प्रश्न पढ़ो', 'सवाल पढ़ो'], explain: 'reading the question aloud' },
  { id: 'read_answer', phrases: ['read my answer', 'read back my answer', 'read it back', 'read back', 'read it', 'read it to me', 'read what i wrote', 'read back what i wrote', 'read the whole answer', 'read everything', 'what have i written', 'what did i write', 'read answer', 'read the answer', 'mera uttar padho', 'jawab padho', 'uttar padho', 'मेरा उत्तर पढ़ो', 'जवाब पढ़ो', 'उत्तर पढ़ो'], explain: 'reading your answer aloud' },
  { id: 'read_last', phrases: ['read last sentence', 'read the last sentence', 'read what i just wrote', 'read the last line', 'what did i just say', 'aakhri vakya padho', 'akhri vakya padho', 'आखिरी वाक्य पढ़ो'], explain: 'reading your last sentence aloud', modes: ['text', 'maths'] },
  { id: 'read_equation', phrases: ['read equation', 'read the equation', 'read my equation', 'read the working', 'read my working'], explain: 'reading the equation aloud' },
  {
    id: 'describe_diagram',
    phrases: ['describe the diagram', 'describe the drawing', 'describe my diagram', 'describe my drawing', 'read the diagram', 'read my diagram', 'read the drawing', 'read my drawing', 'what have i drawn', 'describe it', 'read the diagram aloud', 'chitra padho', 'चित्र पढ़ो'],
    explain: 'reading the drawing aloud',
  },
  { id: 'shape_numbers', args: { on: 'no' }, phrases: ['hide numbers', 'hide the numbers', 'hide shape numbers', 'numbers off'], explain: 'hid the shape numbers', modes: ['diagram'] },
  { id: 'shape_numbers', args: { on: 'yes' }, phrases: ['show numbers', 'show the numbers', 'show shape numbers', 'numbers on'], explain: 'showing the shape numbers', modes: ['diagram'] },
  { id: 'delete_sentence', phrases: ['delete last sentence', 'delete the last sentence', 'aakhri vakya hatao', 'akhri vakya hatao', 'आखिरी वाक्य हटाओ'], explain: 'deleted the last sentence', modes: ['text', 'maths'] },
  { id: 'delete_word', phrases: ['delete last word', 'delete the last word', 'aakhri shabd hatao', 'akhri shabd hatao', 'आखिरी शब्द हटाओ'], explain: 'deleted the last word', modes: ['text', 'maths'] },
  { id: 'delete_term', phrases: ['delete last term', 'delete the last term'], explain: 'deleted the last term', modes: ['maths'] },
  { id: 'undo', phrases: ['undo', 'undo that', 'undo it', 'undo the last change', 'go back one step', 'take that back', 'oops', 'oh no undo', 'wapas karo', 'vapas karo', 'वापस करो'], explain: 'undid the last change' },
  { id: 'redo', phrases: ['redo', 'redo that'], explain: 'redid the change' },
  { id: 'scratch', phrases: ['scratch that', 'strike that', 'delete what i just said', 'remove what i just said', 'erase what i just said', 'forget that', 'cancel that'], explain: 'removed what you last said' },
  { id: 'new_paragraph', phrases: ['new paragraph', 'next paragraph', 'new para', 'start a new paragraph', 'naya paragraph', 'नया पैराग्राफ', 'नया अनुच्छेद'], explain: 'started a new paragraph' },
  { id: 'new_line', phrases: ['new line', 'next line', 'line break', 'start a new line', 'nayi line', 'nai line', 'नई लाइन'], explain: 'started a new line' },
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
  { id: 'language', args: { lang: 'hi' }, phrases: ['switch to hindi', 'hindi mein likho', 'hindi me likho', 'हिंदी में लिखो'], explain: 'now writing in Hindi' },
  { id: 'language', args: { lang: 'en' }, phrases: ['switch to english', 'english mein likho', 'english me likho', 'इंग्लिश में लिखो', 'अंग्रेजी में लिखो'], explain: 'now writing in English' },
  { id: 'spell', phrases: ['spell', 'spell word', 'spell a word', 'spelling'], explain: 'spelling mode. Say the letters, then "end spell"' },
  { id: 'end_spell', phrases: ['end spell', 'stop spelling', 'end spelling', 'done spelling'], explain: 'finished spelling' },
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
  { id: 'submit', phrases: ['submit exam', 'submit', 'submit my exam', 'exam jama karo', 'परीक्षा जमा करो'], explain: 'opening the review screen before you submit', exactOnly: true },
  { id: 'clear', phrases: ['clear answer', 'clear my answer'], explain: 'asking before clearing this answer', exactOnly: true },
  { id: 'clear_diagram', phrases: ['clear diagram', 'clear the diagram', 'clear the drawing', 'clear everything', 'erase everything', 'delete everything', 'start the drawing again'], explain: 'asking before clearing the diagram', exactOnly: true, modes: ['diagram'] },
];

const CONFIRM_YES: Record<string, string[]> = {
  submit: ['yes submit', 'haan jama karo', 'han jama karo', 'हां जमा करो'],
  clear: ['yes clear', 'haan clear karo', 'yes'],
  clear_diagram: ['yes clear', 'yes'],
};
const CONFIRM_NO = ['no', 'cancel', 'nahin', 'nahi', 'नहीं', 'no thanks', "don't submit", 'do not submit'];

const RESUME = DEFS.find((d) => d.id === 'resume')!;

// Pre-normalised phrase tables, built once.
const TABLE = DEFS.map((d) => ({ def: d, keys: d.phrases.map((p) => tokens(commandKey(p))) }));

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
  let m = /^(?:go to |goto |jump to |move to |open |go back to |take me to )?(?:question number |question no |question |page number |page |prashn |prashna |sawal |प्रश्न |सवाल )(.+?)(?: par jao| pe jao| पर जाओ| पे जाओ)?$/.exec(key);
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
  // "replace be in sentence 2 with letter B", "in sentence 2 change be to B".
  m = /^(?:(?:replace|change) (.+?) in (?:sentence|line) (\S+)|in (?:sentence|line) (\S+),? (?:replace|change) (.+?)) (?:with|to|by) (.+)$/.exec(key);
  if (m) {
    const from = (m[1] ?? m[4]).trim();
    const n = phraseToInteger(m[2] ?? m[3], true);
    if (n !== null && n > 0 && wordCount(from) <= 6 && wordCount(m[5]) <= 8) {
      const to = spokenLetter(softKey(heard).split(' ').slice(-wordCount(m[5])).join(' '));
      return { type: 'command', id: 'replace', args: { from, to, sentence: n }, explanation: explain(heard, `replaced "${from}" with "${to}" in sentence ${n}`) };
    }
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
  if (!hasDevanagari(text) || (direct && direct.type !== 'ignored')) return direct;
  // On a Hindi question, English commands arrive in Devanagari: try them read back as English.
  const roman = stripPrefix(romanCommandKey(commandKey(text)));
  const again = roman !== stripPrefix(commandKey(text)) ? matchKey(text, roman, ctx, opts) : null;
  return again && again.type === 'command' ? again : direct;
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
      // The first word carries the meaning ("delete" vs "read"): it must match.
      if (k.length > 1 && !sameWord(toks[0] ?? '', k[0])) continue;
      if (!phraseMatches(toks, k)) continue;
      const d = editDistance(toks, k, sameWord);
      if (!best || d < best.d) best = { def, d };
    }
  }
  return best ? make(best.def, heard) : null;
}

/** All command phrases, for the help overlay and for speech-engine word boosting. */
export function commandPhrases(): { id: CommandId; phrases: string[]; explain: string; modes?: string[] }[] {
  return DEFS.map((d) => ({ id: d.id, phrases: d.phrases, explain: d.explain, modes: d.modes }));
}
