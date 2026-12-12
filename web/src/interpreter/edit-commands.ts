import { choiceNumber, referenceNumber } from './numbers';
import type { Action, CommandId } from './types';

// Editing anywhere in a text answer, in the words people use with Dragon, macOS Voice
// Control and Windows Voice Access: "move after X", "insert X before Y", "delete X",
// "delete the word before", "select X" then "delete that" / "replace that with Y",
// "correct X", "go to sentence 2". Only in text mode, and only as a whole utterance.
//
// A small grammar over words (a token cursor), not one large regular expression: each
// command is a verb, an optional target and its words, so phrasing can vary freely.

const LEADS = [
  'bolpen', 'please', 'can you', 'could you', 'would you', 'will you', 'okay', 'ok', 'now', 'and', 'so', 'then', 'just', 'kindly', 'i want to', 'i would like to', "i'd like to", "let's", 'go ahead and',
].map((p) => p.split(' '));
const TAILS = ['please', 'now', 'thanks', 'thank you', 'for me'].map((p) => p.split(' '));

/** Utterance words for editing commands: keeps the student's case, drops end-of-word punctuation and polite words. */
export function softKey(raw: string): string {
  let w = raw
    .normalize('NFC')
    .replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x0966))
    .replace(/[“”"]/g, '')
    .replace(/[,;:!?।.]+(?=\s|$)/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean);
  const lc = (k: number) => w[k]?.toLowerCase();
  for (let again = true; again; ) {
    again = false;
    for (const p of LEADS)
      if (p.length < w.length && p.every((x, k) => lc(k) === x)) {
        w = w.slice(p.length);
        again = true;
        break;
      }
  }
  for (let again = true; again; ) {
    again = false;
    for (const p of TAILS)
      if (p.length < w.length && p.every((x, k) => w[w.length - p.length + k]?.toLowerCase() === x)) {
        w = w.slice(0, w.length - p.length);
        again = true;
        break;
      }
  }
  return w.join(' ');
}

const DELETE = ['delete', 'remove', 'erase', 'cut', 'strike', 'get rid of', 'take out', 'cross out', 'rub out', 'strike out', 'wipe out'];
const MOVE = [
  'put the cursor', 'move the cursor', 'place the cursor', 'put cursor', 'move cursor', 'take the cursor', 'take me', 'go back', 'come back', 'go', 'move', 'jump', 'cursor', 'click', 'place me', 'bring me',
];
const INSERT = ['insert', 'add', 'write', 'put', 'type', 'enter'];
const SELECT = ['select', 'highlight'];
const CORRECT = ['correct', 'fix'];
const REPLACE = ['replace', 'change', 'swap', 'substitute', 'switch'];
const THAT = ['that', 'it', 'this', 'the selection', 'selection', 'the selected text', 'selected text', 'the selected word', 'what i selected'];
const WORD_PREFIX = ['the word', 'the words', 'the phrase', 'word', 'words', 'phrase'];
const BEFORE = ['in front of', 'before', 'ahead of', 'just before', 'right before'];
const AFTER = ['after', 'behind', 'just after', 'right after', 'following'];

class Words {
  i = 0;
  readonly lc: string[];
  constructor(public raw: string[]) {
    this.lc = raw.map((w) => w.toLowerCase());
  }
  get done() {
    return this.i >= this.raw.length;
  }
  /** Consumes the first of the options that matches here (multi-word options allowed). */
  eat(options: string[]): string | null {
    for (const o of options) {
      const parts = o.split(' ');
      if (parts.every((p, k) => this.lc[this.i + k] === p)) {
        this.i += parts.length;
        return o;
      }
    }
    return null;
  }
  /** Consumes the options only if nothing follows them. */
  eatAll(options: string[]): boolean {
    const save = this.i;
    if (this.eat(options) && this.done) return true;
    this.i = save;
    return false;
  }
  rest(from = this.i): string {
    return this.raw.slice(from).join(' ');
  }
  /** Finds the last place one of `options` occurs after the cursor, with words on both sides. */
  lastSplit(options: string[]): { at: number; len: number; word: string } | null {
    for (let k = this.raw.length - 1; k > this.i; k--) {
      for (const o of options) {
        const parts = o.split(' ');
        if (k + parts.length < this.raw.length && parts.every((p, j) => this.lc[k + j] === p)) return { at: k, len: parts.length, word: o };
      }
    }
    return null;
  }
  /** Finds the first place one of `options` occurs after the cursor, with words on both sides. */
  firstSplit(options: string[]): { at: number; len: number; word: string } | null {
    for (let k = this.i + 1; k < this.raw.length; k++) {
      for (const o of options) {
        const parts = o.split(' ');
        if (k + parts.length < this.raw.length && parts.every((p, j) => this.lc[k + j] === p)) return { at: k, len: parts.length, word: o };
      }
    }
    return null;
  }
}

const count = (s: string) => s.split(' ').filter(Boolean).length;
const stripWord = (s: string) => s.replace(/^(?:the words?|the phrase|words?|phrase)\s+/i, '');
const cmd = (id: CommandId, args: Record<string, string | number>, heard: string, what: string): Action => ({
  type: 'command',
  id,
  args,
  explanation: `Heard "${heard}" → ${what}`,
});

function sentenceNumber(s: string): number | null {
  const k = s.toLowerCase().replace(/^the\s+/, '');
  if (/^(?:last|last one|final)$/.test(k)) return -1;
  if (/^(?:first|first one)$/.test(k)) return 1;
  return referenceNumber(k);
}

/**
 * Several sentence numbers: "4 5 6", "4, 5 and 6", "4 to 6", "4-6", "for and five", "4567". Digits
 * as said stay one token ("4567"); number words become digits; ranges are spelled out. Null when
 * any word is not part of the list.
 */
export function sentenceList(s: string): string[] | null {
  const words = s.toLowerCase().replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x0966)).split(/[\s,]+/).filter((w) => w && w !== 'and' && w !== '&');
  const out: string[] = [];
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    const dash = /^(\d+)-(\d+)$/.exec(w);
    // "4 to 6": "to" between two numbers is a range here, not the number 2.
    const range = dash ? [dash[1], dash[2]] : out.length && /^(?:to|through|till|until)$/.test(w) && i + 1 < words.length ? [out[out.length - 1], words[i + 1]] : null;
    if (range) {
      const from = Number(range[0]);
      const to = /^\d+$/.test(range[1]) ? Number(range[1]) : referenceNumber(range[1]);
      if (!Number.isInteger(from) || to === null || to <= from || to - from > 20) return null;
      if (dash) out.push(String(from));
      for (let k = from + 1; k <= to; k++) out.push(String(k));
      if (!dash) i++;
      continue;
    }
    if (/^\d+$/.test(w)) out.push(w);
    else {
      const n = referenceNumber(w);
      if (n === null || n < 1) return null;
      out.push(String(n));
    }
  }
  return out.length ? out : null;
}

/** "the word before", "the previous 3 words", "the next word": a count and a side of the cursor. */
function nearWords(t: Words): { dir: 'before' | 'after'; n: number } | null {
  const save = t.i;
  t.eat(['the']);
  const dirFirst = t.eat(['previous', 'last', 'preceding', 'next', 'following']);
  let n = 1;
  const num = t.raw[t.i] !== undefined ? choiceNumber(t.lc[t.i]) : null;
  if (num !== null && num > 0 && num <= 10 && /^(?:words?)$/.test(t.lc[t.i + 1] ?? '')) {
    n = num;
    t.i++;
  }
  if (!t.eat(['words', 'word'])) {
    t.i = save;
    return null;
  }
  let dir: 'before' | 'after' | null = dirFirst ? (/next|following/.test(dirFirst) ? 'after' : 'before') : null;
  const side = t.eat(['before the cursor', 'after the cursor', 'before', 'after', 'behind the cursor', 'ahead', 'in front', 'to the left', 'to the right', 'before that', 'after that']);
  if (side) dir = /after|ahead|right/.test(side) ? 'after' : 'before';
  if (!dir || !t.done) {
    t.i = save;
    return null;
  }
  return { dir, n };
}

// Verbs that only ever start an editing command. Others ("add", "put", "remove", "go", "change")
// also start ordinary sentences, so a long utterance or one with spoken punctuation stays dictation.
const EXPLICIT = new Set(['insert', 'delete', 'erase', 'select', 'highlight', 'correct', 'replace', 'backspace', 'unselect', 'deselect', 'cursor']);
const SPOKEN_PUNCT = /\b(?:full stop|fullstop|comma|period|question mark|exclamation mark|semicolon|colon|new line|new paragraph)\b/i;

const EDIT_VERB = /^(?:replace|change|delete|remove|insert|move|select|correct)$/;
const REF_NOUN = /^(?:sentences?|lines?|words?|points?|paragraphs?)$/;
const SOUNDALIKE_NUMBER = /^(?:to|too|for|fore|on|won|ate)$/;

/**
 * An editing command Bolpen did not understand: it starts with an edit verb (after an optional
 * "paragraph") and names a sentence, line, word, point or paragraph by number ("change sentence 2",
 * "replace in sentence 3"). Such words are never written as the answer. "change is the only
 * constant" names nothing, so it is dictation.
 */
export function editAttempt(raw: string): boolean {
  const w = softKey(raw).toLowerCase().split(' ').filter(Boolean);
  let i = 0;
  if (w[0] === 'paragraph' || (w[0] === 'in' && w[1] === 'paragraph')) {
    i = w[0] === 'in' ? 2 : 1;
    if (w[i] && !EDIT_VERB.test(w[i]) && referenceNumber(w[i]) !== null) i++;
  }
  if (!EDIT_VERB.test(w[i] ?? '') || w.length > 12) return false;
  return w.some((x, k) => {
    if (k <= i || !REF_NOUN.test(x)) return false;
    const next = w[k + 1];
    // "in sentence" or "remove sentence" with the number still to come.
    if (next === undefined) return /^(?:sentences?|lines?|paragraphs?)$/.test(x) && (w[k - 1] === 'in' || k === i + 1);
    if (referenceNumber(next) === null) return false;
    // "the words to match" is not "word 2": a sound-alike counts only last, or before "and" or a number.
    const after = w[k + 2];
    return !SOUNDALIKE_NUMBER.test(next) || after === undefined || after === 'and' || referenceNumber(after) !== null;
  });
}

/**
 * The start of an edit command with its target still to come: "delete", "remove sentence",
 * "replace you in", "change blue with". Chrome sends the rest as the next result when the student
 * pauses, so Bolpen waits for it instead of writing these words. Ordinary sentences never match:
 * they do not start with an edit verb, or they go on past it ("change is the only constant").
 */
export function incompleteEdit(raw: string): boolean {
  const w = softKey(raw).toLowerCase().split(' ').filter(Boolean);
  const i = w[0] === 'paragraph' ? 1 : 0;
  if (!EDIT_VERB.test(w[i] ?? '') || w.length > 8) return false;
  const last = w[w.length - 1];
  // "replace you in" is short; "remove the lid and heat the beaker in" is a sentence paused in.
  // "remove sentence", "delete the sentence", "replace you in sentence"; never "move the pointer along the line".
  const n = w.length - i;
  const noun = /^(?:sentences?|lines?|paragraphs?)$/.test(last) && (n <= 3 || (w[w.length - 2] === 'in' && n <= 6));
  return n === 1 || noun || (/^(?:in|with)$/.test(last) && n <= 5);
}

/** Two results of one spoken command, read as one: "replace you in" + "sentence 2". */
export function joinEditParts(first: string, rest: string): string {
  return `${first.trim().replace(/[,.;:!?।]+$/, '')} ${rest.trim()}`.trim();
}

export function editCommand(raw: string): Action | null {
  const heard = raw.trim();
  const k = softKey(raw);
  const raws = k.split(' ').filter(Boolean);
  if (!raws.length || raws.length > 24) return null;
  // "put a comma after blue", "add a full stop before Then": punctuation placed by voice.
  const punct = /^(?:put|add|insert|type|place)\s+(?:a\s+|an\s+)?(comma|full stop|period|question mark|exclamation mark|colon|semicolon|hyphen)\s+(after|before|behind)\s+(?:the\s+word\s+)?(.+)$/i.exec(k);
  if (punct && count(punct[3]) <= 6) {
    const where = /before/i.test(punct[2]) ? 'before' : 'after';
    return cmd('insert', { text: punct[1].toLowerCase(), where, phrase: punct[3] }, heard, `put a ${punct[1].toLowerCase()} ${where} "${punct[3]}"`);
  }
  const explicit = EXPLICIT.has(raws[0].toLowerCase()) || /\bcursor\b/i.test(raws.slice(0, 3).join(' '));
  if (!explicit && (raws.length > 9 || SPOKEN_PUNCT.test(k))) return null;
  const t = new Words(raws);

  // ---------- delete / remove ----------
  if (t.eat(DELETE) || t.eat(['backspace', 'back space'])) {
    const verbAt = t.i;
    if (t.done) return raws[0].toLowerCase().startsWith('back') ? cmd('delete_near', { dir: 'before', n: 1 }, heard, 'deleted the word before the cursor') : null;
    if (t.eatAll(THAT)) return cmd('that_delete', {}, heard, 'deleted the selection, or the word before the cursor');
    // "delete last word", "delete the last sentence" are built-in commands, even when misheard ("lost").
    if (/^(?:the )?(?:last|lost|list|past|lust)\b(?!\s+\S+\s+words?$)/i.test(t.rest()) && !/\d|\b(?:two|three|four|five|six)\b/i.test(t.rest())) return null;
    const near = nearWords(t);
    if (near) return cmd('delete_near', near, heard, `deleted ${near.n === 1 ? 'the word' : `${near.n} words`} ${near.dir} the cursor`);
    t.i = verbAt;
    if (t.eat(['sentence numbers', 'sentence number', 'the sentences', 'sentences', 'the sentence', 'sentence'])) {
      const rest = t.rest();
      // Digits Chrome ran together ("4567", "47") are kept as said: the answer decides (see sentenceNumbers).
      const n = /^\d{2,}$/.test(rest) ? null : sentenceNumber(rest);
      if (n !== null) return cmd('delete_sentence_n', { n }, heard, `deleted sentence ${n === -1 ? 'last' : n}`);
      const list = sentenceList(rest);
      if (list) return cmd('delete_sentences', { list: list.join(' ') }, heard, `deleted sentences ${list.join(', ')}`);
      return null;
    }
    t.eat(WORD_PREFIX);
    const phrase = t.rest();
    // "delete last word", "delete the last sentence" are built-in commands, even when misheard ("lost").
    if (/^(?:the )?(?:last|lost|list|past|lust)\b/i.test(phrase) || !phrase || count(phrase) > 8) return null;
    return cmd('delete_phrase', { phrase }, heard, `deleted "${phrase}"`);
  }

  // ---------- the selection ("that") ----------
  if (t.eat(REPLACE)) {
    const verbAt = t.i;
    // replace that with Y
    if (t.eat(THAT) && t.eat(['with', 'to', 'into', 'by', 'for'])) {
      const text = t.rest();
      if (text) return cmd('that_replace', { text }, heard, `replaced the selection with "${text}"`);
    }
    t.i = verbAt;
    // replace X with Y (first "with/by/into", else the first "to")
    const split = t.firstSplit(['with', 'by', 'into', 'for']) ?? t.firstSplit(['to']);
    if (split) {
      const from = stripWord(t.raw.slice(t.i, split.at).join(' '));
      const to = t.rest(split.at + split.len);
      if (from && to && count(from) <= 6 && count(to) <= 8 && !THAT.includes(from.toLowerCase())) return cmd('replace', { from, to }, heard, `replaced "${from}" with "${to}"`);
    }
    return null;
  }
  if (t.eat(CORRECT)) {
    if (t.eatAll(THAT)) return cmd('that_correct', {}, heard, 'showing other guesses for the selection');
    t.eat(WORD_PREFIX);
    const phrase = t.rest();
    if (phrase && count(phrase) <= 6) return cmd('correct', { phrase }, heard, `showing other guesses for "${phrase}"`);
    return null;
  }
  if (t.eatAll(['unselect', 'deselect', 'cancel selection', 'clear selection', 'unselect that', 'select nothing', 'clear the selection', 'cancel the selection'])) return cmd('unselect', {}, heard, 'cleared the selection');

  // ---------- select ----------
  if (t.eat(SELECT)) {
    const verbAt = t.i;
    const near = nearWords(t);
    if (near) return cmd('select_near', near, heard, `selected ${near.n === 1 ? 'the word' : `${near.n} words`} ${near.dir} the cursor`);
    t.i = verbAt;
    if (t.eat(['sentence', 'the sentence'])) {
      const n = sentenceNumber(t.rest());
      if (n !== null) return cmd('select_sentence', { n }, heard, `selected sentence ${n === -1 ? 'last' : n}`);
      return null;
    }
    t.eat(WORD_PREFIX);
    const phrase = t.rest();
    if (phrase && count(phrase) <= 8 && !/^(?:all|everything)$/i.test(phrase)) return cmd('select', { phrase }, heard, `selected "${phrase}"`);
    return null;
  }

  // ---------- read a sentence ----------
  if (t.eat(['read out sentence', 'read sentence', 'read the sentence', 'read sentence number'])) {
    const n = sentenceNumber(t.rest());
    if (n !== null) return cmd('read_sentence', { n }, heard, `reading sentence ${n === -1 ? 'last' : n}`);
    return null;
  }

  // ---------- insert (before the cursor-move rules: "put X after Y" is an insert) ----------
  const insertVerb = t.eat(INSERT);
  if (insertVerb) {
    const split = t.lastSplit([...BEFORE, ...AFTER]);
    if (split) {
      const text = stripWord(t.raw.slice(t.i, split.at).join(' '));
      const phrase = stripWord(t.rest(split.at + split.len));
      const where = AFTER.includes(split.word) ? 'after' : 'before';
      if (text && phrase && count(phrase) <= 8 && !/^(?:the )?cursor$/i.test(text)) return cmd('insert', { text, where, phrase }, heard, `inserted "${text}" ${where} "${phrase}"`);
    }
    t.i = 0;
  }
  // "after Y insert X", "before Y add X"
  const lead = t.eat([...AFTER, ...BEFORE]);
  if (lead) {
    const split = t.firstSplit(INSERT);
    if (split) {
      const phrase = stripWord(t.raw.slice(t.i, split.at).join(' '));
      const text = t.rest(split.at + split.len);
      const where = AFTER.includes(lead) ? 'after' : 'before';
      if (text && phrase && count(phrase) <= 8) return cmd('insert', { text, where, phrase }, heard, `inserted "${text}" ${where} "${phrase}"`);
    }
    t.i = 0;
  }

  // ---------- moving the cursor ----------
  if (t.eat(MOVE)) {
    t.eat(['back']);
    t.eat(['to', 'at']);
    t.eat(['right', 'just']);
    const verbAt = t.i;
    // end / start of the answer
    t.eat(['the', 'my']);
    const edge = t.eat(['end', 'start', 'beginning', 'top', 'bottom']);
    if (edge) {
      const save = t.i;
      if (t.done || t.eatAll(['of the answer', 'of my answer', 'of the text', 'of it', 'of the page', 'of answer'])) {
        const where = edge === 'end' || edge === 'bottom' ? 'end' : 'start';
        return cmd('move', { where }, heard, where === 'end' ? 'cursor at the end of your answer' : 'cursor at the start of your answer');
      }
      t.i = save;
      // "end of sentence 2", "start of the last sentence"
      if (t.eat(['of'])) {
        t.eat(['the']);
        const sentenceEdge = edge === 'end' || edge === 'bottom' ? 'end' : 'start';
        if (t.eat(['last sentence', 'final sentence'])) return t.done ? cmd('move', { where: 'sentence', n: -1, edge: sentenceEdge }, heard, `cursor at the ${sentenceEdge} of the last sentence`) : null;
        if (t.eat(['first sentence'])) return t.done ? cmd('move', { where: 'sentence', n: 1, edge: sentenceEdge }, heard, `cursor at the ${sentenceEdge} of the first sentence`) : null;
        if (t.eat(['sentence', 'sentence number'])) {
          const n = sentenceNumber(t.rest());
          if (n !== null) return cmd('move', { where: 'sentence', n, edge: sentenceEdge }, heard, `cursor at the ${sentenceEdge} of sentence ${n === -1 ? 'last' : n}`);
        }
        if (t.eat(['this sentence', 'the sentence'])) return t.done ? cmd('move', { where: 'this_sentence', edge: sentenceEdge }, heard, `cursor at the ${sentenceEdge} of this sentence`) : null;
      }
      return null;
    }
    t.i = verbAt;
    t.eat(['the']);
    if (t.eat(['last sentence', 'final sentence', 'first sentence'])) {
      const first = t.lc[t.i - 2] === 'first';
      return t.done ? cmd('move', { where: 'sentence', n: first ? 1 : -1, edge: 'end' }, heard, `cursor in the ${first ? 'first' : 'last'} sentence`) : null;
    }
    if (t.eat(['sentence', 'sentence number'])) {
      const n = sentenceNumber(t.rest());
      if (n !== null) return cmd('move', { where: 'sentence', n, edge: 'end' }, heard, `cursor at the end of sentence ${n === -1 ? 'last' : n}`);
      return null;
    }
    t.i = verbAt;
    const side = t.eat([...BEFORE, ...AFTER]);
    if (side) {
      t.eat(WORD_PREFIX);
      const phrase = t.rest();
      if (phrase && count(phrase) <= 8) {
        const where = AFTER.includes(side) ? 'after' : 'before';
        return cmd('move', { where, phrase }, heard, `cursor ${where} "${phrase}"`);
      }
    }
    return null;
  }

  // ---------- Hindi ----------
  // "X ke baad jao" / "X के बाद जाओ"
  let m = /^(.+?) (?:ke baad|के बाद) (?:jao|जाओ|chalo|चलो)$/i.exec(k);
  if (m && count(m[1]) <= 8) return cmd('move', { where: 'after', phrase: m[1] }, heard, `cursor after "${m[1]}"`);
  // "X ke baad Y likho" / "X के बाद Y लिखो", "X से पहले Y लिखो"
  m = /^(.+?) (ke baad|के बाद|se pehle|से पहले) (.+?) (?:likho|लिखो|jodo|जोड़ो|जोडो|daalo|डालो)$/i.exec(k);
  if (m && count(m[1]) <= 8) {
    const where = /baad|बाद/.test(m[2]) ? 'after' : 'before';
    return cmd('insert', { text: m[3], where, phrase: m[1] }, heard, `inserted "${m[3]}" ${where} "${m[1]}"`);
  }
  m = /^(.+?) (?:hatao|हटाओ|mitao|मिटाओ|nikalo|निकालो)$/i.exec(k);
  if (m && count(m[1]) <= 6 && !/^(?:aakhri|akhri|आखिरी)\b/i.test(m[1])) return cmd('delete_phrase', { phrase: m[1] }, heard, `deleted "${m[1]}"`);

  return null;
}
