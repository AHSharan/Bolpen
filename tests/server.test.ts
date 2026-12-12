import express from 'express';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { apiRouter } from '../server/routes';
import { Bundle, BUNDLE_FORMAT, verifyBundle } from '../shared/bundle';
import { BolpenEvent, headerHash, makeEvent, SessionHeader } from '../shared/events';
import { bytesToBase64, sha256Canonical, sha256Hex } from '../shared/hash';
import { SAMPLE_PAPER } from '../web/src/paper/sample';

let base = '';
let close = () => {};
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bolpen-test-'));

beforeAll(async () => {
  const app = express();
  app.use(
    '/api',
    await apiRouter({ port: 0, dataDir, demoMode: true, centreName: 'Test Centre', maxUploadMb: 10, appVersion: 'test' }),
  );
  const server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
  close = () => server.close();
});
afterAll(() => {
  close();
  fs.rmSync(dataDir, { recursive: true, force: true });
});

async function makeBundle(o: { roll?: string; examId?: string } = {}): Promise<{ bundle: Bundle; wav: Uint8Array }> {
  const header: SessionHeader = {
    app: 'bolpen',
    appVersion: 'test',
    sessionId: 'S1',
    paperHash: await sha256Canonical(SAMPLE_PAPER),
    paperTitle: SAMPLE_PAPER.title,
    candidate: { name: 'A', roll: o.roll ?? 'R1' },
    centre: 'Test Centre',
    startedAt: new Date().toISOString(),
    durationMin: 60,
    compensatoryMin: 20,
    calibrationHash: null,
  };
  const genesis = await headerHash(header);
  const wav = new Uint8Array([82, 73, 70, 70, 1, 2, 3, 4]);
  const sha = await sha256Hex(wav);
  const answers = { Q1: { questionId: 'Q1', blocks: [] } };
  const events: BolpenEvent[] = [];
  let prev: BolpenEvent | null = null;
  const add = async (type: any, data: any, extra: any = {}) => {
    prev = await makeEvent(prev, genesis, { type, questionId: 'Q1', data, ...extra });
    events.push(prev);
  };
  await add('session_start', o.examId ? { centreExam: o.examId } : {});
  await add('utterance', { transcript: 'hello', source: 'voice', startMs: 0, endMs: 900 }, { utteranceId: 'u1', audioSha256: sha });
  await add('content_append', { text: 'Hello.', heard: 'hello full stop' });
  await add('submit', { answersHash: await sha256Canonical(answers) });
  return {
    bundle: { format: BUNDLE_FORMAT, header, paper: SAMPLE_PAPER, answers, events, finalHash: prev!.hash, audioIndex: [{ utteranceId: 'u1', sha256: sha, durationMs: 900 }] },
    wav,
  };
}

const post = (url: string, body: unknown) => fetch(base + url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

describe('server API', () => {
  it('reports health and a stable centre key', async () => {
    expect(await (await fetch(`${base}/health`)).json()).toEqual({ ok: true });
    const k1 = await (await fetch(`${base}/centre-key`)).json();
    expect(k1.algorithm).toBe('Ed25519');
    expect(k1.publicKeyHex).toMatch(/^[0-9a-f]{64}$/);
    expect(fs.existsSync(path.join(dataDir, 'keys', 'centre-ed25519.pem'))).toBe(true);
  });

  it('signs a valid submission, stores it with audio, and it verifies', async () => {
    const { bundle, wav } = await makeBundle();
    const sha = bundle.audioIndex[0].sha256;
    const res = await post('/submissions', { bundle, audio: { [sha]: bytesToBase64(wav) } });
    expect(res.status).toBe(200);
    const sub = await res.json();
    expect(sub.id).toMatch(/^[0-9a-f]{12}$/);
    expect(sub.finalHash).toBe(bundle.finalHash);

    const stored: Bundle = await (await fetch(`${base}/submissions/${sub.id}`)).json();
    const key = (await (await fetch(`${base}/centre-key`)).json()).publicKeyHex;
    const report = await verifyBundle(stored, key);
    expect(report.ok).toBe(true);
    expect(report.signatureOk).toBe(true);

    const audio = await fetch(`${base}/submissions/${sub.id}/audio/${sha}`);
    expect(audio.status).toBe(200);
    expect(new Uint8Array(await audio.arrayBuffer())).toEqual(wav);

    // Listed for the teacher, and for the student by roll number.
    const all = await (await fetch(`${base}/submissions`)).json();
    expect(all[0]).toMatchObject({ id: sub.id, candidate: 'A', roll: 'R1', paperTitle: SAMPLE_PAPER.title });
    expect(await (await fetch(`${base}/submissions?roll=r1`)).json()).toHaveLength(1);
    expect(await (await fetch(`${base}/submissions?roll=R2`)).json()).toEqual([]);

    // Uploading the same session again returns the same submission.
    const again = await (await post('/submissions', { bundle, audio: {} })).json();
    expect(again.id).toBe(sub.id);

    // Server-side verify of a tampered copy names the event and the change.
    const tampered = structuredClone(stored);
    tampered.events[2].data.text = 'Hellx.';
    const v = await (await post('/verify', { bundle: tampered })).json();
    expect(v.report.ok).toBe(false);
    expect(v.report.chain.firstBrokenSeq).toBe(2);
    expect(v.changes.join(' ')).toContain('Hellx.');
  });

  it("a student's sheets say which exam each was written in; a sample exam's sheet is listed too", async () => {
    for (const examId of ['e-light', undefined]) {
      const { bundle, wav } = await makeBundle({ roll: 'R7', examId });
      expect((await post('/submissions', { bundle, audio: { [bundle.audioIndex[0].sha256]: bytesToBase64(wav) } })).status).toBe(200);
    }
    const mine = await (await fetch(`${base}/submissions?roll=r7`)).json();
    expect(mine).toHaveLength(2);
    expect(mine.map((s: { examId?: string }) => s.examId).sort()).toEqual(['e-light', undefined]);
  });

  it('rejects a broken chain and mismatched audio', async () => {
    const { bundle, wav } = await makeBundle();
    const bad = structuredClone(bundle);
    bad.events[1].data.transcript = 'goodbye';
    expect((await post('/submissions', { bundle: bad, audio: {} })).status).toBe(400);
    const wrongAudio = { [bundle.audioIndex[0].sha256]: bytesToBase64(new Uint8Array([...wav, 9])) };
    expect((await post('/submissions', { bundle, audio: wrongAudio })).status).toBe(400);
    expect((await post('/submissions', { hello: 1 })).status).toBe(400);
  });

  it('turns away records of the wrong shape with a 400, never a crash', async () => {
    const { bundle } = await makeBundle();
    const broken: unknown[] = [
      { ...bundle, events: [] },
      { ...bundle, events: 'x' },
      { ...bundle, events: [null] },
      { ...bundle, header: null },
      { ...bundle, paper: { title: 't' } },
      { ...bundle, answers: [] },
      { ...bundle, finalHash: 5 },
    ];
    for (const b of broken) {
      expect((await post('/submissions', { bundle: b, audio: {} })).status, JSON.stringify(b).slice(0, 60)).toBe(400);
      expect((await post('/verify', { bundle: b })).status).toBe(400);
    }
    // The right shape with a wrong value: not signed, and the verify page says what is wrong.
    const odd = { ...bundle, header: { ...bundle.header, paperHash: { not: 'a hash' } } };
    expect((await post('/submissions', { bundle: odd, audio: {} })).status).toBe(400);
    const verdict = await post('/verify', { bundle: odd });
    expect(verdict.status).toBe(200);
    expect((await verdict.json()).report.ok).toBe(false);
    expect((await post('/submissions', { bundle, audio: { notahash: 'AAAA' } })).status).toBe(400);
    expect((await post('/submissions', { bundle, audio: { [bundle.audioIndex[0].sha256]: 42 } })).status).toBe(400);
    expect((await post('/submissions', { bundle, audio: ['AAAA'] })).status).toBe(400);
  });

  it('404s unknown submissions and bad ids safely', async () => {
    expect((await fetch(`${base}/submissions/doesnotexist`)).status).toBe(404);
    expect((await fetch(`${base}/submissions/..%2F..%2Fetc`)).status).toBe(404);
    expect((await fetch(`${base}/submissions/abcdef123456/audio/zz`)).status).toBe(404);
  });
});
