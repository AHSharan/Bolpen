import { stripPrefix } from '../interpreter/commands';
import { phraseMatches } from '../interpreter/fuzzy';
import { commandKey, tokens } from '../interpreter/normalise';
import { extractDigits, readInteger } from '../interpreter/numbers';

// Matching what was said against a screen's voice commands. Pure: no DOM, no state.

/** A voice command on a student screen. */
export interface NavCommand {
  /** Phrases said on their own ("join an exam"). */
  say?: string[];
  /** Phrases followed by a name ("open physics", "new notebook chemistry"). */
  sayWith?: string[];
  /** How it appears in "You can say" (with … for a name). */
  hint?: string;
  /** Runs the command; a returned string is shown as the result. */
  run: (rest: string) => void | string | Promise<void | string>;
  /**
   * Reads anything said that is not a command (a start code), given Chrome's best guess and its
   * other guesses. Returns null when the words are not for it.
   */
  listen?: (said: string[]) => { text: string; ok: boolean } | null;
}

export const navKey = (s: string) => stripPrefix(commandKey(s));

/** The command a sentence says, if any, and the name that follows it. */
export function matchNav(cmds: NavCommand[], heard: string): { cmd: NavCommand; rest: string } | null {
  const k = navKey(heard);
  if (!k) return null;
  for (const c of cmds) for (const p of c.say ?? []) if (navKey(p) === k) return { cmd: c, rest: '' };
  const prefixed = cmds.flatMap((c) => (c.sayWith ?? []).map((p) => ({ c, p: navKey(p) }))).sort((a, b) => b.p.length - a.p.length);
  for (const { c, p } of prefixed) if (k.startsWith(`${p} `)) return { cmd: c, rest: k.slice(p.length + 1).trim() };
  // Small slips in longer phrases ("join and exam") still count, as in the exam's commands.
  const toks = tokens(k);
  for (const c of cmds) for (const p of c.say ?? []) if (phraseMatches(toks, tokens(navKey(p)))) return { cmd: c, rest: '' };
  return null;
}

/** The item whose name was said: exact, then the start of a name, then a near match. */
export function findByName<T>(items: T[], name: (t: T) => string, said: string): { item?: T; many?: T[] } {
  // "open the physics", "open my biology notes": the little word before a name is not part of it.
  const bare = (x: string) => navKey(x).replace(/^(?:the|my|a|an) /, '');
  const k = bare(said);
  if (!k) return {};
  const norm = (t: T) => bare(name(t));
  const exact = items.filter((t) => norm(t) === k);
  if (exact.length === 1) return { item: exact[0] };
  const starts = items.filter((t) => norm(t).startsWith(k) || k.startsWith(norm(t)));
  if (starts.length === 1) return { item: starts[0] };
  if (starts.length > 1) return { many: starts };
  const near = items.filter((t) => phraseMatches(tokens(k), tokens(norm(t))));
  if (near.length === 1) return { item: near[0] };
  return near.length > 1 ? { many: near } : {};
}

/**
 * A start code said aloud. Chrome's other guesses count too, so a "6" heard as "3" in the best
 * guess still matches when a close second guess has it right. Digits said in two goes
 * ("7 2" … "6 8") join up through `before`.
 */
export function matchCode(said: string[], expected: string, before = ''): { digits: string; ok: boolean } | null {
  const heard = said.map((s) => before + extractDigits(s)).filter((d) => d.length > before.length);
  if (!heard.length) return null;
  const hit = heard.find((d) => d === expected);
  return hit ? { digits: hit, ok: true } : { digits: heard[0], ok: false };
}

/** A name said aloud: "asha rao" → "Asha Rao". */
export function spokenName(said: string): string {
  return said
    .replace(/[.!?]+$/, '')
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join(' ');
}

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const ORDINALS: Record<string, number> = {
  first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9, tenth: 10, eleventh: 11, twelfth: 12,
  thirteenth: 13, fourteenth: 14, fifteenth: 15, sixteenth: 16, seventeenth: 17, eighteenth: 18, nineteenth: 19, twentieth: 20, thirtieth: 30,
};

/** A year said aloud: "2010", "two thousand ten", "two thousand and nine", "twenty ten", "nineteen ninety nine". */
function readYear(toks: string[]): number | null {
  if (toks.length === 1 && /^\d{4}$/.test(toks[0])) return Number(toks[0]);
  if (toks[0] === 'two' && toks[1] === 'thousand') {
    const rest = toks.slice(toks[2] === 'and' ? 3 : 2);
    if (!rest.length) return 2000;
    const r = readInteger(rest, 0);
    return r && r.next === rest.length && r.value < 100 ? 2000 + r.value : null;
  }
  const hi = readInteger(toks, 0);
  if (!hi || (hi.value !== 19 && hi.value !== 20)) return null;
  const lo = readInteger(toks, hi.next);
  return lo && lo.next === toks.length && lo.value < 100 ? hi.value * 100 + lo.value : null;
}

/**
 * A date of birth said aloud, as YYYY-MM-DD: "14 March 2010", "the fourteenth of March two
 * thousand ten", "March 14th 2010", "14 3 2010", "14/03/2010". Null when it is not a real date.
 */
export function spokenDate(said: string): string | null {
  let t = said.toLowerCase().replace(/[,.!?]/g, ' ');
  const numeric = /\b(\d{1,2})\s*[/\- ]\s*(\d{1,2})\s*[/\- ]\s*(\d{4})\b/.exec(t);
  let day: number;
  let month: number;
  let year: number | null;
  if (numeric) [day, month, year] = [Number(numeric[1]), Number(numeric[2]), Number(numeric[3])];
  else {
    t = t.replace(/\b(\d{1,2})(?:st|nd|rd|th)\b/g, '$1');
    const toks = t.split(/\s+/).filter((w) => w && w !== 'the' && w !== 'of');
    const m = toks.findIndex((w) => MONTHS.some((name) => name === w || (w.length >= 3 && name.startsWith(w))));
    if (m < 0) return null;
    month = MONTHS.findIndex((name) => name === toks[m] || name.startsWith(toks[m])) + 1;
    // The day: before the month ("14 March") or after it ("March 14 2010").
    const dayAt = (i: number): { value: number; next: number } | null => {
      const w = toks[i];
      if (w === undefined) return null;
      if (ORDINALS[w]) return { value: ORDINALS[w], next: i + 1 };
      if ((w === 'twenty' || w === 'thirty') && ORDINALS[toks[i + 1]] && ORDINALS[toks[i + 1]] < 10) return { value: (w === 'twenty' ? 20 : 30) + ORDINALS[toks[i + 1]], next: i + 2 };
      const n = readInteger(toks, i);
      return n && n.value >= 1 && n.value <= 31 ? n : null;
    };
    const before = toks.slice(0, m);
    const d1 = before.length ? dayAt(0) : null;
    if (d1 && d1.next === m) {
      day = d1.value;
      year = readYear(toks.slice(m + 1));
    } else {
      const d2 = dayAt(m + 1);
      if (!d2) return null;
      day = d2.value;
      year = readYear(toks.slice(d2.next));
    }
  }
  if (!day || !month || !year) return null;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCDate() !== day || date.getUTCMonth() !== month - 1 || year < 1900 || date.getTime() > Date.now()) return null;
  return date.toISOString().slice(0, 10);
}

/** A roll number said aloud: "two three one four" → "2314", "a one two" → "A12", "double seven" → "77". */
export function spokenRoll(said: string): string {
  let out = '';
  let repeat = 1;
  for (const t of said.toLowerCase().replace(/[.!?,]/g, ' ').split(/\s+/).filter(Boolean)) {
    if (t === 'double' || t === 'triple') {
      repeat = t === 'double' ? 2 : 3;
      continue;
    }
    const d = extractDigits(t);
    if (d) out += d.length === 1 ? d.repeat(repeat) : d;
    else if (t === 'dash' || t === 'hyphen' || t === 'slash') out += t === 'slash' ? '/' : '-';
    else out += t.toUpperCase().repeat(t.length === 1 ? repeat : 1);
    repeat = 1;
  }
  return out;
}
