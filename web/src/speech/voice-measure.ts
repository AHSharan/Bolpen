// What the calibration screen measures from the microphone's sound and from the speech engine's
// own timings. Pure functions and small collectors: every number on that screen comes from here,
// and nothing is shown until it has been measured.

/** Quieter than this is written as this: a microphone that sends pure silence has no level at all. */
export const FLOOR_DB = -90;

/** How loud, in decibels below the loudest the microphone can send (dBFS). */
export function toDb(level: number): number {
  return level > 0 ? Math.max(FLOOR_DB, 20 * Math.log10(level)) : FLOOR_DB;
}

/** The middle value. */
export function median(values: number[]): number {
  if (!values.length) return 0;
  const s = [...values].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** The lowest and highest pitch looked for: a deep man's voice to a young child's. */
export const PITCH_MIN = 70;
export const PITCH_MAX = 400;
/** How alike one wave of the voice and the next must be to count as a note: whispers and "s" are not. */
const VOICED = 0.6;

/**
 * The pitch of a piece of voice in hertz, by autocorrelation: how far the sound must be moved along
 * to match itself again. Null when there is no clear pitch (silence, breath, a consonant).
 */
export function pitchHz(sound: Float32Array, rate: number): number | null {
  // The sound without its average, so a microphone with an offset is not taken for a low note.
  let mean = 0;
  for (const v of sound) mean += v;
  mean /= sound.length || 1;
  const longest = Math.min(Math.floor(rate / PITCH_MIN), Math.floor(sound.length / 2));
  const shortest = Math.max(2, Math.floor(rate / PITCH_MAX));
  if (longest <= shortest) return null;
  const n = sound.length - longest;
  const at = (lag: number) => {
    let same = 0;
    let a = 0;
    let b = 0;
    for (let i = 0; i < n; i++) {
      const x = sound[i] - mean;
      const y = sound[i + lag] - mean;
      same += x * y;
      a += x * x;
      b += y * y;
    }
    return a && b ? same / Math.sqrt(a * b) : 0;
  };
  const score: number[] = [];
  let best = 0;
  for (let lag = shortest - 1; lag <= longest + 1 && lag + n <= sound.length; lag++) {
    score[lag] = at(lag);
    if (lag >= shortest && lag <= longest && score[lag] > best) best = score[lag];
  }
  if (best < VOICED) return null;
  // Two waves match as well as one: take the first peak nearly as good as the best, or the voice
  // is read an octave too low.
  for (let lag = shortest; lag <= longest; lag++) {
    const s = score[lag];
    if (s === undefined || s < best * 0.9 || s < (score[lag - 1] ?? 0) || s < (score[lag + 1] ?? 0)) continue;
    // Between two samples, where the peak really is.
    const l = score[lag - 1] ?? s;
    const r = score[lag + 1] ?? s;
    const bend = l - 2 * s + r;
    const exact = bend ? lag + (0.5 * (l - r)) / bend : lag;
    const hz = rate / exact;
    return hz >= PITCH_MIN && hz <= PITCH_MAX ? hz : null;
  }
  return null;
}

/** Words a minute. Null with too little speech to say. */
export function wordsPerMinute(words: number, speechMs: number): number | null {
  return words > 0 && speechMs >= 500 ? Math.round(words / (speechMs / 60_000)) : null;
}

export interface VoiceSummary {
  /** The room on its own, and the student's voice, as levels from 0 to 1. Null until measured. */
  room: number | null;
  voice: number | null;
  /** The usual pitch, and the range most of it was in. */
  pitch: number | null;
  pitchLow: number | null;
  pitchHigh: number | null;
  /** How long the student was heard speaking. */
  speechMs: number;
}

/** Collects the sound of the whole calibration: first the quiet room, then the sentences. */
export class VoiceMeter {
  private quiet: number[] = [];
  private loud: number[] = [];
  private pitches: number[] = [];
  private spoken = 0;
  /** The latest level, for the live meter. */
  level = 0;

  /** A piece of the room with nobody speaking. */
  hearRoom(level: number) {
    this.level = level;
    this.quiet.push(level);
  }

  /** The room's level: the middle of what was heard, so one cough or click does not count. */
  get room(): number | null {
    return this.quiet.length ? median(this.quiet) : null;
  }

  /** A piece of sound while the student reads. `pitch` is given only when there was one. */
  hearVoice(level: number, ms: number, speaking: boolean, pitch: number | null) {
    this.level = level;
    if (!speaking) return;
    this.spoken += ms;
    this.loud.push(level);
    if (pitch) this.pitches.push(pitch);
  }

  get speechMs() {
    return this.spoken;
  }

  summary(): VoiceSummary {
    // A few notes are read an octave wrong in any voice: the outer tenths are left out of the range.
    const p = [...this.pitches].sort((a, b) => a - b);
    const part = (x: number) => p[Math.min(p.length - 1, Math.floor(p.length * x))];
    const enough = p.length >= 3;
    const power = this.loud.reduce((n, l) => n + l * l, 0);
    return {
      room: this.room,
      voice: this.loud.length ? Math.sqrt(power / this.loud.length) : null,
      pitch: enough ? Math.round(median(p)) : null,
      pitchLow: enough ? Math.round(part(0.1)) : null,
      pitchHigh: enough ? Math.round(part(0.9)) : null,
      speechMs: this.spoken,
    };
  }
}

/**
 * The two times that matter to someone speaking: how soon a word is on the screen after the speech
 * engine has heard it, and how soon a sentence is finished after they stop.
 */
export class SpeechTimes {
  private screen: number[] = [];
  private ends: number[] = [];
  private lastVoice = 0;

  /** Words arrived from the engine at `heard` and were on the screen at `painted` (milliseconds). */
  words(heard: number, painted: number) {
    if (painted >= heard) this.screen.push(painted - heard);
  }

  /** The student was heard speaking at this moment. */
  voice(at: number) {
    this.lastVoice = at;
  }

  /** The engine finished the sentence. With no voice heard before it there is nothing to measure. */
  sentence(at: number) {
    if (this.lastVoice && at >= this.lastVoice && at - this.lastVoice < 10_000) this.ends.push(at - this.lastVoice);
    this.lastVoice = 0;
  }

  /** The average so far in milliseconds, or null when there is none yet. */
  get toScreen(): number | null {
    return average(this.screen);
  }
  get toEnd(): number | null {
    return average(this.ends);
  }
}

const average = (v: number[]) => (v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null);

/**
 * The bars of the "tone" strip: the microphone's frequencies from 80 Hz to 8 kHz in `count` steps
 * that are equal to the ear. `bins` are an analyser's bytes (0 to 255); each bar is 0 to 1.
 */
export function toneBars(bins: Uint8Array, rate: number, count: number): number[] {
  const perBin = rate / 2 / bins.length;
  const lo = Math.log(80);
  const step = (Math.log(Math.min(8000, rate / 2)) - lo) / count;
  return Array.from({ length: count }, (_, i) => {
    const from = Math.floor(Math.exp(lo + step * i) / perBin);
    const to = Math.max(from + 1, Math.ceil(Math.exp(lo + step * (i + 1)) / perBin));
    let top = 0;
    for (let b = from; b < to && b < bins.length; b++) top = Math.max(top, bins[b]);
    return top / 255;
  });
}
