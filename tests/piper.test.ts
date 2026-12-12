import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import { lengthScale, sentenceIds, SoundQueue, type PiperConfig } from '../web/src/speech/piper-core';
import { configUrl, defaultPiperVoice, mb, modelUrl, PIPER_VOICES, piperVoiceById } from '../web/src/speech/piper-voices';
import { precacheList } from '../vite.config';

// Piper, the parts that need no browser: sound ids per sentence, speed, the queue that lets the
// first sentence play while the next is made, and the voice list. No model is downloaded here.

// A Piper 1.5 voice's map, cut down: pad, start, end, space, punctuation, and the "aɪ" pair.
const ids: Record<string, number[]> = { _: [0], '^': [1], $: [2], ' ': [3], ',': [8], '.': [10], a: [14], k: [23], ɪ: [74], aɪ: [161] };
const v15: PiperConfig = {
  audio: { sample_rate: 22050 },
  espeak: { voice: 'en-gb-x-rp' },
  inference: { noise_scale: 0.5, length_scale: 1, noise_w: 0.333 },
  phoneme_id_map: ids,
  num_speakers: 1,
  vowel_clusters: [['a', 'ɪ']],
};
const v10: PiperConfig = { ...v15, vowel_clusters: undefined, inference: { noise_scale: 0.667, length_scale: 1.1, noise_w: 0.8 } };
// What the phonemizer prints for "kaɪ. ka." (two sentences), pads between sounds.
const TWO = [1, 0, 23, 0, 14, 0, 74, 0, 10, 0, 2, 1, 0, 23, 0, 14, 0, 10, 0, 2];

describe('sound ids per sentence', () => {
  it('splits at each sentence and merges a Piper 1.5 vowel pair into one sound', () => {
    expect(sentenceIds(TWO, v15)).toEqual([
      [1, 0, 23, 0, 161, 0, 10, 0, 2],
      [1, 0, 23, 0, 14, 0, 10, 0, 2],
    ]);
  });

  it('a Piper 1.0 voice keeps the pair as two sounds', () => {
    expect(sentenceIds(TWO, v10)[0]).toEqual([1, 0, 23, 0, 14, 0, 74, 0, 10, 0, 2]);
  });

  it('drops sentences with no sound in them', () => {
    expect(sentenceIds([1, 0, 3, 0, 2, 1, 0, 23, 0, 2], v15)).toEqual([[1, 0, 23, 0, 2]]);
  });

  it('splits a very long sentence at a comma, so the first part plays sooner', () => {
    const half = Array.from({ length: 30 }, () => [23, 0]).flat();
    const long = [1, 0, ...half, 8, 0, ...half, 10, 0, 2];
    const parts = sentenceIds(long, v15, 80);
    expect(parts).toHaveLength(2);
    expect(parts[0].slice(-3)).toEqual([8, 0, 2]);
    expect(parts[1].slice(0, 3)).toEqual([1, 0, 23]);
    expect(parts.flat().filter((x) => x === 23)).toHaveLength(60);
  });

  it('with the real espeak-ng phonemizer: a Hindi danda ends a sentence', async () => {
    const require = createRequire(import.meta.url);
    const build = path.dirname(require.resolve('@diffusionstudio/piper-wasm/build/piper_phonemize.js'));
    let printed = '';
    const create = require(path.join(build, 'piper_phonemize.js'));
    const p = await create({ print: (l: string) => (printed = l), printErr: () => {}, locateFile: (f: string) => path.join(build, f) });
    p.callMain(['-l', 'hi', '--input', JSON.stringify([{ text: 'प्रश्न एक। पानी का सूत्र क्या है?' }]), '--espeak_data', '/espeak-ng-data']);
    const out = JSON.parse(printed) as { phoneme_ids: number[]; phonemes: string[] };
    expect(out.phonemes.join('')).toContain('pɾˈʌʃnə');
    expect(sentenceIds(out.phoneme_ids, { ...v15, espeak: { voice: 'hi' } })).toHaveLength(2);
  });
});

describe('reading speed', () => {
  it('a faster reading speed is a shorter length scale', () => {
    expect(lengthScale(v15, 1)).toBe(1);
    expect(lengthScale(v15, 1.3)).toBeCloseTo(1 / 1.3);
    expect(lengthScale(v10, 0.75)).toBeCloseTo(1.1 / 0.75);
  });
  it('odd values stay sensible', () => {
    expect(lengthScale(v15, 5)).toBe(0.5);
    expect(lengthScale(v15, 0.1)).toBe(2);
    expect(lengthScale(v15, NaN)).toBe(1);
    expect(lengthScale(v15, 0)).toBe(1);
  });
});

describe('the sentence queue', () => {
  it('the first sentence is played before the second is made', async () => {
    const q = new SoundQueue<string>();
    const log: string[] = [];
    const player = (async () => {
      for await (const s of q) log.push(`play ${s}`);
      log.push('done');
    })();
    log.push('made 1');
    q.push('1');
    await new Promise((r) => setTimeout(r, 5));
    log.push('made 2');
    q.push('2');
    q.close();
    await player;
    expect(log).toEqual(['made 1', 'play 1', 'made 2', 'play 2', 'done']);
  });

  it('sentences made before anyone listens wait in order', async () => {
    const q = new SoundQueue<number>();
    q.push(1);
    q.push(2);
    q.close();
    const got: number[] = [];
    for await (const n of q) got.push(n);
    expect(got).toEqual([1, 2]);
  });

  it('stopping ends the reading at once, with sentences still to come', async () => {
    const q = new SoundQueue<number>();
    const got: number[] = [];
    const player = (async () => {
      for await (const n of q) got.push(n);
    })();
    q.push(1);
    await new Promise((r) => setTimeout(r, 5));
    q.close();
    q.push(2);
    await player;
    expect(got).toEqual([1]);
  });

  it('a failure in the engine reaches the reader, which then falls back', async () => {
    const q = new SoundQueue<number>();
    const player = (async () => {
      for await (const n of q) void n;
    })();
    q.fail(new Error('bad model'));
    await expect(player).rejects.toThrow('bad model');
  });
});

describe('the Piper voices', () => {
  it('one default voice per language, from rhasspy/piper-voices', () => {
    expect(['en', 'hi', 'mr', 'te', 'gu', 'kn'].map((l) => defaultPiperVoice(l as never)?.id)).toEqual([
      'en_GB-cori-medium',
      'hi_IN-rohan-medium',
      'mr_IN-google-medium',
      'te_IN-padmavathi-medium',
      'gu_IN-google-medium',
      'kn_IN-google-medium',
    ]);
    const rohan = piperVoiceById('piper:hi_IN-rohan-medium')!;
    expect(modelUrl(rohan)).toBe('https://huggingface.co/rhasspy/piper-voices/resolve/main/hi/hi_IN/rohan/medium/hi_IN-rohan-medium.onnx');
    expect(configUrl(rohan)).toBe(modelUrl(rohan) + '.json');
  });

  it('leaves out the non-commercial voices', () => {
    expect(PIPER_VOICES.map((v) => v.id)).not.toContain('hi_IN-priyamvada-medium');
    expect(PIPER_VOICES.map((v) => v.id)).not.toContain('hi_IN-pratham-medium');
  });

  it('sizes in plain megabytes', () => {
    expect(mb(63_221_984)).toBe('63 MB');
    expect(mb(76_821_427)).toBe('77 MB');
  });

  it("the engine's size matches the files Bolpen serves", async () => {
    // ENGINE_BYTES is shown on the download button before anything is downloaded.
    const source = fs.readFileSync(new URL('../web/src/speech/piper.ts', import.meta.url), 'utf8');
    const sum = (source.match(/ENGINE_BYTES = ([\d_ +]+);/)?.[1] ?? '').split('+').reduce((n, x) => n + Number(x.trim().replace(/_/g, '')), 0);
    const require = createRequire(import.meta.url);
    const size = (f: string) => fs.statSync(require.resolve(f)).size;
    const real =
      size('onnxruntime-web/ort-wasm-simd-threaded.wasm') +
      size('@diffusionstudio/piper-wasm/build/piper_phonemize.wasm') +
      size('@diffusionstudio/piper-wasm/build/piper_phonemize.data');
    expect(sum).toBe(real);
  });

  it('the engine is not saved with the app, so a laptop that never uses Piper never downloads it', () => {
    const list = precacheList([
      'index.html',
      'assets/index-AbCd1234.js',
      'assets/piper.worker-eNhbQpz2.js',
      'assets/ort-wasm-simd-threaded-qh98TCA_.wasm',
      'assets/piper_phonemize-DqQsg3fG.wasm',
      'assets/piper_phonemize-CobbV0n5.data',
    ]);
    expect(list).toEqual(['/assets/index-AbCd1234.js', '/assets/piper.worker-eNhbQpz2.js', '/index.html']);
  });

  it('the service worker serves the same engine files from their own cache', () => {
    const sw = fs.readFileSync(new URL('../web/sw.js', import.meta.url), 'utf8');
    const engine = new RegExp(sw.match(/const VOICE_ENGINE = \/(.+)\/;/)![1]);
    expect(engine.test('/assets/ort-wasm-simd-threaded-qh98TCA_.wasm')).toBe(true);
    expect(engine.test('/assets/piper_phonemize-CobbV0n5.data')).toBe(true);
    expect(engine.test('/assets/index-AbCd1234.js')).toBe(false);
    expect(engine.test('/assets/piper.worker-eNhbQpz2.js')).toBe(false);
    // Kept across new versions of the app: the worker clears only caches named "bolpen-…".
    expect(sw).toContain("const ENGINE_CACHE = 'piper-engine';");
  });
});
