import type { SymbolKind } from '@shared/scene';
import type { DiagramOp, Pos } from './ops';

// Diagram commands, a small deterministic grammar over words.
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
const UNITS = new Set(['cm', 'centimetre', 'centimetres', 'centimeter', 'centimeters', 'units', 'unit', 'cms']);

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
  [['cell'], 'cell'],
  [['battery'], 'battery'],
  [['resistor'], 'resistor'],
  [['resistance'], 'resistor'],
  [['bulb'], 'bulb'],
  [['lamp'], 'bulb'],
  [['ammeter'], 'ammeter'],
  [['voltmeter'], 'voltmeter'],
];

/** Lower-cased word list plus the original-case words (for label text). */
function words(text: string): { w: string[]; raw: string[] } {
  const prepared = text
    .normalize('NFC')
    .replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x0966))
    .replace(/,/g, ' comma ')
    .replace(/[()]/g, ' ')
    .replace(/−|–/g, '-')
    .replace(/(\d)\s*°/g, '$1 degrees')
    .replace(/(^|\s)-(?=\d)/g, '$1minus ')
    .replace(/(\d)(cm)\b/gi, '$1 $2')
    .replace(/[.?!]+(\s|$)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  let raw = prepared ? prepared.split(' ') : [];
  raw = splitDoubledRefs(raw);
  raw = dropLeadIn(raw);
  return { w: raw.map((x) => x.toLowerCase()), raw };
}

// Chrome often hears "A two to B two" as "A22 to B22": "two to" becomes "22". The grid only has rows
// 1 to 10, so A22 cannot be a square; it is read as A2 followed by "to" (nothing at the very end).
export function splitDoubledRefs(raw: string[]): string[] {
  return raw.flatMap((tok, k) => {
    const m = /^([A-Ja-j])([1-9])\2$/.exec(tok);
    if (!m) return [tok];
    const ref = m[1] + m[2];
    return k < raw.length - 1 && !/^(to|till|and)$/i.test(raw[k + 1]) ? [ref, 'to'] : [ref];
  });
}

// People say "draw a rectangle", "please add the label", "now make a circle".
// These lead-in words carry no drawing meaning, so they are dropped before matching.
const POLITE = new Set(['please', 'now', 'okay', 'ok', 'next', 'then', 'and', 'also', 'bolpen']);
const VERBS = new Set(['draw', 'make', 'add', 'put', 'place', 'create', 'insert', 'show', 'sketch', 'construct', 'mark']);
const ARTICLES = new Set(['a', 'an', 'the']);

export function dropLeadIn(raw: string[]): string[] {
  let i = 0;
  const lc = (k: number) => raw[k]?.toLowerCase();
  while (i < raw.length - 1 && POLITE.has(lc(i)!)) i++;
  // "mark point 2 comma 0" and "mark 2 comma 0" keep "mark": it has its own meaning.
  if (VERBS.has(lc(i)!) && lc(i) !== 'mark' && i < raw.length - 1) {
    i++;
    // Drop "a/an/the" only when it is an article, not a point named A ("draw A at C3").
    if (ARTICLES.has(lc(i)!) && i < raw.length - 1 && !['at', 'to', 'from', 'on'].includes(lc(i + 1)!)) i++;
    // "construct triangle", "draw axes": the shape word stays.
  }
  return raw.slice(i);
}

// When nothing matched, point at the right form for the shape the student named.
const SHAPE_HINTS: [RegExp, string][] = [
  [/\brectangle|square\b/, 'For a rectangle say "rectangle from B2 to F6" (two opposite corners).'],
  [/\bcircle\b/, 'For a circle say "circle centre O radius 3". Put point O on the grid first.'],
  [/\btriangle\b/, 'Say "triangle ABC with sides 5 6 7", or join points with "triangle ABC".'],
  [/\bline|segment\b/, 'Say "line from A to B", "line AB" or "line AB 5 centimetres".'],
  [/\barrow\b/, 'Say "arrow from A to B".'],
  [/\bangle\b/, 'Say "angle ABC 60 degrees".'],
  [/\blabel\b/, 'Say "label A nucleus" or "label at D4 aorta".'],
  [/\bpoint\b/, 'Say "point P at C3". Columns are A to J, rows 1 to 10.'],
  [/\bplot|graph|axes|axis\b/, 'Say "draw axes", then "plot y equals x square minus 4".'],
  [/\bwire|cell|battery|resistor|bulb|ammeter|voltmeter|switch\b/, 'Say "wire from B3 to I3", or "resistor at E3" to place a symbol.'],
  [/\blens|mirror|prism\b/, 'Say "convex lens at F5" or "principal axis".'],
  [/\bbox|diamond|flowchart\b/, 'Say "box A start", then "arrow A to B".'],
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
    for (const o of options) {
      const parts = o.split(' ');
      if (parts.every((p, k) => this.w[this.i + k] === p)) {
        this.i += parts.length;
        return true;
      }
    }
    return false;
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
    }
    return sign * v;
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
  /** Several point names: "AB", "A B", "a b c". */
  names(count: number): string[] | null {
    const start = this.i;
    const t = this.peek();
    if (t && new RegExp(`^[a-z]{${count}}$`).test(t)) {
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
  /** Grid reference: "c3", "c 3", "see 3", "c three". Columns A–J, rows 1–10. */
  ref(): string | null {
    const t = this.peek();
    if (!t) return null;
    const m = /^([a-j])(10|[1-9])$/.exec(t);
    if (m) {
      this.i++;
      return `${m[1].toUpperCase()}${m[2]}`;
    }
    const l = LETTER[t];
    if (l && /[a-j]/.test(l)) {
      const save = this.i;
      this.i++;
      const n = this.num();
      if (n !== null && Number.isInteger(n) && n >= 1 && n <= 10) return `${l.toUpperCase()}${n}`;
      this.i = save;
    }
    return null;
  }
  /** A position: grid ref, "x comma y" coordinates, or an existing point name. */
  pos(): Pos | null {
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
    if (this.eat('up to', 'to', 'and', 'till', 'until', 'through')) return;
    // "two to" sometimes arrives as a stray "2" before the next grid square.
    const t = this.peek();
    const next = this.w[this.i + 1];
    if ((t === '2' || t === 'two' || t === 'too') && next && /^[a-j](10|[1-9])?$/.test(next)) this.i++;
  }
  unitWord() {
    for (const u of UNITS) if (this.eat(u)) return true;
    return false;
  }
  /** Everything left, in the student's own words and case. */
  rest(): string {
    const text = this.raw.slice(this.i).join(' ');
    this.i = this.w.length;
    return text.trim();
  }
}

const posText = (p: Pos) => ('ref' in p ? p.ref : 'point' in p ? `point ${p.point}` : `(${p.x}, ${p.y})`);
const ok = (op: DiagramOp, explanation: string): DiagramParse => ({ ok: true, op, explanation });

type Rule = (c: Cursor) => DiagramParse | null;

const RULES: Rule[] = [
  // point P at C3 · focus F at H5 · mark point P at 2 comma 0
  (c) => {
    const kind = c.eat('focus') ? 'focus' : c.eat('point', 'mark point', 'put point', 'plot point', 'draw point') ? 'point' : null;
    if (!kind) return null;
    const save = c.i;
    // "mark point 2 comma 0" (no name)
    const x = c.num();
    if (x !== null && c.eat('comma', 'and')) {
      const y = c.num();
      if (y !== null && c.done) return ok({ op: 'mark', x, y }, `marked the point (${x}, ${y})`);
    }
    c.i = save;
    const name = c.letter();
    if (!name) return { ok: false, hint: 'Say a one-letter name, like "point P at C3".' };
    if (c.done) return { ok: false, hint: `Where should point ${name} go? Say "point ${name} at C3".` };
    if (!c.eat('at', 'on', 'in')) return null;
    const at = c.pos();
    if (!at || !c.done) return { ok: false, hint: 'Use a grid square from A1 to J10, like C3, or coordinates like "2 comma 0".' };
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

  // line AB 5 centimetres · line BC 6 centimetres along that ray
  (c) => {
    if (!c.eat('line', 'draw line', 'segment', 'line segment')) return null;
    const pair = c.names(2);
    if (!pair) return null;
    const len = c.num();
    if (len === null) return null;
    c.unitWord();
    if (c.eat('along that ray', 'along the ray', 'on that ray', 'on the ray')) {
      if (!c.done) return null;
      return ok({ op: 'along_ray', a: pair[0], b: pair[1], length: len }, `drew ${pair.join('')} = ${len} cm along the ray`);
    }
    if (!c.done) return null;
    return ok({ op: 'segment_len', a: pair[0], b: pair[1], length: len }, `drew line ${pair.join('')} = ${len} cm`);
  },

  // line from A to B · line AB · arrow from A to B · ray from A to B · wire from B2 to F2 · connect A to B
  (c) => {
    const style = c.eat('line', 'draw line', 'draw a line', 'segment', 'line segment', 'join')
      ? 'line'
      : c.eat('arrow', 'draw arrow', 'draw an arrow')
        ? 'arrow'
        : c.eat('ray', 'draw ray', 'light ray')
          ? 'ray'
          : c.eat('wire', 'draw wire', 'connect')
            ? 'wire'
            : null;
    if (!style) return null;
    const save = c.i;
    const pair = c.names(2);
    if (pair && c.done) return ok({ op: 'segment', from: { point: pair[0] }, to: { point: pair[1] }, style }, `drew ${style} ${pair.join('')}`);
    c.i = save;
    c.eat('from');
    const from = c.pos();
    if (!from) return { ok: false, hint: `Say "${style} from A to B" or "${style} from C3 to F3".` };
    c.sep();
    const to = c.pos();
    if (!to) return { ok: false, hint: `Say where it ends, like "${style} from ${posText(from)} to F3".` };
    let label: string | undefined;
    if (c.eat('label', 'labelled', 'labeled', 'saying')) label = c.rest();
    if (!c.done) return null;
    // "arrow A to B label yes" between flowchart boxes is decided when applied.
    return ok({ op: 'segment', from, to, style, label }, `drew ${style === 'line' ? 'a line' : `a ${style}`} from ${posText(from)} to ${posText(to)}`);
  },

  // circle centre O radius 3
  (c) => {
    if (!c.eat('circle', 'draw circle', 'draw a circle')) return null;
    c.eat('with');
    if (!c.eat('centre', 'center', 'centred at', 'centered at', 'center at', 'centre at')) return { ok: false, hint: 'Say "circle centre O radius 3".' };
    c.eat('at', 'point');
    const center = c.pos();
    if (!center) return { ok: false, hint: 'Name the centre, like "circle centre O radius 3".' };
    c.eat('and', 'with');
    if (!c.eat('radius', 'of radius')) return { ok: false, hint: 'Say the radius, like "radius 3".' };
    const r = c.num();
    c.unitWord();
    if (r === null || r <= 0 || !c.done) return { ok: false, hint: 'The radius should be a number, like "radius 3".' };
    return ok({ op: 'circle', center, radius: r }, `drew a circle, centre ${posText(center)}, radius ${r}`);
  },

  // rectangle from B2 to F6
  (c) => {
    if (!c.eat('rectangle', 'draw rectangle', 'box from', 'square from')) return null;
    c.eat('from');
    const from = c.pos();
    if (!from) return { ok: false, hint: 'Say "rectangle from B2 to F6".' };
    c.sep();
    const to = c.pos();
    if (!to || !c.done) return { ok: false, hint: 'Say "rectangle from B2 to F6".' };
    return ok({ op: 'rectangle', from, to }, `drew a rectangle from ${posText(from)} to ${posText(to)}`);
  },

  // triangle ABC with sides 5 6 7 · triangle ABC
  (c) => {
    if (!c.eat('triangle', 'construct triangle', 'draw triangle')) return null;
    const n = c.names(3);
    if (!n) return { ok: false, hint: 'Name the triangle with three letters, like "triangle ABC".' };
    if (c.done) return ok({ op: 'polygon', names: n }, `joined triangle ${n.join('')}`);
    c.eat('with');
    if (!c.eat('sides', 'side lengths', 'sides of')) return null;
    const a = c.num();
    c.eat('comma', 'and');
    const b = c.num();
    c.eat('comma', 'and');
    const d = c.num();
    c.unitWord();
    if (a === null || b === null || d === null || !c.done) return { ok: false, hint: 'Say three side lengths, like "sides 5 6 7".' };
    return ok({ op: 'triangle_sss', names: [n[0], n[1], n[2]], sides: [a, b, d] }, `constructed triangle ${n.join('')} with ${n[0]}${n[1]} = ${a}, ${n[1]}${n[2]} = ${b}, ${n[2]}${n[0]} = ${d}`);
  },

  // angle ABC 60 degrees
  (c) => {
    if (!c.eat('angle', 'construct angle', 'draw angle')) return null;
    const n = c.names(3);
    if (!n) return { ok: false, hint: 'Name the angle with three letters, like "angle ABC 60 degrees".' };
    c.eat('of', 'equals', 'equal to', 'is');
    const d = c.num();
    c.eat('degrees', 'degree');
    if (d === null || !c.done || d <= 0 || d >= 180) return { ok: false, hint: 'Say the angle in degrees, like "angle ABC 60 degrees".' };
    return ok({ op: 'angle', a: n[0], b: n[1], c: n[2], degrees: d }, `constructed angle ${n.join('')} = ${d}°`);
  },

  // perpendicular from P to AB · parallel to AB through C · bisect AB · tangent from P to circle O
  (c) => {
    if (!c.eat('perpendicular from', 'draw perpendicular from', 'drop perpendicular from', 'drop a perpendicular from')) return null;
    const p = c.letter();
    if (!p || !c.eat('to', 'on', 'onto')) return { ok: false, hint: 'Say "perpendicular from P to AB".' };
    c.eat('line');
    const l = c.names(2);
    if (!l || !c.done) return { ok: false, hint: 'Say "perpendicular from P to AB".' };
    return ok({ op: 'perpendicular', from: p, line: [l[0], l[1]] }, `drew the perpendicular from ${p} to ${l.join('')}`);
  },
  (c) => {
    if (!c.eat('parallel to', 'draw parallel to', 'line parallel to', 'a line parallel to')) return null;
    c.eat('line');
    const l = c.names(2);
    if (!l || !c.eat('through', 'passing through')) return { ok: false, hint: 'Say "parallel to AB through C".' };
    const p = c.letter();
    if (!p || !c.done) return { ok: false, hint: 'Say "parallel to AB through C".' };
    return ok({ op: 'parallel', line: [l[0], l[1]], through: p }, `drew a line through ${p} parallel to ${l.join('')}`);
  },
  (c) => {
    if (!c.eat('bisect', 'perpendicular bisector of', 'draw perpendicular bisector of', 'bisector of')) return null;
    c.eat('line');
    const l = c.names(2);
    if (!l || !c.done) return { ok: false, hint: 'Say "bisect AB".' };
    return ok({ op: 'bisect', line: [l[0], l[1]] }, `drew the perpendicular bisector of ${l.join('')}`);
  },
  (c) => {
    if (!c.eat('tangent from', 'tangents from', 'draw tangent from', 'draw tangents from')) return null;
    const p = c.letter();
    if (!p || !c.eat('to')) return { ok: false, hint: 'Say "tangent from P to circle O".' };
    c.eat('circle', 'the circle');
    c.eat('centre', 'center');
    const o = c.letter();
    if (!o || !c.done) return { ok: false, hint: 'Say "tangent from P to circle O".' };
    return ok({ op: 'tangent', from: p, circle: o }, `drew the tangents from ${p} to circle ${o}`);
  },

  // label A nucleus · label at D4 aorta · label line AB 5 cm
  (c) => {
    if (!c.eat('label', 'write label', 'name')) return null;
    if (c.eat('line', 'segment', 'side')) {
      const l = c.names(2);
      if (!l) return { ok: false, hint: 'Say "label line AB 5 cm".' };
      c.eat('as');
      const text = c.rest();
      if (!text) return { ok: false, hint: 'Say the label text after the line name.' };
      return ok({ op: 'label', target: { segment: [l[0], l[1]] }, text }, `labelled line ${l.join('')} "${text}"`);
    }
    if (c.eat('at', 'on')) {
      const at = c.pos();
      if (!at) return { ok: false, hint: 'Say "label at D4 aorta".' };
      c.eat('as');
      const text = c.rest();
      if (!text) return { ok: false, hint: 'Say the label text, like "label at D4 aorta".' };
      return ok({ op: 'label', target: at, text }, `labelled ${posText(at)} "${text}"`);
    }
    c.eat('point');
    const save = c.i;
    const name = c.letter();
    if (name && !c.done) {
      c.eat('as');
      const text = c.rest();
      return ok({ op: 'label', target: { point: name }, text }, `labelled point ${name} "${text}"`);
    }
    c.i = save;
    return { ok: false, hint: 'Say "label A nucleus" or "label at D4 aorta".' };
  },

  // draw axes · x from minus 5 to 5 · plot y equals x square minus 4
  (c) => (c.eat('draw axes', 'draw the axes', 'axes', 'draw axis', 'axis') && c.done ? ok({ op: 'axes' }, 'drew the x and y axes') : null),
  (c) => {
    const axis = c.eat('x', 'x axis', 'ex') ? 'x' : c.eat('y', 'y axis', 'why') ? 'y' : null;
    if (!axis) return null;
    if (!c.eat('from', 'goes from', 'range from')) return null;
    const min = c.num();
    if (min === null || !c.eat('to', 'till')) return { ok: false, hint: `Say "${axis} from minus 5 to 5".` };
    const max = c.num();
    if (max === null || max <= min || !c.done) return { ok: false, hint: `Say "${axis} from minus 5 to 5", smaller number first.` };
    return ok({ op: 'range', axis, min, max }, `${axis} axis now runs from ${min} to ${max}`);
  },
  (c) => {
    if (!c.eat('plot', 'draw graph of', 'graph of', 'draw the graph of', 'plot the graph of', 'plot graph of')) return null;
    const rest = c.rest();
    if (!rest) return { ok: false, hint: 'Say "plot y equals x square minus 4".' };
    return ok({ op: 'plot', words: rest }, `plotted ${rest}`);
  },

  // delete line AB · delete point P · delete circle O · delete plot · delete label nucleus
  (c) => {
    if (!c.eat('delete', 'remove', 'erase')) return null;
    if (c.eat('line', 'segment', 'arrow', 'ray', 'wire')) {
      const l = c.names(2);
      return l && c.done ? ok({ op: 'delete', kind: 'segment', names: l }, `deleted line ${l.join('')}`) : { ok: false, hint: 'Say "delete line AB".' };
    }
    if (c.eat('point')) {
      const n = c.letter();
      return n && c.done ? ok({ op: 'delete', kind: 'point', names: [n] }, `deleted point ${n}`) : { ok: false, hint: 'Say "delete point P".' };
    }
    if (c.eat('circle')) {
      c.eat('centre', 'center');
      const n = c.letter();
      return n && c.done ? ok({ op: 'delete', kind: 'circle', names: [n] }, `deleted circle ${n}`) : { ok: false, hint: 'Say "delete circle O".' };
    }
    if (c.eat('angle')) {
      const n = c.names(3);
      return n && c.done ? ok({ op: 'delete', kind: 'angle', names: n }, `deleted angle ${n.join('')}`) : { ok: false, hint: 'Say "delete angle ABC".' };
    }
    if (c.eat('plot', 'graph', 'the graph', 'curve')) return c.done ? ok({ op: 'delete', kind: 'plot', names: [] }, 'deleted the graph') : null;
    if (c.eat('box')) {
      const n = c.letter();
      return n && c.done ? ok({ op: 'delete', kind: 'box', names: [n] }, `deleted box ${n}`) : { ok: false, hint: 'Say "delete box A".' };
    }
    if (c.eat('label')) {
      const text = c.rest();
      return text ? ok({ op: 'delete', kind: 'label', names: [text] }, `deleted label "${text}"`) : { ok: false, hint: 'Say "delete label" and its text.' };
    }
    for (const [ws, sym] of SYMBOLS) {
      if (c.eat(ws.join(' '))) return c.done ? ok({ op: 'delete', kind: 'symbol', names: [sym] }, `deleted the ${ws.join(' ')}`) : null;
    }
    return { ok: false, hint: 'Say what to delete, like "delete line AB" or "delete point P".' };
  },

  // move P to D5
  (c) => {
    if (!c.eat('move', 'shift')) return null;
    c.eat('point');
    const n = c.letter();
    if (!n) return { ok: false, hint: 'Say "move P to D5".' };
    c.sep();
    const to = c.pos();
    if (!to || !c.done) return { ok: false, hint: 'Say "move P to D5".' };
    return ok({ op: 'move', name: n, to }, `moved point ${n} to ${posText(to)}`);
  },

  // principal axis
  (c) => {
    if (!c.eat('principal axis', 'draw principal axis', 'draw the principal axis')) return null;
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
      if (!c.eat('at', 'on', 'in')) return { ok: false, hint: `Say where, like "${ws.join(' ')} at E2".` };
      const at = c.pos();
      if (!at) return { ok: false, hint: `Say a grid square, like "${ws.join(' ')} at E2".` };
      let vertical: boolean | undefined;
      if (c.eat('vertical', 'vertically', 'standing')) vertical = true;
      else if (c.eat('horizontal', 'horizontally', 'lying')) vertical = false;
      if (!c.done) return null;
      return ok({ op: 'symbol', symbol, at, vertical, ...extra }, `drew ${/^[aeiou]/.test(ws[0]) ? 'an' : 'a'} ${ws.join(' ')} at ${posText(at)}`);
    }
    return null;
  },
];

export function parseDiagramCommand(text: string): DiagramParse {
  const { w, raw } = words(text);
  if (!w.length) return { ok: false, hint: 'Say a drawing command, like "point A at C3".' };
  let firstHint: string | null = null;
  for (const rule of RULES) {
    const c = new Cursor(w, raw);
    const r = rule(c);
    if (!r) continue;
    if (r.ok) return r;
    firstHint ??= r.hint;
  }
  return {
    ok: false,
    hint: firstHint ?? shapeHint(w) ?? 'That is not a drawing command. Try "point A at C3", "line from A to B" or "circle centre O radius 3". Say "text mode" to write words.',
  };
}
