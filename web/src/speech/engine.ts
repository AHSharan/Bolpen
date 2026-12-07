import { signal } from '@preact/signals';
import { getRecognitionCtor, isMobileBrowser } from './support';

export type EngineState = 'off' | 'starting' | 'listening' | 'hearing' | 'speaking' | 'error';

export interface FinalResult {
  transcript: string;
  alternatives: string[];
  confidence: number;
  startMs: number;
  endMs: number;
  lang: string;
}

const ERRORS: Record<string, string> = {
  'not-allowed': 'Microphone permission was blocked. Allow the microphone for this site, then try again.',
  'service-not-allowed': 'Speech recognition is blocked in this browser. Use Chrome or Edge, or Type instead.',
  network: 'Speech service unreachable. Check internet or switch to on-device.',
  'audio-capture': 'No microphone found.',
  'language-not-supported': 'This language is not available for speech recognition here.',
};

/**
 * Wraps the browser's SpeechRecognition with the behaviour an exam needs:
 * auto-restart when Chrome stops by itself, a safe backoff after errors,
 * never transcribing Bolpen's own voice, and honest status reporting.
 */
export class SpeechEngine {
  state = signal<EngineState>('off');
  interim = signal('');
  error = signal<string | null>(null);
  errorKind = signal<string | null>(null);
  usingOnDevice = signal(false);
  /** Network errors in a row (offline, or a browser that blocks the speech service). */
  networkFails = signal(0);
  onFinal: (r: FinalResult) => void = () => {};
  /** The speech service could not be reached, or listening started with no internet (see offline.ts). */
  onNetworkLost: (why: 'network-error' | 'offline') => void = () => {};

  lang = 'en-IN';
  preferOnDevice = false;
  private rec: any = null;
  private wanted = false;
  private tts = false;
  private ignoreUntil = 0;
  private backoff = 250;
  private restarts: number[] = [];
  private timer: ReturnType<typeof setTimeout> | null = null;
  private utterStart: number | null = null;
  private track: MediaStreamTrack | null = null;
  private phrases: string[] = [];
  private phrasesBroken = false;
  private localBroken = false;

  get supported() {
    return !!getRecognitionCtor();
  }

  /** Listening was asked for (it may be restarting between sessions). */
  get listening() {
    return this.wanted;
  }

  start(track?: MediaStreamTrack | null) {
    if (!this.supported) {
      this.fail('unsupported', "Voice input isn't supported in this browser. Use Chrome or Edge, or try 'Type instead'.");
      return;
    }
    this.track = track ?? null;
    // Already listening (voice was on before the exam began): restart so the exam's language
    // and its words to listen for take effect now, not at Chrome's next pause.
    const running = this.wanted && !!this.rec;
    this.wanted = true;
    this.restarts = [];
    this.backoff = 250;
    this.error.value = null;
    this.errorKind.value = null;
    if (running) this.restartSoon(0);
    else this.launch();
    if (typeof navigator !== 'undefined' && navigator.onLine === false) this.onNetworkLost('offline');
  }

  stop() {
    this.wanted = false;
    this.clearTimer();
    try {
      this.rec?.abort();
    } catch {
      /* already stopped */
    }
    this.rec = null;
    this.state.value = 'off';
    this.interim.value = '';
  }

  /** Change language; takes effect immediately by restarting. */
  setLang(lang: string) {
    if (lang === this.lang) return;
    this.lang = lang;
    this.restartSoon(0);
  }

  /** Words to boost (contextual biasing). Applied on the next (re)start. */
  setPhrases(list: string[]) {
    this.phrases = [...new Set(list.map((p) => p.trim()).filter(Boolean))].slice(0, 400);
  }

  setOnDevice(on: boolean) {
    this.preferOnDevice = on;
    this.localBroken = false;
    this.restartSoon(0);
  }

  /** The connection is back: try again now instead of after the error backoff. */
  retryNow() {
    this.backoff = 250;
    this.restartSoon(0);
  }

  /** Bolpen is about to speak: stop listening so we never transcribe ourselves. */
  holdForSpeech() {
    this.tts = true;
    this.interim.value = '';
    if (this.wanted) this.state.value = 'speaking';
    this.clearTimer();
    try {
      this.rec?.abort();
    } catch {
      /* fine */
    }
  }

  /** Speech finished: wait a 300 ms tail, then listen again. */
  releaseAfterSpeech() {
    this.tts = false;
    this.ignoreUntil = performance.now() + 300;
    if (this.wanted) this.restartSoon(300);
  }

  private restartSoon(ms: number) {
    if (!this.wanted) return;
    this.clearTimer();
    if (this.rec) {
      // onend will relaunch
      try {
        this.rec.abort();
      } catch {
        /* fine */
      }
      return;
    }
    this.timer = setTimeout(() => this.launch(), ms);
  }

  private clearTimer() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }

  private launch() {
    this.timer = null;
    if (!this.wanted || this.tts || this.rec) return;
    // Never spin: at most 40 starts per minute.
    const now = Date.now();
    this.restarts = this.restarts.filter((t) => now - t < 60_000);
    if (this.restarts.length >= 40) {
      this.fail('loop', 'Speech keeps stopping. Tap the microphone to try again, or use Type instead.');
      return;
    }
    this.restarts.push(now);

    const Ctor = getRecognitionCtor()!;
    const rec = new Ctor();
    // Chrome on Android repeats results in continuous mode. There, each session takes one
    // utterance and ends, and onend starts the next one straight away.
    const mobile = isMobileBrowser();
    rec.continuous = !mobile;
    rec.__finals = new Set<string>();
    rec.interimResults = true;
    rec.maxAlternatives = 3;
    rec.lang = this.lang;
    let local = false;
    if (this.preferOnDevice && !this.localBroken && 'processLocally' in rec) {
      try {
        rec.processLocally = true;
        local = true;
      } catch {
        local = false;
      }
    }
    this.usingOnDevice.value = local;
    const W = window as any;
    if (this.phrases.length && !this.phrasesBroken && typeof W.SpeechRecognitionPhrase === 'function') {
      try {
        rec.phrases = this.phrases.map((p) => new W.SpeechRecognitionPhrase(p, 5));
      } catch {
        this.phrasesBroken = true;
      }
    }

    rec.onstart = () => {
      if (this.rec !== rec) return;
      this.state.value = this.tts ? 'speaking' : 'listening';
      this.error.value = null;
      this.errorKind.value = null;
    };
    rec.onspeechstart = () => {
      if (this.rec !== rec) return;
      this.utterStart ??= performance.now();
      if (!this.tts) this.state.value = 'hearing';
    };
    rec.onspeechend = () => {
      if (this.rec === rec && !this.tts) this.state.value = 'listening';
    };
    rec.onresult = (e: any) => this.onResult(rec, e);
    rec.onerror = (e: any) => this.onError(e.error as string);
    rec.onend = () => {
      if (this.rec === rec) this.rec = null;
      this.interim.value = '';
      this.utterStart = null;
      if (this.wanted && !this.tts) {
        this.state.value = this.errorKind.value ? 'error' : 'starting';
        this.timer = setTimeout(() => this.launch(), this.backoff);
      } else if (!this.wanted) this.state.value = 'off';
    };

    this.rec = rec;
    this.state.value = 'starting';
    try {
      // Newer Chrome accepts an audio track, so one microphone stream feeds recognition,
      // the level meter and the audio capture. Older versions ignore the argument.
      if (this.track && this.track.readyState === 'live' && !mobile) rec.start(this.track);
      else rec.start();
    } catch {
      try {
        rec.start();
      } catch {
        this.rec = null;
        this.bumpBackoff();
        this.timer = setTimeout(() => this.launch(), this.backoff);
      }
    }
  }

  private onResult(rec: any, e: any) {
    if (this.rec !== rec) return;
    if (this.tts || performance.now() < this.ignoreUntil) {
      this.interim.value = '';
      return;
    }
    this.backoff = 250;
    if (this.networkFails.peek()) this.networkFails.value = 0;
    let interim = '';
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const r = e.results[i];
      if (r.isFinal) {
        const alternatives: string[] = [];
        for (let k = 0; k < r.length; k++) alternatives.push(String(r[k].transcript).trim());
        const transcript = alternatives[0] ?? '';
        // A phone session holds one utterance, so the same words again are a repeat, not speech.
        if (!rec.continuous && rec.__finals.has(transcript)) continue;
        rec.__finals.add(transcript);
        const end = performance.now();
        const start = this.utterStart ?? end - Math.max(800, transcript.length * 60);
        this.utterStart = null;
        if (transcript) this.onFinal({ transcript, alternatives, confidence: Number(r[0].confidence) || 0, startMs: start, endMs: end, lang: this.lang });
      } else {
        interim += r[0].transcript;
      }
    }
    if (interim && this.utterStart === null) this.utterStart = performance.now();
    this.interim.value = interim.trim();
  }

  private onError(kind: string) {
    if (kind === 'no-speech' || kind === 'aborted') return;
    if (kind === 'phrases-not-supported') {
      this.phrasesBroken = true;
      return;
    }
    if (kind === 'language-not-supported' && this.usingOnDevice.value) {
      // On-device pack missing for this language: fall back to cloud.
      this.localBroken = true;
      return;
    }
    if (kind === 'not-allowed' || kind === 'service-not-allowed' || kind === 'audio-capture') {
      this.wanted = false;
      this.fail(kind, ERRORS[kind]);
      return;
    }
    if (kind === 'network') this.networkFails.value++;
    this.errorKind.value = kind;
    this.error.value = ERRORS[kind] ?? `Speech stopped (${kind}). Trying again.`;
    this.bumpBackoff();
    if (kind === 'network') this.onNetworkLost('network-error');
  }

  private bumpBackoff() {
    this.backoff = Math.min(5000, this.backoff < 500 ? 500 : this.backoff * 2);
  }

  private fail(kind: string, message: string) {
    this.wanted = false;
    this.errorKind.value = kind;
    this.error.value = message;
    this.state.value = 'error';
    this.clearTimer();
    try {
      this.rec?.abort();
    } catch {
      /* fine */
    }
    this.rec = null;
  }
}

export type OnDeviceState = 'available' | 'downloadable' | 'downloading' | 'unavailable' | 'unsupported';

/** On-device recognition (Chrome 139+). Every call is feature-detected and may fail quietly. */
export async function onDeviceAvailability(lang: string): Promise<OnDeviceState> {
  const C = getRecognitionCtor() as any;
  if (!C || typeof C.available !== 'function') return 'unsupported';
  try {
    const r = await C.available({ langs: [lang], processLocally: true });
    return typeof r === 'string' ? (r as any) : 'unsupported';
  } catch {
    return 'unsupported';
  }
}

export async function installOnDevice(lang: string): Promise<boolean> {
  const C = getRecognitionCtor() as any;
  if (!C || typeof C.install !== 'function') return false;
  try {
    return !!(await C.install({ langs: [lang], processLocally: true }));
  } catch {
    return false;
  }
}

/** A single short recognition, used for saying the start code. */
export function listenOnce(lang = 'en-IN', timeoutMs = 8000): Promise<string> {
  return new Promise((resolve, reject) => {
    const Ctor = getRecognitionCtor();
    if (!Ctor) return reject(new Error('unsupported'));
    const rec = new Ctor();
    rec.lang = lang;
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    let done = false;
    const finish = (fn: () => void) => {
      if (done) return;
      done = true;
      clearTimeout(t);
      try {
        rec.abort();
      } catch {
        /* fine */
      }
      fn();
    };
    const t = setTimeout(() => finish(() => resolve('')), timeoutMs);
    rec.onresult = (e: any) => finish(() => resolve(String(e.results[0][0].transcript)));
    rec.onerror = (e: any) => finish(() => (e.error === 'no-speech' ? resolve('') : reject(new Error(e.error))));
    rec.onend = () => finish(() => resolve(''));
    try {
      rec.start();
    } catch (err) {
      finish(() => reject(err));
    }
  });
}
