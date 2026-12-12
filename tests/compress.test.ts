import express from 'express';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { compressAssets } from '../server/compress';

// The built app's scripts and styles go out compressed, for browsers that ask; nothing else changes.

describe('compressed scripts and styles', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bolpen-web-'));
  const js = `export const words = ${JSON.stringify('the sky is blue '.repeat(2000))};\n`;
  let base = '';
  let close = () => {};
  beforeAll(async () => {
    fs.mkdirSync(path.join(dir, 'assets'));
    fs.writeFileSync(path.join(dir, 'assets', 'index-abc.js'), js);
    fs.writeFileSync(path.join(dir, 'assets', 'font-abc.woff2'), Buffer.from([1, 2, 3]));
    fs.writeFileSync(path.join(dir, 'secret.js'), 'nope');
    const app = express();
    app.use(compressAssets(dir));
    app.use(express.static(dir));
    const server = app.listen(0);
    await new Promise((r) => server.once('listening', r));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    close = () => server.close();
  });
  afterAll(() => {
    close();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  // Raw bytes, so the test sees exactly what went over the wire.
  const get = (p: string, accept: string) =>
    new Promise<{ status: number; headers: Record<string, string | string[] | undefined>; body: Buffer }>((resolve, reject) => {
      const u = new URL(base + p);
      const req = http.get({ host: u.hostname, port: u.port, path: u.pathname, headers: { 'accept-encoding': accept } }, (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => resolve({ status: res.statusCode ?? 0, headers: res.headers, body: Buffer.concat(chunks) }));
      });
      req.on('error', reject);
    });

  it('sends brotli or gzip when asked, much smaller, and the same script once unpacked', async () => {
    const br = await get('/assets/index-abc.js', 'gzip, deflate, br');
    expect(br.headers['content-encoding']).toBe('br');
    expect(br.headers['vary']).toBe('Accept-Encoding');
    expect(br.headers['content-type']).toContain('javascript');
    expect(br.body.length).toBeLessThan(js.length / 10);
    expect(zlib.brotliDecompressSync(br.body).toString()).toBe(js);
    const gz = await get('/assets/index-abc.js', 'gzip');
    expect(gz.headers['content-encoding']).toBe('gzip');
    expect(zlib.gunzipSync(gz.body).toString()).toBe(js);
  });

  it('leaves everything else as it is', async () => {
    const plain = await get('/assets/index-abc.js', 'identity');
    expect(plain.headers['content-encoding']).toBeUndefined();
    expect(plain.body.toString()).toBe(js);
    expect((await get('/assets/font-abc.woff2', 'br')).headers['content-encoding']).toBeUndefined();
    expect((await get('/assets/..%2Fsecret.js', 'br')).headers['content-encoding']).toBeUndefined();
    expect((await get('/assets/missing.js', 'br')).status).toBe(404);
  });
});
