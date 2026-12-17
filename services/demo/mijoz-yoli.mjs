// Ko'rgazma: yangi mijozning noldan to'liq onlayn yo'li — faqat gateway orqali, jonli serverda.
// Ishga tushirish: cd services && node demo/mijoz-yoli.mjs
const API = process.env.API || 'http://localhost:8090/api';
const C = { b: (s) => `\x1b[1m${s}\x1b[0m`, g: (s) => `\x1b[32m${s}\x1b[0m`, y: (s) => `\x1b[33m${s}\x1b[0m`, m: (s) => `\x1b[35m${s}\x1b[0m`, d: (s) => `\x1b[2m${s}\x1b[0m`, r: (s) => `\x1b[31m${s}\x1b[0m` };
const som = (n) => `${Math.round(n).toLocaleString('ru-RU').replace(/\s/g, ' ')} so'm`;
let step = 0;
const title = (t) => console.log(`\n${C.m('━━ ' + ++step + '. ' + t)}`);
const say = (t) => console.log('   ' + t);

async function req(method, p, body, token) {
  const r = await fetch(API + p, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error || r.status), { status: r.status, code: j.code });
  return j;
}
const rnd = () => '+99893' + String(Math.floor(1e6 + Math.random() * 9e6));
async function client(phone, name) {
  await req('POST', '/auth/otp/request', { phone, app: 'client' });
  const v = await req('POST', '/auth/otp/verify', { phone, app: 'client', code: '1234' });
  await req('PATCH', '/auth/me', { name, city: 'Toshkent' }, v.token);
  return v;
}
async function buy(token, tier) {
  const tx = await req('POST', '/payment/checkout/abonement', { tier, months: 1, provider: 'click' }, token);
  return { tx, done: await req('POST', `/payment/transactions/${tx.id}/authorize`, { code: '123456' }, token) };
}
// Toshkent vaqti bilan ertaga soat H:00
const tomorrowAt = (h) => {
  const t = new Date(Date.now() + 5 * 3600e3);
  t.setUTCDate(t.getUTCDate() + 1);
  t.setUTCHours(h, 0, 0, 0);
  return new Date(t.getTime() - 5 * 3600e3);
};
const overlap = (aS, aE, bS, bE) => aS < bE && bS < aE;

// 0. Admin zonalarga chegirma belgilaydi
title('ADMIN: zonalarga chegirma belgilaydi (0–50%)');
const admin = await req('POST', '/auth/login', { phone: '+998889304030', password: '123456' });
for (const [id, d] of [['kitob-uyi', 30], ['chust', 20]]) {
  const v = await req('PATCH', `/venue/admin/venues/${id}`, { discount: d }, admin.token);
  say(`${C.b(v.name)} → ${C.y('−' + v.discount + '%')}`);
}
try {
  await req('PATCH', '/venue/admin/venues/chust', { discount: 60 }, admin.token);
} catch (e) {
  say(C.d(`50% dan ortig'i rad etildi: "${e.message}"`));
}

// Boshqa mijoz ertaga 14:00–16:00 ga C Space Chust "Meeting room S" ni band qiladi
const other = await client(rnd(), 'Boshqa mijoz');
await buy(other.token, 'pro');
const START = tomorrowAt(14), HOURS = 2;
await req('POST', '/booking/bookings', { roomId: 'chust-m4', start: START.toISOString(), hours: HOURS, payment: 'credit' }, other.token).catch(() => {});

// 1. Ro'yxatdan o'tish
title("MIJOZ: ro'yxatdan o'tish (telefon + SMS kod)");
const phone = rnd();
await req('POST', '/auth/otp/request', { phone, app: 'client' });
say(`${phone} raqamiga SMS kod yuborildi`);
const me = await req('POST', '/auth/otp/verify', { phone, app: 'client', code: '1234' });
await req('PATCH', '/auth/me', { name: 'Aziza', city: 'Toshkent' }, me.token);
say(`Kod to'g'ri → ${me.isNew ? C.g('yangi hisob ochildi') : 'kirdi'}: Aziza, Toshkent`);
const T = me.token;

// 2. Tariflar
title('Tarifni tanlash');
const plans = await req('GET', '/payment/plans');
for (const t of plans.tiers) say(`${t.id.padEnd(9)} ${String(t.credits).padStart(2)} kirish / oy   ${som(t.monthPrice)}`);
const tier = plans.tiers.find((t) => t.id === 'pro');
say(`Tanlandi: ${C.b(tier.id.toUpperCase())} — ${tier.credits} kirish, hamma joylarda amal qiladi`);

// 3. To'lov
title("To'lov (Click → SMS tasdiq)");
const { tx, done } = await buy(T, 'pro');
say(`Tranzaksiya ${tx.id}: ${som(tx.amount)} → ${done.status === 'success' ? C.g('to\'landi') : C.r(done.status)}`);
let w = await req('GET', '/payment/wallet/my', null, T);
say(`Abonement faol: ${C.b(w.balance + ' kirish')}, ${w.abonement.periodEnd.slice(0, 10)} gacha`);

// 4. Joylar katalogi
title("Barcha joylar (coworking, kutubxona, kafe) — narx va chegirmalar");
const venues = await req('GET', '/venue/venues');
const kindName = { coworking: 'Coworking', library: 'Kutubxona', cafe: 'Kafe' };
for (const k of ['coworking', 'library', 'cafe']) {
  const list = venues.filter((v) => v.kind === k);
  say(`${C.b(kindName[k])}: ${list.length} ta — ${list.slice(0, 4).map((v) => v.name + (v.discount ? C.y(` −${v.discount}%`) : '')).join(', ')}${list.length > 4 ? '…' : ''}`);
}

// 5. Vaqt filtri
title(`Vaqt filtri: ertaga ${String(14).padStart(2, '0')}:00–16:00, uchrashuv xonasi kerak`);
const busy = await req('GET', `/booking/availability/all?from=${START.toISOString()}&to=${new Date(START.getTime() + HOURS * 3600e3).toISOString()}`);
const blocks = await req('GET', `/venue/blocks?from=${START.toISOString()}&to=${new Date(START.getTime() + HOURS * 3600e3).toISOString()}`);
const s0 = +START, e0 = s0 + HOURS * 3600e3;
const rows = [];
for (const v of venues) for (const r of v.rooms.filter((x) => x.type === 'meeting' && x.capacity <= 6)) {
  const taken = busy.some((b) => b.roomId === r.id && overlap(s0, e0, +new Date(b.start), +new Date(b.end))) || blocks.some((b) => b.roomId === r.id && overlap(s0, e0, +new Date(b.start), +new Date(b.end)));
  rows.push({ v, r, taken });
}
const busyRows = rows.filter((x) => x.taken);
say(`${rows.length} ta xona tekshirildi → ${C.g(rows.length - busyRows.length + ' ta bo\'sh')}, ${C.r(busyRows.length + ' ta band')}`);
for (const x of busyRows) say(C.r(`✗ ${x.v.name} · ${x.r.name} — boshqa mijoz bron qilgan, ro'yxatdan chiqarildi`));
const pick = rows.filter((x) => !x.taken).sort((a, b) => (b.v.discount || 0) - (a.v.discount || 0))[0]; // eng katta chegirmali bo'sh xona
const quotes = await Promise.all(rows.filter((x) => !x.taken).slice(0, 5).map(async (x) => ({ x, q: await req('GET', `/booking/quote?roomId=${x.r.id}&start=${START.toISOString()}&hours=${HOURS}`) })));
for (const { x, q } of quotes) say(C.g(`✓ ${x.v.name} · ${x.r.name}`) + `  ${q.discount ? C.d(q.fullCredits + '→') : ''}${q.credits} kirish${q.discount ? C.y(` (−${q.discount}%)`) : ''}`);

// 6. Bron
title(`Bron: ${pick.v.name} · ${pick.r.name}`);
try {
  await req('POST', '/booking/bookings', { roomId: 'chust-m4', start: START.toISOString(), hours: HOURS, payment: 'credit' }, T);
} catch (e) {
  say(C.d(`(Tekshiruv: band xonani olishga urinish → "${e.message}")`));
}
const b = await req('POST', '/booking/bookings', { roomId: pick.r.id, start: START.toISOString(), hours: HOURS, payment: 'credit' }, T);
say(`Bron #${b.number}: ${C.g(b.status === 'confirmed' ? 'DARHOL TASDIQLANDI' : b.status)} — hamkor aralashuvisiz`);
say(`Narx: ${b.discount ? C.d(b.fullCredits + ' kirish → ') : ''}${C.b(b.credits + ' kirish')}${b.discount ? C.y(` (JoySpace chegirmasi −${b.discount}%)`) : ''}`);
w = await req('GET', '/payment/wallet/my', null, T);
say(`Qolgan balans: ${C.b(w.balance + ' kirish')}`);

// 7. QR
title('Kirish: dinamik QR (30 soniyada yangilanadi)');
const qr = await req('GET', `/booking/bookings/${b.id}/qr`, null, T);
say(`${qr.token.slice(0, 30)}…  ${C.d('amal qiladi ' + new Date(qr.validUntil).toLocaleTimeString('ru-RU') + ' gacha')}`);
say(`Joyga kelganda kassir QR'ni skanerlaydi — boshqa hech narsa kerak emas.`);
console.log(`\n${C.g('✓ Yo\'l tugadi:')} ro'yxatdan o'tish → tarif → to'lov → vaqt filtri → bron → QR. Hammasi onlayn.\n`);
