// ElevenLabs writes speech as prose: capitals and punctuation it decided on itself. Bolpen writes
// only what was said (the student says "full stop"), so what it added is taken off again, leaving
// the words as Chrome writes them. Nothing that was said is changed.

/** A sound it describes rather than a word that was said: "(coughs)", "[music]". */
const SOUNDS = /\([\p{L}\s]+\)|\[[\p{L}\s]+\]/gu;
const END = /[.!?।॥…]+["'”’)]*$/u;
const EDGE = /^["'“‘(¿¡]+|["'”’),;:.!?।॥…-]+$/gu;

/** "Light" → "light", but "I", "DNA", "pH" and a word known with its capital ("Rayleigh") stay. */
function small(word: string, known: ReadonlySet<string>): string {
  if (known.has(word) || /^I(?:['’]|$)/.test(word)) return word;
  const rest = word.slice(1);
  // Another capital or a digit in it: a name of its own (DNA, AB, H2O). One letter alone is a label.
  if (!rest || /[\p{Lu}\d]/u.test(rest)) return word;
  return word[0].toLowerCase() + rest;
}

/** The words as they were said. `known` holds the paper's own words, with their capitals. */
export function asSpoken(text: string, known: ReadonlySet<string> = new Set()): string {
  const out: string[] = [];
  let start = true;
  for (const raw of text.replace(SOUNDS, ' ').split(/\s+/)) {
    // A dash on its own joins nothing that was said.
    if (!raw || /^[–—-]$/.test(raw)) continue;
    const ends = END.test(raw);
    const word = raw.replace(EDGE, '');
    if (word) out.push(start ? small(word, known) : word);
    if (word || ends) start = ends;
  }
  return out.join(' ');
}

/** Words with a capital from the paper ("Rayleigh", "Ohm's"), so their capitals are kept. */
export function knownNames(phrases: string[]): Set<string> {
  return new Set(phrases.flatMap((p) => p.split(/\s+/)).filter((w) => /^\p{Lu}/u.test(w)));
}
