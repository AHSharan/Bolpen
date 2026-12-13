// A screen's code and styles are files of their own, fetched when the screen first opens. When
// one does not arrive (the Wi-Fi drops for a second in the exam hall), it is asked for again. The
// build's own loader fetches a style file that failed once more on the next try.

/** How long to wait before each new try. */
export const WAITS_MS = [300, 1000, 2500];

/** Runs `load`, again after each wait while it fails. Rejects with the last reason when every try failed. */
export async function loadAgain<T>(load: () => Promise<T>, sleep: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms))): Promise<T> {
  for (const wait of WAITS_MS) {
    try {
      return await load();
    } catch {
      await sleep(wait);
    }
  }
  return load();
}
