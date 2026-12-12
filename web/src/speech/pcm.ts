// The microphone's sound as ElevenLabs takes it: 16 kHz, 16-bit, one channel, in base64.

export const PCM_RATE = 16_000;

/** Turns chunks at the sound card's rate into 16 kHz samples, with no gap or click between chunks. */
export class Downsampler {
  private left: Float32Array = new Float32Array(0);
  /** Where the next output sample starts, in input samples from the start of `left`. */
  private at = 0;
  private readonly ratio: number;
  constructor(rate: number) {
    this.ratio = rate / PCM_RATE;
  }

  push(chunk: Float32Array): Int16Array {
    const all = new Float32Array(this.left.length + chunk.length);
    all.set(this.left);
    all.set(chunk, this.left.length);
    const n = Math.max(0, Math.floor((all.length - this.at) / this.ratio));
    const out = new Int16Array(n);
    for (let i = 0; i < n; i++) {
      // The average of the samples this one covers: a simple low-pass.
      const a = Math.floor(this.at + i * this.ratio);
      const b = Math.max(a + 1, Math.floor(this.at + (i + 1) * this.ratio));
      let sum = 0;
      for (let k = a; k < b && k < all.length; k++) sum += all[k];
      const v = sum / (Math.min(b, all.length) - a || 1);
      out[i] = Math.max(-32768, Math.min(32767, Math.round(v * 32767)));
    }
    const used = this.at + n * this.ratio;
    const whole = Math.min(all.length, Math.floor(used));
    this.left = all.slice(whole);
    this.at = used - whole;
    return out;
  }
}

/** Little-endian bytes of the samples, in base64. */
export function toBase64(samples: Int16Array): string {
  const bytes = new Uint8Array(samples.length * 2);
  const view = new DataView(bytes.buffer);
  samples.forEach((v, i) => view.setInt16(i * 2, v, true));
  let s = '';
  for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(s);
}
