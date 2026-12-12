// Number words in English, Hindi (Latin script) and Hindi (Devanagari).

const UNITS: Record<string, number> = {
  zero: 0, oh: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18,
  nineteen: 19, twenty: 20,
};
const TENS: Record<string, number> = { twenty: 20, thirty: 30, forty: 40, fourty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const HINDI: Record<string, number> = {
  shunya: 0, ek: 1, do: 2, teen: 3, tin: 3, char: 4, chaar: 4, paanch: 5, panch: 5, chhah: 6, chhe: 6, chah: 6, saat: 7, sat: 7,
  aath: 8, ath: 8, nau: 9, das: 10,
  'शून्य': 0, 'एक': 1, 'दो': 2, 'तीन': 3, 'चार': 4, 'पांच': 5, 'पाँच': 5, 'छह': 6, 'छः': 6, 'सात': 7, 'आठ': 8, 'नौ': 9, 'दस': 10,
};
// Sound-alikes Chrome produces for digits, accepted only where a number is expected.
const HOMOPHONES: Record<string, number> = { to: 2, too: 2, for: 4, won: 1, ate: 8 };

export interface NumberMatch {
  value: number;
  next: number; // index after the last token used
}

/**
 * Reads a whole number at tokens[i]: "15", "fifteen", "twenty five", "teen", "तीन".
 * Returns null if there is no number there.
 */
export function readInteger(tokens: string[], i: number, allowHomophones = false): NumberMatch | null {
  const t = tokens[i];
  if (t === undefined) return null;
  if (/^\d+$/.test(t)) return { value: Number(t), next: i + 1 };
  if (t in TENS && tokens[i + 1] !== undefined && UNITS[tokens[i + 1]] !== undefined && UNITS[tokens[i + 1]] < 10 && UNITS[tokens[i + 1]] > 0) {
    return { value: TENS[t] + UNITS[tokens[i + 1]], next: i + 2 };
  }
  if (t in TENS) return { value: TENS[t], next: i + 1 };
  if (t in UNITS) {
    if (tokens[i + 1] === 'hundred') {
      const rest = tokens[i + 2] === 'and' ? readInteger(tokens, i + 3) : readInteger(tokens, i + 2);
      const base = UNITS[t] * 100;
      if (rest && rest.value < 100) return { value: base + rest.value, next: rest.next };
      return { value: base, next: i + 2 };
    }
    return { value: UNITS[t], next: i + 1 };
  }
  if (t in HINDI) return { value: HINDI[t], next: i + 1 };
  if (allowHomophones && t in HOMOPHONES) return { value: HOMOPHONES[t], next: i + 1 };
  return null;
}

/** The whole phrase must be one number, e.g. "twenty five" -> 25. */
export function phraseToInteger(phrase: string, allowHomophones = false): number | null {
  const toks = phrase.split(' ').filter(Boolean);
  const m = readInteger(toks, 0, allowHomophones);
  return m && m.next === toks.length ? m.value : null;
}

/** Pulls digits out of speech such as "code four seven one nine" or "47 19" or "चार सात एक नौ". */
/** How digits are often misheard when said one at a time (only for codes and roll numbers). */
const CODE_SOUNDALIKES: Record<string, number> = { oh: 0, o: 0, tree: 3, free: 3, fore: 4, fife: 5, sex: 6, sax: 6, sicks: 6, nein: 9, nain: 9 };

/** The digits said in a sentence: "seven two six eight" → "7268", "double seven" → "77". */
export function extractDigits(text: string): string {
  const toks = text
    .toLowerCase()
    .replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x0966))
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean);
  let out = '';
  let repeat = 1; // "double seven" -> "77"
  for (const t of toks) {
    if (t === 'double') repeat = 2;
    else if (t === 'triple') repeat = 3;
    else if (/^\d+$/.test(t)) {
      out += t.length === 1 ? t.repeat(repeat) : t;
      repeat = 1;
    } else {
      const v = UNITS[t] ?? HINDI[t] ?? HOMOPHONES[t] ?? CODE_SOUNDALIKES[t];
      if (v !== undefined && v < 10) {
        out += String(v).repeat(repeat);
        repeat = 1;
      }
    }
  }
  return out;
}

const ORDINALS: Record<string, number> = {
  first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9, tenth: 10,
  '1st': 1, '2nd': 2, '3rd': 3, '4th': 4, '5th': 5, '6th': 6, '7th': 7, '8th': 8, '9th': 9, '10th': 10,
  pehla: 1, pahla: 1, doosra: 2, dusra: 2, teesra: 3, tisra: 3, 'पहला': 1, 'दूसरा': 2, 'तीसरा': 3,
};

/** "2", "two", "second", "number 2", "the second one", "option 3" -> the number, or null. */
export function choiceNumber(text: string): number | null {
  const t = text
    .toLowerCase()
    .replace(/[.,?!।]/g, '')
    .replace(/^(?:choose|pick|select|take|go with|number|option|the)\s+/g, '')
    .replace(/^(?:number|option|the)\s+/, '')
    .replace(/\s+(?:one|wala|vala|वाला)$/, '')
    .trim();
  if (t in ORDINALS) return ORDINALS[t];
  return phraseToInteger(t, true);
}

// After "sentence", "line", "word", "point" or "paragraph" a number is expected, so Chrome's
// mishearings of it count too: "on" is 1 and "fore" is 4 there (never in codes or answers).
const REFERENCE_SOUNDALIKES: Record<string, number> = { on: 1, fore: 4 };

/** The number in "sentence 2", "sentence to", "sentence on", "sentence २", "sentence second"; null if none. */
export function referenceNumber(text: string): number | null {
  const t = text
    .toLowerCase()
    .replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x0966))
    .replace(/[.,?!।]/g, '')
    .trim();
  return REFERENCE_SOUNDALIKES[t] ?? choiceNumber(t);
}

const ONES_WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS_WORDS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

/** Spoken English for a number, used when Bolpen reads equations back. */
export function numberToWords(n: number): string {
  if (!Number.isFinite(n)) return String(n);
  if (n < 0) return 'minus ' + numberToWords(-n);
  if (!Number.isInteger(n)) {
    const [int, frac] = String(n).split('.');
    return numberToWords(Number(int)) + ' point ' + frac.split('').map((d) => ONES_WORDS[Number(d)]).join(' ');
  }
  if (n < 20) return ONES_WORDS[n];
  if (n < 100) return TENS_WORDS[Math.floor(n / 10)] + (n % 10 ? ' ' + ONES_WORDS[n % 10] : '');
  if (n < 1000) return ONES_WORDS[Math.floor(n / 100)] + ' hundred' + (n % 100 ? ' and ' + numberToWords(n % 100) : '');
  if (n < 1_000_000) return numberToWords(Math.floor(n / 1000)) + ' thousand' + (n % 1000 ? ' ' + numberToWords(n % 1000) : '');
  return String(n);
}
