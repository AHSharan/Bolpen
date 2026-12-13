import { INDIC } from '@shared/langs';
import { soundsLike } from './phonetic';

// Breaks and numbered points said in the middle of dictation, as Dragon and Word allow: no pause,
// no separate command. "light bends new para it also slows down" is two paragraphs, and
// "first point plants need light full stop second point they need water" is two numbered points.
// Only fixed phrases count, so a point never appears unless the student named one.

export type BreakPiece = { t: 'text'; text: string } | { t: 'break'; line: boolean } | { t: 'point'; n?: number };

// Said anywhere in a sentence.
const BREAKS = [
  'new paragraph', 'new para', 'new line', 'line break',
  'नया पैराग्राफ', 'नया पैरा', 'नया अनुच्छेद', 'नई लाइन', 'नयी लाइन', 'अगली लाइन', 'अगला लाइन',
  // Hindi with the English word, as Chrome often writes it.
  'नई line', 'नयी line', 'नया line', 'अगली line', 'अगला line', 'नया para', 'नया paragraph', 'अगला para', 'अगला paragraph',
  'nayi line', 'nai line', 'agli line', 'agla line', 'naya para', 'naya paragraph',
  'नवीन परिच्छेद', 'नवा परिच्छेद', 'नवीन ओळ', 'नवी ओळ', 'पुढची ओळ',
  'નવો ફકરો', 'નવી લીટી', 'નવી લાઇન', 'નવી લાઈન',
  'కొత్త పేరా', 'కొత్త లైన్',
  'ಹೊಸ ಪ್ಯಾರಾಗ್ರಾಫ್', 'ಹೊಸ ಪ್ಯಾರಾ', 'ಹೊಸ ಪರಿಚ್ಛೇದ', 'ಹೊಸ ಸಾಲು', 'ಹೊಸ ಲೈನ್',
];
// Only where they cannot be part of the sentence: "the next line of the poem", "the next step is
// to heat it" and "the next paragraph explains" stay words, but "next line plants need water" and
// "it dissolves next step we heat it" start a line. A step is a line of a written answer, as a
// step is a line of maths working. In an Indian script, only at the very start or the very end.
const END_BREAKS = ['next line', 'next paragraph', 'next para', 'next step', 'अगला पैराग्राफ', 'अगला पैरा', 'अगला स्टेप'];
const LINE = /line|step|लाइन|स्टेप|ओळ|લીટી|લાઇન|લાઈન|లైన్|ಸಾಲು|ಲೈನ್/i;
// The word before that makes them part of the sentence ("the", "this", "of", "poem's", "की"), and the
// word after ("is", "of", "will", "है", "में").
const OWNED = /(?:^|\s)(?:the|a|an|this|that|these|those|my|your|our|his|her|their|its|each|every|any|no|which|what|whose|of|for|to|in|on|at|from|by|with|into|as|\S+['’]s|का|की|के|यह|वह|इस|उस|ये|वो)$/iu;
const GOES_ON = /^(?:is|was|are|were|will|would|should|could|can|may|might|must|has|had|have|of|in|on|at|to|for|from|with|after|before|here|there|and|or|says|said|reads|shows|explains|involves|comes|follows|starts|begins|है|हैं|था|थी|में|पर|को|से|का|की|के)(?![\p{L}\p{M}])/iu;

// The English break words as Chrome writes them in an Indian script ("न्यू लाइन", "નેક્સ્ટ લાઇન",
// "ನ್ಯೂ ಲೈನ್"), found by sound so that every spelling counts. "para" is left out: it sounds like
// the Hindi "पर" (on).
const SAID_BREAKS = [
  { first: 'new', second: 'line', anywhere: true },
  { first: 'new', second: 'paragraph', anywhere: true },
  { first: 'next', second: 'line', anywhere: false },
  { first: 'next', second: 'paragraph', anywhere: false },
  { first: 'next', second: 'step', anywhere: false },
];

interface Marker {
  at: number;
  len: number;
  /** brk: anywhere; end: only where it cannot be part of the sentence; pt: a numbered point. */
  kind: 'brk' | 'end' | 'pt';
  line: boolean;
  word?: string;
  num?: string;
}

/** Is "next line" or "next step" here a break, not words of the sentence? */
function standsAlone(text: string, m: Marker, from: number): boolean {
  const before = text.slice(0, m.at).trim();
  const after = text.slice(m.at + m.len).trim();
  if (OWNED.test(before) || GOES_ON.test(after)) return false;
  // In an Indian script the words around are not checked as closely: only at the start or the end.
  return !INDIC.test(text.slice(m.at, m.at + m.len)) || !text.slice(from, m.at).trim() || !after;
}

/** English break words written in an Indian script, two words each. */
function scriptBreaks(text: string): Marker[] {
  const words = [...text.matchAll(/\S+/g)];
  const out: Marker[] = [];
  for (let i = 0; i + 1 < words.length; i++) {
    const [a, b] = [words[i], words[i + 1]];
    if (!INDIC.test(a[0]) || !INDIC.test(b[0])) continue;
    const hit = SAID_BREAKS.find((s) => soundsLike(a[0], s.first) && soundsLike(b[0], s.second));
    if (!hit) continue;
    out.push({ at: a.index, len: b.index + b[0].length - a.index, kind: hit.anywhere ? 'brk' : 'end', line: hit.second !== 'paragraph' });
    i++;
  }
  return out;
}

const ORDINAL: Record<string, number> = {
  first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9, tenth: 10,
  पहला: 1, दूसरा: 2, तीसरा: 3, चौथा: 4, पांचवां: 5, पाँचवाँ: 5, पहिला: 1, दुसरा: 2, तिसरा: 3, पाचवा: 5,
  પહેલો: 1, બીજો: 2, ત્રીજો: 3, ચોથો: 4, પાંચમો: 5,
  ಮೊದಲನೇ: 1, ಎರಡನೇ: 2, ಮೂರನೇ: 3, ನಾಲ್ಕನೇ: 4, ಐದನೇ: 5,
};
const CARDINAL: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  एक: 1, दो: 2, दोन: 2, तीन: 3, चार: 4, पांच: 5, पाँच: 5, पाच: 5, બે: 2, ત્રણ: 3, પાંચ: 5,
  ಒಂದು: 1, ಎರಡು: 2, ಮೂರು: 3, ನಾಲ್ಕು: 4, ಐದು: 5,
};
const NEXT = new Set(['next', 'another', 'last', 'अगला', 'आखिरी', 'पुढचा', 'शेवटचा', 'પછીનો', 'આગળનો', 'છેલ્લો', 'ಮುಂದಿನ', 'ಕೊನೆಯ']);

// "first point", "point 2", "next point"; Hindi पॉइंट / बिंदु, Marathi मुद्दा, Gujarati મુદ્દો, Kannada ಅಂಶ.
const ORD_WORDS = [...Object.keys(ORDINAL), ...NEXT].join('|');
const NUM_WORDS = `\\d{1,2}|${Object.keys(CARDINAL).join('|')}`;
const POINT_NOUN = 'point|पॉइंट|प्वाइंट|पॉइंट|बिंदु|मुद्दा|મુદ્દો|ಅಂಶ';
const POINT = `(?:(${ORD_WORDS})\\s+(?:${POINT_NOUN})|(?:${POINT_NOUN})\\s+(?:number\\s+|no\\.?\\s+|नंबर\\s+|क्रमांक\\s+|નંબર\\s+|ಸಂಖ್ಯೆ\\s+|ನಂಬರ್\\s+)?(${NUM_WORDS}))`;

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s+');
// Words in Indian scripts have no \b, so edges are "not a letter, mark or digit" on both sides.
const EDGE_L = '(?<![\\p{L}\\p{M}\\p{N}])';
const EDGE_R = '(?![\\p{L}\\p{M}\\p{N}])';
const MARKERS = new RegExp(`${EDGE_L}(?:(?<brk>${BREAKS.map(esc).join('|')})|(?<end>${END_BREAKS.map(esc).join('|')})|(?<pt>${POINT}))${EDGE_R}`, 'giu');
// A numbered point starts only where a sentence could start: at the start, after a break, or after a full stop.
const SENTENCE_END = /(?:^|full stop|period|question mark|exclamation mark|पूर्ण\s*विराम|फुल स्टॉप|प्रश्नवाचक चिन्ह|प्रश्नचिन्ह|પૂર્ણવિરામ|ફુલ સ્ટોપ|ఫుల్ స్టాప్|ಪೂರ್ಣ\s*ವಿರಾಮ|ಫುಲ್ ಸ್ಟಾಪ್|[।.?!])\s*$/iu;

function pointNumber(word: string | undefined, num: string | undefined): number | undefined {
  if (word) return NEXT.has(word.toLowerCase()) ? undefined : ORDINAL[word.toLowerCase()];
  if (num) return /^\d+$/.test(num) ? Number(num) : CARDINAL[num.toLowerCase()];
  return undefined;
}

/** The text cut at every break and numbered point, or null when there is neither. */
export function splitBreaks(raw: string): BreakPiece[] | null {
  const text = raw.trim();
  const markers: Marker[] = [...text.matchAll(MARKERS)].map((m) => {
    const g = m.groups ?? {};
    const kind = g.pt !== undefined ? 'pt' : g.end !== undefined ? 'end' : 'brk';
    // Groups 1-3 are brk, end and pt; 4 and 5 are the ordinal word and the number inside pt.
    return { at: m.index ?? 0, len: m[0].length, kind, line: LINE.test(m[0]), word: m[4], num: m[5] };
  });
  markers.push(...scriptBreaks(text));
  markers.sort((a, b) => a.at - b.at);
  const out: BreakPiece[] = [];
  let from = 0;
  let found = false;
  for (const m of markers) {
    // Inside words already taken as a break.
    if (m.at < from) continue;
    const before = text.slice(from, m.at);
    if (m.kind === 'end' && !standsAlone(text, m, from)) continue;
    if (m.kind === 'pt' && !SENTENCE_END.test(before.trim())) continue;
    if (before.trim()) out.push({ t: 'text', text: before.trim() });
    if (m.kind === 'pt') out.push({ t: 'point', n: pointNumber(m.word, m.num) });
    else out.push({ t: 'break', line: m.line });
    from = m.at + m.len;
    found = true;
  }
  if (!found) return null;
  const rest = text.slice(from).trim();
  if (rest) out.push({ t: 'text', text: rest });
  return out;
}

/** Does this utterance begin with a numbered point ("second point …", "पॉइंट 2 …")? */
export function startsWithPoint(raw: string): boolean {
  const pieces = splitBreaks(raw);
  return !!pieces && pieces[0].t === 'point';
}
