// Scrolling by voice: "scroll down", "scroll up", "go to the top", "go to the bottom".
// Scrolls the page if it is taller than the window, otherwise the biggest scrolling area on
// screen (the answer page in the exam), so the words work on every screen.

import { motionReduced } from '../state/prefs';

export type ScrollWay = 'down' | 'up' | 'top' | 'bottom';

const SLACK = 4;

function scrollsY(el: Element) {
  if (el.scrollHeight <= el.clientHeight + SLACK) return false;
  const o = getComputedStyle(el).overflowY;
  return o === 'auto' || o === 'scroll' || o === 'overlay';
}

/**
 * A panel open on top of the screen (Settings, Help, any dialog): it is what the student is
 * looking at, so it scrolls, not the page hidden behind it. A modal <dialog> sits above
 * everything; otherwise the last open dialog is the one on top.
 */
export function openPanel(): Element | null {
  const shown = (el: Element) => el.getClientRects().length > 0;
  let modal: Element | null = null;
  try {
    modal = document.querySelector('dialog:modal');
  } catch {
    /* an older browser without :modal */
  }
  if (modal && shown(modal)) return modal;
  const open = [...document.querySelectorAll('dialog[open], [role="dialog"][aria-modal="true"], [role="alertdialog"]')].filter(shown);
  return open[open.length - 1] ?? null;
}

/** The largest visible scrolling area inside `root` (the root itself included). */
function largestScroller(root: Element): Element | null {
  let best: Element | null = null;
  let bestArea = 0;
  for (const el of [root, ...root.querySelectorAll('*')]) {
    if (!scrollsY(el)) continue;
    const r = el.getBoundingClientRect();
    const area = Math.max(0, Math.min(r.bottom, innerHeight) - Math.max(r.top, 0)) * Math.max(0, Math.min(r.right, innerWidth) - Math.max(r.left, 0));
    if (area > bestArea) {
      best = el;
      bestArea = area;
    }
  }
  return best;
}

/** The open panel's scrolling area; else the page itself when it scrolls, else the largest visible scrolling area. */
function target(): Element | null {
  const panel = openPanel();
  if (panel) return largestScroller(panel);
  const page = document.scrollingElement;
  if (page && page.scrollHeight > innerHeight + SLACK) return page;
  let best: Element | null = null;
  let bestArea = 0;
  for (const el of document.querySelectorAll('main *')) {
    if (!scrollsY(el)) continue;
    const r = el.getBoundingClientRect();
    const area = Math.max(0, Math.min(r.bottom, innerHeight) - Math.max(r.top, 0)) * Math.max(0, Math.min(r.right, innerWidth) - Math.max(r.left, 0));
    if (area > bestArea) {
      best = el;
      bestArea = area;
    }
  }
  return best;
}

/** Scrolls one screenful (or to the end) and says what happened. */
export function scrollView(way: ScrollWay): string {
  const el = target();
  if (!el) return openPanel() ? 'Everything in this panel is already showing.' : 'Everything on this screen is already showing.';
  const view = el === document.scrollingElement ? innerHeight : el.clientHeight;
  const max = el.scrollHeight - view;
  const at = el.scrollTop;
  if ((way === 'down' || way === 'bottom') && at >= max - SLACK) return 'Already at the bottom.';
  if ((way === 'up' || way === 'top') && at <= SLACK) return 'Already at the top.';
  const step = Math.round(view * 0.8);
  const to = way === 'top' ? 0 : way === 'bottom' ? max : way === 'down' ? Math.min(max, at + step) : Math.max(0, at - step);
  const smooth = !motionReduced();
  el.scrollTo({ top: to, behavior: smooth ? 'smooth' : 'auto' });
  return way === 'top' ? 'At the top.' : way === 'bottom' ? 'At the bottom.' : way === 'down' ? 'Scrolled down.' : 'Scrolled up.';
}

/** What can be said to scroll, in English and Hindi. */
export const SCROLL_PHRASES: Record<ScrollWay, string[]> = {
  down: ['scroll down', 'scroll', 'page down', 'go down', 'move down', 'down', 'scroll down a bit', 'show more', 'neeche', 'neeche jao', 'neeche karo', 'नीचे', 'नीचे जाओ'],
  up: ['scroll up', 'page up', 'go up', 'move up', 'up', 'scroll up a bit', 'upar', 'upar jao', 'upar karo', 'ऊपर', 'ऊपर जाओ'],
  top: ['go to the top', 'scroll to the top', 'top of the page', 'back to the top', 'to the top', 'top', 'sabse upar', 'सबसे ऊपर'],
  bottom: ['go to the bottom', 'scroll to the bottom', 'bottom of the page', 'end of the page', 'to the bottom', 'bottom', 'sabse neeche', 'सबसे नीचे'],
};

