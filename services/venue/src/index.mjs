// VENUE SERVICE — coworking joylari, xonalar, ish vaqti, bloklar, komissiya. O'z bazasi: venue/data/db.json
import { bad, created, emit, forbidden, notFound, nowIso, requireInternal, requireUser, serve, store, uid } from './lib.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const dir = path.resolve(here, '..');
const seed = () => JSON.parse(fs.readFileSync(path.join(here, 'seed.json'), 'utf8'));
const db = store(dir, () => ({ venues: seed(), blocks: [], applications: [] }));
const PHOTO_DIR = path.join(process.env.DATA_DIR || path.join(dir, 'data'), 'photos');
fs.mkdirSync(PHOTO_DIR, { recursive: true });

const ROOM_TYPES = ['hotdesk', 'meeting', 'office', 'hall', 'daypass'];
const KINDS = ['coworking', 'library', 'cafe'];
const MAX_DISCOUNT = 50;

// Bazani yangi maydonlarga moslash: joy turi, admin chegirmasi, rasmlar, o'rinlar soni.
// Bron to'liq onlayn: hamkor tasdig'i yo'q, to'lovdan keyin darhol tasdiqlanadi.
{
  const known = new Set(db.data.venues.map((v) => v.id));
  for (const v of seed()) if (!known.has(v.id)) db.data.venues.push(v);
  for (const v of db.data.venues) {
    v.kind ??= 'coworking';
    v.discount ??= 0;
    v.photos ??= [];
    v.autoConfirm = true;
    for (const r of v.rooms) if (r.type === 'hotdesk') r.seats ??= 20;
  }
  db.save();
}
const publicVenue = (v) => {
  const { commission, ...rest } = v;
  return rest;
};
const venue = (id) => {
  const v = db.data.venues.find((x) => x.id === id);
  if (!v) throw notFound('Joy topilmadi');
  return v;
};
/** Hamkor faqat o'ziga biriktirilgan filiallarni boshqaradi */
const ownVenue = (u, id) => {
  if (!u.venueIds?.includes(id)) throw forbidden('Bu filial sizga biriktirilmagan');
  return venue(id);
};

serve({
  name: 'venue',
  port: Number(process.env.PORT || 4002),
  routes: [
    // --- Ommaviy (mijoz ilovasi) ---
    ['GET', '/venues', () => db.data.venues.filter((v) => v.status === 'active').map(publicVenue)],
    ['GET', '/blocks', ({ query }) => {
      const f = +new Date(query.from || Date.now()), t = +new Date(query.to || Date.now() + 7 * 864e5);
      return db.data.blocks.filter((b) => +new Date(b.start) < t && +new Date(b.end) > f).map(({ reason, by, ...b }) => b);
    }],
    ['GET', '/photos/:file', ({ params, res }) => {
      const file = path.basename(params.file);
      if (!/^[\w-]+\.(jpg|png|webp)$/.test(file)) throw notFound();
      const full = path.join(PHOTO_DIR, file);
      if (!fs.existsSync(full)) throw notFound('Rasm topilmadi');
      const type = file.endsWith('.png') ? 'image/png' : file.endsWith('.webp') ? 'image/webp' : 'image/jpeg';
      res.writeHead(200, { 'content-type': type, 'cache-control': 'public, max-age=31536000, immutable' });
      fs.createReadStream(full).pipe(res);
      return undefined;
    }],
    ['GET', '/venues/:id', ({ params }) => {
      const v = venue(params.id);
      if (v.status !== 'active') throw notFound('Joy vaqtincha yopiq');
      return publicVenue(v);
    }],
    ['GET', '/venues/:id/blocks', ({ params, query }) => {
      const from = query.from ? +new Date(query.from) : Date.now() - 864e5;
      return db.data.blocks.filter((b) => b.venueId === params.id && +new Date(b.end) > from).map(({ reason, ...b }) => b);
    }],

    // --- Hamkor ---
    ['GET', '/partner/venues', (ctx) => {
      const u = requireUser(ctx, 'partner');
      return db.data.venues.filter((v) => u.venueIds?.includes(v.id));
    }],
    ['PATCH', '/partner/venues/:id', (ctx) => {
      const u = requireUser(ctx, 'partner');
      const v = ownVenue(u, ctx.params.id);
      const b = ctx.body;
      if (typeof b.hours === 'string') v.hours = b.hours.slice(0, 40);
      if (typeof b.description === 'string') v.description = b.description.slice(0, 600);
      if (typeof b.phone === 'string') v.phone = b.phone.slice(0, 30);
      // Narx va chegirma faqat admin tomonidan belgilanadi
      v.updatedAt = nowIso();
      db.save();
      emit('venue', { type: 'venue.updated', venueId: v.id, title: 'Filial sozlamalari o\'zgardi', body: v.name, actor: u.sub });
      return v;
    }],
    ['GET', '/partner/venues/:id/blocks', (ctx) => {
      const u = requireUser(ctx, 'partner');
      ownVenue(u, ctx.params.id);
      return db.data.blocks.filter((b) => b.venueId === ctx.params.id);
    }],
    ['POST', '/partner/venues/:id/blocks', async (ctx) => {
      const u = requireUser(ctx, 'partner');
      const v = ownVenue(u, ctx.params.id);
      const { roomId, start, end, reason } = ctx.body;
      if (!v.rooms.some((r) => r.id === roomId)) throw bad('Xona topilmadi');
      const s = +new Date(start), e = +new Date(end);
      if (!(s < e)) throw bad('Vaqt oralig\'i noto\'g\'ri');
      if (e < Date.now()) throw bad('O\'tgan vaqtni bloklab bo\'lmaydi');
      const blk = { id: uid('blk_'), venueId: v.id, roomId, start: new Date(s).toISOString(), end: new Date(e).toISOString(), reason: String(reason || 'Band').slice(0, 80), late: s - Date.now() < 24 * 3600e3, by: u.sub, createdAt: nowIso() };
      db.data.blocks.push(blk);
      db.save();
      emit('venue', { type: 'block.created', venueId: v.id, title: blk.late ? 'Kech bloklash (<24 soat)' : 'Vaqt bloklandi', body: `${v.name} · ${roomId}`, severity: blk.late ? 'warn' : 'info', actor: u.sub });
      return created(blk);
    }],
    ['DELETE', '/partner/blocks/:id', (ctx) => {
      const u = requireUser(ctx, 'partner');
      const i = db.data.blocks.findIndex((b) => b.id === ctx.params.id);
      if (i < 0) throw notFound();
      ownVenue(u, db.data.blocks[i].venueId);
      db.data.blocks.splice(i, 1);
      db.save();
      return { ok: true };
    }],

    // --- Admin ---
    ['GET', '/admin/venues', (ctx) => {
      requireUser(ctx, 'admin');
      return db.data.venues;
    }],
    ['PATCH', '/admin/venues/:id', (ctx) => {
      const a = requireUser(ctx, 'admin');
      const v = venue(ctx.params.id);
      const b = ctx.body;
      if (['active', 'suspended', 'pending'].includes(b.status)) v.status = b.status;
      if (b.commission) {
        const c = Number(b.commission.credit), k = Number(b.commission.card);
        if (!(c >= 0 && c <= 0.5 && k >= 0 && k <= 0.5)) throw bad('Komissiya 0–50% oralig\'ida');
        v.commission = { credit: c, card: k };
      }
      if (b.discount !== undefined) {
        const d = Number(b.discount);
        if (!Number.isInteger(d) || d < 0 || d > MAX_DISCOUNT) throw bad(`Chegirma 0–${MAX_DISCOUNT}% oralig'ida butun son bo'lsin`);
        v.discount = d;
      }
      if (Number.isInteger(b.monthlyLimit) && b.monthlyLimit >= 1 && b.monthlyLimit <= 60) v.monthlyLimit = b.monthlyLimit;
      if (typeof b.verified === 'boolean') v.verified = b.verified;
      if (b.kind !== undefined) {
        if (!KINDS.includes(b.kind)) throw bad('Joy turi noto\'g\'ri');
        v.kind = b.kind;
      }
      // Ma'lumotlar (admin to'ldiradi)
      const text = { name: 80, partner: 80, district: 60, address: 160, landmark: 120, metro: 60, hours: 40, phone: 30, description: 1500, color: 9 };
      for (const [k, max] of Object.entries(text)) if (typeof b[k] === 'string') v[k] = b[k].trim().slice(0, max);
      if (typeof b.open24 === 'boolean') v.open24 = b.open24;
      if (Array.isArray(b.features)) v.features = b.features.map((x) => String(x).trim().slice(0, 30)).filter(Boolean).slice(0, 20);
      for (const k of ['lat', 'lng']) if (Number.isFinite(b[k])) v[k] = b[k];
      if (Array.isArray(b.rooms)) {
        for (const r of b.rooms) {
          const room = v.rooms.find((x) => x.id === r.id);
          if (!room) continue;
          if (typeof r.name === 'string' && r.name.trim()) room.name = r.name.trim().slice(0, 60);
          if (Number.isFinite(r.price) && r.price >= 10000) room.price = Math.round(r.price);
          if (Number.isInteger(r.capacity) && r.capacity >= 1) room.capacity = r.capacity;
          if (Number.isInteger(r.seats) && r.seats >= 1 && room.type === 'hotdesk') room.seats = r.seats;
          if (typeof r.active === 'boolean') room.active = r.active;
        }
      }
      v.updatedAt = nowIso();
      db.save();
      emit('venue', { type: 'venue.admin_update', venueId: v.id, title: b.discount !== undefined ? `Chegirma: ${v.discount}%` : `Filial yangilandi`, body: v.name, severity: v.status === 'suspended' ? 'warn' : 'info', actor: a.sub });
      return v;
    }],
    ['POST', '/admin/venues/:id/photos', (ctx) => {
      const a = requireUser(ctx, 'admin');
      const v = venue(ctx.params.id);
      const m = /^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(ctx.body.data || ''));
      if (!m) throw bad('Rasm JPG, PNG yoki WEBP bo\'lsin');
      const buf = Buffer.from(m[2], 'base64');
      if (buf.length > 5 * 1024 * 1024) throw bad('Rasm 5 MB dan oshmasin');
      if ((v.photos || []).length >= 12) throw bad('Ko\'pi bilan 12 ta rasm');
      const file = `${v.id}-${uid('')}.${m[1] === 'jpeg' ? 'jpg' : m[1]}`;
      fs.writeFileSync(path.join(PHOTO_DIR, file), buf);
      (v.photos ||= []).push(`/venue/photos/${file}`);
      v.updatedAt = nowIso();
      db.save();
      emit('venue', { type: 'venue.photo', venueId: v.id, title: 'Rasm qo\'shildi', body: v.name, actor: a.sub });
      return created(v);
    }],
    ['DELETE', '/admin/venues/:id/photos/:file', (ctx) => {
      requireUser(ctx, 'admin');
      const v = venue(ctx.params.id);
      const file = path.basename(ctx.params.file);
      v.photos = (v.photos || []).filter((p) => !p.endsWith('/' + file));
      fs.rmSync(path.join(PHOTO_DIR, file), { force: true });
      db.save();
      return v;
    }],
    ['POST', '/admin/venues/:id/photos/:file/cover', (ctx) => {
      requireUser(ctx, 'admin');
      const v = venue(ctx.params.id);
      const file = path.basename(ctx.params.file);
      const p = (v.photos || []).find((x) => x.endsWith('/' + file));
      if (!p) throw notFound('Rasm topilmadi');
      v.photos = [p, ...v.photos.filter((x) => x !== p)];
      db.save();
      return v;
    }],
    ['POST', '/admin/venues', (ctx) => {
      const a = requireUser(ctx, 'admin');
      const b = ctx.body;
      if (!b.name || !b.address) throw bad('Nomi va manzili majburiy');
      const id = String(b.id || b.name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24) || uid('v');
      if (db.data.venues.some((v) => v.id === id)) throw bad('Bu ID band');
      const rooms = (Array.isArray(b.rooms) && b.rooms.length ? b.rooms : [{ name: 'Hot desk', type: 'hotdesk', capacity: 1, price: 120000 }]).map((r, i) => {
        if (!ROOM_TYPES.includes(r.type)) throw bad(`Xona turi noto'g'ri: ${r.type}`);
        return { id: `${id}-${i}`, venueId: id, name: r.name, type: r.type, capacity: r.capacity || 1, ...(r.type === 'hotdesk' ? { seats: r.seats || 20 } : {}), equipment: r.equipment || ['Wi-Fi'], price: r.price || 100000 };
      });
      const v = {
        id, partner: b.partner || 'Yangi hamkor', partnerId: b.partnerId || uid('p_'), name: b.name, district: b.district || '', address: b.address, landmark: b.landmark || '', lat: b.lat || 41.31, lng: b.lng || 69.28,
        hours: b.hours || '09:00–18:00', open24: !!b.open24, phone: b.phone || '', rating: 0, reviews: 0, verified: false, source: 'manual', autoConfirm: true, monthlyLimit: 10,
        kind: KINDS.includes(b.kind) ? b.kind : 'coworking', discount: 0, photos: [],
        features: b.features || [], description: b.description || '', color: b.color || '#7C2086', rooms, status: 'pending', commission: { credit: 0.2, card: 0.15 }, createdAt: nowIso(),
      };
      db.data.venues.push(v);
      db.save();
      emit('venue', { type: 'venue.created', venueId: id, title: 'Yangi filial qo\'shildi', body: `${v.name} — tekshiruv kutilmoqda`, actor: a.sub });
      return created(v);
    }],

    // --- Ichki (boshqa servislar uchun) ---
    ['GET', '/internal/rooms/:id', (ctx) => {
      requireInternal(ctx);
      for (const v of db.data.venues) {
        const room = v.rooms.find((r) => r.id === ctx.params.id);
        if (room) return { room, venue: v };
      }
      throw notFound('Xona topilmadi');
    }],
    ['GET', '/internal/venues/:id', (ctx) => {
      requireInternal(ctx);
      return venue(ctx.params.id);
    }],
    ['GET', '/internal/venues', (ctx) => {
      requireInternal(ctx);
      return db.data.venues;
    }],
    ['GET', '/internal/blocks', (ctx) => {
      requireInternal(ctx);
      const { roomId, from, to } = ctx.query;
      return db.data.blocks.filter((b) => b.roomId === roomId && +new Date(b.start) < +new Date(to) && +new Date(b.end) > +new Date(from));
    }],
  ],
});
