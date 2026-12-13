// Colour science for the accessibility checks: WCAG contrast, OKLab differences, hue families,
// and how a colour looks with each kind of colour blindness (Machado, Oliveira and Fernandes
// 2009, full strength). Used by the unit test of the palettes and by the browser checks.

export type RGB = [number, number, number];

const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const gam = (c: number) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);

/** "#0b3870", "#fff" or "rgb(11, 56, 112)" as 0..1 channels. */
export function rgb(colour: string): RGB {
  const c = colour.trim();
  const m = /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/i.exec(c);
  if (m) return [+m[1] / 255, +m[2] / 255, +m[3] / 255];
  let h = c.replace('#', '');
  if (h.length === 3) h = [...h].map((x) => x + x).join('');
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as RGB;
}

const MATRICES = {
  protan: [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998],
  ],
  deutan: [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.01182, 0.04294, 0.968881],
  ],
  tritan: [
    [1.255528, -0.076749, -0.178779],
    [-0.078411, 0.930809, 0.147602],
    [0.004733, 0.691367, 0.3039],
  ],
};
export type Vision = 'normal' | keyof typeof MATRICES;
export const VISIONS: Vision[] = ['normal', 'protan', 'deutan', 'tritan'];

/** The colour as someone with that kind of colour blindness sees it. */
export function seenBy(c: RGB, vision: Vision): RGB {
  if (vision === 'normal') return c;
  const l = c.map(lin);
  return MATRICES[vision].map((r) => gam(Math.min(1, Math.max(0, r[0] * l[0] + r[1] * l[1] + r[2] * l[2])))) as RGB;
}

export function oklab(c: RGB): [number, number, number] {
  const [r, g, b] = c.map(lin);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

/** How far apart two colours look, in OKLab × 100 (about 2 is just noticeable; 8 is plain). */
export function difference(a: RGB, b: RGB, vision: Vision = 'normal'): number {
  const x = oklab(seenBy(a, vision));
  const y = oklab(seenBy(b, vision));
  return 100 * Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
}

const luminance = (c: RGB) => {
  const [r, g, b] = c.map(lin);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export function contrast(a: RGB, b: RGB): number {
  const x = luminance(a);
  const y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

/** The colour's hue family by its OKLCH hue: neutral when it has almost no colour. */
export function family(c: RGB): string {
  const [, a, b] = oklab(c);
  if (Math.hypot(a, b) < 0.035) return 'neutral';
  const h = ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360;
  if (h < 15 || h >= 345) return 'pink';
  if (h < 45) return 'red';
  if (h < 75) return 'orange';
  if (h < 115) return 'yellow';
  if (h < 165) return 'green';
  if (h < 215) return 'teal';
  if (h < 275) return 'blue';
  if (h < 315) return 'violet';
  return 'magenta';
}

/**
 * What stops a set of status colours being told apart without red and green: a family used
 * twice, a green beside a red, or a pair too close for some kind of colour blindness.
 */
export function statusProblems(colours: Record<string, string>, closest = { normal: 10, protan: 8, deutan: 8, tritan: 6 }): string[] {
  const out: string[] = [];
  const names = Object.keys(colours);
  const fam = Object.fromEntries(names.map((n) => [n, family(rgb(colours[n]))]));
  for (let i = 0; i < names.length; i++)
    for (let j = i + 1; j < names.length; j++) {
      const [a, b] = [names[i], names[j]];
      if (fam[a] === fam[b] && fam[a] !== 'neutral') out.push(`${a} and ${b} are both ${fam[a]}`);
      const pair = [fam[a], fam[b]].sort().join('+');
      if (pair === 'green+red' || pair === 'green+pink' || pair === 'green+orange') out.push(`${a} and ${b} are red against green`);
      for (const v of VISIONS) {
        const d = difference(rgb(colours[a]), rgb(colours[b]), v);
        if (d < closest[v]) out.push(`${a} and ${b} look alike with ${v} vision (ΔE ${d.toFixed(1)})`);
      }
    }
  return out;
}
