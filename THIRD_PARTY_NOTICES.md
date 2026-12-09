# Third-party notices

Bolpen bundles these open-source packages. Versions are pinned in `package-lock.json`. Nothing is loaded from a CDN at runtime.

## Shipped in the app or server

| Package | Version | Licence | URL |
|---|---|---|---|
| express | 5.3.0 | MIT | https://expressjs.com/ |
| @noble/ed25519 | 3.2.0 | MIT | https://paulmillr.com/noble/ |
| preact | 11.2.0 | MIT | https://preactjs.com |
| @preact/signals | 2.11.4 | MIT | https://preactjs.com |
| katex (including its fonts) | 0.19.1 | MIT | https://katex.org |
| mathjs | 15.3.0 | Apache-2.0 | https://mathjs.org |
| jsxgraph | 1.14.3 | MIT OR LGPL-3.0-or-later (used under MIT) | https://jsxgraph.org |
| mermaid | 12.4.0 | MIT | https://github.com/mermaid-js/mermaid |
| qrcode | 1.5.4 | MIT | https://github.com/soldair/node-qrcode |
| idb | 8.0.4 | ISC | https://github.com/jakearchibald/idb |
| @fontsource/noto-sans | 5.3.0 | OFL-1.1 | https://fontsource.org/fonts/noto-sans |
| @fontsource/noto-sans-devanagari | 5.3.0 | OFL-1.1 | https://fontsource.org/fonts/noto-sans-devanagari |
| @fontsource/noto-serif | 5.3.0 | OFL-1.1 | https://fontsource.org/fonts/noto-serif |
| @fontsource/atkinson-hyperlegible (Atkinson Hyperlegible, Braille Institute of America) | 5.3.1 | OFL-1.1 | https://fontsource.org/fonts/atkinson-hyperlegible |

Transitive dependencies of these packages keep their own licences; see `node_modules/*/LICENSE` after `npm ci`.

## Build and test tools (not shipped)

| Package | Version | Licence | URL |
|---|---|---|---|
| peggy (generates the maths parser at build time) | 5.1.1 | MIT | https://peggyjs.org/ |
| vite | 8.4.0 | MIT | https://vite.dev |
| @preact/preset-vite | 2.10.6 | MIT | https://github.com/preactjs/preset-vite |
| esbuild | 0.28.2 | MIT | https://github.com/evanw/esbuild |
| typescript | 6.0.3 | Apache-2.0 | https://www.typescriptlang.org/ |
| vitest | 5.1.2 | MIT | https://vitest.dev |
| @playwright/test | 1.65.1 | Apache-2.0 | https://playwright.dev |
| eslint, @eslint/js, typescript-eslint | 10.16.0, 10.0.1, 8.74.0 | MIT | https://eslint.org |
| prettier | 3.10.1 | MIT | https://prettier.io |

tldraw is deliberately not used (its licence needs a key for production).

## Services used at runtime

- The browser's own speech recognition (in Chrome, a Google cloud service by default; on-device where available) and speech synthesis. Bolpen calls no other external service.
