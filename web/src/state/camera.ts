import { signal } from '@preact/signals';
import { base64ToBytes, sha256Hex } from '@shared/hash';
import { saveSession } from '../trust/db';
import { log, session } from './exam';
import { ignoreLeavingFor } from './lock';

// Camera proctoring, kept small: a self-view in a corner of the exam and, in an exam set by the
// exam centre, a small picture (about 240 px wide) to the invigilator every 30 seconds. Each
// picture's SHA-256 goes into the signed record; the picture itself is never stored in the
// answer sheet and goes only to the centre's own server. No face detection, nothing automatic.
// The camera turns on only when the student says yes in this exam: a browser that already
// allows the camera for this site is not a yes.

export type CameraState = 'off' | 'asking' | 'on' | 'denied' | 'none' | 'stopped';

/** 'off': not asked yet in this page. 'stopped': it was on and went off (unplugged, turned off). */
export const cameraState = signal<CameraState>('off');
export const cameraStream = signal<MediaStream | null>(null);
/** The latest picture (a JPEG data URL), sent with the live status. */
export const latestSnapshot = signal<string | null>(null);

export const SNAPSHOT_EVERY_MS = 30_000;
export const SNAPSHOT_WIDTH = 240;

const WHY: Record<CameraState, string> = {
  off: 'not turned on',
  asking: 'asking',
  on: 'on',
  denied: 'not allowed',
  none: 'no camera found',
  stopped: 'turned off',
};

/** One request at a time: a second one while the browser asks would leave a camera running with nothing to turn it off. */
let opening: Promise<boolean> | null = null;
/** Counts closeCamera calls, so a camera that arrives after its exam was put away is turned off. */
let closes = 0;

/** Asks for the camera (a click, or "turn on the camera"). */
export function openCamera(): Promise<boolean> {
  if (cameraStream.value?.active) return Promise.resolve(true);
  return (opening ??= askBrowser().finally(() => (opening = null)));
}

async function askBrowser(): Promise<boolean> {
  if (!navigator.mediaDevices?.getUserMedia) {
    cameraState.value = 'none';
    return false;
  }
  const asked = closes;
  cameraState.value = 'asking';
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 320 }, height: { ideal: 240 }, facingMode: 'user' }, audio: false });
    if (asked !== closes) {
      stream.getTracks().forEach((t) => t.stop());
      return false;
    }
    for (const t of stream.getVideoTracks()) {
      t.addEventListener('ended', () => {
        if (cameraStream.value !== stream) return;
        cameraStream.value = null;
        cameraState.value = 'stopped';
      });
    }
    cameraStream.value = stream;
    cameraState.value = 'on';
    return true;
  } catch (e: any) {
    if (asked === closes) cameraState.value = e?.name === 'NotFoundError' || e?.name === 'OverconstrainedError' ? 'none' : 'denied';
    return false;
  }
}

/** What the camera is for, in one sentence. */
export function cameraNote(centre: boolean) {
  return centre ? 'Your invigilator sees a small picture every 30 seconds.' : 'You see yourself in a corner of the screen. No pictures are sent.';
}

/** Asks for the camera. The browser's prompt can take the focus: that is not leaving the exam. */
export async function askCamera() {
  ignoreLeavingFor(60_000);
  try {
    return await openCamera();
  } finally {
    ignoreLeavingFor(0);
  }
}

/**
 * The student's answer for this exam, kept with it (not in the record, which already says when the
 * camera was on or off), so a refresh neither asks again nor turns the camera on unasked.
 */
function keepConsent(yes: boolean) {
  const s = session.value;
  if (!s?.camera || s.submitted || s.cameraConsent === yes) return;
  session.value = { ...s, cameraConsent: yes };
  void saveSession(session.value);
}

/** The student chose to go on without the camera (recorded, and shown on the invigilator's board). */
export function declineCamera() {
  keepConsent(false);
  cameraState.value = 'denied';
}

/** After a refresh: the camera comes back by itself only if the student turned it on in this exam. */
export async function reopenCameraIfAllowed(): Promise<void> {
  const s = session.value;
  if (!s?.camera || cameraState.value !== 'off') return;
  // "No thanks" holds through a refresh: the exam carries on with the camera off.
  if (s.cameraConsent === false) {
    cameraState.value = 'denied';
    return;
  }
  // Not asked yet in this exam: the student is asked first.
  if (s.cameraConsent !== true) return;
  try {
    const p = await navigator.permissions?.query({ name: 'camera' as PermissionName });
    if (p?.state === 'granted') await openCamera();
  } catch {
    /* the browser cannot say: the student is asked again */
  }
}

export function closeCamera() {
  closes++;
  cameraStream.value?.getTracks().forEach((t) => t.stop());
  cameraStream.value = null;
  cameraState.value = 'off';
  latestSnapshot.value = null;
  stopSnapshots();
}

// The camera belongs to one exam: it goes off when that exam is submitted or put away (a demo
// started again, another exam), so the next exam asks again.
let cameraExam: string | null = null;
session.subscribe((s) => {
  const id = s?.camera && !s.submitted ? s.id : null;
  if (cameraExam && id !== cameraExam) closeCamera();
  cameraExam = id;
});

/** The camera is on, as the live status says it. */
export const cameraOn = () => cameraState.value === 'on' && !!cameraStream.value?.active;

/** Records a change of camera state in the exam's record (once per change). */
export async function noteCamera(state: CameraState = cameraState.value) {
  const s = session.value;
  if (!s?.camera || s.submitted || state === 'asking' || state === 'off') return;
  // Turned on (here, or on the start screen before the exam) is the student's yes.
  if (state === 'on') keepConsent(true);
  const last = [...s.events].reverse().find((e) => e.type === 'camera');
  const on = state === 'on';
  if (last && last.data.on === on && last.data.why === WHY[state]) return;
  await log({ type: 'camera', questionId: null, data: { on, why: WHY[state] } });
}

/** The bytes of a data URL ("data:image/jpeg;base64,..."). */
export function dataUrlBytes(dataUrl: string): Uint8Array {
  return base64ToBytes(dataUrl.slice(dataUrl.indexOf(',') + 1));
}

export interface Snapshot {
  dataUrl: string;
  sha256: string;
  bytes: number;
  width: number;
  height: number;
}

type FrameSource = CanvasImageSource & { videoWidth: number; videoHeight: number };
type CanvasLike = {
  width: number;
  height: number;
  getContext(kind: '2d'): { drawImage(src: CanvasImageSource, x: number, y: number, w: number, h: number): void } | null;
  toDataURL(type: string, quality?: number): string;
};

/** A small JPEG of the camera's current frame, and its SHA-256 (of the JPEG's bytes). */
export async function takeSnapshot(
  source: FrameSource,
  makeCanvas: () => CanvasLike = () => document.createElement('canvas'),
  width = SNAPSHOT_WIDTH,
): Promise<Snapshot | null> {
  const vw = source.videoWidth;
  const vh = source.videoHeight;
  if (!vw || !vh) return null;
  const c = makeCanvas();
  c.width = Math.min(width, vw);
  c.height = Math.round((vh * c.width) / vw);
  const g = c.getContext('2d');
  if (!g) return null;
  g.drawImage(source, 0, 0, c.width, c.height);
  const dataUrl = c.toDataURL('image/jpeg', 0.6);
  if (!dataUrl.startsWith('data:image/')) return null;
  const bytes = dataUrlBytes(dataUrl);
  return { dataUrl, sha256: await sha256Hex(bytes), bytes: bytes.length, width: c.width, height: c.height };
}

// A video element of its own takes the pictures, so they go on whichever screen is showing.
let grabber: HTMLVideoElement | null = null;
let timer: ReturnType<typeof setInterval> | null = null;
let first: ReturnType<typeof setTimeout> | null = null;

function frameSource(): HTMLVideoElement | null {
  const stream = cameraStream.value;
  if (!stream?.active) return null;
  if (!grabber) {
    grabber = document.createElement('video');
    grabber.muted = true;
    grabber.playsInline = true;
  }
  if (grabber.srcObject !== stream) {
    grabber.srcObject = stream;
    void grabber.play().catch(() => {});
  }
  return grabber;
}

/** Waits (a little) for the camera's first frame. */
function frameReady(v: HTMLVideoElement, ms = 3000): Promise<boolean> {
  if (v.videoWidth && v.readyState >= 2) return Promise.resolve(true);
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(t);
      v.removeEventListener('loadeddata', done);
      resolve(!!v.videoWidth);
    };
    const t = setTimeout(done, ms);
    v.addEventListener('loadeddata', done);
  });
}

let taking = false;

/** One picture now: logged by its fingerprint, kept for the next live status. */
export async function snapshotNow(): Promise<Snapshot | null> {
  const s = session.value;
  if (!s?.camera || !s.centre || s.submitted || taking) return null;
  const v = frameSource();
  if (!v) return null;
  taking = true;
  const shot = await frameReady(v)
    .then((ok) => (ok ? takeSnapshot(v) : null))
    .catch(() => null)
    .finally(() => (taking = false));
  if (!shot) return null;
  await log({ type: 'camera_snapshot', questionId: null, data: { sha256: shot.sha256, bytes: shot.bytes, width: shot.width, height: shot.height } });
  latestSnapshot.value = shot.dataUrl;
  return shot;
}

/** Pictures every 30 seconds, while the exam is open (only in an exam set by the exam centre). */
export function startSnapshots() {
  if (timer) return;
  const sid = session.value?.id;
  const tick = () => {
    const s = session.value;
    if (!s || s.id !== sid || s.submitted) return stopSnapshots();
    void snapshotNow();
  };
  first = setTimeout(tick, 2500);
  timer = setInterval(tick, SNAPSHOT_EVERY_MS);
}

export function stopSnapshots() {
  if (timer) clearInterval(timer);
  if (first) clearTimeout(first);
  timer = first = null;
}
