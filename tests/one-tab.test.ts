import { afterEach, describe, expect, it } from 'vitest';
import { isBusy, watchTabs, type TabWatch } from '../web/src/state/one-tab';

// Two Bolpen tabs in one browser: each tells the others over a BroadcastChannel whether it is
// busy (listening, or an exam open). Node has the same BroadcastChannel as the browser.

let open: TabWatch[] = [];
let n = 0;
/** A fresh channel per test, so tests never hear each other. */
const channel = () => `bolpen-tabs-test-${++n}`;
const tab = (name: string, id: string) => {
  const t = watchTabs(name, id)!;
  open.push(t);
  return t;
};

/** Waits for the messages in flight to arrive. */
const settle = () => new Promise((r) => setTimeout(r, 60));
async function until(check: () => boolean) {
  for (let i = 0; i < 100 && !check(); i++) await new Promise((r) => setTimeout(r, 10));
  return check();
}

afterEach(() => {
  for (const t of open) t.leave();
  open = [];
});

describe('one tab per browser', () => {
  it('a tab that is listening or has an exam open is seen by the others; idle tabs are not', async () => {
    const name = channel();
    const exam = tab(name, 'exam');
    const board = tab(name, 'board');
    await settle();
    // The board alone, and a tab with nothing open, never show the notice anywhere.
    expect(exam.othersBusy.value).toBe(false);
    expect(board.othersBusy.value).toBe(false);

    exam.set(true);
    expect(await until(() => board.othersBusy.value)).toBe(true);
    // The busy tab itself is not told about itself: its exam carries on with no notice.
    expect(exam.othersBusy.value).toBe(false);

    exam.set(false);
    expect(await until(() => !board.othersBusy.value)).toBe(true);
  });

  it('a tab opened later hears at once of one already busy', async () => {
    const name = channel();
    const exam = tab(name, 'exam');
    exam.set(true);
    await settle();
    const later = tab(name, 'later');
    expect(await until(() => later.othersBusy.value)).toBe(true);
    expect(exam.othersBusy.value).toBe(false);
  });

  it('two busy tabs both know of the other', async () => {
    const name = channel();
    const one = tab(name, 'one');
    const two = tab(name, 'two');
    one.set(true);
    two.set(true);
    expect(await until(() => one.othersBusy.value && two.othersBusy.value)).toBe(true);
  });

  it('a tab that closes is forgotten, and one back from the back-forward cache says hello again', async () => {
    const name = channel();
    const exam = tab(name, 'exam');
    const home = tab(name, 'home');
    exam.set(true);
    expect(await until(() => home.othersBusy.value)).toBe(true);

    exam.leave();
    expect(await until(() => !home.othersBusy.value)).toBe(true);
    // Gone: a change while away reaches nobody, and nothing breaks.
    exam.set(false);
    exam.set(true);
    await settle();
    expect(home.othersBusy.value).toBe(false);

    exam.rejoin();
    expect(await until(() => home.othersBusy.value)).toBe(true);
  });

  it('one busy tab among several idle ones is enough, and only its own news clears it', async () => {
    const name = channel();
    const a = tab(name, 'a');
    const b = tab(name, 'b');
    const c = tab(name, 'c');
    b.set(true);
    expect(await until(() => a.othersBusy.value && c.othersBusy.value)).toBe(true);
    // Another idle tab leaving changes nothing.
    c.leave();
    await settle();
    expect(a.othersBusy.value).toBe(true);
    b.leave();
    expect(await until(() => !a.othersBusy.value)).toBe(true);
  });

  it('ignores messages that are not from a Bolpen tab, or are its own', async () => {
    const name = channel();
    const t = tab(name, 'me');
    const raw = new BroadcastChannel(name);
    raw.postMessage(null);
    raw.postMessage('hello');
    raw.postMessage({ kind: 'state', busy: true });
    raw.postMessage({ kind: 'shout', from: 'x', busy: true });
    raw.postMessage({ kind: 'state', from: 'me', busy: true });
    await settle();
    expect(t.othersBusy.value).toBe(false);
    raw.postMessage({ kind: 'state', from: 'other', busy: true });
    expect(await until(() => t.othersBusy.value)).toBe(true);
    raw.close();
  });

  it('busy means listening, or an exam open and not handed in', () => {
    expect(isBusy(false, null)).toBe(false);
    expect(isBusy(true, null)).toBe(true);
    expect(isBusy(false, { submitted: false })).toBe(true);
    expect(isBusy(false, { submitted: true })).toBe(false);
    expect(isBusy(true, { submitted: true })).toBe(true);
  });
});
