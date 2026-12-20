#!/usr/bin/env node
/**
 * Zero-dependency local dev & E2E verification server.
 * Runs the exact Cloudflare Worker handler (src/index.js) with an in-memory KV mock
 * (including expirationTtl & metadata), and serves index.html & bgm.mp3 on http://127.0.0.1:8787.
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import worker from './src/index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const PORT = Number(process.env.PORT || 8787);

const store = new Map();
const mockKV = {
  async put(key, value, opts = {}) {
    const ab = value instanceof ArrayBuffer
      ? value.slice(0)
      : value.buffer.slice(value.byteOffset, value.byteOffset + value.byteLength);
    const ttlExpireMs = opts.expirationTtl ? Date.now() + opts.expirationTtl * 1000 : 0;
    store.set(key, {
      value: ab,
      metadata: opts.metadata || null,
      ttlExpireMs,
    });
  },
  async getWithMetadata(key) {
    const item = store.get(key);
    if (!item) return { value: null, metadata: null };
    if (item.ttlExpireMs > 0 && Date.now() > item.ttlExpireMs) {
      store.delete(key);
      return { value: null, metadata: null };
    }
    return { value: item.value.slice(0), metadata: item.metadata };
  },
  async delete(key) {
    store.delete(key);
  },
};

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mp3': 'audio/mpeg',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.json': 'application/json; charset=utf-8',
};

const env = {
  SHARES: mockKV,
  TTL_DAYS: process.env.TTL_DAYS || '30',
  MAX_BYTES: '2621440',
  ALLOWED_ORIGINS: '*',
};

const server = http.createServer(async (req, res) => {
  const urlObj = new URL(req.url, `http://127.0.0.1:${PORT}`);

  if (urlObj.pathname.startsWith('/api/')) {
    try {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const body = chunks.length > 0 ? Buffer.concat(chunks) : undefined;
      const webReq = new Request(urlObj.toString(), {
        method: req.method,
        headers: req.headers,
        body: req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS' ? undefined : body,
      });
      const webRes = await worker.fetch(webReq, env, { waitUntil: p => p });
      const resHeaders = {};
      webRes.headers.forEach((v, k) => { resHeaders[k] = v; });
      res.writeHead(webRes.status, resHeaders);
      const ab = await webRes.arrayBuffer();
      res.end(Buffer.from(ab));
    } catch (err) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'LOCAL_ERROR', message: String(err) }));
    }
    return;
  }

  const rel = decodeURIComponent(urlObj.pathname === '/' ? 'index.html' : urlObj.pathname.slice(1));
  const fullPath = path.resolve(ROOT_DIR, rel);
  if (!fullPath.startsWith(ROOT_DIR) || !fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
    res.writeHead(404);
    res.end('Not found');
    return;
  }
  const ext = path.extname(fullPath).toLowerCase();
  res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
  fs.createReadStream(fullPath).pipe(res);
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`🎄 Local AI Christmas Tree + E2EE Share API (KV) running at http://127.0.0.1:${PORT}/`);
});
