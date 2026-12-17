// VENUE SERVICE — coworking joylari, xonalar, ish vaqti, bloklar, komissiya. O'z bazasi: venue/data/db.json
import { bad, call, created, emit, env, forbidden, notFound, nowIso, requireInternal, requireUser, serve, store, uid } from './lib.mjs';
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
const KINDS = ['coworking', 'office', 'library', 'cafe', 'choyxona', 'sport'];
const MAX_DISCOUNT = 50;

// Bazani yangi maydonlarga moslash: joy turi, admin chegirmasi, rasmlar, o'rinlar soni.
// Bron to'liq onlayn: hamkor tasdig'i yo'q, to'lovdan keyin darhol tasdiqlanadi.
{
  const known = new Set(db.data.venues.map((v) => v.id));
  for (const v of seed()) if (!known.has(v.id)) db.data.venues.push(v);
  for (const v of db.data.venues) {
    v.kind ??= 'coworking';
    v.discount ??= 0;
    // Obuna modeliga o'tishda boshlang'ich chegirmalar (keyin super admin o'zgartiradi)
    if (!v.discountSet) { v.discount = v.discount || ({ coworking: 20, office: 15, library: 50, cafe: 10, choyxona: 10, sport: 20 }[v.kind] ?? 10); v.discountSet = true; }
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
function commissionFrom(a, cm) {
  if (!cm) return { credit: 0.2, card: 0.15 };
  if (a.adminRole !== 'owner') throw forbidden('Komissiyani faqat bosh administrator belgilaydi');
  const c = Number(cm.credit), k = Number(cm.card);
  if (!(c >= 0 && c <= 0.5 && k >= 0 && k <= 0.5)) throw bad('Komissiya 0–50% oralig\'ida');
  return { credit: c, card: k };
}
const venue = (id) => {
  const v = db.data.venues.find((x) => x.id === id);
  if (!v) throw notFound('Joy topilmadi');
  return v;
};
/** Hamkor faqat o'ziga biriktirilgan filiallarni boshqaradi */
const ownVenue = (u, id) => {
  const v = venue(id);
  // Token yangilanmagan bo'lsa ham hamkor o'zi yaratgan filialni boshqaradi
  if (!u.venueIds?.includes(id) && !(v.createdBy && v.createdBy === u.sub)) throw forbidden('Bu filial sizga biriktirilmagan');
  return v;
};
const hh = (n) => `${String(n).padStart(2, '0')}:00`;
/** Bron soatlari: soat nechadan nechagacha va dam olish kunlari. Matnli "hours" ham shunga moslanadi. */
function applySchedule(v, b) {
  if (typeof b.open24 === 'boolean') v.open24 = b.open24;
  if (b.bookFrom !== undefined || b.bookTo !== undefined) {
    const f = Number(b.bookFrom), t = Number(b.bookTo);
    if (!(Number.isInteger(f) && Number.isInteger(t) && f >= 0 && t <= 24 && f < t && t - f >= 2)) throw bad('Bron soatlari noto\'g\'ri (kamida 2 soat oraliq)');
    v.bookFrom = f;
    v.bookTo = t;
  }
  if (Array.isArray(b.closedDays)) {
    const d = [...new Set(b.closedDays.map(Number).filter((x) => Number.isInteger(x) && x >= 0 && x <= 6))];
    if (d.length > 6) throw bad('Kamida bir kun ochiq bo\'lsin');
    v.closedDays = d;
  }
  if (Number.isInteger(v.bookFrom)) v.hours = v.open24 ? '24/7' : `${hh(v.bookFrom)}–${hh(v.bookTo)}`;
}
function savePhoto(v, data) {
  const m = /^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(data || ''));
  if (!m) throw bad('Rasm JPG, PNG yoki WEBP bo\'lsin');
  const buf = Buffer.from(m[2], 'base64');
  if (buf.length > 5 * 1024 * 1024) throw bad('Rasm 5 MB dan oshmasin');
  if ((v.photos || []).length >= 12) throw bad('Ko\'pi bilan 12 ta rasm');
  const file = `${v.id}-${uid('')}.${m[1] === 'jpeg' ? 'jpg' : m[1]}`;
  fs.writeFileSync(path.join(PHOTO_DIR, file), buf);
  (v.photos ||= []).push(`/venue/photos/${file}`);
  v.updatedAt = nowIso();
}
function dropPhoto(v, fileParam) {
  const file = path.basename(fileParam);
  v.photos = (v.photos || []).filter((p) => !p.endsWith('/' + file));
  fs.rmSync(path.join(PHOTO_DIR, file), { force: true });
}
function coverPhoto(v, fileParam) {
  const file = path.basename(fileParam);
  const p = (v.photos || []).find((x) => x.endsWith('/' + file));
  if (!p) throw notFound('Rasm topilmadi');
  v.photos = [p, ...v.photos.filter((x) => x !== p)];
}
function makeRooms(id, list) {
  return (Array.isArray(list) && list.length ? list : [{ name: 'Hot desk', type: 'hotdesk', capacity: 1, price: 120000 }]).slice(0, 20).map((r, i) => {
    if (!ROOM_TYPES.includes(r.type)) throw bad(`Xona turi noto'g'ri: ${r.type}`);
    const price = Math.max(10000, Math.round(Number(r.price) || 100000));
    return { id: `${id}-${i}`, venueId: id, name: String(r.name || 'Xona').trim().slice(0, 60), type: r.type, capacity: Math.max(1, Number(r.capacity) || 1), ...(r.type === 'hotdesk' ? { seats: Math.max(1, Number(r.seats) || 20) } : {}), equipment: Array.isArray(r.equipment) ? r.equipment.slice(0, 10) : ['Wi-Fi'], price };
  });
}
const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24);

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
      return db.data.venues.filter((v) => u.venueIds?.includes(v.id) || v.createdBy === u.sub);
    }],
    ['PATCH', '/partner/venues/:id', (ctx) => {
      const u = requireUser(ctx, 'partner');
      const v = ownVenue(u, ctx.params.id);
      const b = ctx.body;
      if (typeof b.hours === 'string') v.hours = b.hours.slice(0, 40);
      if (typeof b.description === 'string') v.description = b.description.slice(0, 600);
      if (typeof b.phone === 'string') v.phone = b.phone.slice(0, 30);
      if (typeof b.landmark === 'string') v.landmark = b.landmark.slice(0, 120);
      if (Array.isArray(b.features)) v.features = b.features.map((x) => String(x).trim().slice(0, 30)).filter(Boolean).slice(0, 20);
      for (const k of ['lat', 'lng']) if (Number.isFinite(b[k])) v[k] = b[k];
      applySchedule(v, b);
      if (Array.isArray(b.rooms)) for (const r of b.rooms) {
        const room = v.rooms.find((x) => x.id === r.id);
        if (!room) continue;
        if (typeof r.active === 'boolean') room.active = r.active;
        if (Number.isInteger(r.seats) && r.seats >= 1 && room.type === 'hotdesk') room.seats = r.seats;
      }
      // Narx va chegirma faqat admin tomonidan belgilanadi
      v.updatedAt = nowIso();
      db.save();
      emit('venue', { type: 'venue.updated', venueId: v.id, title: 'Filial sozlamalari o\'zgardi', body: v.name, actor: u.sub });
      return v;
    }],
    // Hamkor yangi (2-, 3-, 4- ...) filial qo'shadi: admin tekshiruvidan keyin mijozlarga ko'rinadi
    ['POST', '/partner/venues', async (ctx) => {
      const u = requireUser(ctx, 'partner');
      const b = ctx.body || {};
      const name = String(b.name || '').trim(), address = String(b.address || '').trim();
      if (name.length < 2 || address.length < 5) throw bad('Filial nomi va manzilini kiriting');
      const mine = db.data.venues.filter((v) => u.venueIds?.includes(v.id) || v.createdBy === u.sub);
      if (mine.length >= 50) throw bad('Filiallar soni chegarasi (50)');
      let id = slug(b.name) || uid('v');
      while (db.data.venues.some((v) => v.id === id)) id = `${slug(b.name).slice(0, 18) || 'v'}-${uid('').slice(0, 4)}`;
      const ref = mine[0];
      const v = {
        id, partner: ref?.partner || String(b.partner || name).slice(0, 80), partnerId: u.partnerId, name: name.slice(0, 80), district: String(b.district || '').slice(0, 60), address: address.slice(0, 160),
        landmark: String(b.landmark || '').slice(0, 120), metro: String(b.metro || '').slice(0, 60), lat: Number.isFinite(b.lat) ? b.lat : 41.3111, lng: Number.isFinite(b.lng) ? b.lng : 69.2797,
        hours: '09:00–21:00', open24: false, bookFrom: 9, bookTo: 21, closedDays: [], phone: String(b.phone || '').slice(0, 30), rating: 0, reviews: 0, verified: false, source: 'manual', autoConfirm: true, monthlyLimit: 10,
        kind: KINDS.includes(b.kind) ? b.kind : (ref?.kind || 'coworking'), discount: 10, discountSet: true, photos: [], features: Array.isArray(b.features) ? b.features.slice(0, 20) : [], description: String(b.description || '').slice(0, 1500),
        color: ref?.color || '#7C2086', rooms: makeRooms(id, b.rooms), status: 'pending', commission: ref?.commission || { credit: 0.2, card: 0.15 }, createdBy: u.sub, createdAt: nowIso(),
      };
      applySchedule(v, b);
      db.data.venues.push(v);
      db.save();
      await call(env.AUTH_URL, `/internal/users/${u.sub}/venues`, { method: 'POST', body: { venueId: id } }).catch((e) => console.error('[venue] auth', e.message));
      emit('venue', { type: 'venue.partner_created', venueId: id, severity: 'warn', title: 'Hamkor yangi filial qo\'shdi', body: `${v.name} (${v.partner}) — tekshiruv kutilmoqda`, actor: u.sub });
      return created(v);
    }],
    ['POST', '/partner/venues/:id/photos', (ctx) => {
      const u = requireUser(ctx, 'partner');
      const v = ownVenue(u, ctx.params.id);
      savePhoto(v, ctx.body.data);
      db.save();
      emit('venue', { type: 'venue.photo', venueId: v.id, title: 'Hamkor rasm qo\'shdi', body: v.name, actor: u.sub });
      return created(v);
    }],
    ['DELETE', '/partner/venues/:id/photos/:file', (ctx) => {
      const v = ownVenue(requireUser(ctx, 'partner'), ctx.params.id);
      dropPhoto(v, ctx.params.file);
      db.save();
      return v;
    }],
    ['POST', '/partner/venues/:id/photos/:file/cover', (ctx) => {
      const v = ownVenue(requireUser(ctx, 'partner'), ctx.params.id);
      coverPhoto(v, ctx.params.file);
      db.save();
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
        const changed = Math.abs(c - (v.commission?.credit ?? 0)) > 1e-9 || Math.abs(k - (v.commission?.card ?? 0)) > 1e-9;
        if (changed && a.adminRole !== 'owner') throw forbidden('Komissiyani faqat bosh administrator o\'zgartiradi');
        if (changed) emit('venue', { type: 'venue.commission', venueId: v.id, title: 'Komissiya o\'zgardi', body: `${v.name}: kirish ${Math.round(c * 100)}%, karta ${Math.round(k * 100)}%`, actor: a.sub });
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
      applySchedule(v, b);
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
        kind: KINDS.includes(b.kind) ? b.kind : 'coworking', discount: 10, discountSet: true, photos: [],
        features: b.features || [], description: b.description || '', color: b.color || '#7C2086', rooms, status: 'pending', commission: commissionFrom(a, b.commission), createdAt: nowIso(),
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
