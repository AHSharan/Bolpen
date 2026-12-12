import express, { Router, type Request } from 'express';

// ElevenLabs speech to text, for a student who chooses it in Settings. The key stays here: the
// browser asks for a single-use token, opens its own connection with it, and the voice never
// passes through this server. With no key the route says so and Settings does not offer it.

const API = 'https://api.elevenlabs.io/v1/single-use-token/realtime_scribe';
export const ELEVEN_MODEL = 'scribe_v2_realtime';
/** Each token opens one session, closed by ElevenLabs after this long (Bolpen then asks for another). */
const SESSION_SECONDS = 600;

export interface SpeechOptions {
  key?: string;
  fetch?: typeof fetch;
  now?: () => number;
  /** Tokens an hour for everyone together, so a public demo cannot run up the account's bill. */
  perHour?: number;
  /** Tokens in ten minutes for one computer. */
  perClient?: number;
}

/** True when this server can offer ElevenLabs. Says nothing else about the key. */
export const hasElevenKey = (key = process.env.ELEVENLABS_API_KEY) => !!key?.trim();

/** Behind a host's proxy every request has the proxy's address: the visitor's is in this header. */
const clientOf = (req: Request) => String(req.headers['x-forwarded-for'] ?? '').split(',')[0].trim() || req.ip || 'unknown';

export function speechRouter(o: SpeechOptions = {}): Router {
  const key = (o.key ?? process.env.ELEVENLABS_API_KEY ?? '').trim();
  const get = o.fetch ?? fetch;
  const now = o.now ?? Date.now;
  const perHour = o.perHour ?? (Number(process.env.ELEVENLABS_TOKENS_PER_HOUR) || 300);
  const perClient = o.perClient ?? 60;
  let all: number[] = [];
  const each = new Map<string, number[]>();

  /** Counts this request, or says no. */
  const allowed = (client: string) => {
    const t = now();
    all = all.filter((x) => t - x < 3_600_000);
    const mine = (each.get(client) ?? []).filter((x) => t - x < 600_000);
    if (all.length >= perHour || mine.length >= perClient) return false;
    all.push(t);
    mine.push(t);
    each.set(client, mine);
    // Computers that have gone quiet are forgotten.
    if (each.size > 2000) for (const [k, v] of each) if (v.every((x) => t - x >= 600_000)) each.delete(k);
    return true;
  };

  const r = express.Router();
  r.post('/eleven/token', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!key) return res.status(404).json({ error: 'ElevenLabs is not set up on this server.' });
    // Only Bolpen's own pages: another site cannot spend this server's tokens through a visitor.
    const from = req.headers['sec-fetch-site'];
    if (from && from !== 'same-origin') return res.status(403).json({ error: 'Not allowed from another site.' });
    if (!allowed(clientOf(req))) return res.status(429).json({ error: 'Too many speech sessions. Try again in a few minutes.' });
    try {
      const reply = await get(`${API}?max_session_duration_seconds=${SESSION_SECONDS}`, { method: 'POST', headers: { 'xi-api-key': key }, signal: AbortSignal.timeout(8000) });
      if (!reply.ok) {
        // The status is enough to tell a wrong key (401) from no credit: the reply itself is not passed on.
        console.warn(`ElevenLabs did not give a speech token (status ${reply.status})`);
        return res.status(502).json({ error: 'ElevenLabs did not answer.' });
      }
      const token = ((await reply.json()) as { token?: unknown }).token;
      if (typeof token !== 'string' || !token) return res.status(502).json({ error: 'ElevenLabs did not answer.' });
      res.json({ token, model: ELEVEN_MODEL });
    } catch {
      console.warn('ElevenLabs could not be reached for a speech token');
      res.status(502).json({ error: 'ElevenLabs could not be reached.' });
    }
  });
  return r;
}
