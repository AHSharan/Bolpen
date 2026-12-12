import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';
import { offlineApp, precacheList, renderWorker } from '../vite.config';

// The service worker's list of files to save, made by a small plugin in vite.config.ts.

describe('precache list', () => {
  it('keeps every built file as a site path, sorted, lazy chunks included', () => {
    const list = precacheList([
      'index.html',
      'assets/index-AbCd1234.js',
      'assets/Exam-Zz9_x-12.js',
      'assets/index-Qq11Ww22.css',
      'icon.svg',
      'manifest.webmanifest',
    ]);
    expect(list).toEqual([
      '/assets/Exam-Zz9_x-12.js',
      '/assets/index-AbCd1234.js',
      '/assets/index-Qq11Ww22.css',
      '/icon.svg',
      '/index.html',
      '/manifest.webmanifest',
    ]);
  });

  it('leaves out the worker itself, source maps and duplicates; accepts Windows separators', () => {
    const list = precacheList(['sw.js', 'assets/index-AbCd1234.js.map', 'assets\\index-AbCd1234.js', 'assets/index-AbCd1234.js', '/index.html']);
    expect(list).toEqual(['/assets/index-AbCd1234.js', '/index.html']);
  });

  it('drops older font formats only when the same font is built as woff2', () => {
    const list = precacheList([
      'assets/KaTeX_Main-Regular-B22Nviop.woff2',
      'assets/KaTeX_Main-Regular-C8a-Bc_d.woff',
      'assets/KaTeX_Main-Regular-Dq_IR9rO.ttf',
      // Its woff2 was small enough to be inlined into the CSS: the other formats stay.
      'assets/KaTeX_Size3-Regular-CTq5MqoE.woff',
      'assets/noto-sans-devanagari-400-normal-Xy12Ab34.woff2',
      'assets/noto-sans-devanagari-400-normal-Pq9-Rs8t.woff',
    ]);
    expect(list).toEqual([
      '/assets/KaTeX_Main-Regular-B22Nviop.woff2',
      '/assets/KaTeX_Size3-Regular-CTq5MqoE.woff',
      '/assets/noto-sans-devanagari-400-normal-Xy12Ab34.woff2',
    ]);
  });
});

describe('worker source', () => {
  const source = fs.readFileSync(fileURLToPath(new URL('../web/sw.js', import.meta.url)), 'utf8');

  it('fills in the list and the version', () => {
    const out = renderWorker(source, ['/index.html', '/assets/a-12345678.js'], 'v1');
    expect(out).toContain('const PRECACHE = ["/index.html","/assets/a-12345678.js"];');
    expect(out).toContain('const VERSION = "v1";');
    expect(out).not.toContain('__PRECACHE__');
  });

  it('never caches the API and falls back to the saved index.html', () => {
    expect(source).toContain("url.pathname.startsWith('/api/')");
    expect(source).toContain("req.mode === 'navigate'");
    expect(source).toContain("const INDEX = '/index.html'");
  });

  it('refuses a worker that lost its placeholders', () => {
    expect(() => renderWorker('const PRECACHE = [];', [], 'x')).toThrow(/placeholders/);
  });
});

describe('offline plugin', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bolpen-sw-'));
  afterAll(() => fs.rmSync(root, { recursive: true, force: true }));

  function build(files: Record<string, string>, publicFiles: Record<string, string>) {
    const outDir = path.join(root, 'dist');
    const publicDir = path.join(root, 'public');
    for (const [dir, set] of [
      [outDir, { ...files, ...publicFiles }],
      [publicDir, publicFiles],
    ] as const) {
      for (const [name, body] of Object.entries(set)) {
        fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
        fs.writeFileSync(path.join(dir, name), body);
      }
    }
    const plugin = offlineApp() as any;
    plugin.configResolved({ root, build: { outDir: 'dist' }, publicDir });
    plugin.writeBundle({}, Object.fromEntries(Object.keys(files).map((f) => [f, {}])));
    const sw = fs.readFileSync(path.join(outDir, 'sw.js'), 'utf8');
    return {
      list: JSON.parse(sw.match(/const PRECACHE = (\[.*?\]);/)![1]) as string[],
      version: sw.match(/const VERSION = "(\w+)";/)![1],
    };
  }

  it('writes sw.js listing the bundle and the public folder', () => {
    const { list, version } = build({ 'index.html': '<html>', 'assets/index-AbCd1234.js': 'a', 'assets/Sheet-Ef567890.js': 'lazy' }, { 'icon.svg': '<svg/>' });
    expect(list).toEqual(['/assets/Sheet-Ef567890.js', '/assets/index-AbCd1234.js', '/icon.svg', '/index.html']);
    expect(version).toMatch(/^[0-9a-f]{16}$/);
  });

  it('changes the version when any saved file changes', () => {
    const a = build({ 'index.html': '<html>', 'assets/index-AbCd1234.js': 'a' }, { 'icon.svg': '<svg/>' });
    const b = build({ 'index.html': '<html>', 'assets/index-AbCd1234.js': 'a' }, { 'icon.svg': '<svg id="new"/>' });
    expect(a.version).not.toBe(b.version);
  });
});

describe('service worker behaviour', () => {
  // The rendered worker, run against a fake browser: a cache store, and a network that can be
  // switched off.
  const ORIGIN = 'http://localhost:3000';
  const source = renderWorker(
    fs.readFileSync(fileURLToPath(new URL('../web/sw.js', import.meta.url)), 'utf8'),
    ['/index.html', '/assets/index-AbCd1234.js', '/icon.svg'],
    'v1',
  );

  function boot() {
    const net = { online: true, calls: [] as string[] };
    const stores = new Map<string, Map<string, Response>>();
    const handlers: Record<string, (e: any) => void> = {};
    const pathOf = (r: any) => new URL(typeof r === 'string' ? r : r.url, ORIGIN).pathname;
    const caches = {
      async open(name: string) {
        if (!stores.has(name)) stores.set(name, new Map());
        const m = stores.get(name)!;
        return {
          async addAll(reqs: any[]) {
            for (const r of reqs) m.set(pathOf(r), await fetch(r));
          },
          async match(r: any) {
            return m.get(pathOf(r))?.clone();
          },
          async put(r: any, res: Response) {
            m.set(pathOf(r), res);
          },
        };
      },
      keys: async () => [...stores.keys()],
      delete: async (k: string) => stores.delete(k),
    };
    async function fetch(r: any) {
      const p = pathOf(r);
      net.calls.push(p);
      if (!net.online) throw new TypeError('Failed to fetch');
      return new Response(`body of ${p}`, { status: 200 });
    }
    class FakeRequest {
      url: string;
      constructor(url: string) {
        this.url = new URL(url, ORIGIN).href;
      }
    }
    const self = {
      location: { origin: ORIGIN },
      addEventListener: (type: string, fn: (e: any) => void) => (handlers[type] = fn),
      skipWaiting: async () => {},
      clients: { claim: async () => {} },
    };
    new Function('self', 'caches', 'fetch', 'Request', source)(self, caches, fetch, FakeRequest);

    async function install() {
      let done: Promise<unknown> = Promise.resolve();
      handlers.install({ waitUntil: (p: Promise<unknown>) => (done = p) });
      await done;
    }
    /** The response text, or null when the worker leaves the request to the browser. */
    async function request(url: string, init: { method?: string; mode?: string } = {}) {
      let res: Promise<Response> | null = null;
      handlers.fetch({
        request: { url: new URL(url, ORIGIN).href, method: init.method ?? 'GET', mode: init.mode ?? 'cors' },
        respondWith: (p: Promise<Response>) => (res = p),
      });
      return res ? (await (res as Promise<Response>)).text() : null;
    }
    return { net, stores, install, request };
  }

  it('saves every listed file when installed', async () => {
    const w = boot();
    await w.install();
    expect([...w.stores.get('bolpen-v1')!.keys()].sort()).toEqual(['/assets/index-AbCd1234.js', '/icon.svg', '/index.html']);
  });

  it('opens any screen from the saved index.html when offline', async () => {
    const w = boot();
    await w.install();
    w.net.online = false;
    expect(await w.request('/exam', { mode: 'navigate' })).toBe('body of /index.html');
    expect(await w.request('/sheet/abc123', { mode: 'navigate' })).toBe('body of /index.html');
  });

  it('asks the server first for screens when online', async () => {
    const w = boot();
    await w.install();
    expect(await w.request('/start', { mode: 'navigate' })).toBe('body of /start');
  });

  it('serves built files from the cache without the network', async () => {
    const w = boot();
    await w.install();
    w.net.calls.length = 0;
    w.net.online = false;
    expect(await w.request('/assets/index-AbCd1234.js')).toBe('body of /assets/index-AbCd1234.js');
    expect(w.net.calls).toEqual([]);
  });

  it('never touches the API or other sites', async () => {
    const w = boot();
    await w.install();
    expect(await w.request('/api/config')).toBeNull();
    expect(await w.request('/api/submissions', { method: 'POST' })).toBeNull();
    expect(await w.request('/api/submissions/abc', { mode: 'navigate' })).toBeNull();
    expect(await w.request('https://example.org/x.js')).toBeNull();
    expect([...w.stores.get('bolpen-v1')!.keys()].some((k) => k.startsWith('/api'))).toBe(false);
  });
});

describe('what search engines are told', () => {
  it('robots.txt is two lines and lets them read every page', () => {
    expect(fs.readFileSync(fileURLToPath(new URL('../web/public/robots.txt', import.meta.url)), 'utf8')).toBe('User-agent: *\nAllow: /\n');
  });
});
