// NOTIFY SERVICE — hodisalar jurnali (audit), foydalanuvchi bildirishnomalari, jonli oqim (SSE).
// Boshqa servislar unga "otib yuboradi" va kutmaydi — u o'chsa ham bron/to'lov ishlayveradi.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { nowIso, requireInternal, requireUser, serve, store, uid, verifyJwt, forbidden, HttpError } from './lib.mjs';

const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const db = store(dir, () => ({ events: [] }));
const clients = new Set(); // { res, role, sub, venueIds }

function visible(ev, c) {
  if (c.role === 'admin') return true;
  if (c.role === 'partner') return !!ev.venueId && c.venueIds?.includes(ev.venueId) && ev.type !== 'booking.client';
  if (c.role === 'client' && ev.type === 'broadcast') return !ev.userIds || ev.userIds.includes(c.sub);
  if (c.role === 'client') return ev.userId === c.sub && ['booking.client', 'payment.failed', 'payment.refund', 'payment.refunded', 'abonement.purchased', 'abonement.renewed', 'abonement.ended', 'credits.granted', 'booking.card_paid', 'payment.auto_refund', 'social.notice', 'coins.granted'].includes(ev.type);
  return false;
}

serve({
  name: 'notify',
  port: Number(process.env.PORT || 4005),
  routes: [
    ['POST', '/internal/events', (ctx) => {
      requireInternal(ctx);
      const ev = { id: uid('ev_'), at: nowIso(), severity: 'info', read: false, ...ctx.body };
      db.data.events.push(ev);
      if (db.data.events.length > 5000) db.data.events.splice(0, db.data.events.length - 5000);
      db.save();
      // Telegram/SMS kanallari shu yerda ulanadi (TZ 15) — demo: konsolga
      for (const c of clients) if (visible(ev, c)) c.res.write(`event: event\ndata: ${JSON.stringify(ev)}\n\n`);
      return { ok: true };
    }],
    ['GET', '/notifications/my', (ctx) => {
      const u = requireUser(ctx);
      const c = { role: u.role, sub: u.sub, venueIds: u.venueIds };
      let list = db.data.events.filter((e) => visible(e, c));
      if (ctx.query.venueId) list = list.filter((e) => e.venueId === ctx.query.venueId);
      return list.slice(-100).reverse();
    }],
    // Mijozlarga xabar (ilovadagi bildirishnomalarga tushadi). userIds bo'lmasa — hammaga
    ['POST', '/admin/broadcast', (ctx) => {
      const a = requireUser(ctx, 'admin');
      const title = String(ctx.body?.title || '').trim().slice(0, 80);
      const body = String(ctx.body?.body || '').trim().slice(0, 400);
      if (title.length < 3 || body.length < 3) throw new HttpError(400, 'Sarlavha va matnni yozing', 'bad_request');
      const userIds = Array.isArray(ctx.body?.userIds) ? ctx.body.userIds.map(String).slice(0, 10000) : undefined;
      const ev = { id: uid('ev_'), at: nowIso(), source: 'notify', type: 'broadcast', severity: 'info', title, body, userIds, audience: ctx.body?.audience || 'all', recipients: userIds ? userIds.length : null, actor: a.sub };
      db.data.events.push(ev);
      db.save();
      for (const c of clients) if (c.role === 'admin' || visible(ev, c)) c.res.write(`event: event\ndata: ${JSON.stringify({ ...ev, userIds: undefined })}\n\n`);
      return { ok: true, id: ev.id };
    }],
    ['GET', '/admin/broadcasts', (ctx) => {
      requireUser(ctx, 'admin');
      return db.data.events.filter((e) => e.type === 'broadcast').slice(-100).reverse().map(({ userIds, ...e }) => e);
    }],
    ['GET', '/admin/events', (ctx) => {
      requireUser(ctx, 'admin');
      const { severity, source } = ctx.query;
      let l = db.data.events;
      if (severity) l = l.filter((e) => e.severity === severity);
      if (source) l = l.filter((e) => e.source === source);
      return l.slice(-300).reverse();
    }],
    // Jonli oqim: EventSource sarlavha yubora olmaydi, shuning uchun token query'da
    ['GET', '/stream', (ctx) => {
      const u = verifyJwt(ctx.query.token);
      if (!u) throw new HttpError(401, 'Avtorizatsiya kerak');
      if (!['admin', 'partner'].includes(u.role)) throw forbidden();
      ctx.res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'keep-alive', 'access-control-allow-origin': '*' });
      ctx.res.write(`event: hello\ndata: {"ok":true}\n\n`);
      const c = { res: ctx.res, role: u.role, sub: u.sub, venueIds: u.venueIds };
      clients.add(c);
      const ping = setInterval(() => ctx.res.write(': ping\n\n'), 20000);
      ctx.req.on('close', () => {
        clearInterval(ping);
        clients.delete(c);
      });
      return undefined;
    }],
  ],
});
