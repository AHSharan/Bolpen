import { effect, signal, type ReadonlySignal } from '@preact/signals';

// Two Bolpen tabs in one browser get in each other's way: Chrome lets only one tab listen at a
// time, and every tab shares the same localStorage and IndexedDB (one saved exam). Listening
// stops in one tab, the microphone check hangs, and an exam in a hidden tab is slow to unlock.
// So each tab tells the others, over a BroadcastChannel, whether it is busy (listening, or an
// exam open), and a tab that hears of a busy one says so. It only informs: nothing is stopped.

const CHANNEL = 'bolpen-tabs';

/**
 * hello: a tab opened (or came back), with its state; the others answer with theirs.
 * state: a tab's state changed. bye: a tab closed or moved to another page.
 */
type Message = { kind: 'hello' | 'state'; from: string; busy: boolean } | { kind: 'bye'; from: string };

export interface TabWatch {
  /** Another tab in this browser is busy. */
  othersBusy: ReadonlySignal<boolean>;
  /** Tells the other tabs whether this one is busy (only when it changes). */
  set(busy: boolean): void;
  /** This page is going away, or into the back-forward cache: the others forget it. */
  leave(): void;
  /** Back from the back-forward cache: hello again. */
  rejoin(): void;
}

const newTabId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

/** Watches the other tabs on one channel. Null where the browser has no BroadcastChannel. */
export function watchTabs(name = CHANNEL, id = newTabId()): TabWatch | null {
  if (typeof BroadcastChannel === 'undefined') return null;
  const others = new Map<string, boolean>();
  const othersBusy = signal(false);
  let busy = false;
  let channel: BroadcastChannel | null = null;

  const post = (m: Message) => {
    try {
      channel?.postMessage(m);
    } catch {
      /* the channel closed as the page went away */
    }
  };
  const recount = () => {
    othersBusy.value = [...others.values()].some(Boolean);
  };
  const onMessage = (e: MessageEvent) => {
    const m = e.data as Message | null;
    if (!m || typeof m !== 'object' || typeof m.from !== 'string' || m.from === id) return;
    if (m.kind === 'bye') others.delete(m.from);
    else if (m.kind === 'hello' || m.kind === 'state') others.set(m.from, m.busy === true);
    else return;
    if (m.kind === 'hello') post({ kind: 'state', from: id, busy });
    recount();
  };
  const join = () => {
    try {
      channel = new BroadcastChannel(name);
    } catch {
      return false; // a sandboxed page: there are no other tabs to hear
    }
    channel.onmessage = onMessage;
    post({ kind: 'hello', from: id, busy });
    return true;
  };

  if (!join()) return null;
  return {
    othersBusy,
    set(now) {
      if (now === busy) return;
      busy = now;
      post({ kind: 'state', from: id, busy });
    },
    leave() {
      if (!channel) return;
      post({ kind: 'bye', from: id });
      channel.close();
      channel = null;
      // Forget the others: on the way back, those still open answer the hello.
      others.clear();
      recount();
    },
    rejoin() {
      if (!channel) join();
    },
  };
}

/** Busy: listening, or an exam (or notebook) open and not yet handed in. */
export const isBusy = (listening: boolean, open: { submitted: boolean } | null) => listening || (!!open && !open.submitted);

/** Another Bolpen tab in this browser is listening or has an exam open. */
export const otherTabBusy = signal(false);

let started = false;

/**
 * Joins the other tabs, once per page. `busy` is read in an effect, so it may read signals:
 * the other tabs hear each change at once.
 */
export function joinTabs(busy: () => boolean) {
  if (started || typeof window === 'undefined') return;
  started = true;
  const watch = watchTabs();
  if (!watch) return;
  effect(() => watch.set(busy()));
  effect(() => {
    otherTabBusy.value = watch.othersBusy.value;
  });
  window.addEventListener('pagehide', () => watch.leave());
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) watch.rejoin();
  });
}
