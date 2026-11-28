import { signal } from '@preact/signals';

// One microphone stream for the level meter and per-utterance audio capture.
// PCM is captured with an AudioWorklet into a ~60 s ring buffer; each utterance
// is cut out and saved as a 16 kHz mono WAV (MediaRecorder WebM chunks cannot be cut safely).

const WORKLET = `
class PcmTap extends AudioWorkletProcessor {
  constructor() { super(); this.buf = new Float32Array(2048); this.n = 0; }
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (ch) {
      for (let i = 0; i < ch.length; i++) {
        this.buf[this.n++] = ch[i];
        if (this.n === this.buf.length) { this.port.postMessage(this.buf.slice(0)); this.n = 0; }
      }
    }
    return true;
  }
}
registerProcessor('bolpen-pcm-tap', PcmTap);
`;

export class MicPipeline {
  level = signal(0);
  ready = signal(false);
  stream: MediaStream | null = null;
  ctx: AudioContext | null = null;
  sampleRate = 48000;
  private analyser: AnalyserNode | null = null;
  private node: AudioWorkletNode | null = null;
  private ring = new Float32Array(0);
  private written = 0;
  private lastPerf = 0;
  private raf = 0;
  private listeners = new Set<(chunk: Float32Array) => void>();

  get track(): MediaStreamTrack | null {
    return this.stream?.getAudioTracks()[0] ?? null;
  }

  async open(): Promise<void> {
    if (this.ready.value && this.track?.readyState === 'live') {
      await this.ctx?.resume();
      return;
    }
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
    });
    const ctx = new AudioContext();
    this.ctx = ctx;
    await ctx.resume();
    this.sampleRate = ctx.sampleRate;
    this.ring = new Float32Array(Math.round(ctx.sampleRate * 60));
    this.written = 0;
    const src = ctx.createMediaStreamSource(this.stream);
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 1024;
    src.connect(this.analyser);
    try {
      const url = URL.createObjectURL(new Blob([WORKLET], { type: 'application/javascript' }));
      await ctx.audioWorklet.addModule(url);
      URL.revokeObjectURL(url);
      this.node = new AudioWorkletNode(ctx, 'bolpen-pcm-tap');
      this.node.port.onmessage = (e) => this.push(e.data as Float32Array);
      const mute = ctx.createGain();
      mute.gain.value = 0;
      src.connect(this.node);
      this.node.connect(mute).connect(ctx.destination);
    } catch {
      // Audio capture is a bonus; recognition still works without it.
      this.node = null;
    }
    this.ready.value = true;
    this.loop();
  }

  close() {
    cancelAnimationFrame(this.raf);
    this.stream?.getTracks().forEach((t) => t.stop());
    this.ctx?.close().catch(() => {});
    this.stream = null;
    this.ctx = null;
    this.ready.value = false;
    this.level.value = 0;
  }

  /** Subscribe to raw PCM chunks (used by calibration). */
  onChunk(fn: (chunk: Float32Array) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private push(chunk: Float32Array) {
    const n = this.ring.length;
    if (!n) return;
    for (let i = 0; i < chunk.length; i++) this.ring[(this.written + i) % n] = chunk[i];
    this.written += chunk.length;
    this.lastPerf = performance.now();
    for (const l of this.listeners) l(chunk);
  }

  private loop = () => {
    if (this.analyser) {
      const buf = new Float32Array(this.analyser.fftSize);
      this.analyser.getFloatTimeDomainData(buf);
      let sum = 0;
      for (const v of buf) sum += v * v;
      const rms = Math.sqrt(sum / buf.length);
      // Perceptual-ish scale: quiet speech ~0.3, loud ~1.
      this.level.value = Math.min(1, Math.sqrt(rms) * 2.2);
    }
    this.raf = requestAnimationFrame(this.loop);
  };

  /** Audio between two performance.now() times, padded by 300 ms each side. */
  clip(startPerf: number, endPerf: number): Float32Array | null {
    if (!this.node || !this.written) return null;
    const sr = this.sampleRate;
    const toIndex = (t: number) => Math.round(this.written - ((this.lastPerf - t) / 1000) * sr);
    let a = toIndex(startPerf - 300);
    let b = toIndex(endPerf + 300);
    const oldest = Math.max(0, this.written - this.ring.length);
    a = Math.max(a, oldest);
    b = Math.min(b, this.written);
    if (b - a < sr * 0.2) return null;
    const out = new Float32Array(b - a);
    const n = this.ring.length;
    for (let i = 0; i < out.length; i++) out[i] = this.ring[(a + i) % n];
    return out;
  }
}

/** Resamples to 16 kHz and encodes 16-bit mono PCM WAV. */
export function encodeWav16k(samples: Float32Array, srcRate: number): Uint8Array {
  const rate = 16000;
  const ratio = srcRate / rate;
  const len = Math.floor(samples.length / ratio);
  const pcm = new Int16Array(len);
  for (let i = 0; i < len; i++) {
    // Average the source samples that fall into this output sample (simple low-pass).
    const start = Math.floor(i * ratio);
    const end = Math.min(samples.length, Math.floor((i + 1) * ratio));
    let s = 0;
    for (let k = start; k < end; k++) s += samples[k];
    const v = end > start ? s / (end - start) : 0;
    pcm[i] = Math.max(-32768, Math.min(32767, Math.round(v * 32767)));
  }
  const bytes = new Uint8Array(44 + pcm.length * 2);
  const dv = new DataView(bytes.buffer);
  const str = (o: number, s: string) => [...s].forEach((c, i) => dv.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF');
  dv.setUint32(4, 36 + pcm.length * 2, true);
  str(8, 'WAVE');
  str(12, 'fmt ');
  dv.setUint32(16, 16, true);
  dv.setUint16(20, 1, true);
  dv.setUint16(22, 1, true);
  dv.setUint32(24, rate, true);
  dv.setUint32(28, rate * 2, true);
  dv.setUint16(32, 2, true);
  dv.setUint16(34, 16, true);
  str(36, 'data');
  dv.setUint32(40, pcm.length * 2, true);
  new Int16Array(bytes.buffer, 44).set(pcm);
  return bytes;
}

export function rms(samples: Float32Array): number {
  let s = 0;
  for (const v of samples) s += v * v;
  return Math.sqrt(s / Math.max(1, samples.length));
}
