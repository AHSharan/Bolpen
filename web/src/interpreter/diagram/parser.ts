import { MAX_GRID, MIN_GRID, SymbolKind } from '@shared/scene';
import { CIRCUIT_PARTS } from './circuit';
import type { DiagramOp, Dir, Pos, Target } from './ops';

// Diagram commands, a small deterministic grammar over words (a token cursor, not one big regex).
// Every command either matches completely or returns a friendly hint. Nothing is guessed.

export type DiagramParse = { ok: true; op: DiagramOp; explanation: string } | { ok: false; hint: string };

// Spoken letter names -> letters (for point names and grid columns).
const LETTER: Record<string, string> = {
  a: 'a', ay: 'a', b: 'b', bee: 'b', be: 'b', c: 'c', see: 'c', sea: 'c', d: 'd', dee: 'd', e: 'e', ee: 'e', f: 'f', eff: 'f', ef: 'f',
  g: 'g', gee: 'g', h: 'h', aitch: 'h', i: 'i', eye: 'i', j: 'j', jay: 'j', k: 'k', kay: 'k', l: 'l', el: 'l', m: 'm', em: 'm', n: 'n', en: 'n',
  o: 'o', oh: 'o', p: 'p', pee: 'p', pea: 'p', q: 'q', queue: 'q', cue: 'q', r: 'r', are: 'r', s: 's', ess: 's', t: 't', tee: 't', tea: 't',
  u: 'u', you: 'u', v: 'v', vee: 'v', w: 'w', x: 'x', ex: 'x', y: 'y', why: 'y', z: 'z', zed: 'z', zee: 'z',
};
const NUMBERS: Record<string, number> = {
  zero: 0, one: 1, two: 2, to: 2, too: 2, three: 3, four: 4, for: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
  thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50,
  sixty: 60, seventy: 70, eighty: 80, ninety: 90, hundred: 100,
};
const ORDINALS: Record<string, number> = { first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9, tenth: 10 };
// Short words that are never point names, even though they look like "AB" or "ABC".
const NOT_NAMES = new Set(
  'as is to of on in at by it an or up so no me my we be do go if us the and for are but not you all any can has its one two six ten was who why how end top mid arc box ray key with from into this that them then than also each side sides long into onto'.split(' '),
);
const UNITS = new Set(['cm', 'centimetre', 'centimetres', 'centimeter', 'centimeters', 'units', 'unit', 'cms', 'squares', 'square', 'boxes']);

const SYMBOLS: [string[], SymbolKind, Partial<{ closed: boolean }>?][] = [
  [['convex', 'lens'], 'convex_lens'],
  [['concave', 'lens'], 'concave_lens'],
  [['concave', 'mirror'], 'concave_mirror'],
  [['convex', 'mirror'], 'convex_mirror'],
  [['plane', 'mirror'], 'plane_mirror'],
  [['mirror'], 'plane_mirror'],
  [['prism'], 'prism'],
  [['open', 'switch'], 'switch', { closed: false }],
  [['closed', 'switch'], 'switch', { closed: true }],
  [['switch'], 'switch', { closed: false }],
  [['open', 'key'], 'key', { closed: false }],
  [['closed', 'key'], 'key', { closed: true }],
  [['plug', 'key'], 'key', { closed: false }],
  [['key'], 'key', { closed: false }],
  [['variable', 'resistor'], 'rheostat'],
  [['variable', 'resistance'], 'rheostat'],
  [['rheostat'], 'rheostat'],
  [['light', 'emitting', 'diode'], 'led'],
  [['led'], 'led'],
  [['diode'], 'diode'],
  [['fuse'], 'fuse'],
  [['capacitor'], 'capacitor'],
  [['condenser'], 'capacitor'],
  [['earth'], 'earth'],
  [['earthing'], 'earth'],
  [['ground'], 'earth'],
  [['galvanometer'], 'galvanometer'],
  [['cell'], 'cell'],
  [['battery'], 'battery'],
  [['resistor'], 'resistor'],
  [['resistance'], 'resistor'],
  [['bulb'], 'bulb'],
  [['lamp'], 'bulb'],
  [['ammeter'], 'ammeter'],
  [['voltmeter'], 'voltmeter'],
];

// Words a numbered shape is called by ("label line 2 as …", "delete circle 1"), with spoken variants.
const SHAPE_WORDS: Record<string, string> = {
  line: 'line', segment: 'line', side: 'line', arrow: 'arrow', ray: 'ray', wire: 'wire', circle: 'circle', oval: 'oval', ellipse: 'oval',
  arc: 'arc', semicircle: 'semicircle', triangle: 'triangle', rectangle: 'rectangle', square: 'square', quadrilateral: 'quadrilateral',
  pentagon: 'pentagon', hexagon: 'hexagon', octagon: 'octagon', polygon: 'polygon', shape: 'shape', cell: 'cell', battery: 'battery',
  resistor: 'resistor', resistance: 'resistor', bulb: 'bulb', lamp: 'bulb', switch: 'switch', key: 'key', ammeter: 'ammeter',
  voltmeter: 'voltmeter', lens: 'lens', mirror: 'mirror', prism: 'prism', rheostat: 'rheostat', diode: 'diode', led: 'led', fuse: 'fuse',
  capacitor: 'capacitor', condenser: 'capacitor', earth: 'earth', galvanometer: 'galvanometer',
};

/** Lower-cased word list plus the original-case words (for label text). */
function words(text: string): { w: string[]; raw: string[] } {
  const prepared = text
    .normalize('NFC')
    .replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x0966))
    .replace(/(\d)\s*,\s*(?=-?\d)/g, '$1 comma ')
    .replace(/,/g, ' ')
    .replace(/=/g, ' equals ')
    .replace(/[()]/g, ' ')
    .replace(/−|–/g, '-')
    .replace(/(\d)\s*°/g, '$1 degrees')
    .replace(/(\d)\s*[x×]\s*(\d)/gi, '$1 by $2')
    .replace(/(^|\s)-(?=\d)/g, '$1minus ')
    .replace(/(\d)(cm)\b/gi, '$1 $2')
    .replace(/[.?!:;]+(\s|$)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  let raw = prepared ? prepared.split(' ') : [];
  raw = splitDoubledRefs(raw);
  raw = dropLeadIn(raw);
  // Chrome often mishears the shape that starts a drawing command ("vowels from H3 to B7" for "oval
  // from H3 to B7"). Only the first word, and only in a drawing, so nothing else is affected.
  if (raw.length > 1 && MISHEARD_SHAPE[raw[0].toLowerCase()]) raw = [MISHEARD_SHAPE[raw[0].toLowerCase()], ...raw.slice(1)];
  return { w: raw.map((x) => x.toLowerCase()), raw };
}

const MISHEARD_SHAPE: Record<string, string> = {
  vowel: 'oval', vowels: 'oval', oral: 'oval', ovel: 'oval', ovals: 'oval', overall: 'oval', 'oval.': 'oval',
  lion: 'line', lane: 'line', lines: 'line', lime: 'line',
  pint: 'point', paint: 'point', points: 'point',
  circles: 'circle', cycle: 'circle', circus: 'circle',
  arrows: 'arrow', aero: 'arrow',
};

// Chrome often hears "A two to B two" as "A22 to B22": "two to" becomes "22". The grid has at most
// 20 rows, so A22 cannot be a square; it is read as A2 followed by "to" (nothing at the very end).
export function splitDoubledRefs(raw: string[]): string[] {
  return raw.flatMap((tok, k) => {
    const m = /^([A-Ta-t])([2-9])\2$/.exec(tok);
    if (!m) return [tok];
    const ref = m[1] + m[2];
    return k < raw.length - 1 && !/^(to|till|and)$/i.test(raw[k + 1]) ? [ref, 'to'] : [ref];
  });
}

// People say "draw a rectangle", "please add the label", "can you make a circle", "I want to draw…".
// These lead-in words carry no drawing meaning, so they are dropped before matching.
const LEAD_INS = [
  'i would like to', "i'd like to", 'i want to', 'go ahead and', 'can you', 'could you', 'would you', 'will you', 'let us', "let's", 'lets',
  'please', 'kindly', 'just', 'now', 'okay', 'ok', 'next', 'then', 'and', 'also', 'bolpen',
].map((p) => p.split(' '));
const VERBS = new Set(['draw', 'make', 'add', 'put', 'place', 'create', 'insert', 'show', 'sketch', 'construct', 'mark', 'give', 'set', 'change', 'resize']);
const ARTICLES = new Set(['a', 'an', 'the', 'me']);

export function dropLeadIn(raw: string[]): string[] {
  let i = 0;
  const lc = (k: number) => raw[k]?.toLowerCase();
  for (let again = true; again && i < raw.length - 1; ) {
    again = false;
    for (const p of LEAD_INS) {
      if (i + p.length < raw.length && p.every((w, k) => lc(i + k) === w)) {
        i += p.length;
        again = true;
        break;
      }
    }
  }
  // "mark point 2 comma 0" and "mark 2 comma 0" keep "mark": it has its own meaning.
  if (VERBS.has(lc(i)!) && lc(i) !== 'mark' && i < raw.length - 1) {
    i++;
    // Drop "a/an/the/me" only when it is an article, not a point named A ("draw A at C3").
    while (ARTICLES.has(lc(i)!) && i < raw.length - 1 && !['at', 'to', 'from', 'on'].includes(lc(i + 1)!)) i++;
  }
  return raw.slice(i);
}

// When nothing matched, point at the right form for the shape the student named.
const SHAPE_HINTS: [RegExp, string][] = [
  [/\b(oval|ellipse)\b/, 'For an oval say "oval from B3 to H7" (the box it fits in), or "oval centre E5 width 6 height 4".'],
  [/\bsquare\b/, 'For a square say "square at B2 side 4", or "square from B2 to F6".'],
  [/\brectangle\b/, 'For a rectangle say "rectangle from B2 to F6" (two opposite corners), or "rectangle at B2 width 5 height 3".'],
  [/\b(semicircle|semi circle|half circle)\b/, 'Say "semicircle centre O radius 3".'],
  [/\barc\b/, 'Say "arc centre O radius 3 from 0 to 90 degrees".'],
  [/\b(pentagon|hexagon|octagon)\b/, 'Say "hexagon centre E5 side 2".'],
  [/\bcircle\b/, 'For a circle say "circle centre E5 radius 3", or "circle centre O radius 3" after putting point O on the grid.'],
  [/\btriangle\b/, 'Say "triangle ABC with sides 5 6 7", or join points with "triangle ABC".'],
  [/\bgrid\b/, `Say "grid 15 by 15" (up to ${MAX_GRID}), "bigger grid", or "hide the grid".`],
  [/\b(line|segment)\b/, 'Say "line from A to B", "line AB" or "line AB 5 centimetres".'],
  [/\barrow\b/, 'Say "arrow from A to B".'],
  [/\bangle\b/, 'Say "angle ABC 60 degrees", or "mark angle ABC".'],
  [/\b(label|write)\b/, 'Say "label A nucleus", "label line 1 as mirror", "label it heart" or "write aorta at D4".'],
  [/\bpoint\b/, 'Say "point P at C3". Columns are letters, rows are numbers.'],
  [/\b(plot|graph|axes|axis)\b/, 'Say "draw axes", then "plot y equals x square minus 4".'],
  [/\b(connect|series|parallel|across|circuit)\b/, 'Place the parts, like "cell at C7" and "resistor to the right of the cell", then say "connect them in series", or "voltmeter across the resistor".'],
  [/\b(wire|cell|battery|resistor|bulb|ammeter|voltmeter|galvanometer|switch|rheostat|diode|led|fuse|capacitor|earth)\b/, 'Say "resistor at E3", or "resistor to the right of the cell", to place a part.'],
  [/\b(lens|mirror|prism)\b/, 'Say "convex lens at F5" or "principal axis".'],
  [/\b(box|diamond|flowchart)\b/, 'Say "box A start", then "arrow A to B".'],
];

function shapeHint(words: string[]): string | null {
  const s = words.join(' ');
  return SHAPE_HINTS.find(([re]) => re.test(s))?.[1] ?? null;
}

class Cursor {
  i = 0;
  constructor(
    public w: string[],
    public raw: string[],
  ) {}
  get done() {
    return this.i >= this.w.length;
  }
  peek(k = 0) {
    return this.w[this.i + k];
  }
  /** Consumes one of the given words (or word sequences like "centre of"). */
  eat(...options: string[]): boolean {
    // The longest option that matches wins ("line segment" over "line", "with corners at" over "with corners").
    let best = 0;
    for (const o of options) {
      const parts = o.split(' ');
      if (parts.length > best && parts.every((p, k) => this.w[this.i + k] === p)) best = parts.length;
    }
    this.i += best;
    return best > 0;
  }
  /** Looks for one of the words without consuming it. */
  at(...options: string[]): boolean {
    const save = this.i;
    const hit = this.eat(...options);
    this.i = save;
    return hit;
  }
  skip(...options: string[]) {
    while (this.eat(...options));
  }
  /** A number: digits, words, "minus", "point five". */
  num(): number | null {
    const start = this.i;
    let sign = 1;
    if (this.eat('minus', 'negative')) sign = -1;
    const t = this.peek();
    let v: number | null = null;
    if (t !== undefined && /^-?\d+(\.\d+)?$/.test(t)) {
      v = Number(t);
      this.i++;
    } else if (t !== undefined && t in NUMBERS && !(t === 'to' || t === 'for' || t === 'too')) {
      v = NUMBERS[t];
      this.i++;
      const u = this.peek();
      if (v >= 20 && v % 10 === 0 && u && NUMBERS[u] !== undefined && NUMBERS[u] < 10 && !['to', 'for', 'too'].includes(u)) {
        v += NUMBERS[u];
        this.i++;
      }
    } else if (t === 'half' || t === 'a' && this.peek(1) === 'half') {
      this.i += t === 'a' ? 2 : 1;
      v = 0.5;
    }
    if (v === null) {
      this.i = start;
      return null;
    }
    if (this.eat('point')) {
      const d = this.peek();
      const digit = d !== undefined && /^\d+$/.test(d) ? d : d !== undefined && NUMBERS[d] !== undefined && NUMBERS[d] < 10 ? String(NUMBERS[d]) : null;
      if (digit === null) {
        this.i = start;
        return null;
      }
      this.i++;
      v = Number(`${v}.${digit}`);
    } else if (this.eat('and a half', 'and half')) v += 0.5;
    return sign * v;
  }
  /** A whole number counted in words or digits, including ordinals ("first", "2nd"). */
  count(): number | null {
    const t = this.peek();
    if (t && ORDINALS[t]) {
      this.i++;
      return ORDINALS[t];
    }
    if (t && /^\d+(st|nd|rd|th)$/.test(t)) {
      this.i++;
      return parseInt(t, 10);
    }
    const save = this.i;
    const n = this.num();
    if (n !== null && Number.isInteger(n) && n > 0) return n;
    this.i = save;
    return null;
  }
  /** A single letter name, said as "P", "pee", "point P". */
  letter(): string | null {
    const t = this.peek();
    if (t && LETTER[t]) {
      this.i++;
      return LETTER[t].toUpperCase();
    }
    return null;
  }
  /** Several point names: "AB", "A B", "a b c". Ordinary words ("as", "the") are never names. */
  names(count: number): string[] | null {
    const start = this.i;
    const t = this.peek();
    if (t && new RegExp(`^[a-z]{${count}}$`).test(t) && !NOT_NAMES.has(t)) {
      this.i++;
      return t.toUpperCase().split('');
    }
    const out: string[] = [];
    for (let k = 0; k < count; k++) {
      const l = this.letter();
      if (!l) {
        this.i = start;
        return null;
      }
      out.push(l);
    }
    return out;
  }
  /** Three to eight point names in one word ("ABCD") or spelled out. */
  manyNames(min = 3, max = 8): string[] | null {
    const t = this.peek();
    // Corner names are different letters ("ABCD"), so words like "centre" never count.
    if (t && new RegExp(`^[a-z]{${min},${max}}$`).test(t) && new Set(t).size === t.length && !SHAPE_WORDS[t] && !NUMBERS[t] && !NOT_NAMES.has(t)) {
      this.i++;
      return t.toUpperCase().split('');
    }
    const start = this.i;
    const out: string[] = [];
    while (out.length < max) {
      const t2 = this.peek();
      if (!t2 || t2.length > 1 || !LETTER[t2]) break;
      out.push(this.letter()!);
    }
    if (out.length >= min) return out;
    this.i = start;
    return null;
  }
  /** Grid reference: "c3", "c 3", "see 3", "c three". Columns A–T, rows 1–20 (checked against the grid later). */
  ref(): string | null {
    const t = this.peek();
    if (!t) return null;
    const m = /^([a-t])(\d{1,2})$/.exec(t);
    if (m && Number(m[2]) >= 1 && Number(m[2]) <= MAX_GRID) {
      this.i++;
      return `${m[1].toUpperCase()}${Number(m[2])}`;
    }
    const l = LETTER[t];
    if (l && /[a-t]/.test(l)) {
      const save = this.i;
      this.i++;
      const n = this.num();
      if (n !== null && Number.isInteger(n) && n >= 1 && n <= MAX_GRID) return `${l.toUpperCase()}${n}`;
      this.i = save;
    }
    return null;
  }
  /** A position: grid ref, "x comma y" coordinates, or an existing point name. */
  pos(): Pos | null {
    this.eat('square', 'the square', 'box');
    const r = this.ref();
    if (r) return { ref: r };
    const save = this.i;
    this.eat('point');
    const x = this.num();
    if (x !== null) {
      if (this.eat('comma', 'and')) {
        const y = this.num();
        if (y !== null) return { x, y };
      }
      this.i = save;
      return null;
    }
    const name = this.letter();
    if (name) return { point: name };
    this.i = save;
    return null;
  }
  /** Optional word between two places: "to", "and", or nothing at all ("from B2 F6"). */
  sep(): void {
    if (this.eat('up to', 'to', 'and', 'till', 'until', 'through', 'with')) return;
    // "two to" sometimes arrives as a stray "2" before the next grid square.
    const t = this.peek();
    const next = this.w[this.i + 1];
    if ((t === '2' || t === 'two' || t === 'too') && next && /^[a-t](\d{1,2})?$/.test(next)) this.i++;
  }
  unitWord() {
    for (const u of UNITS) if (this.eat(u)) return true;
    return false;
  }
  /** A length: "3", "3 cm", "3 centimetres long". */
  length(): number | null {
    const n = this.num();
    if (n === null) return null;
    this.unitWord();
    this.eat('long', 'wide', 'high', 'tall');
    return n;
  }
  /**
   * What a label or delete refers to: "it", "line 2", "the resistor", "circle O", "line AB",
   * "point A", "A", or a grid square.
   */
  target(): Target | null {
    const start = this.i;
    if (this.eat('it', 'that', 'this', 'the last one', 'last one', 'the last shape', 'last shape', 'the last thing', 'what i just drew')) return { last: true };
    this.eat('the');
    // "the last line", "the last circle": the newest one of that kind.
    if ((this.peek() === 'last' || this.peek() === 'latest' || this.peek() === 'previous') && SHAPE_WORDS[this.peek(1) ?? '']) {
      this.i += 2;
      return { shape: SHAPE_WORDS[this.w[this.i - 1]], n: -1 };
    }
    // "the first line", "the second circle"
    const ord = ORDINALS[this.peek() ?? ''];
    if (ord && SHAPE_WORDS[this.peek(1) ?? '']) {
      this.i += 2;
      return { shape: SHAPE_WORDS[this.w[this.i - 1]], n: ord };
    }
    const sw = this.peek();
    if (sw && SHAPE_WORDS[sw]) {
      this.i++;
      const word = SHAPE_WORDS[sw];
      if (['line', 'arrow', 'ray', 'wire'].includes(word)) {
        const pair = this.names(2);
        if (pair) return { segment: [pair[0], pair[1]] };
      }
      this.eat('number', 'no');
      const n = this.count();
      if (n !== null) return { shape: word, n };
      if (word === 'circle' || word === 'oval' || word === 'arc' || word === 'semicircle') {
        const save = this.i;
        this.eat('centre', 'center', 'with centre', 'with center');
        const l = this.letter();
        if (l) return { shape: word, center: l };
        this.i = save;
      }
      return { shape: word };
    }
    if (this.eat('point')) {
      const l = this.letter();
      if (l) return { point: l };
      this.i = start;
      return null;
    }
    if (this.eat('at', 'on', 'in')) {
      const p = this.pos();
      if (p) return p;
      this.i = start;
      return null;
    }
    const r = this.ref();
    if (r) return { ref: r };
    const l = this.letter();
    if (l) return { point: l };
    this.i = start;
    return null;
  }
  /** Everything left, in the student's own words and case. */
  rest(): string {
    const text = this.raw.slice(this.i).join(' ');
    this.i = this.w.length;
    return text.replace(/\s*\bcomma\b\s*/g, ', ').trim();
  }
}

const fmt = (n: number) => String(Math.round(n * 100) / 100);
const DIR_TEXT: Record<Dir, string> = { right: 'to the right of', left: 'to the left of', above: 'above', below: 'below' };
export const posText = (p: Pos): string =>
  'ref' in p
    ? p.ref
    : 'point' in p
      ? `point ${p.point}`
      : 'rel' in p
        ? `${p.by !== undefined ? `${fmt(p.by)} ${p.by === 1 ? 'square' : 'squares'} ` : ''}${DIR_TEXT[p.rel]} ${targetText(p.of)}`
        : 'between' in p
          ? `between ${targetText(p.between[0])} and ${targetText(p.between[1])}`
          : `(${p.x}, ${p.y})`;
export function targetText(t: Target): string {
  if ('last' in t) return 'what you drew last';
  if ('segment' in t) return `line ${t.segment.join('')}`;
  if ('shape' in t) return t.center ? `${t.shape} ${t.center}` : t.n ? `${t.shape} ${t.n}` : `the ${t.shape}`;
  return posText(t);
}
const ok = (op: DiagramOp, explanation: string): DiagramParse => ({ ok: true, op, explanation });

type Rule = (c: Cursor) => DiagramParse | null;

const DIRS: [string[], Dir][] = [
  [['to the right of', 'on the right of', 'on the right side of', 'to the right side of', 'right of', 'right side of', 'next to', 'beside'], 'right'],
  [['to the left of', 'on the left of', 'on the left side of', 'to the left side of', 'left of', 'left side of'], 'left'],
  [['above', 'over', 'on top of', 'up from', 'higher than'], 'above'],
  [['below', 'under', 'underneath', 'beneath', 'down from', 'lower than'], 'below'],
];
// Said without "of …": from the last thing drawn ("resistor to the right"), or a move ("2 squares up").
const BARE_DIRS: [string[], Dir][] = [
  [['to the right', 'on the right', 'right', 'rightwards', 'right side'], 'right'],
  [['to the left', 'on the left', 'left', 'leftwards', 'left side'], 'left'],
  [['above', 'up', 'upwards', 'higher', 'on top'], 'above'],
  [['below', 'down', 'downwards', 'lower', 'underneath', 'beneath'], 'below'],
];

/** "to the right of the cell", "2 squares below it", "between B5 and H5", "to the right" (of the last thing drawn). */
function place(c: Cursor): Pos | null {
  const save = c.i;
  if (c.eat('between', 'in between', 'midway between', 'halfway between')) {
    const a = c.target();
    if (a && c.eat('and')) {
      const b = c.target();
      if (b) return { between: [a, b] };
    }
    c.i = save;
    return null;
  }
  let by: number | undefined;
  const n = c.num();
  if (n !== null) {
    if (!c.unitWord()) {
      c.i = save;
      return null;
    }
    by = n;
  }
  const afterDistance = c.i;
  for (const [ws, rel] of DIRS) {
    if (!c.eat(...ws)) continue;
    const of = c.target();
    if (of) return by === undefined ? { rel, of } : { rel, of, by };
    c.i = afterDistance;
    break;
  }
  for (const [ws, rel] of BARE_DIRS) {
    if (!c.eat(...ws)) continue;
    if (c.done) return by === undefined ? { rel, of: { last: true } } : { rel, of: { last: true }, by };
    break;
  }
  c.i = save;
  return null;
}

/** "2 squares right", "up 3", "right by 2", "left": a move by so many squares (1 when not said). Must end the command. */
function delta(c: Cursor): { dx: number; dy: number } | null {
  const save = c.i;
  c.eat('by');
  let n = c.num();
  if (n !== null) c.unitWord();
  let dir: Dir | null = null;
  for (const [ws, d] of BARE_DIRS) {
    if (c.eat(...ws)) {
      dir = d;
      break;
    }
  }
  if (!dir) {
    c.i = save;
    return null;
  }
  if (n === null) {
    c.eat('by');
    n = c.num();
    if (n !== null) c.unitWord();
  }
  if (!c.done || (n !== null && n <= 0)) {
    c.i = save;
    return null;
  }
  const k = n ?? 1;
  return { dx: dir === 'right' ? k : dir === 'left' ? -k : 0, dy: dir === 'above' ? k : dir === 'below' ? -k : 0 };
}

const deltaText = (d: { dx: number; dy: number }) => {
  const parts: string[] = [];
  const sq = (n: number) => `${fmt(Math.abs(n))} ${Math.abs(n) === 1 ? 'square' : 'squares'}`;
  if (d.dx) parts.push(`${sq(d.dx)} ${d.dx > 0 ? 'right' : 'left'}`);
  if (d.dy) parts.push(`${sq(d.dy)} ${d.dy > 0 ? 'up' : 'down'}`);
  return parts.join(' and ');
};

const article = (w: string) => (/^[aeiou]/i.test(w) && w !== 'LED' ? 'an' : 'a');
const symbolWords = (c: Cursor): { kind: SymbolKind; name: string } | null => {
  for (const [ws, kind] of SYMBOLS) if (c.eat(ws.join(' '))) return { kind, name: ws.join(' ') };
  return null;
};

/** The circuit rules come first: "connect" and "wire" also start a plain wire between two points. */
const CIRCUIT_RULES: Rule[] = [
  // complete the circuit · connect them in series · connect the cell, the resistor and the bulb in series · connect the cell to the resistor
  (c) => {
    if (c.eat('complete the circuit', 'close the circuit', 'complete the loop', 'close the loop', 'finish the circuit', 'complete circuit'))
      return c.done ? ok({ op: 'connect', loop: true }, 'joined the parts into one loop with wires') : null;
    if (!c.eat('connect', 'join', 'wire', 'wire up', 'link', 'hook up')) return null;
    if (c.eat('them', 'all', 'everything', 'all of them', 'all the parts', 'all parts', 'the parts', 'all components', 'all the components', 'the components', 'it all', 'the circuit', 'all the things')) {
      c.eat('up', 'together');
      c.eat('in series', 'in a series', 'in a loop', 'in one loop', 'into a loop', 'in a series circuit', 'in series connection', 'one after another', 'one after the other');
      if (!c.done) return null;
      return ok({ op: 'connect', loop: true }, 'joined every part in series, in the order you drew them');
    }
    const parts: Target[] = [];
    let pair = false;
    while (!c.done) {
      const save = c.i;
      const t = c.target();
      if (!t || !('shape' in t || 'last' in t)) {
        c.i = save;
        break;
      }
      parts.push(t);
      if (c.eat('to', 'with', 'and to')) pair = true;
      else c.eat('and', 'then', 'comma');
    }
    // "connect A to B" with points is a wire, drawn by the line rule.
    if (parts.length < 2) return null;
    const series = c.eat('in series', 'in a series', 'in a loop', 'in one loop', 'into a loop', 'in series with each other');
    if (!c.done) return null;
    const loop = series || (!pair && parts.length > 2);
    const names = parts.map((t) => targetText(t).replace(/^the /, ''));
    const list = names.length > 2 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names.join(loop ? ' and ' : ' to ');
    return ok({ op: 'connect', parts, loop }, loop ? `connected the ${list} in series` : `wired the ${list}`);
  },

  // voltmeter across the resistor · connect a voltmeter in parallel with the bulb
  (c) => {
    c.eat('connect', 'wire', 'join', 'attach');
    c.eat('a', 'an', 'the');
    const sym = symbolWords(c);
    if (!sym || !CIRCUIT_PARTS.has(sym.kind)) return null;
    if (!c.eat('across', 'across the ends of', 'in parallel with', 'in parallel to', 'in parallel across', 'parallel to', 'parallel with', 'parallel across')) return null;
    const t = c.target();
    if (!t || !c.done) return { ok: false, hint: `Say which part, like "${sym.name} across the resistor".` };
    return ok({ op: 'across', symbol: sym.kind, target: t }, `connected ${article(sym.name)} ${sym.name} across ${targetText(t)}`);
  },
];

/** Moving, resizing and turning what is already drawn. */
const EDIT_RULES: Rule[] = [
  // make it bigger · make the circle smaller · enlarge circle 1
  (c) => {
    const lead = c.eat('enlarge', 'increase', 'grow') ? 'bigger' : c.eat('shrink', 'reduce', 'decrease') ? 'smaller' : null;
    const t = c.target();
    if (!t || 'point' in t || 'ref' in t || 'x' in t) return null;
    let change: 'bigger' | 'smaller' | null = lead;
    if (!change)
      change = c.eat('bigger', 'larger', 'a bit bigger', 'a little bigger', 'slightly bigger', 'a bit larger', 'bigger please')
        ? 'bigger'
        : c.eat('smaller', 'a bit smaller', 'a little smaller', 'slightly smaller', 'smaller please')
          ? 'smaller'
          : null;
    else c.eat('size', 'in size');
    if (!change || !c.done) return null;
    return ok({ op: 'resize', target: t, change }, `made ${targetText(t)} ${change}`);
  },
  // make the resistor vertical · turn it · rotate the bulb · stand it up · make it horizontal
  (c) => {
    const turn = c.eat('turn', 'rotate', 'flip', 'stand', 'turn round', 'turn around');
    const t = c.target();
    if (!t || 'point' in t || 'ref' in t || 'x' in t) return null;
    let vertical: boolean | undefined;
    if (c.eat('vertical', 'vertically', 'upright', 'standing', 'up', 'standing up', 'straight up', 'up and down')) vertical = true;
    else if (c.eat('horizontal', 'horizontally', 'flat', 'lying down', 'sideways', 'on its side', 'across')) vertical = false;
    else if (!turn) return null;
    c.eat('around', 'round', 'by 90 degrees', '90 degrees');
    if (!c.done) return null;
    const how = vertical === undefined ? 'turned' : vertical ? 'stood upright' : 'laid flat';
    return ok(vertical === undefined ? { op: 'orient', target: t } : { op: 'orient', target: t, vertical }, `${how} ${targetText(t)}`);
  },
];

/** "centre E5", "centred at O", "at E5", "O": the centre of a round shape. */
function centre(c: Cursor): Pos | null {
  const save = c.i;
  if (c.eat('with centre', 'with center', 'centre at', 'center at', 'centred at', 'centered at', 'centre', 'center', 'centred on', 'centered on', 'at', 'around', 'about')) {
    c.eat('point');
    const p = c.pos();
    if (p) return p;
    c.i = save;
    return null;
  }
  // "circle O radius 3": a lone letter right after the shape word.
  const t = c.peek();
  if (t && t.length === 1 && LETTER[t] && ['radius', 'of', 'with', 'diameter', 'width', 'radii'].includes(c.peek(1) ?? '')) return { point: c.letter()! };
  return null;
}

/** "radius 3", "of radius 3", "diameter 6" -> radius. */
function radius(c: Cursor): number | null {
  const save = c.i;
  c.eat('and', 'with', 'of');
  if (c.eat('radius', 'a radius of', 'radius of', 'radius is')) {
    const r = c.length();
    if (r !== null) return r;
  } else if (c.eat('diameter', 'a diameter of', 'diameter of')) {
    const d = c.length();
    if (d !== null) return d / 2;
  }
  c.i = save;
  return null;
}

/** Centre and radius in either order: "centre O radius 3", "radius 3 centre O", "of radius 3 at E5". */
function centreAndRadius(c: Cursor): { center: Pos | null; r: number | null } {
  let center = centre(c);
  const r = radius(c);
  c.eat('and', 'with');
  if (!center) center = centre(c);
  return { center, r };
}

const RULES: Rule[] = [
  // point P at C3 · focus F at H5 · mark point P at 2 comma 0 · point at C3 · point called P at C3 · mark P at C3
  (c) => {
    const kind = c.eat('focus')
      ? 'focus'
      : c.eat('point', 'mark point', 'put point', 'plot point', 'draw point', 'dot', 'mark a point', 'a point', 'mark the point', 'plot the point', 'the point', 'a dot')
        ? 'point'
        : null;
    if (!kind) {
      // "mark P at C3", "P at C3" is too risky on its own; "mark" makes it clear.
      if (!c.eat('mark', 'plot')) return null;
      const l = c.letter();
      if (!l || !c.eat('at', 'on', 'in')) return null;
      const at = c.pos();
      return at && c.done ? ok({ op: 'point', name: l, at }, `placed point ${l} at ${posText(at)}`) : null;
    }
    const save = c.i;
    // "mark point 2 comma 0" (no name)
    const x = c.num();
    if (x !== null && c.eat('comma', 'and')) {
      const y = c.num();
      if (y !== null && c.done) return ok({ op: 'mark', x, y }, `marked the point (${x}, ${y})`);
    }
    c.i = save;
    // "point at C3": a dot without a letter.
    if (c.eat('at', 'on', 'in')) {
      const at = c.pos();
      if (!at) return { ok: false, hint: 'Use a grid square, like "point at C3", or coordinates like "2 comma 0".' };
      let name: string | null = null;
      if (c.eat('called', 'named', 'and call it', 'and name it')) name = c.letter();
      if (!c.done) return null;
      if (name) return ok({ op: 'point', name, at }, `placed point ${name} at ${posText(at)}`);
      return ok({ op: 'point', name: '', at }, `placed a point at ${posText(at)}`);
    }
    c.eat('called', 'named');
    const name = c.letter();
    if (!name) return { ok: false, hint: 'Say a one-letter name, like "point P at C3", or "point at C3".' };
    if (c.done) return { ok: false, hint: `Where should point ${name} go? Say "point ${name} at C3".` };
    const beside = place(c);
    if (beside) return c.done ? ok({ op: 'point', name, at: beside }, `placed point ${name} ${posText(beside)}`) : null;
    if (!c.eat('at', 'on', 'in')) return null;
    const at = c.pos();
    if (!at || !c.done) return { ok: false, hint: 'Use a grid square, like C3 (A1 to J10 unless you change the grid), or coordinates like "2 comma 0".' };
    return ok({ op: 'point', name, at }, `placed point ${name} at ${posText(at)}`);
  },
  (c) => {
    if (!c.eat('mark')) return null;
    const x = c.num();
    if (x === null || !c.eat('comma', 'and')) return null;
    const y = c.num();
    if (y === null || !c.done) return null;
    return ok({ op: 'mark', x, y }, `marked the point (${x}, ${y})`);
  },

  // grid 15 by 12 · grid size 15 · bigger grid · hide the grid · 15 by 15 grid
  (c) => {
    const lead = c.num();
    if (lead !== null) {
      if (!c.eat('by')) return null;
      const r = c.num();
      if (r === null || !c.eat('grid')) return null;
      return gridOp(lead, r, c);
    }
    if (c.eat('hide grid', 'hide the grid', 'remove the grid', 'remove grid', 'no grid', 'grid off', 'turn off the grid')) return c.done ? ok({ op: 'grid', hidden: true }, 'hid the grid') : null;
    if (c.eat('show grid', 'show the grid', 'grid on', 'bring back the grid', 'turn on the grid')) return c.done ? ok({ op: 'grid', hidden: false }, 'showed the grid') : null;
    if (c.eat('bigger grid', 'larger grid', 'more squares', 'a bigger grid', 'a larger grid')) return c.done ? ok({ op: 'grid', change: 'bigger' }, 'made the grid bigger') : null;
    if (c.eat('smaller grid', 'fewer squares', 'a smaller grid')) return c.done ? ok({ op: 'grid', change: 'smaller' }, 'made the grid smaller') : null;
    if (!c.eat('grid', 'the grid')) return null;
    if (c.eat('bigger', 'larger', 'more')) return c.done ? ok({ op: 'grid', change: 'bigger' }, 'made the grid bigger') : null;
    if (c.eat('smaller', 'less', 'fewer')) return c.done ? ok({ op: 'grid', change: 'smaller' }, 'made the grid smaller') : null;
    c.skip('size', 'of size', 'to', 'of', 'is', 'should be', 'as', 'be');
    const a = c.num();
    if (a === null) return { ok: false, hint: `Say "grid 15 by 15", up to ${MAX_GRID} by ${MAX_GRID}.` };
    c.eat('columns', 'column', 'wide', 'across');
    c.eat('by', 'and', 'times');
    const b = c.num();
    c.eat('rows', 'row', 'high', 'down');
    return gridOp(a, b ?? a, c);
  },

  // line AB 5 centimetres · line BC 6 centimetres along that ray
  (c) => {
    if (!c.eat('line', 'draw line', 'segment', 'line segment')) return null;
    const pair = c.names(2);
    if (!pair) return null;
    c.eat('of', 'of length', 'with length', 'length', 'equal to', 'equals', 'is');
    const len = c.num();
    if (len === null) return null;
    c.unitWord();
    c.eat('long');
    if (c.eat('along that ray', 'along the ray', 'on that ray', 'on the ray')) {
      if (!c.done) return null;
      return ok({ op: 'along_ray', a: pair[0], b: pair[1], length: len }, `drew ${pair.join('')} = ${len} cm along the ray`);
    }
    if (!c.done) return null;
    return ok({ op: 'segment_len', a: pair[0], b: pair[1], length: len }, `drew line ${pair.join('')} = ${len} cm`);
  },

  // line from A to B · line AB · arrow from A to B · ray from A to B · wire from B2 to F2 · join A and B · line between A and B · dashed line AB
  (c) => {
    const style = c.eat('dashed line', 'dotted line', 'broken line', 'dashed', 'dotted')
      ? 'dashed'
      : c.eat('line', 'draw line', 'draw a line', 'segment', 'line segment', 'join', 'a line', 'straight line')
        ? 'line'
        : c.eat('arrow', 'draw arrow', 'draw an arrow', 'an arrow')
          ? 'arrow'
          : c.eat('ray', 'draw ray', 'light ray', 'a ray')
            ? 'ray'
            : c.eat('wire', 'draw wire', 'connect', 'a wire')
              ? 'wire'
              : null;
    if (!style) return null;
    const save = c.i;
    const pair = c.names(2);
    if (pair && c.done) return ok({ op: 'segment', from: { point: pair[0] }, to: { point: pair[1] }, style }, `drew ${style === 'dashed' ? 'dashed line' : style} ${pair.join('')}`);
    c.i = save;
    c.eat('from', 'between', 'joining', 'connecting');
    const from = c.pos();
    if (!from) return { ok: false, hint: `Say "${style === 'dashed' ? 'dashed line' : style} from A to B" or "${style} from C3 to F3".` };
    c.sep();
    const to = c.pos();
    if (!to) return { ok: false, hint: `Say where it ends, like "${style} from ${posText(from)} to F3".` };
    let label: string | undefined;
    if (c.eat('label', 'labelled', 'labeled', 'saying', 'and label it', 'labelled as', 'labeled as', 'called')) {
      c.eat('as');
      label = c.rest();
    }
    if (!c.done) return null;
    const what = style === 'line' ? 'a line' : style === 'dashed' ? 'a dashed line' : `${/^[aeiou]/.test(style) ? 'an' : 'a'} ${style}`;
    // "arrow A to B label yes" between flowchart boxes is decided when applied.
    return ok({ op: 'segment', from, to, style, label }, `drew ${what} from ${posText(from)} to ${posText(to)}`);
  },

  // circle centre O radius 3 · circle at E5 radius 3 · circle of radius 3 centred at E5 · circle O radius 3 · circle centre E5 diameter 6
  (c) => {
    if (!c.eat('circle', 'draw circle', 'draw a circle')) return null;
    c.eat('with');
    const { center, r } = centreAndRadius(c);
    if (!center) return { ok: false, hint: 'Say "circle centre E5 radius 3", or "circle centre O radius 3".' };
    if (r === null) return { ok: false, hint: 'Say the radius, like "radius 3".' };
    if (r <= 0 || !c.done) return { ok: false, hint: 'The radius should be a number, like "radius 3".' };
    return ok({ op: 'circle', center, radius: r }, `drew a circle, centre ${posText(center)}, radius ${fmt(r)}`);
  },

  // oval from B3 to H7 · oval centre E5 width 6 height 4 · ellipse centre O radii 3 and 2
  (c) => {
    if (!c.eat('oval', 'ellipse', 'an oval', 'an ellipse')) return null;
    c.eat('with');
    if (c.eat('from', 'between', 'inside', 'in the box', 'filling') || /^[a-t]\d/.test(c.peek() ?? '')) {
      const from = c.pos();
      if (!from) return { ok: false, hint: 'Say "oval from B3 to H7", the two corners of the box the oval fits in.' };
      c.sep();
      const to = c.pos();
      if (!to || !c.done) return { ok: false, hint: 'Say "oval from B3 to H7", the two corners of the box the oval fits in.' };
      return ok({ op: 'ellipse', box: [from, to] }, `drew an oval from ${posText(from)} to ${posText(to)}`);
    }
    const center = centre(c);
    if (!center) return null; // "oval A start" is a flowchart box
    c.eat('and', 'with');
    let w: number | null = null;
    let h: number | null = null;
    if (c.eat('radii', 'radius', 'with radii')) {
      const a = c.length();
      c.eat('and', 'by', 'comma');
      const b = c.length();
      if (a === null || b === null) return { ok: false, hint: 'Say two radii, like "radii 3 and 2".' };
      w = a * 2;
      h = b * 2;
    } else {
      for (let k = 0; k < 2; k++) {
        c.eat('and', 'with', 'comma');
        if (c.eat('width', 'wide', 'horizontal width', 'length')) w = c.length();
        else if (c.eat('height', 'high', 'vertical height', 'breadth')) h = c.length();
        else if (c.eat('horizontal radius')) w = (c.length() ?? NaN) * 2;
        else if (c.eat('vertical radius')) h = (c.length() ?? NaN) * 2;
      }
    }
    if (w === null || h === null || !(w > 0) || !(h > 0) || !c.done) return { ok: false, hint: 'Say "oval centre E5 width 6 height 4", or "oval from B3 to H7".' };
    return ok({ op: 'ellipse', center, rx: w / 2, ry: h / 2 }, `drew an oval, centre ${posText(center)}, ${fmt(w)} wide and ${fmt(h)} high`);
  },

  // semicircle centre O radius 3 (facing down) · arc centre O radius 3 from 0 to 90 degrees
  (c) => {
    const semi = c.eat('semicircle', 'semi circle', 'half circle', 'a semicircle');
    if (!semi && !c.eat('arc', 'an arc')) return null;
    c.eat('with');
    const { center, r } = centreAndRadius(c);
    const word = semi ? 'semicircle' : 'arc';
    if (!center || r === null || r <= 0) return { ok: false, hint: semi ? 'Say "semicircle centre O radius 3".' : 'Say "arc centre O radius 3 from 0 to 90 degrees".' };
    if (semi) {
      let start = 0;
      if (c.eat('facing down', 'downwards', 'lower half', 'the lower half', 'below', 'bottom half', 'down')) start = 180;
      else if (c.eat('facing left', 'left half', 'left')) start = 90;
      else if (c.eat('facing right', 'right half', 'right')) start = 270;
      else c.eat('facing up', 'upper half', 'upwards', 'up', 'top half');
      if (!c.done) return null;
      return ok({ op: 'arc', center, radius: r, start, end: start + 180, semicircle: true }, `drew a semicircle, centre ${posText(center)}, radius ${fmt(r)}`);
    }
    c.eat('and');
    if (!c.eat('from')) return { ok: false, hint: 'Say the angles, like "from 0 to 90 degrees".' };
    const a = c.num();
    c.eat('degrees', 'degree');
    c.sep();
    const b = c.num();
    c.eat('degrees', 'degree');
    if (a === null || b === null || !c.done || a === b) return { ok: false, hint: 'Say the angles, like "from 0 to 90 degrees".' };
    return ok({ op: 'arc', center, radius: r, start: a, end: b }, `drew an ${word}, centre ${posText(center)}, radius ${fmt(r)}, from ${a}° to ${b}°`);
  },

  // rectangle from B2 to F6 · rectangle ABCD from B2 to F6 · rectangle at B2 width 5 height 3 · rectangle 5 by 3 at B2
  // square at B2 side 4 · square from B2 to F6 · square ABCD side 4 at B2
  (c) => {
    const square = c.eat('square', 'a square');
    if (!square && !c.eat('rectangle', 'draw rectangle', 'box from', 'a rectangle')) return null;
    const word = square ? 'square' : 'rectangle';
    const names = c.manyNames(4, 4) ?? undefined;
    c.eat('with');
    // "rectangle 5 by 3 at B2"
    const save = c.i;
    const w0 = c.num();
    if (w0 !== null && c.eat('by')) {
      const h0 = c.num();
      c.unitWord();
      c.eat('at', 'from', 'starting at', 'with corner at', 'corner');
      const at = c.pos();
      if (h0 === null || !at || !c.done) return { ok: false, hint: `Say "${word} 5 by 3 at B2".` };
      return ok({ op: 'rect_size', at, width: w0, height: h0, names, square: square || undefined }, `drew a ${fmt(w0)} by ${fmt(h0)} ${word} from ${posText(at)}`);
    }
    c.i = save;
    // "square of side 4 at B2"
    let side: number | null = null;
    if (c.eat('of side', 'side', 'sides', 'side length', 'of length')) side = c.length();
    c.eat('from', 'between', 'at', 'starting at', 'with corner at', 'with corners', 'corners', 'with corners at', 'corners at', 'corner at', 'corner', 'on', 'with opposite corners', 'opposite corners', 'opposite corners at');
    const from = c.pos();
    if (!from) return { ok: false, hint: square ? 'Say "square at B2 side 4", or "square from B2 to F6".' : 'Say "rectangle from B2 to F6", or "rectangle at B2 width 5 height 3".' };
    c.eat('and', 'with', 'comma');
    if (square && side === null && c.eat('side', 'of side', 'sides', 'side length', 'length')) side = c.length();
    if (side !== null) {
      if (!c.done) return null;
      return ok({ op: 'rect_size', at: from, width: side, height: side, square: true, names }, `drew a square of side ${fmt(side)} from ${posText(from)}`);
    }
    if (c.at('width', 'length', 'height', 'breadth', 'wide')) {
      let w: number | null = null;
      let h: number | null = null;
      for (let k = 0; k < 2; k++) {
        c.eat('and', 'with', 'comma');
        if (c.eat('width', 'length', 'wide')) w = c.length();
        else if (c.eat('height', 'breadth', 'high', 'tall')) h = c.length();
      }
      if (w === null || h === null || !c.done) return { ok: false, hint: `Say "${word} at B2 width 5 height 3".` };
      return ok({ op: 'rect_size', at: from, width: w, height: h, square: square || undefined, names }, `drew a ${fmt(w)} by ${fmt(h)} ${word} from ${posText(from)}`);
    }
    c.sep();
    const to = c.pos();
    if (!to || !c.done) return { ok: false, hint: square ? 'Say "square at B2 side 4", or "square from B2 to F6".' : 'Say "rectangle from B2 to F6".' };
    return ok({ op: 'rectangle', from, to, square: square || undefined, names }, `drew a ${word} from ${posText(from)} to ${posText(to)}`);
  },

  // hexagon centre E5 side 2 · regular pentagon centre E5 radius 2
  (c) => {
    c.eat('regular', 'a regular');
    const sides = c.eat('pentagon') ? 5 : c.eat('hexagon') ? 6 : c.eat('octagon') ? 8 : null;
    if (!sides) return null;
    const word = sides === 5 ? 'pentagon' : sides === 6 ? 'hexagon' : 'octagon';
    // "pentagon ABCDE" joins named points.
    const before = c.i;
    const names = c.manyNames(sides, sides);
    if (names && c.done) return ok({ op: 'polygon', names }, `joined ${word} ${names.join('')}`);
    c.i = before;
    c.eat('with');
    const center = centre(c);
    c.eat('and', 'with');
    let side: number | undefined;
    let r: number | undefined;
    if (c.eat('side', 'of side', 'sides', 'side length')) side = c.length() ?? undefined;
    else r = radius(c) ?? undefined;
    if (!center || (side === undefined && r === undefined) || !c.done) return { ok: false, hint: `Say "${word} centre E5 side 2".` };
    return ok({ op: 'regular', center, sides, side, radius: r }, `drew a regular ${word}, centre ${posText(center)}, ${side !== undefined ? `side ${fmt(side)}` : `radius ${fmt(r!)}`}`);
  },

  // quadrilateral ABCD · polygon ABCDE · join ABCD
  (c) => {
    if (!c.eat('quadrilateral', 'polygon', 'join', 'shape')) return null;
    const n = c.manyNames(3, 8);
    if (!n || !c.done) return null;
    return ok({ op: 'polygon', names: n }, `joined ${n.join('')}`);
  },

  // triangle ABC with sides 5 6 7 · triangle ABC · equilateral triangle ABC side 5
  (c) => {
    const equi = c.eat('equilateral triangle', 'an equilateral triangle');
    if (!equi && !c.eat('triangle', 'construct triangle', 'draw triangle', 'a triangle')) return null;
    const n = c.names(3);
    if (!n) return { ok: false, hint: 'Name the triangle with three letters, like "triangle ABC".' };
    if (c.done && !equi) return ok({ op: 'polygon', names: n }, `joined triangle ${n.join('')}`);
    c.eat('with');
    if (equi) {
      c.eat('side', 'sides', 'of side', 'side length', 'each side');
      const s = c.length();
      if (s === null || !c.done) return { ok: false, hint: 'Say "equilateral triangle ABC side 5".' };
      return ok({ op: 'triangle_sss', names: [n[0], n[1], n[2]], sides: [s, s, s] }, `constructed equilateral triangle ${n.join('')} with sides ${fmt(s)}`);
    }
    // "with AB = 5 cm, BC = 6 cm and AC = 7 cm" (any order)
    const named = sidesByName(c, n);
    if (named) return named;
    if (!c.eat('sides', 'side lengths', 'sides of')) return null;
    const a = c.num();
    c.unitWord();
    c.eat('comma', 'and');
    const b = c.num();
    c.unitWord();
    c.eat('comma', 'and');
    const d = c.num();
    c.unitWord();
    if (a === null || b === null || d === null || !c.done) return { ok: false, hint: 'Say three side lengths, like "sides 5 6 7".' };
    return ok({ op: 'triangle_sss', names: [n[0], n[1], n[2]], sides: [a, b, d] }, `constructed triangle ${n.join('')} with ${n[0]}${n[1]} = ${a}, ${n[1]}${n[2]} = ${b}, ${n[2]}${n[0]} = ${d}`);
  },

  // mark angle ABC · mark the right angle ABC
  (c) => {
    if (!c.eat('mark angle', 'mark the angle', 'mark right angle', 'mark the right angle', 'mark a right angle', 'show angle', 'measure angle')) return null;
    const n = c.names(3);
    if (!n || !c.done) return { ok: false, hint: 'Say "mark angle ABC".' };
    return ok({ op: 'mark_angle', a: n[0], b: n[1], c: n[2] }, `marked angle ${n.join('')}`);
  },

  // angle ABC 60 degrees
  (c) => {
    if (!c.eat('angle', 'construct angle', 'draw angle', 'an angle')) return null;
    const n = c.names(3);
    if (!n) return { ok: false, hint: 'Name the angle with three letters, like "angle ABC 60 degrees".' };
    c.eat('of', 'equals', 'equal to', 'is', 'as');
    const d = c.num();
    c.eat('degrees', 'degree');
    if (d === null || !c.done || d <= 0 || d >= 180) return { ok: false, hint: 'Say the angle in degrees, like "angle ABC 60 degrees".' };
    return ok({ op: 'angle', a: n[0], b: n[1], c: n[2], degrees: d }, `constructed angle ${n.join('')} = ${d}°`);
  },

  // perpendicular from P to AB · parallel to AB through C · bisect AB · tangent from P to circle O
  (c) => {
    if (!c.eat('perpendicular from', 'draw perpendicular from', 'drop perpendicular from', 'drop a perpendicular from', 'a perpendicular from')) return null;
    const p = c.letter();
    if (!p || !c.eat('to', 'on', 'onto')) return { ok: false, hint: 'Say "perpendicular from P to AB".' };
    c.eat('line');
    const l = c.names(2);
    if (!l || !c.done) return { ok: false, hint: 'Say "perpendicular from P to AB".' };
    return ok({ op: 'perpendicular', from: p, line: [l[0], l[1]] }, `drew the perpendicular from ${p} to ${l.join('')}`);
  },
  (c) => {
    if (!c.eat('parallel to', 'draw parallel to', 'line parallel to', 'a line parallel to')) return null;
    c.eat('the line', 'line', 'the');
    const l = c.names(2);
    if (!l || !c.eat('through', 'passing through')) return { ok: false, hint: 'Say "parallel to AB through C".' };
    const p = c.letter();
    if (!p || !c.done) return { ok: false, hint: 'Say "parallel to AB through C".' };
    return ok({ op: 'parallel', line: [l[0], l[1]], through: p }, `drew a line through ${p} parallel to ${l.join('')}`);
  },
  (c) => {
    if (!c.eat('bisect', 'perpendicular bisector of', 'draw perpendicular bisector of', 'bisector of', 'the perpendicular bisector of')) return null;
    c.eat('the line', 'line', 'the segment', 'segment', 'the');
    const l = c.names(2);
    if (!l || !c.done) return { ok: false, hint: 'Say "bisect AB".' };
    return ok({ op: 'bisect', line: [l[0], l[1]] }, `drew the perpendicular bisector of ${l.join('')}`);
  },
  (c) => {
    if (!c.eat('tangent from', 'tangents from', 'draw tangent from', 'draw tangents from', 'a tangent from')) return null;
    const p = c.letter();
    if (!p || !c.eat('to')) return { ok: false, hint: 'Say "tangent from P to circle O".' };
    c.eat('circle', 'the circle');
    c.eat('centre', 'center');
    const o = c.letter();
    if (!o || !c.done) return { ok: false, hint: 'Say "tangent from P to circle O".' };
    return ok({ op: 'tangent', from: p, circle: o }, `drew the tangents from ${p} to circle ${o}`);
  },

  // label all parts · label everything
  (c) =>
    c.eat('label all parts', 'label all the parts', 'label everything', 'label all components', 'label all the components', 'label all', 'label the parts', 'name all parts') && c.done
      ? ok({ op: 'label_all' }, 'labelled every part with its name')
      : null,

  // label A nucleus · label line 1 as mirror · label it heart · label the resistor R · label at D4 aorta
  (c) => {
    if (!c.eat('label', 'write label', 'name', 'call', 'mark label', 'a label')) return null;
    c.eat('for', 'on');
    const save = c.i;
    const t = c.target();
    if (t) {
      c.eat('as', 'with', 'saying', 'to', 'is', 'comma');
      const text = c.rest();
      if (text) return ok({ op: 'label', target: t, text }, `labelled ${targetText(t)} "${text}"`);
      if ('point' in t || 'ref' in t) return { ok: false, hint: 'Say the label text too, like "label A nucleus".' };
      // "label the cell": a circuit or optics part is labelled with its own name.
      if ('shape' in t && PART_NAMES[t.shape]) return ok({ op: 'label', target: t, text: PART_NAMES[t.shape] }, `labelled ${targetText(t)} "${PART_NAMES[t.shape]}"`);
      return { ok: false, hint: `Say the label text, like "label ${targetText(t).replace(/^the /, '')} as …".` };
    }
    c.i = save;
    return placedText(c) ?? { ok: false, hint: 'Say "label A nucleus", "label line 1 as mirror", or "write aorta at D4".' };
  },

  // write aorta at D4 · write nucleus next to A · write 5 cm on line 1
  (c) => {
    if (!c.eat('write', 'type', 'put the words', 'put the word', 'put text', 'text')) return null;
    return placedText(c);
  },

  // draw axes · x from minus 5 to 5 · plot y equals x square minus 4
  (c) => (c.eat('draw axes', 'draw the axes', 'axes', 'draw axis', 'axis', 'the axes', 'x and y axes', 'x y axes') && c.done ? ok({ op: 'axes' }, 'drew the x and y axes') : null),
  (c) => {
    const axis = c.eat('x', 'x axis', 'ex') ? 'x' : c.eat('y', 'y axis', 'why') ? 'y' : null;
    if (!axis) return null;
    if (!c.eat('from', 'goes from', 'range from', 'runs from')) return null;
    const min = c.num();
    if (min === null || !c.eat('to', 'till', 'until')) return { ok: false, hint: `Say "${axis} from minus 5 to 5".` };
    const max = c.num();
    if (max === null || max <= min || !c.done) return { ok: false, hint: `Say "${axis} from minus 5 to 5", smaller number first.` };
    return ok({ op: 'range', axis, min, max }, `${axis} axis now runs from ${min} to ${max}`);
  },
  (c) => {
    if (!c.eat('plot', 'draw graph of', 'graph of', 'draw the graph of', 'plot the graph of', 'plot graph of', 'graph', 'the graph of')) return null;
    // "plot y equals x squared minus 4 from minus 3 to 3": the range of x comes last.
    const from = c.w.lastIndexOf('from');
    if (from > c.i) {
      const r = new Cursor(c.w.slice(from + 1), c.raw.slice(from + 1));
      const min = r.num();
      const max = min !== null && r.eat('to', 'till', 'until') ? r.num() : null;
      if (min !== null && max !== null && r.done) {
        const expr = c.raw.slice(c.i, from).join(' ').replace(/\s+(?:for x|for|with x)$/, '').trim();
        if (!expr) return { ok: false, hint: 'Say "plot y equals x square minus 4 from minus 3 to 3".' };
        if (max <= min) return { ok: false, hint: 'Say the range smaller number first: "from minus 3 to 3".' };
        return ok({ op: 'plot', words: expr, xmin: min, xmax: max }, `plotted ${expr} from ${min} to ${max}`);
      }
    }
    const rest = c.rest();
    if (!rest) return { ok: false, hint: 'Say "plot y equals x square minus 4".' };
    return ok({ op: 'plot', words: rest }, `plotted ${rest}`);
  },

  // delete line AB · delete line 2 · delete point P · delete circle O · delete the oval · delete it · delete label nucleus
  (c) => {
    if (!c.eat('delete', 'remove', 'erase', 'rub out', 'get rid of', 'take away', 'clear')) return null;
    c.eat('the');
    if (c.eat('line', 'segment', 'arrow', 'ray', 'wire')) {
      const save = c.i;
      const l = c.names(2);
      if (l && c.done) return ok({ op: 'delete', kind: 'segment', names: l }, `deleted line ${l.join('')}`);
      c.i = save - 1;
    }
    if (c.eat('point')) {
      const n = c.letter();
      return n && c.done ? ok({ op: 'delete', kind: 'point', names: [n] }, `deleted point ${n}`) : { ok: false, hint: 'Say "delete point P".' };
    }
    if (c.at('circle') && c.peek(1) && LETTER[c.peek(1)!] && c.peek(1)!.length === 1 && c.peek(2) === undefined) {
      c.eat('circle');
      const n = c.letter()!;
      return ok({ op: 'delete', kind: 'circle', names: [n] }, `deleted circle ${n}`);
    }
    if (c.eat('angle')) {
      const n = c.names(3);
      return n && c.done ? ok({ op: 'delete', kind: 'angle', names: n }, `deleted angle ${n.join('')}`) : { ok: false, hint: 'Say "delete angle ABC".' };
    }
    if (c.eat('plot', 'graph', 'curve')) return c.done ? ok({ op: 'delete', kind: 'plot', names: [] }, 'deleted the graph') : null;
    if (c.eat('box')) {
      const n = c.letter();
      return n && c.done ? ok({ op: 'delete', kind: 'box', names: [n] }, `deleted box ${n}`) : { ok: false, hint: 'Say "delete box A".' };
    }
    if (c.eat('label', 'the label')) {
      const text = c.rest();
      return text ? ok({ op: 'delete', kind: 'label', names: [text] }, `deleted label "${text}"`) : { ok: false, hint: 'Say "delete label" and its text.' };
    }
    const t = c.target();
    if (t && !('point' in t) && !('ref' in t) && !('x' in t) && c.done) return ok({ op: 'delete_shape', target: t }, `deleted ${targetText(t)}`);
    return { ok: false, hint: 'Say what to delete, like "delete line 2", "delete point P" or "delete it".' };
  },

  // move P to D5 · move label nucleus to D4
  (c) => {
    if (!c.eat('move', 'shift', 'drag')) return null;
    c.eat('the');
    if (c.eat('label', 'the label', 'text')) {
      // Everything up to the last "to" is the label text.
      const toAt = c.w.lastIndexOf('to');
      if (toAt <= c.i) return { ok: false, hint: 'Say "move label nucleus to D4".' };
      const text = c.raw.slice(c.i, toAt).join(' ');
      c.i = toAt + 1;
      const to = c.pos();
      if (!to || !c.done || !text) return { ok: false, hint: 'Say "move label nucleus to D4".' };
      return ok({ op: 'move_label', text, to }, `moved the label "${text}" to ${posText(to)}`);
    }
    // "move P 2 squares right": P then a distance, not the square P2.
    const before = c.i;
    let t: Target | null = c.peek()?.length === 1 && LETTER[c.peek()!] && c.peek(2) && UNITS.has(c.peek(2)!) ? { point: c.letter()! } : c.target();
    // "move the ammeter 1 square down": the 1 is how far, not "ammeter number 1".
    if (t && 'shape' in t && t.n !== undefined && t.n > 0 && UNITS.has(c.peek() ?? '')) {
      c.i = before;
      c.eat('the');
      t = { shape: SHAPE_WORDS[c.peek()!] };
      c.i++;
    }
    if (!t) return { ok: false, hint: 'Say "move P to D5", "move it 2 squares right", or "move label nucleus to D4".' };
    const d = delta(c);
    if (d) return ok({ op: 'shift', target: t, by: d }, `moved ${targetText(t)} ${deltaText(d)}`);
    let to = place(c);
    if (!to) {
      c.sep();
      c.eat('at', 'onto', 'on', 'into');
      to = c.pos();
    }
    if (!to || !c.done) return { ok: false, hint: 'Say "move P to D5", "move the bulb 2 squares down", or "move it to the right of the cell".' };
    if ('point' in t) return ok({ op: 'move', name: t.point, to }, `moved point ${t.point} to ${posText(to)}`);
    return ok({ op: 'shift', target: t, to }, `moved ${targetText(t)} ${'ref' in to || 'x' in to || 'point' in to ? 'to ' : ''}${posText(to)}`);
  },

  // principal axis
  (c) => {
    if (!c.eat('principal axis', 'draw principal axis', 'draw the principal axis', 'the principal axis')) return null;
    let row: number | undefined;
    if (c.eat('at row', 'on row', 'at')) row = c.num() ?? undefined;
    if (!c.done) return null;
    return ok({ op: 'principal_axis', row }, 'drew the principal axis');
  },

  // flowcharts: box A start · diamond C is it even · round box A start
  (c) => {
    const shape = c.eat('diamond', 'decision box', 'decision') ? 'diamond' : c.eat('round box', 'oval', 'start box', 'terminal') ? 'round' : c.eat('box', 'process box') ? 'box' : null;
    if (!shape) return null;
    const name = c.letter();
    if (!name) return { ok: false, hint: `Give the ${shape} a one-letter name, like "box A start".` };
    c.eat('as', 'saying', 'with');
    const text = c.rest();
    if (!text) return { ok: false, hint: `Say what box ${name} says, like "box ${name} read number".` };
    return ok({ op: 'box', name, shape, text }, `added ${shape === 'diamond' ? 'decision' : shape === 'round' ? 'start/end' : ''} box ${name}: "${text}"`.replace('  ', ' '));
  },

  // symbols: cell at B2 · resistor at E2 vertical · convex lens at F5
  (c) => {
    for (const [ws, symbol, extra] of SYMBOLS) {
      const save = c.i;
      c.eat('draw', 'put', 'place', 'add');
      c.eat('a', 'an', 'the');
      if (!c.eat(ws.join(' '))) {
        c.i = save;
        continue;
      }
      let at = place(c);
      if (!at) {
        if (!c.eat('at', 'on', 'in')) return { ok: false, hint: `Say where, like "${ws.join(' ')} at E2" or "${ws.join(' ')} to the right of the cell".` };
        at = c.pos();
        if (!at) return { ok: false, hint: `Say a grid square, like "${ws.join(' ')} at E2".` };
      }
      let vertical: boolean | undefined;
      if (c.eat('vertical', 'vertically', 'standing')) vertical = true;
      else if (c.eat('horizontal', 'horizontally', 'lying')) vertical = false;
      if (!c.done) return null;
      return ok({ op: 'symbol', symbol, at, vertical, ...extra }, `drew ${/^[aeiou]/.test(ws[0]) ? 'an' : 'a'} ${ws.join(' ')} ${'rel' in at || 'between' in at ? '' : 'at '}${posText(at)}`);
    }
    return null;
  },
];

const PART_NAMES: Record<string, string> = {
  cell: 'cell', battery: 'battery', resistor: 'resistor', bulb: 'bulb', switch: 'switch', key: 'key', ammeter: 'ammeter', voltmeter: 'voltmeter', lens: 'lens', mirror: 'mirror', prism: 'prism',
  rheostat: 'rheostat', diode: 'diode', led: 'LED', fuse: 'fuse', capacitor: 'capacitor', earth: 'earth', galvanometer: 'galvanometer',
};

/** "AB = 5 cm, BC = 6 cm and AC = 7 cm": side lengths named by their ends, in any order. */
function sidesByName(c: Cursor, n: string[]): DiagramParse | null {
  const save = c.i;
  const len: Record<string, number> = {};
  for (let k = 0; k < 3; k++) {
    c.eat('and', 'comma', 'side');
    const pair = c.names(2);
    if (!pair) break;
    c.eat('equals', 'equal to', 'is', 'of', 'as', 'measuring', 'equals to');
    const v = c.num();
    if (v === null) break;
    c.unitWord();
    len[[...pair].sort().join('')] = v;
  }
  const key = (a: string, b: string) => [a, b].sort().join('');
  const ab = len[key(n[0], n[1])];
  const bc = len[key(n[1], n[2])];
  const ca = len[key(n[2], n[0])];
  if (ab === undefined || bc === undefined || ca === undefined || !c.done) {
    c.i = save;
    return null;
  }
  return ok({ op: 'triangle_sss', names: [n[0], n[1], n[2]], sides: [ab, bc, ca] }, `constructed triangle ${n.join('')} with ${n[0]}${n[1]} = ${ab}, ${n[1]}${n[2]} = ${bc}, ${n[2]}${n[0]} = ${ca}`);
}

function gridOp(cols: number, rows: number, c: Cursor): DiagramParse {
  if (!c.done) return { ok: false, hint: `Say "grid 15 by 15", up to ${MAX_GRID} by ${MAX_GRID}.` };
  if (!Number.isInteger(cols) || !Number.isInteger(rows) || cols < MIN_GRID || rows < MIN_GRID || cols > MAX_GRID || rows > MAX_GRID)
    return { ok: false, hint: `The grid can be from ${MIN_GRID} to ${MAX_GRID} squares each way, like "grid 15 by 12".` };
  return ok({ op: 'grid', cols, rows }, `the grid is now ${cols} by ${rows}`);
}

/** "aorta at D4", "nucleus next to A", "5 cm on line 1": the text, then where it goes. */
function placedText(c: Cursor): DiagramParse | null {
  const PREPS = ['next to', 'beside', 'near', 'by', 'at', 'on', 'for', 'over', 'above', 'below', 'under'];
  for (let k = c.w.length - 1; k > c.i; k--) {
    for (const p of PREPS) {
      const parts = p.split(' ');
      if (!parts.every((pw, j) => c.w[k + j] === pw)) continue;
      const probe = new Cursor(c.w, c.raw);
      probe.i = k + parts.length;
      const t = probe.target();
      if (!t || !probe.done) continue;
      const text = c.raw.slice(c.i, k).join(' ').replace(/^(?:the (?:word|words|label|text) )/i, '');
      if (!text) continue;
      return ok({ op: 'label', target: t, text }, `labelled ${targetText(t)} "${text}"`);
    }
  }
  return null;
}

export function parseDiagramCommand(text: string): DiagramParse {
  const { w, raw } = words(text);
  if (!w.length) return { ok: false, hint: 'Say a drawing command, like "point A at C3".' };
  let firstHint: string | null = null;
  for (const rule of [...CIRCUIT_RULES, ...RULES, ...EDIT_RULES]) {
    const c = new Cursor(w, raw);
    const r = rule(c);
    if (!r) continue;
    if (r.ok) return r;
    firstHint ??= r.hint;
  }
  return {
    ok: false,
    hint: firstHint ?? shapeHint(w) ?? 'That is not a drawing command. Try "point A at C3", "line from A to B" or "circle centre E5 radius 3". Say "text mode" to write words.',
  };
}
