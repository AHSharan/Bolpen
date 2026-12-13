import { useEffect, useRef } from 'preact/hooks';
import { FLOOR_DB, toDb, toneBars } from '../../speech/voice-measure';
import { mic } from '../../state/exam';
import { motionReduced } from '../../state/prefs';

// The moving part of the calibration screen: the student's voice as an ink line on a ruled page,
// its tone (low sounds on the left, high on the right), and how loud it is with the room's own
// noise marked. All of it is drawn from the microphone's live sound.

/** What the screen has measured so far. Read at every frame, so no redraw of the page is needed. */
export interface Live {
  level: number;
  /** Sound louder than this is the student and not the room (0 to 1). */
  line: number;
  room: number | null;
}

const TONE_BARS = 48;
/** The meter runs from here to 0 dB. */
const METER_FROM = -75;
/** Each column of the wave is this wide, and this much time. */
const COLUMN_PX = 4;
const COLUMN_MS = 22;
/** With reduced motion the drawing is renewed this often instead of moving. */
const CALM_MS = 600;

const meterAt = (db: number) => Math.max(0, Math.min(100, ((db - METER_FROM) / -METER_FROM) * 100));

/** The canvas at the screen's own sharpness. */
function fit(c: HTMLCanvasElement) {
  const dpr = window.devicePixelRatio || 1;
  const w = Math.round(c.clientWidth * dpr);
  const h = Math.round(c.clientHeight * dpr);
  if (c.width !== w) c.width = w;
  if (c.height !== h) c.height = h;
  const g = c.getContext('2d')!;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { g, w: c.clientWidth, h: c.clientHeight };
}

/** Before listening starts: a calm line across the page. A decoration, not a measurement. */
function waitingLine(canvas: { current: HTMLCanvasElement | null }) {
  let frame = 0;
  const draw = () => {
    if (!canvas.current) return;
    const { g, w, h } = fit(canvas.current);
    const t = motionReduced() ? 0 : performance.now() / 1400;
    g.clearRect(0, 0, w, h);
    g.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue('--pen').trim();
    g.lineWidth = 2.5;
    g.lineJoin = 'round';
    g.beginPath();
    for (let x = 0; x <= w; x += 3) {
      const at = x / w;
      const swell = Math.sin(Math.PI * at) ** 2;
      g.lineTo(x, h / 2 + swell * (h * 0.26) * Math.sin(at * 22 - t * 3) * (0.55 + 0.45 * Math.sin(at * 7 + t)));
    }
    g.stroke();
    if (!motionReduced()) frame = requestAnimationFrame(draw);
  };
  draw();
  return () => cancelAnimationFrame(frame);
}

export function Scope({ live, on }: { live: { current: Live }; on: boolean }) {
  const wave = useRef<HTMLCanvasElement>(null);
  const tone = useRef<HTMLCanvasElement>(null);
  const fill = useRef<HTMLDivElement>(null);
  const mark = useRef<HTMLDivElement>(null);
  const meter = useRef<HTMLDivElement>(null);
  const text = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!on) return waitingLine(wave);
    if (!mic.ctx || !mic.stream) return;
    const source = mic.ctx.createMediaStreamSource(mic.stream);
    const scope = mic.ctx.createAnalyser();
    scope.fftSize = 2048;
    scope.smoothingTimeConstant = 0.75;
    source.connect(scope);
    const sound = new Float32Array(scope.fftSize);
    const bins = new Uint8Array(scope.frequencyBinCount);
    const rate = mic.ctx.sampleRate;
    const columns: { peak: number; speaking: boolean }[] = [];
    let colours = { pen: '#1f2a5a', faint: '#807a6c', accent: '#0e6e6b' };
    let frame = 0;
    let timer: ReturnType<typeof setTimeout>;
    let last = performance.now();
    let behind = 0;
    let top = 0.05;
    let shownAt = 0;

    const draw = () => {
      const now = performance.now();
      const passed = Math.min(200, now - last);
      last = now;
      // The colours follow the theme, changed or not since the last frame.
      const css = getComputedStyle(document.documentElement);
      colours = { pen: css.getPropertyValue('--pen').trim(), faint: css.getPropertyValue('--edge').trim(), accent: css.getPropertyValue('--accent').trim() };
      scope.getFloatTimeDomainData(sound);
      scope.getByteFrequencyData(bins);

      // The wave: each column is the loudest moment of its own slice of sound.
      behind += passed;
      const fresh = Math.floor(behind / COLUMN_MS);
      behind -= fresh * COLUMN_MS;
      const slice = Math.floor((COLUMN_MS / 1000) * rate);
      for (let k = fresh; k > 0; k--) {
        const to = Math.max(0, sound.length - (k - 1) * slice);
        let peak = 0;
        for (let i = Math.max(0, to - slice); i < to; i++) peak = Math.max(peak, Math.abs(sound[i]));
        // A column's loudest moment is above its average: about half as much again in a voice.
        columns.push({ peak, speaking: peak > live.current.line * 1.5 });
      }
      const box = wave.current && fit(wave.current);
      if (box) {
        const { g, w, h } = box;
        const room = Math.ceil(w / COLUMN_PX) + 1;
        if (columns.length > room) columns.splice(0, columns.length - room);
        top = Math.max(0.05, ...columns.map((c) => c.peak), top * 0.985);
        g.clearRect(0, 0, w, h);
        g.lineCap = 'round';
        g.lineWidth = COLUMN_PX - 1.5;
        const slide = motionReduced() ? 0 : (behind / COLUMN_MS) * COLUMN_PX;
        for (const speaking of [false, true]) {
          g.strokeStyle = speaking ? colours.pen : colours.faint;
          g.beginPath();
          columns.forEach((c, i) => {
            if (c.speaking !== speaking) return;
            const x = w - (columns.length - i) * COLUMN_PX - slide + COLUMN_PX / 2;
            const half = Math.max(0.6, (c.peak / top) * (h / 2 - 8));
            g.moveTo(x, h / 2 - half);
            g.lineTo(x, h / 2 + half);
          });
          g.stroke();
        }
      }

      const strip = tone.current && fit(tone.current);
      if (strip) {
        const { g, w, h } = strip;
        g.clearRect(0, 0, w, h);
        g.fillStyle = colours.accent;
        const bar = w / TONE_BARS;
        toneBars(bins, rate, TONE_BARS).forEach((v, i) => g.fillRect(i * bar + 1, h - Math.max(1.5, v * (h - 2)), bar - 2, Math.max(1.5, v * (h - 2))));
      }

      const db = toDb(live.current.level);
      if (fill.current) fill.current.style.transform = `scaleX(${meterAt(db) / 100})`;
      if (mark.current) {
        mark.current.hidden = live.current.room === null;
        if (live.current.room !== null) mark.current.style.left = `${meterAt(toDb(live.current.room))}%`;
      }
      // Words and the meter's value change slowly enough to read.
      if (now - shownAt > 200) {
        shownAt = now;
        if (text.current) text.current.textContent = db <= FLOOR_DB ? 'silence' : `${Math.round(db).toString().replace('-', '−')} dB`;
        meter.current?.setAttribute('aria-valuenow', String(Math.round(Math.max(METER_FROM, db))));
      }
      if (motionReduced()) timer = setTimeout(draw, CALM_MS);
      else frame = requestAnimationFrame(draw);
    };
    draw();
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
      source.disconnect();
    };
  }, [on]);

  return (
    <div class="tune-scope">
      <div class="tune-wave">
        <canvas ref={wave} role="img" aria-label="Your voice as it is heard, as a moving line" data-testid="tune-wave" />
      </div>
      <div class="tune-strips">
        <div>
          <p class="tune-label">
            Tone <span>low to high</span>
          </p>
          <canvas ref={tone} class="tune-tone" role="img" aria-label="The tone of your voice, low sounds on the left and high on the right" data-testid="tune-tone" />
        </div>
        <div>
          <p class="tune-label">
            Level <span ref={text}>not listening yet</span>
          </p>
          <div ref={meter} class="tune-meter" role="meter" aria-label="Microphone level in decibels" aria-valuemin={METER_FROM} aria-valuemax={0} aria-valuenow={METER_FROM} data-testid="tune-meter">
            <div ref={fill} class="tune-meter-fill" />
            <div ref={mark} class="tune-meter-room" hidden>
              <span>room</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
