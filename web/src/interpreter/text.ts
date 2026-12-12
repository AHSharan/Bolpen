import type { Lang } from '@shared/paper';
import { INDIC, LANGS } from '@shared/langs';
import { chemistryInText, splitMaths } from './math/mixed';

// Text formatter: spoken punctuation to symbols, capitals after a sentence end,
// no double punctuation. It never changes, adds or removes a content word.

interface Punct {
  words: string[];
  mark: string;
  kind: 'attach' | 'open' | 'close' | 'join';
}

const PUNCT: Punct[] = [
  { words: ['full stop'], mark: '.', kind: 'attach' },
  { words: ['fullstop'], mark: '.', kind: 'attach' },
  { words: ['period'], mark: '.', kind: 'attach' },
  { words: ['comma'], mark: ',', kind: 'attach' },
  { words: ['question mark'], mark: '?', kind: 'attach' },
  { words: ['exclamation mark'], mark: '!', kind: 'attach' },
  { words: ['exclamation point'], mark: '!', kind: 'attach' },
  { words: ['colon'], mark: ':', kind: 'attach' },
  { words: ['semicolon'], mark: ';', kind: 'attach' },
  { words: ['semi colon'], mark: ';', kind: 'attach' },
  { words: ['open bracket'], mark: '(', kind: 'open' },
  { words: ['bracket open'], mark: '(', kind: 'open' },
  { words: ['close bracket'], mark: ')', kind: 'close' },
  { words: ['bracket close'], mark: ')', kind: 'close' },
  { words: ['hyphen'], mark: '-', kind: 'join' },
  { words: ['dash'], mark: ' –', kind: 'attach' },
  // Quotes, in any of the usual ways of saying them, anywhere in a sentence.
  { words: ['open quote', 'open quotes', 'start quote', 'start quotes', 'begin quote', 'begin quotes', 'quote start', 'start of quote', 'open inverted commas', 'open inverted comma', 'start inverted commas', 'inverted commas open', 'open double quote'], mark: '“', kind: 'open' },
  { words: ['quote'], mark: '“', kind: 'open' },
  { words: ['unquote', 'end quote', 'end quotes', 'close quote', 'close quotes', 'stop quote', 'finish quote', 'quote end', 'end of quote', 'close inverted commas', 'close inverted comma', 'end inverted commas', 'inverted commas close', 'close double quote'], mark: '”', kind: 'close' },
  // Hindi and Marathi (Devanagari). "Full stop" writes the language's own mark: । in Hindi, . in Marathi.
  { words: ['poorn viram', 'purn viram', 'poorna viram', 'पूर्ण विराम', 'पूर्णविराम', 'फुल स्टॉप', 'फुलस्टॉप', 'फ़ुल स्टॉप'], mark: '।', kind: 'attach' },
  { words: ['alpviram', 'alp viram', 'alpa viram', 'अल्पविराम', 'अल्प विराम', 'स्वल्पविराम', 'स्वल्प विराम', 'कॉमा', 'कोमा'], mark: ',', kind: 'attach' },
  { words: ['prashnavachak chinh', 'prashn vachak chinh', 'प्रश्नवाचक चिह्न', 'प्रश्नवाचक चिन्ह', 'प्रश्नचिन्ह', 'प्रश्न चिन्ह', 'क्वेश्चन मार्क'], mark: '?', kind: 'attach' },
  { words: ['उद्गारवाचक चिन्ह', 'उद्गारचिन्ह', 'उद्गार चिन्ह'], mark: '!', kind: 'attach' },
  { words: ['अपूर्णविराम', 'अपूर्ण विराम'], mark: ':', kind: 'attach' },
  // Telugu: the Telugu words, and the English ones as Chrome writes them in Telugu script.
  { words: ['ఫుల్ స్టాప్', 'ఫుల్స్టాప్', 'పూర్ణ విరామం', 'పూర్ణవిరామం', 'పుల్ స్టాప్'], mark: '.', kind: 'attach' },
  { words: ['కామా', 'కామ', 'అల్ప విరామం', 'అల్పవిరామం'], mark: ',', kind: 'attach' },
  { words: ['క్వశ్చన్ మార్క్', 'క్వశ్చన్ మార్కు', 'క్వెశ్చన్ మార్క్', 'ప్రశ్నార్థకం', 'ప్రశ్నార్థక చిహ్నం'], mark: '?', kind: 'attach' },
  { words: ['ఆశ్చర్యార్థకం', 'ఆశ్చర్యార్థక చిహ్నం'], mark: '!', kind: 'attach' },
  // Gujarati: the Gujarati words, and the English ones as Chrome writes them in Gujarati script.
  // Awaiting a native speaker's check, as are the Gujarati words in hinglish.ts and commands.ts.
  { words: ['પૂર્ણવિરામ', 'પૂર્ણ વિરામ', 'ફુલ સ્ટોપ', 'ફુલસ્ટોપ', 'ફૂલ સ્ટોપ', 'ફુલ સ્ટૉપ', 'ફૂલ સ્ટૉપ'], mark: '.', kind: 'attach' },
  { words: ['અલ્પવિરામ', 'અલ્પ વિરામ', 'કોમા', 'કૉમા'], mark: ',', kind: 'attach' },
  { words: ['પ્રશ્નાર્થ ચિહ્ન', 'પ્રશ્નાર્થચિહ્ન', 'પ્રશ્નાર્થ ચિન્હ', 'પ્રશ્નાર્થચિન્હ', 'ક્વેશ્ચન માર્ક', 'ક્વેસ્ચન માર્ક'], mark: '?', kind: 'attach' },
  { words: ['ઉદ્ગાર ચિહ્ન', 'ઉદ્ગારચિહ્ન', 'ઉદ્ગાર ચિન્હ', 'ઉદ્ગારચિન્હ', 'આશ્ચર્યચિહ્ન', 'આશ્ચર્ય ચિહ્ન'], mark: '!', kind: 'attach' },
  { words: ['અર્ધવિરામ', 'અર્ધ વિરામ'], mark: ';', kind: 'attach' },
  { words: ['ગુરુવિરામ', 'ગુરુ વિરામ'], mark: ':', kind: 'attach' },
  // Kannada: the Kannada words, and the English ones as Chrome writes them in Kannada script.
  // Awaiting a native speaker's check, as are the words in kannada.ts.
  { words: ['ಪೂರ್ಣ ವಿರಾಮ', 'ಪೂರ್ಣವಿರಾಮ', 'ಫುಲ್ ಸ್ಟಾಪ್', 'ಫುಲ್‌ಸ್ಟಾಪ್', 'ಫುಲ್ಸ್ಟಾಪ್'], mark: '.', kind: 'attach' },
  { words: ['ಅಲ್ಪ ವಿರಾಮ', 'ಅಲ್ಪವಿರಾಮ', 'ಕಾಮಾ'], mark: ',', kind: 'attach' },
  { words: ['ಪ್ರಶ್ನಾರ್ಥಕ ಚಿಹ್ನೆ', 'ಪ್ರಶ್ನಾರ್ಥಕಚಿಹ್ನೆ', 'ಪ್ರಶ್ನಾರ್ಥಕ ಚಿನ್ಹೆ', 'ಕ್ವೆಶ್ಚನ್ ಮಾರ್ಕ್', 'ಕ್ವಶ್ಚನ್ ಮಾರ್ಕ್'], mark: '?', kind: 'attach' },
  { words: ['ಆಶ್ಚರ್ಯಸೂಚಕ ಚಿಹ್ನೆ', 'ಆಶ್ಚರ್ಯ ಚಿಹ್ನೆ', 'ಆಶ್ಚರ್ಯಸೂಚಕ ಚಿನ್ಹೆ'], mark: '!', kind: 'attach' },
];

// Longest phrases first so "question mark" wins over anything shorter.
const PHRASES = PUNCT.flatMap((p) => p.words.map((w) => ({ toks: w.split(' '), p }))).sort((a, b) => b.toks.length - a.toks.length);

const TERMINAL = /[.?!।]$/;
const ANY_MARK = /[.,?!।:;]$/;

export interface Formatted {
  text: string;
  endsSentence: boolean;
}

export interface FormatOptions {
  /** True at the start of the answer or after a sentence end. */
  capitalizeFirst: boolean;
  /** Words whose capitals must be kept (proper nouns from the paper's vocab). */
  keepCase?: string[];
  /** The text came from the middle of an utterance ("replace that with Earth"), so its capitals are real. */
  keepFirstCase?: boolean;
  /** Write science as science: "lambda to the power 4" -> λ⁴, "I is proportional to …" -> I ∝ …, CO2 -> CO₂. */
  science?: boolean;
}

/** Maths pieces are held as placeholders while punctuation and capitals are fixed, so λ never becomes Λ. */
const HOLD = (k: number) => `\uE000${k}\uE000`;

export function formatSpoken(raw: string, lang: Lang, opts: FormatOptions): Formatted {
  let words = joinSpelled(raw.normalize('NFC').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean));
  const held: string[] = [];
  if (opts.science) {
    words = chemistryInText(words);
    if (lang === 'en' || !INDIC.test(raw)) {
      words = splitMaths(words.join(' '), 'text').flatMap((p) => {
        if (p.t === 'text') return p.text.split(' ');
        held.push(p.unicode);
        return [HOLD(held.length - 1)];
      });
    }
  }
  const out: string[] = [];
  let pendingOpen = ''; // an opening bracket or quote waiting for the next word
  let joinNext = false;

  for (let i = 0; i < words.length; i++) {
    // "literally full stop" writes the words themselves.
    if (words[i].toLowerCase() === 'literally') {
      const m = matchPunct(words, i + 1);
      if (m) {
        for (let k = 0; k < m.len; k++) pushWord(words[i + 1 + k]);
        i += m.len;
        continue;
      }
    }
    const m = matchPunct(words, i);
    if (m) {
      applyPunct(m.p);
      i += m.len - 1;
      continue;
    }
    pushWord(words[i]);
  }
  if (pendingOpen) out.push(pendingOpen);

  function pushWord(w: string) {
    if (joinNext && out.length) {
      out[out.length - 1] += pendingOpen + w;
      joinNext = false;
    } else {
      out.push(pendingOpen + w);
    }
    pendingOpen = '';
  }

  function applyPunct(p0: Punct) {
    // "Full stop" said in Devanagari writes । in Hindi but . in Marathi.
    const p = p0.mark === '।' && LANGS[lang].fullStop !== '।' ? { ...p0, mark: LANGS[lang].fullStop } : p0;
    if (p.kind === 'open') {
      pendingOpen += p.mark;
      return;
    }
    if (p.kind === 'join') {
      // "well hyphen known" -> "well-known"
      if (out.length) {
        out[out.length - 1] += '-';
        joinNext = true;
      }
      return;
    }
    if (!out.length) return; // punctuation with nothing before it is dropped
    const last = out[out.length - 1];
    if (p.kind === 'close') {
      out[out.length - 1] = last + p.mark;
      return;
    }
    // Avoid double punctuation when Chrome already inserted some.
    if (last.endsWith(p.mark)) return;
    out[out.length - 1] = ANY_MARK.test(last) ? last.slice(0, -1) + p.mark : last + p.mark;
  }

  let text = out.join(' ').replace(/\s+([,.?!।:;”)])/g, '$1');
  if (lang === 'en' || !INDIC.test(text)) text = fixCase(text, opts);
  if (held.length) text = text.replace(/\uE000(\d+)\uE000/g, (_, k) => held[Number(k)]);
  return { text, endsSentence: TERMINAL.test(text.replace(/[”)]+$/, '')) };
}

/**
 * A word spelled out letter by letter is written as the word: "r a y s" → "rays", "D N A" → "DNA".
 * Three letters or more in a row, or two that cannot be words on their own ("a" and "I" can).
 * Letters said in capitals stay capitals (an abbreviation, or a triangle ABC).
 */
export function joinSpelled(words: string[]): string[] {
  const out: string[] = [];
  const letter = (w: string) => /^[A-Za-z]$/.test(w.replace(/[.,?!;:]$/, ''));
  for (let i = 0; i < words.length; ) {
    let j = i;
    while (j < words.length && letter(words[j]) && (j === i || !/[.,?!;:]$/.test(words[j - 1]))) j++;
    const run = words.slice(i, j);
    const bare = run.map((w) => w.replace(/[.,?!;:]$/, ''));
    const upper = bare.every((l) => l === l.toUpperCase());
    const wordLike = bare.some((l) => (upper ? l === 'I' : /^[ai]$/i.test(l)));
    if (run.length >= 3 || (run.length === 2 && !wordLike)) {
      const tail = run[run.length - 1].match(/[.,?!;:]$/)?.[0] ?? '';
      out.push((upper ? bare.join('') : bare.join('').toLowerCase()) + tail);
      i = j;
    } else {
      out.push(words[i]);
      i++;
    }
  }
  return out;
}

function matchPunct(words: string[], i: number): { p: Punct; len: number } | null {
  for (const { toks, p } of PHRASES) {
    if (i + toks.length > words.length) continue;
    let ok = true;
    for (let k = 0; k < toks.length; k++) {
      if (words[i + k].toLowerCase().replace(/[‌‍]/g, '').replace(/[.,?!]$/, '') !== toks[k]) {
        ok = false;
        break;
      }
    }
    if (ok) return { p, len: toks.length };
  }
  return null;
}

/** Capitals: first letter when asked, after . ? !, and "I". Chrome's own capital on a continuing result is undone. */
function fixCase(text: string, opts: FormatOptions): string {
  // Proper nouns in the paper's vocab ("Rayleigh") keep the paper's capitals.
  const proper = new Map(
    (opts.keepCase ?? [])
      .flatMap((w) => w.split(/\s+/))
      .filter((w) => /^\p{Lu}/u.test(w))
      .map((w) => [w.toLowerCase(), w] as const),
  );
  const keep = new Set((opts.keepCase ?? []).map((w) => w.toLowerCase()));
  const parts = text.split(' ');
  let capNext = opts.capitalizeFirst;
  return parts
    .map((w, idx) => {
      let word = w;
      const core = word.replace(/^[“(]+/, '');
      const prefix = word.slice(0, word.length - core.length);
      const bare = core.replace(/[,.?!;:”)]+$/, '');
      const properForm = proper.get(bare.toLowerCase());
      if (properForm) word = prefix + properForm + core.slice(bare.length);
      else if (/^i([,.?!;:’']|$)/.test(core)) word = prefix + 'I' + core.slice(1);
      else if (capNext) word = prefix + core.charAt(0).toUpperCase() + core.slice(1);
      else if (idx === 0 && !opts.keepFirstCase && /^[A-Z][a-z]+[,.?!;:]?$/.test(core) && !keep.has(core.replace(/[,.?!;:]$/, '').toLowerCase())) {
        // Chrome capitalises the first word of each result; inside a sentence it should be lower case.
        word = prefix + core.charAt(0).toLowerCase() + core.slice(1);
      }
      capNext = /[.?!]["”)]*$/.test(w);
      return word;
    })
    .join(' ');
}

/** Letters for spelling: "P H O T O", "P for Pune", "bee", "double L". */
export const LETTER_NAMES: Record<string, string> = {
  ay: 'a', bee: 'b', be: 'b', see: 'c', sea: 'c', cee: 'c', dee: 'd', ee: 'e', eff: 'f', ef: 'f', gee: 'g', ji: 'g', aitch: 'h', edge: 'h', eye: 'i',
  jay: 'j', kay: 'k', el: 'l', ell: 'l', em: 'm', en: 'n', oh: 'o', pee: 'p', pea: 'p', queue: 'q', cue: 'q', are: 'r', ar: 'r', ess: 's', es: 's',
  tee: 't', tea: 't', you: 'u', vee: 'v', ex: 'x', why: 'y', zed: 'z', zee: 'z',
};

export function lettersFromSpeech(raw: string): string {
  const t = raw.toLowerCase().replace(/[.,?!]/g, ' ').split(/\s+/).filter(Boolean);
  let out = '';
  for (let i = 0; i < t.length; i++) {
    const w = t[i];
    if (w === 'for' || w === 'as' || w === 'like') {
      i++; // "P for Pune": skip the example word
      continue;
    }
    if (w === 'capital' || w === 'small' || w === 'letter') continue;
    if (w === 'double' && t[i + 1] === 'you') {
      out += 'w';
      i++;
      continue;
    }
    if (w === 'double' && t[i + 1]) {
      const l = LETTER_NAMES[t[i + 1]] ?? (t[i + 1].length === 1 ? t[i + 1] : '');
      out += l + l;
      i++;
      continue;
    }
    if (w === 'space') out += ' ';
    else if (w === 'hyphen' || w === 'dash') out += '-';
    else if (w.length === 1) out += w;
    else if (LETTER_NAMES[w]) out += LETTER_NAMES[w];
    else out += w; // Chrome sometimes joins spoken letters into a word ("photo")
  }
  return out;
}

/** Words in a question Chrome may not know: names inside a sentence and long words ("Rayleigh's"). */
export function rareWords(text: string): string[] {
  const words = text.match(/[A-Za-z][A-Za-z'’-]+/g) ?? [];
  return words.filter((w, i) => (i > 0 && /^[A-Z][a-z]/.test(w) && !/[.?!]\s*$/.test(text.slice(0, text.indexOf(w)))) || w.length >= 9).map((w) => w.replace(/['’]s$/, ''));
}
