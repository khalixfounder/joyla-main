// Uch panel oqimi: mijoz → hamkor → admin, faqat gateway orqali.
// O'z klasterini vaqtinchalik bazalar bilan alohida portlarda ishga tushiradi (ishlayotgan servislarga tegmaydi).
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'joyla-e2e-'));
const P = { auth: 5101, venue: 5102, booking: 5103, payment: 5104, notify: 5105, social: 5106, gateway: 5190 };
const urls = Object.fromEntries(['auth', 'venue', 'booking', 'payment', 'notify', 'social'].map((k) => [`${k.toUpperCase()}_URL`, `http://127.0.0.1:${P[k]}`]));
const procs = Object.entries(P).map(([name, port]) =>
  spawn(process.execPath, [`${name}/src/index.mjs`], { cwd: root, stdio: 'ignore', env: { ...process.env, ...urls, PORT: String(port), LOG: '0', MIN_LEAD_MIN: '0', DATA_DIR: path.join(tmp, name) } }),
);
const cleanup = () => { for (const p of procs) p.kill(); fs.rmSync(tmp, { recursive: true, force: true }); };
process.on('exit', cleanup);
const API = `http://127.0.0.1:${P.gateway}/api`;
for (let i = 0; i < 100; i++) {
  try {
    const h = await (await fetch(API + '/health')).json();
    if (['auth', 'venue', 'booking', 'payment', 'notify', 'social'].every((k) => h[k]?.ok)) break;
  } catch {}
  await new Promise((r) => setTimeout(r, 100));
}
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log(`${c ? '✓' : '✗'} ${m}`); };
async function req(method, p, body, token, extra = {}) {
  const r = await fetch(API + p, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}), ...extra }, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({}));
  return { status: r.status, ...j, _: j };
}
async function login(phone, app) {
  await req('POST', '/auth/otp/request', { phone, app });
  const r = await req('POST', '/auth/otp/verify', { phone, app, code: '1234', name: 'Test Mijoz' });
  return r.token;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const nextHour = (h) => { const d = new Date(Date.now() + h * 3600e3); d.setMinutes(0, 0, 0); return d.toISOString(); };

const phone = '+99893' + String(Math.floor(1e6 + Math.random() * 9e6));
const h = await req('GET', '/health');
ok(h.status === 200 && ['auth','venue','booking','payment','notify'].every((k) => h._[k]?.ok), 'barcha servislar ishlayapti');

// --- MIJOZ ---
const bad = await req('POST', '/auth/otp/verify', { phone, code: '0000' });
ok(bad.status === 400, 'kodsiz/xato kod rad etiladi');
const ct = await login(phone, 'client');
ok(!!ct, 'mijoz kirdi');
ok((await req('POST', '/auth/otp/request', { phone, app: 'admin' })).status === 403, 'mijoz raqami admin paneliga kira olmaydi');
const venues = await req('GET', '/venue/venues');
ok(Array.isArray(venues._) && venues._.length >= 10, `joylar ro'yxati (${venues._.length})`);
// Kirish: avval raqam tekshiriladi — admin raqamiga parol, boshqalarga SMS
ok((await req('POST', '/auth/check', { phone: '+998889304030' })).method === 'password', 'admin raqami → parol maydoni');
ok((await req('POST', '/auth/check', { phone })).method === 'otp', 'mijoz raqami → SMS kod');
// Ro'yxatdan o'tish: ism, familiya, tug'ilgan sana, jins
ok((await req('PATCH', '/auth/me', { birthDate: '2030-01-01' }, ct)).status === 400, 'kelajakdagi tug\'ilgan sana rad etildi');
ok((await req('PATCH', '/auth/me', { gender: 'x' }, ct)).status === 400, 'noto\'g\'ri jins rad etildi');
const reg = await req('PATCH', '/auth/me', { firstName: 'Aziza', lastName: 'Karimova', birthDate: '1998-04-12', gender: 'f' }, ct);
ok(reg.name === 'Aziza Karimova' && reg.birthDate === '1998-04-12' && reg.gender === 'f', 'ro\'yxatdan o\'tish ma\'lumotlari saqlandi');

// Kartadan to'lab bron qilish (hold → to'lov → tasdiq)
async function cardBook(body, token) {
  const b = await req('POST', '/booking/bookings', { ...body, payment: 'card' }, token);
  if (b.status !== 'hold') return b;
  const t = await req('POST', '/payment/checkout/booking', { bookingId: b.id, provider: 'click' }, token);
  await req('POST', `/payment/transactions/${t.id}/authorize`, { code: '111111' }, token);
  return req('GET', `/booking/bookings/${b.id}`, null, token);
}
const noCr = await req('POST', '/booking/bookings', { roomId: 'chust-m4', start: nextHour(3), hours: 1, payment: 'credit' }, ct);
ok(noCr.status === 400 && noCr.code === 'no_credits', 'kirish paketlari (kredit) endi ishlatilmaydi');
// Idempotentlik kaliti foydalanuvchiga bog'langan: boshqa mijoz birovning bronini ololmaydi
{
  const ct2 = await login('+99894' + String(Math.floor(1e6 + Math.random() * 9e6)), 'client');
  const key = { 'idempotency-key': 'same-key-' + phone };
  const body = { roomId: 'chust-m4', start: new Date(Date.now() + 20 * 60e3).toISOString(), hours: 1, payment: 'card' };
  const a = await req('POST', '/booking/bookings', body, ct, key);
  const bb = await req('POST', '/booking/bookings', body, ct2, key);
  ok(a.status === 'hold' && bb.id !== a.id && bb.clientPhone !== a.clientPhone, 'idempotentlik kaliti boshqa mijozga birovning bronini qaytarmaydi');
  await req('POST', `/booking/bookings/${a.id}/cancel`, null, ct);
  if (bb.id) await req('POST', `/booking/bookings/${bb.id}/cancel`, null, ct2);
}
// Obunasiz: to'liq narx
const b1 = await cardBook({ roomId: 'chust-m4', start: new Date(Date.now() + 10 * 60e3).toISOString(), hours: 1 }, ct);
ok(b1.status === 'confirmed' && !b1.member && b1.discount === 0 && b1.amount === b1.fullAmount && b1.amount > 0, `obunasiz bron: to'liq narx ${b1.amount} so'm`);

// Obuna: bir martalik, muddatli
const q = await req('GET', '/payment/quote?months=3&promo=CSPACE');
ok(q.total === Math.round((Math.round((99000 * 3 * 0.9) / 1000) * 1000 * 0.85) / 1000) * 1000, `obuna narxi: 3 oy + CSPACE = ${q.total}`);
const tx = await req('POST', '/payment/checkout/abonement', { months: 3, provider: 'payme', promo: 'CSPACE' }, ct, { 'idempotency-key': 'k-' + phone });
const tx2 = await req('POST', '/payment/checkout/abonement', { months: 3, provider: 'payme', promo: 'CSPACE' }, ct, { 'idempotency-key': 'k-' + phone });
ok(tx.id && tx.id === tx2.id, 'checkout idempotent');
const failed = await req('POST', `/payment/transactions/${tx.id}/authorize`, { code: '000000' }, ct);
ok(failed.status === 'failed', 'bank rad etdi — to\'lov o\'tmadi');
const paid = await req('POST', `/payment/transactions/${tx.id}/authorize`, { code: '123456' }, ct);
ok(paid.status === 'success', 'qayta urinish — to\'lov o\'tdi');
let w = await req('GET', '/payment/wallet/my', null, ct);
ok(w.active && w.plan && w.abonement.autoRenew === false, `obuna faol (${w.plan}), avtomatik yechilmaydi`);
ok((await req('POST', '/payment/abonement/auto-renew', { value: true }, ct)).status === 400, 'avto-yangilashni yoqib bo\'lmaydi');

const b1dup = await req('POST', '/booking/bookings', { roomId: 'chust-m6', start: b1.start, hours: 1, payment: 'card' }, ct);
ok(b1dup.status === 400 && b1dup.code === 'limit_venue_day', 'bir joyga kuniga bitta bron');

const b2 = await cardBook({ roomId: 'park-m4', start: nextHour(30), hours: 2 }, ct);
ok(b2.status === 'confirmed' && b2.member && b2.discount === 20 && b2.amount < b2.fullAmount, `obunachi narxi: ${b2.fullAmount} → ${b2.amount} (−${b2.discount}%)`);

// --- Admin: zona chegirmasi, ma'lumot va rasm ---
const at = (await req('POST', '/auth/login', { phone: '+998889304030', password: '123456' })).token;
ok((await req('PATCH', '/venue/admin/venues/kitob-uyi', { discount: 60 }, at)).status === 400, 'chegirma 50% dan oshmaydi');
ok((await req('PATCH', '/venue/partner/venues/chust', { discount: 30 }, null)).status === 401, 'chegirmani faqat admin belgilaydi');
const dsc = await req('PATCH', '/venue/admin/venues/kitob-uyi', { discount: 30, description: 'Yangilangan tavsif', features: ['Tinch zona', 'Kitob fondi'] }, at);
ok(dsc.discount === 30 && dsc.description === 'Yangilangan tavsif', 'admin: 30% chegirma va ma\'lumot yozildi');
const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const ph = await req('POST', '/venue/admin/venues/kitob-uyi/photos', { data: png }, at);
ok(ph.photos?.length === 1, 'admin rasm yukladi');
const img = await fetch(API + ph.photos[0]);
ok(img.ok && img.headers.get('content-type') === 'image/png', 'rasm gateway orqali ochiladi');
const libs = (await req('GET', '/venue/venues'))._.filter((v) => v.kind === 'library');
ok(libs.length >= 2 && libs.every((v) => !('commission' in v)), `kutubxonalar: ${libs.length} ta`);
const qd = await req('GET', `/booking/quote?roomId=kitob-uyi-g4&start=${nextHour(98)}&hours=2`);
ok(qd.discount === 30 && qd.memberAmount < qd.fullAmount, `obunachi narxi: ${qd.fullAmount} → ${qd.memberAmount} so'm`);
const lb = await cardBook({ roomId: 'kitob-uyi-g4', start: nextHour(98), hours: 2 }, ct);
ok(lb.status === 'confirmed' && lb.amount === qd.memberAmount && lb.discount === 30, `kutubxona bron, chegirma bilan: ${lb.amount} so'm`);
const all = await req('GET', `/booking/availability/all?from=${new Date().toISOString()}&to=${nextHour(120)}`);
ok(all._.some((x) => x.roomId === 'kitob-uyi-g4') && !('userId' in all._[0]), 'umumiy bandlik (vaqt filtri uchun)');
ok((await req('POST', '/booking/bookings', { roomId: 'kitob-uyi-g4', start: nextHour(98), hours: 1, payment: 'card' }, ct)).status === 400, 'band vaqtga qayta bron yo\'q');
// Karta ulash va admin mijozlar ko'rinishi
ok((await req('POST', '/payment/cards', { mask: '8600123456784821', brand: 'Uzcard' }, ct)).status === 400, 'to\'liq karta raqami qabul qilinmaydi (faqat niqob)');
const card = await req('POST', '/payment/cards', { mask: '8600 •••• 4821', brand: 'Uzcard', exp: '09/29' }, ct);
ok(card.id && !('userId' in card) && !('number' in card), 'mijoz karta uladi (niqob + token)');
ok((await req('GET', '/payment/cards', null, ct))._.length === 1, 'mijoz o\'z kartalarini ko\'radi');
ok((await req('GET', '/payment/admin/clients', null, ct)).status === 403, 'mijoz boshqa mijozlarni ko\'ra olmaydi');
const me = await req('GET', '/auth/me', null, ct);
const adminUsers = await req('GET', '/auth/admin/users?role=client', null, at);
ok(adminUsers._.some((u) => u.id === me.id && u.lastLoginAt), 'admin har bir kirgan mijozni ko\'radi (oxirgi kirish bilan)');
const acm = await req('GET', '/payment/admin/clients', null, at);
ok(acm[me.id]?.cards[0]?.mask === '8600 •••• 4821' && acm[me.id].paid > 0 && acm[me.id].abonement, 'admin: mijozning kartasi, abonementi va to\'lovlari');
const acb = await req('GET', '/booking/admin/clients', null, at);
ok(acb[me.id]?.bookings >= 2, `admin: mijoz bronlari (${acb[me.id]?.bookings})`);
ok((await req('GET', `/booking/admin/bookings?userId=${me.id}`, null, at))._.every((b) => b.userId === me.id), 'admin: bitta mijoz bronlari filtri');
// Admin boshqaruvi: kirish, promo, xabar, bron ismi
ok((await req('POST', '/payment/admin/promos', { code: 'BAHOR25', pct: 60 }, at)).status === 400, 'promo 50% dan oshmaydi');
ok((await req('POST', '/payment/admin/promos', { code: 'BAHOR25', pct: 25 }, at)).status === 201, 'promo kod yaratildi');
ok((await req('GET', '/payment/quote?months=1&promo=BAHOR25', null, ct)).promoPct === 25, 'yangi promo kod narxda ishlaydi');
ok((await req('DELETE', '/payment/admin/promos/BAHOR25', null, at)).ok, 'promo kod o\'chirildi');
ok((await req('GET', '/payment/quote?months=1&promo=BAHOR25', null, ct)).promoPct === 0, 'o\'chirilgan kod ishlamaydi');
ok((await req('POST', '/notify/admin/broadcast', { title: 'Yangi joy', body: 'Chilonzorda ochildi' }, ct)).status === 403, 'mijoz xabar tarqata olmaydi');
ok((await req('POST', '/notify/admin/broadcast', { title: 'Yangi joy', body: 'Chilonzorda ochildi', audience: 'all' }, at)).ok, 'admin hammaga xabar yubordi');
ok((await req('POST', '/notify/admin/broadcast', { title: 'Shaxsiy', body: 'Faqat sizga', audience: 'one', userIds: ['u_boshqa'] }, at)).ok, 'admin bitta mijozga xabar yubordi');
await sleep(300);
const inbox = (await req('GET', '/notify/notifications/my', null, ct))._;
ok(inbox.some((e) => e.title === 'Yangi joy') && !inbox.some((e) => e.title === 'Shaxsiy'), 'mijoz umumiy xabarni oladi, boshqaning shaxsiy xabarini ko\'rmaydi');
ok(inbox.some((e) => /obunasi faollashdi/.test(e.title)), 'mijozga obuna faollashgani haqida xabar bordi');
const b3 = await req('POST', '/booking/bookings', { roomId: 'labzak-m6', start: nextHour(50), hours: 1, payment: 'card' }, ct);
ok(b3.status === 'hold' && b3.amount > 0, `karta bron: hold, ${b3.amount} so'm`);
const ctx3 = await req('POST', '/payment/checkout/booking', { bookingId: b3.id, provider: 'click' }, ct);
const p3 = await req('POST', `/payment/transactions/${ctx3.id}/authorize`, { code: '111111' }, ct);
ok(p3.status === 'success', 'karta to\'lovi o\'tdi');
const b3after = await req('GET', `/booking/bookings/${b3.id}`, null, ct);
ok(b3after.status === 'confirmed' && b3after.paid, `to'langandan keyin darhol: ${b3after.status}`);

const noFace = await req('GET', `/booking/bookings/${b1.id}/qr`, null, ct);
ok(noFace.status === 403 && noFace.code === 'face_required', 'QR "Keldim" (face-control) dan oldin berilmaydi');
const selfie = 'data:image/jpeg;base64,' + Buffer.alloc(4000, 7).toString('base64');
ok((await req('POST', `/booking/bookings/${b1.id}/arrive`, { selfie: png }, ct)).code === 'selfie_bad', 'bo\'sh/xira selfi rad etiladi');
const arr = await req('POST', `/booking/bookings/${b1.id}/arrive`, { selfie }, ct);
ok(arr.arrivedAt && arr.face?.enrolled, `"Keldim" + face-control o'tdi (birinchi selfi namuna bo'ldi) ${arr.error || ''}`);
ok((await req('GET', '/auth/me', null, ct)).hasFace === true, 'mijoz profilida yuz namunasi saqlandi');
const qr = await req('GET', `/booking/bookings/${b1.id}/qr`, null, ct);
ok(qr.token?.startsWith('JOYLA2.'), 'imzolangan QR olindi');

// --- HAMKOR ---
ok((await req('POST', '/auth/otp/request', { phone: '+998905556677', app: 'partner' })).sent === true, 'hamkor ilovasiga istalgan raqam bilan kirish mumkin');
const pt = await login('+998901112233', 'partner');
ok(!!pt, 'hamkor (C Space) kirdi');
const forged2 = await req('POST', '/booking/partner/scan', { token: qr.token.slice(0, -2) + 'xx', venueId: 'chust' }, pt);
ok(forged2.ok === false, `soxta QR rad etildi: ${forged2.error}`);
const wrongVenue = await req('POST', '/booking/partner/scan', { token: qr.token, venueId: 'park' }, pt);
ok(wrongVenue.ok === false, 'boshqa filial QR\'i rad etildi');
await sleep(10500); // sweep: 30 daqiqalik eslatma
ok((await req('GET', '/notify/notifications/my', null, ct))._.some((e) => /30 daqiqadan keyin/.test(e.title)), 'bron 30 daqiqa oldin eslatma keldi');
const prev = await req('POST', '/booking/partner/scan', { token: qr.token, venueId: 'chust', preview: true }, pt);
ok(prev.ok && prev.preview && prev.faces?.arrival?.startsWith('data:image') && prev.faces?.reference && prev.booking.status === 'confirmed', 'skaner: avval mijoz yuzi (namuna + selfi) ko\'rsatiladi, kirish hali yo\'q');
const scan = await req('POST', '/booking/partner/scan', { token: qr.token, venueId: 'chust' }, pt);
ok(scan.ok && scan.booking.status === 'checked_in', `QR skan → mijoz kirdi ${scan.error || ''}`);
const again = await req('POST', '/booking/partner/scan', { token: qr.token, venueId: 'chust' }, pt);
ok(again.ok === false, 'qayta skan rad etildi');
const rej = await req('POST', `/booking/partner/bookings/${b3.id}/reject`, { reason: 'Xona ta\'mirda' }, pt);
ok(rej.status === 'rejected' && rej.refundAmount === b3.amount, 'hamkor rad etdi → pul to\'liq qaytdi');
const kassir = await login('+998901112244', 'partner');
ok((await req('GET', '/booking/partner/bookings?venueId=park', null, kassir)).status === 403, 'kassir boshqa filialni ko\'ra olmaydi');
const blk = await req('POST', '/venue/partner/venues/chust/blocks', { roomId: 'chust-m6', start: nextHour(72), end: nextHour(74), reason: 'Ta\'mir' }, pt);
ok(blk.id, 'hamkor vaqtni blokladi');
const blocked = await req('POST', '/booking/bookings', { roomId: 'chust-m6', start: nextHour(72), hours: 1, payment: 'card' }, ct);
ok(blocked.status === 409, 'bloklangan vaqtga bron qilib bo\'lmaydi');
await sleep(300);
const fin = await req('GET', '/payment/partner/finance?venueId=chust', null, pt);
ok(fin.summary?.visits >= 1 && fin.summary.net > 0, `hamkor daromadi: ${fin.summary?.net} so'm`);

// --- MIJOZ bekor qilish ---
const cancel = await req('POST', `/booking/bookings/${b2.id}/cancel`, null, ct);
ok(cancel.status === 'cancelled' && cancel.refundAmount === b2.amount, `bekor qilish (>24 soat): ${cancel.refundAmount} so'm to'liq qaytdi`);

// --- Bandlik va abonement amallari ---
const av = await req('GET', `/booking/availability?venueId=chust&from=${new Date(Date.now() - 3600e3).toISOString()}&to=${nextHour(80)}`);
ok(Array.isArray(av._) && av._.some((x) => x.roomId === 'chust-m4') && !('userId' in (av._[0] || {})), 'ommaviy bandlik: shaxsiy ma\'lumotsiz');
ok((await req('POST', '/payment/abonement/guest', { phone: '901234567' }, ct)).status === 400, 'mehmon pass obunada yo\'q');
ok((await req('POST', '/payment/checkout/upgrade', { tier: 'business', provider: 'click' }, ct)).status === 400, 'tarif oshirish yo\'q (bitta obuna)');
ok((await req('POST', '/payment/abonement/refund', null, ct)).status === 400, 'chegirma ishlatilgan — avtomatik qaytarish yo\'q');
const fr = await req('POST', '/payment/abonement/freeze', { days: 7 }, ct);
ok(fr.frozen === true, 'obuna 7 kunga muzlatildi');
const frb = await req('POST', '/booking/bookings', { roomId: 'yunusabad-m4', start: nextHour(150), hours: 1, payment: 'card' }, ct);
ok(frb.status === 'hold' && !frb.member && frb.discount === 0, 'muzlatilganda chegirma ishlamaydi (to\'liq narx)');
const unf = await req('POST', '/payment/abonement/unfreeze', null, ct);
ok(unf.frozen === false, 'muzlatish bekor qilindi');

// --- ADMIN ---
ok((await req('POST', '/auth/login', { phone: '+998889304030', password: 'xato' })).status === 403, 'admin: noto\'g\'ri parol rad etildi');
ok((await req('POST', '/auth/otp/request', { phone: '+998889304030', app: 'admin' })).status === 403, 'admin: SMS orqali kirish yopiq');
ok(!!at, 'admin raqam + parol bilan kirdi');
ok((await req('GET', '/payment/admin/finance', null, ct)).status === 403, 'mijoz admin moliyasini ko\'ra olmaydi');
const af = await req('GET', '/payment/admin/finance', null, at);
ok(af.revenue > 0, `admin: daromad ${af.revenue}, komissiya ${af.commission}, hamkorga qarz ${af.partnerUnpaid}`);
const run = await req('POST', '/payment/admin/payouts/run', {}, at);
ok(run.payouts?.length >= 1, `hamkorlarga to'lov: ${run.payouts?.length} ta`);
await sleep(7500);
const po = await req('GET', '/payment/admin/payouts', null, at);
ok(po.payouts.some((p) => p.status === 'paid'), 'to\'lov bank orqali o\'tdi (paid)');
const ev = await req('GET', '/notify/admin/events', null, at);
ok(ev._.length > 5, `audit jurnali: ${ev._.length} hodisa`);
const internal = await req('GET', '/booking/internal/stats');
ok(internal.status === 403, 'ichki endpointlar tashqaridan yopiq');
const sus = await req('PATCH', '/venue/admin/venues/elbek', { status: 'suspended' }, at);
ok(sus.status === 'suspended', 'admin filialni to\'xtatdi');
const susBook = await req('POST', '/booking/bookings', { roomId: 'elbek-m4', start: nextHour(5), hours: 1, payment: 'card' }, ct);
ok(susBook.status === 400, 'to\'xtatilgan filialga bron yo\'q');
await req('PATCH', '/venue/admin/venues/elbek', { status: 'active' }, at);

const pt0 = pt;
// --- YANGI HAMKOR: istalgan raqam → SMS → ariza → admin tasdiqlaydi; hamkorlar bir-biridan ajratilgan ---
{
  const np = '+998935550101';
  ok((await req('POST', '/auth/otp/request', { phone: np, app: 'partner' })).sent === true, 'yangi hamkor: istalgan raqamga SMS kod');
  ok((await req('POST', '/auth/otp/verify', { phone: np, app: 'partner', code: '9999' })).status === 400, 'yangi hamkor: noto\'g\'ri kod rad etildi');
  const v1 = await req('POST', '/auth/otp/verify', { phone: np, app: 'partner', code: '1234' });
  ok(v1.user?.status === 'draft' && v1.isNew === true, 'yangi hamkor kodni kiritib kirdi (ariza to\'ldirilmagan)');
  let pt = v1.token;
  ok((await req('GET', '/booking/partner/bookings?venueId=park', null, pt)).status === 403, 'tasdiqlanmagan hamkor C Space bronlarini ko\'ra olmaydi');
  ok((await req('POST', '/auth/partner/apply', { name: 'Ali', company: 'X', venueName: 'Y', kind: 'coworking', district: 'Chilonzor', address: 'qisqa' }, pt)).status === 400, 'ariza: noto\'g\'ri ma\'lumot rad etildi');
  const ap = await req('POST', '/auth/partner/apply', { name: 'Aziz Karimov', company: 'Ijod Hub MChJ', venueName: 'Ijod Hub Chilonzor', kind: 'coworking', district: 'Chilonzor', address: 'Bunyodkor ko\'chasi, 12', seats: 30 }, pt);
  ok(ap.user?.status === 'pending' && ap.user?.application?.venueName === 'Ijod Hub Chilonzor', 'ariza yuborildi (ko\'rib chiqilmoqda)');
  const apps = await req('GET', '/auth/admin/users?role=partner', null, at);
  const me = apps._.find((u) => u.phone === np);
  ok(me?.status === 'pending', 'admin arizani ko\'rdi');
  const nv = await req('POST', '/venue/admin/venues', { name: 'Ijod Hub Chilonzor', address: 'Bunyodkor ko\'chasi, 12', district: 'Chilonzor', kind: 'coworking', partner: 'Ijod Hub MChJ', partnerId: me.partnerId, rooms: [{ name: 'Hot desk', type: 'hotdesk', capacity: 1, seats: 30, price: 100000 }] }, at);
  await req('PATCH', `/venue/admin/venues/${nv.id}`, { status: 'active' }, at);
  const appr = await req('PATCH', `/auth/admin/users/${me.id}`, { status: 'active', venueIds: [nv.id] }, at);
  ok(appr.status === 'active' && appr.venueIds?.includes(nv.id), 'admin tasdiqladi va filial biriktirdi');
  const rf = await req('POST', '/auth/refresh', null, pt);
  pt = rf.token;
  const myV = await req('GET', '/venue/partner/venues', null, pt);
  ok(myV._.length === 1 && myV._[0].id === nv.id, 'yangi hamkor faqat o\'z filialini ko\'radi');
  ok((await req('GET', '/booking/partner/bookings?venueId=park', null, pt)).status === 403, 'yangi hamkor boshqa hamkor bronlarini ko\'ra olmaydi');
  ok((await req('GET', `/payment/partner/finance?venueId=park`, null, pt)).status === 403, 'yangi hamkor boshqa hamkor moliyasini ko\'ra olmaydi');
  ok((await req('GET', `/booking/partner/bookings?venueId=${nv.id}`, null, pt0)).status === 403, 'C Space yangi hamkor bronlarini ko\'ra olmaydi');
  ok((await req('GET', `/booking/partner/bookings?venueId=${nv.id}`, null, pt)).status === 200, 'yangi hamkor o\'z bronlarini ko\'radi');
  const pubV = await req('GET', '/venue/venues');
  ok((pubV._.venues ?? pubV._).some?.((v) => v.id === nv.id), 'yangi joy mijozlar ilovasida ko\'rinadi');
  // Rad etish oqimi
  const rp = '+998935550102';
  await req('POST', '/auth/otp/request', { phone: rp, app: 'partner' });
  const r1 = await req('POST', '/auth/otp/verify', { phone: rp, app: 'partner', code: '1234' });
  await req('POST', '/auth/partner/apply', { name: 'Sardor Aliyev', company: 'Kitob Uy', venueName: 'Kitob Uy', kind: 'library', district: 'Yunusobod', address: 'Amir Temur 100' }, r1.token);
  const rid = (await req('GET', '/auth/admin/users?role=partner', null, at))._.find((u) => u.phone === rp).id;
  const rj = await req('PATCH', `/auth/admin/users/${rid}`, { status: 'rejected', note: 'Manzil aniqlanmadi' }, at);
  ok(rj.status === 'rejected', 'admin arizani rad etdi');
  const r2 = await req('POST', '/auth/otp/request', { phone: rp, app: 'partner' }).then(() => req('POST', '/auth/otp/verify', { phone: rp, app: 'partner', code: '1234' }));
  ok((await req('POST', '/auth/otp/request', { phone, app: 'partner' })).status === 403, 'mijoz raqami bilan hamkor ilovasiga kirib bo\'lmaydi');
  ok(r2.user?.status === 'rejected' && r2.user?.reviewNote === 'Manzil aniqlanmadi', 'rad etilgan hamkor sababni ko\'radi va qayta yubora oladi');
}

// --- Mijoz ilovasida SMSdan keyin "Hamkor" tanlash ---
{
  const bp = '+998935550103';
  await req('POST', '/auth/otp/request', { phone: bp, app: 'client' });
  const v = await req('POST', '/auth/otp/verify', { phone: bp, app: 'client', code: '1234' });
  ok(v.isNew === true, 'yangi raqam: SMSdan keyin tanlov (mijoz/hamkor)');
  const form = { name: 'Dilshod Rahimov', company: 'Study Room', venueName: 'Study Room Mirobod', kind: 'library', district: 'Mirobod', address: 'Mirobod ko\'chasi 5' };
  ok((await req('POST', '/auth/become-partner', form, v.token)).status === 400, 'hamkorlik arizasi parolsiz qabul qilinmaydi');
  const b = await req('POST', '/auth/become-partner', { ...form, password: 'Hamkor123' }, v.token);
  ok(b.user?.role === 'partner' && b.user?.status === 'pending' && b.user?.hasPassword, 'mijoz ilovasidan hamkorlik arizasi parol bilan yuborildi');
  const ck = await req('POST', '/auth/check', { phone: bp });
  ok(ck.method === 'password' && ck.role === 'partner', 'mijoz ilovasida hamkor raqami → parol maydoni');
  ok((await req('POST', '/auth/check', { phone: bp, app: 'partner' })).method === 'password', 'hamkor ilovasida ham → parol maydoni');
  const pv = await req('POST', '/auth/login', { phone: bp, password: 'Hamkor123', app: 'partner' });
  ok(pv.user?.status === 'pending', 'o\'sha raqam va parol bilan kirdi (ariza ko\'rib chiqilmoqda)');
  // Super admin tasdiqlaydi → hamkor chiqib, qayta raqam + parol bilan kiradi (qayta ro'yxatdan o'tmaydi)
  const own = (await req('POST', '/auth/login', { phone: '+998889304030', password: '123456' })).token;
  const sv = await req('POST', '/venue/admin/venues', { name: 'Study Room Mirobod', address: 'Mirobod ko\'chasi 5', kind: 'library', partnerId: b.user.partnerId, phone: bp }, own);
  await req('PATCH', `/venue/admin/venues/${sv.id}`, { status: 'active' }, own);
  ok((await req('PATCH', `/auth/admin/users/${b.user.id}`, { status: 'active', venueIds: [sv.id] }, own)).status === 'active', 'super admin arizani tasdiqladi');
  ok((await req('POST', '/auth/check', { phone: bp })).method === 'password', 'tasdiqdan keyin ham raqam → parol (SMS va ro\'yxat emas)');
  const after = await req('POST', '/auth/login', { phone: bp, password: 'Hamkor123', app: 'partner' });
  ok(after.token && after.user.status === 'active' && after.user.venueIds.includes(sv.id) && !after.user.mustChangePassword, 'tasdiqlangan hamkor o\'z paroli bilan kabinetga kirdi');
  const tmp = await req('POST', `/auth/admin/users/${b.user.id}/password`, { password: 'Bir1martalik' }, own);
  ok(tmp.mustChangePassword, 'parolni unutsa: super admin bir martalik parol berdi');
  ok((await req('POST', '/auth/login', { phone: bp, password: 'Hamkor123', app: 'partner' })).status === 403, 'eski parol endi ishlamaydi');
  const tl = await req('POST', '/auth/login', { phone: bp, password: 'Bir1martalik', app: 'partner' });
  ok(tl.token && tl.user.mustChangePassword, 'bir martalik parol bilan kirdi → yangi parol so\'raladi');
  ok((await req('POST', '/auth/password', { current: 'Bir1martalik', next: 'OzParolim9' }, tl.token)).ok, 'hamkor o\'z yangi parolini qo\'ydi');
  ok((await req('POST', '/auth/login', { phone: bp, password: 'Bir1martalik', app: 'partner' })).status === 403, 'bir martalik parol qayta ishlamaydi');
  ok((await req('POST', '/auth/login', { phone: bp, password: 'OzParolim9', app: 'partner' })).token, 'yangi parol bilan kirdi');
  // Parolni unutdim (mijoz ilovasidan hamkor raqami): SMS kod + yangi parol, hamkor sifatida
  await sleep(31000);
  await req('POST', '/auth/otp/request', { phone: bp, app: 'partner' });
  const fr = await req('POST', '/auth/password/reset', { phone: bp, code: '1234', next: 'Unutdim77', app: 'partner' });
  ok(fr.token && fr.user.role === 'partner', 'hamkor "Parolni unutdim" orqali yangi parol qo\'ydi');
  // Parol qo'yilmagan eski hamkor: SMS bilan kiradi, keyin parol qo'yishi shart
  const old = await req('POST', '/auth/check', { phone: '+998901112244' });
  ok(old.method === 'otp' && old.role === 'partner', 'parolsiz eski hamkor → SMS (hamkor sifatida)');
  await req('POST', '/auth/otp/request', { phone: '+998901112244', app: 'partner' });
  const ov = await req('POST', '/auth/otp/verify', { phone: '+998901112244', app: 'partner', code: '1234' });
  ok(ov.token && ov.user.hasPassword === false, 'parolsiz hamkor kirdi va undan parol so\'raladi');
  ok((await req('POST', '/auth/become-partner', { name: 'X Y', company: 'AA', venueName: 'BB', kind: 'cafe', district: 'Chilonzor', address: 'manzil 12' }, ct)).status === 400, 'faol mijoz hisobini hamkorga aylantirib bo\'lmaydi');
}

// --- HAMKOR: yangi filial, rasmlar, bron soatlari ---
{
  const pt2 = await login('+998901112233', 'partner');
  const nb = await req('POST', '/venue/partner/venues', { name: 'C Space Sergeli', address: 'Sergeli 5-mavze, 12', district: 'Sergeli', lat: 41.22, lng: 69.22, bookFrom: 10, bookTo: 20, closedDays: [0], rooms: [{ name: 'Meeting S', type: 'meeting', capacity: 4, price: 90000 }] }, pt2);
  ok(nb.status === 'pending' && nb.hours === '10:00–20:00', `hamkor 12-filialni qo'shdi (tekshiruvda) ${nb.error || ''}`);
  const ref = await req('POST', '/auth/refresh', null, pt2);
  ok(ref.user.venueIds.includes(nb.id), 'yangi filial hamkor hisobiga biriktirildi');
  const ph2 = await req('POST', `/venue/partner/venues/${nb.id}/photos`, { data: png }, ref.token);
  ok(ph2.photos?.length === 1, 'hamkor filialga rasm yukladi');
  ok(!(await req('GET', '/venue/venues'))._.some((v) => v.id === nb.id), 'tekshirilmagan filial mijozlarga ko\'rinmaydi');
  const at2 = (await req('POST', '/auth/login', { phone: '+998889304030', password: '123456' })).token;
  await req('PATCH', `/venue/admin/venues/${nb.id}`, { status: 'active' }, at2);
  ok((await req('GET', '/venue/venues'))._.some((v) => v.id === nb.id && v.photos.length === 1), 'admin tasdiqladi → filial rasmi bilan xaritada');
  const sch = await req('PATCH', '/venue/partner/venues/chust', { bookFrom: 9, bookTo: 21, closedDays: [] }, ref.token);
  ok(sch.bookFrom === 9 && sch.hours === '24/7', 'hamkor bron soatlarini belgiladi');
  const late = new Date(); late.setUTCDate(late.getUTCDate() + 3); late.setUTCHours(17, 0, 0, 0); // 22:00 Toshkent
  while ([0, 6].includes(new Date(+late + 5 * 3600e3).getUTCDay())) late.setUTCDate(late.getUTCDate() + 1); // dam olish kuni emas
  const oh = await req('POST', '/booking/bookings', { roomId: `${nb.id}-0`, start: late.toISOString(), hours: 1, payment: 'card' }, ct);
  ok(oh.code === 'out_of_hours', `ish vaqtidan tashqari bron rad etildi: ${oh.error}`);
  ok((await req('PATCH', '/venue/partner/venues/park', { bookFrom: 20, bookTo: 10 }, kassir)).status === 403, 'kassir o\'zga filial soatini o\'zgartira olmaydi');
}

// --- HAMJAMIYAT: username, guruh chat, post, like, obuna, o'yin, yulduz, coin ---
{
  const me0 = await req('GET', '/social/me', null, ct);
  ok(me0.username && me0.usernameSet === false && me0.coins >= 15, `social profil yaratildi, tashrif uchun coin: ${me0.coins}`);
  const un = 'tester_' + phone.slice(-4);
  const pf = await req('PATCH', '/social/me', { username: un, bio: 'QA', interests: ['IT', 'Dizayn'] }, ct);
  ok(pf.username === un && pf.usernameSet, 'username o\'rnatildi');
  const other = await login('+99891' + String(Math.floor(1e6 + Math.random() * 9e6)), 'client');
  const taken = 'band_' + phone.slice(-4);
  await req('PATCH', '/social/me', { username: taken }, other);
  ok((await req('PATCH', '/social/me', { username: taken }, ct)).code === 'username_taken', 'band username rad etiladi');
  ok((await req('PATCH', '/social/me', { username: 'A B' }, ct)).code === 'bad_username', 'noto\'g\'ri username rad etiladi');
  const chats = await req('GET', '/social/chats', null, ct);
  ok(chats._.some((c) => c.id === 'g_it') && chats._.some((c) => c.id === 'g_design'), 'qiziqishlar bo\'yicha guruhlarga avtomatik qo\'shildi');
  const msg = await req('POST', '/social/chats/g_it/messages', { text: 'Salom, dasturchilar!' }, ct);
  ok(msg.id && msg.user.username === un, 'guruhga xabar yuborildi');
  const rep = await req('POST', '/social/chats/g_it/messages', { text: 'Javob', replyTo: msg.id }, ct);
  ok(rep.replyTo?.id === msg.id, 'xabarga javob (reply)');
  const r = await req('POST', `/social/messages/${msg.id}/react`, { emoji: '🔥' }, ct);
  ok(r.reactions['🔥']?.length === 1, 'xabarga reaksiya');
  ok((await req('POST', '/social/chats/g_chess/messages', { text: 'x' }, ct)).status === 403, 'a\'zo bo\'lmagan guruhga yozib bo\'lmaydi');
  await req('POST', '/social/groups/g_chess/join', null, ct);
  ok((await req('POST', '/social/chats/g_chess/messages', { text: 'Partiya?' }, ct)).id, 'guruhga qo\'shilib yozdi');
  // Ilova ichidagi video qo'ng'iroq (WebRTC signalizatsiya server orqali)
  const call = await req('POST', '/social/chats/g_it/call', { video: true }, ct);
  ok(call.id && call.video === true, 'video qo\'ng\'iroq boshlandi (ilova ichida)');
  const page = await fetch(`${API}/social/call/g_it`);
  ok(page.ok && (await page.text()).includes('RTCPeerConnection'), 'qo\'ng\'iroq sahifasi gateway orqali ochiladi');
  const j1 = await req('POST', '/social/calls/g_it/join', {}, ct);
  ok(j1.peerId && Array.isArray(j1.ice), 'qo\'ng\'iroqqa qo\'shildi (peer + ICE)');
  const sig = await req('POST', '/social/calls/g_it/signal', { peer: j1.peerId, to: j1.peerId, type: 'state', data: { mic: false } }, ct);
  ok(!sig.error, 'signal yuborildi');
  const pl = await req('GET', `/social/calls/g_it/poll?peer=${j1.peerId}&since=0`, null, ct);
  ok(pl.ended === false && pl.call?.participants >= 1, 'poll: qo\'ng\'iroq faol, ishtirokchi hisoblandi');
  await req('POST', '/social/calls/g_it/leave', { peer: j1.peerId }, ct);
  ok((await req('DELETE', '/social/chats/g_it/call', null, ct)).ok, 'qo\'ng\'iroq tugatildi');
  // Storislar
  const st = await req('POST', '/social/stories', { text: 'Bugun Chustda 🚀', bg: '#7C2086' }, ct);
  ok(st.id || st.story?.id, 'stori joylandi');
  const sl = await req('GET', '/social/stories', null, ct);
  ok(Array.isArray(sl._) && sl._.some((g) => g.mine && g.items.length), 'storilar ro\'yxatida mening storim bor');
  const post = await req('POST', '/social/posts', { text: 'Bugun C Space Chustda ishladim 🚀' }, ct);
  ok(post.id && post.award.coins === 3, 'post: +5 ⭐ +3 coin');
  // Ikkinchi mijoz: obuna, like, izoh, DM
  const phone2 = '+99894' + String(Math.floor(1e6 + Math.random() * 9e6));
  const c2 = await login(phone2, 'client');
  await req('PATCH', '/social/me', { username: 'second_' + phone2.slice(-4), interests: ['IT'] }, c2);
  const fol = await req('POST', `/social/users/${me0.userId}/follow`, null, c2);
  ok(fol.isFollowing && fol.followers === 1, 'obuna bo\'ldi');
  const lk = await req('POST', `/social/posts/${post.id}/like`, null, c2);
  ok(lk.liked && lk.likes === 1, 'postga like');
  const unlk = await req('POST', `/social/posts/${post.id}/like`, null, c2);
  ok(!unlk.liked && unlk.likes === 0, 'like qaytarib olindi');
  await req('POST', `/social/posts/${post.id}/like`, null, c2);
  const cm = await req('POST', `/social/posts/${post.id}/comments`, { text: 'Zo\'r!' }, c2);
  ok(cm.comments.length === 1, 'izoh qoldirildi');
  const feed = await req('GET', '/social/feed?scope=following', null, c2);
  ok(feed._.some((p) => p.id === post.id), 'obunalar lentasida post bor');
  const dm = await req('POST', `/social/dm/${me0.userId}`, null, c2);
  await req('POST', `/social/chats/${dm.id}/messages`, { text: 'Salom!' }, c2);
  const myChats = await req('GET', '/social/chats', null, ct);
  ok(myChats._.find((c) => c.id === dm.id)?.unread === 1, 'shaxsiy xabar: o\'qilmagan 1');
  // O'yin
  const g = await req('POST', '/social/chats/g_it/games', { question: '2 + 2 = ?', options: ['3', '4', '5'], answer: 1 }, ct);
  ok(g.id && g.answered === null, 'guruhda viktorina tashkil qilindi');
  ok((await req('POST', `/social/games/${g.id}/answer`, { option: 1 }, ct)).status === 400, 'tashkilotchi o\'z savoliga javob bera olmaydi');
  const coinsBefore = (await req('GET', '/payment/coins/my', null, c2)).balance;
  const ans = await req('POST', `/social/games/${g.id}/answer`, { option: 1 }, c2);
  ok(ans.correct && ans.win.place === 1 && ans.win.coins === 40, 'birinchi to\'g\'ri javob: +40 ⭐ +40 coin');
  const coinsAfter = (await req('GET', '/payment/coins/my', null, c2)).balance;
  ok(coinsAfter === coinsBefore + 40, `coin hamyoni to'ldi: ${coinsBefore} → ${coinsAfter}`);
  ok((await req('POST', `/social/games/${g.id}/answer`, { option: 0 }, c2)).code === 'answered', 'qayta javob berib bo\'lmaydi');
  const daily = await req('POST', '/social/daily', null, c2);
  ok(daily.coins >= 3 && daily.streak === 1, 'kunlik bonus');
  const lb = await req('GET', '/social/leaderboard', null, c2);
  ok(lb.top.length >= 2 && lb.me > 0, `reyting: siz #${lb.me}`);
  const inbox2 = (await req('GET', '/notify/notifications/my', null, ct))._;
  ok(inbox2.some((e) => /obuna/.test(e.body || '')) && inbox2.some((e) => /Like/.test(e.title)), 'obuna va like haqida bildirishnoma');

  // Coin bilan bepul kirish va abonementga coin
  const ac = (await req('POST', '/auth/login', { phone: '+998889304030', password: '123456' })).token;
  await req('POST', `/payment/admin/coins/${me0.userId}`, { amount: 2000, reason: 'Test bonusi' }, ac);
  const cb0 = (await req('GET', '/payment/coins/my', null, ct)).balance;
  const cbk = await req('POST', '/booking/bookings', { roomId: 'shevchenko-m4', start: nextHour(140), hours: 1, payment: 'coins' }, ct);
  ok(cbk.status === 'confirmed' && cbk.coins > 0, `coin bilan bron (bepul kirish): ${cbk.coins} coin ${cbk.error || ''}`);
  ok((await req('GET', '/payment/coins/my', null, ct)).balance === cb0 - cbk.coins, 'coin yechildi');
  await req('POST', `/booking/bookings/${cbk.id}/cancel`, null, ct);
  ok((await req('GET', '/payment/coins/my', null, ct)).balance === cb0, 'bekor qilinganda coin to\'liq qaytdi');
  const abq = await req('GET', '/payment/quote?tier=start&months=1');
  const ctx4 = await req('POST', '/payment/checkout/abonement', { tier: 'start', months: 1, provider: 'click', coins: 100 }, c2);
  ok(ctx4.amount === abq.total - Math.min(100, coinsAfter + daily.coins) * 500 || ctx4.amount < abq.total, `abonement to'lovi coin bilan kamaydi: ${ctx4.amount} < ${abq.total}`);
  const adm = await req('GET', '/social/admin/overview', null, ac);
  ok(adm.users >= 2 && adm.posts >= 1, 'admin: hamjamiyat statistikasi');
  const coinsAdmin = await req('GET', '/payment/admin/coins', null, ac);
  ok(coinsAdmin.earned > 0, 'admin: coin iqtisodiyoti');
  const hide = await req('PATCH', `/social/admin/posts/${post.id}`, { hidden: true }, ac);
  ok(hide.ok && !(await req('GET', '/social/feed', null, c2))._.some((p) => p.id === post.id), 'admin postni yashirdi');
}

// --- Administratorlar: faqat super admin ---
{
  const na = await req('POST', '/auth/admin/admins', { name: 'Moliya xodimi', phone: '+998 90 555 00 11', password: 'parol12345', adminRole: 'finance' }, at);
  ok(na.id && na.adminRole === 'finance', 'super admin yangi admin qo\'shdi');
  ok((await req('POST', '/auth/admin/admins', { name: 'X', phone: '+998905550012', password: '123' }, at)).status === 400, 'qisqa parol rad etildi');
  const ft = (await req('POST', '/auth/login', { phone: '+998905550011', password: 'parol12345' })).token;
  ok(!!ft, 'yangi admin parol bilan kirdi');
  ok((await req('POST', '/auth/admin/admins', { name: 'Hack', phone: '+998905550013', password: 'parol12345' }, ft)).status === 403, 'oddiy admin admin qo\'sha olmaydi');
  ok((await req('PATCH', '/auth/admin/users/u_admin', { status: 'blocked' }, ft)).status === 403, 'oddiy admin super adminni bloklay olmaydi');
  ok((await req('PATCH', `/auth/admin/admins/${na.id}`, { status: 'blocked' }, at)).status === 'blocked', 'super admin adminni blokladi');
  ok((await req('POST', '/auth/login', { phone: '+998905550011', password: 'parol12345' })).status === 403, 'bloklangan admin kira olmaydi');
  ok((await req('DELETE', `/auth/admin/admins/${na.id}`, null, at)).ok === true, 'super admin adminni o\'chirdi');
  ok((await req('DELETE', '/auth/admin/admins/u_admin', null, at)).status === 400, 'super adminni o\'chirib bo\'lmaydi');
}

// --- Hamkor va admin profili + storislar ---
{
  const ptp = await login('+998901112233', 'partner');
  const atp = (await req('POST', '/auth/login', { phone: '+998889304030', password: '123456' })).token;
  const pm = await req('GET', '/social/me', null, ptp);
  ok(pm.status === 200 && pm.staff === 'partner' && pm.verified, 'hamkor profili ochiladi (rasmiy belgi bilan)');
  const am = await req('PATCH', '/social/me', { bio: 'JoySpace jamoasi' }, atp);
  ok(am.status === 200 && am.bio === 'JoySpace jamoasi' && am.staff === 'admin', 'admin profilini tahrirladi');
  const px = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  ok(!!(await req('PATCH', '/social/me', { avatar: px }, ptp)).avatar, 'hamkor profil rasmini almashtirdi');
  const ps = await req('POST', '/social/stories', { text: 'Bugun 20% chegirma!', bg: '#7C2086' }, ptp);
  ok(ps.status === 201 && (ps.award?.coins ?? 0) === 0, 'hamkor storis joyladi (coin berilmaydi)');
  const seen = (await req('GET', '/social/stories', null, ct))._.find((g) => g.user.userId === pm.userId);
  ok(seen && seen.user.staff === 'partner', 'mijoz hamkor storisini ko\'radi');
  ok((await req('POST', `/social/stories/${ps.id}/reply`, { text: 'salom' }, ct)).code === 'no_reply', 'rasmiy storisga javob yozilmaydi');
  const lb = (await req('GET', '/social/leaderboard', null, ct))._.top;
  ok(!lb.some((u) => u.staff), 'hamkor va adminlar reytingga kirmaydi');
  ok((await req('DELETE', `/social/stories/${ps.id}`, null, ptp)).status === 200, 'hamkor storisini o\'chirdi');
}

// --- Storis: 24 soat, haftasiga 6 ta bepul, keyin har biri 2 coin ---
{
  const sc = await login('+99895' + String(Math.floor(1e6 + Math.random() * 9e6)), 'client');
  const coinsOf = async () => (await req('GET', '/social/me', null, sc)).coins;
  const q0 = (await req('GET', '/social/me', null, sc)).storyQuota;
  ok(q0 && q0.free === 6 && q0.price === 2, 'storis kvotasi: haftasiga 6 ta bepul, keyin 2 coin');
  let firstId = null;
  for (let i = 0; i < 6; i++) { const r = await req('POST', '/social/stories', { text: `Storis ${i + 1}` }, sc); firstId ??= r.id; if (r.status !== 201 || r.paidCoins) ok(false, `bepul storis #${i + 1}`); }
  const st = (await req('GET', '/social/stories', null, sc))._.find((g) => g.mine).items[0];
  ok(Math.abs(+new Date(st.expiresAt) - +new Date(st.at) - 24 * 3600e3) < 5000, 'storis 24 soatda o\'chadi');
  await req('DELETE', `/social/stories/${firstId}`, null, sc);
  ok((await req('GET', '/social/me', null, sc)).storyQuota.free === 0, 'o\'chirilgan storis ham haftalik limitga kiradi');
  const before = await coinsOf();
  const p7 = await req('POST', '/social/stories', { text: 'Pullik storis' }, sc);
  const after = await coinsOf();
  ok(p7.status === 201 && p7.paidCoins === 2 && before - after === 2, `7-storis 2 coin (${before} → ${after})`);
  let last;
  for (let i = 0; i < 40; i++) { last = await req('POST', '/social/stories', { text: 'yana' }, sc); if (last.status !== 201) break; }
  ok(last.status === 402 && last.code === 'no_coins' && (await coinsOf()) < 2, 'coin tugasa storis qo\'yilmaydi (402)');
}

// --- Hamkor: admin raqam + parol bilan qo'shadi, parol bilan kirish, unutdim (SMS) ---
{
  const at2 = (await req('POST', '/auth/login', { phone: '+998889304030', password: '123456' })).token;
  const pp = '+99877' + String(Math.floor(1e6 + Math.random() * 9e6));
  const v = await req('POST', '/venue/admin/venues', { name: 'Parol test ' + pp.slice(-4), address: 'Test ko\'chasi 1', kind: 'coworking' }, at2);
  const np = await req('POST', '/auth/admin/partners', { phone: pp, name: 'Test hamkor', password: 'Vaqt123', venueIds: [v.id] }, at2);
  ok(np.id && np.existing === false && np.hasPassword && np.mustChangePassword && np.venueIds.includes(v.id), 'admin yangi hamkorni raqam va vaqtinchalik parol bilan qo\'shdi');
  const v2 = await req('POST', '/venue/admin/venues', { name: 'Parol test 2 ' + pp.slice(-4), address: 'Test ko\'chasi 2', kind: 'library', partnerId: np.partnerId }, at2);
  const again = await req('POST', '/auth/admin/partners', { phone: pp, venueIds: [v2.id] }, at2);
  ok(again.existing === true && again.venueIds.length === 2 && again.partnerId === np.partnerId, 'shu raqamga ikkinchi joy — o\'sha hamkorga filial bo\'lib qo\'shildi');
  ok((await req('POST', '/auth/check', { phone: pp, app: 'partner' })).method === 'password', 'hamkor ilovasi parol so\'raydi');
  ok((await req('POST', '/auth/check', { phone: pp })).role === 'partner', 'mijoz ilovasida hamkor raqami taniladi (hamkor kabinetiga yo\'naltiriladi)');
  ok((await req('POST', '/auth/login', { phone: pp, password: 'Vaqt123' })).status === 403, 'hamkor paroli admin kirishida ishlamaydi');
  ok((await req('POST', '/auth/login', { phone: pp, password: 'xato12', app: 'partner' })).status === 403, 'noto\'g\'ri parol rad etildi');
  const pl = await req('POST', '/auth/login', { phone: pp, password: 'Vaqt123', app: 'partner' });
  ok(pl.token && pl.user.role === 'partner' && pl.user.mustChangePassword, 'hamkor parol bilan kirdi, parolni almashtirish so\'raladi');
  await req('POST', '/auth/otp/request', { phone: pp, app: 'partner' });
  ok((await req('POST', '/auth/otp/verify', { phone: pp, app: 'partner', code: '1234' })).code === 'password_required', 'parolli hamkor SMS bilan to\'g\'ridan-to\'g\'ri kira olmaydi');
  ok((await req('POST', '/auth/password', { current: 'xato12', next: 'Yangi1234' }, pl.token)).status === 403, 'joriy parol noto\'g\'ri bo\'lsa almashtirilmaydi');
  const ch = await req('POST', '/auth/password', { current: 'Vaqt123', next: 'Yangi1234' }, pl.token);
  ok(ch.ok && !ch.user.mustChangePassword, 'hamkor o\'z parolini qo\'ydi');
  ok((await req('POST', '/auth/login', { phone: pp, password: 'Yangi1234', app: 'partner' })).token, 'yangi parol bilan kirish');
  ok((await req('POST', '/auth/password/reset', { phone: pp, code: '0000', next: 'Tiklandi99' })).status >= 400, 'noto\'g\'ri SMS kod bilan parol tiklanmaydi');
  const rs = await req('POST', '/auth/password/reset', { phone: pp, code: '1234', next: 'Tiklandi99' });
  ok(rs.token && rs.user.role === 'partner', 'parolni unutdim: SMS kod bilan yangi parol qo\'yildi');
  ok((await req('POST', '/auth/login', { phone: pp, password: 'Tiklandi99', app: 'partner' })).token, 'tiklangan parol bilan kirish');
  const ar = await req('POST', `/auth/admin/users/${np.id}/password`, { password: 'Admin777' }, at2);
  ok(ar.mustChangePassword && (await req('POST', '/auth/login', { phone: pp, password: 'Admin777', app: 'partner' })).token, 'admin hamkor parolini yangiladi');
  ok((await req('POST', '/auth/admin/partners', { phone: phone, password: 'Vaqt123' }, at2)).status === 400, 'mijoz raqami hamkor qilib berilmaydi');
}

// --- Komissiyani faqat bosh administrator belgilaydi ---
{
  const own = (await req('POST', '/auth/login', { phone: '+998889304030', password: '123456' })).token;
  const ap = '+99878' + String(Math.floor(1e6 + Math.random() * 9e6));
  await req('POST', '/auth/admin/admins', { phone: ap, name: 'Oddiy admin', password: 'Admin12345' }, own);
  const sub = (await req('POST', '/auth/login', { phone: ap, password: 'Admin12345' })).token;
  const v0 = (await req('GET', '/venue/admin/venues', null, own))._[0];
  const r1 = await req('PATCH', `/venue/admin/venues/${v0.id}`, { commission: { credit: 0.3, card: 0.25 } }, sub);
  ok(r1.status === 403, 'oddiy admin komissiyani o\'zgartira olmaydi');
  const r2 = await req('PATCH', `/venue/admin/venues/${v0.id}`, { commission: v0.commission, discount: v0.discount }, sub);
  ok(r2.id === v0.id && !r2.error, 'oddiy admin komissiyaga tegmasdan boshqa maydonlarni saqlay oladi');
  const r3 = await req('PATCH', `/venue/admin/venues/${v0.id}`, { commission: { credit: 0.25, card: 0.18 } }, own);
  ok(r3.commission.credit === 0.25 && r3.commission.card === 0.18, 'bosh administrator komissiyani belgiladi (25% / 18%)');
  ok((await req('POST', '/venue/admin/venues', { name: 'Kom test ' + ap.slice(-4), address: 'X', commission: { credit: 0.1, card: 0.1 } }, sub)).status === 403, 'oddiy admin yangi joyga komissiya qo\'ya olmaydi');
  const nv = await req('POST', '/venue/admin/venues', { name: 'Kom test2 ' + ap.slice(-4), address: 'X', commission: { credit: 0.12, card: 0.1 } }, own);
  ok(nv.commission?.credit === 0.12, 'bosh administrator yangi joyni komissiya bilan qo\'shdi');
  await req('PATCH', `/venue/admin/venues/${v0.id}`, { commission: v0.commission }, own);
}

// --- Mijoz shaxsiy paroli + super admin nazorati (parol, telefon) ---
{
  const own = (await req('POST', '/auth/login', { phone: '+998889304030', password: '123456' })).token;
  const cp = '+99879' + String(Math.floor(1e6 + Math.random() * 9e6));
  const t0 = await login(cp, 'client');
  ok((await req('POST', '/auth/check', { phone: cp })).method === 'otp', 'parolsiz mijoz SMS bilan kiradi');
  const me0 = await req('GET', '/auth/me', null, t0);
  ok(me0.hasPassword === false, 'yangi mijozda parol yo\'q');
  ok((await req('POST', '/auth/password', { next: 'Mijoz1234' }, t0)).ok, 'mijoz o\'z parolini qo\'ydi');
  const ck = await req('POST', '/auth/check', { phone: cp });
  ok(ck.method === 'password' && ck.role === 'client', 'endi mijoz ilovasi parol so\'raydi');
  ok((await req('POST', '/auth/otp/verify', { phone: cp, app: 'client', code: '1234' })).code === 'password_required', 'parolli mijoz faqat SMS bilan kira olmaydi');
  const pl = await req('POST', '/auth/login', { phone: cp, password: 'Mijoz1234', app: 'client' });
  ok(pl.token && pl.user.role === 'client', 'mijoz telefon + parol bilan kirdi');
  ok((await req('POST', '/auth/login', { phone: cp, password: 'Mijoz1234' })).status === 403, 'mijoz paroli admin kirishida ishlamaydi');
  await req('POST', '/auth/otp/request', { phone: cp, app: 'client' });
  ok((await req('POST', '/auth/password/reset', { phone: cp, code: '1234', next: 'Yangi5678', app: 'client' })).token, 'mijoz parolni SMS orqali tikladi');
  // oddiy admin parol/telefon o'zgartira olmaydi
  const ap = '+99871' + String(Math.floor(1e6 + Math.random() * 9e6));
  await req('POST', '/auth/admin/admins', { phone: ap, name: 'Yordamchi', password: 'Admin12345' }, own);
  const sub = (await req('POST', '/auth/login', { phone: ap, password: 'Admin12345' })).token;
  ok((await req('POST', `/auth/admin/users/${me0.id}/password`, { password: 'Boshqa111' }, sub)).status === 403, 'oddiy admin parolni o\'zgartira olmaydi');
  ok((await req('POST', `/auth/admin/users/${me0.id}/phone`, { phone: '+998712223344' }, sub)).status === 403, 'oddiy admin telefonni o\'zgartira olmaydi');
  ok((await req('POST', '/auth/admin/users/u_admin/password', { password: 'Hack1234' }, own)).status === 400, 'bosh admin paroli bu yo\'l bilan o\'zgarmaydi');
  // super admin: parol va telefon
  const rp = await req('POST', `/auth/admin/users/${me0.id}/password`, { password: 'Vaqt7777' }, own);
  ok(rp.mustChangePassword, 'super admin mijozga vaqtinchalik parol berdi');
  const np = '+99879' + String(Math.floor(1e6 + Math.random() * 9e6));
  ok((await req('POST', `/auth/admin/users/${me0.id}/phone`, { phone: '+998889304030' }, own)).status === 400, 'band raqamga o\'tkazib bo\'lmaydi');
  const ch = await req('POST', `/auth/admin/users/${me0.id}/phone`, { phone: np }, own);
  ok(ch.phone === np && ch.id === me0.id, 'super admin telefon raqamini almashtirdi (hisob o\'sha)');
  ok((await req('POST', '/auth/login', { phone: cp, password: 'Vaqt7777', app: 'client' })).status === 403, 'eski raqam bilan kirib bo\'lmaydi');
  const nl = await req('POST', '/auth/login', { phone: np, password: 'Vaqt7777', app: 'client' });
  ok(nl.token && nl.user.id === me0.id && nl.user.mustChangePassword, 'yangi raqam + yangi parol bilan kirdi, parol almashtirish so\'raladi');
  const fin = await req('POST', '/auth/password', { current: 'Vaqt7777', next: 'Shaxsiy999' }, nl.token);
  ok(fin.ok && !fin.user.mustChangePassword, 'mijoz o\'z shaxsiy parolini qo\'ydi');
  const ar = await req('POST', `/auth/admin/users/${(await req('POST', '/auth/login', { phone: ap, password: 'Admin12345' })).user.id}/password`, { password: 'AdminYangi1' }, own);
  ok(ar.mustChangePassword && (await req('POST', '/auth/login', { phone: ap, password: 'AdminYangi1' })).token, 'super admin boshqa admin parolini tikladi');
}

console.log(`\n${pass} o'tdi, ${fail} xato`);
process.exit(fail ? 1 : 0);
