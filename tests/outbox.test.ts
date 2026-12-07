import { describe, expect, it } from 'vitest';
import { isConnectionError, Outbox, OutboxEntry, OutboxStore } from '../web/src/trust/outbox';

// Answer sheets submitted with no internet wait in the outbox and are sent when it is back:
// never lost, never sent twice at once, and each kept until its signature is stored.

type Entry = OutboxEntry & { body: string };

function memoryStore(): OutboxStore<Entry> & { map: Map<string, Entry> } {
  const map = new Map<string, Entry>();
  return {
    map,
    all: async () => [...map.values()],
    put: async (e) => void map.set(e.finalHash, e),
    remove: async (h) => void map.delete(h),
  };
}

const entry = (finalHash: string, queuedAt = 1): Entry => ({ finalHash, sessionId: `S-${finalHash}`, queuedAt, body: finalHash });
const offlineError = () => new TypeError('Failed to fetch');
const refused = () => Object.assign(new Error('The answer record did not verify.'), { status: 400 });

function setup(opts: { online?: () => boolean; refuse?: Set<string>; failStore?: boolean } = {}) {
  const store = memoryStore();
  const sent: string[] = [];
  const signed = new Map<string, string>();
  let inFlight = 0;
  let maxInFlight = 0;
  const outbox = new Outbox<Entry, string>(
    store,
    async (e) => {
      inFlight++;
      maxInFlight = Math.max(maxInFlight, inFlight);
      await new Promise((r) => setTimeout(r, 5));
      inFlight--;
      if (opts.online && !opts.online()) throw offlineError();
      if (opts.refuse?.has(e.finalHash)) throw refused();
      sent.push(e.finalHash);
      return `sig-${e.finalHash}`;
    },
    async (e, sig) => {
      if (opts.failStore) throw new Error('disk full');
      signed.set(e.finalHash, sig);
    },
  );
  return { store, sent, signed, outbox, maxInFlight: () => maxInFlight };
}

describe('outbox', () => {
  it('sends a waiting sheet, stores the signature, then removes it', async () => {
    const t = setup();
    await t.outbox.add(entry('a'));
    const r = await t.outbox.flush();
    expect(r.sent.map((s) => s.result)).toEqual(['sig-a']);
    expect(t.signed.get('a')).toBe('sig-a');
    expect(t.store.map.size).toBe(0);
  });

  it('keeps sheets while offline and sends them, oldest first, when the internet is back', async () => {
    let online = false;
    const t = setup({ online: () => online });
    await t.outbox.add(entry('late', 2));
    await t.outbox.add(entry('early', 1));
    const offline = await t.outbox.flush();
    expect(offline.waiting.map((e) => e.finalHash)).toEqual(['early', 'late']);
    expect(t.store.map.size).toBe(2);
    online = true;
    const back = await t.outbox.flush();
    expect(t.sent).toEqual(['early', 'late']);
    expect(back.waiting).toEqual([]);
    expect(t.store.map.size).toBe(0);
  });

  it('never queues or sends the same sheet twice', async () => {
    const t = setup();
    await t.outbox.add(entry('a'));
    await t.outbox.add(entry('a'));
    // The online event, the page loading and the sheet screen all asking at once.
    await Promise.all([t.outbox.flush(), t.outbox.flush(), t.outbox.flush()]);
    expect(t.sent).toEqual(['a']);
    expect(t.maxInFlight()).toBe(1);
  });

  it('a sheet added during a send is picked up by the next run', async () => {
    const t = setup();
    await t.outbox.add(entry('a'));
    const first = t.outbox.flush();
    await t.outbox.add(entry('b', 2));
    const second = t.outbox.flush();
    await Promise.all([first, second]);
    expect(t.sent).toEqual(['a', 'b']);
  });

  it('a sheet the centre refuses is reported and kept; the others are still sent', async () => {
    const t = setup({ refuse: new Set(['bad']) });
    await t.outbox.add(entry('bad', 1));
    await t.outbox.add(entry('good', 2));
    const r = await t.outbox.flush();
    expect(r.failed.map((f) => f.entry.finalHash)).toEqual(['bad']);
    expect(t.sent).toEqual(['good']);
    expect([...t.store.map.keys()]).toEqual(['bad']);
  });

  it('a sheet stays in the outbox if its signature could not be stored', async () => {
    const t = setup({ failStore: true });
    await t.outbox.add(entry('a'));
    const r = await t.outbox.flush();
    expect(r.failed).toHaveLength(1);
    expect(t.store.map.has('a')).toBe(true);
  });
});

describe('connection errors', () => {
  it('tells a missing connection from a refused sheet', () => {
    expect(isConnectionError(new TypeError('Failed to fetch'), true)).toBe(true);
    expect(isConnectionError(Object.assign(new Error('Bad gateway'), { status: 502 }), true)).toBe(true);
    expect(isConnectionError(refused(), true)).toBe(false);
    // No internet, but the centre server answered (it runs on this laptop): its answer counts.
    expect(isConnectionError(refused(), false)).toBe(false);
    expect(isConnectionError(new DOMException('The operation was aborted.', 'AbortError'), false)).toBe(true);
    expect(isConnectionError(new DOMException('The operation was aborted.', 'AbortError'), true)).toBe(false);
  });
});
