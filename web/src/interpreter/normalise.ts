// Step 1 of the pipeline: make text comparable without changing its meaning.

const DEVANAGARI_ZERO = 0x0966;

/** NFC, Devanagari digits to ASCII, lowercase Latin, trimmed, single spaces, no trailing punctuation. */
export function normalise(input: string): string {
  let t = input.normalize('NFC');
  t = t.replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - DEVANAGARI_ZERO));
  t = t.toLowerCase();
  t = t.replace(/\s+/g, ' ').trim();
  t = t.replace(/[\s.,?!।;:]+$/u, '').trim();
  return t;
}

/** Content keeps its case and inner punctuation; only digits, spacing and NFC are fixed. */
export function normaliseContent(input: string): string {
  return input
    .normalize('NFC')
    .replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - DEVANAGARI_ZERO))
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Key used only for matching commands: also drops inner punctuation and
 * evens out Devanagari spelling variants (chandrabindu vs anusvara, nukta).
 */
export function commandKey(input: string): string {
  return normalise(input)
    .replace(/[.,?!।;:"'“”‘’()]/g, ' ')
    .replace(/ँ/g, 'ं') // ँ -> ं
    .replace(/़/g, '') // nukta
    .replace(/\s+/g, ' ')
    .trim();
}

// Hesitation sounds. A human scribe would not write them, so Bolpen never does either.
// This is a fixed rule; the original words stay in the signed log.
const FILLER = /^(?:u+m+|u+h+m*|e+r+m*|h+m+|m{2,}|a+h+|a{2,}h*|अं+|उम्म?|हम्म+)[,.…]*$/i;

export function removeFillers(text: string): string {
  return text
    .split(/\s+/)
    .filter((w) => w && !FILLER.test(w))
    .join(' ')
    .replace(/^[,.\s]+/, '')
    .trim();
}

export function tokens(s: string): string[] {
  return s ? s.split(' ') : [];
}

export const isDevanagari = (s: string) => /[ऀ-ॿ]/.test(s);
