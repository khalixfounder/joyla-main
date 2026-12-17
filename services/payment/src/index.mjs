// PAYMENT SERVICE — tariflar, abonementlar, kirish hamyoni, tranzaksiyalar (Click/Payme/Uzcard),
// webhook'lar (idempotent), hamkor daromadlari va to'lovlari. O'z bazasi: payment/data/db.json
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { HttpError, bad, call, created, emit, env, forbidden, notFound, nowIso, requireInternal, requireUser, serve, store, uid } from './lib.mjs';

const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DAY = 864e5, PERIOD = 30 * DAY, CARRY = 30 * DAY;
const CREDIT_VALUE = 50_000;
const PROVIDERS = {
  click: { name: 'Click', secret: process.env.CLICK_SECRET || 'click-dev', fee: 0.01 },
  payme: { name: 'Payme', secret: process.env.PAYME_SECRET || 'payme-dev', fee: 0.01 },
  uzcard: { name: 'Uzcard', secret: process.env.UZCARD_SECRET || 'uzcard-dev', fee: 0.008 },
  humo: { name: 'Humo', secret: process.env.HUMO_SECRET || 'humo-dev', fee: 0.008 },
  alif: { name: 'Alif Nasiya', secret: process.env.ALIF_SECRET || 'alif-dev', fee: 0.03 },
  uzum: { name: 'Uzum Nasiya', secret: process.env.UZUM_SECRET || 'uzum-dev', fee: 0.03 },
};

const db = store(dir, () => ({
  tiers: [
    { id: 'start', name: 'Start', monthPrice: 300000, credits: 5 },
    { id: 'pro', name: 'Pro', monthPrice: 600000, credits: 12 },
    { id: 'business', name: 'Business', monthPrice: 1200000, credits: 30 },
  ],
  durations: [
    { months: 1, discount: 0, freezeDays: 0, guests: 0, installment: false },
    { months: 3, discount: 0.1, freezeDays: 14, guests: 1, installment: true },
    { months: 6, discount: 0.15, freezeDays: 21, guests: 2, installment: true },
    { months: 12, discount: 0.25, freezeDays: 30, guests: 2, installment: true },
  ],
  promos: { CSPACE: 15, JOYSPACE10: 10 },
  abonements: [],
  lots: [],
  ledger: [],
  transactions: [],
  earnings: [],
  payouts: [],
  webhookLog: {},
  cards: [],
}));
const D = () => db.data;
D().coins ||= {};
// Brend: Joyla → JoySpace (saqlangan ma'lumotlar uchun)
if (D().promos?.JOYLA10 != null && D().promos.JOYSPACE10 == null) { D().promos.JOYSPACE10 = D().promos.JOYLA10; delete D().promos.JOYLA10; }
for (const t of D().tiers || []) if (t.name === 'Joyla obuna') t.name = 'JoySpace obuna';
db.save();
// Model: kirish paketlari (kredit) yo'q. JoySpace obunasi muddatli, bir marta to'lanadi;
// faol obuna davomida har bir joyda admin belgilagan chegirma (0–50%) ishlaydi.
if (D().model !== 'discount') {
  D().tiers = [{ id: 'joyla', name: 'JoySpace obuna', monthPrice: 99000 }];
  D().durations = [
    { months: 1, discount: 0, freezeDays: 0, guests: 0, installment: false },
    { months: 3, discount: 0.1, freezeDays: 7, guests: 0, installment: false },
    { months: 6, discount: 0.15, freezeDays: 14, guests: 0, installment: false },
    { months: 12, discount: 0.25, freezeDays: 30, guests: 0, installment: false },
  ];
  for (const a of D().abonements) { a.tier = 'joyla'; a.autoRenew = false; a.nextTier = undefined; }
  for (const l of D().lots) l.left = 0;
  D().model = 'discount';
  db.save();
}

// ---------- Coinlar (hamjamiyat faolligi uchun) ----------
// 1 coin = 500 so'm qiymat. Coin bilan: bepul kirish (bronni to'lash) va abonement to'lovining 30% gacha qismi.
const COIN_VALUE = 500;
const COIN_MAX_ABON_PCT = 0.3;
const coinAcc = (userId) => (D().coins[userId] ||= { balance: 0, earned: 0, spent: 0, ledger: [] });
function coinMove(userId, amount, type, reason, ref) {
  const a = coinAcc(userId);
  if (amount < 0 && a.balance + amount < 0) throw new HttpError(402, `Coin yetarli emas (${a.balance} ta bor)`, 'no_coins');
  a.balance += amount;
  if (amount > 0 && type === 'earn') a.earned += amount;
  if (amount < 0) a.spent += -amount;
  a.ledger.push({ id: uid('cn_'), type, amount, reason, ref, at: nowIso() });
  if (a.ledger.length > 300) a.ledger.splice(0, a.ledger.length - 300);
  db.save();
  return a;
}
const coinView = (userId) => {
  const a = coinAcc(userId);
  return { balance: a.balance, earned: a.earned, spent: a.spent, value: COIN_VALUE, maxAbonPct: COIN_MAX_ABON_PCT, ledger: a.ledger.slice(-60).reverse() };
};
const releaseCoins = (tx, why) => {
  if (tx.meta?.coins && tx.meta.coinsHeld && !tx.meta.coinsReleased) {
    tx.meta.coinsReleased = true;
    coinMove(tx.userId, tx.meta.coins, 'refund', why, tx.id);
  }
};

// ---------- Narx ----------
function priceFor(tierId, months, promo) {
  const tier = D().tiers.find((t) => t.id === tierId) || D().tiers[0];
  const dur = D().durations.find((d) => d.months === Number(months));
  if (!tier || !dur) throw bad('Tarif yoki muddat noto\'g\'ri');
  const code = String(promo || '').trim().toUpperCase();
  const promoPct = D().promos[code] ?? (/^JOY-[A-Z0-9]{4}$/.test(code) ? 10 : 0);
  const full = tier.monthPrice * dur.months;
  const afterDiscount = Math.round((full * (1 - dur.discount)) / 1000) * 1000;
  const total = Math.round((afterDiscount * (1 - promoPct / 100)) / 1000) * 1000;
  return { tier, dur, full, total, monthly: Math.round(total / dur.months), promoPct, saving: full - total };
}

// ---------- Hamyon ----------
const activeAb = (userId, t = Date.now()) => D().abonements.find((a) => a.userId === userId && a.status === 'active' && +new Date(a.end) > t);
const isFrozen = (a, t = Date.now()) => !!a.frozenUntil && t >= +new Date(a.frozenFrom) && t < +new Date(a.frozenUntil);
const lotsOf = (userId) => D().lots.filter((l) => l.userId === userId && l.left > 0 && +new Date(l.expiresAt) > Date.now());
const balance = (userId) => lotsOf(userId).reduce((s, l) => s + l.left, 0);
const ledger = (userId, type, amount, note, bookingId) => D().ledger.push({ id: uid('lg_'), userId, type, amount, note, bookingId, at: nowIso() });

function grant(a, note) {
  const tier = D().tiers.find((t) => t.id === a.tier);
  if (!tier?.credits) return;
  D().lots.push({ id: uid('lot_'), userId: a.userId, abonementId: a.id, amount: tier.credits, left: tier.credits, grantedAt: nowIso(), expiresAt: new Date(+new Date(a.periodEnd) + CARRY).toISOString() });
  ledger(a.userId, 'grant', tier.credits, note);
}

function wallet(userId) {
  const a = activeAb(userId) || D().abonements.filter((x) => x.userId === userId).sort((x, y) => +new Date(y.createdAt) - +new Date(x.createdAt))[0] || null;
  const lots = lotsOf(userId).sort((x, y) => +new Date(x.expiresAt) - +new Date(y.expiresAt));
  return {
    abonement: a,
    active: !!(a && a.status === 'active' && +new Date(a.end) > Date.now()),
    plan: D().tiers[0]?.name,
    frozen: !!(a && isFrozen(a)),
    periodStart: a?.periodStart,
    periodEnd: a?.periodEnd,
    balance: balance(userId),
    lots,
    nextExpiry: lots[0] ? { at: lots[0].expiresAt, credits: lots[0].left } : null,
    ledger: D().ledger.filter((l) => l.userId === userId).slice(-100).reverse(),
  };
}

// ---------- Tranzaksiyalar va provayderlar ----------
const sign = (provider, payload) => crypto.createHmac('sha256', PROVIDERS[provider].secret).update(JSON.stringify(payload)).digest('hex');
function newTx(userId, kind, amount, provider, meta, idemKey) {
  if (!PROVIDERS[provider]) throw bad('To\'lov provayderi noto\'g\'ri');
  if (idemKey) {
    const ex = D().transactions.find((t) => t.idempotencyKey === idemKey && t.userId === userId);
    if (ex) return ex;
  }
  const tx = { id: uid('tx_'), userId, kind, amount, provider, providerFee: Math.round(amount * PROVIDERS[provider].fee), status: 'awaiting_otp', meta, idempotencyKey: idemKey || uid('idem_'), createdAt: nowIso() };
  D().transactions.push(tx);
  db.save();
  return tx;
}

/** Provayder webhook'i. Imzo tekshiriladi, bir xil hodisa ikki marta hisoblanmaydi. */
async function handleWebhook(provider, payload, signature) {
  if (!PROVIDERS[provider]) throw bad('Provayder noma\'lum');
  if (sign(provider, payload) !== signature) throw new HttpError(401, 'Imzo noto\'g\'ri', 'bad_signature');
  const key = `${provider}:${payload.eventId}`;
  if (D().webhookLog[key]) return { ok: true, duplicate: true };
  D().webhookLog[key] = nowIso();
  const tx = D().transactions.find((t) => t.id === payload.transactionId);
  if (!tx) throw notFound('Tranzaksiya topilmadi');
  if (tx.status === 'success' || tx.status === 'refunded') return { ok: true, duplicate: true };
  if (payload.status !== 'success') {
    tx.status = 'failed';
    tx.failReason = payload.reason || 'Bank rad etdi';
    db.save();
    emit('payment', { type: 'payment.failed', userId: tx.userId, title: 'To\'lov o\'tmadi', body: tx.failReason, severity: 'warn' });
    return { ok: true };
  }
  tx.status = 'success';
  tx.paidAt = nowIso();
  tx.providerTxId = payload.providerTxId;
  await fulfil(tx);
  db.save();
  return { ok: true };
}

async function fulfil(tx) {
  if (tx.kind === 'abonement') {
    const { tier, months, guests, freezeDays, promo } = tx.meta;
    const now = Date.now();
    const prev = activeAb(tx.userId);
    if (prev) prev.status = 'replaced';
    const start = now;
    const a = {
      id: uid('ab_'), userId: tx.userId, tier, months, start: new Date(start).toISOString(), end: new Date(start + months * PERIOD).toISOString(),
      periodStart: new Date(start).toISOString(), periodEnd: new Date(start + PERIOD).toISOString(), autoRenew: false, freezeDaysLeft: freezeDays, guestPassesLeft: guests,
      status: 'active', total: tx.amount, promo, transactionId: tx.id, createdAt: nowIso(),
    };
    D().abonements.push(a);
    emit('payment', { type: 'abonement.purchased', userId: tx.userId, title: 'JoySpace obunasi faollashdi', body: `${months} oy · ${tx.amount.toLocaleString('ru-RU')} so'm · hamkor joylarda chegirma`, amount: tx.amount });
  } else if (tx.kind === 'upgrade') {
    const a = activeAb(tx.userId);
    if (a) {
      a.tier = tx.meta.tier;
      a.nextTier = undefined;
      D().lots.push({ id: uid('lot_'), userId: a.userId, abonementId: a.id, amount: tx.meta.credits, left: tx.meta.credits, grantedAt: nowIso(), expiresAt: new Date(+new Date(a.periodEnd) + CARRY).toISOString() });
      ledger(a.userId, 'grant', tx.meta.credits, `Tarif oshirildi: ${tx.meta.from} → ${tx.meta.tier}`);
      emit('payment', { type: 'abonement.purchased', userId: tx.userId, title: 'Tarif oshirildi', body: `+${tx.meta.credits} kirish`, amount: tx.amount });
    }
  } else if (tx.kind === 'booking') {
    try {
      await call(env.BOOKING_URL, `/internal/bookings/${tx.meta.bookingId}/paid`, { method: 'POST' });
      emit('payment', { type: 'booking.card_paid', userId: tx.userId, title: 'Bron to\'landi', body: `${tx.amount.toLocaleString('ru-RU')} so'm`, amount: tx.amount });
    } catch (e) {
      // Bron muddati o'tib ketgan bo'lsa — pul avtomatik qaytariladi
      tx.status = 'refunded';
      tx.refundReason = `Bron tasdiqlanmadi: ${e.message}`;
      emit('payment', { type: 'payment.auto_refund', userId: tx.userId, title: 'Pul qaytarildi', body: tx.refundReason, severity: 'warn' });
    }
  }
}

/** Demo: provayder sahifasida SMS kodni kiritish. Haqiqiy integratsiyada bu provayder tomonida bo'ladi. */
async function authorizeDemo(tx, code) {
  const ok = /^\d{6}$/.test(String(code)) && String(code) !== '000000';
  const payload = { eventId: uid('ev_'), transactionId: tx.id, status: ok ? 'success' : 'failed', reason: ok ? undefined : 'Karta rad etildi', providerTxId: uid(tx.provider + '_'), amount: tx.amount };
  await handleWebhook(tx.provider, payload, sign(tx.provider, payload));
  return D().transactions.find((t) => t.id === tx.id);
}

// ---------- Davriy jarayonlar ----------
async function sweep() {
  const t = Date.now();
  let dirty = false;
  for (const a of D().abonements) {
    if (a.status !== 'active') continue;
    if (a.frozenUntil && t >= +new Date(a.frozenUntil)) {
      a.frozenFrom = a.frozenUntil = undefined;
      dirty = true;
    }
    if (isFrozen(a, t)) continue;
    let guard = 0;
    while (t >= +new Date(a.periodEnd) && +new Date(a.periodEnd) < +new Date(a.end) && guard++ < 24) {
      if (a.nextTier) {
        a.tier = a.nextTier;
        a.nextTier = undefined;
      }
      a.periodStart = a.periodEnd;
      a.periodEnd = new Date(Math.min(+new Date(a.periodEnd) + PERIOD, +new Date(a.end))).toISOString();
      dirty = true;
    }
    if (t >= +new Date(a.end)) {
      if (a.autoRenew) {
        const p = priceFor(a.tier, a.months);
        const tx = { id: uid('tx_'), userId: a.userId, kind: 'renewal', amount: p.total, provider: 'uzcard', providerFee: Math.round(p.total * 0.008), status: 'success', meta: { abonementId: a.id }, idempotencyKey: `renew:${a.id}:${a.end}`, createdAt: nowIso(), paidAt: nowIso() };
        if (!D().transactions.some((x) => x.idempotencyKey === tx.idempotencyKey)) {
          D().transactions.push(tx);
          a.start = a.end;
          a.end = new Date(+new Date(a.end) + a.months * PERIOD).toISOString();
          a.periodStart = a.start;
          a.periodEnd = new Date(+new Date(a.start) + PERIOD).toISOString();
          grant(a, 'Avto-yangilanish');
          emit('payment', { type: 'abonement.renewed', userId: a.userId, title: 'Abonement yangilandi', body: `${p.total.toLocaleString('ru-RU')} so'm yechildi`, amount: p.total });
        }
      } else {
        a.status = 'ended';
        emit('payment', { type: 'abonement.ended', userId: a.userId, title: 'Obuna muddati tugadi', body: 'Chegirmalarni davom ettirish uchun obunani yangilang' });
      }
      dirty = true;
    }
  }
  for (const l of D().lots) {
    if (l.left > 0 && +new Date(l.expiresAt) <= t && !l.expiredLogged) {
      ledger(l.userId, 'expire', -l.left, 'Kirishlar muddati tugadi');
      l.expiredLogged = true;
      l.left = 0;
      dirty = true;
    }
  }
  for (const tx of D().transactions) {
    if ((tx.status === 'awaiting_otp' || (tx.status === 'failed' && tx.meta?.coinsHeld && !tx.meta.coinsReleased)) && t - +new Date(tx.createdAt) > 20 * 60e3) {
      tx.status = 'expired';
      releaseCoins(tx, 'To\'lov muddati o\'tdi — coin qaytarildi');
      dirty = true;
    }
  }
  for (const p of D().payouts) {
    if (p.status === 'processing' && t - +new Date(p.createdAt) > 4000) {
      p.status = 'paid';
      p.paidAt = nowIso();
      p.bankRef = 'UZ' + crypto.randomBytes(5).toString('hex').toUpperCase();
      emit('payment', { type: 'payout.paid', venueId: p.venueId, title: 'Hamkorga to\'lov o\'tkazildi', body: `${p.venueName}: ${p.amount.toLocaleString('ru-RU')} so'm`, amount: p.amount, audience: 'partner' });
      dirty = true;
    }
  }
  if (dirty) db.save();
}
setInterval(sweep, 3000);

const myTx = (ctx, id) => {
  const u = requireUser(ctx, 'client');
  const tx = D().transactions.find((t) => t.id === id);
  if (!tx || tx.userId !== u.sub) throw notFound('Tranzaksiya topilmadi');
  return tx;
};
const publicTx = (t) => ({ id: t.id, kind: t.kind, amount: t.amount, provider: t.provider, providerName: PROVIDERS[t.provider]?.name, status: t.status, failReason: t.failReason, meta: t.meta, createdAt: t.createdAt, paidAt: t.paidAt });

function financeSummary(earnings) {
  const gross = earnings.reduce((s, e) => s + e.gross, 0);
  const commission = earnings.reduce((s, e) => s + e.commission, 0);
  const unpaid = earnings.filter((e) => !e.payoutId);
  return { visits: earnings.length, credits: earnings.reduce((s, e) => s + (e.credits || 0), 0), gross, commission, net: gross - commission, unpaid: unpaid.reduce((s, e) => s + e.net, 0), unpaidCount: unpaid.length };
}

serve({
  name: 'payment',
  port: Number(process.env.PORT || 4004),
  routes: [
    // --- Ommaviy ---
    // Ulangan kartalar: faqat niqoblangan raqam va bank tokeni saqlanadi (PCI DSS)
    ['GET', '/cards', (ctx) => {
      const u = requireUser(ctx, 'client');
      return (D().cards ||= []).filter((c) => c.userId === u.sub).map(({ userId, ...c }) => c);
    }],
    ['POST', '/cards', (ctx) => {
      const u = requireUser(ctx, 'client');
      const { mask, brand, exp } = ctx.body || {};
      if (!/^\d{4} •••• \d{4}$/.test(String(mask))) throw bad('Karta niqobi noto\'g\'ri');
      if (!['Uzcard', 'Humo', 'Visa'].includes(brand)) throw bad('Karta turi noto\'g\'ri');
      const list = (D().cards ||= []);
      const dup = list.find((c) => c.userId === u.sub && c.mask === mask);
      if (dup) return dup;
      const c = { id: uid('card_'), userId: u.sub, mask, brand, exp: /^\d{2}\/\d{2}$/.test(String(exp)) ? exp : undefined, token: uid('tok_'), createdAt: nowIso() };
      list.push(c);
      db.save();
      emit('payment', { type: 'card.linked', userId: u.sub, title: 'Mijoz karta uladi', body: `${brand} ${mask}` });
      const { userId, ...pub } = c;
      return created(pub);
    }],
    ['DELETE', '/cards/:id', (ctx) => {
      const u = requireUser(ctx, 'client');
      const list = (D().cards ||= []);
      const i = list.findIndex((c) => c.id === ctx.params.id && c.userId === u.sub);
      if (i < 0) throw notFound();
      list.splice(i, 1);
      db.save();
      return { ok: true };
    }],
    ['GET', '/plans', () => ({ tiers: D().tiers, durations: D().durations, providers: Object.entries(PROVIDERS).map(([id, p]) => ({ id, name: p.name })) })],
    ['GET', '/quote', ({ query }) => {
      const p = priceFor(query.tier, Number(query.months), query.promo);
      return { full: p.full, total: p.total, monthly: p.monthly, promoPct: p.promoPct, saving: p.saving };
    }],

    // --- Mijoz ---
    ['GET', '/wallet/my', (ctx) => wallet(requireUser(ctx, 'client').sub)],
    ['GET', '/transactions/my', (ctx) => {
      const u = requireUser(ctx, 'client');
      return D().transactions.filter((t) => t.userId === u.sub).slice().reverse().map(publicTx);
    }],
    ['POST', '/checkout/abonement', (ctx) => {
      const u = requireUser(ctx, 'client');
      const { months, provider = 'click', promo } = ctx.body;
      const tier = D().tiers[0].id;
      const p = priceFor(tier, months, promo);
      // Coin bilan qisman to'lash: abonement narxining 30% gacha
      const want = Math.max(0, Math.floor(Number(ctx.body.coins) || 0));
      const maxCoins = Math.floor((p.total * COIN_MAX_ABON_PCT) / COIN_VALUE);
      const coins = Math.min(want, maxCoins, coinAcc(u.sub).balance);
      const amount = Math.max(1000, p.total - coins * COIN_VALUE);
      const tx = newTx(u.sub, 'abonement', amount, provider, { tier, months: p.dur.months, guests: p.dur.guests, freezeDays: p.dur.freezeDays, promo: p.promoPct ? String(promo).toUpperCase() : undefined, coins: coins || undefined, listPrice: p.total }, ctx.headers['idempotency-key']);
      if (tx.meta.coins && !tx.meta.coinsHeld) {
        coinMove(u.sub, -tx.meta.coins, 'spend', `JoySpace obunasi to'lovi`, tx.id);
        tx.meta.coinsHeld = true;
        db.save();
      }
      return created(publicTx(tx));
    }],
    ['POST', '/checkout/booking', async (ctx) => {
      const u = requireUser(ctx, 'client');
      const { bookingId, provider = 'click' } = ctx.body;
      const b = await call(env.BOOKING_URL, `/internal/bookings/${encodeURIComponent(bookingId)}`);
      if (b.userId !== u.sub) throw forbidden();
      if (b.status !== 'hold') throw bad('Bron to\'lov kutmayapti');
      const tx = newTx(u.sub, 'booking', b.amount, provider, { bookingId, number: b.number, venueId: b.venueId }, ctx.headers['idempotency-key'] || `book:${bookingId}:${provider}`);
      return created(publicTx(tx));
    }],
    ['POST', '/transactions/:id/authorize', async (ctx) => {
      const tx = myTx(ctx, ctx.params.id);
      if (tx.status === 'success') return publicTx(tx);
      if (tx.status !== 'awaiting_otp' && tx.status !== 'failed') throw bad(`Tranzaksiya holati: ${tx.status}`);
      if (tx.status === 'failed') tx.status = 'awaiting_otp';
      return publicTx(await authorizeDemo(tx, ctx.body.code));
    }],
    ['POST', '/checkout/upgrade', () => { throw bad('JoySpace obunasining bitta turi bor', 'not_supported'); }],
    ['POST', '/abonement/downgrade', () => { throw bad('JoySpace obunasining bitta turi bor', 'not_supported'); }],
    ['POST', '/abonement/refund', (ctx) => {
      const u = requireUser(ctx, 'client');
      const a = activeAb(u.sub);
      if (!a) throw bad('Faol abonement yo\'q');
      if (Date.now() - +new Date(a.start) > 14 * DAY) throw bad('14 kunlik qaytarish muddati o\'tgan');
      if (D().transactions.some((t) => t.userId === u.sub && t.kind === 'booking' && t.status === 'success' && +new Date(t.createdAt) >= +new Date(a.start))) throw bad('Obuna chegirmasi ishlatilgan — qaytarish operator orqali ko\'rib chiqiladi');
      const orig = D().transactions.find((t) => t.id === a.transactionId);
      if (orig) orig.status = 'refunded';
      D().transactions.push({ id: uid('tx_'), userId: u.sub, kind: 'refund', amount: a.total, provider: orig?.provider || 'click', providerFee: 0, status: 'success', meta: { abonementId: a.id, reason: '14 kun ichida qaytarish' }, idempotencyKey: `abref:${a.id}`, createdAt: nowIso(), paidAt: nowIso() });
      a.status = 'refunded';
      for (const l of D().lots.filter((x) => x.abonementId === a.id)) l.left = 0;
      ledger(u.sub, 'expire', 0, 'Abonement qaytarildi');
      db.save();
      emit('payment', { type: 'payment.refund', userId: u.sub, title: 'Obuna qaytarildi', body: `${a.total.toLocaleString('ru-RU')} so'm 1–5 ish kunida kartaga`, severity: 'warn' });
      return { amount: a.total };
    }],
    ['POST', '/abonement/guest', () => { throw bad('Mehmon tashrifi obunada yo\'q', 'not_supported'); }],
    ['POST', '/abonement/freeze', (ctx) => {
      const u = requireUser(ctx, 'client');
      const a = activeAb(u.sub);
      const days = Number(ctx.body.days);
      if (!a) throw bad('Faol abonement yo\'q');
      if (isFrozen(a)) throw bad('Allaqachon muzlatilgan');
      if (!(days >= 7 && days <= a.freezeDaysLeft)) throw bad(`7–${a.freezeDaysLeft} kun oralig'ida`);
      const ms = days * DAY;
      a.frozenFrom = nowIso();
      a.frozenUntil = new Date(Date.now() + ms).toISOString();
      a.freezeDaysLeft -= days;
      a.end = new Date(+new Date(a.end) + ms).toISOString();
      a.periodEnd = new Date(+new Date(a.periodEnd) + ms).toISOString();
      for (const l of lotsOf(u.sub)) l.expiresAt = new Date(+new Date(l.expiresAt) + ms).toISOString();
      db.save();
      return wallet(u.sub);
    }],
    ['POST', '/abonement/unfreeze', (ctx) => {
      const u = requireUser(ctx, 'client');
      const a = activeAb(u.sub);
      if (!a || !isFrozen(a)) throw bad('Abonement muzlatilmagan');
      const back = +new Date(a.frozenUntil) - Date.now();
      const days = Math.floor(back / DAY);
      a.freezeDaysLeft += days;
      a.end = new Date(+new Date(a.end) - back).toISOString();
      a.periodEnd = new Date(+new Date(a.periodEnd) - back).toISOString();
      for (const l of lotsOf(u.sub)) l.expiresAt = new Date(+new Date(l.expiresAt) - back).toISOString();
      a.frozenFrom = a.frozenUntil = undefined;
      db.save();
      return wallet(u.sub);
    }],
    ['POST', '/abonement/auto-renew', () => { throw bad('Obuna bir marta to\'lanadi, avtomatik yechilmaydi', 'not_supported'); }],

    // --- Provayder webhook'lari (tashqi) ---
    ['POST', '/webhooks/:provider', async (ctx) => handleWebhook(ctx.params.provider, ctx.body.payload, ctx.body.signature)],

    // --- Hamkor ---
    ['GET', '/partner/finance', (ctx) => {
      const u = requireUser(ctx, 'partner');
      const { venueId, from } = ctx.query;
      if (!u.venueIds?.includes(venueId)) throw forbidden('Bu filial sizga biriktirilmagan');
      const f = from ? +new Date(from) : 0;
      const earnings = D().earnings.filter((e) => e.venueId === venueId && +new Date(e.at) >= f);
      const now = new Date();
      return {
        summary: financeSummary(earnings),
        earnings: earnings.slice().reverse().slice(0, 200),
        payouts: D().payouts.filter((p) => p.venueId === venueId).slice().reverse(),
        nextPayout: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 5)).toISOString(),
        creditValue: CREDIT_VALUE,
      };
    }],

    // --- Admin ---
    ['GET', '/admin/finance', (ctx) => {
      requireUser(ctx, 'admin');
      const ok = D().transactions.filter((t) => t.status === 'success');
      const refunded = D().transactions.filter((t) => t.status === 'refunded');
      const refundsOut = D().transactions.filter((t) => t.kind === 'refund' && t.status === 'success');
      const revenue = ok.filter((t) => t.kind !== 'refund').reduce((s, t) => s + t.amount, 0) - refundsOut.reduce((s, t) => s + t.amount, 0);
      const days = Array.from({ length: 14 }, (_, i) => {
        const d = new Date(Date.now() - (13 - i) * DAY).toISOString().slice(0, 10);
        const list = ok.filter((t) => t.kind !== 'refund' && t.paidAt?.slice(0, 10) === d);
        return { day: d, amount: list.reduce((s, t) => s + t.amount, 0), count: list.length };
      });
      const byProvider = {};
      for (const t of ok) if (t.kind !== 'refund') byProvider[t.provider] = (byProvider[t.provider] || 0) + t.amount;
      const byTier = {}, byMonths = {};
      for (const a of D().abonements) { byTier[a.tier] = (byTier[a.tier] || 0) + 1; byMonths[a.months] = (byMonths[a.months] || 0) + 1; }
      const s = financeSummary(D().earnings);
      return {
        revenue,
        providerFees: ok.reduce((x, t) => x + (t.providerFee || 0), 0),
        partnerGross: s.gross,
        commission: s.commission,
        partnerUnpaid: s.unpaid,
        paidOut: D().payouts.filter((p) => p.status === 'paid').reduce((x, p) => x + p.amount, 0),
        activeAbonements: D().abonements.filter((a) => a.status === 'active' && +new Date(a.end) > Date.now()).length,
        creditsOutstanding: D().lots.filter((l) => l.left > 0 && +new Date(l.expiresAt) > Date.now()).reduce((x, l) => x + l.left, 0),
        refundedCount: refunded.length + refundsOut.length,
        days, byProvider, byTier, byMonths,
        subscriptionRevenue: ok.filter((t) => t.kind === 'abonement').reduce((x, t) => x + t.amount, 0),
        bookingRevenue: ok.filter((t) => t.kind === 'booking').reduce((x, t) => x + t.amount, 0),
      };
    }],
    ['GET', '/admin/clients', (ctx) => {
      requireUser(ctx, 'admin');
      // Har bir mijoz bo'yicha moliya xulosasi (admin panel auth + booking bilan birlashtiradi)
      const out = {};
      const row = (id) => (out[id] ||= { abonement: null, credits: 0, paid: 0, payments: 0, failed: 0, lastPaymentAt: null, cards: [] });
      for (const t of D().transactions) {
        const r = row(t.userId);
        if (t.status === 'success' && t.kind !== 'refund') { r.paid += t.amount; r.payments++; if (!r.lastPaymentAt || t.paidAt > r.lastPaymentAt) r.lastPaymentAt = t.paidAt; }
        if (t.kind === 'refund' && t.status === 'success') r.paid -= t.amount;
        if (t.status === 'failed') r.failed++;
      }
      for (const a of D().abonements) {
        const r = row(a.userId);
        const cur = activeAb(a.userId);
        r.abonement = cur ? { tier: cur.tier, months: cur.months, end: cur.end, status: cur.status } : r.abonement || { tier: a.tier, months: a.months, end: a.end, status: a.status };
      }
      for (const id of Object.keys(out)) out[id].credits = balance(id);
      for (const c of (D().cards ||= [])) row(c.userId).cards.push({ brand: c.brand, mask: c.mask, exp: c.exp, createdAt: c.createdAt });
      return out;
    }],
    ['GET', '/admin/transactions', (ctx) => {
      requireUser(ctx, 'admin');
      const { status, kind, userId } = ctx.query;
      let l = D().transactions;
      if (userId) l = l.filter((t) => t.userId === userId);
      if (status) l = l.filter((t) => t.status === status);
      if (kind) l = l.filter((t) => t.kind === kind);
      return l.slice().reverse().slice(0, 300).map((t) => ({ ...publicTx(t), userId: t.userId, providerFee: t.providerFee }));
    }],
    ['POST', '/admin/transactions/:id/refund', (ctx) => {
      const a = requireUser(ctx, 'admin');
      const tx = D().transactions.find((t) => t.id === ctx.params.id);
      if (!tx) throw notFound();
      if (tx.status !== 'success') throw bad('Faqat muvaffaqiyatli to\'lovni qaytarish mumkin');
      tx.status = 'refunded';
      tx.refundedAt = nowIso();
      tx.refundedBy = a.sub;
      if (tx.kind === 'abonement') {
        const ab = D().abonements.find((x) => x.transactionId === tx.id);
        if (ab) {
          ab.status = 'refunded';
          for (const l of D().lots.filter((x) => x.abonementId === ab.id)) l.left = 0;
        }
      }
      db.save();
      emit('payment', { type: 'payment.refunded', userId: tx.userId, title: 'To\'lov qaytarildi', body: `${tx.amount.toLocaleString('ru-RU')} so'm`, actor: a.sub, severity: 'warn' });
      return publicTx(tx);
    }],
    ['GET', '/admin/payouts', (ctx) => {
      requireUser(ctx, 'admin');
      const pending = {};
      for (const e of D().earnings.filter((x) => !x.payoutId)) {
        pending[e.venueId] ??= { venueId: e.venueId, venueName: e.venueName, amount: 0, count: 0 };
        pending[e.venueId].amount += e.net;
        pending[e.venueId].count++;
      }
      return { pending: Object.values(pending), payouts: D().payouts.slice().reverse() };
    }],
    ['POST', '/admin/payouts/run', (ctx) => {
      const a = requireUser(ctx, 'admin');
      if (a.adminRole && !['owner', 'finance'].includes(a.adminRole)) throw forbidden('Faqat moliya bo\'limi');
      const groups = {};
      for (const e of D().earnings.filter((x) => !x.payoutId && (!ctx.body.venueId || x.venueId === ctx.body.venueId))) (groups[e.venueId] ??= []).push(e);
      const made = [];
      for (const [venueId, list] of Object.entries(groups)) {
        const p = { id: uid('po_'), venueId, venueName: list[0].venueName, partnerId: list[0].partnerId, amount: list.reduce((s, e) => s + e.net, 0), count: list.length, status: 'processing', createdAt: nowIso(), by: a.sub };
        for (const e of list) e.payoutId = p.id;
        D().payouts.push(p);
        made.push(p);
      }
      db.save();
      emit('payment', { type: 'payout.run', title: 'Hamkorlarga to\'lov boshlandi', body: `${made.length} ta filial · ${made.reduce((s, p) => s + p.amount, 0).toLocaleString('ru-RU')} so'm`, actor: a.sub });
      return { payouts: made };
    }],
    // Operator qo'lda kirish beradi (kompensatsiya/bonus) yoki ayiradi — sababi majburiy, audit jurnaliga tushadi
    ['POST', '/admin/clients/:userId/credits', (ctx) => {
      const a = requireUser(ctx, 'admin');
      const amount = Number(ctx.body?.amount);
      const reason = String(ctx.body?.reason || '').trim().slice(0, 140);
      if (!Number.isInteger(amount) || amount === 0 || Math.abs(amount) > 100) throw bad('Kirish soni -100 dan 100 gacha butun son bo\'lishi kerak');
      if (reason.length < 3) throw bad('Sababini yozing');
      const userId = ctx.params.userId;
      if (amount > 0) {
        D().lots.push({ id: uid('lot_'), userId, amount, left: amount, source: 'admin', grantedAt: nowIso(), expiresAt: new Date(Date.now() + 60 * 86400000).toISOString() });
        ledger(userId, 'grant', amount, `JoySpace: ${reason}`);
      } else {
        let need = -amount;
        if (balance(userId) < need) throw bad(`Mijozda faqat ${balance(userId)} kirish bor`);
        for (const l of lotsOf(userId).sort((x, y) => +new Date(x.expiresAt) - +new Date(y.expiresAt))) {
          const take = Math.min(l.left, need);
          l.left -= take;
          need -= take;
          if (!need) break;
        }
        ledger(userId, 'spend', amount, `JoySpace: ${reason}`);
      }
      db.save();
      emit('payment', { type: 'credits.granted', userId, title: amount > 0 ? `JoySpace sizga +${amount} kirish berdi` : `${-amount} kirish ayirildi`, body: reason, actor: a.sub });
      return { balance: balance(userId) };
    }],
    ['GET', '/admin/promos', (ctx) => {
      requireUser(ctx, 'admin');
      return Object.entries(D().promos).map(([code, pct]) => {
        const used = D().abonements.filter((x) => x.promo === code);
        return { code, pct, uses: used.length, revenue: used.reduce((s, x) => s + (x.total || 0), 0) };
      });
    }],
    ['POST', '/admin/promos', (ctx) => {
      const a = requireUser(ctx, 'admin');
      const code = String(ctx.body?.code || '').trim().toUpperCase();
      const pct = Number(ctx.body?.pct);
      if (!/^[A-Z0-9]{3,16}$/.test(code)) throw bad('Kod 3–16 ta lotin harfi yoki raqam bo\'lsin');
      if (!Number.isInteger(pct) || pct < 1 || pct > 50) throw bad('Chegirma 1% dan 50% gacha');
      if (D().promos[code] != null) throw bad('Bunday kod bor');
      D().promos[code] = pct;
      db.save();
      emit('payment', { type: 'promo.created', title: 'Promo kod yaratildi', body: `${code} · −${pct}%`, actor: a.sub });
      return created({ code, pct, uses: 0, revenue: 0 });
    }],
    ['DELETE', '/admin/promos/:code', (ctx) => {
      const a = requireUser(ctx, 'admin');
      const code = ctx.params.code.toUpperCase();
      if (D().promos[code] == null) throw notFound();
      delete D().promos[code];
      db.save();
      emit('payment', { type: 'promo.deleted', title: 'Promo kod o\'chirildi', body: code, actor: a.sub });
      return { ok: true };
    }],
    ['GET', '/admin/plans', (ctx) => {
      requireUser(ctx, 'admin');
      return { tiers: D().tiers, durations: D().durations, promos: D().promos };
    }],
    ['PATCH', '/admin/plans/:id', (ctx) => {
      const a = requireUser(ctx, 'admin');
      const t = D().tiers.find((x) => x.id === ctx.params.id);
      if (!t) throw notFound();
      if (Number.isFinite(ctx.body.monthPrice) && ctx.body.monthPrice >= 10000) t.monthPrice = Math.round(ctx.body.monthPrice / 1000) * 1000;
      if (Number.isInteger(ctx.body.credits) && ctx.body.credits > 0) t.credits = ctx.body.credits;
      db.save();
      emit('payment', { type: 'plan.updated', title: 'Obuna narxi o\'zgardi', body: `${t.name}: oyiga ${t.monthPrice.toLocaleString('ru-RU')} so'm`, actor: a.sub });
      return t;
    }],
    ['PATCH', '/admin/durations/:months', (ctx) => {
      const a = requireUser(ctx, 'admin');
      const d = D().durations.find((x) => x.months === Number(ctx.params.months));
      if (!d) throw notFound();
      const pct = Number(ctx.body.discountPct);
      if (Number.isFinite(pct) && pct >= 0 && pct <= 50) d.discount = Math.round(pct) / 100;
      const fz = Number(ctx.body.freezeDays);
      if (Number.isInteger(fz) && fz >= 0 && fz <= 60) d.freezeDays = fz;
      db.save();
      emit('payment', { type: 'plan.updated', title: 'Obuna muddati o\'zgardi', body: `${d.months} oy: −${Math.round(d.discount * 100)}%, muzlatish ${d.freezeDays} kun`, actor: a.sub });
      return d;
    }],

    // --- Coinlar ---
    ['GET', '/coins/my', (ctx) => coinView(requireUser(ctx, 'client').sub)],
    ['GET', '/admin/coins', (ctx) => {
      requireUser(ctx, 'admin');
      const all = Object.entries(D().coins);
      return {
        value: COIN_VALUE, holders: all.length,
        balance: all.reduce((s, [, a]) => s + a.balance, 0), earned: all.reduce((s, [, a]) => s + a.earned, 0), spent: all.reduce((s, [, a]) => s + a.spent, 0),
        top: all.sort((x, y) => y[1].earned - x[1].earned).slice(0, 20).map(([userId, a]) => ({ userId, balance: a.balance, earned: a.earned, spent: a.spent })),
        recent: all.flatMap(([userId, a]) => a.ledger.map((l) => ({ ...l, userId }))).sort((x, y) => y.at.localeCompare(x.at)).slice(0, 60),
      };
    }],
    ['POST', '/admin/coins/:userId', (ctx) => {
      const a = requireUser(ctx, 'admin');
      const amount = Math.trunc(Number(ctx.body.amount));
      if (!amount || Math.abs(amount) > 100000) throw bad('Miqdor noto\'g\'ri');
      const reason = String(ctx.body.reason || '').trim();
      if (reason.length < 3) throw bad('Sababni yozing');
      coinMove(ctx.params.userId, amount, amount > 0 ? 'earn' : 'adjust', `Admin: ${reason}`, a.sub);
      emit('payment', { type: 'coins.granted', userId: ctx.params.userId, title: amount > 0 ? `+${amount} coin` : `${amount} coin`, body: reason, actor: a.sub });
      return coinView(ctx.params.userId);
    }],
    ['GET', '/internal/coins/:userId', (ctx) => (requireInternal(ctx), coinView(ctx.params.userId))],
    ['POST', '/internal/coins/earn', (ctx) => {
      requireInternal(ctx);
      const amount = Math.trunc(Number(ctx.body.amount));
      if (!(amount > 0 && amount <= 10000)) throw bad('Miqdor noto\'g\'ri');
      coinMove(ctx.body.userId, amount, 'earn', String(ctx.body.reason || 'Faollik').slice(0, 80));
      return { ok: true, balance: coinAcc(ctx.body.userId).balance };
    }],
    ['POST', '/internal/coins/spend', (ctx) => {
      requireInternal(ctx);
      const { userId, amount, bookingId, reason } = ctx.body;
      const a = coinAcc(userId);
      if (a.ledger.some((l) => l.ref === bookingId && l.type === 'spend')) return { ok: true, duplicate: true };
      coinMove(userId, -Math.abs(Math.trunc(amount)), 'spend', String(reason || 'Bron').slice(0, 80), bookingId);
      return { ok: true, balance: a.balance };
    }],
    ['POST', '/internal/coins/refund', (ctx) => {
      requireInternal(ctx);
      const { userId, bookingId, amount, reason } = ctx.body;
      const a = coinAcc(userId);
      if (a.ledger.some((l) => l.ref === bookingId && l.type === 'refund')) return { ok: true, duplicate: true };
      if (amount > 0) coinMove(userId, Math.trunc(amount), 'refund', String(reason || 'Qaytarish').slice(0, 80), bookingId);
      return { ok: true, balance: a.balance };
    }],

    // --- Ichki ---
    ['GET', '/internal/wallets/:userId', (ctx) => {
      requireInternal(ctx);
      return wallet(ctx.params.userId);
    }],
    ['POST', '/internal/credits/reserve', (ctx) => {
      requireInternal(ctx);
      const { userId, bookingId, credits, note } = ctx.body;
      if (D().ledger.some((l) => l.bookingId === bookingId && l.type === 'spend')) return { ok: true, duplicate: true };
      const a = activeAb(userId);
      if (!a) throw new HttpError(402, 'Faol abonement yo\'q', 'no_abonement');
      if (isFrozen(a)) throw new HttpError(402, 'Abonement muzlatilgan', 'frozen');
      const lots = lotsOf(userId).sort((x, y) => +new Date(x.expiresAt) - +new Date(y.expiresAt));
      if (lots.reduce((s, l) => s + l.left, 0) < credits) throw new HttpError(402, 'Kirish yetarli emas', 'no_credits');
      let need = credits;
      const used = [];
      for (const l of lots) {
        if (!need) break;
        const take = Math.min(l.left, need);
        l.left -= take;
        need -= take;
        used.push({ lotId: l.id, amount: take });
      }
      ledger(userId, 'spend', -credits, note, bookingId);
      D().ledger[D().ledger.length - 1].lots = used;
      db.save();
      return { ok: true, balance: balance(userId) };
    }],
    ['POST', '/internal/credits/refund', (ctx) => {
      requireInternal(ctx);
      const { userId, bookingId, credits, reason } = ctx.body;
      if (D().ledger.some((l) => l.bookingId === bookingId && l.type === 'refund')) return { ok: true, duplicate: true };
      const spend = D().ledger.find((l) => l.bookingId === bookingId && l.type === 'spend');
      let left = credits;
      // Kirishlar o'z lotiga qaytadi (muddati saqlanadi); lot tugagan bo'lsa — 7 kunlik yangi lot
      for (const u of spend?.lots || []) {
        if (!left) break;
        const lot = D().lots.find((l) => l.id === u.lotId);
        const back = Math.min(u.amount, left);
        if (lot && +new Date(lot.expiresAt) > Date.now()) lot.left += back;
        else D().lots.push({ id: uid('lot_'), userId, amount: back, left: back, grantedAt: nowIso(), expiresAt: new Date(Date.now() + 7 * DAY).toISOString() });
        left -= back;
      }
      if (left > 0) D().lots.push({ id: uid('lot_'), userId, amount: left, left, grantedAt: nowIso(), expiresAt: new Date(Date.now() + 7 * DAY).toISOString() });
      ledger(userId, 'refund', credits, reason, bookingId);
      db.save();
      return { ok: true, balance: balance(userId) };
    }],
    ['POST', '/internal/refunds', (ctx) => {
      requireInternal(ctx);
      const { userId, bookingId, amount, reason } = ctx.body;
      const key = `refund:${bookingId}`;
      if (D().transactions.some((t) => t.idempotencyKey === key)) return { ok: true, duplicate: true };
      const orig = D().transactions.find((t) => t.kind === 'booking' && t.meta?.bookingId === bookingId && t.status === 'success');
      D().transactions.push({ id: uid('tx_'), userId, kind: 'refund', amount, provider: orig?.provider || 'click', providerFee: 0, status: 'success', meta: { bookingId, reason }, idempotencyKey: key, createdAt: nowIso(), paidAt: nowIso() });
      db.save();
      emit('payment', { type: 'payment.refund', userId, title: 'Pul qaytarildi', body: `${amount.toLocaleString('ru-RU')} so'm — 1–3 ish kunida kartaga` });
      return { ok: true };
    }],
    ['POST', '/internal/earnings', async (ctx) => {
      requireInternal(ctx);
      const b = ctx.body;
      if (D().earnings.some((e) => e.bookingId === b.bookingId)) return { ok: true, duplicate: true };
      const v = await call(env.VENUE_URL, `/internal/venues/${b.venueId}`);
      const gross = b.payment === 'credit' ? b.credits * CREDIT_VALUE : b.payment === 'coins' ? (b.coins || 0) * COIN_VALUE : b.amount;
      const rate = b.payment === 'credit' ? v.commission.credit : v.commission.card;
      const commission = Math.round(gross * rate);
      D().earnings.push({ id: uid('er_'), bookingId: b.bookingId, number: b.number, venueId: b.venueId, venueName: v.name, partnerId: v.partnerId, payment: b.payment, credits: b.credits, gross, rate, commission, net: gross - commission, at: b.at || nowIso() });
      db.save();
      return { ok: true };
    }],
  ],
});
