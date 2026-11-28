import crypto from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { canonicalJSON } from '../shared/canonical';
import { verifyChain } from '../shared/chain';
import { BolpenEvent, SessionHeader, headerHash, makeEvent } from '../shared/events';
import { sha256Canonical, sha256Hex } from '../shared/hash';
import { Bundle, BUNDLE_FORMAT, signedPayload, verifyBundle } from '../shared/bundle';
import { SAMPLE_PAPER } from '../web/src/paper/sample';

describe('canonical JSON', () => {
  it('sorts keys at every level and drops whitespace', () => {
    expect(canonicalJSON({ b: 1, a: { d: [3, { z: 1, y: 2 }], c: 'x' } })).toBe('{"a":{"c":"x","d":[3,{"y":2,"z":1}]},"b":1}');
  });
  it('drops undefined object values and maps undefined array items to null', () => {
    expect(canonicalJSON({ a: undefined, b: [undefined, 1] })).toBe('{"b":[null,1]}');
  });
  it('uses a stable number format', () => {
    expect(canonicalJSON([1.5, -0, 1e21, 0.1 + 0.2, 100])).toBe('[1.5,0,1e+21,0.30000000000000004,100]');
  });
  it('rejects non-finite numbers and circular data', () => {
    expect(() => canonicalJSON({ a: NaN })).toThrow();
    const o: any = {};
    o.self = o;
    expect(() => canonicalJSON(o)).toThrow();
  });
  it('escapes strings exactly like JSON, including Devanagari', () => {
    expect(canonicalJSON({ t: 'प्रकाश "x"\n' })).toBe('{"t":"प्रकाश \\"x\\"\\n"}');
  });
  it('is independent of key insertion order', () => {
    expect(canonicalJSON({ x: 1, y: 2 })).toBe(canonicalJSON({ y: 2, x: 1 }));
  });
});

describe('sha256', () => {
  it('matches the known test vector', async () => {
    expect(await sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });
});

async function sampleSession(n = 6) {
  const header: SessionHeader = {
    app: 'bolpen',
    appVersion: '0.1.0',
    sessionId: 'test',
    paperHash: await sha256Canonical(SAMPLE_PAPER),
    paperTitle: SAMPLE_PAPER.title,
    candidate: { name: 'A', roll: '1' },
    centre: 'Test Centre',
    startedAt: '2026-11-28T10:00:00.000Z',
    durationMin: 60,
    compensatoryMin: 20,
    calibrationHash: null,
  };
  const genesis = await headerHash(header);
  const events: BolpenEvent[] = [];
  let prev: BolpenEvent | null = null;
  for (let i = 0; i < n; i++) {
    prev = await makeEvent(prev, genesis, {
      type: i === 0 ? 'session_start' : 'content_append',
      questionId: 'Q1',
      data: { text: `sentence ${i}`, n: i },
      ts: `2026-11-28T10:00:0${i}.000Z`,
      monoMs: i * 1000,
    });
    events.push(prev);
  }
  return { header, events, genesis };
}

describe('hash chain', () => {
  it('verifies an untouched chain', async () => {
    const { header, events } = await sampleSession();
    expect(await verifyChain(header, events)).toEqual({ ok: true, count: 6 });
  });

  it('links the first event to the session header', async () => {
    const { events, genesis } = await sampleSession();
    expect(events[0].prevHash).toBe(genesis);
  });

  it('detects tampering with any field of any event', async () => {
    const { header, events } = await sampleSession();
    const mutations: Array<(e: any) => void> = [
      (e) => (e.data.text += '!'),
      (e) => (e.data.n += 1),
      (e) => (e.ts = '2027-01-01T00:00:00.000Z'),
      (e) => (e.monoMs += 1),
      (e) => (e.type = 'edit'),
      (e) => (e.questionId = 'Q2'),
      (e) => (e.utteranceId = 'u-x'),
      (e) => (e.audioSha256 = 'ab'),
    ];
    for (let i = 0; i < events.length; i++) {
      for (const m of mutations) {
        const copy = structuredClone(events);
        m(copy[i]);
        const r = await verifyChain(header, copy);
        expect(r.ok).toBe(false);
        expect(r.firstBrokenSeq).toBe(i);
      }
    }
  });

  it('detects a recomputed hash because the next link breaks', async () => {
    const { header, events } = await sampleSession();
    const copy = structuredClone(events);
    copy[2].data.text = 'forged';
    const { hash: _h, ...rest } = copy[2];
    copy[2].hash = await sha256Canonical(rest);
    const r = await verifyChain(header, copy);
    expect(r.ok).toBe(false);
    expect(r.firstBrokenSeq).toBe(3);
  });

  it('detects removed, reordered and header changes', async () => {
    const { header, events } = await sampleSession();
    expect((await verifyChain(header, events.filter((_, i) => i !== 3))).firstBrokenSeq).toBe(3);
    expect((await verifyChain(header, [events[1], events[0], ...events.slice(2)])).firstBrokenSeq).toBe(0);
    expect((await verifyChain({ ...header, centre: 'Other' }, events)).firstBrokenSeq).toBe(0);
  });
});

describe('Ed25519 signatures', () => {
  it('signs with Node crypto and verifies with the shared verifier', async () => {
    const { header, events, genesis } = await sampleSession();
    const answers = { Q1: { questionId: 'Q1', blocks: [] } };
    const last = events[events.length - 1];
    const submit = await makeEvent(last, genesis, { type: 'submit', questionId: null, data: { answersHash: await sha256Canonical(answers) } });
    const all = [...events, submit];
    const { privateKey, publicKey } = crypto.generateKeyPairSync('ed25519');
    const pubHex = Buffer.from((publicKey.export({ format: 'jwk' }) as any).x, 'base64url').toString('hex');
    const submittedAt = '2026-11-28T11:00:00.000Z';
    const payload = signedPayload({ submissionId: 'abc123', finalHash: submit.hash, chainHead: genesis, submittedAt });
    const signature = crypto.sign(null, Buffer.from(payload), privateKey).toString('hex');
    const bundle: Bundle = {
      format: BUNDLE_FORMAT,
      header,
      paper: SAMPLE_PAPER,
      answers,
      events: all,
      finalHash: submit.hash,
      audioIndex: [],
      submission: { id: 'abc123', submittedAt, signature, centreKey: pubHex, centreName: 'Test Centre' },
    };
    const good = await verifyBundle(bundle, pubHex);
    expect(good.ok).toBe(true);
    expect(good.signatureOk).toBe(true);

    const badSig = structuredClone(bundle);
    badSig.submission!.submittedAt = '2026-11-28T12:00:00.000Z';
    expect((await verifyBundle(badSig, pubHex)).signatureOk).toBe(false);

    const otherKey = crypto.generateKeyPairSync('ed25519').publicKey;
    const otherHex = Buffer.from((otherKey.export({ format: 'jwk' }) as any).x, 'base64url').toString('hex');
    const wrongCentre = await verifyBundle(bundle, otherHex);
    expect(wrongCentre.ok).toBe(false);
    expect(wrongCentre.keyMatches).toBe(false);

    const editedAnswers = structuredClone(bundle);
    (editedAnswers.answers as any).Q1.blocks.push({ kind: 'text' });
    const r = await verifyBundle(editedAnswers, pubHex);
    expect(r.ok).toBe(false);
    expect(r.answersOk).toBe(false);
  });
});
