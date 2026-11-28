// Short WebAudio tones instead of audio files. Each has its own shape so they are easy to tell apart.
type Earcon = 'on' | 'paused' | 'recognised' | 'error' | 'blocked' | 'submit' | 'warning';

const SHAPES: Record<Earcon, [freq: number, ms: number][]> = {
  on: [
    [523, 70],
    [784, 110],
  ],
  paused: [
    [659, 80],
    [440, 130],
  ],
  recognised: [[880, 45]],
  error: [
    [220, 120],
    [196, 160],
  ],
  blocked: [
    [330, 110],
    [262, 110],
    [330, 110],
  ],
  submit: [
    [523, 90],
    [659, 90],
    [784, 160],
  ],
  warning: [
    [740, 120],
    [740, 120],
  ],
};

let ctx: AudioContext | null = null;
let enabled = true;

export function setEarconsEnabled(on: boolean) {
  enabled = on;
}

export function earcon(kind: Earcon) {
  if (!enabled || typeof AudioContext === 'undefined') return;
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
    let t = ctx.currentTime + 0.01;
    for (const [freq, ms] of SHAPES[kind]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = kind === 'error' || kind === 'blocked' ? 'triangle' : 'sine';
      osc.frequency.value = freq;
      const dur = ms / 1000;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.12, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + dur + 0.02);
      t += dur + 0.025;
    }
  } catch {
    /* audio not available: silent */
  }
}
