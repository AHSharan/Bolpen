import { BolpenEvent, SessionHeader, hashEvent, headerHash } from './events';

export interface ChainResult {
  ok: boolean;
  count: number;
  /** seq of the first event that does not match, when ok is false. */
  firstBrokenSeq?: number;
  reason?: string;
}

/** Recomputes every hash and link. Any change to any field of any event is caught. */
export async function verifyChain(header: SessionHeader, events: BolpenEvent[]): Promise<ChainResult> {
  const genesis = await headerHash(header);
  let prevHash = genesis;
  for (let i = 0; i < events.length; i++) {
    const ev = events[i];
    if (ev.seq !== i) return broken(events.length, i, `event #${i} has sequence number ${ev.seq}`);
    if (ev.prevHash !== prevHash) {
      return broken(events.length, i, i === 0 ? 'the first event does not link to the session header' : `event #${i} does not link to event #${i - 1}`);
    }
    const expected = await hashEvent(ev);
    if (expected !== ev.hash) return broken(events.length, i, `event #${i} doesn't match its fingerprint`);
    prevHash = ev.hash;
  }
  return { ok: true, count: events.length };
}

function broken(count: number, seq: number, reason: string): ChainResult {
  return { ok: false, count, firstBrokenSeq: seq, reason };
}
