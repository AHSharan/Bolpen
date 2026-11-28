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

async function json<T>(res: Response): Promise<T> {
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(body.error || `Request failed (${res.status})`), { body });
  return body as T;
}

export const api = {
  config: () => fetch('/api/config').then((r) => json<ServerConfig>(r)),
  centreKey: () => fetch('/api/centre-key').then((r) => json<CentreKeyInfo>(r)),
  submission: (id: string) => fetch(`/api/submissions/${encodeURIComponent(id)}`).then((r) => json<any>(r)),
  submit: (body: unknown) =>
    fetch('/api/submissions', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then((r) => json<any>(r)),
  verify: (bundle: unknown) =>
    fetch('/api/verify', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ bundle }) }).then((r) => json<any>(r)),
  audioUrl: (id: string, sha: string) => `/api/submissions/${encodeURIComponent(id)}/audio/${sha}`,
};
