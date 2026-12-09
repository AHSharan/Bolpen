# Third-party notices

Bolpen bundles these open-source packages. Versions are pinned in `package-lock.json`. Nothing is loaded from a CDN at runtime. The only other site Bolpen contacts is Hugging Face, to download a reading voice when one is needed.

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
| onnxruntime-web (runs the Piper reading voices) | 1.31.1 | MIT | https://onnxruntime.ai |
| @diffusionstudio/piper-wasm (the Piper phonemizer, built to WebAssembly) | 1.0.0 | MIT; contains piper-phonemize (MIT) and espeak-ng with its language data (GPL-3.0-or-later) | https://github.com/diffusion-studio/piper-wasm |

Transitive dependencies of these packages keep their own licences; see `node_modules/*/LICENSE` after `npm ci`.

**espeak-ng.** The phonemizer that turns text into sounds for the Piper voices is espeak-ng, licensed GPL-3.0-or-later. Bolpen serves it unchanged, as its own files (`piper_phonemize-*.wasm` and `piper_phonemize-*.data`), run as a separate program in a background worker. Its source: https://github.com/rhasspy/espeak-ng and https://github.com/rhasspy/piper-phonemize (built as described in the piper-wasm package).

**Reading voices.** The Piper voices are not shipped with Bolpen: a laptop downloads one from Hugging Face (https://huggingface.co/rhasspy/piper-voices) when it is needed. Each voice's dataset and licence is listed in the README, under "Credits: reading voices".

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
