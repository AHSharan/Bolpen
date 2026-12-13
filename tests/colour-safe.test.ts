import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { contrast, family, rgb, statusProblems } from './colour-math';

// With "Colour-blind-safe colours" on, every status (the exam's palette, the review page, the
// live board, Results and the stamps) is drawn from four tokens, --green (good), --red (a
// problem), --amber (a warning) and --mark (marked for review), beside the teal accent. Here the
// tokens are read from the stylesheets, theme by theme, and must be told apart without red
// against green, by anyone, and keep their contrast on every paper.

const styles = readFileSync('web/src/ui/styles.css', 'utf8');
const booklet = readFileSync('web/src/ui/theme-booklet.css', 'utf8');

/** The custom properties set in the first rule with exactly this selector. */
function tokens(css: string, selector: string): Record<string, string> {
  const at = css.indexOf(`${selector} {`);
  if (at < 0) throw new Error(`no rule ${selector}`);
  const body = css.slice(at, css.indexOf('}', at));
  return Object.fromEntries([...body.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
}
/** Every surface a status can sit on in a theme: the paper colours, the desk and the tints. */
function surfaces(css: string, selectors: string[]): string[] {
  return selectors.flatMap((s) => {
    const t = tokens(css, s);
    return [t['--surface'], t['--bg'], t['--surface-2']].filter((v): v is string => !!v && v.startsWith('#'));
  });
}

const PAPERS = ['cream', 'white', 'peach', 'yellow', 'blue'];
const THEMES = {
  light: {
    base: { ...tokens(booklet, ':root'), ...tokens(styles, ":root[data-colours='safe']") },
    papers: [
      ...surfaces(booklet, [':root']),
      ...surfaces(
        booklet,
        PAPERS.map((p) => `:root[data-paper='${p}']`),
      ),
    ],
    least: 4.5,
  },
  dark: {
    base: { ...tokens(booklet, ":root[data-theme='dark']"), ...tokens(styles, ":root[data-colours='safe'][data-theme='dark']") },
    papers: surfaces(booklet, [":root[data-theme='dark']"]),
    least: 4.5,
  },
  contrast: {
    base: { ...tokens(styles, ":root[data-theme='contrast']"), ...tokens(styles, ":root[data-colours='safe'][data-theme='contrast']") },
    papers: [
      ...surfaces(styles, [":root[data-theme='contrast']"]),
      ...surfaces(
        styles,
        PAPERS.map((p) => `:root[data-theme='contrast'][data-paper='${p}']`),
      ),
    ],
    least: 7,
  },
};

describe('colour-blind-safe colours', () => {
  for (const [theme, t] of Object.entries(THEMES)) {
    const status = { good: t.base['--green'], problem: t.base['--red'], warning: t.base['--amber'], marked: t.base['--mark'], accent: t.base['--accent'] };

    it(`${theme}: every status has its own hue family, none is green, and each pair stays apart for every kind of colour vision`, () => {
      expect(Object.values(status).every((v) => /^#[0-9a-f]{6}$/i.test(v))).toBe(true);
      expect(statusProblems(status)).toEqual([]);
      expect(Object.values(status).map((v) => family(rgb(v)))).not.toContain('green');
    });

    it(`${theme}: each status keeps its contrast on every paper, and on its own tint`, () => {
      expect(t.papers.length).toBeGreaterThan(0);
      for (const [name, colour] of Object.entries(status))
        for (const paper of t.papers) expect(contrast(rgb(colour), rgb(paper)), `${name} ${colour} on ${paper}`).toBeGreaterThanOrEqual(t.least);
      for (const [colour, tint] of [
        ['--green', '--green-tint'],
        ['--red', '--red-tint'],
        ['--amber', '--amber-tint'],
      ])
        expect(contrast(rgb(t.base[colour]), rgb(t.base[tint])), `${colour} on ${tint}`).toBeGreaterThanOrEqual(t.least === 7 ? 7 : 4.5);
    });
  }

  it('the usual colours are the ones that fail: green against red is what the setting is for', () => {
    const usual = tokens(booklet, ':root');
    expect(statusProblems({ good: usual['--green'], problem: usual['--red'] }).join(' ')).toMatch(/deutan/);
  });
});
