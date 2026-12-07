/// <reference lib="webworker" />
import * as ort from 'onnxruntime-web/wasm';
import createPiperPhonemize from '@diffusionstudio/piper-wasm/build/piper_phonemize.js';
import { lengthScale, sentenceIds, type PiperConfig } from './piper-core';

// Piper, off the page's main thread: text -> sounds (espeak-ng, the phonemizer) -> audio (the
// voice's neural network, run by ONNX Runtime). Each sentence is sent back as soon as it is
// made, so the first one plays while the rest are still being made. Every file it loads comes
// from Bolpen's own server (the engine) or from this laptop's saved copy (the voice).

export interface EngineFiles {
  ortWasm: string;
  phonemizeWasm: string;
  phonemizeData: string;
}

export type ToWorker =
  | { type: 'load'; voice: string; files: EngineFiles; model: ArrayBuffer; config: PiperConfig; speaker: number }
  | { type: 'speak'; job: number; text: string; rate: number }
  | { type: 'cancel'; job: number };

export type FromWorker =
  | { type: 'loaded'; voice: string }
  | { type: 'audio'; job: number; pcm: Float32Array; sampleRate: number }
  | { type: 'done'; job: number }
  | { type: 'error'; job?: number; voice?: string; message: string };

const post = (m: FromWorker, transfer: Transferable[] = []) => (self as unknown as DedicatedWorkerGlobalScope).postMessage(m, transfer);

type Phonemizer = { callMain(args: string[]): number };
let phonemizer: Promise<Phonemizer> | null = null;
let printed = '';

function loadPhonemizer(files: EngineFiles): Promise<Phonemizer> {
  phonemizer ??= createPiperPhonemize({
    print: (line: string) => (printed = line),
    printErr: () => {},
    locateFile: (name: string) => (name.endsWith('.wasm') ? files.phonemizeWasm : name.endsWith('.data') ? files.phonemizeData : name),
  }) as Promise<Phonemizer>;
  return phonemizer;
}

/** Sound ids for the text, from espeak-ng in the voice's language. */
async function phonemize(text: string, espeakVoice: string): Promise<number[]> {
  const p = await phonemizer!;
  printed = '';
  p.callMain(['-l', espeakVoice, '--input', JSON.stringify([{ text }]), '--espeak_data', '/espeak-ng-data']);
  if (!printed) throw new Error('The phonemizer gave no output');
  return (JSON.parse(printed) as { phoneme_ids: number[] }).phoneme_ids;
}

let loaded: { voice: string; session: ort.InferenceSession; config: PiperConfig; speaker: number } | null = null;
let current = 0;

async function load(m: Extract<ToWorker, { type: 'load' }>) {
  // One thread: running on more needs a cross-origin-isolated page, which Bolpen is not.
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.proxy = false;
  ort.env.wasm.wasmPaths = { wasm: m.files.ortWasm };
  await loadPhonemizer(m.files);
  const session = await ort.InferenceSession.create(new Uint8Array(m.model), { executionProviders: ['wasm'] });
  const old = loaded;
  loaded = { voice: m.voice, session, config: m.config, speaker: m.speaker };
  await old?.session.release().catch(() => {});
}

async function speak(m: Extract<ToWorker, { type: 'speak' }>) {
  if (!loaded) throw new Error('No voice loaded');
  const { session, config, speaker } = loaded;
  const sentences = sentenceIds(await phonemize(m.text, config.espeak.voice), config);
  const scales = new Float32Array([config.inference.noise_scale, lengthScale(config, m.rate), config.inference.noise_w]);
  for (const ids of sentences) {
    if (current !== m.job) return;
    const feeds: Record<string, ort.Tensor> = {
      input: new ort.Tensor(
        'int64',
        BigInt64Array.from(ids, (n) => BigInt(n)),
        [1, ids.length],
      ),
      input_lengths: new ort.Tensor('int64', BigInt64Array.from([BigInt(ids.length)]), [1]),
      scales: new ort.Tensor('float32', scales, [3]),
    };
    if (config.num_speakers > 1) feeds.sid = new ort.Tensor('int64', BigInt64Array.from([BigInt(speaker)]), [1]);
    const out = await session.run(feeds);
    const pcm = new Float32Array((out.output ?? Object.values(out)[0]).data as Float32Array);
    if (current !== m.job) return;
    post({ type: 'audio', job: m.job, pcm, sampleRate: config.audio.sample_rate }, [pcm.buffer]);
  }
}

self.onmessage = (e: MessageEvent<ToWorker>) => {
  const m = e.data;
  if (m.type === 'cancel') {
    if (current === m.job) current = 0;
  } else if (m.type === 'load') {
    load(m).then(
      () => post({ type: 'loaded', voice: m.voice }),
      (err) => post({ type: 'error', voice: m.voice, message: String((err as Error)?.message ?? err) }),
    );
  } else if (m.type === 'speak') {
    current = m.job;
    speak(m).then(
      () => post({ type: 'done', job: m.job }),
      (err) => post({ type: 'error', job: m.job, message: String((err as Error)?.message ?? err) }),
    );
  }
};
