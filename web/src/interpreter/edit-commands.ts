import { choiceNumber } from './numbers';
import type { Action, CommandId } from './types';

// Editing anywhere in a text answer, in the words people use with Dragon, macOS Voice
// Control and Windows Voice Access: "move after X", "insert X before Y", "delete X",
// "select X" then "delete that" / "replace that with Y" / "correct that", "correct X",
// "go to sentence 2". Only in text mode, and only as a whole utterance.

const POLITE_START = /^(?:(?:bolpen|please|can you|could you|would you|okay|ok|now|and|so|then|just|kindly)\s+)+/i;
const POLITE_END = /\s+(?:please|now|thanks|thank you)$/i;
const THAT = '(?:that|it|this|the selection|selection|the selected text)';
const WORDS = '(?:the word |the words |the phrase |word |words )?';

/** Utterance text for editing commands: keeps the student's case, drops end-of-word punctuation. */
export function softKey(raw: string): string {
  return raw
    .normalize('NFC')
    .replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x0966))
    .replace(/[“”"]/g, '')
    .replace(/[,;:!?।.]+(?=\s|$)/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(POLITE_START, '')
    .replace(POLITE_END, '')
    .trim();
}

const words = (s: string) => s.split(' ').filter(Boolean).length;
const cmd = (id: CommandId, args: Record<string, string | number>, heard: string, what: string): Action => ({
  type: 'command',
  id,
  args,
  explanation: `Heard "${heard}" → ${what}`,
});

function sentenceNumber(s: string): number | null {
  if (/^(?:the )?last( one)?$/i.test(s)) return -1;
  return choiceNumber(s);
}

export function editCommand(raw: string): Action | null {
  const heard = raw.trim();
  const k = softKey(raw);
  if (!k || words(k) > 16) return null;
  let m: RegExpExecArray | null;

  // --- the selection ("that") ---
  if (new RegExp(`^(?:delete|remove|erase|cut) ${THAT}$`, 'i').test(k)) return cmd('that_delete', {}, heard, 'deleted the selection');
  if ((m = new RegExp(`^(?:replace|change) ${THAT} (?:with|to|into|by) (.+)$`, 'i').exec(k))) return cmd('that_replace', { text: m[1] }, heard, `replaced the selection with "${m[1]}"`);
  if (new RegExp(`^(?:correct|fix) ${THAT}$`, 'i').test(k)) return cmd('that_correct', {}, heard, 'showing other guesses for the selection');
  if (/^(?:unselect|deselect|cancel selection|clear selection|unselect that|select nothing)$/i.test(k)) return cmd('unselect', {}, heard, 'cleared the selection');

  // --- moving the cursor ---
  if ((m = /^(?:go|move|jump|take me|put the cursor|move the cursor|place the cursor|cursor)(?: back)?(?: to)? (?:the )?(end|start|beginning|top)(?: of (?:the |my )?(?:answer|text|it))?$/i.exec(k)))
    return cmd('move', { where: m[1].toLowerCase() === 'end' ? 'end' : 'start' }, heard, m[1].toLowerCase() === 'end' ? 'cursor at the end of your answer' : 'cursor at the start of your answer');
  if ((m = /^(?:go|move|jump|take me)(?: back)? to (?:the )?(?:(end|start|beginning) of )?(?:the )?(last|first) sentence$/i.exec(k))) {
    const n = m[2].toLowerCase() === 'last' ? -1 : 1;
    return cmd('move', { where: 'sentence', n, edge: m[1] && m[1].toLowerCase() !== 'end' ? 'start' : 'end' }, heard, `cursor in the ${m[2].toLowerCase()} sentence`);
  }
  if ((m = /^(?:go|move|jump|take me)(?: back)? to (?:the )?(?:(end|start|beginning) of )?sentence (.+)$/i.exec(k))) {
    const n = sentenceNumber(m[2]);
    if (n !== null) return cmd('move', { where: 'sentence', n, edge: m[1]?.toLowerCase() === 'end' || !m[1] ? 'end' : 'start' }, heard, `cursor at ${m[1] && m[1].toLowerCase() !== 'end' ? 'the start' : 'the end'} of sentence ${n === -1 ? 'last' : n}`);
  }
  if ((m = new RegExp(`^(?:move|go|jump|cursor|take me|put the cursor|move the cursor|place the cursor|put cursor|go back|come back)(?: back)?(?: to)?(?: right| just)? (after|before|behind|in front of) ${WORDS}(.+)$`, 'i').exec(k)) && words(m[2]) <= 8) {
    const where = /after|behind/i.test(m[1]) ? 'after' : 'before';
    return cmd('move', { where, phrase: m[2] }, heard, `cursor ${where} "${m[2]}"`);
  }
  // Hindi: "X ke baad jao" / "X के बाद जाओ"
  if ((m = /^(.+?) (?:ke baad|के बाद) (?:jao|जाओ|chalo|चलो)$/i.exec(k)) && words(m[1]) <= 8) return cmd('move', { where: 'after', phrase: m[1] }, heard, `cursor after "${m[1]}"`);

  // --- inserting ---
  if ((m = new RegExp(`^(?:insert|add|write|put|type)(?: the words?)? (.+?) (after|before|behind|in front of) ${WORDS}(.+)$`, 'i').exec(k)) && words(m[3]) <= 8) {
    const where = /after|behind/i.test(m[2]) ? 'after' : 'before';
    return cmd('insert', { text: m[1], where, phrase: m[3] }, heard, `inserted "${m[1]}" ${where} "${m[3]}"`);
  }
  // Hindi: "X ke baad Y likho" / "X के बाद Y लिखो", "X से पहले Y लिखो"
  if ((m = /^(.+?) (ke baad|के बाद|se pehle|से पहले) (.+?) (?:likho|लिखो|jodo|जोड़ो|जोडो|daalo|डालो)$/i.exec(k)) && words(m[1]) <= 8) {
    const where = /baad|बाद/.test(m[2]) ? 'after' : 'before';
    return cmd('insert', { text: m[3], where, phrase: m[1] }, heard, `inserted "${m[3]}" ${where} "${m[1]}"`);
  }

  // --- sentences by number ---
  if ((m = /^(?:read|read out) sentence (.+)$/i.exec(k))) {
    const n = sentenceNumber(m[1]);
    if (n !== null) return cmd('read_sentence', { n }, heard, `reading sentence ${n === -1 ? 'last' : n}`);
  }
  if ((m = /^(?:delete|remove|erase) sentence (.+)$/i.exec(k))) {
    const n = sentenceNumber(m[1]);
    if (n !== null) return cmd('delete_sentence_n', { n }, heard, `deleted sentence ${n === -1 ? 'last' : n}`);
  }

  // --- select and correct a phrase ---
  if ((m = new RegExp(`^(?:select|highlight) ${WORDS}(.+)$`, 'i').exec(k)) && words(m[1]) <= 8) return cmd('select', { phrase: m[1] }, heard, `selected "${m[1]}"`);
  if ((m = new RegExp(`^(?:correct|fix) ${WORDS}(.+)$`, 'i').exec(k)) && words(m[1]) <= 6) return cmd('correct', { phrase: m[1] }, heard, `showing other guesses for "${m[1]}"`);

  // --- delete a phrase ---
  if ((m = new RegExp(`^(?:delete|remove|erase|cut|strike) ${WORDS}(.+)$`, 'i').exec(k)) && words(m[1]) <= 8 && !/^(?:the )?(?:last|lost|list|past|lust|last)\b/i.test(m[1]))
    return cmd('delete_phrase', { phrase: m[1] }, heard, `deleted "${m[1]}"`);
  if ((m = /^(.+?) (?:hatao|हटाओ|mitao|मिटाओ|nikalo|निकालो)$/i.exec(k)) && words(m[1]) <= 6 && !/^(?:aakhri|akhri|आखिरी)\b/i.test(m[1]))
    return cmd('delete_phrase', { phrase: m[1] }, heard, `deleted "${m[1]}"`);

  return null;
}
