// Damerau-Levenshtein (optimal string alignment) distance, for characters or tokens.
export function editDistance<T>(a: ArrayLike<T>, b: ArrayLike<T>, eq: (x: T, y: T) => boolean = (x, y) => x === y): number {
  const n = a.length;
  const m = b.length;
  const d: number[][] = Array.from({ length: n + 1 }, (_, i) => Array.from({ length: m + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      const cost = eq(a[i - 1], b[j - 1]) ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && eq(a[i - 1], b[j - 2]) && eq(a[i - 2], b[j - 1])) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[n][m];
}

/** Two words count as the same if they are equal, or long enough and one edit apart ("prashn"/"prashna"). */
export function sameWord(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.min([...a].length, [...b].length) < 4) return false;
  return editDistance([...a], [...b]) <= 1;
}

/**
 * Token-level distance between an utterance and a command phrase.
 * Only phrases of three or more words allow one token of difference.
 */
export function phraseMatches(utterance: string[], phrase: string[]): boolean {
  if (Math.abs(utterance.length - phrase.length) > 1) return false;
  // One-word commands ("pause", "undo") must match exactly: "cause" must never pause.
  if (phrase.length === 1) return utterance.length === 1 && utterance[0] === phrase[0];
  const allowed = phrase.length >= 3 ? 1 : 0;
  return editDistance(utterance, phrase, sameWord) <= allowed;
}
