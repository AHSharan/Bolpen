import { defineConfig, type Plugin } from 'vite';
import preact from '@preact/preset-vite';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * The reading voices' engine (ONNX Runtime's WebAssembly and the espeak-ng phonemizer, about
 * 34 MB). Not saved with the app: a laptop that never uses a Piper voice never downloads it.
 * The page saves it in its own cache with the first voice, and web/sw.js serves it from there.
 */
export const VOICE_ENGINE = /^\/?assets\/(?:ort-wasm|piper_phonemize)[^/]*$/;

/**
 * The files the service worker saves, as site paths: every built file (all hashed JS and CSS
 * chunks, the lazy screens too, index.html, fonts, icons, the manifest), except the voice
 * engine. Older font formats (.woff, .ttf, .eot) are left out when the same font is also built
 * as .woff2: every browser that runs a service worker reads woff2, so those copies would only
 * double the download.
 */
export function precacheList(files: string[]): string[] {
  const names = [...new Set(files.map((f) => f.replace(/\\/g, '/').replace(/^\/+/, '')))];
  // "KaTeX_Main-Regular-B22Nviop.woff2" -> "KaTeX_Main-Regular": the name without its hash.
  const font = (f: string) => f.replace(/\.[a-z0-9]+$/i, '').replace(/-[\w-]{8}$/, '');
  const woff2 = new Set(names.filter((f) => f.endsWith('.woff2')).map(font));
  return names
    .filter((f) => f && f !== 'sw.js' && !f.endsWith('.map') && !VOICE_ENGINE.test(f))
    .filter((f) => !(/\.(woff|ttf|eot)$/i.test(f) && woff2.has(font(f))))
    .map((f) => `/${f}`)
    .sort();
}

/** The worker source with this build's file list and version filled in. */
export function renderWorker(source: string, files: string[], version: string): string {
  const LIST = '/*__PRECACHE__*/ []';
  const VERSION = "/*__VERSION__*/ 'dev'";
  if (!source.includes(LIST) || !source.includes(VERSION)) throw new Error('web/sw.js has lost its build placeholders');
  return source.replace(LIST, () => JSON.stringify(files)).replace(VERSION, () => JSON.stringify(version));
}

function filesIn(dir: string, base = dir): string[] {
  if (!dir || !fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    return e.isDirectory() ? filesIn(full, base) : [path.relative(base, full)];
  });
}

/** Writes dist/web/sw.js: the hand-written worker plus the list of every file this build made. */
export function offlineApp(): Plugin {
  let outDir = '';
  let publicDir = '';
  return {
    name: 'bolpen-offline',
    apply: 'build',
    configResolved(c) {
      outDir = path.resolve(c.root, c.build.outDir);
      publicDir = c.publicDir;
    },
    writeBundle(_options, bundle) {
      const list = precacheList([...Object.keys(bundle), ...filesIn(publicDir)]);
      // The version changes whenever any saved file changes, so laptops pick up a new build.
      const hash = createHash('sha256');
      for (const f of list) {
        const built = path.join(outDir, f);
        hash.update(f).update(fs.readFileSync(fs.existsSync(built) ? built : path.join(publicDir, f)));
      }
      const source = fs.readFileSync(fileURLToPath(new URL('./web/sw.js', import.meta.url)), 'utf8');
      fs.writeFileSync(path.join(outDir, 'sw.js'), renderWorker(source, list, hash.digest('hex').slice(0, 16)));
    },
  };
}

// The web app lives in /web and is built into /dist/web, which the Express server serves.
export default defineConfig({
  root: 'web',
  plugins: [preact(), offlineApp()],
  resolve: {
    alias: { '@shared': fileURLToPath(new URL('./shared', import.meta.url)) },
  },
  build: {
    outDir: '../dist/web',
    emptyOutDir: true,
    chunkSizeWarningLimit: 4000,
  },
  server: {
    port: 5173,
    proxy: { '/api': 'http://localhost:3000' },
  },
});
