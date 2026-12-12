import type { Bundle } from '@shared/bundle';

/**
 * Demo "Tamper test": changes ONE character of the answer, the way a forger would
 * (in the answer text and in the logged event), so verification must turn red.
 */
export function tamperOneCharacter(original: Bundle): { bundle: Bundle; description: string } {
  const b: Bundle = structuredClone(original);
  const visible = JSON.stringify(b.answers);
  const candidates = [...b.events].reverse().filter((e) => e.type === 'content_append' && typeof e.data.text === 'string' && (e.data.text as string).length > 1);
  // Prefer text that is still visible in the answer, so the forgery looks convincing.
  const ev = candidates.find((e) => visible.includes(JSON.stringify(e.data.text).slice(1, -1))) ?? candidates[0];
  if (!ev) {
    b.finalHash = b.finalHash.replace(/^./, (c) => (c === '0' ? '1' : '0'));
    return { bundle: b, description: 'changed one character of the final fingerprint' };
  }
  const before = ev.data.text as string;
  const i = Math.max(0, before.search(/\p{L}/u));
  // The whole character, so one outside the basic plane is not cut in half.
  const ch = String.fromCodePoint(before.codePointAt(i)!);
  const swap = otherCharacter(ch);
  const after = before.slice(0, i) + swap + before.slice(i + ch.length);
  ev.data.text = after;
  // Also change the visible answer so the forgery "looks" consistent.
  for (const a of Object.values(b.answers)) {
    for (const block of a.blocks) {
      if (block.kind !== 'text') continue;
      for (const p of block.paragraphs) for (const s of p.sentences) if (s.text.includes(before)) s.text = s.text.replace(before, after);
    }
  }
  return { bundle: b, description: `changed "${ch}" to "${swap}" in event #${ev.seq}: "${before}" → "${after}"` };
}

/** A similar-looking character that is never the same one: swapping "x" for "x" would leave the sheet untouched and Verify green. */
export function otherCharacter(ch: string): string {
  if (ch === 'e') return 'a';
  if (ch === 'a') return 'e';
  if (ch === 'E') return 'A';
  if (/^[A-Z]$/.test(ch)) return ch === 'X' ? 'Y' : 'X';
  if (/^[a-z]$/.test(ch)) return ch === 'x' ? 'y' : 'x';
  return ch === 'क' ? 'ख' : 'क';
}
