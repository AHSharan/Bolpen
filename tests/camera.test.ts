import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Camera proctoring without a camera: a fake video frame and a fake canvas. Each picture is
// small, its SHA-256 (of the JPEG's own bytes) goes into the record, and the picture does not.
vi.hoisted(() => {
  const g = globalThis as any;
  g.location ??= { pathname: '/exam', hash: '' };
  g.history ??= { pushState() {}, replaceState() {} };
  g.addEventListener ??= () => {};
  g.removeEventListener ??= () => {};
  g.scrollTo ??= () => {};
  g.cancelAnimationFrame ??= () => {};
  g.document ??= { documentElement: { dataset: {}, style: { setProperty() {} } } };
  g.window ??= g;
});

vi.mock('../web/src/trust/db', () => ({
  saveSession: async () => {},
  loadSession: async () => null,
  clearSession: async () => {},
  putAudio: async () => {},
  getAudio: async () => undefined,
  allAudio: async () => [],
  outboxStore: { all: async () => [], has: async () => false, put: async () => {}, remove: async () => {} },
}));

import { buildBundle } from '../web/src/trust/submit';
import { bytesToBase64, sha256Hex } from '../shared/hash';
import { coverSummary } from '../shared/cover';
import { sampleCentre } from '../server/centre';
import {
  askCamera,
  cameraState,
  cameraStream,
  closeCamera,
  dataUrlBytes,
  declineCamera,
  noteCamera,
  openCamera,
  reopenCameraIfAllowed,
  SNAPSHOT_WIDTH,
  takeSnapshot,
} from '../web/src/state/camera';
import { answerToSpeech } from '../web/src/state/editor';
import { resetExamState, session, startSession, submitTyped, whenIdle } from '../web/src/state/exam';
import { defaultSetup } from '../web/src/state/setup';

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 5, 0xff, 0xd9]);

function fakeCanvas() {
  const drawn: number[][] = [];
  const canvas = {
    width: 0,
    height: 0,
    getContext: () => ({ drawImage: (_src: unknown, x: number, y: number, w: number, h: number) => void drawn.push([x, y, w, h]) }),
    toDataURL: (type: string, quality?: number) => {
      expect(type).toBe('image/jpeg');
      expect(quality).toBeLessThan(1);
      return `data:image/jpeg;base64,${bytesToBase64(JPEG)}`;
    },
  };
  return { canvas, drawn };
}

const frame = (w: number, h: number) => ({ videoWidth: w, videoHeight: h }) as unknown as CanvasImageSource & { videoWidth: number; videoHeight: number };

describe('a camera picture', () => {
  it('is about 240 px wide, in proportion, and fingerprinted by its JPEG bytes', async () => {
    const { canvas, drawn } = fakeCanvas();
    const shot = (await takeSnapshot(frame(640, 480), () => canvas))!;
    expect(SNAPSHOT_WIDTH).toBe(240);
    expect([shot.width, shot.height]).toEqual([240, 180]);
    expect(drawn).toEqual([[0, 0, 240, 180]]);
    expect(shot.bytes).toBe(JPEG.length);
    expect(shot.sha256).toBe(await sha256Hex(JPEG));
    expect(dataUrlBytes(shot.dataUrl)).toEqual(JPEG);
  });

  it('is never made larger than the camera gives, and not taken before the first frame', async () => {
    const { canvas } = fakeCanvas();
    expect((await takeSnapshot(frame(160, 120), () => canvas))!.width).toBe(160);
    expect(await takeSnapshot(frame(0, 0), () => fakeCanvas().canvas)).toBeNull();
  });
});

describe('the camera in the record', () => {
  const events = (type: string) => session.value!.events.filter((e) => e.type === type);

  beforeEach(async () => {
    resetExamState({ keepListening: true });
    closeCamera();
    await startSession({ ...defaultSetup(), camera: true }, null);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    closeCamera();
    resetExamState({ keepListening: true });
  });

  it('turning on, being turned off and saying no are each recorded once', async () => {
    const track = new EventTarget();
    const stream = { active: true, getVideoTracks: () => [track], getTracks: () => [{ stop() {} }] };
    vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: vi.fn(async () => stream) } });
    expect(await openCamera()).toBe(true);
    expect(cameraState.value).toBe('on');
    await noteCamera();
    await noteCamera();
    track.dispatchEvent(new Event('ended'));
    expect(cameraState.value).toBe('stopped');
    await noteCamera();
    expect(events('camera').map((e) => e.data)).toEqual([
      { on: true, why: 'on' },
      { on: false, why: 'turned off' },
    ]);
    expect(events('session_start')[0].data.camera).toBe(true);
    expect(coverSummary(session.value!)).toMatchObject({ cameraUsed: true, cameraOff: 1 });
  });

  it('a camera the student does not allow is recorded as off', async () => {
    vi.stubGlobal('navigator', {
      mediaDevices: {
        getUserMedia: vi.fn(async () => {
          throw Object.assign(new Error('denied'), { name: 'NotAllowedError' });
        }),
      },
    });
    expect(await openCamera()).toBe(false);
    expect(cameraState.value).toBe('denied');
    await noteCamera();
    declineCamera();
    await noteCamera();
    expect(events('camera').map((e) => e.data)).toEqual([{ on: false, why: 'not allowed' }]);
  });

  it('only the fingerprint of a picture is in the answer sheet, never the picture', async () => {
    const { canvas } = fakeCanvas();
    const shot = (await takeSnapshot(frame(320, 240), () => canvas))!;
    const { log } = await import('../web/src/state/exam');
    await log({ type: 'camera_snapshot', questionId: null, data: { sha256: shot.sha256, bytes: shot.bytes, width: shot.width, height: shot.height } });
    const bundle = JSON.stringify(buildBundle(session.value!));
    expect(bundle).toContain(shot.sha256);
    expect(bundle).not.toContain(shot.dataUrl.split(',')[1]);
    expect(coverSummary(session.value!).cameraSnapshots).toBe(1);
  });
});

/** A camera that hands out one video track; stopping it is counted. */
function fakeStream() {
  const track = Object.assign(new EventTarget(), { stop: vi.fn() });
  return { active: true, getVideoTracks: () => [track], getTracks: () => [track], track };
}

/** The browser: what it says the site may do with the camera, and a camera that is there. */
function browser(permission: PermissionState) {
  const stream = fakeStream();
  const getUserMedia = vi.fn(async () => stream);
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia }, permissions: { query: async () => ({ state: permission }) } });
  return { getUserMedia, stream };
}

describe('asking the student first', () => {
  const events = (type: string) => session.value!.events.filter((e) => e.type === type);
  /** What a refresh does to the camera: the page starts with it off, the exam is the same. */
  const refresh = () => closeCamera();

  beforeEach(async () => {
    resetExamState({ keepListening: true });
    closeCamera();
    await startSession({ ...defaultSetup(), camera: true }, null);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    closeCamera();
    resetExamState({ keepListening: true });
  });

  it('the camera never turns on by itself before the student says yes, even when the browser already allows it', async () => {
    const { getUserMedia } = browser('granted');
    await reopenCameraIfAllowed();
    expect(getUserMedia).not.toHaveBeenCalled();
    expect(cameraState.value).toBe('off');
    expect(session.value!.cameraConsent).toBeUndefined();
  });

  it('after a refresh it comes back by itself only when the student turned it on in this exam', async () => {
    const { getUserMedia } = browser('granted');
    expect(await askCamera()).toBe(true);
    await noteCamera();
    expect(session.value!.cameraConsent).toBe(true);
    refresh();
    await reopenCameraIfAllowed();
    expect(getUserMedia).toHaveBeenCalledTimes(2);
    expect(cameraState.value).toBe('on');
    // The browser no longer allows it without asking: no prompt out of the blue, the student is asked again.
    refresh();
    browser('prompt');
    await reopenCameraIfAllowed();
    expect(cameraState.value).toBe('off');
  });

  it('No thanks is kept through a refresh, the camera stays off, and the student still writes', async () => {
    const { getUserMedia } = browser('granted');
    declineCamera();
    await noteCamera();
    expect(session.value!.cameraConsent).toBe(false);
    refresh();
    await reopenCameraIfAllowed();
    expect(getUserMedia).not.toHaveBeenCalled();
    expect(cameraState.value).toBe('denied');
    await noteCamera();
    expect(events('camera').map((e) => e.data)).toEqual([{ on: false, why: 'not allowed' }]);
    submitTyped('the sky is blue full stop');
    await whenIdle();
    expect(answerToSpeech(session.value!.answers[session.value!.paper.questions[0].id])).toContain('The sky is blue.');
  });

  it('turned on before the exam, on the start screen, counts as yes', async () => {
    resetExamState({ keepListening: true });
    browser('prompt');
    expect(await askCamera()).toBe(true);
    await startSession({ ...defaultSetup(), camera: true }, null);
    expect(cameraState.value).toBe('on');
    await noteCamera();
    expect(session.value!.cameraConsent).toBe(true);
    expect(events('camera').map((e) => e.data)).toEqual([{ on: true, why: 'on' }]);
  });

  it('goes off when its exam is put away, and the next exam asks again', async () => {
    const { getUserMedia, stream } = browser('granted');
    expect(await askCamera()).toBe(true);
    await noteCamera();
    resetExamState({ keepListening: true });
    expect(stream.track.stop).toHaveBeenCalled();
    expect([cameraState.value, cameraStream.value]).toEqual(['off', null]);
    await startSession({ ...defaultSetup(), camera: true }, null);
    expect(session.value!.cameraConsent).toBeUndefined();
    await reopenCameraIfAllowed();
    expect(getUserMedia).toHaveBeenCalledTimes(1);
    expect(cameraState.value).toBe('off');
  });

  it('asks the browser once at a time, and a camera that arrives after its exam was put away is turned off', async () => {
    const stream = fakeStream();
    let give: (s: typeof stream) => void = () => {};
    const getUserMedia = vi.fn(() => new Promise<typeof stream>((r) => (give = r)));
    vi.stubGlobal('navigator', { mediaDevices: { getUserMedia } });
    const first = openCamera();
    const second = openCamera();
    expect(getUserMedia).toHaveBeenCalledTimes(1);
    expect(cameraState.value).toBe('asking');
    resetExamState({ keepListening: true });
    give(stream);
    expect([await first, await second]).toEqual([false, false]);
    expect(stream.track.stop).toHaveBeenCalled();
    expect([cameraState.value, cameraStream.value]).toEqual(['off', null]);
  });
});

describe('the demo exams', () => {
  it('only the English one, Science and Maths, Term 2, uses the camera', () => {
    const { exams } = sampleCentre(new Date(2026, 11, 13, 9));
    expect(exams.filter((e) => e.camera).map((e) => [e.id, e.title])).toEqual([['e-today', 'Science and Maths, Term 2']]);
  });
});
