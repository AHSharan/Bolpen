// Which of the guided demo's lines was just said. Speech engines differ in punctuation,
// capitals and numbers ("4" or "four"), so lines are compared word by word.

const NUMBER_WORDS: Record<string, string> = { zero: '0', one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9', ten: '10', hundred: '100' };

const tokens = (s: string) =>
  s
    .toLowerCase()
    .replace(/['’]s\b/g, '')
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
    .split(' ')
    .filter(Boolean)
    .map((w) => NUMBER_WORDS[w] ?? w);

/** How much of a line the heard words cover (0 to 1). Numbers and grid points ("B3") must all be there. */
export function lineScore(line: string, heard: string): number {
  const want = tokens(line);
  if (!want.length) return 0;
  const have = new Set(tokens(heard));
  if (want.some((w) => /\d/.test(w) && !have.has(w))) return 0;
  return want.filter((w) => have.has(w)).length / want.length;
}

/** The line just said: the expected one or the one after it, whichever the words fit best; -1 for neither. */
export function matchLine(lines: string[], from: number, heard: string): number {
  let best = -1;
  let bestScore = 0;
  for (let j = from; j < Math.min(lines.length, from + 2); j++) {
    const s = lineScore(lines[j], heard);
    if (s >= 0.6 && s > bestScore) {
      best = j;
      bestScore = s;
    }
  }
  return best;
}
