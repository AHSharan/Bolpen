// Answer sheets waiting to be sent to the centre for signing. A sheet goes into the outbox
// (IndexedDB) the moment it is submitted, and leaves only once the centre's signature is stored
// with it, so a sheet submitted with no internet is never lost. Sending again is always safe:
// the outbox holds one entry per final hash, and the server signs each final hash once.

export interface OutboxEntry {
  finalHash: string;
  sessionId: string;
  queuedAt: number;
}

export interface OutboxStore<E extends OutboxEntry> {
  all(): Promise<E[]>;
  put(e: E): Promise<void>;
  remove(finalHash: string): Promise<void>;
}

// The server, a tunnel or a proxy being unreachable, as opposed to a problem with the sheet.
const GATEWAY = new Set([502, 503, 504, 520, 521, 522, 523, 524, 530]);

/** True when an upload failed for lack of a connection (so it is worth sending again later). */
export function isConnectionError(err: unknown, onLine = typeof navigator === 'undefined' || navigator.onLine !== false): boolean {
  // fetch rejects with a TypeError when no response comes back at all.
  if (err instanceof TypeError) return true;
  const status = Number((err as { status?: unknown } | null)?.status);
  if (GATEWAY.has(status)) return true;
  // Any other failure with no answer from the server, while the browser says it is offline.
  return !status && !onLine;
}

export interface FlushReport<E, R> {
  sent: { entry: E; result: R }[];
  /** Still in the outbox because there is no connection. */
  waiting: E[];
  /** Still in the outbox because the centre refused it (shown, and tried again later). */
  failed: { entry: E; error: unknown }[];
}

/**
 * Sends every waiting sheet, oldest first. One run at a time: a call made while a run is going
 * waits for it and then runs once more, so a sheet added meanwhile is not missed and none is
 * sent twice at the same moment.
 */
export class Outbox<E extends OutboxEntry, R> {
  private running: Promise<FlushReport<E, R>> | null = null;
  private next: Promise<FlushReport<E, R>> | null = null;

  constructor(
    private store: OutboxStore<E>,
    private send: (e: E) => Promise<R>,
    /** Stores the centre's answer with the sheet. The entry is removed only after this. */
    private onSent: (e: E, result: R) => Promise<void>,
    private offline: (err: unknown) => boolean = (err) => isConnectionError(err),
  ) {}

  add(e: E) {
    return this.store.put(e);
  }

  flush(): Promise<FlushReport<E, R>> {
    if (this.running) {
      const again = () => {
        this.next = null;
        return this.flush();
      };
      this.next ??= this.running.then(again, again);
      return this.next;
    }
    this.running = this.run().finally(() => (this.running = null));
    return this.running;
  }

  private async run(): Promise<FlushReport<E, R>> {
    const report: FlushReport<E, R> = { sent: [], waiting: [], failed: [] };
    const entries = (await this.store.all()).sort((a, b) => a.queuedAt - b.queuedAt);
    for (let i = 0; i < entries.length; i++) {
      const entry = entries[i];
      try {
        const result = await this.send(entry);
        await this.onSent(entry, result);
        await this.store.remove(entry.finalHash);
        report.sent.push({ entry, result });
      } catch (error) {
        if (this.offline(error)) {
          // No connection: the rest would fail the same way. They wait for the next try.
          report.waiting.push(...entries.slice(i));
          break;
        }
        report.failed.push({ entry, error });
      }
    }
    return report;
  }
}
