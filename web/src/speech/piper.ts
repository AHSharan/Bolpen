import { signal } from '@preact/signals';
import ortWasm from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';
import phonemizeWasm from '@diffusionstudio/piper-wasm/build/piper_phonemize.wasm?url';
import phonemizeData from '@diffusionstudio/piper-wasm/build/piper_phonemize.data?url';
import { LANGS } from '@shared/langs';
import { SoundQueue, type PiperConfig } from './piper-core';
import { configUrl, mb, modelUrl, PIPER_VOICES, type PiperVoice } from './piper-voices';
import type { EngineFiles, FromWorker, ToWorker } from './piper.worker';

// Piper voices on this laptop: downloading a voice (only when it is needed, never on page
// load), keeping it in the browser's Cache Storage so it works with no internet, and reading
// text aloud with it. Piper only reads aloud: it never writes or changes an answer.

/** The browser caches that hold the voices and the engine. Not "bolpen-…": the app's service
 *  worker clears those on each new version, and a 63 MB voice should survive an update. */
export const VOICE_CACHE = 'piper-voices';
export const ENGINE_CACHE = 'piper-engine';

/**
 * The engine's three files (ONNX Runtime 1.31's WebAssembly, the espeak-ng phonemizer and its
 * language data), about 34 MB, served by Bolpen itself. Downloaded once, with the first voice.
 * tests/piper.test.ts checks this number against the files in node_modules.
 */
export const ENGINE_BYTES = 14_848_852 + 635_212 + 18_077_249;

const abs = (u: string) => (typeof location === 'undefined' ? u : new URL(u, location.href).href);
const engineFiles = (): EngineFiles => ({ ortWasm: abs(ortWasm), phonemizeWasm: abs(phonemizeWasm), phonemizeData: abs(phonemizeData) });

/** Piper voices saved on this laptop, by id. */
export const piperStored = signal<ReadonlySet<string>>(new Set());
/** The engine is saved on this laptop. */
export const engineStored = signal(false);
/** A voice being downloaded, for the dock, the menu and "Get ready for offline". */
export const piperProgress = signal<{ voice: PiperVoice; loaded: number; total: number } | null>(null);
/** Something to tell the student once, in plain words (shown in the dock). */
export const piperNotice = signal<{ id: number; text: string } | null>(null);

let noticeSeq = 0;
const told = new Set<string>();
/** Says it once per page visit. */
export function noticeOnce(key: string, text: string) {
  if (told.has(key)) return;
  told.add(key);
  piperNotice.value = { id: ++noticeSeq, text };
}

/** WebAssembly, workers, Cache Storage and Web Audio: everything Piper needs in this browser. */
export function piperSupported(): boolean {
  const g = globalThis as any;
  return (
    typeof WebAssembly === 'object' &&
    typeof Worker === 'function' &&
    typeof caches === 'object' &&
    typeof BigInt64Array === 'function' &&
    typeof (g.AudioContext ?? g.webkitAudioContext) === 'function'
  );
}

/** "Downloading the Hindi voice, 41 of 63 MB". */
export function progressText(p: { voice: PiperVoice; loaded: number; total: number }): string {
  return `Downloading the ${LANGS[p.voice.lang].name} voice, ${Math.floor(p.loaded / 1_000_000)} of ${mb(p.total)}`;
}

/** Bytes a download of this voice would take now: the voice, and the engine the first time. */
export const downloadBytes = (v: PiperVoice) => v.bytes + (engineStored.value ? 0 : ENGINE_BYTES);

/** Looks in this laptop's caches only: no network. */
export async function refreshStored(): Promise<ReadonlySet<string>> {
  if (!piperSupported()) return piperStored.value;
  try {
    const voices = await caches.open(VOICE_CACHE);
    const found = new Set<string>();
    for (const v of PIPER_VOICES) if ((await voices.match(configUrl(v))) && (await voices.match(modelUrl(v)))) found.add(v.id);
    piperStored.value = found;
    const engine = await caches.open(ENGINE_CACHE);
    engineStored.value = (await Promise.all(Object.values(engineFiles()).map((u) => engine.match(u)))).every(Boolean);
  } catch {
    /* storage blocked (private window): nothing saved */
  }
  return piperStored.value;
}

/** Fetches a file, counting the bytes as they arrive. */
async function fetchCounted(url: string, onBytes: (n: number) => void): Promise<Blob> {
  const res = await fetch(url);
  if (!res.ok || !res.body) throw new Error(`${res.status} for ${url}`);
  const expected = Number(res.headers.get('Content-Length') ?? 0);
  const reader = res.body.getReader();
  const parts: Uint8Array[] = [];
  let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    got += value.length;
    onBytes(value.length);
  }
  if (expected && got !== expected) throw new Error(`Only ${got} of ${expected} bytes arrived`);
  return new Blob(parts as BlobPart[], { type: res.headers.get('Content-Type') ?? 'application/octet-stream' });
}

/** The engine's files into their own cache (the service worker serves them from there offline). */
async function ensureEngine(onBytes: (n: number) => void) {
  const cache = await caches.open(ENGINE_CACHE);
  const files = Object.values(engineFiles());
  // Files of an older engine (a Bolpen update changed their names) are not needed any more.
  for (const req of await cache.keys()) if (!files.includes(req.url)) await cache.delete(req);
  for (const url of files) {
    if (await cache.match(url)) continue;
    const blob = await fetchCounted(url, onBytes);
    const type = url.endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream';
    await cache.put(url, new Response(blob, { headers: { 'Content-Type': type, 'Content-Length': String(blob.size) } }));
  }
  engineStored.value = true;
}

const downloads = new Map<string, Promise<boolean>>();

/** Downloads a voice (and the engine, the first time) to this laptop. Resolves false on failure, said once. */
export function downloadVoice(v: PiperVoice): Promise<boolean> {
  let p = downloads.get(v.id);
  if (!p) {
    p = doDownload(v).finally(() => downloads.delete(v.id));
    downloads.set(v.id, p);
  }
  return p;
}

async function doDownload(v: PiperVoice): Promise<boolean> {
  const name = LANGS[v.lang].name;
  if (!piperSupported()) {
    noticeOnce('unsupported', `This browser cannot run Bolpen's reading voices, so it uses its own voice or shows the words on screen.`);
    return false;
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    noticeOnce(`offline-${v.id}`, `The ${name} voice needs the internet to download. Bolpen shows the words on screen until then.`);
    return false;
  }
  const total = downloadBytes(v);
  let loaded = 0;
  let shownMb = -1;
  const onBytes = (n: number) => {
    loaded += n;
    // One update per megabyte keeps the page calm.
    const now = Math.floor(loaded / 1_000_000);
    if (now !== shownMb) {
      shownMb = now;
      piperProgress.value = { voice: v, loaded, total };
    }
  };
  try {
    const space = await navigator.storage?.estimate?.().catch(() => null);
    if (space?.quota && space.quota - (space.usage ?? 0) < total * 1.1) {
      noticeOnce(
        `space-${v.id}`,
        `There is not enough space on this laptop for the ${name} voice (${mb(total)}). Bolpen uses the browser's voice or shows the words instead.`,
      );
      return false;
    }
    piperProgress.value = { voice: v, loaded: 0, total };
    await ensureEngine(onBytes);
    const config = await fetchCounted(configUrl(v), () => {});
    const parsed = JSON.parse(await config.text()) as PiperConfig;
    if (!parsed.phoneme_id_map || !parsed.espeak?.voice) throw new Error('Not a Piper voice');
    const model = await fetchCounted(modelUrl(v), onBytes);
    const cache = await caches.open(VOICE_CACHE);
    await cache.put(modelUrl(v), new Response(model, { headers: { 'Content-Type': 'application/octet-stream', 'Content-Length': String(model.size) } }));
    // The config last: a voice counts as saved only when both files are.
    await cache.put(configUrl(v), new Response(config, { headers: { 'Content-Type': 'application/json' } }));
    piperStored.value = new Set([...piperStored.value, v.id]);
    await keepStorage();
    piperNotice.value = { id: ++noticeSeq, text: `The ${name} voice is on this laptop now. It reads aloud with no internet too.` };
    return true;
  } catch {
    noticeOnce(`download-${v.id}`, `The ${name} voice could not be downloaded. Bolpen uses the browser's voice or shows the words instead.`);
    return false;
  } finally {
    piperProgress.value = null;
  }
}

const PERSIST_ASKED = 'bolpen.storagePersist';

/**
 * Asks the browser, once (with the first voice saved), to keep this site's storage when the
 * disk fills up, so a voice downloaded before an exam is still here on the day.
 */
async function keepStorage() {
  const storage = typeof navigator === 'undefined' ? undefined : navigator.storage;
  if (!storage?.persist) return;
  try {
    if (localStorage.getItem(PERSIST_ASKED)) return;
    localStorage.setItem(PERSIST_ASKED, '1');
  } catch {
    /* no local storage: ask anyway */
  }
  if (await storage.persisted?.().catch(() => false)) return;
  await storage.persist().catch(() => false);
}

/** Removes a voice from this laptop; with the last one, the engine goes too. */
export async function removeVoice(v: PiperVoice): Promise<void> {
  try {
    const cache = await caches.open(VOICE_CACHE);
    await cache.delete(configUrl(v));
    await cache.delete(modelUrl(v));
    const left = new Set(piperStored.value);
    left.delete(v.id);
    piperStored.value = left;
    if (!left.size) {
      await caches.delete(ENGINE_CACHE);
      engineStored.value = false;
    }
  } catch {
    /* storage blocked: nothing was saved */
  }
}

// ---------- reading aloud ----------

type Chunk = { pcm: Float32Array; sampleRate: number };

let worker: Worker | null = null;
let loadedVoice: string | null = null;
let loading: Promise<void> = Promise.resolve();
const loads = new Map<string, { resolve: () => void; reject: (e: Error) => void }>();
const jobs = new Map<number, SoundQueue<Chunk>>();
let jobSeq = 0;
let activeJob = 0;
let ctx: AudioContext | null = null;
let source: AudioBufferSourceNode | null = null;

function failAll(e: Error) {
  for (const l of loads.values()) l.reject(e);
  loads.clear();
  for (const q of jobs.values()) q.fail(e);
  jobs.clear();
}

function getWorker(): Worker {
  if (worker) return worker;
  const w = new Worker(new URL('./piper.worker.ts', import.meta.url), { type: 'module' });
  w.onmessage = (e: MessageEvent<FromWorker>) => {
    const m = e.data;
    if (m.type === 'loaded') {
      loads.get(m.voice)?.resolve();
      loads.delete(m.voice);
    } else if (m.type === 'audio') jobs.get(m.job)?.push({ pcm: m.pcm, sampleRate: m.sampleRate });
    else if (m.type === 'done') jobs.get(m.job)?.close();
    else if (m.job) jobs.get(m.job)?.fail(new Error(m.message));
    else if (m.voice) {
      loads.get(m.voice)?.reject(new Error(m.message));
      loads.delete(m.voice);
    }
  };
  w.onerror = (e) => {
    e.preventDefault?.();
    failAll(new Error(e.message || 'The voice engine stopped'));
    w.terminate();
    worker = null;
    loadedVoice = null;
  };
  worker = w;
  return w;
}

/** Puts the voice into the engine, from this laptop's saved copy. One at a time. */
function ensureLoaded(v: PiperVoice): Promise<void> {
  loading = loading
    .catch(() => {})
    .then(async () => {
      if (loadedVoice === v.id && worker) return;
      const cache = await caches.open(VOICE_CACHE);
      const [model, config] = await Promise.all([cache.match(modelUrl(v)), cache.match(configUrl(v))]);
      if (!model || !config) throw new Error('The voice is not on this laptop');
      const bytes = await model.arrayBuffer();
      const msg: ToWorker = { type: 'load', voice: v.id, files: engineFiles(), model: bytes, config: (await config.json()) as PiperConfig, speaker: v.speaker };
      const w = getWorker();
      await new Promise<void>((resolve, reject) => {
        loads.set(v.id, { resolve, reject });
        w.postMessage(msg, [bytes]);
      });
      loadedVoice = v.id;
    });
  return loading;
}

async function audio(): Promise<AudioContext> {
  const g = globalThis as any;
  ctx ??= new (g.AudioContext ?? g.webkitAudioContext)() as AudioContext;
  // resume() waits forever on a page that was never clicked: give it a moment, no more.
  if (ctx.state === 'suspended') await Promise.race([ctx.resume().catch(() => {}), new Promise((r) => setTimeout(r, 400))]);
  // A browser that blocks sound until the page is clicked: the browser's voice or the panel instead.
  if (ctx.state !== 'running') throw new Error('This browser is not letting the page play sound yet');
  return ctx;
}

function play(c: Chunk, ac: AudioContext): Promise<void> {
  const buf = ac.createBuffer(1, c.pcm.length, c.sampleRate);
  buf.copyToChannel(c.pcm as Float32Array<ArrayBuffer>, 0);
  const src = ac.createBufferSource();
  src.buffer = buf;
  src.connect(ac.destination);
  source = src;
  return new Promise<void>((resolve) => {
    // Never hang if the browser does not report the end.
    const safety = setTimeout(() => {
      if (source === src) source = null;
      resolve();
    }, buf.duration * 1000 + 1500);
    src.onended = () => {
      clearTimeout(safety);
      if (source === src) source = null;
      resolve();
    };
    src.start();
  });
}

/**
 * Reads text aloud with a Piper voice saved on this laptop, at the reading speed. Sentences are
 * made one after another in the worker and played as soon as each is ready. Resolves when done
 * or stopped; throws if the voice cannot run here (the caller then falls back).
 */
export async function piperSpeak(v: PiperVoice, text: string, rate: number, alive: () => boolean): Promise<void> {
  const ac = await audio();
  await ensureLoaded(v);
  if (!alive()) return;
  const job = ++jobSeq;
  const queue = new SoundQueue<Chunk>();
  jobs.set(job, queue);
  activeJob = job;
  getWorker().postMessage({ type: 'speak', job, text, rate } satisfies ToWorker);
  try {
    for await (const chunk of queue) {
      if (!alive()) break;
      await play(chunk, ac);
    }
  } finally {
    jobs.delete(job);
    if (activeJob === job) {
      activeJob = 0;
      worker?.postMessage({ type: 'cancel', job } satisfies ToWorker);
    }
  }
}

/** A sentence is playing now (not being made or loaded). */
export const piperPlaying = () => !!source;

/** Stops reading at once: the sound playing, and the sentences not yet made. */
export function piperStop() {
  if (activeJob) {
    worker?.postMessage({ type: 'cancel', job: activeJob } satisfies ToWorker);
    jobs.get(activeJob)?.close();
    activeJob = 0;
  }
  try {
    source?.stop();
  } catch {
    /* already ended */
  }
  source = null;
}

// What is saved is known straight away (from this laptop only, nothing is downloaded).
if (typeof window !== 'undefined' && piperSupported()) void refreshStored();
