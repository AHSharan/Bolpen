// Breaks and numbered points said in the middle of dictation, as Dragon and Word allow: no pause,
// no separate command. "light bends new para it also slows down" is two paragraphs, and
// "first point plants need light full stop second point they need water" is two numbered points.
// Only fixed phrases count, so a point never appears unless the student named one.

export type BreakPiece = { t: 'text'; text: string } | { t: 'break'; line: boolean } | { t: 'point'; n?: number };

// Said anywhere in a sentence.
const BREAKS = [
  'new paragraph', 'new para', 'new line', 'line break',
  'नया पैराग्राफ', 'नया पैरा', 'नया अनुच्छेद', 'नई लाइन', 'नयी लाइन', 'अगली लाइन',
  'नवीन परिच्छेद', 'नवा परिच्छेद', 'नवीन ओळ', 'नवी ओळ', 'पुढची ओळ',
  'નવો ફકરો', 'નવી લીટી', 'નવી લાઇન', 'નવી લાઈન',
  'కొత్త పేరా', 'కొత్త లైన్',
  'ಹೊಸ ಪ್ಯಾರಾಗ್ರಾಫ್', 'ಹೊಸ ಪ್ಯಾರಾ', 'ಹೊಸ ಪರಿಚ್ಛೇದ', 'ಹೊಸ ಸಾಲು', 'ಹೊಸ ಲೈನ್',
];
// Only at the very end: "the next line of the poem" and "the next paragraph explains" stay words.
const END_BREAKS = ['next line', 'next paragraph', 'next para', 'अगला पैराग्राफ', 'अगला पैरा'];
const LINE = /line|लाइन|ओळ|લીટી|લાઇન|લાઈન|లైన్|ಸಾಲು|ಲೈನ್/i;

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
  const out: BreakPiece[] = [];
  let from = 0;
  let found = false;
  for (const m of text.matchAll(MARKERS)) {
    const at = m.index ?? 0;
    const before = text.slice(from, at);
    const g = m.groups ?? {};
    if (g.end !== undefined && at + m[0].length < text.length) continue;
    if (g.pt !== undefined && !SENTENCE_END.test(before.trim())) continue;
    if (before.trim()) out.push({ t: 'text', text: before.trim() });
    // Groups 1-3 are brk, end and pt; 4 and 5 are the ordinal word and the number inside pt.
    if (g.pt !== undefined) out.push({ t: 'point', n: pointNumber(m[4], m[5]) });
    else out.push({ t: 'break', line: LINE.test(m[0]) });
    from = at + m[0].length;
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
