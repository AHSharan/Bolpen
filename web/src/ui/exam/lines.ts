// The answer is written on ruled lines (theme-booklet.css). Text paragraphs are whole lines tall,
// but maths and diagrams are not, so each one is padded down to the next rule: the text after it
// then sits on the lines again, at any line spacing and text size.

/** Space to add under a block whose bottom edge is at `bottom` px, for lines `lh` px apart. */
export function lineGap(bottom: number, lh: number): number {
  if (!(lh > 0)) return 0;
  const over = bottom % lh;
  // Within half a pixel of a rule counts as on it (sub-pixel layout).
  if (over < 0.5 || lh - over < 0.5) return 0;
  return lh - over;
}

/**
 * Pads every block in the ruled answer that is not text (maths, a diagram, the maths preview)
 * down to the next rule, then one blank line, the same gap as between two paragraphs.
 */
export function snapToLines(body: HTMLElement) {
  const style = getComputedStyle(body);
  const blocks = ([...body.children] as HTMLElement[]).filter((k) => k.tagName !== 'P' && !k.classList.contains('ans-text'));
  const ruled = style.getPropertyValue('--ruled').trim() === '1';
  const lh = parseFloat(style.lineHeight);
  for (const k of blocks) {
    // Not ruled here (high contrast, another look): no padding.
    if (!ruled || !(lh > 0)) {
      k.style.removeProperty('margin-bottom');
      continue;
    }
    k.style.marginBottom = '0px';
    k.style.marginBottom = `${lineGap(k.offsetTop + k.offsetHeight, lh) + lh}px`;
  }
}
