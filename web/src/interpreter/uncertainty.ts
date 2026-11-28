// Which words was the speech engine unsure about? Confidence alone is unreliable
// (Chrome often reports 0), so we also compare the alternative transcripts.

const STOP = new Set(['a', 'an', 'the', 'is', 'are', 'of', 'to', 'in', 'and', 'it', 'on', 'at', 'by', 'for', 'है', 'का', 'की', 'के', 'में', 'और']);

const clean = (w: string) => w.toLowerCase().replace(/[.,?!।;:“”"()]/g, '');

export function uncertainWords(transcript: string, alternatives: string[], confidence: number, vocab: string[] = []): string[] {
  const words = transcript.split(/\s+/).map(clean).filter(Boolean);
  const out = new Set<string>();
  const lowConfidence = confidence > 0 && confidence < 0.75;
  const alts = alternatives.filter((a) => a && a !== transcript).map((a) => new Set(a.split(/\s+/).map(clean)));
  const vocabSet = new Set(vocab.flatMap((v) => v.split(/\s+/)).map(clean));
  for (const w of words) {
    if (STOP.has(w) || /^\d+$/.test(w)) continue;
    if (lowConfidence) out.add(w);
    else if (alts.some((s) => !s.has(w))) out.add(w);
    else if (vocabSet.size && !vocabSet.has(w) && [...vocabSet].some((v) => v.length > 4 && near(v, w))) out.add(w);
  }
  return [...out];
}

/** Close to a subject word but not equal: probably a mishearing of it. */
function near(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 2 || a === b) return false;
  // Inflections ("scatters" for "scattering") share a long prefix: not a mishearing.
  let prefix = 0;
  while (prefix < Math.min(a.length, b.length) && a[prefix] === b[prefix]) prefix++;
  if (prefix >= 5 && prefix >= Math.min(a.length, b.length) - 3) return false;
  let same = 0;
  for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] === b[i]) same++;
  return same / Math.max(a.length, b.length) >= 0.6;
}
