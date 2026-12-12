// While Bolpen listens in Hindi, Marathi, Gujarati, Telugu or Kannada, Chrome writes English
// command words in that script, and spells them differently from day to day (स्क्रॉल, स्क्रोल).
// A word table cannot list every spelling, so for commands only, a word in any of these scripts
// is turned into rough Latin letters and compared by sound with English command words.
// Dictation is never changed: this only decides whether an utterance is a command.

// Devanagari, Gujarati, Telugu and Kannada share one Unicode layout (it comes from ISCII), so the
// same offset in each block is the same sound: 0x15 is ka in all four.
const BLOCKS = [0x0900, 0x0a80, 0x0c00, 0x0c80];

const CONSONANTS: Record<number, string> = {
  0x15: 'k', 0x16: 'kh', 0x17: 'g', 0x18: 'gh', 0x19: 'n', 0x1a: 'ch', 0x1b: 'chh', 0x1c: 'j', 0x1d: 'jh', 0x1e: 'n',
  0x1f: 't', 0x20: 'th', 0x21: 'd', 0x22: 'dh', 0x23: 'n', 0x24: 't', 0x25: 'th', 0x26: 'd', 0x27: 'dh', 0x28: 'n', 0x29: 'n',
  0x2a: 'p', 0x2b: 'ph', 0x2c: 'b', 0x2d: 'bh', 0x2e: 'm', 0x2f: 'y', 0x30: 'r', 0x31: 'r', 0x32: 'l', 0x33: 'l', 0x34: 'l',
  0x35: 'v', 0x36: 'sh', 0x37: 'sh', 0x38: 's', 0x39: 'h',
  // Devanagari letters with a nukta built in (क़ ज़ ड़ फ़), and Kannada fa.
  0x58: 'k', 0x59: 'kh', 0x5a: 'g', 0x5b: 'z', 0x5c: 'r', 0x5d: 'rh', 0x5e: 'f', 0x5f: 'y',
};
// Vowel signs after a consonant (ा ि ॉ ే ೈ ...).
const SIGNS: Record<number, string> = {
  0x3e: 'a', 0x3f: 'i', 0x40: 'i', 0x41: 'u', 0x42: 'u', 0x43: 'ri', 0x44: 'ri', 0x45: 'e', 0x46: 'e', 0x47: 'e', 0x48: 'ai',
  0x49: 'o', 0x4a: 'o', 0x4b: 'o', 0x4c: 'au', 0x56: 'i', 0x62: 'li', 0x63: 'li',
};
// Vowels written as letters (अ ओ ఎ ...), and the nasal and h marks.
const LETTERS: Record<number, string> = {
  0x00: 'n', 0x01: 'n', 0x02: 'n', 0x03: 'h',
  0x04: 'a', 0x05: 'a', 0x06: 'a', 0x07: 'i', 0x08: 'i', 0x09: 'u', 0x0a: 'u', 0x0b: 'ri', 0x0c: 'li', 0x0d: 'e', 0x0e: 'e',
  0x0f: 'e', 0x10: 'ai', 0x11: 'o', 0x12: 'o', 0x13: 'o', 0x14: 'au', 0x60: 'ri', 0x61: 'li', 0x72: 'e',
};
const VIRAMA = 0x4d;
const NUKTA = 0x3c;
// A nukta changes the letter before it: ज़ is z, फ़ is f, ड़ is r.
const WITH_NUKTA: Record<string, string> = { j: 'z', ph: 'f', d: 'r', dh: 'rh' };

/**
 * A word in Devanagari, Gujarati, Telugu or Kannada as rough Latin letters: स्क्रॉल → skrol,
 * सेटिंग्स → setings. A consonant keeps its "a" unless a vowel sign or virama follows, except at
 * the end of the word, where it is not said. Letters of other scripts are kept as they are.
 */
export function indicLatin(word: string): string {
  let out = '';
  let bare = false; // the last letter was a consonant still waiting for its vowel
  const vowel = () => {
    if (bare) out += 'a';
    bare = false;
  };
  for (const ch of word) {
    const cp = ch.codePointAt(0)!;
    const base = BLOCKS.find((b) => cp >= b && cp < b + 0x80);
    if (base === undefined) {
      vowel();
      out += ch;
      continue;
    }
    const o = cp - base;
    if (CONSONANTS[o]) {
      vowel();
      out += CONSONANTS[o];
      bare = true;
    } else if (o === VIRAMA) {
      bare = false;
    } else if (SIGNS[o] !== undefined) {
      out += SIGNS[o];
      bare = false;
    } else if (o === NUKTA) {
      out = out.replace(/(ph|dh|j|d)$/, (c) => WITH_NUKTA[c]);
    } else {
      vowel();
      out += LETTERS[o] ?? '';
    }
  }
  return out;
}

/**
 * The sound of a word in rough Latin letters, as a skeleton that forgives the usual differences
 * between an English spelling and the same word written in an Indian script: vowels and doubled
 * letters do not count, nor do c/k/q, f/ph, v/w, z/j, s/sh, t/th/ṭ or d/dh. A word that starts
 * with a vowel keeps one "a", so "open" (apn) is never "पानी" (pn).
 */
export function soundKey(latin: string): string {
  let s = latin.toLowerCase().replace(/[^a-z]/g, '');
  if (!s) return '';
  // One sound each: ch (C), sh, ph, and the breathy kh, gh, jh, th, dh, bh, rh.
  s = s
    .replace(/chh|ch/g, 'C')
    .replace(/sh/g, 's')
    .replace(/ph/g, 'f')
    .replace(/([kgjtdbr])h/g, '$1')
    .replace(/x/g, 'ks')
    .replace(/[cq]/g, 'k')
    .replace(/z/g, 'j')
    // A nasal before p or b is m: नंबर is "nambar".
    .replace(/n(?=[pb])/g, 'm');
  const lead = /^[aeiou]/.test(s) || /^[yw](?![aeiou])/.test(s) ? 'a' : '';
  // y and w are consonants only before a vowel ("yes", "question"); y also not after a vowel
  // (प्रीवियस, डायग्राम), where it is only the glide between two vowels.
  s = s.replace(/(?<=[aeiou])y|[yw](?![aeiou])/g, '').replace(/w/g, 'v');
  // An h after a consonant is breath, not a sound of its own.
  s = s.replace(/(?<=[^aeiou])h/g, '');
  s = s.replace(/[aeiou]/g, '').replace(/(.)\1+/g, '$1');
  return lead + s;
}

/** The sound skeleton of a word written in an Indian script. */
export const scriptSound = (word: string): string => soundKey(indicLatin(word));

// English words whose spelling hides how they are said in India, and so how Chrome writes them.
const SAY: Record<string, string[]> = {
  answer: ['ansar'],
  change: ['chenj'],
  close: ['kloz', 'klos'],
  eight: ['eit'],
  erase: ['irez', 'ires'],
  exam: ['egzam', 'eksam', 'ekzam'],
  is: ['iz', 'is'],
  listening: ['lisning'],
  new: ['nyu'],
  one: ['wan'],
  pause: ['poz', 'pos'],
  please: ['pliz'],
  resume: ['rizyum'],
  review: ['rivyu'],
  rough: ['raf'],
  two: ['tu'],
  whole: ['hol'],
};

/** Rough Latin letters for an English word as it is said: "question" → "kweschan". */
function englishLatin(word: string): string {
  return word
    .toLowerCase()
    .replace(/^wr/, 'r')
    .replace(/^kn/, 'n')
    .replace(/wh/g, 'w')
    .replace(/stion/g, 'schan')
    .replace(/[ts]ion/g, 'shan')
    .replace(/ture/g, 'char')
    .replace(/tch/g, 'ch')
    .replace(/ck/g, 'k')
    .replace(/qu/g, 'kw')
    .replace(/igh/g, 'i')
    .replace(/gh/g, 'g')
    .replace(/d?ge$/, 'j')
    .replace(/c(?=[eiy])/g, 's')
    .replace(/c(?!h)/g, 'k')
    .replace(/mb$/, 'm');
}

/** Every sound skeleton an English word may have. "th" is said as t or d ("the" is written द). */
export function englishSounds(word: string): string[] {
  const forms = SAY[word] ?? [englishLatin(word)];
  const all = forms.flatMap((f) => (f.includes('th') ? [f, f.replace(/th/g, 'd')] : [f]));
  return [...new Set(all.map(soundKey).filter(Boolean))];
}

/** Does a word in an Indian script sound like this English word ("न्यू" like "new")? */
export function soundsLike(word: string, english: string): boolean {
  const s = scriptSound(word);
  return !!s && englishSounds(english).includes(s);
}

/**
 * A lookup from a word in an Indian script to the English words it sounds like, built once from
 * the English command words. At most four, in the order the words were given.
 */
export function soundIndex(words: string[]): (word: string) => string[] {
  const bySound = new Map<string, string[]>();
  for (const w of words) {
    for (const s of englishSounds(w)) {
      const list = bySound.get(s) ?? [];
      if (!list.includes(w)) list.push(w);
      bySound.set(s, list);
    }
  }
  return (word) => (bySound.get(scriptSound(word)) ?? []).slice(0, 4);
}
