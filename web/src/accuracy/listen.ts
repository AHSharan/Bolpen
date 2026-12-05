import { getRecognitionCtor } from '../speech/support';

// One phrase read aloud on the Accuracy page: a separate, single recognition with Chrome's three
// guesses and no word list (as in an exam), so the score is Chrome's plain hearing plus Bolpen.

export interface Heard {
  heard: string;
  alternatives: string[];
  confidence: number;
  /** From the end of speech to the result, in ms. */
  ms?: number;
}

export interface Listening {
  done: Promise<Heard>;
  stop: () => void;
}

export function listenTake(lang: string, onInterim: (words: string) => void, timeoutMs = 15000): Listening {
  const Ctor = getRecognitionCtor();
  let stop = () => {};
  const done = new Promise<Heard>((resolve, reject) => {
    if (!Ctor) return reject(new Error('unsupported'));
    const rec = new Ctor();
    rec.lang = lang;
    rec.continuous = false;
    rec.interimResults = true;
    rec.maxAlternatives = 3;
    let ended = false;
    let speechEnd = 0;
    const finish = (h: Heard) => {
      if (ended) return;
      ended = true;
      clearTimeout(timer);
      try {
        rec.abort();
      } catch {
        /* already stopped */
      }
      resolve(h);
    };
    const timer = setTimeout(() => finish({ heard: '', alternatives: [], confidence: 0 }), timeoutMs);
    stop = () => finish({ heard: '', alternatives: [], confidence: 0 });
    rec.onspeechend = () => (speechEnd = performance.now());
    rec.onresult = (e: any) => {
      const r = e.results[e.results.length - 1];
      if (!r.isFinal) return onInterim(String(r[0].transcript));
      const all = Array.from({ length: r.length }, (_, i) => String(r[i].transcript).trim());
      finish({ heard: all[0], alternatives: all.slice(1).filter((a) => a && a !== all[0]), confidence: Number(r[0].confidence) || 0, ms: speechEnd ? Math.round(performance.now() - speechEnd) : undefined });
    };
    rec.onerror = (e: any) => {
      if (e.error === 'no-speech' || e.error === 'aborted') return finish({ heard: '', alternatives: [], confidence: 0 });
      ended = true;
      clearTimeout(timer);
      reject(new Error(e.error));
    };
    rec.onend = () => finish({ heard: '', alternatives: [], confidence: 0 });
    try {
      rec.start();
    } catch (err) {
      ended = true;
      clearTimeout(timer);
      reject(err);
    }
  });
  return { done, stop: () => stop() };
}
