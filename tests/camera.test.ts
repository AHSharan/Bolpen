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
import { cameraState, closeCamera, dataUrlBytes, declineCamera, noteCamera, openCamera, SNAPSHOT_WIDTH, takeSnapshot } from '../web/src/state/camera';
import { resetExamState, session, startSession } from '../web/src/state/exam';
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
