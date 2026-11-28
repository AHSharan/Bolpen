import { signal } from '@preact/signals';

// A tiny history-API router. The server sends index.html for every path.
export const route = signal(location.pathname + location.hash);

export function navigate(to: string, replace = false) {
  if (replace) history.replaceState(null, '', to);
  else history.pushState(null, '', to);
  route.value = location.pathname + location.hash;
  window.scrollTo(0, 0);
}

addEventListener('popstate', () => {
  route.value = location.pathname + location.hash;
});

export function matchRoute(pattern: string, path: string): Record<string, string> | null {
  const clean = path.split('#')[0].replace(/\/+$/, '') || '/';
  const p = pattern.split('/');
  const a = clean.split('/');
  if (p.length !== a.length) return null;
  const params: Record<string, string> = {};
  for (let i = 0; i < p.length; i++) {
    if (p[i].startsWith(':')) params[p[i].slice(1)] = decodeURIComponent(a[i]);
    else if (p[i] !== a[i]) return null;
  }
  return params;
}
