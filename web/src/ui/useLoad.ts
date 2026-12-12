import { useEffect, useState } from 'preact/hooks';

/** A sentence for a failed call: the server's own words, or that it could not be reached. */
export function problem(e: unknown): string {
  const err = e as { status?: number; message?: string };
  return err?.status ? err.message || 'Something went wrong.' : 'Cannot reach the centre server. Check the connection and try again.';
}

/** Loads something from the server for a screen, optionally again every few seconds. `initial` is shown until it arrives. */
export function useLoad<T>(load: () => Promise<T>, deps: unknown[] = [], everyMs = 0, initial: T | null = null) {
  const [data, setData] = useState<T | null>(initial);
  const [error, setError] = useState<string | null>(null);
  const [round, setRound] = useState(0);
  useEffect(() => {
    let alive = true;
    const run = () =>
      load().then(
        (d) => {
          if (!alive) return;
          setData(d);
          setError(null);
        },
        (e) => alive && setError(problem(e)),
      );
    void run();
    const timer = everyMs ? setInterval(run, everyMs) : 0;
    return () => {
      alive = false;
      if (timer) clearInterval(timer);
    };
  }, [...deps, round]);
  return { data, error, reload: () => setRound((n) => n + 1), setData };
}
