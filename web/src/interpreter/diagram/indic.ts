import { devKey, indicTokens, LETTER_NAMES, NUMBER_WORDS, splitSuffixes } from '../devanagari';
import type { Dir } from './ops';

// Drawing commands said in Hindi or Marathi, read back as the English drawing grammar. Hindi and
// Marathi put the place word after its noun ("C3 पर" is "at C3", "सेल के दाईं ओर" is "to the right
// of the cell", Marathi joins it on: "सेलच्या उजवीकडे") and the verb last ("सबको सीरीज़ में जोड़ो"
// is "connect them in series"). Each word is looked up, then those words move to where English has
// them. Words it does not know (a label's text) stay as said.

type Post = 'at' | 'from' | 'to' | 'of' | 'in' | 'obj';
type Item =
  /** `src` is the word as said: a label keeps it. */
  | { t: 'word'; en: string; src?: string; noun?: boolean; letter?: boolean; num?: boolean; unit?: boolean }
  | { t: 'post'; p: Post; above?: boolean }
  | { t: 'dir'; d: Dir }
  | { t: 'across' }
  | { t: 'verb'; en: string }
  /** A place already in English order: "to the right of the cell". */
  | { t: 'phrase'; en: string };

const word = (en: string): Item => ({ t: 'word', en });
const noun = (en: string): Item => ({ t: 'word', en, noun: true });
const unit = (en: string): Item => ({ t: 'word', en, unit: true });
const post = (p: Post): Item => ({ t: 'post', p });
const dir = (d: Dir): Item => ({ t: 'dir', d });
const verb = (en: string): Item => ({ t: 'verb', en });
const DROP = verb('');

// Spellings separated by spaces; the words of one phrase joined by "_".
const GROUPS: [string, Item | Item[]][] = [
  // parts of a circuit and other symbols
  ['सेल', noun('cell')],
  ['बैटरी बॅटरी', noun('battery')],
  ['रेज़िस्टर रेजिस्टर रेझिस्टर रजिस्टर रेसिस्टर प्रतिरोध प्रतिरोधक रोधक', noun('resistor')],
  ['बल्ब', noun('bulb')],
  ['एमीटर अमीटर अमिटर एमिटर एममीटर ॲमीटर अ‍ॅमीटर अॅमीटर', noun('ammeter')],
  ['वोल्टमीटर वोल्टमिटर व्होल्टमीटर व्होल्टमिटर वॉल्टमीटर', noun('voltmeter')],
  ['स्विच स्वीच', noun('switch')],
  ['कुंजी प्लग_कुंजी', noun('key')],
  ['रिओस्टेट धारा_नियंत्रक', noun('rheostat')],
  ['डायोड', noun('diode')],
  ['फ्यूज़ फ्यूज', noun('fuse')],
  ['गैल्वेनोमीटर गॅल्व्हानोमीटर', noun('galvanometer')],
  ['लेंस भिंग', noun('lens')],
  ['उत्तल_लेंस बहिर्गोल_भिंग', [noun('convex'), noun('lens')]],
  ['अवतल_लेंस अंतर्गोल_भिंग', [noun('concave'), noun('lens')]],
  ['दर्पण आरसा मिरर', noun('mirror')],
  ['प्रिज़्म प्रिझम', noun('prism')],
  ['तार वायर', noun('wire')],
  // shapes
  ['बिंदु बिंदू पॉइंट पॉईंट', noun('point')],
  ['रेखा रेषा लाइन लाईन रेखाखंड', noun('line')],
  ['तीर बाण एरो ऐरो', noun('arrow')],
  ['किरण', noun('ray')],
  ['वृत्त वर्तुळ सर्कल', noun('circle')],
  ['अर्धवृत्त अर्धवर्तुळ', noun('semicircle')],
  ['त्रिभुज त्रिकोण ट्रायंगल', noun('triangle')],
  ['आयत रेक्टेंगल', noun('rectangle')],
  ['वर्ग चौरस', noun('square')],
  ['कोण एंगल', noun('angle')],
  ['अक्ष', noun('axes')],
  ['ग्रिड', noun('grid')],
  // measures
  ['केंद्र केन्द्र सेंटर', word('centre')],
  ['त्रिज्या रेडियस', word('radius')],
  ['व्यास डायमीटर', word('diameter')],
  ['भुजा बाजू साइड', word('side')],
  ['भुजाएं भुजाएँ', word('sides')],
  ['लंबाई', word('length')],
  ['चौड़ाई', word('width')],
  ['ऊंचाई ऊँचाई', word('height')],
  ['डिग्री अंश', word('degrees')],
  ['सेमी सेंमी सेंटीमीटर', unit('cm')],
  ['खाने खाना खानों खान्यां घर घरे चौकोन बॉक्स स्क्वेयर्स', unit('squares')],
  ['स्क्वेयर', unit('square')],
  ['बाय', word('by')],
  // what it is about
  ['भाग भागों भागांना पार्ट्स पार्ट घटक घटकों घटकांना', word('parts')],
  ['सब सभी सारे सर्व सगळे सगळ्या ऑल', word('all')],
  ['सबको सबकों सर्वांना सगळ्यांना देम', word('them')],
  ['इसे इसको उसे उसको यह ये हे ते त्याला याला इट', word('it')],
  ['इसके उसके याच्या त्याच्या', [word('it'), post('of')]],
  ['सीरीज़ सीरीज सिरीज़ सिरीज सीरिज सिरिज श्रेणी श्रेणीक्रम मालिका', word('series')],
  ['और आणि', word('and')],
  // English words in Devanagari
  ['द दी', word('the')],
  ['ऑफ', word('of')],
  ['टू', word('to')],
  ['फ्रॉम', word('from')],
  ['एट ऐट', word('at')],
  ['इन', word('in')],
  ['राइट', word('right')],
  ['लेफ्ट', word('left')],
  ['अबव', word('above')],
  ['बिलो', word('below')],
  ['एक्रॉस अक्रॉस', word('across')],
  ['कनेक्ट', word('connect')],
  ['मूव', word('move')],
  ['लेबल', word('label')],
  // postpositions
  ['पर', post('at')],
  ['वर', { t: 'post', p: 'at', above: true }],
  ['में मध्ये', post('in')],
  ['से पासून', post('from')],
  ['तक पर्यंत', post('to')],
  ['के का की च्या चा ची चे', post('of')],
  ['को ला', post('obj')],
  // directions ("ओर", "तरफ", "बाजूला" after them add nothing)
  ['दाईं दाएं दायें दाएँ दाहिने दाहिनी उजवीकडे उजव्या_बाजूला उजवीकडील', dir('right')],
  ['बाईं बाएं बायें बाएँ डावीकडे डाव्या_बाजूला डावीकडील', dir('left')],
  ['ऊपर उपर वरती', dir('above')],
  ['नीचे खाली', dir('below')],
  ['ओर तरफ तरफ़ बाजूला कडे', DROP],
  ['पार आर-पार आरपार समांतर समानांतर पैरेलल', { t: 'across' }],
  // verbs, said last
  ['ले_जाओ ले_जाइए ले_जाएं ले_जाएँ खिसकाओ सरकाओ हलवा सरकवा शिफ्ट_करो शिफ्ट_करा मूव_करो मूव_करा', verb('move')],
  ['लेबल_करो लेबल_करें लेबल_कीजिए लेबल_करा लेबल_लगाओ लेबल_लावा नाम_लिखो', verb('label')],
  ['जोड़ो जोड़ें जोड़िए जोड़ दो_जोड़ जोडा जोडून_टाका कनेक्ट_करो कनेक्ट_करें कनेक्ट_करा', verb('connect')],
  ['मिटाओ मिटा_दो हटाओ हटा_दो डिलीट_करो डिलीट_करा खोडा पुसा काढून_टाका', verb('delete')],
  ['घुमाओ घुमा_दो फिराओ फिरवा रोटेट_करो', verb('turn')],
  ['बड़ा_करो मोठा_करा मोठे_करा', verb('bigger')],
  ['छोटा_करो लहान_करा', verb('smaller')],
  ['लिखो लिखें लिखिए लिहा', verb('write')],
  ['बनाओ बनाइए बनाएं बनाएँ बनाओ खींचो खींचिए खींचें काढा बनवा लगाओ रखो रखें लावा ठेवा दिखाओ दाखवा ड्रॉ_करो करो करें करा कीजिए', DROP],
];

const TABLE = new Map<string, Item[]>();
for (const [spellings, item] of GROUPS) for (const s of spellings.split(' ')) TABLE.set(s.split('_').map(devKey).join(' '), Array.isArray(item) ? item : [item]);
const LONGEST = Math.max(...[...TABLE.keys()].map((k) => k.split(' ').length));
const ONE = devKey('एक');

const known = (k: string) => TABLE.has(k) || NUMBER_WORDS.has(k) || LETTER_NAMES.has(k) || k === ONE;

function lookup(tokens: string[]): Item[] {
  const keys = tokens.map(devKey);
  const out: Item[] = [];
  for (let i = 0; i < tokens.length; ) {
    let hit = false;
    for (let n = Math.min(LONGEST, tokens.length - i); n > 0 && !hit; n--) {
      const items = TABLE.get(keys.slice(i, i + n).join(' '));
      if (items) {
        const src = tokens.slice(i, i + n).join(' ');
        out.push(...items.map((it) => (it.t === 'word' ? { ...it, src } : it)));
        i += n;
        hit = true;
      }
    }
    if (hit) continue;
    const t = tokens[i];
    const k = keys[i];
    if (/^\d+(\.\d+)?$/.test(t)) out.push({ t: 'word', en: t, num: true });
    else if (NUMBER_WORDS.has(k) || k === ONE) out.push({ t: 'word', en: String(NUMBER_WORDS.get(k) ?? 1), num: true });
    else if (LETTER_NAMES.has(k)) out.push({ t: 'word', en: LETTER_NAMES.get(k)!, letter: true });
    else if (/^[A-Za-z]$/.test(t)) out.push({ t: 'word', en: t.toUpperCase(), letter: true });
    else out.push(word(t));
    i++;
  }
  return out;
}

const isWord = (it: Item | undefined): it is Extract<Item, { t: 'word' }> => it?.t === 'word' && it.en !== ',';
const nounText = (it: Extract<Item, { t: 'word' }>) => (it.noun ? `the ${it.en}` : it.en);
const DIR_OF: Record<Dir, string> = { right: 'to the right of', left: 'to the left of', above: 'above', below: 'below' };

/** "सी 3" is the square C3, unless a unit follows ("Q 2 खाने ऊपर" is Q, 2 squares up). */
function mergeSquares(items: Item[]): Item[] {
  const out: Item[] = [];
  for (let i = 0; i < items.length; i++) {
    const a = items[i];
    const b = items[i + 1];
    const after = items[i + 2];
    if (isWord(a) && a.letter && isWord(b) && b.num && /^\d{1,2}$/.test(b.en) && !(isWord(after) && after.unit)) {
      out.push({ t: 'word', en: `${a.en}${b.en}` });
      i++;
    } else out.push(a);
  }
  return out;
}

/** "सेल के दाईं ओर" → "to the right of the cell"; "रेज़िस्टर से 2 खाने नीचे" → "2 squares below the resistor". */
function places(items: Item[]): Item[] {
  const out = [...items];
  for (let d = 0; d < out.length; d++) {
    let it = out[d];
    // Marathi "सेलच्या वर" is "above the cell"; "C3 वर" is "at C3".
    if (it.t === 'post' && it.above && out[d - 1]?.t === 'post' && (out[d - 1] as { p: Post }).p === 'of') it = dir('above');
    if (it.t !== 'dir') continue;
    let j = d;
    const distance: Item[] = [];
    if (isWord(out[d - 1]) && (out[d - 1] as { unit?: boolean }).unit && isWord(out[d - 2]) && (out[d - 2] as { num?: boolean }).num) {
      j = d - 2;
      distance.push(out[d - 2], out[d - 1]);
    }
    const p = out[j - 1];
    const np = out[j - 2];
    if (p?.t === 'post' && (p.p === 'of' || p.p === 'from') && isWord(np)) {
      out.splice(j - 2, d - j + 3, ...distance, { t: 'phrase', en: `${DIR_OF[it.d]} ${nounText(np)}` });
      d = j - 2 + distance.length;
    } else if (it !== out[d]) out[d] = it;
  }
  return out;
}

/** "वोल्टमीटर रेज़िस्टर के पार" → "voltmeter across the resistor". */
function across(items: Item[]): Item[] {
  const out = [...items];
  for (let a = 0; a < out.length; a++) {
    if (out[a].t !== 'across') continue;
    const p = out[a - 1];
    const k = p?.t === 'post' && (p.p === 'of' || p.p === 'obj' || p.p === 'from') ? a - 2 : a - 1;
    const np = out[k];
    if (!isWord(np)) {
      out[a] = word('across');
      continue;
    }
    out.splice(k, a - k + 1, { t: 'phrase', en: `across ${nounText(np)}` });
    a = k;
  }
  return out;
}

/** "C3 पर" → "at C3", "A से B तक" → "from A to B", "सीरीज़ में" → "in series"; "को" and a lone "के" go. */
function postpositions(items: Item[]): Item[] {
  const out: Item[] = [];
  for (const it of items) {
    if (it.t !== 'post') {
      out.push(it);
      continue;
    }
    if (it.p === 'obj' || it.p === 'of') continue;
    const np = out[out.length - 1];
    if (isWord(np)) out.splice(out.length - 1, 1, { t: 'phrase', en: `${it.p} ${np.en}` });
  }
  return out;
}

const AFTER_VERBS = new Set(['bigger', 'smaller']);

/**
 * The verb said last goes first ("move it …", "label all parts"); "bigger" stays last ("it bigger");
 * "write" puts its words before the place ("D4 पर महाधमनी लिखो" → "write महाधमनी at D4").
 */
function verbFirst(items: Item[]): Item[] {
  const k = items.findIndex((it) => it.t === 'verb' && it.en);
  const rest = items.filter((it) => it.t !== 'verb');
  if (k < 0) return rest;
  const v = items[k] as { en: string };
  if (v.en === 'write') return [word('write'), word(rest.filter(isWord).map((it) => it.src ?? it.en).join(' ')), ...rest.filter((it) => !isWord(it))];
  return AFTER_VERBS.has(v.en) ? [...rest, word(v.en)] : [word(v.en), ...rest];
}

/**
 * "A को नाभिक लेबल करो" → "label A as नाभिक": the words after "को" (or after "इसे", a point name, or
 * "रेखा 1") are the label, kept as said: "इसे दर्पण लेबल करो" labels it "दर्पण", not "mirror".
 */
function labelAs(items: Item[]): Item[] {
  const v = items.findIndex((it) => it.t === 'verb' && it.en === 'label');
  if (v < 0) return items;
  const o = items.findIndex((it) => it.t === 'post' && it.p === 'obj');
  let from = o + 1;
  if (o < 0 || o > v) {
    const first = items[0];
    const numbered = isWord(first) && first.noun && isWord(items[1]) && items[1].num;
    if (!isWord(first) || !(first.letter || first.en === 'it' || numbered)) return items;
    from = numbered ? 2 : 1;
  }
  const label = items.slice(from, v).filter(isWord);
  if (!label.length) return items;
  const target = items.slice(0, o >= 0 && o < v ? o : from);
  return [...target, word('as'), word(label.map((it) => it.src ?? it.en).join(' ')), ...items.slice(v)];
}

/** "C7 पर सेल" → "cell at C7", "A से B तक रेखा" → "line from A to B": the shape goes first. */
function shapeFirst(items: Item[]): Item[] {
  if (items[0]?.t !== 'phrase') return items;
  const k = items.findIndex((it) => isWord(it) && it.noun);
  if (k < 0) return items;
  // Its name comes with it: "बिंदु A".
  const n = isWord(items[k + 1]) && (items[k + 1] as { letter?: boolean }).letter ? 2 : 1;
  return [...items.slice(k, k + n), ...items.slice(0, k), ...items.slice(k + n)];
}

function text(it: Item): string {
  switch (it.t) {
    case 'word':
    case 'phrase':
    case 'verb':
      return it.en;
    case 'dir':
      return it.d;
    case 'across':
      return 'across';
    case 'post':
      return '';
  }
}

/** A drawing command said in Hindi or Marathi, as the English the drawing grammar reads. */
export function indicDiagram(said: string): string {
  const tokens = splitSuffixes(indicTokens(said), known);
  let items = mergeSquares(lookup(tokens));
  items = labelAs(items);
  items = shapeFirst(verbFirst(postpositions(across(places(items)))));
  return items
    .map(text)
    .filter(Boolean)
    .join(' ');
}
