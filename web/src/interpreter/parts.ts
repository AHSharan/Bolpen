import type { Lang, Paper } from '@shared/paper';
import { partName, partsOf, placeOf, sectionName } from '@shared/parts';
import { explain, stripPrefix } from './commands';
import { romanCommandKey } from './hinglish';
import { commandKey } from './normalise';
import { phraseToInteger } from './numbers';
import type { Action } from './types';

// Moving between a paper's parts and sections by voice: "go to part B", "chemistry", "next
// section", "section B of physics", "भाग ब". Only on a paper that has parts or sections; on any
// other paper these words are written as before.

export interface PartsCtx {
  parts: { title: string; /** Index of its first question. */ first: number; sections: { title: string; first: number }[] }[];
  /** Where the student is now. */
  part: number;
  section: number;
  /** A question answered by a tick or a number: there a part's name on its own is never an answer. */
  objective: boolean;
}

/** The parts as the interpreter needs them; undefined for a paper with nothing to move between. */
export function partsCtx(paper: Pick<Paper, 'parts' | 'questions'>, questionId: string, objective: boolean): PartsCtx | undefined {
  const parts = partsOf(paper);
  if (parts.length === 1 && parts[0].sections.length < 2) return undefined;
  const at = (id: string) => paper.questions.findIndex((q) => q.id === id);
  return {
    parts: parts.map((p, i) => ({
      title: partName(p, i),
      first: at(p.sections[0].questions[0]),
      sections: p.sections.map((s, k) => ({ title: sectionName(s, k), first: at(s.questions[0]) })),
    })),
    ...placeOf(paper, questionId),
    objective,
  };
}

type Kind = 'part' | 'section';
const KINDS: Record<string, Kind> = {
  part: 'part', section: 'section',
  भाग: 'part', पार्ट: 'part', खंड: 'section', खण्ड: 'section', विभाग: 'section', सेक्शन: 'section',
  భాగం: 'part', పార్ట్: 'part', విభాగం: 'section', సెక్షన్: 'section',
  ભાગ: 'part', પાર્ટ: 'part', વિભાગ: 'section', ખંડ: 'section', સેક્શન: 'section',
  ಭಾಗ: 'part', ಪಾರ್ಟ್: 'part', ವಿಭಾಗ: 'section', ಸೆಕ್ಷನ್: 'section',
};

// How the letters after "part" are said or written. Chrome hears "part B" as "part be" too.
const LETTERS: Record<string, number> = {
  a: 0, ay: 0, eh: 0, b: 1, be: 1, bee: 1, c: 2, see: 2, sea: 2, d: 3, dee: 3, e: 4, f: 5, g: 6, h: 7,
  ए: 0, बी: 1, सी: 2, डी: 3, ई: 4,
  ఎ: 0, ఏ: 0, బి: 1, బీ: 1, సి: 2, సీ: 2, డి: 3, డీ: 3,
  એ: 0, બી: 1, સી: 2, ડી: 3,
  ಎ: 0, ಏ: 0, ಬಿ: 1, ಬೀ: 1, ಸಿ: 2, ಸೀ: 2, ಡಿ: 3, ಡೀ: 3,
};
// Each language's own order of letters: a Marathi paper has भाग अ, ब, क, ड; a Hindi one खंड क, ख, ग, घ.
const OWN: Partial<Record<Lang, string>> = { hi: 'कखगघङ', mr: 'अबकडइ', te: 'అఆఇఈ', gu: 'અબકડઇ', kn: 'ಅಆಇಈ' };
const HINDI_AB: Record<string, number> = { अ: 0, ब: 1, स: 2, द: 3 };

const NEXT = new Set(['next', 'अगला', 'अगले', 'अगली', 'पुढील', 'पुढचा', 'पुढच्या', 'తదుపరి', 'తర్వాతి', 'આગળનો', 'આગલો', 'ಮುಂದಿನ']);
const PREVIOUS = new Set(['previous', 'पिछला', 'पिछले', 'पिछली', 'मागील', 'मागचा', 'మునుపటి', 'પાછલો', 'ಹಿಂದಿನ']);
const ORDINAL: Record<string, number> = { first: 0, second: 1, third: 2, fourth: 3, fifth: 4, पहला: 0, पहिला: 0, दूसरा: 1, दुसरा: 1, तीसरा: 2, तिसरा: 2 };

// Subjects as they are said, so "maths" finds Mathematics and "केमिस्ट्री" finds Chemistry.
const SUBJECTS: Record<string, string> = {
  maths: 'mathematics', math: 'mathematics', गणित: 'mathematics', मैथ्स: 'mathematics', మ్యాథ్స్: 'mathematics', గణితం: 'mathematics', ગણિત: 'mathematics', મેથ્સ: 'mathematics', ಗಣಿತ: 'mathematics', ಮ್ಯಾಥ್ಸ್: 'mathematics',
  फिजिक्स: 'physics', भौतिकी: 'physics', फिज़िक्स: 'physics', ఫిజిక్స్: 'physics', ફિઝિક્સ: 'physics', ಫಿಸಿಕ್ಸ್: 'physics',
  केमिस्ट्री: 'chemistry', రసాయనశాస్త్రం: 'chemistry', కెమిస్ట్రీ: 'chemistry', કેમિસ્ટ્રી: 'chemistry', ಕೆಮಿಸ್ಟ್ರಿ: 'chemistry',
  बायोलॉजी: 'biology', బయాలజీ: 'biology', બાયોલોજી: 'biology', ಬಯಾಲಜಿ: 'biology',
};
const SMALL = new Set(['the', 'of', 'and', 'in', 'to', 'a', 'question', 'questions', 'subject', 'paper']);

const LEAD = /^(?:go to|goto|go back to|jump to|move to|move on to|open|take me to|start|switch to)(?: the)? /;
const TAIL = / (?:par jao|pe jao|पर जाओ|पे जाओ|पर चलो|वर जा|कडे जा|(?:కి|కు) (?:వెళ్ళు|వెళ్లు)|પર (?:જાઓ|જાવ|જા)|(?:ಕ್ಕೆ |ಗೆ )?(?:ಹೋಗು|ಹೋಗಿ))$/;

/** "part of" names and their letters, keyed as what is said is. */
const keyed = <T>(t: Record<string, T>) => new Map(Object.entries(t).map(([w, v]) => [commandKey(w), v]));
const KIND = keyed(KINDS);
const LETTER = keyed(LETTERS);
const SUBJECT = keyed(SUBJECTS);

const words = (t: string) =>
  commandKey(t)
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ')
    .split(' ')
    .filter(Boolean)
    .map((w) => SUBJECT.get(w) ?? w);

export function partCommand(text: string, ctx: PartsCtx, lang: Lang): Action | null {
  let key = stripPrefix(commandKey(text));
  // "गो टू पार्ट बी": English said while Bolpen listens in another language.
  const roman = key.split(' ').map((w) => (KIND.get(w) && !/[a-z]/.test(w) ? w : romanCommandKey(w))).join(' ');
  if (LEAD.test(`${roman} `) && !LEAD.test(`${key} `)) key = roman;
  const moving = LEAD.test(key) || TAIL.test(key);
  const toks = key.replace(LEAD, '').replace(TAIL, '').split(' ').filter((w) => w !== 'the' && w !== 'number');
  if (!toks.length || toks.length > 8) return null;

  const letter = (w: string | undefined): number | null => {
    if (!w) return null;
    const own = OWN[lang]?.indexOf(w) ?? -1;
    if (w.length === 1 && own >= 0) return own;
    if (Object.hasOwn(HINDI_AB, w)) return HINDI_AB[w];
    const l = LETTER.get(w);
    if (l !== undefined) return l;
    const n = phraseToInteger(romanCommandKey(w), true);
    return n && n > 0 && n <= 26 ? n - 1 : null;
  };
  const go = (first: number, name: string): Action => ({ type: 'command', id: 'goto', args: { n: first + 1 }, explanation: explain(text.trim(), `moved to ${name}`) });
  const none = (what: string): Action => ({ type: 'ignored', reason: 'no such part', explanation: explain(text.trim(), what) });

  const parts = ctx.parts;
  const onePart = parts.length === 1;
  const flat = parts.flatMap((p, part) => p.sections.map((s, section) => ({ part, section, first: s.first, name: onePart ? s.title : p.sections.length > 1 ? `${p.title}, ${s.title}` : p.title })));
  const here = flat.findIndex((x) => x.part === ctx.part && x.section === ctx.section);
  // A paper in sections only has "part B" too, and a paper whose parts have no sections has "section B".
  const kindOf = (k: Kind): Kind => (onePart ? 'section' : flat.length === parts.length ? 'part' : k);

  // "next section", "previous part", "अगला भाग".
  const step = NEXT.has(toks[0]) ? 1 : PREVIOUS.has(toks[0]) ? -1 : 0;
  if (step && toks.length === 2 && KIND.has(toks[1])) {
    const kind = kindOf(KIND.get(toks[1])!);
    if (kind === 'part') {
      const to = parts[ctx.part + step];
      return to ? go(to.first, to.title) : none(step > 0 ? 'this is the last part' : 'this is the first part');
    }
    const to = flat[here + step];
    return to ? go(to.first, to.name) : none(step > 0 ? 'this is the last section' : 'this is the first section');
  }
  if (toks.length === 2 && toks[0] === 'last' && KIND.has(toks[1])) {
    const kind = kindOf(KIND.get(toks[1])!);
    const to = kind === 'part' ? { first: parts.at(-1)!.first, name: parts.at(-1)!.title } : flat.at(-1)!;
    return go(to.first, to.name);
  }
  // "second part".
  if (toks.length === 2 && Object.hasOwn(ORDINAL, toks[0]) && KIND.has(toks[1])) return byNumber(kindOf(KIND.get(toks[1])!), ORDINAL[toks[0]], ctx.part);

  function byNumber(kind: Kind, n: number, part: number): Action | null {
    // Saying where you already are, on a written question, is more likely the answer's own "part b".
    if (kind === 'part') {
      if (!parts[n]) return none(`this paper has ${parts.length} parts`);
      return n === ctx.part && !moving && !ctx.objective ? null : go(parts[n].first, parts[n].title);
    }
    const s = parts[part].sections[n];
    if (!s) return none(`there are ${parts[part].sections.length} sections here`);
    return n === ctx.section && part === ctx.part && !moving && !ctx.objective ? null : go(s.first, onePart ? s.title : `${parts[part].title}, ${s.title}`);
  }

  // "part B", "भाग ब", "section B of chemistry", "part C section B", "chemistry section B".
  const pairs: { kind: Kind; n: number }[] = [];
  const rest: string[] = [];
  for (let i = 0; i < toks.length; i++) {
    const kind = KIND.get(toks[i]);
    const n = kind ? letter(toks[i + 1]) : null;
    if (kind && n !== null) {
      pairs.push({ kind, n });
      i++;
    } else if (!SMALL.has(toks[i])) rest.push(SUBJECT.get(toks[i]) ?? toks[i]);
  }
  const named = rest.length ? byTitle(rest) : null;
  if (pairs.length && !rest.length) {
    if (pairs.length === 1) return byNumber(kindOf(pairs[0].kind), pairs[0].n, ctx.part);
    const p = pairs.find((x) => x.kind === 'part');
    const s = pairs.find((x) => x.kind === 'section');
    return pairs.length === 2 && p && s && parts[p.n] ? byNumber('section', s.n, p.n) : null;
  }
  if (pairs.length === 1 && named?.part !== undefined && pairs[0].kind === 'section') return byNumber('section', pairs[0].n, named.part);
  if (pairs.length) return null;

  // "go to chemistry", "chemistry section"; on a tick or a number question, "chemistry" alone.
  if (!named) return null;
  if (!moving && !ctx.objective && !(named.said && toks.length > 1)) return null;
  return go(named.first, named.name);

  /** The one part, or the one section of this part, whose name has these words in it. */
  function byTitle(saidWords: string[]): { part?: number; first: number; name: string; said: boolean } | null {
    const said = saidWords.filter((w) => !KIND.has(w));
    const withKind = said.length < saidWords.length;
    if (!said.length || said.every((w) => w.length < 3)) return null;
    const has = (title: string) => {
      const t = words(title);
      const r = words(romanCommandKey(commandKey(title)));
      return said.every((w) => t.includes(w) || r.includes(romanCommandKey(w)));
    };
    const hit = parts.flatMap((p, i) => (!onePart && has(p.title) ? [i] : []));
    if (hit.length === 1) return { part: hit[0], first: parts[hit[0]].first, name: parts[hit[0]].title, said: withKind };
    const sec = parts[ctx.part].sections.filter((s) => has(s.title));
    return hit.length === 0 && sec.length === 1 ? { first: sec[0].first, name: onePart ? sec[0].title : `${parts[ctx.part].title}, ${sec[0].title}`, said: withKind } : null;
  }
}
