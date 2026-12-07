// The parts of reading aloud with Piper that need no browser: turning the phonemizer's output
// into one list of sound ids per sentence, the speaking speed, and a queue that lets the first
// sentence play while the next is still being made. Used by the Piper worker and tested alone.

/** The voice's .onnx.json, as much of it as Bolpen reads. */
export interface PiperConfig {
  audio: { sample_rate: number };
  espeak: { voice: string };
  inference: { noise_scale: number; length_scale: number; noise_w: number };
  phoneme_id_map: Record<string, number[]>;
  num_speakers: number;
  /** Piper 1.5 voices read some vowel pairs ("aɪ") as one sound with its own id. */
  vowel_clusters?: string[][];
}

const one = (config: PiperConfig, phoneme: string): number | undefined => config.phoneme_id_map[phoneme]?.[0];

/** A sentence longer than this many ids is split at a comma, so the first sound comes sooner. */
export const LONG_SENTENCE = 400;

/**
 * The phonemizer gives sound ids for the whole text, each sentence wrapped in start ("^") and
 * end ("$") marks with a pad ("_") after every sound. This splits them into sentences, merges
 * the vowel pairs a Piper 1.5 voice knows as one sound, and splits very long sentences at a
 * comma, semicolon or colon.
 */
export function sentenceIds(ids: number[], config: PiperConfig, maxLen = LONG_SENTENCE): number[][] {
  const bos = one(config, '^') ?? 1;
  const eos = one(config, '$') ?? 2;
  const pad = one(config, '_') ?? 0;
  const groups: number[][] = [];
  let cur: number[] | null = null;
  for (const id of ids) {
    if (id === bos && (!cur || cur.length === 0 || cur[cur.length - 1] === eos)) {
      if (cur) groups.push(cur);
      cur = [id];
      continue;
    }
    (cur ??= [bos]).push(id);
  }
  if (cur) groups.push(cur);

  const pairs = (config.vowel_clusters ?? [])
    .map(([a, b]) => ({ a: one(config, a), b: one(config, b), ab: one(config, a + b) }))
    .filter((p): p is { a: number; b: number; ab: number } => p.a !== undefined && p.b !== undefined && p.ab !== undefined);
  const merged = groups.map((g) => {
    if (!pairs.length) return g;
    const out: number[] = [];
    for (let i = 0; i < g.length; i++) {
      const p = g[i + 1] === pad ? pairs.find((x) => x.a === g[i] && x.b === g[i + 2]) : undefined;
      if (p) {
        out.push(p.ab);
        i += 2;
      } else out.push(g[i]);
    }
    return out;
  });

  const breaks = new Set([',', ';', ':'].map((c) => one(config, c)).filter((x): x is number => x !== undefined));
  const sounds = (g: number[]) => g.some((id) => id !== bos && id !== eos && id !== pad && id !== one(config, ' '));
  return merged.flatMap((g) => splitLong(g, maxLen, breaks, bos, eos, pad)).filter(sounds);
}

function splitLong(g: number[], maxLen: number, breaks: Set<number>, bos: number, eos: number, pad: number): number[][] {
  const out: number[][] = [];
  let rest = g;
  while (rest.length > maxLen) {
    let cut = -1;
    for (let i = maxLen - 2; i > 2; i--) {
      if (breaks.has(rest[i]) && rest[i + 1] === pad) {
        cut = i + 2;
        break;
      }
    }
    if (cut < 0) break;
    out.push([...rest.slice(0, cut), eos]);
    rest = [bos, pad, ...rest.slice(cut)];
  }
  out.push(rest);
  return out;
}

/** Piper's speed: a shorter length scale speaks faster. Reading speed 1.3x -> length / 1.3. */
export function lengthScale(config: PiperConfig, rate: number): number {
  const r = Number.isFinite(rate) && rate > 0 ? Math.min(2, Math.max(0.5, rate)) : 1;
  return (config.inference.length_scale || 1) / r;
}

/** A queue that is read while it is still being filled: sentences play as soon as they are ready. */
export class SoundQueue<T> {
  private items: T[] = [];
  private waiting: ((r: IteratorResult<T>) => void) | null = null;
  private failWaiting: ((e: unknown) => void) | null = null;
  private closed = false;
  private error: unknown = null;

  push(item: T) {
    if (this.closed) return;
    if (this.waiting) {
      const w = this.waiting;
      this.waiting = this.failWaiting = null;
      w({ value: item, done: false });
    } else this.items.push(item);
  }

  close() {
    this.closed = true;
    if (this.waiting) {
      const w = this.waiting;
      this.waiting = this.failWaiting = null;
      w({ value: undefined, done: true });
    }
  }

  fail(e: unknown) {
    this.error = e;
    this.closed = true;
    if (this.failWaiting) {
      const f = this.failWaiting;
      this.waiting = this.failWaiting = null;
      f(e);
    }
  }

  next(): Promise<IteratorResult<T>> {
    if (this.items.length) return Promise.resolve({ value: this.items.shift()!, done: false });
    if (this.error) return Promise.reject(this.error);
    if (this.closed) return Promise.resolve({ value: undefined, done: true });
    return new Promise((resolve, reject) => {
      this.waiting = resolve;
      this.failWaiting = reject;
    });
  }

  [Symbol.asyncIterator]() {
    return { next: () => this.next() };
  }
}
