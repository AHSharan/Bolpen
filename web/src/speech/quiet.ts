// Is the student speaking, or is it only the room? Told from how loud each piece of the
// microphone's sound is, against two things learned while listening: how loud the room is on its
// own (a fan, people talking further away) and how loud the student is. No words, no recording:
// a few numbers.

/** The room is learned in this long when listening first starts. Until then any sound counts as speech. */
export const LEARN_MS = 1000;
/** Sound up to this many times the room's own level is still the room. */
const ABOVE_ROOM = 2.2;
/**
 * Sound this far below the student's own voice is someone else, or something else. Higher keeps
 * out more of other people's talk, but cuts off a student whose voice falls at the end.
 */
const BELOW_VOICE = 0.24;
/** However loud the room becomes, sound this near the student's own level is never taken for it. */
const NEVER_ABOVE = 0.55;
/** Softer than this is silence in any room, even with a microphone that hears very little. */
const SILENCE = 0.001;
/** A tap or a click is shorter than this; a word is longer. */
const A_SOUND_MS = 80;
/** Voices trail off: for up to this long after the last loud sound, sound down to this part of the line is still the student, as long as it does not stop. */
const TRAIL_MS = 400;
const TRAIL = 0.5;
/** Loud all this time, but no new words: it is not the student, so the room itself has become louder. */
export const NO_WORDS_MS = 2500;
/** New words are about sound from up to this long before. */
const WORDS_LAG_MS = 1500;
/** The student's level is the loudest part of this much sound, but not its very loudest: one door slam does not count. */
const VOICE_MS = 3000;
const VOICE_PART = 0.75;
/** It rises at once and falls this slowly: someone else's words, let in once, must not become the student's level. */
const VOICE_FALLS_MS = 20_000;
/**
 * While nothing is heard the student may have moved back, so softer sound is let through, down to
 * this part of the line: a quarter of their usual voice is heard again in under ten seconds. No lower,
 * or other people's talk would be written while the student thinks.
 */
const FADED = 0.6;
const FADE_MS = 8000;
/**
 * The student's level from their calibration is only a guess until their first words here: another
 * microphone may hear them ten times softer. Until then the line falls this far, and sooner.
 */
const GUESS_FADED = 0.12;
const GUESS_FADE_MS = 2500;

/** The room's and the student's own levels, measured when the student calibrated (0 to 1). */
export interface KnownLevels {
  room: number;
  voice: number;
}

/** How loud a piece of sound is, 0 to 1. */
export function loudness(chunk: Float32Array): number {
  let sum = 0;
  for (const v of chunk) sum += v * v;
  return Math.sqrt(sum / (chunk.length || 1));
}

/** Moves `from` towards `to`: most of the way in `over` milliseconds. */
const towards = (from: number, to: number, ms: number, over: number) => from + (to - from) * (1 - Math.exp(-ms / over));
/** The value with this part of the others below it. */
const nth = (values: number[], part: number) => [...values].sort((a, b) => a - b)[Math.floor(values.length * part)] ?? 0;

export class QuietWatch {
  /** The room's own level. */
  room = 0;
  /** The student's level once words have been heard; 0 before. */
  voice = 0;
  /** How long since new words arrived, in sound heard. */
  sinceWords = Infinity;
  private learned = 0;
  private first: number[] = [];
  /** The latest loud levels, and when they were heard. */
  private loud: { level: number; at: number }[] = [];
  private now = 0;
  private sinceLoud = Infinity;
  private trailing = false;
  /** How long it has been loud with no new words. A student's first words take about a second to come. */
  private noise = 0;
  private fade = 1;
  private run = 0;
  /** The student's level is the calibration's: no words have been heard here yet. */
  private guessed = false;

  /** With the levels from the student's calibration, the room is told from the student from the first moment. */
  constructor(known?: KnownLevels | null) {
    if (!known || !(known.voice > 0) || !(known.room >= 0)) return;
    this.room = known.room;
    this.voice = known.voice;
    this.guessed = true;
  }

  /** It can tell the student from the room: the first second is over, or the student has calibrated. */
  get ready() {
    return this.learned >= LEARN_MS || this.guessed;
  }

  /** Sound above this is the student. */
  get line(): number {
    const line = Math.max(SILENCE, this.room * ABOVE_ROOM, this.voice * this.fade * BELOW_VOICE);
    return this.voice ? Math.min(line, Math.max(SILENCE, this.voice * NEVER_ABOVE)) : line;
  }

  /** New words have arrived: the loud sound just before them was the student. */
  words() {
    this.sinceWords = 0;
    this.noise = 0;
    this.learnVoice();
  }

  private learnVoice(ms = 0) {
    const lately = this.loud.filter((l) => this.now - l.at < VOICE_MS);
    if (lately.length) {
      const level = nth(lately.map((l) => l.level), VOICE_PART);
      // Their first words here replace the calibration's level at once, louder or softer.
      this.voice = level > this.voice || this.guessed ? level : towards(this.voice, level, ms, VOICE_FALLS_MS);
      this.guessed = false;
    }
    this.fade = 1;
  }

  /** A sound has just begun: not long enough yet to be the student, but not silence either. */
  get starting() {
    return this.run > 0;
  }

  /** Takes the next piece of sound. True when it is the student speaking. */
  hear(level: number, ms: number): boolean {
    this.sinceWords += ms;
    this.now += ms;
    const learning = this.learned < LEARN_MS;
    if (learning) {
      this.learned += ms;
      this.first.push(level);
      // The quieter part of it: right too for a student who speaks at once, as the room is heard between words.
      this.room = nth(this.first, 0.2);
    }
    const loud = level > (learning && !this.voice ? SILENCE : this.line);
    if (loud) {
      this.loud.push({ level, at: this.now });
      while (this.now - this.loud[0].at >= VOICE_MS) this.loud.shift();
      if (this.sinceWords < WORDS_LAG_MS) this.learnVoice(ms);
      this.noise += ms;
    } else {
      this.fade = this.guessed ? towards(this.fade, GUESS_FADED, ms, GUESS_FADE_MS) : towards(this.fade, FADED, ms, FADE_MS);
      if (this.sinceLoud > TRAIL_MS) this.noise = 0;
    }
    if (!learning) {
      // The room's level falls quickly to a quieter moment and rises slowly, so speech hardly moves it.
      if (level < this.room) this.room = towards(this.room, level, ms, 400);
      else if (!loud) this.room = towards(this.room, level, ms, 3000);
      else if (this.noise > NO_WORDS_MS) this.room = towards(this.room, level, ms, 1500);
    }
    this.run = loud ? this.run + ms : 0;
    if (this.run >= A_SOUND_MS) this.sinceLoud = 0;
    else this.sinceLoud += ms;
    if (this.sinceLoud === 0) this.trailing = true;
    else this.trailing &&= this.sinceLoud <= TRAIL_MS && level > Math.max(this.line * TRAIL, this.room * ABOVE_ROOM);
    return this.trailing;
  }
}
