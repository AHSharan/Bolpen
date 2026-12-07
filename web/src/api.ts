// Calls to our own server only. No other network access happens from the app
// (apart from the browser's cloud speech service, when that mode is on).
export interface ServerConfig {
  demoMode: boolean;
  centreName: string;
  appVersion: string;
}

export interface CentreKeyInfo {
  algorithm: string;
  publicKeyHex: string;
  fingerprint: string;
  centreName: string;
}

// A dropped connection or a gateway error (a tunnel or proxy reconnecting) is tried again
// twice. Every call is safe to repeat: the server stores a submission once per final hash.
const RETRY_STATUS = new Set([502, 503, 504, 520, 521, 522, 523, 524, 530]);
async function request(url: string, init?: RequestInit, tries = 3): Promise<Response> {
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await fetch(url, init);
      if (!RETRY_STATUS.has(res.status) || attempt >= tries - 1) return res;
    } catch (err) {
      if (attempt >= tries - 1) throw err;
    }
    await new Promise((r) => setTimeout(r, attempt ? 2000 : 800));
  }
}

async function json<T>(res: Response): Promise<T> {
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(body.error || `Request failed (${res.status})`), { body, status: res.status });
  return body as T;
}

export const api = {
  config: () => request('/api/config', undefined, navigator.onLine === false ? 1 : 3).then((r) => json<ServerConfig>(r)),
  centreKey: () => request('/api/centre-key').then((r) => json<CentreKeyInfo>(r)),
  submission: (id: string) => request(`/api/submissions/${encodeURIComponent(id)}`).then((r) => json<any>(r)),
  // With no internet, one try: the centre server may still be on this laptop or network, and if
  // not, the sheet waits in the outbox (trust/outbox.ts) instead of here.
  submit: (body: unknown) =>
    request(
      '/api/submissions',
      { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) },
      navigator.onLine === false ? 1 : 3,
    ).then((r) => json<any>(r)),
  verify: (bundle: unknown) =>
    request('/api/verify', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ bundle }) }).then((r) => json<any>(r)),
  audioUrl: (id: string, sha: string) => `/api/submissions/${encodeURIComponent(id)}/audio/${sha}`,
};
