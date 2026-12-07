import { devKey, indicTokens, NUMBER_WORDS, splitSuffixes, wordTable } from '../devanagari';

// Maths said in Hindi or Marathi. Chrome writes it in Devanagari, a mix of Hindi words ("बराबर",
// "का वर्ग"), Marathi words ("बरोबर", "भागिले") and English words in Devanagari ("एक्स स्क्वेयर").
// This pre-pass, used only in maths mode, reads such a line back as the English words the maths
// grammar knows: "एक्स स्क्वेयर प्लस 2 एक्स माइनस 15 बराबर 0" is "x square plus 2 x minus 15 equals 0".
// Where Hindi puts a word after its number ("4 का वर्गमूल", "x को 2 से भाग दो", "x 5 से बड़ा है"),
// the word moves in front. Words it does not know stay as said, so a line can mix words and maths.

type Kind = 'term' | 'op' | 'filler' | 'join' | 'post' | 'cmp' | 'prose';
interface Item {
  en: string;
  kind: Kind;
  src: string;
}

// Letters and Greek letters: one term each.
const TERMS = wordTable<string>({
  एक्स: 'x', ऐक्स: 'x', एक्स्: 'x', क्ष: 'x', वाई: 'y', वाय: 'y', ज़ेड: 'z', जेड: 'z', झेड: 'z',
  ए: 'a', बी: 'b', सी: 'c', डी: 'd', ई: 'e', एफ: 'f', जी: 'g', एच: 'h', एल: 'l', एम: 'm', एन: 'n', पी: 'p', क्यू: 'q', आर: 'r',
  एस: 's', टी: 't', यू: 'u', वी: 'v', डब्ल्यू: 'w',
  थीटा: 'theta', थेटा: 'theta', अल्फा: 'alpha', बीटा: 'beta', गामा: 'gamma', डेल्टा: 'delta', लैम्डा: 'lambda', लैम्ब्डा: 'lambda',
  लैंब्डा: 'lambda', लेम्डा: 'lambda', लॅम्डा: 'lambda', पाई: 'pi', पाय: 'pi', सिग्मा: 'sigma', ओमेगा: 'omega', फाई: 'phi', म्यू: 'mu',
  एट: '8',
});

// Operators and other maths words.
const OPS = wordTable<string>({
  प्लस: 'plus', धन: 'plus', जोड़: 'plus', जमा: 'plus',
  माइनस: 'minus', मायनस: 'minus', माईनस: 'minus', ऋण: 'minus', घटा: 'minus', वजा: 'minus', निगेटिव: 'negative',
  गुणा: 'times', गुणे: 'times', गुणिले: 'times', गुणीले: 'times', इनटू: 'into', इंटू: 'into', इन्टू: 'into', टाइम्स: 'times', टाईम्स: 'times',
  मल्टीप्लाइड: 'multiplied',
  भाग: 'divided by', भागिले: 'divided by', भागीले: 'divided by', डिवाइडेड: 'divided', डिवाइड: 'divided', डिव्हाइडेड: 'divided',
  बराबर: 'equals', बरोबर: 'equals', समान: 'equals', इक्वल्स: 'equals', ईक्वल्स: 'equals', इक्वल: 'equal', ईक्वल: 'equal', इज़: 'is', नॉट: 'not',
  बटा: 'by', बट्टा: 'by', बाय: 'by', ओवर: 'over', अपॉन: 'upon', ऑल: 'all', होल: 'whole',
  स्क्वेयर: 'square', स्क्वायर: 'square', स्क्वेअर: 'square', स्क्वेर: 'square', स्क्वैर: 'square', स्क्वेयर्ड: 'square', स्क्वायर्ड: 'square',
  वर्ग: 'square', क्यूब: 'cube', क्यूब्ड: 'cube', घन: 'cube',
  रूट: 'root', अंडर: 'under', वर्गमूल: 'square root', घनमूल: 'cube root', क्लोज़: 'close', क्लोज: 'close', ओपन: 'open', बंद: 'close', खोलो: 'open',
  ब्रैकेट: 'bracket', ब्रेकेट: 'bracket', ब्रॅकेट: 'bracket', ब्रैकेट्स: 'bracket', कोष्ठक: 'bracket', कंस: 'bracket',
  फ्रैक्शन: 'fraction', फ्रेक्शन: 'fraction', फ्रॅक्शन: 'fraction', भिन्न: 'fraction',
  पावर: 'power', पॉवर: 'power', घात: 'power', घातांक: 'power', रेज़: 'raise', रेज़्ड: 'raised',
  डिग्री: 'degrees', डिग्रीज़: 'degrees', अंश: 'degrees',
  साइन: 'sin', साईन: 'sin', सायन: 'sin', कॉस: 'cos', कोस: 'cos', टैन: 'tan', टॅन: 'tan', कॉट: 'cot', सेक: 'sec', कोसेक: 'cosec', लॉग: 'log',
  पॉइंट: 'point', पॉईंट: 'point', दशमलव: 'point',
  परसेंट: 'percent', प्रतिशत: 'percent', टक्के: 'percent',
  ग्रेटर: 'greater', लेस: 'less', दैन: 'than', देन: 'than', प्रपोर्शनल: 'proportional', फैक्टोरियल: 'factorial',
  ऑफ: 'of', द: 'the', दी: 'the', ऑर: 'or',
});

// Grammar words with no maths of their own ("x का वर्ग", "बराबर है"): dropped next to maths.
const FILLERS = new Set(['है', 'हैं', 'का', 'की', 'के', 'को', 'आहे', 'चा', 'ची', 'चे', 'च्या', 'ला', 'होता', 'होगा', 'होगी', 'होती', 'करो', 'करें', 'कीजिए', 'करा', 'दें', 'दीजिए'].map(devKey));
// "या" and "और" between maths are "or" and "and" ("x बराबर 3 या x बराबर 5").
const JOINS = wordTable<string>({ या: 'or', और: 'and', किंवा: 'or', आणि: 'and' });
// "x 5 से बड़ा है" (x > 5), Marathi "x 5 पेक्षा मोठा आहे".
const POSTS = new Set(['से', 'पेक्षा'].map(devKey));
const CMP = wordTable<'greater' | 'less'>({
  बड़ा: 'greater', बड़ी: 'greater', बड़े: 'greater', ज़्यादा: 'greater', ज्यादा: 'greater', अधिक: 'greater', मोठा: 'greater', मोठी: 'greater',
  मोठे: 'greater', जास्त: 'greater', छोटा: 'less', छोटी: 'less', छोटे: 'less', कम: 'less', लहान: 'less', कमी: 'less',
});
// The verb after "2 से भाग": "दो" here is "do it", not two.
const DO_VERBS = new Set(['दो', 'दें', 'दीजिए', 'करो', 'करें', 'कीजिए', 'करा'].map(devKey));
const ONE = devKey('एक');
const END_BEFORE = new Set(['रूट', 'फ्रैक्शन', 'फ्रेक्शन', 'ब्रैकेट', 'ब्रेकेट', 'कोष्ठक'].map(devKey));
const TO_AFTER = new Set(['equal', 'equals', 'raise', 'raised', 'proportional', 'tends']);

const known = (k: string) => k === ONE || TERMS.has(k) || OPS.has(k) || NUMBER_WORDS.has(k) || CMP.has(k);

function classify(tok: string, prev: Item | undefined, next: string | undefined): Item {
  const k = devKey(tok);
  const nk = next === undefined ? '' : devKey(next);
  if (/^\d+(\.\d+)?$/.test(tok) || /^[a-zA-Z]$/.test(tok)) return { en: tok, kind: 'term', src: tok };
  if (/^[a-zA-Z]+$/.test(tok) || tok === ',') return { en: tok, kind: 'op', src: tok };
  if (k === ONE) return { en: '1', kind: 'term', src: tok };
  // "टू" is "to" in "इक्वल टू" and "टू द पावर", and two everywhere else.
  if (k === devKey('टू')) return TO_AFTER.has(prev?.en ?? '') || ['द', 'दी', 'पावर'].map(devKey).includes(nk) ? { en: 'to', kind: 'op', src: tok } : { en: '2', kind: 'term', src: tok };
  // "एंड रूट" is "end root"; "एंड" anywhere else is "and".
  if (k === devKey('एंड')) return END_BEFORE.has(nk) ? { en: 'end', kind: 'op', src: tok } : { en: 'and', kind: 'join', src: tok };
  if (TERMS.has(k)) return { en: TERMS.get(k)!, kind: 'term', src: tok };
  if (NUMBER_WORDS.has(k)) return { en: String(NUMBER_WORDS.get(k)), kind: 'term', src: tok };
  if (OPS.has(k)) return { en: OPS.get(k)!, kind: 'op', src: tok };
  if (CMP.has(k)) return { en: CMP.get(k)!, kind: 'cmp', src: tok };
  if (POSTS.has(k)) return { en: tok, kind: 'post', src: tok };
  if (FILLERS.has(k)) return { en: tok, kind: 'filler', src: tok };
  if (JOINS.has(k)) return { en: JOINS.get(k)!, kind: 'join', src: tok };
  return { en: tok, kind: 'prose', src: tok };
}

/**
 * The operand just before position i: "5" in "x 5 से", "2 a" in "x को 2 a से". A number after a
 * letter starts a new operand, so "x 5" is two operands and "2 a" is one.
 */
function operandBefore(items: Item[], i: number): number {
  let j = i;
  while (j > 0 && items[j - 1].kind === 'term') j--;
  for (let k = i - 1; k > j; k--) if (/^\d/.test(items[k].en) && !/^\d/.test(items[k - 1].en)) return k;
  return j;
}

const isMaths = (it: Item | undefined) => !!it && (it.kind === 'term' || it.kind === 'op');

/** Hindi and Marathi word order to English: the word after its operand moves in front of it. */
function reorder(items: Item[]): Item[] {
  const out = [...items];
  for (let i = 1; i < out.length; i++) {
    const it = out[i];
    const start = operandBefore(out, i);
    if (start === i) continue;
    const operand = out.slice(start, i);
    // "2 से भाग दो", "2 ने भागिले" → "divided by 2"; "3 से गुणा करो" → "times 3"
    if (it.kind === 'post' && out[i + 1]?.kind === 'op' && ['divided by', 'times'].includes(out[i + 1].en)) {
      const op = out[i + 1];
      const drop = out[i + 2] && DO_VERBS.has(devKey(out[i + 2].src)) ? 1 : 0;
      out.splice(start, i - start + 2 + drop, op, ...operand);
      continue;
    }
    // "5 से बड़ा" → "greater than 5"; "5 से बड़ा या बराबर" → "greater than or equal to 5"
    if (it.kind === 'post' && out[i + 1]?.kind === 'cmp') {
      const orEqual = out[i + 2]?.kind === 'join' && out[i + 2].en === 'or' && /^equals?$/.test(out[i + 3]?.en ?? '');
      const rel = `${out[i + 1].en} than${orEqual ? ' or equal to' : ''}`;
      out.splice(start, i - start + (orEqual ? 4 : 2), { en: rel, kind: 'op', src: '' }, ...operand);
      continue;
    }
    // "4 का वर्गमूल" → "square root 4"
    if (it.kind === 'filler' && /root$/.test(out[i + 1]?.en ?? '') && out[i + 1].kind === 'op') {
      out.splice(start, i - start + 2, out[i + 1], ...operand);
      continue;
    }
  }
  return out;
}

/** The English words for a line, with each token already decided (no "एक" left to guess). */
function toEnglish(tokens: string[]): string {
  const items: Item[] = [];
  tokens.forEach((t, i) => items.push(classify(t, items[items.length - 1], tokens[i + 1])));
  const ordered = reorder(items).map((it) => (it.kind === 'cmp' && it.src && devKey(it.src) === devKey('अधिक') ? { ...it, en: 'plus', kind: 'op' as const } : it));
  const words: string[] = [];
  ordered.forEach((it, i) => {
    const nearMaths = isMaths(ordered[i - 1]) || isMaths(ordered[i + 1]);
    if (it.kind === 'filler') {
      if (!nearMaths) words.push(it.src);
    } else if (it.kind === 'join' || it.kind === 'cmp' || it.kind === 'post') words.push(nearMaths && it.kind === 'join' ? it.en : it.src);
    else words.push(it.en);
  });
  return words.join(' ');
}

/** Words of a maths line, with suffixes split and "2x" as "2 x". */
function mathTokens(text: string): string[] {
  return splitSuffixes(indicTokens(text.replace(/(\d)([a-zA-Z])/g, '$1 $2')), known);
}

// ---------- x or one? ----------

const X_WORDS = new Set(['एक्स', 'ऐक्स', 'एक्स्', 'क्ष'].map(devKey));
const isX = (t: string) => /^x$/i.test(t) || X_WORDS.has(devKey(t));
const isOne = (t: string) => t === '1' || devKey(t) === ONE;
const POWER_AFTER = new Set([...['स्क्वेयर', 'स्क्वायर', 'स्क्वेअर', 'स्क्वेर', 'स्क्वैर', 'स्क्वेयर्ड', 'वर्ग', 'क्यूब', 'घन', 'घात', 'पावर', 'पॉवर'].map(devKey), 'square', 'squared', 'cube', 'cubed', 'power']);
const EQUALS_AFTER = new Set([...['बराबर', 'बरोबर', 'इक्वल्स', 'इक्वल', 'समान'].map(devKey), 'equals', 'equal', '=']);
const isNumber = (t: string | undefined) => !!t && (/^\d+(\.\d+)?$/.test(t) || NUMBER_WORDS.has(devKey(t)));

/**
 * Hindi recognition often writes "एक" (one) where the student said "एक्स" (x). A variable is far
 * likelier than one: before a power ("एक स्क्वेयर"), after a number ("2 एक"), or alone before
 * "equals" ("एक बराबर 4").
 */
export function variableLikely(tokens: string[], i: number): boolean {
  const t = tokens[i];
  if (!isOne(t)) return false;
  const next = tokens[i + 1] === undefined ? '' : devKey(tokens[i + 1].toLowerCase());
  const prev = tokens[i - 1];
  if (POWER_AFTER.has(next)) return true;
  if (devKey(t) === ONE && isNumber(prev)) return true;
  // Alone before "equals": at the start, or after words ("तो एक बराबर 4"), not after "2 प्लस".
  const prevMaths = prev !== undefined && (isNumber(prev) || /^[a-z]$/i.test(prev) || known(devKey(prev)));
  return EQUALS_AFTER.has(next) && !prevMaths;
}

export interface IndicMaths {
  /** The line as English maths words, with the likelier reading of any "एक". */
  words: string;
  /** Set when "एक" could be x or one: the line each way, to ask "x or one?". */
  xOrOne?: { x: string; one: string };
}

/**
 * A Hindi or Marathi maths line as the English words the maths grammar reads. `alternatives` are
 * Chrome's other transcripts: when they differ from the top one only by एक/एक्स (or 1/x), Bolpen
 * writes the likelier reading and asks.
 */
export function indicMaths(text: string, alternatives: string[] = []): IndicMaths {
  const tokens = mathTokens(text);
  const unsure = new Set<number>();
  tokens.forEach((_, i) => variableLikely(tokens, i) && unsure.add(i));
  for (const alt of alternatives) {
    const other = mathTokens(alt);
    if (other.length !== tokens.length) continue;
    const diff = tokens.map((t, i) => (devKey(t.toLowerCase()) === devKey(other[i].toLowerCase()) ? -1 : i)).filter((i) => i >= 0);
    if (diff.length && diff.every((i) => (isX(tokens[i]) && isOne(other[i])) || (isOne(tokens[i]) && isX(other[i])))) diff.forEach((i) => unsure.add(i));
  }
  if (!unsure.size) return { words: toEnglish(tokens) };
  const read = (pick: (i: number) => 'x' | '1') => toEnglish(tokens.map((t, i) => (unsure.has(i) ? pick(i) : t)));
  const words = read((i) => (variableLikely(tokens, i) || isX(tokens[i]) ? 'x' : '1'));
  const x = read(() => 'x');
  const one = read(() => '1');
  return x === one ? { words } : { words, xOrOne: { x, one } };
}

/** A line of working with the words just written swapped for the chosen reading; null if the line has changed since. */
export function rereadEnd(line: string, written: string, chosen: string): string | null {
  return line.endsWith(written) ? line.slice(0, line.length - written.length) + chosen : null;
}

/** "x" or "one" said in answer to "x or one?" (in English or Hindi); null for anything else. */
export function xOrOneAnswer(said: string): 'x' | 'one' | null {
  const k = devKey(said.trim().toLowerCase().replace(/[.,?!।]/g, ''));
  if (/^(?:x|ex|eks|aks|ax|एक्स|ऐक्स|एक्स्|क्ष|x wala|एक्स वाला)$/.test(k)) return 'x';
  if (/^(?:one|1|won|wan|ek|एक|वन|1 wala|एक वाला)$/.test(k)) return 'one';
  return null;
}
