import express from 'express';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { hasElevenKey, speechRouter, type SpeechOptions } from '../server/speech';

// The server's part of ElevenLabs speech: it swaps its key for a single-use token, and the key
// never appears in anything sent to the browser or printed.

const KEY = 'sk-test-never-shown';
const closers: (() => void)[] = [];
afterEach(() => {
  while (closers.length) closers.pop()!();
  vi.restoreAllMocks();
});

async function server(o: SpeechOptions) {
  const app = express();
  app.use('/speech', speechRouter(o));
  const s = app.listen(0);
  await new Promise((r) => s.once('listening', r));
  closers.push(() => s.close());
  const url = `http://127.0.0.1:${(s.address() as AddressInfo).port}/speech/eleven/token`;
  return (headers: Record<string, string> = {}) => fetch(url, { method: 'POST', headers });
}
const gives = (body: unknown, status = 200) => vi.fn(async (..._a: Parameters<typeof fetch>) => new Response(JSON.stringify(body), { status }));

describe('the ElevenLabs token route', () => {
  it('asks with the key in the header, and gives the browser only the token', async () => {
    const api = gives({ token: 'sutkn_1' });
    const ask = await server({ key: KEY, fetch: api });
    const res = await ask();
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    const text = await res.text();
    expect(JSON.parse(text)).toEqual({ token: 'sutkn_1', model: 'scribe_v2_realtime' });
    expect(text).not.toContain(KEY);
    const [url, init] = api.mock.calls[0];
    expect(String(url)).toContain('/v1/single-use-token/realtime_scribe');
    expect(String(url)).not.toContain(KEY);
    expect((init!.headers as Record<string, string>)['xi-api-key']).toBe(KEY);
  });

  it('with no key there is nothing to offer', async () => {
    const api = gives({});
    expect((await (await server({ key: '', fetch: api }))()).status).toBe(404);
    expect(api).not.toHaveBeenCalled();
    expect(hasElevenKey('')).toBe(false);
    expect(hasElevenKey('  ')).toBe(false);
    expect(hasElevenKey(KEY)).toBe(true);
  });

  it('a refusal or a failure is a plain error, without the key or the reply', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const refused = await (await server({ key: KEY, fetch: gives({ detail: `bad key ${KEY}` }, 401) }))();
    expect(refused.status).toBe(502);
    expect(await refused.text()).not.toContain(KEY);
    const down = await (await server({ key: KEY, fetch: vi.fn(async () => Promise.reject(new Error(`no route ${KEY}`))) as never }))();
    expect(down.status).toBe(502);
    expect(await down.text()).not.toContain(KEY);
    expect(JSON.stringify(warn.mock.calls)).not.toContain(KEY);
  });

  it('another site cannot use it', async () => {
    const api = gives({ token: 't' });
    const ask = await server({ key: KEY, fetch: api });
    expect((await ask({ 'Sec-Fetch-Site': 'cross-site' })).status).toBe(403);
    expect((await ask({ 'Sec-Fetch-Site': 'same-origin' })).status).toBe(200);
  });

  it('one computer, and everyone together, get only so many', async () => {
    let t = 0;
    const ask = await server({ key: KEY, fetch: gives({ token: 't' }), now: () => t, perClient: 2, perHour: 3 });
    const a = { 'X-Forwarded-For': '10.0.0.1' };
    expect((await ask(a)).status).toBe(200);
    expect((await ask(a)).status).toBe(200);
    expect((await ask(a)).status).toBe(429);
    expect((await ask({ 'X-Forwarded-For': '10.0.0.2' })).status).toBe(200);
    expect((await ask({ 'X-Forwarded-For': '10.0.0.3' })).status).toBe(429);
    t = 3_700_000;
    expect((await ask(a)).status).toBe(200);
  });
});
