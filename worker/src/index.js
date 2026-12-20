/**
 * AI Christmas Tree — Zero-Knowledge E2EE Share Backend (Cloudflare Workers + KV)
 *
 * The browser encrypts photos + scene state locally with AES-128-GCM before upload.
 * The decryption key lives strictly in the URL fragment (#s=<id>.<key>) and is
 * NEVER transmitted to this Worker or stored in KV.
 *
 * KV automatically expires and purges each share after `TTL_DAYS` (default 30 days)
 * via native `expirationTtl` — zero credit card required.
 *
 * Endpoints:
 *   POST /api/share       Store encrypted binary blob (magic "XT01", max 2.5 MB, 30-day TTL)
 *   GET  /api/share/:id   Retrieve encrypted binary blob
 *   GET  /api/health      Health & config check
 */

const MAGIC = [0x58, 0x54, 0x30, 0x31]; // "XT01"
const ID_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const ID_LEN = 10;
const DEFAULT_TTL_DAYS = 30;
const DEFAULT_MAX_BYTES = 2621440; // 2.5 MB
const RATE_LIMIT_WINDOW_SEC = 3600;
const RATE_LIMIT_MAX_REQ = 25;

function generateId() {
  const bytes = new Uint8Array(ID_LEN);
  crypto.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < ID_LEN; i++) {
    out += ID_ALPHABET[bytes[i] % ID_ALPHABET.length];
  }
  return out;
}

function getCorsHeaders(request, env) {
  const origin = request.headers.get('Origin') || '';
  const allowedRaw = (env.ALLOWED_ORIGINS || '*').trim();
  let allowOrigin = '*';
  if (allowedRaw !== '*') {
    const list = allowedRaw.split(',').map(s => s.trim()).filter(Boolean);
    if (origin && list.includes(origin)) {
      allowOrigin = origin;
    } else if (list.length > 0) {
      allowOrigin = list[0];
    }
  }
  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Expose-Headers': 'X-Expires-At, X-Created-At',
    'Access-Control-Max-Age': '86400',
    'Vary': 'Origin',
  };
}

function jsonResponse(data, status, corsHeaders, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...corsHeaders,
      ...extraHeaders,
    },
  });
}

async function checkRateLimit(request) {
  try {
    if (typeof caches === 'undefined' || !caches.default) return true;
    const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
    const hourBucket = Math.floor(Date.now() / (RATE_LIMIT_WINDOW_SEC * 1000));
    const cacheKey = new Request(`https://rate-limit.internal/${encodeURIComponent(ip)}/${hourBucket}`);
    const cached = await caches.default.match(cacheKey);
    const count = cached ? parseInt(await cached.text(), 10) || 0 : 0;
    if (count >= RATE_LIMIT_MAX_REQ) return false;
    await caches.default.put(
      cacheKey,
      new Response(String(count + 1), {
        headers: { 'Cache-Control': `public, max-age=${RATE_LIMIT_WINDOW_SEC}` },
      })
    );
    return true;
  } catch {
    return true;
  }
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const cors = getCorsHeaders(request, env);

    if (url.pathname.startsWith('/api/')) {
      if (request.method === 'OPTIONS') {
        return new Response(null, { status: 204, headers: cors });
      }

      const ttlDays = Math.max(1, parseInt(env.TTL_DAYS || String(DEFAULT_TTL_DAYS), 10) || DEFAULT_TTL_DAYS);
      const ttlSeconds = ttlDays * 24 * 60 * 60;
      const maxBytes = Math.max(65536, parseInt(env.MAX_BYTES || String(DEFAULT_MAX_BYTES), 10) || DEFAULT_MAX_BYTES);

      // Health check
      if (url.pathname === '/api/health' && request.method === 'GET') {
        return jsonResponse({ ok: true, storage: 'kv', ttlDays, maxBytes }, 200, cors);
      }

      // Upload encrypted bundle to KV with native 30-day expirationTtl
      if (url.pathname === '/api/share' && request.method === 'POST') {
        if (!env.SHARES) {
          return jsonResponse({ error: 'NO_STORAGE', message: '服务端未绑定 Cloudflare KV 命名空间 (SHARES)' }, 500, cors);
        }

        const allowed = await checkRateLimit(request);
        if (!allowed) {
          return jsonResponse({ error: 'RATE_LIMITED', message: '操作太频繁啦，请稍后再试' }, 429, cors);
        }

        const contentLen = parseInt(request.headers.get('Content-Length') || '0', 10);
        if (contentLen > maxBytes) {
          return jsonResponse(
            { error: 'TOO_LARGE', message: `加密包体积超出上限（最大 ${(maxBytes / 1048576).toFixed(1)} MB）` },
            413,
            cors
          );
        }

        const buf = await request.arrayBuffer();
        if (buf.byteLength < 32 || buf.byteLength > maxBytes) {
          return jsonResponse(
            { error: 'INVALID_SIZE', message: '数据大小异常，请重新尝试' },
            buf.byteLength > maxBytes ? 413 : 400,
            cors
          );
        }

        const view = new Uint8Array(buf, 0, 4);
        if (view[0] !== MAGIC[0] || view[1] !== MAGIC[1] || view[2] !== MAGIC[2] || view[3] !== MAGIC[3]) {
          return jsonResponse({ error: 'INVALID_FORMAT', message: '无效的加密数据格式' }, 400, cors);
        }

        const id = generateId();
        const createdAt = Date.now();
        const expiresAt = createdAt + ttlSeconds * 1000;

        await env.SHARES.put(`share:${id}`, buf, {
          expirationTtl: ttlSeconds,
          metadata: { createdAt, expiresAt },
        });

        console.log(JSON.stringify({ event: 'share_created', id, bytes: buf.byteLength, ttlDays }));
        return jsonResponse({ id, createdAt, expiresAt, ttlDays }, 201, cors);
      }

      // Retrieve encrypted bundle from KV
      const match = url.pathname.match(/^\/api\/share\/([A-Za-z0-9_-]{6,24})$/);
      if (match && request.method === 'GET') {
        if (!env.SHARES) {
          return jsonResponse({ error: 'NO_STORAGE', message: '服务端未绑定 Cloudflare KV 命名空间 (SHARES)' }, 500, cors);
        }

        const id = match[1];
        const key = `share:${id}`;
        const { value, metadata } = await env.SHARES.getWithMetadata(key, { type: 'arrayBuffer' });

        if (!value) {
          return jsonResponse({ error: 'NOT_FOUND', message: '这份专属圣诞树不存在或已过期销毁' }, 404, cors);
        }

        const expiresAt = Number(metadata?.expiresAt || 0);
        if (expiresAt > 0 && Date.now() > expiresAt) {
          if (ctx && typeof ctx.waitUntil === 'function') {
            ctx.waitUntil(env.SHARES.delete(key));
          } else {
            await env.SHARES.delete(key);
          }
          return jsonResponse({ error: 'EXPIRED', message: '这份专属圣诞树已超过 30 天有效期并自动销毁' }, 410, cors);
        }

        const headers = new Headers({
          'Content-Type': 'application/octet-stream',
          'Cache-Control': 'public, max-age=3600',
          'X-Content-Type-Options': 'nosniff',
          ...cors,
        });
        if (expiresAt > 0) headers.set('X-Expires-At', String(expiresAt));
        if (metadata?.createdAt) headers.set('X-Created-At', String(metadata.createdAt));

        return new Response(value, { status: 200, headers });
      }

      return jsonResponse({ error: 'NOT_FOUND', message: 'Unknown API endpoint' }, 404, cors);
    }

    // Optional: serve static frontend assets when deployed together on Cloudflare Workers
    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }

    return new Response('AI Christmas Tree E2EE Share API (KV) is running.', {
      status: 200,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  },
};
