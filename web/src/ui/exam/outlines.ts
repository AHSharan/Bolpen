// Blank outlines a question may provide for labelling (never answer diagrams).
// Drawn by hand as simple SVG paths, shown faintly under the grid.
const heart = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><g fill="none" stroke="#6b6b75" stroke-width="3" stroke-linejoin="round">
<path d="M100 178 C 40 140, 18 100, 30 66 C 40 38, 72 30, 92 52 C 98 58, 100 64, 100 70 C 100 64, 104 56, 110 50 C 130 30, 164 40, 172 70 C 182 104, 158 142, 100 178 Z"/>
<path d="M86 52 C 84 34, 86 22, 94 12 M104 50 C 108 30, 118 20, 132 16 M118 56 C 132 46, 146 44, 160 48"/>
<path d="M100 72 L 100 160"/></g></svg>`;

const leaf = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><g fill="none" stroke="#6b6b75" stroke-width="3">
<path d="M100 186 L100 150 M100 150 C 30 130, 20 60, 100 14 C 180 60, 170 130, 100 150 Z"/><path d="M100 150 L100 30"/></g></svg>`;

const toUrl = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

export const OUTLINES: Record<string, string> = { heart: toUrl(heart), leaf: toUrl(leaf) };
