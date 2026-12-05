import { stripPrefix } from '../interpreter/commands';
import { phraseMatches } from '../interpreter/fuzzy';
import { commandKey, tokens } from '../interpreter/normalise';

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

