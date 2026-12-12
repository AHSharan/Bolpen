import crypto from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { Answers } from '../shared/answers';
import { Bundle, BUNDLE_FORMAT, signedPayload, verifyBundle } from '../shared/bundle';
import { BolpenEvent, SessionHeader, headerHash, makeEvent } from '../shared/events';
import { sha256Canonical } from '../shared/hash';
import { SAMPLE_PAPER } from '../web/src/paper/sample';
import { otherCharacter, tamperOneCharacter } from '../web/src/trust/tamper';

const { privateKey, publicKey } = crypto.generateKeyPairSync('ed25519');
const centreKey = Buffer.from((publicKey.export({ format: 'jwk' }) as any).x, 'base64url').toString('hex');

/** A signed answer sheet with one spoken sentence, as the Verify page receives it. */
async function signedSheet(text: string): Promise<Bundle> {
  const header: SessionHeader = {
    app: 'bolpen',
    appVersion: '0.1.0',
    sessionId: 'tamper',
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
  const answers: Answers = {
    Q1: { questionId: 'Q1', blocks: [{ kind: 'text', id: 'b1', paragraphs: [{ id: 'p1', sentences: [{ id: 's1', text, utteranceIds: [], uncertain: [], open: false }] }] }] },
  };
  const events: BolpenEvent[] = [];
  const add = async (type: BolpenEvent['type'], questionId: string | null, data: Record<string, unknown>) => {
    events.push(await makeEvent(events[events.length - 1] ?? null, genesis, { type, questionId, data, ts: `2026-11-28T10:00:0${events.length}.000Z`, monoMs: events.length * 1000 }));
  };
  await add('session_start', null, {});
  await add('content_append', 'Q1', { text });
  await add('submit', null, { answersHash: await sha256Canonical(answers) });
  const finalHash = events[events.length - 1].hash;
  const submittedAt = '2026-11-28T11:00:00.000Z';
  const signature = crypto.sign(null, Buffer.from(signedPayload({ submissionId: 'abc123', finalHash, chainHead: genesis, submittedAt })), privateKey).toString('hex');
  return {
    format: BUNDLE_FORMAT,
    header,
    paper: SAMPLE_PAPER,
    answers,
    events,
    finalHash,
    audioIndex: [],
    submission: { id: 'abc123', submittedAt, signature, centreKey, centreName: 'Test Centre' },
  };
}

describe('tamper test', () => {
  // x, X and क used to be "swapped" for themselves, so the copy stayed green.
  it.each([
    ['x', 'x-rays pass through soft tissue.', 'y-rays pass through soft tissue.'],
    ['X', 'X marks the spot.', 'Y marks the spot.'],
    ['क', 'कक्षा में चालीस बच्चे हैं।', 'खक्षा में चालीस बच्चे हैं।'],
    ['e', 'every action has a reaction.', 'avery action has a reaction.'],
    ['a', 'a body at rest stays at rest.', 'e body at rest stays at rest.'],
    ['a digit', '2 forces act on the block.', '2 xorces act on the block.'],
    ['only digits', '3 + 4 = 7', 'क + 4 = 7'],
  ])('a sentence starting with %s shows Tampered', async (_start, text, forged) => {
    const sheet = await signedSheet(text);
    expect((await verifyBundle(sheet, centreKey)).ok).toBe(true);

    const { bundle, description } = tamperOneCharacter(sheet);
    expect(bundle.events[1].data.text).toBe(forged);
    expect((bundle.answers.Q1.blocks[0] as any).paragraphs[0].sentences[0].text).toBe(forged);
    expect(description).toContain('event #1');

    const report = await verifyBundle(bundle, centreKey);
    expect(report.ok).toBe(false);
    // The Verify page names this event in its "Tampered: event #1" heading.
    expect(report.chain.firstBrokenSeq).toBe(1);
    // The original is left as it was.
    expect((await verifyBundle(sheet, centreKey)).ok).toBe(true);
  });

  it('never swaps a character for itself', () => {
    const chars = [...'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789', ...'कखगघअआइपमहॐ', 'é', 'ß', '𝑥', ' '];
    for (const ch of chars) expect(otherCharacter(ch), ch).not.toBe(ch);
  });

  it('swaps a whole character outside the basic plane, not half of it', () => {
    const sheet = { answers: {}, finalHash: '0'.repeat(64), events: [{ seq: 0, type: 'content_append', questionId: 'Q1', data: { text: '𝑥 is unknown' } }] };
    const { bundle } = tamperOneCharacter(sheet as unknown as Bundle);
    expect(bundle.events[0].data.text).toBe('क is unknown');
  });
});
