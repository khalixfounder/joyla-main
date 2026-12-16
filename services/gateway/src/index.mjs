// API GATEWAY — yagona kirish nuqtasi. Ilovalar faqat shu bilan gaplashadi.
// Vazifalari: marshrutlash, CORS, rate limit, ichki endpointlarni yopish, servislar holati.
import http from 'node:http';
import { env } from './lib.mjs';

const PORT = Number(process.env.PORT || 8090);
const ROUTES = { auth: env.AUTH_URL, venue: env.VENUE_URL, booking: env.BOOKING_URL, payment: env.PAYMENT_URL, notify: env.NOTIFY_URL, social: env.SOCIAL_URL };
const LIMIT = Number(process.env.RATE_LIMIT || 600); // so'rov / daqiqa / IP
const hits = new Map();
setInterval(() => hits.clear(), 60_000);

const cors = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, content-type, idempotency-key',
  'access-control-allow-methods': 'GET,POST,PATCH,PUT,DELETE,OPTIONS',
};
const json = (res, status, body) => {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', ...cors });
  res.end(JSON.stringify(body));
};

async function health() {
  const out = {};
  await Promise.all(
    Object.entries(ROUTES).map(async ([name, base]) => {
      const t = Date.now();
      try {
        const r = await fetch(base + '/health', { signal: AbortSignal.timeout(1500) });
        out[name] = { ok: r.ok, ms: Date.now() - t };
      } catch {
        out[name] = { ok: false, ms: Date.now() - t };
      }
    }),
  );
  return out;
}

http
  .createServer(async (req, res) => {
    if (req.method === 'OPTIONS') return res.writeHead(204, cors).end();
    const ip = req.socket.remoteAddress || '?';
    const n = (hits.get(ip) || 0) + 1;
    hits.set(ip, n);
    if (n > LIMIT) return json(res, 429, { error: 'Juda ko\'p so\'rov. Bir daqiqadan so\'ng urinib ko\'ring', code: 'rate_limited' });

    const url = new URL(req.url, 'http://x');
    if (url.pathname === '/api/health') return json(res, 200, { gateway: { ok: true }, ...(await health()) });

    const m = url.pathname.match(/^\/api\/(\w+)(\/.*)?$/);
    const base = m && ROUTES[m[1]];
    if (!base) return json(res, 404, { error: 'Servis topilmadi', code: 'no_service' });
    const rest = m[2] || '/';
    if (rest.startsWith('/internal')) return json(res, 403, { error: 'Ichki endpoint', code: 'forbidden' });

    const target = new URL(base + rest + url.search);
    const headers = { ...req.headers, host: target.host, 'x-forwarded-for': ip };
    delete headers['x-internal-key']; // tashqaridan ichki kalitni yuborib bo'lmaydi
    const up = http.request(target, { method: req.method, headers }, (r) => {
      res.writeHead(r.statusCode || 502, { ...r.headers, ...cors });
      r.pipe(res);
    });
    up.on('error', () => json(res, 503, { error: `${m[1]} servisi vaqtincha ishlamayapti`, code: 'service_down', service: m[1] }));
    req.pipe(up);
  })
  .listen(PORT, () => console.log(`[gateway] :${PORT} — /api/{auth,venue,booking,payment,notify,social}`));
