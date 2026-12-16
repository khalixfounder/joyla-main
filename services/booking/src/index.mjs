// BOOKING SERVICE — bronlar, holatlar, QR, davomat bali, avtomatik muddatlar. O'z bazasi: booking/data/db.json
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { HttpError, bad, call, created, emit, env, forbidden, notFound, nowIso, requireInternal, requireUser, serve, store, uid } from './lib.mjs';

const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const db = store(dir, () => ({ bookings: [], counter: 1000, scores: {}, idem: {} }));
const FACES = path.join(process.env.DATA_DIR || path.join(dir, 'data'), 'faces');
fs.mkdirSync(FACES, { recursive: true });
// Face-control: "Keldim" bosilganda jonli selfi olinadi. FACE_API_URL berilsa — avtomatik biometrik solishtirish
// (masalan, o'z ML servisingiz yoki AWS Rekognition proksi). Bo'lmasa — hamkor skanerda ikkala rasmni ko'rib tasdiqlaydi.
const FACE_REQUIRED = process.env.FACE_REQUIRED !== '0';
// Demo rejim (MVP ko'rsatuvi): "Keldim" va kirish vaqt cheklovisiz
const DEMO = process.env.DEMO_MODE === '1';
const ARRIVE_BEFORE_MIN = 60;
const COIN_VALUE = 500;

const H = 3600e3, MIN = 60e3;
const RULES = { maxPerDay: 2, minLeadMin: Number(process.env.MIN_LEAD_MIN ?? 120), noShowLimit: 3, noShowBanDays: 14, maxAheadDays: 90, holdMin: 15, pendingMin: 15, graceMin: 15, earlyMin: 30, qrWindowSec: 30 };
const ACTIVE = ['hold', 'pending', 'confirmed', 'checked_in'];
const SCORE = { start: 40, visit: 4, cancel: -1, late: -3, noShow: -15 };
const level = (s) => (s >= 31 ? { id: 'ideal', maxActive: 5 } : s >= 6 ? { id: 'stable', maxActive: 3 } : { id: 'unstable', maxActive: 1 });
const score = (uidv) => db.data.scores[uidv] ?? SCORE.start;
const addScore = (uidv, d) => (db.data.scores[uidv] = Math.max(0, Math.min(100, score(uidv) + d)));

// ---------- Narx (TZ 9.1, 10.3) ----------
const isDaily = (t) => ['hotdesk', 'office', 'daypass'].includes(t);
const tz = (d) => new Date(d.getTime() + 5 * H); // Toshkent UTC+5
const isPeak = (d) => {
  const t = tz(d), day = t.getUTCDay(), h = t.getUTCHours();
  return day !== 0 && day !== 6 && ((h >= 10 && h < 13) || (h >= 17 && h < 20));
};
const perUnit = (room, peak) => {
  switch (room.type) {
    case 'meeting': return room.capacity <= 6 ? (peak ? 2 : 1) : peak ? 3 : 2;
    case 'hotdesk': return peak ? 3 : 2;
    case 'office': return peak ? 5 : 4;
    case 'hall': return peak ? 6 : 5;
    default: return 1;
  }
};
function baseQuote(room, start, hours) {
  if (isDaily(room.type)) {
    const wd = ![0, 6].includes(tz(start).getUTCDay());
    return { credits: perUnit(room, wd), amount: room.price };
  }
  let credits = 0, amount = 0;
  for (let i = 0; i < hours; i++) {
    const p = isPeak(new Date(start.getTime() + i * H));
    credits += perUnit(room, p);
    amount += p ? room.price : Math.round((room.price * 0.85) / 1000) * 1000;
  }
  return { credits, amount };
}
/** Admin belgilagan zona chegirmasi (0–50%) kirish va so'mga qo'llanadi */
function quote(room, start, hours, discount = 0) {
  const q = baseQuote(room, start, hours);
  const d = Math.max(0, Math.min(50, Number(discount) || 0));
  return {
    credits: Math.max(1, Math.floor((q.credits * (100 - d)) / 100)), // mijoz foydasiga pastga yaxlitlanadi
    amount: Math.round((q.amount * (100 - d)) / 100 / 1000) * 1000,
    fullCredits: q.credits, fullAmount: q.amount, discount: d,
  };
}
// TZ 12.1
function refundRule(start, at = Date.now()) {
  const h = (+new Date(start) - at) / H;
  if (h > 24) return { creditPct: 100, moneyPct: 100, late: false };
  if (h >= 6) return { creditPct: 100, moneyPct: 80, late: false };
  if (h >= 2) return { creditPct: 50, moneyPct: 50, late: true };
  return { creditPct: 0, moneyPct: 0, late: true };
}

// ---------- QR (imzolangan, 30 soniyalik oyna) ----------
const qrSig = (id, w) => crypto.createHmac('sha256', env.QR_SECRET).update(`${id}.${w}`).digest('base64url').slice(0, 10);
const qrWindow = (t = Date.now()) => Math.floor(t / (RULES.qrWindowSec * 1000));
const qrToken = (b) => {
  const w = qrWindow();
  return `JOYLA2.${b.id}.${w}.${qrSig(b.id, w)}`;
};

const find = (id) => {
  const b = db.data.bookings.find((x) => x.id === id);
  if (!b) throw notFound('Bron topilmadi');
  return b;
};
const set = (b, patch) => Object.assign(b, patch, { updatedAt: nowIso() });
const ownVenue = (u, venueId) => {
  if (!u.venueIds?.includes(venueId)) throw forbidden('Bu filial sizga biriktirilmagan');
};

async function refund(b, pct, moneyPct, reason) {
  const credits = b.payment === 'credit' ? Math.floor((b.credits * pct) / 100) : 0;
  const amount = b.payment === 'card' && b.paid ? Math.round((b.amount * moneyPct) / 100) : 0;
  const coins = b.payment === 'coins' ? Math.floor(((b.coins || 0) * moneyPct) / 100) : 0;
  if (coins > 0) await call(env.PAYMENT_URL, '/internal/coins/refund', { method: 'POST', body: { userId: b.userId, bookingId: b.id, amount: coins, reason } });
  if (credits > 0) await call(env.PAYMENT_URL, '/internal/credits/refund', { method: 'POST', body: { userId: b.userId, bookingId: b.id, credits, reason } });
  if (amount > 0) await call(env.PAYMENT_URL, '/internal/refunds', { method: 'POST', body: { userId: b.userId, bookingId: b.id, amount, reason } });
  return { credits, amount };
}
async function accrue(b) {
  if (b.accrued) return;
  if (b.payment === 'card' && !b.paid) return;
  await call(env.PAYMENT_URL, '/internal/earnings', { method: 'POST', body: { bookingId: b.id, number: b.number, venueId: b.venueId, payment: b.payment, credits: b.credits, amount: b.amount, coins: b.coins, at: nowIso() } });
  b.accrued = true;
}
const notifyClient = (b, title, body) => emit('booking', { type: 'booking.client', userId: b.userId, venueId: b.venueId, bookingId: b.id, title, body });

// ---------- Avtomatik muddatlar ----------
async function sweep() {
  const t = Date.now();
  let dirty = false;
  for (const b of db.data.bookings) {
    try {
      if (b.status === 'confirmed' && !b.reminded30 && +new Date(b.start) - t <= 30 * MIN && +new Date(b.start) > t) {
        b.reminded30 = true;
        const hm = new Date(+new Date(b.start) + 5 * H).toISOString().slice(11, 16);
        notifyClient(b, '⏰ 30 daqiqadan keyin bron', `#${b.number} · ${b.venueName}, ${hm}. Yetib kelgach "Keldim" ni bosing.`);
        dirty = true;
      }
      if (b.status === 'hold' && t > +new Date(b.holdUntil)) {
        set(b, { status: 'expired' });
        notifyClient(b, `Bron #${b.number} bekor bo'ldi`, '15 daqiqada to\'lov qilinmadi.');
        dirty = true;
      } else if (b.status === 'pending' && t > +new Date(b.pendingUntil)) {
        const r = await refund(b, 100, 100, 'Hamkor tasdiqlamadi');
        set(b, { status: 'rejected', rejectReason: 'Hamkor 15 daqiqada javob bermadi', cancelledBy: 'system', refundCredits: r.credits, refundAmount: r.amount });
        notifyClient(b, `Bron #${b.number} tasdiqlanmadi`, 'To\'liq qaytarildi. Yaqin muqobil joylarni ko\'ring.');
        emit('booking', { type: 'booking.auto_rejected', venueId: b.venueId, title: 'Avto-rad: hamkor javob bermadi', body: `#${b.number}`, severity: 'warn' });
        dirty = true;
      } else if (b.status === 'checked_in' && t > +new Date(b.end)) {
        set(b, { status: 'completed' });
        dirty = true;
      } else if (b.status === 'confirmed' && t > +new Date(b.end)) {
        set(b, { status: 'no_show' });
        addScore(b.userId, SCORE.noShow);
        await accrue(b);
        notifyClient(b, `Bron #${b.number}: kelmadingiz`, 'Kirish qaytarilmaydi. Davomat bali pasaydi.');
        dirty = true;
      }
    } catch (e) {
      console.error('[booking] sweep', b.id, e.message);
    }
  }
  if (dirty) db.save();
}
setInterval(sweep, 10_000);

// ---------- Yaratish ----------
async function createBooking(u, body, idemKey) {
  if (idemKey && db.data.idem[idemKey]) return find(db.data.idem[idemKey]);
  const { roomId, payment } = body;
  const hours = Math.max(1, Math.min(12, Number(body.hours) || 1));
  const start = new Date(body.start);
  if (isNaN(+start)) throw bad('Boshlanish vaqti noto\'g\'ri');
  if (!['credit', 'card', 'coins'].includes(payment)) throw bad('To\'lov turi noto\'g\'ri');
  if (+start < Date.now() + RULES.minLeadMin * MIN - 5 * MIN) throw bad(RULES.minLeadMin >= 60 ? `Bron kamida ${RULES.minLeadMin / 60} soat oldin qilinadi` : 'O\'tgan vaqtga bron qilib bo\'lmaydi', 'too_soon');
  if (+start > Date.now() + RULES.maxAheadDays * 864e5) throw bad('90 kundan uzoqqa bron qilib bo\'lmaydi');

  const { room, venue } = await call(env.VENUE_URL, `/internal/rooms/${encodeURIComponent(roomId)}`);
  if (venue.status !== 'active' || room.active === false) throw bad('Bu joy hozir bron qabul qilmaydi');
  const end = new Date(start.getTime() + (isDaily(room.type) ? Math.min(hours, 14) : hours) * H);
  // Hamkor belgilagan bron soatlari (masalan 09:00–21:00) va dam olish kunlari
  if (Number.isInteger(venue.bookFrom) && Number.isInteger(venue.bookTo)) {
    const ts = tz(start), sh = ts.getUTCHours() + ts.getUTCMinutes() / 60;
    const eh = sh + (+end - +start) / H;
    if ((venue.closedDays || []).includes(ts.getUTCDay())) throw bad('Bu kuni filial bron qabul qilmaydi', 'closed_day');
    if (sh < venue.bookFrom || sh >= venue.bookTo) throw bad(`Bron faqat ${String(venue.bookFrom).padStart(2, '0')}:00–${String(venue.bookTo).padStart(2, '0')}:00 oralig'ida`, 'out_of_hours');
    if (!isDaily(room.type) && eh > venue.bookTo) throw bad(`Bron ${String(venue.bookTo).padStart(2, '0')}:00 gacha tugashi kerak`, 'out_of_hours');
  }

  // Limitlar (1Fit modeli)
  const all = db.data.bookings.filter((b) => b.userId === u.sub);
  // Ketma-ket 3 marta kelmagan — 14 kun cheklov (TZ 12.3)
  const finished = all.filter((b) => ['no_show', 'checked_in', 'completed'].includes(b.status)).sort((a, b2) => +new Date(b2.start) - +new Date(a.start)).slice(0, RULES.noShowLimit);
  if (finished.length === RULES.noShowLimit && finished.every((b) => b.status === 'no_show') && +new Date(finished[0].start) + RULES.noShowBanDays * 864e5 > Date.now())
    throw forbidden(`Ketma-ket ${RULES.noShowLimit} marta kelmagansiz. Bron ${RULES.noShowBanDays} kunga cheklangan`);
  const mine = all.filter((b) => ACTIVE.includes(b.status) && +new Date(b.end) > Date.now());
  const lv = level(score(u.sub));
  if (mine.length >= lv.maxActive) throw bad(`Davomat darajangizda bir vaqtda ${lv.maxActive} ta faol bron mumkin`, 'limit_active');
  const sameDay = (a, b2) => tz(new Date(a)).toISOString().slice(0, 10) === tz(new Date(b2)).toISOString().slice(0, 10);
  const today = all.filter((b) => !['cancelled', 'rejected', 'expired'].includes(b.status) && sameDay(b.start, start));
  if (today.length >= RULES.maxPerDay) throw bad('Kuniga ko\'pi bilan 2 ta bron', 'limit_day');
  if (today.some((b) => b.venueId === venue.id)) throw bad('Bir joyga kuniga bitta bron', 'limit_venue_day');

  // Bandlik: boshqa bronlar va hamkor bloklari
  const overlapping = db.data.bookings.filter((b) => b.roomId === roomId && ACTIVE.includes(b.status) && +new Date(b.start) < +end && +new Date(b.end) > +start);
  if (room.type === 'hotdesk') {
    // Kutubxona / open space: o'rinlar soni bilan cheklangan
    if (overlapping.length >= (room.seats || 20)) throw new HttpError(409, 'Bu kunga bo\'sh o\'rin qolmadi. Boshqa kunni tanlang', 'seats_full');
  } else if (overlapping.length && !isDaily(room.type)) throw new HttpError(409, 'Bu vaqt hozirgina band bo\'ldi. Boshqa vaqtni tanlang', 'slot_taken');
  else if (overlapping.length) throw new HttpError(409, 'Bu kunga xona band', 'slot_taken');
  const blocks = await call(env.VENUE_URL, `/internal/blocks?roomId=${encodeURIComponent(roomId)}&from=${start.toISOString()}&to=${end.toISOString()}`);
  if (blocks.length) throw new HttpError(409, 'Hamkor bu vaqtni yopgan', 'slot_blocked');

  const q = quote(room, start, hours, venue.discount);
  // Token ichidagi ism eskirgan bo'lishi mumkin (profil keyin to'ldiriladi) — auth-servisdan joriy ismni olamiz
  const who = await call(env.AUTH_URL, `/internal/users/${u.sub}`, { timeout: 1500 }).catch(() => null);
  const b = {
    id: uid('bk_'), number: ++db.data.counter, userId: u.sub, clientName: who?.name || u.name || 'Mijoz', clientPhone: who?.phone, venueId: venue.id, venueName: venue.name, roomId, roomName: room.name, roomType: room.type,
    start: start.toISOString(), end: end.toISOString(), hours, payment, credits: payment === 'credit' ? q.credits : 0, amount: payment === 'card' ? q.amount : 0, discount: q.discount,
    coins: payment === 'coins' ? Math.max(1, Math.ceil(q.amount / COIN_VALUE)) : 0,
    fullCredits: payment === 'credit' ? q.fullCredits : 0, fullAmount: payment === 'card' ? q.fullAmount : 0,
    status: 'hold', paid: false, createdAt: nowIso(),
  };

  if (payment === 'credit') {
    // Oylik tashrif limiti (joy bo'yicha, abonement davrida)
    const w = await call(env.PAYMENT_URL, `/internal/wallets/${u.sub}`);
    if (!w.active) throw new HttpError(402, 'Faol abonement yo\'q', 'no_abonement');
    if (w.frozen) throw new HttpError(402, 'Abonement muzlatilgan', 'frozen');
    const visits = db.data.bookings.filter((x) => x.userId === u.sub && x.venueId === venue.id && x.payment === 'credit' && ['pending', 'confirmed', 'checked_in', 'completed', 'no_show'].includes(x.status) && +new Date(x.start) >= +new Date(w.periodStart)).length;
    if (visits >= venue.monthlyLimit) throw bad(`Bu joyga davr limiti tugadi (${venue.monthlyLimit} ta). Limit ${w.periodEnd.slice(0, 10)} da yangilanadi`, 'limit_venue_period');
    await call(env.PAYMENT_URL, '/internal/credits/reserve', { method: 'POST', body: { userId: u.sub, bookingId: b.id, credits: b.credits, note: `Bron #${b.number} · ${venue.name}` } });
    b.paid = true;
    b.status = 'confirmed'; // to'liq onlayn: hamkor tasdig'i kutilmaydi
  } else if (payment === 'coins') {
    // Bepul kirish: hamjamiyatda yig'ilgan coinlar bilan
    await call(env.PAYMENT_URL, '/internal/coins/spend', { method: 'POST', body: { userId: u.sub, amount: b.coins, bookingId: b.id, reason: `Bron #${b.number} · ${venue.name}` } });
    b.paid = true;
    b.status = 'confirmed';
  } else {
    b.holdUntil = new Date(Date.now() + RULES.holdMin * MIN).toISOString();
  }
  db.data.bookings.push(b);
  if (idemKey) db.data.idem[idemKey] = b.id;
  db.save();
  emit('booking', { type: 'booking.created', venueId: b.venueId, bookingId: b.id, title: b.status === 'pending' ? `Yangi so'rov #${b.number}` : `Yangi bron #${b.number}`, body: `${b.roomName} · ${b.payment === 'credit' ? b.credits + ' kirish' : b.payment === 'coins' ? b.coins + ' coin' : b.amount + ' so\'m'}`, audience: 'partner' });
  if (b.status === 'confirmed') notifyClient(b, `Bron #${b.number} tasdiqlandi`, `${venue.name} · ${room.name}`);
  return b;
}

serve({
  name: 'booking',
  port: Number(process.env.PORT || 4003),
  routes: [
    ['GET', '/config', () => ({ demo: DEMO, arriveBeforeMin: ARRIVE_BEFORE_MIN, minLeadMin: RULES.minLeadMin })],
    // --- Ommaviy: haqiqiy bandlik (shaxsiy ma'lumotsiz) ---
    ['GET', '/availability', ({ query }) => {
      const f = +new Date(query.from || Date.now()), t = +new Date(query.to || Date.now() + 864e5);
      if (!query.venueId) throw bad('venueId kerak');
      return db.data.bookings
        .filter((b) => b.venueId === query.venueId && ACTIVE.includes(b.status) && +new Date(b.start) < t && +new Date(b.end) > f)
        .map((b) => ({ roomId: b.roomId, start: b.start, end: b.end }));
    }],

    // Barcha joylar bo'yicha bandlik (qidiruvda vaqt filtri uchun), shaxsiy ma'lumotsiz
    ['GET', '/availability/all', ({ query }) => {
      const f = +new Date(query.from || Date.now()), t = +new Date(query.to || Date.now() + 7 * 864e5);
      if (t - f > 31 * 864e5) throw bad('Oraliq 31 kundan oshmasin');
      return db.data.bookings
        .filter((b) => ACTIVE.includes(b.status) && +new Date(b.start) < t && +new Date(b.end) > f)
        .map((b) => ({ venueId: b.venueId, roomId: b.roomId, start: b.start, end: b.end }));
    }],
    // Narxni oldindan hisoblash (chegirma bilan)
    ['GET', '/quote', async ({ query }) => {
      const { room, venue } = await call(env.VENUE_URL, `/internal/rooms/${encodeURIComponent(query.roomId || '')}`);
      const start = new Date(query.start || Date.now());
      if (isNaN(+start)) throw bad('Vaqt noto\'g\'ri');
      return quote(room, start, Math.max(1, Math.min(12, Number(query.hours) || 1)), venue.discount);
    }],

    // --- Mijoz ---
    ['POST', '/bookings', async (ctx) => created(await createBooking(requireUser(ctx, 'client'), ctx.body, ctx.headers['idempotency-key']))],
    ['GET', '/bookings/my', (ctx) => {
      const u = requireUser(ctx, 'client');
      return { bookings: db.data.bookings.filter((b) => b.userId === u.sub).sort((a, b) => +new Date(b.start) - +new Date(a.start)), score: score(u.sub), level: level(score(u.sub)) };
    }],
    ['GET', '/bookings/:id', (ctx) => {
      const u = requireUser(ctx, 'client');
      const b = find(ctx.params.id);
      if (b.userId !== u.sub) throw forbidden();
      return b;
    }],
    ['GET', '/bookings/:id/qr', (ctx) => {
      const u = requireUser(ctx, 'client');
      const b = find(ctx.params.id);
      if (b.userId !== u.sub) throw forbidden();
      if (!['confirmed', 'checked_in'].includes(b.status)) throw bad('QR faqat tasdiqlangan bron uchun');
      if (FACE_REQUIRED && b.status === 'confirmed' && !b.arrivedAt) throw new HttpError(403, 'Avval "Keldim" ni bosing va face-controldan o\'ting', 'face_required');
      const w = qrWindow();
      return { token: qrToken(b), validUntil: new Date((w + 1) * RULES.qrWindowSec * 1000).toISOString() };
    }],
    // "Keldim": jonli selfi (face-control). Muvaffaqiyatli bo'lsa QR ochiladi.
    ['POST', '/bookings/:id/arrive', async (ctx) => {
      const u = requireUser(ctx, 'client');
      const b = find(ctx.params.id);
      if (b.userId !== u.sub) throw forbidden();
      if (b.status !== 'confirmed') throw bad('Faqat tasdiqlangan bron uchun');
      const t = Date.now();
      if (!DEMO && t < +new Date(b.start) - ARRIVE_BEFORE_MIN * MIN) throw bad('"Keldim" bron boshlanishidan 1 soat oldin ochiladi', 'too_early');
      if (t > +new Date(b.end)) throw bad('Bron muddati o\'tgan');
      const m = /^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(ctx.body.selfie || ''));
      if (!m) throw bad('Selfi kerak: kamerani yoqib yuzingizni ramkaga to\'g\'rilang', 'selfie_required');
      const buf = Buffer.from(m[2], 'base64');
      if (buf.length < 2000) throw bad('Rasm juda xira yoki bo\'sh. Yorug\' joyda qayta urinib ko\'ring', 'selfie_bad');
      if (buf.length > 3 * 1024 * 1024) throw bad('Rasm juda katta');
      const file = `${b.id}-${uid('')}.jpg`;
      fs.writeFileSync(path.join(FACES, file), buf);
      // Mijozning mos yuz namunasi (profil) — birinchi marta bo'lsa shu selfi namuna bo'ladi
      const ref = await call(env.AUTH_URL, `/internal/users/${u.sub}/face`, { timeout: 2000 }).catch(() => null);
      let face = { status: 'captured', method: 'partner', at: nowIso() };
      if (!ref?.face) {
        await call(env.AUTH_URL, `/internal/users/${u.sub}/face`, { method: 'POST', body: { face: ctx.body.selfie } }).catch(() => {});
        face = { ...face, enrolled: true };
      } else if (process.env.FACE_API_URL) {
        try {
          const r = await fetch(process.env.FACE_API_URL, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ reference: ref.face, probe: ctx.body.selfie }), signal: AbortSignal.timeout(6000) });
          const j = await r.json();
          face = { status: j.match ? 'matched' : 'mismatch', method: 'auto', score: j.score, at: nowIso() };
        } catch {
          face = { ...face, note: 'Avto-tekshiruv javob bermadi — hamkor tekshiradi' };
        }
        if (face.status === 'mismatch') {
          fs.rmSync(path.join(FACES, file), { force: true });
          throw new HttpError(403, 'Yuz profil rasmiga mos kelmadi. Qayta urinib ko\'ring yoki qabulxonaga murojaat qiling', 'face_mismatch');
        }
      }
      if (b.selfie) fs.rmSync(path.join(FACES, b.selfie), { force: true });
      set(b, { arrivedAt: nowIso(), selfie: file, face });
      db.save();
      emit('booking', { type: 'booking.arrived', venueId: b.venueId, bookingId: b.id, title: `Mijoz keldi #${b.number}`, body: `${b.clientName} · face-control o'tdi`, audience: 'partner' });
      return b;
    }],
    ['POST', '/bookings/:id/cancel', async (ctx) => {
      const u = requireUser(ctx, 'client');
      const b = find(ctx.params.id);
      if (b.userId !== u.sub) throw forbidden();
      if (!['hold', 'pending', 'confirmed'].includes(b.status)) throw bad('Bu bronni bekor qilib bo\'lmaydi');
      const rule = b.status === 'pending' || b.status === 'hold' ? { creditPct: 100, moneyPct: 100, late: false } : refundRule(b.start);
      const r = await refund(b, rule.creditPct, rule.moneyPct, 'Mijoz bekor qildi');
      set(b, { status: 'cancelled', cancelledBy: 'client', refundCredits: r.credits, refundAmount: r.amount });
      addScore(u.sub, rule.late ? SCORE.late : SCORE.cancel);
      db.save();
      emit('booking', { type: 'booking.cancelled', venueId: b.venueId, bookingId: b.id, title: `Bron #${b.number} bekor qilindi`, body: 'Mijoz tomonidan', audience: 'partner' });
      return b;
    }],

    // --- Hamkor ---
    ['GET', '/partner/bookings', (ctx) => {
      const u = requireUser(ctx, 'partner');
      const { venueId, from, to } = ctx.query;
      ownVenue(u, venueId);
      const f = from ? +new Date(from) : 0, t = to ? +new Date(to) : Infinity;
      return db.data.bookings.filter((b) => b.venueId === venueId && b.status !== 'hold' && +new Date(b.end) > f && +new Date(b.start) < t).sort((a, b) => +new Date(a.start) - +new Date(b.start));
    }],
    ['POST', '/partner/bookings/:id/confirm', (ctx) => {
      const u = requireUser(ctx, 'partner');
      const b = find(ctx.params.id);
      ownVenue(u, b.venueId);
      if (b.status !== 'pending') throw bad('Bron tasdiq kutmayapti');
      set(b, { status: 'confirmed', confirmedBy: u.sub, pendingUntil: undefined });
      db.save();
      notifyClient(b, `Bron #${b.number} tasdiqlandi`, `${b.venueName}. QR kod ilovada.`);
      return b;
    }],
    ['POST', '/partner/bookings/:id/reject', async (ctx) => {
      const u = requireUser(ctx, 'partner');
      const b = find(ctx.params.id);
      ownVenue(u, b.venueId);
      if (!['pending', 'confirmed'].includes(b.status)) throw bad('Bu bronni rad etib bo\'lmaydi');
      const reason = String(ctx.body.reason || '').trim();
      if (reason.length < 3) throw bad('Sababni yozing');
      const r = await refund(b, 100, 100, `Hamkor rad etdi: ${reason}`);
      set(b, { status: 'rejected', rejectReason: reason, cancelledBy: 'partner', refundCredits: r.credits, refundAmount: r.amount });
      db.save();
      notifyClient(b, `Bron #${b.number} rad etildi`, `Sabab: ${reason}. To'liq qaytarildi.`);
      emit('booking', { type: 'booking.partner_rejected', venueId: b.venueId, title: 'Hamkor bronni rad etdi', body: `#${b.number}: ${reason}`, severity: 'warn' });
      return b;
    }],
    ['POST', '/partner/bookings/:id/checkin', async (ctx) => {
      const u = requireUser(ctx, 'partner');
      const b = find(ctx.params.id);
      ownVenue(u, b.venueId);
      return checkIn(b, u);
    }],
    ['POST', '/partner/bookings/:id/noshow', async (ctx) => {
      const u = requireUser(ctx, 'partner');
      const b = find(ctx.params.id);
      ownVenue(u, b.venueId);
      if (b.status !== 'confirmed') throw bad('Faqat tasdiqlangan bron');
      if (Date.now() < +new Date(b.start) + RULES.graceMin * MIN) throw bad('Bron boshlanganidan 15 daqiqa o\'tgach belgilash mumkin');
      set(b, { status: 'no_show', markedBy: u.sub });
      addScore(b.userId, SCORE.noShow);
      await accrue(b);
      db.save();
      notifyClient(b, `Bron #${b.number}: kelmadingiz`, 'Kirish qaytarilmaydi.');
      return b;
    }],
    ['POST', '/partner/scan', async (ctx) => {
      const u = requireUser(ctx, 'partner');
      const { token, venueId } = ctx.body;
      ownVenue(u, venueId);
      const raw = String(token || '').trim();
      let b;
      const parts = raw.split('.');
      if (parts[0] === 'JOYLA2' && parts.length === 4) {
        const [, id, w, sig] = parts;
        const cur = qrWindow();
        if (qrSig(id, w) !== sig) return { ok: false, error: 'QR soxta yoki buzilgan' };
        if (!(Number(w) === cur || Number(w) === cur - 1)) return { ok: false, error: 'QR eskirgan (skrinshot?). Mijoz ilovani qayta ochsin' };
        b = db.data.bookings.find((x) => x.id === id);
      } else if (/^#?\d{3,7}$/.test(raw)) {
        b = db.data.bookings.find((x) => x.number === Number(raw.replace('#', '')));
      } else return { ok: false, error: 'Bu Joyla QR kodi emas' };
      if (!b) return { ok: false, error: 'Bron topilmadi' };
      if (b.venueId !== venueId) return { ok: false, error: `Bu bron boshqa filialniki: ${b.venueName}`, booking: b };
      if (ctx.body.preview) {
        // Hamkor avval mijozni ko'radi (profil rasmi + "Keldim" selfisi), keyin "Qabul qilish" ni bosadi
        if (b.status !== 'confirmed') return { ok: false, error: b.status === 'checked_in' ? 'Mijoz allaqachon kirgan' : `Bron holati: ${b.status}`, booking: b };
        return { ok: true, preview: true, booking: b, faces: await faces(b) };
      }
      try {
        return { ok: true, booking: await checkIn(b, u) };
      } catch (e) {
        return { ok: false, error: e.message, booking: b };
      }
    }],

    // --- Admin ---
    ['GET', '/admin/bookings', (ctx) => {
      requireUser(ctx, 'admin');
      const { status, venueId, q, userId } = ctx.query;
      let list = db.data.bookings;
      if (userId) list = list.filter((b) => b.userId === userId);
      if (status) list = list.filter((b) => b.status === status);
      if (venueId) list = list.filter((b) => b.venueId === venueId);
      if (q) list = list.filter((b) => `${b.number} ${b.clientName} ${b.venueName}`.toLowerCase().includes(q.toLowerCase()));
      return list.slice().sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt)).slice(0, 500);
    }],
    ['POST', '/admin/bookings/:id/cancel', async (ctx) => {
      const a = requireUser(ctx, 'admin');
      const b = find(ctx.params.id);
      if (!['hold', 'pending', 'confirmed'].includes(b.status)) throw bad('Bu bronni bekor qilib bo\'lmaydi');
      const r = await refund(b, 100, 100, 'Joyla operatori bekor qildi');
      set(b, { status: 'cancelled', cancelledBy: 'admin', refundCredits: r.credits, refundAmount: r.amount });
      db.save();
      notifyClient(b, `Bron #${b.number} bekor qilindi`, 'Operator tomonidan. To\'liq qaytarildi.');
      emit('booking', { type: 'booking.admin_cancel', venueId: b.venueId, title: 'Operator bronni bekor qildi', body: `#${b.number}`, actor: a.sub });
      return b;
    }],

    // --- Ichki ---
    ['POST', '/internal/bookings/:id/paid', (ctx) => {
      requireInternal(ctx);
      const b = find(ctx.params.id);
      if (b.paid) return b; // idempotent
      if (b.status !== 'hold') throw bad('Bron to\'lov kutmayapti', 'not_hold');
      set(b, { paid: true, status: 'confirmed', holdUntil: undefined });
      db.save();
      emit('booking', { type: 'booking.paid', venueId: b.venueId, bookingId: b.id, title: `Karta bilan bron #${b.number}`, body: `${b.roomName} · ${b.amount} so'm`, audience: 'partner' });
      notifyClient(b, `Bron #${b.number} tasdiqlandi`, `${b.venueName} · ${b.roomName}`);
      return b;
    }],
    ['GET', '/internal/bookings/:id', (ctx) => {
      requireInternal(ctx);
      return find(ctx.params.id);
    }],
    ['GET', '/admin/clients', (ctx) => {
      requireUser(ctx, 'admin');
      const out = {};
      for (const b of db.data.bookings) {
        const r = (out[b.userId] ||= { bookings: 0, active: 0, completed: 0, noShow: 0, cancelled: 0, credits: 0, last: null });
        r.bookings++;
        if (['hold', 'pending', 'confirmed', 'checked_in'].includes(b.status)) r.active++;
        if (b.status === 'completed') r.completed++;
        if (b.status === 'no_show') r.noShow++;
        if (b.status === 'cancelled') r.cancelled++;
        if (b.payment === 'credit' && !['cancelled', 'rejected', 'expired'].includes(b.status)) r.credits += b.credits || 0;
        if (!r.last || b.createdAt > r.last.createdAt) r.last = { number: b.number, venueName: b.venueName, roomName: b.roomName, start: b.start, status: b.status, createdAt: b.createdAt };
      }
      return out;
    }],
    ['GET', '/admin/stats', (ctx) => (requireUser(ctx, 'admin'), stats())],
    ['GET', '/internal/stats', (ctx) => (requireInternal(ctx), stats())],
  ],
});

function stats() {
      const all = db.data.bookings;
      const by = (s) => all.filter((b) => b.status === s).length;
      const days = Array.from({ length: 14 }, (_, i) => {
        const d = new Date(Date.now() - (13 - i) * 864e5).toISOString().slice(0, 10);
        return { day: d, count: all.filter((b) => b.createdAt.slice(0, 10) === d).length };
      });
      const perVenue = {};
      for (const b of all) perVenue[b.venueId] = (perVenue[b.venueId] || 0) + 1;
      return { total: all.length, active: all.filter((b) => ACTIVE.includes(b.status)).length, completed: by('completed') + by('checked_in'), noShow: by('no_show'), cancelled: by('cancelled'), rejected: by('rejected'), pending: by('pending'), days, perVenue };
}

async function checkIn(b, u) {
  const t = Date.now();
  if (b.status === 'checked_in') throw bad('Mijoz allaqachon kirgan');
  if (b.status === 'pending') throw bad('Bron hali tasdiqlanmagan');
  if (b.status !== 'confirmed') throw bad(`Bron holati: ${b.status}`);
  if (!DEMO && t < +new Date(b.start) - RULES.earlyMin * MIN) throw bad('Juda erta. Kirish bron boshlanishidan 30 daqiqa oldin ochiladi');
  if (t > +new Date(b.end)) throw bad('Bron muddati o\'tgan');
  set(b, { status: 'checked_in', checkedInAt: nowIso(), checkedInBy: u.sub });
  addScore(b.userId, SCORE.visit);
  await accrue(b);
  db.save();
  notifyClient(b, 'Xush kelibsiz!', `${b.venueName}. Yaxshi ish kuni! +10 ⭐ +15 coin`);
  call(env.SOCIAL_URL, '/internal/award', { method: 'POST', body: { userId: b.userId, stars: 10, coins: 15, reason: `Tashrif: ${b.venueName}`, name: b.clientName } }).catch(() => {});
  emit('booking', { type: 'booking.checkin', venueId: b.venueId, bookingId: b.id, title: `Kirish #${b.number}`, body: `${b.clientName} · ${b.roomName}` });
  return b;
}

async function faces(b) {
  const out = { reference: null, arrival: null, face: b.face || null, arrivedAt: b.arrivedAt || null };
  if (b.selfie && fs.existsSync(path.join(FACES, b.selfie))) out.arrival = 'data:image/jpeg;base64,' + fs.readFileSync(path.join(FACES, b.selfie)).toString('base64');
  const ref = await call(env.AUTH_URL, `/internal/users/${b.userId}/face`, { timeout: 2000 }).catch(() => null);
  out.reference = ref?.face || null;
  return out;
}
