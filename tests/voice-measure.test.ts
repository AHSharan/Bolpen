import { describe, expect, it } from 'vitest';
import { loudness, QuietWatch } from '../web/src/speech/quiet';
import { FLOOR_DB, median, pitchHz, SpeechTimes, toDb, toneBars, VoiceMeter, wordsPerMinute } from '../web/src/speech/voice-measure';
import { heardRight, misheard, SENTENCES } from '../web/src/state/calibration';

// What the calibration screen measures, on sounds whose answers are known.

const RATE = 48_000;
/** A voice-like sound: a note with its overtones. */
const voice = (hz: number, amp = 0.2, n = 2048, rate = RATE) =>
  Float32Array.from({ length: n }, (_, i) => {
    const t = (2 * Math.PI * hz * i) / rate;
    return amp * (0.5 * Math.sin(t) + 0.9 * Math.sin(2 * t + 0.4) + 0.5 * Math.sin(3 * t + 1) + 0.2 * Math.sin(5 * t));
  });
/** The same "random" noise every time. */
const noise = (amp: number, n = 2048) => {
  let x = 7;
  return Float32Array.from({ length: n }, () => ((x = (x * 16807) % 2147483647) / 2147483647 - 0.5) * 2 * amp);
};

describe('loudness in decibels', () => {
  it('is 0 at the loudest, 20 less for a tenth, and never below the floor', () => {
    expect(toDb(1)).toBe(0);
    expect(toDb(0.1)).toBeCloseTo(-20, 5);
    expect(toDb(0)).toBe(FLOOR_DB);
    expect(toDb(1e-9)).toBe(FLOOR_DB);
    // A full sine wave is 3 dB below its peak.
    const sine = Float32Array.from({ length: 4800 }, (_, i) => Math.sin((2 * Math.PI * 100 * i) / RATE));
    expect(toDb(loudness(sine))).toBeCloseTo(-3.01, 1);
  });
});

describe('pitch', () => {
  it.each([85, 110, 147, 180, 220, 262, 330, 390])('finds %i Hz, and not an octave away, although the second overtone is louder', (hz) => {
    expect(Math.abs(pitchHz(voice(hz), RATE)! - hz)).toBeLessThan(hz * 0.01);
  });

  it('is the same whatever the loudness, the microphone’s rate, or an offset in the sound', () => {
    expect(pitchHz(voice(200, 0.01), RATE)).toBeCloseTo(200, 0);
    expect(pitchHz(voice(200, 0.2, 1024, 16_000), 16_000)).toBeCloseTo(200, 0);
    expect(
      pitchHz(
        voice(200).map((v) => v + 0.3),
        RATE,
      ),
    ).toBeCloseTo(200, 0);
  });

  it('is none for noise, silence, and a sound too short to tell', () => {
    expect(pitchHz(noise(0.2), RATE)).toBeNull();
    expect(pitchHz(new Float32Array(2048), RATE)).toBeNull();
    expect(pitchHz(voice(200, 0.2, 40), RATE)).toBeNull();
  });

  it('is still found with some noise under the voice', () => {
    const n = noise(0.04);
    expect(
      pitchHz(
        voice(165).map((v, i) => v + n[i]),
        RATE,
      ),
    ).toBeCloseTo(165, -0.5);
  });
});

describe('speaking rate', () => {
  it('is words a minute, and nothing when there is too little to tell', () => {
    expect(wordsPerMinute(7, 2800)).toBe(150);
    expect(wordsPerMinute(0, 3000)).toBeNull();
    expect(wordsPerMinute(3, 200)).toBeNull();
  });
});

describe('the voice profile', () => {
  it('has nothing in it until something is heard', () => {
    expect(new VoiceMeter().summary()).toEqual({ room: null, voice: null, pitch: null, pitchLow: null, pitchHigh: null, speechMs: 0 });
  });

  it('keeps the room apart from the voice, and one click does not count as the room', () => {
    const m = new VoiceMeter();
    for (const l of [0.002, 0.002, 0.3, 0.002, 0.0021]) m.hearRoom(l);
    for (let i = 0; i < 10; i++) m.hearVoice(0.1, 43, true, 180 + i);
    for (let i = 0; i < 5; i++) m.hearVoice(0.002, 43, false, null);
    const s = m.summary();
    expect(s.room).toBe(0.002);
    expect(s.voice).toBeCloseTo(0.1, 5);
    expect(s.speechMs).toBe(430);
    expect(s.pitch).toBeGreaterThanOrEqual(184);
    expect(s.pitch).toBeLessThanOrEqual(186);
  });

  it('a few notes read an octave wrong stay out of the range', () => {
    const m = new VoiceMeter();
    for (let i = 0; i < 40; i++) m.hearVoice(0.1, 43, true, 190 + (i % 20));
    m.hearVoice(0.1, 43, true, 95);
    m.hearVoice(0.1, 43, true, 399);
    const s = m.summary();
    expect(s.pitchLow).toBeGreaterThanOrEqual(190);
    expect(s.pitchHigh).toBeLessThanOrEqual(209);
  });

  it('the middle value', () => {
    expect(median([])).toBe(0);
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 2, 3])).toBe(2.5);
  });
});

describe('the two times', () => {
  it('are averages of what was measured, and nothing before that', () => {
    const t = new SpeechTimes();
    expect([t.toScreen, t.toEnd]).toEqual([null, null]);
    t.words(100, 112);
    t.words(300, 320);
    expect(t.toScreen).toBe(16);
    t.voice(1000);
    t.voice(1400);
    t.sentence(2200);
    expect(t.toEnd).toBe(800);
  });

  it('a sentence with no voice before it is not counted', () => {
    const t = new SpeechTimes();
    t.sentence(500);
    t.voice(1000);
    t.sentence(1700);
    t.sentence(9000);
    expect(t.toEnd).toBe(700);
  });
});

describe('the tone strip', () => {
  it('a low sound is on the left and a high one on the right', () => {
    const bins = (hz: number) => {
      const b = new Uint8Array(1024);
      b[Math.round(hz / (RATE / 2 / 1024))] = 255;
      return toneBars(b, RATE, 48);
    };
    const low = bins(200).indexOf(1);
    const high = bins(4000).indexOf(1);
    expect(low).toBeGreaterThanOrEqual(0);
    expect(low).toBeLessThan(16);
    expect(high).toBeGreaterThan(36);
  });
});

describe('the three sentences', () => {
  it('read right are 100%, however the engine writes maths and capitals', () => {
    expect(heardRight(SENTENCES[0], 'we see lightning before we hear thunder')).toBe(1);
    expect(heardRight(SENTENCES[1], 'Light travels much faster than sound.')).toBe(1);
    expect(heardRight(SENTENCES[2], 'x² + 2x = 15')).toBe(1);
    expect(heardRight(SENTENCES[1], '')).toBe(0);
  });

  it('a word that came back as a similar one is learned; a quite different word or a missing one is not', () => {
    expect(misheard(SENTENCES[1].say, 'light travels much fester than sound')).toEqual([{ word: 'faster', heard: 'fester' }]);
    expect(misheard(SENTENCES[1].say, 'light travels much bicycle than sound')).toEqual([]);
    expect(misheard(SENTENCES[1].say, 'light travels faster than sound')).toEqual([]);
  });
});

describe('listening that starts from the student’s calibration', () => {
  const CHUNK = 43;
  const feed = (w: QuietWatch, level: number, ms: number) => {
    let student = 0;
    for (let t = 0; t < ms; t += CHUNK) if (w.hear(level, CHUNK)) student += CHUNK;
    return student;
  };
  const known = { room: 0.004, voice: 0.12 };

  it('knows the student from people talking further away from the first moment', () => {
    const calibrated = new QuietWatch(known);
    expect(calibrated.ready).toBe(true);
    expect(feed(calibrated, 0.02, 800)).toBe(0);
    expect(feed(calibrated, 0.12, 400)).toBeGreaterThan(300);
    // Without it, the first second takes any sound for the student.
    expect(feed(new QuietWatch(), 0.02, 800)).toBeGreaterThan(0);
  });

  it('a microphone that hears the student ten times softer still hears them within a few seconds', () => {
    const w = new QuietWatch(known);
    feed(w, 0.0004, 3000);
    expect(feed(w, 0.012, 2500)).toBeGreaterThan(1000);
  });

  it('their first words here replace the calibrated level', () => {
    const w = new QuietWatch(known);
    feed(w, 0.0004, 4000);
    feed(w, 0.03, 900);
    w.words();
    expect(w.voice).toBeCloseTo(0.03, 3);
  });

  it('nothing useful in the profile is the same as no profile', () => {
    expect(new QuietWatch({ room: 0.004, voice: 0 }).ready).toBe(false);
    expect(new QuietWatch(null).ready).toBe(false);
  });
});
