// MVP server: bitta domen — mijoz "/", hamkor "/partner", admin "/admin", API "/api" → gateway.
// Qo'shimcha paketlarsiz. Ishga tushirish: node deploy/server.mjs  (PORT=8095, GATEWAY=http://127.0.0.1:8090)
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'public');
const PORT = Number(process.env.PORT || 8095);
const GW = new URL(process.env.GATEWAY || 'http://127.0.0.1:8090');

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon', '.ttf': 'font/ttf', '.otf': 'font/otf', '.woff': 'font/woff', '.woff2': 'font/woff2', '.webp': 'image/webp',
  '.map': 'application/json', '.txt': 'text/plain; charset=utf-8',
};

const APPS = [
  { prefix: '/partner', dir: 'partner' },
  { prefix: '/admin', dir: 'admin' },
  { prefix: '', dir: 'client' },
];

function proxy(req, res) {
  const up = http.request(
    { host: GW.hostname, port: GW.port, method: req.method, path: req.url, headers: { ...req.headers, host: GW.host } },
    (r) => {
      res.writeHead(r.statusCode || 502, r.headers);
      r.pipe(res); // SSE ham oqim sifatida o'tadi
    },
  );
  up.on('error', () => {
    if (!res.headersSent) res.writeHead(502, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ error: 'Server vaqtincha ishlamayapti', code: 'bad_gateway' }));
  });
  req.pipe(up);
}

const GZ = /^(text\/|application\/json|image\/svg|font\/ttf|font\/otf)/;
function serveFile(req, res, file, cache) {
  const type = TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream';
  const gzip = GZ.test(type) && /\bgzip\b/.test(req.headers['accept-encoding'] || '');
  res.writeHead(200, {
    'content-type': type,
    'cache-control': cache ? 'public, max-age=31536000, immutable' : 'no-cache',
    vary: 'accept-encoding',
    ...(gzip ? { 'content-encoding': 'gzip' } : {}),
  });
  const src = fs.createReadStream(file);
  (gzip ? src.pipe(zlib.createGzip({ level: 6 })) : src).pipe(res);
}

const server = http.createServer((req, res) => {
  const url = decodeURIComponent((req.url || '/').split('?')[0]);
  if (url === '/api' || url.startsWith('/api/')) return proxy(req, res);
  // Rol bo'yicha qisqa manzillar: /mijoz, /hamkor, /admin
  const ALIAS = { '/mijoz': '/', '/user': '/', '/hamkor': '/partner/', '/partner': '/partner/', '/admin': '/admin/' };
  const alias = ALIAS[url.replace(/\/$/, '')];
  if (alias && alias !== url) { res.writeHead(302, { location: alias }); return res.end(); }
  const app = APPS.find((a) => a.prefix === '' || url === a.prefix || url.startsWith(a.prefix + '/'));
  const base = path.join(ROOT, app.dir);
  const rel = url.slice(app.prefix.length) || '/';
  const file = path.normalize(path.join(base, rel));
  if (!file.startsWith(base)) { res.writeHead(403); return res.end(); }
  if (fs.existsSync(file) && fs.statSync(file).isFile()) return serveFile(req, res, file, /\/(_expo|assets)\//.test(rel));
  // Fayl topilmasa — SPA (ilova o'zi yo'naltiradi); rasm/skriptlar uchun 404
  if (path.extname(rel) && !rel.endsWith('.html')) { res.writeHead(404); return res.end(); }
  serveFile(req, res, path.join(base, 'index.html'), false);
});
server.listen(PORT, () => console.log(`JoySpace MVP: http://localhost:${PORT}  (hamkor: /partner, admin: /admin)`));
