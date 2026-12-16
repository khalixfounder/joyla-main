// Servis yadrosi. Har bir mikroservis o'z nusxasiga ega — servislar orasida umumiy kod yo'q.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export const env = {
  JWT_SECRET: process.env.JWT_SECRET || 'joyla-dev-secret-change-me',
  INTERNAL_KEY: process.env.INTERNAL_KEY || 'joyla-internal-dev-key',
  QR_SECRET: process.env.QR_SECRET || 'joyla-qr-dev-secret',
  AUTH_URL: process.env.AUTH_URL || 'http://127.0.0.1:4001',
  VENUE_URL: process.env.VENUE_URL || 'http://127.0.0.1:4002',
  BOOKING_URL: process.env.BOOKING_URL || 'http://127.0.0.1:4003',
  PAYMENT_URL: process.env.PAYMENT_URL || 'http://127.0.0.1:4004',
  NOTIFY_URL: process.env.NOTIFY_URL || 'http://127.0.0.1:4005',
  SOCIAL_URL: process.env.SOCIAL_URL || 'http://127.0.0.1:4006',
};

export class HttpError extends Error {
  constructor(status, message, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}
export const bad = (m, code = 'bad_request') => new HttpError(400, m, code);
export const notFound = (m = 'Topilmadi') => new HttpError(404, m, 'not_found');
export const forbidden = (m = 'Ruxsat yo\'q') => new HttpError(403, m, 'forbidden');

export const uid = (p = '') => p + crypto.randomBytes(6).toString('hex');
export const nowIso = () => new Date().toISOString();

// ---------- JSON fayl baza (har servisda alohida) ----------
export function store(dir, seed) {
  const file = path.join(process.env.DATA_DIR || path.join(dir, 'data'), 'db.json');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  let data;
  try {
    data = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    data = typeof seed === 'function' ? seed() : seed;
    fs.writeFileSync(file, JSON.stringify(data, null, 2));
  }
  let timer = null;
  const save = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      const tmp = file + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
      fs.renameSync(tmp, file);
    }, 30);
  };
  return { get data() { return data; }, save };
}

// ---------- JWT (HS256) ----------
const b64u = (b) => Buffer.from(b).toString('base64url');
export function signJwt(payload, ttlSec = 60 * 60 * 24 * 30) {
  const h = b64u(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const p = b64u(JSON.stringify({ ...payload, exp: Math.floor(Date.now() / 1000) + ttlSec }));
  const s = crypto.createHmac('sha256', env.JWT_SECRET).update(`${h}.${p}`).digest('base64url');
  return `${h}.${p}.${s}`;
}
export function verifyJwt(token) {
  const [h, p, s] = String(token || '').split('.');
  if (!h || !p || !s) return null;
  const exp = crypto.createHmac('sha256', env.JWT_SECRET).update(`${h}.${p}`).digest('base64url');
  if (exp.length !== s.length || !crypto.timingSafeEqual(Buffer.from(exp), Buffer.from(s))) return null;
  const payload = JSON.parse(Buffer.from(p, 'base64url').toString());
  if (payload.exp < Date.now() / 1000) return null;
  return payload;
}

/** Foydalanuvchi tokenini tekshiradi va rolini cheklaydi */
export function requireUser(ctx, ...roles) {
  const t = (ctx.headers.authorization || '').replace(/^Bearer\s+/i, '');
  const u = verifyJwt(t);
  if (!u) throw new HttpError(401, 'Avtorizatsiya kerak', 'unauthorized');
  if (roles.length && !roles.includes(u.role)) throw forbidden();
  return u;
}
/** Faqat ichki tarmoqdan (boshqa servislardan) keladigan so'rovlar */
export function requireInternal(ctx) {
  const k = ctx.headers['x-internal-key'];
  if (!k || k !== env.INTERNAL_KEY) throw forbidden('Ichki endpoint');
}

// ---------- Boshqa servisga so'rov ----------
export async function call(base, p, { method = 'GET', body, timeout = 4000 } = {}) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeout);
  try {
    const r = await fetch(base + p, {
      method,
      headers: { 'content-type': 'application/json', 'x-internal-key': env.INTERNAL_KEY },
      body: body ? JSON.stringify(body) : undefined,
      signal: ctrl.signal,
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new HttpError(r.status, j.error || `Servis xatosi (${r.status})`, j.code);
    return j;
  } catch (e) {
    if (e instanceof HttpError) throw e;
    throw new HttpError(503, 'Bog\'liq servis javob bermadi', 'upstream_unavailable');
  } finally {
    clearTimeout(t);
  }
}

/** Hodisani notify-servisga yuboradi (kutmaydi — servislar bir-biriga bog'lanib qolmaydi) */
export function emit(source, event) {
  call(env.NOTIFY_URL, '/internal/events', { method: 'POST', body: { source, ...event }, timeout: 1500 }).catch(() => {});
}

// ---------- HTTP server va router ----------
export function serve({ name, port, routes }) {
  const compiled = routes.map(([method, pattern, handler]) => {
    const keys = [];
    const re = new RegExp('^' + pattern.replace(/:(\w+)/g, (_, k) => (keys.push(k), '([^/]+)')) + '/?$');
    return { method, re, keys, handler };
  });
  const server = http.createServer(async (req, res) => {
    const started = Date.now();
    res.setHeader('access-control-allow-origin', '*');
    res.setHeader('access-control-allow-headers', 'authorization, content-type, idempotency-key');
    res.setHeader('access-control-allow-methods', 'GET,POST,PATCH,PUT,DELETE,OPTIONS');
    if (req.method === 'OPTIONS') return res.writeHead(204).end();
    const url = new URL(req.url, 'http://x');
    const send = (status, body) => {
      res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(body));
      if (process.env.LOG !== '0') console.log(`[${name}] ${req.method} ${url.pathname} ${status} ${Date.now() - started}ms`);
    };
    try {
      if (url.pathname === '/health') return send(200, { service: name, ok: true, uptime: process.uptime() });
      let raw = '';
      for await (const chunk of req) {
        raw += chunk;
        if (raw.length > 8e6) throw bad('So\'rov juda katta (rasm 5 MB dan oshmasin)');
      }
      const body = raw ? JSON.parse(raw) : {};
      for (const r of compiled) {
        if (r.method !== req.method) continue;
        const m = url.pathname.match(r.re);
        if (!m) continue;
        const params = Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])]));
        const ctx = { req, res, params, query: Object.fromEntries(url.searchParams), body, headers: req.headers };
        const out = await r.handler(ctx);
        if (out === undefined) return; // handler javobni o'zi yubordi (SSE)
        return send(out?.__status || 200, out?.__status ? out.body : out);
      }
      send(404, { error: 'Endpoint topilmadi', code: 'not_found' });
    } catch (e) {
      if (e instanceof SyntaxError) return send(400, { error: 'JSON noto\'g\'ri', code: 'bad_json' });
      if (e instanceof HttpError) return send(e.status, { error: e.message, code: e.code });
      console.error(`[${name}]`, e);
      send(500, { error: 'Ichki xato', code: 'internal' });
    }
  });
  server.listen(port, () => console.log(`[${name}] :${port} da ishlayapti`));
  return server;
}
export const created = (body) => ({ __status: 201, body });
