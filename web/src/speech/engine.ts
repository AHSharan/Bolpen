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

/** How long after Bolpen stops speaking listening starts again (the sound card's tail). */
export const AFTER_SPEECH_MS = 120;
/** Chrome's "speech started" comes about this long after the speech did. */
export const SPEECH_START_LAG_MS = 250;
/** The first half-heard words of a sentence come about this long after its first word. */
export const FIRST_WORDS_LAG_MS = 700;
/** A session shorter than this ended by itself, not after listening: restart after the backoff. */
export const BRIEF_SESSION_MS = 1500;
/** Bolpen "speaking" this long with no sound is stuck: listening starts again by itself. */
export const SILENT_SPEECH_MS = 30_000;

const ERRORS: Record<string, string> = {
  'not-allowed': 'Microphone permission was blocked. Allow the microphone for this site, then try again.',
  'service-not-allowed': 'Speech recognition is blocked in this browser. Use Chrome or Edge, or Type instead.',
  network: 'Speech service unreachable. Check internet or switch to on-device.',
  'audio-capture': 'No microphone is working: it may be unplugged, or in use by another app. Check it, then tap the microphone to try again.',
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
  /** Bolpen's voice can be heard right now (see the watch in holdForSpeech). */
  audible: () => boolean = () => false;
  /** Reading aloud got stuck and is given up: whoever started it should stop it. */
  onSpeechStuck: () => void = () => {};

  lang = 'en-IN';
  preferOnDevice = false;
  private rec: any = null;
  private wanted = false;
  private tts = false;
  private ignoreUntil = 0;
  private backoff = 250;
  private restarts: number[] = [];
  private timer: ReturnType<typeof setTimeout> | null = null;
  private speechWatch: ReturnType<typeof setInterval> | null = null;
  private utterStart: number | null = null;
  /** When the last sentence passed on ended: the next one's recording never starts before it. */
  private lastEnd = 0;
  private track: MediaStreamTrack | null = null;
  protected phrases: string[] = [];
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
    // What the student was saying as Bolpen began to speak is theirs: keep it.
    if (this.rec && !this.tts) this.keepHalfHeard(this.rec);
    this.tts = true;
    this.watchSpeech();
    this.interim.value = '';
    if (this.wanted) this.state.value = 'speaking';
    this.clearTimer();
    try {
      this.rec?.abort();
    } catch {
      /* fine */
    }
  }

  /**
   * A reading that never says it has ended (a voice that hangs while loading) must not leave the
   * student unheard for the rest of the exam: after a long silence, listening comes back.
   */
  private watchSpeech() {
    this.stopSpeechWatch();
    let lastSound = performance.now();
    this.speechWatch = setInterval(() => {
      const now = performance.now();
      if (this.audible()) lastSound = now;
      if (now - lastSound < SILENT_SPEECH_MS) return;
      this.stopSpeechWatch();
      this.onSpeechStuck();
      if (this.tts) this.releaseAfterSpeech();
    }, 1000);
  }

  private stopSpeechWatch() {
    if (this.speechWatch) clearInterval(this.speechWatch);
    this.speechWatch = null;
  }

  /**
   * Speech finished: listen again after a short tail. The sound card plays a little after the
   * voice reports it has ended, so listening starts once that is over, not at once; any longer
   * and the first words of an answer said straight after a question is read are lost.
   */
  releaseAfterSpeech() {
    this.tts = false;
    this.stopSpeechWatch();
    this.ignoreUntil = performance.now() + AFTER_SPEECH_MS;
    if (this.wanted) this.restartSoon(AFTER_SPEECH_MS);
  }

  private restartSoon(ms: number) {
    if (!this.wanted) return;
    this.clearTimer();
    if (this.rec) {
      // A change of language or engine stops this session mid-sentence: keep what it had heard.
      this.keepHalfHeard(this.rec);
      this.rec.__restart = true;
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

  /**
   * Words Chrome had heard but not yet confirmed when the session stopped: Chrome ending it by
   * itself, Bolpen starting to speak, or a change of language. Stopping throws them away, so they
   * are passed on as said, with no confidence (the answer marks them to check), and anything the
   * stopped session still sends is ignored, so nothing is written twice.
   */
  private keepHalfHeard(rec: any) {
    const transcript = this.interim.peek().trim();
    this.interim.value = '';
    rec.__kept = true;
    if (!transcript) return;
    const end = performance.now();
    const start = this.utterStart ?? end - Math.max(800, transcript.length * 60);
    this.utterStart = null;
    this.lastEnd = end;
    this.onFinal({ transcript, alternatives: [transcript], confidence: 0, startMs: start, endMs: end, lang: rec.lang || this.lang });
  }

  private clearTimer() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }

  /** The recogniser for the next session: Chrome's own (engine-eleven.ts adds another). */
  protected newRecogniser(): any {
    return new (getRecognitionCtor()!)();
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

    const rec = this.newRecogniser();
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
      // Chrome notices speech a moment after it begins: the clip starts a little earlier.
      this.utterStart ??= Math.max(this.lastEnd, performance.now() - SPEECH_START_LAG_MS);
      if (!this.tts) this.state.value = 'hearing';
    };
    rec.onspeechend = () => {
      if (this.rec === rec && !this.tts) this.state.value = 'listening';
    };
    rec.onresult = (e: any) => this.onResult(rec, e);
    rec.onerror = (e: any) => this.onError(rec, e.error as string);
    rec.onend = () => {
      // A session already given up (stopped, or failed) changes nothing: the reason stays shown.
      if (this.rec !== rec) return;
      // Chrome ended the session by itself (it does every so often): keep the unconfirmed words.
      if (this.wanted && !this.tts && !rec.__kept) this.keepHalfHeard(rec);
      this.rec = null;
      this.interim.value = '';
      this.utterStart = null;
      if (this.wanted && !this.tts) {
        const failed = !!this.errorKind.value;
        this.state.value = failed ? 'error' : 'starting';
        // After a session that ran a while, listen again at once: anything said in the gap is
        // lost. After an error, or a session that ended as soon as it began (no speech service,
        // a blocked microphone), wait the backoff instead of spinning.
        const brief = !rec.__restart && performance.now() - (rec.__startedAt ?? 0) < BRIEF_SESSION_MS;
        this.timer = setTimeout(() => this.launch(), failed || brief ? this.backoff : 0);
      } else if (!this.wanted) this.state.value = 'off';
    };

    this.rec = rec;
    rec.__startedAt = performance.now();
    this.state.value = 'starting';
    try {
      // Newer Chrome accepts an audio track, so one microphone stream feeds recognition,
      // the level meter and the audio capture. Older versions ignore the argument.
      rec.__track = !!this.track && this.track.readyState === 'live' && !mobile;
      if (rec.__track) rec.start(this.track);
      else rec.start();
    } catch {
      try {
        rec.__track = false;
        rec.start();
      } catch {
        this.rec = null;
        this.bumpBackoff();
        this.timer = setTimeout(() => this.launch(), this.backoff);
      }
    }
  }

  private onResult(rec: any, e: any) {
    // A stopped session's words were already passed on (keepHalfHeard).
    if (this.rec !== rec || rec.__kept) return;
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
        if (!transcript) continue;
        this.lastEnd = end;
        this.onFinal({ transcript, alternatives, confidence: Number(r[0].confidence) || 0, startMs: start, endMs: end, lang: rec.lang || this.lang });
      } else {
        interim += r[0].transcript;
      }
    }
    // Chrome marks the start of speech once a session; later sentences are first seen as
    // half-heard words, which arrive well after the first word was said. The recording of each
    // sentence starts that much earlier, so its first word is not cut off.
    if (interim && this.utterStart === null) this.utterStart = Math.max(this.lastEnd, performance.now() - FIRST_WORDS_LAG_MS);
    this.interim.value = interim.trim();
  }

  private onError(rec: any, kind: string) {
    if (this.rec !== rec || kind === 'no-speech' || kind === 'aborted') return;
    if (kind === 'phrases-not-supported') {
      this.phrasesBroken = true;
      return;
    }
    if (kind === 'language-not-supported' && this.usingOnDevice.value) {
      // On-device pack missing for this language: fall back to cloud.
      this.localBroken = true;
      return;
    }
    if (kind === 'audio-capture' && rec.__track) {
      // The microphone it was started with is gone (a headset unplugged or switched): try once
      // more with the one the browser uses now, before saying there is none.
      this.track = null;
      rec.__restart = true;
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
