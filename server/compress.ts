import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import type { RequestHandler } from 'express';

// The built app's scripts and styles, compressed once and kept in memory: about a third of the
// bytes on a first visit, which matters on a slow connection. Only the hashed files under
// /assets/ (they never change), and only for a browser that asks for brotli or gzip.

const COMPRESSIBLE = /\.(?:js|mjs|css|json|svg|txt|html)$/i;
const TYPES: Record<string, string> = {
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
};

export function compressAssets(webDir: string): RequestHandler {
  const assets = path.join(webDir, 'assets');
  const packed = new Map<string, Buffer>();
  return (req, res, next) => {
    if ((req.method !== 'GET' && req.method !== 'HEAD') || !req.path.startsWith('/assets/') || !COMPRESSIBLE.test(req.path)) return next();
    const accepts = String(req.headers['accept-encoding'] ?? '');
    const enc = /\bbr\b/.test(accepts) ? 'br' : /\bgzip\b/.test(accepts) ? 'gzip' : null;
    if (!enc) return next();
    let file: string;
    try {
      file = path.join(webDir, decodeURIComponent(req.path));
    } catch {
      return next();
    }
    if (!file.startsWith(assets + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return next();
    const key = `${enc}:${file}`;
    let body = packed.get(key);
    if (!body) {
      const raw = fs.readFileSync(file);
      body = enc === 'br' ? zlib.brotliCompressSync(raw, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 } }) : zlib.gzipSync(raw, { level: 6 });
      packed.set(key, body);
    }
    res.setHeader('Content-Type', TYPES[path.extname(file).toLowerCase()] ?? 'application/octet-stream');
    res.setHeader('Content-Encoding', enc);
    res.setHeader('Content-Length', String(body.length));
    res.setHeader('Vary', 'Accept-Encoding');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    if (req.method === 'HEAD') return res.end();
    res.end(body);
  };
}
