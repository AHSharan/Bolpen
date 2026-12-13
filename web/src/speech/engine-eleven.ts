import { signal } from '@preact/signals';
import { SpeechEngine } from './engine';
import { asSpoken, knownNames } from './eleven-text';
import { Downsampler, PCM_RATE, toBase64 } from './pcm';
import { loudness, NO_WORDS_MS, QuietWatch, type KnownLevels } from './quiet';

// ElevenLabs speech to text, for a student who chooses it in Settings. It is the same engine as
// Chrome's (holding while Bolpen speaks, restarting, keeping half-heard words), with another
// recogniser in it: one that streams the microphone's sound to ElevenLabs over its own
// connection. Anything that goes wrong puts Chrome's recogniser back at once.
// https://elevenlabs.io/docs/api-reference/speech-to-text/v-1-speech-to-text-realtime

const SOCKET = 'wss://api.elevenlabs.io/v1/speech-to-text/realtime';
/** Sent about ten times a second. */
const SEND_SAMPLES = PCM_RATE / 10;
/** Sound kept while the connection opens, so the first words are not lost. */
const KEEP_SAMPLES = PCM_RATE * 20;
const OPEN_MS = 8000;
const NO_SOUND_MS = 4000;
/**
 * A pause this long ends a sentence, about as Chrome does. Bolpen measures it (quiet.ts) and tells
 * ElevenLabs, which left to itself takes talk in the background for speech and never ends one.
 */
export const END_MS = 800;
/** Shorter sound than this with no words from it is a knock or a cough: there is no sentence to end. */
const A_WORD_MS = 150;
/**
 * The room between the student's words is sent as silence, so nobody else's words are written. The
 * sound just after and just before their voice is sent as it is, so no word loses its ends.
 */
const TAIL_MS = 300;
const BEFORE_SAMPLES = PCM_RATE * 0.3;
/** An ended sentence comes back in under half a second. After this long its words are taken as they stand. */
const REPLY_MS = 3000;
/** Sessions that close this soon, this many times in a row, are a fault and not a pause. */
const SHORT_MS = 3000;
const SHORT_TIMES = 3;

/** Messages that only end or annotate a session: not a reason to give up on ElevenLabs. */
const HARMLESS = new Set(['commit_throttled', 'insufficient_audio_activity', 'session_time_limit_exceeded', 'keyterms_update_rejected', 'warning']);
/** Anything with an error in it that is not in the list above. */
const isFault = (m: Msg) => !!m.error && !HARMLESS.has(m.message_type);

interface Msg {
  message_type: string;
  text?: string;
  error?: string;
}

/** What it needs from the page: the microphone's sound, a token, and a connection. */
export interface ElevenDeps {
  onChunk: (fn: (chunk: Float32Array) => void) => () => void;
  sampleRate: () => number;
  token: () => Promise<{ token: string; model: string }>;
  socket?: (url: string) => WebSocket;
}

export function socketUrl(o: { token: string; model: string; lang: string }): string {
  const q = new URLSearchParams({
    model_id: o.model,
    audio_format: 'pcm_16000',
    language_code: o.lang.split('-')[0].toLowerCase(),
    commit_strategy: 'manual',
    token: o.token,
  });
  return `${SOCKET}?${q}`;
}

/** A recogniser with the browser's own shape (start, abort, onresult, onend), backed by ElevenLabs. */
export class ElevenRecognition {
  interimResults = true;
  maxAlternatives = 1;
  lang = 'en-IN';
  onstart: (() => void) | null = null;
  onresult: ((e: unknown) => void) | null = null;
  onerror: ((e: { error: string }) => void) | null = null;
  onend: (() => void) | null = null;
  onspeechstart: (() => void) | null = null;
  onspeechend: (() => void) | null = null;

  private names: Set<string>;
  private running = false;
  private ready = false;
  private openedAt = 0;
  private speaking = false;
  private ws: WebSocket | null = null;
  private off: (() => void) | null = null;
  private down: Downsampler | null = null;
  private waiting: Int16Array[] = [];
  private waitingSamples = 0;
  private heardSound = false;
  private timers: ReturnType<typeof setTimeout>[] = [];
  /** Sound kept back while only the room is heard: the start of the next word, if one comes. */
  private held: Int16Array[] = [];
  private heldSamples = 0;
  /** How long since the student was last heard, and how much of them since the last sentence ended. */
  private quietMs = TAIL_MS;
  private spokenMs = 0;
  /** The sentence so far, and the most words it has had. */
  private partial = '';
  private most = 0;
  private last = '';
  /** Waiting for the sentence just ended to come back. */
  private ending: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private deps: ElevenDeps,
    // Not called "phrases": the engine gives Chrome's recogniser a list of its own by that name.
    private terms: string[],
    private gaveUp: (why: string) => void,
    private short: { times: number },
    private watch = new QuietWatch(),
  ) {
    this.names = knownNames(terms);
  }

  /** Always one long session: a phone's one-sentence sessions are Chrome's own trouble. */
  get continuous() {
    return true;
  }
  set continuous(_on: boolean) {
    /* see above */
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.down = new Downsampler(this.deps.sampleRate());
    this.off = this.deps.onChunk((c) => this.sound(c));
    this.timers.push(setTimeout(() => !this.heardSound && this.fail('no sound from the microphone'), NO_SOUND_MS));
    this.timers.push(setTimeout(() => !this.ready && this.fail('no answer from ElevenLabs'), OPEN_MS));
    // What is said from now on is kept and sent, so listening has begun even before it connects.
    setTimeout(() => this.running && this.onstart?.(), 0);
    void this.connect();
  }

  abort() {
    this.finish();
  }
  stop() {
    this.finish();
  }

  private async connect() {
    try {
      const t = await this.deps.token();
      if (!this.running) return;
      const url = socketUrl({ ...t, lang: this.lang });
      const ws = this.deps.socket ? this.deps.socket(url) : new WebSocket(url);
      this.ws = ws;
      ws.onmessage = (e) => this.message(String(e.data));
      ws.onerror = () => this.ws === ws && !this.ready && this.fail('no connection to ElevenLabs');
      ws.onclose = () => this.ws === ws && this.closed();
    } catch (e) {
      this.fail((e as Error)?.message || 'no token');
    }
  }

  private message(data: string) {
    if (!this.running) return;
    let m: Msg;
    try {
      m = JSON.parse(data) as Msg;
    } catch {
      return;
    }
    if (m.message_type === 'session_started') {
      this.ready = true;
      this.openedAt = performance.now();
      const terms = [...new Set(this.terms)].filter((p) => p.length > 2 && p.length <= 40 && p.split(' ').length <= 4).slice(0, 50);
      if (terms.length) this.ws?.send(JSON.stringify({ message_type: 'update_keyterms', keyterms: terms }));
      this.flush();
    } else if (m.message_type === 'partial_transcript') this.words(m.text ?? '', false);
    else if (m.message_type === 'committed_transcript') this.words(m.text ?? '', true);
    else if (isFault(m)) this.fail(m.message_type);
  }

  private words(text: string, final: boolean) {
    const said = asSpoken(text, this.names);
    if (final) {
      // The same sentence sent twice, with nothing heard since it was written the first time.
      if (!this.ending && !this.partial && this.spokenMs < A_WORD_MS && said === this.last) return;
      this.last = said;
      const shown = this.partial;
      this.sentenceOver();
      // Half-heard words that turned out to be nothing are taken off the screen.
      if (!said && shown) this.onresult?.({ resultIndex: 0, results: [Object.assign([{ transcript: '', confidence: 0 }], { isFinal: false })] });
    } else {
      this.partial = said;
      // Only more words are new words: noise makes it change its mind about the old ones for ever.
      const n = said ? said.split(' ').length : 0;
      if (n > this.most) {
        this.most = n;
        this.watch.words();
      }
    }
    if (said && !this.speaking) {
      this.speaking = true;
      this.onspeechstart?.();
    }
    if (said || !final) {
      // Confidence 0 means "not given": no word is marked to check on a guess.
      const result = Object.assign([{ transcript: said, confidence: 0 }], { isFinal: final });
      this.onresult?.({ resultIndex: 0, results: [result] });
    }
    if (final) {
      this.short.times = 0;
      this.speaking = false;
      this.onspeechend?.();
    }
  }

  private sound(chunk: Float32Array) {
    if (!this.running || !this.down) return;
    this.heardSound = true;
    const ms = (chunk.length / this.deps.sampleRate()) * 1000;
    const student = this.watch.hear(loudness(chunk), ms);
    this.quietMs = student ? 0 : this.quietMs + ms;
    // In the first second any sound counts as the student: their words will tell.
    if (student && this.watch.ready) this.spokenMs += ms;
    const s = this.down.push(chunk);
    if (student || this.quietMs <= TAIL_MS || !this.watch.ready) {
      for (const h of this.held) this.queue(h);
      this.held = [];
      this.heldSamples = 0;
      this.queue(s);
    } else {
      this.held.push(s);
      this.heldSamples += s.length;
      while (this.heldSamples - this.held[0].length >= BEFORE_SAMPLES) {
        const room = this.held.shift()!;
        this.heldSamples -= room.length;
        this.queue(new Int16Array(room.length));
      }
    }
    while (!this.ready && this.waitingSamples > KEEP_SAMPLES) this.waitingSamples -= this.waiting.shift()!.length;
    if (this.ready && this.waitingSamples >= SEND_SAMPLES) this.flush();
    this.endIfQuiet();
  }

  private queue(s: Int16Array) {
    this.waiting.push(s);
    this.waitingSamples += s.length;
  }

  /** Ends the sentence once the student has been quiet long enough, or when only noise goes on. */
  private endIfQuiet() {
    if (!this.ready || this.ending || !(this.partial || this.spokenMs >= A_WORD_MS)) return;
    const quiet = this.quietMs >= END_MS && !this.watch.starting;
    // As loud as the student, but no new words: something else is making the noise.
    const onlyNoise = !!this.partial && this.watch.sinceWords >= NO_WORDS_MS;
    if ((!quiet && !onlyNoise) || this.ws?.readyState !== 1) return;
    this.flush();
    this.ws.send(JSON.stringify({ message_type: 'input_audio_chunk', audio_base_64: '', commit: true, sample_rate: PCM_RATE }));
    // Anything said from here on is the next sentence.
    this.spokenMs = 0;
    this.ending = setTimeout(() => this.noReply(), REPLY_MS);
  }

  private sentenceOver() {
    if (this.ending) clearTimeout(this.ending);
    this.ending = null;
    this.partial = '';
    this.most = 0;
  }

  /** The ended sentence never came back. */
  private noReply() {
    this.ending = null;
    if (!this.running || !this.partial) return;
    // A new session: the engine writes the words as they stand, once, and the old session can send nothing more.
    (this as { __restart?: boolean }).__restart = true;
    this.finish();
  }

  private flush() {
    if (!this.waitingSamples || this.ws?.readyState !== 1) return;
    const all = new Int16Array(this.waitingSamples);
    let at = 0;
    for (const w of this.waiting) {
      all.set(w, at);
      at += w.length;
    }
    this.waiting = [];
    this.waitingSamples = 0;
    // At most half a second in one message: what was kept while connecting goes in several.
    for (let i = 0; i < all.length; i += PCM_RATE / 2)
      this.ws.send(JSON.stringify({ message_type: 'input_audio_chunk', audio_base_64: toBase64(all.subarray(i, i + PCM_RATE / 2)), commit: false, sample_rate: PCM_RATE }));
  }

  /** The connection closed by itself: an ordinary end (the engine starts another), unless it keeps happening. */
  private closed() {
    if (!this.running) return;
    if (!this.ready) return this.fail('no connection to ElevenLabs');
    if (performance.now() - this.openedAt < SHORT_MS && ++this.short.times >= SHORT_TIMES) return this.fail('the connection keeps closing');
    this.finish();
  }

  private fail(why: string) {
    if (!this.running) return;
    this.gaveUp(why);
    // Chrome's recogniser starts straight away, with no wait.
    (this as { __restart?: boolean }).__restart = true;
    this.finish();
  }

  private finish() {
    if (!this.running) return;
    this.running = false;
    this.timers.forEach(clearTimeout);
    if (this.ending) clearTimeout(this.ending);
    this.ending = null;
    this.off?.();
    this.waiting = [];
    this.waitingSamples = 0;
    const ws = this.ws;
    this.ws = null;
    try {
      ws?.close();
    } catch {
      /* already closed */
    }
    setTimeout(() => this.onend?.(), 0);
  }
}

/**
 * The speech engine with both recognisers: Chrome's unless `eleven` is on. The same calls and
 * signals either way, so the rest of Bolpen does not know which one is listening.
 */
export class ElevenEngine extends SpeechEngine {
  /** ElevenLabs is doing the listening. */
  eleven = signal(false);
  /** ElevenLabs failed and Chrome took over. */
  onFallback: (why: string) => void = () => {};
  /** The levels measured when this student calibrated, if they did. */
  known: KnownLevels | null = null;
  private short = { times: 0 };
  /** The room and the student's voice, kept from one session to the next. */
  private watch = new QuietWatch();

  constructor(private deps: ElevenDeps) {
    super();
  }

  get supported() {
    return this.eleven.peek() || super.supported;
  }

  /** Listening begins: the room and the voice are learned afresh (from the calibration's levels, if there are any), unless it was on already (voice on before the exam opened). */
  start(track?: MediaStreamTrack | null) {
    if (!this.listening) this.watch = new QuietWatch(this.known);
    super.start(track);
  }

  /** Changes recogniser. Words half heard are kept, and listening goes on. */
  useEleven(on: boolean) {
    if (this.eleven.peek() === on) return;
    this.eleven.value = on;
    this.short.times = 0;
    this.retryNow();
  }

  protected newRecogniser(): any {
    if (!this.eleven.peek()) return super.newRecogniser();
    return new ElevenRecognition(this.deps, this.phrases, (why) => this.fallBack(why), this.short, this.watch);
  }

  private fallBack(why: string) {
    if (!this.eleven.peek()) return;
    this.eleven.value = false;
    this.onFallback(why);
  }
}
