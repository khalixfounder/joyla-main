// AUTH SERVICE — foydalanuvchilar, OTP, JWT, rollar. O'z bazasi: auth/data/db.json
import { bad, created, emit, forbidden, notFound, nowIso, requireInternal, requireUser, serve, signJwt, store, uid } from './lib.mjs';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DEMO_CODE = process.env.DEMO_OTP || '1234';
const OTP_TTL = 5 * 60 * 1000;
const MAX_ATTEMPTS = 5;
const ADMIN_PHONE = process.env.ADMIN_PHONE || '+998889304030';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '123456';
const LOCK_MS = 15 * 60 * 1000;

// Parollar scrypt bilan, tasodifiy tuz bilan saqlanadi (ochiq matn hech qachon bazaga yozilmaydi)
const hashPassword = (pw) => {
  const salt = crypto.randomBytes(16).toString('hex');
  return `scrypt$${salt}$${crypto.scryptSync(String(pw), salt, 32).toString('hex')}`;
};
const checkPassword = (pw, stored) => {
  const [, salt, hex] = String(stored || '').split('$');
  if (!salt || !hex) return false;
  const a = crypto.scryptSync(String(pw), salt, 32);
  const b = Buffer.from(hex, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};

const db = store(dir, () => ({
  users: [
    { id: 'u_admin', phone: ADMIN_PHONE, passwordHash: hashPassword(ADMIN_PASSWORD), name: 'Bosh administrator', role: 'admin', adminRole: 'owner', status: 'active', createdAt: nowIso() },
    { id: 'u_cspace', phone: '+998901112233', name: 'C Space menejeri', role: 'partner', partnerId: 'p_cspace', venueIds: ['park', 'newport', 'chust', 'labzak', 'yunusabad', 'elbek', 'aero', 'beruniy', 'muqimiy', 'shevchenko', 'swg'], status: 'active', createdAt: nowIso() },
    { id: 'u_chust', phone: '+998901112244', name: 'Chust filiali kassiri', role: 'partner', partnerId: 'p_cspace', venueIds: ['chust'], status: 'active', createdAt: nowIso() },
  ],
  otps: {},
}));

// Mavjud bazani yangilash: eski demo adminlar o'rniga yagona admin (raqam + parol)
{
  const users = db.data.users;
  db.data.users = users.filter((u) => !(u.role === 'admin' && ['+998900000000', '+998900000001'].includes(u.phone) && u.id !== 'u_admin'));
  let a = db.data.users.find((u) => u.id === 'u_admin');
  if (!a) db.data.users.push((a = { id: 'u_admin', name: 'Bosh administrator', role: 'admin', adminRole: 'owner', status: 'active', createdAt: nowIso() }));
  if (a.phone !== ADMIN_PHONE || !a.passwordHash || process.env.ADMIN_PASSWORD_RESET === '1') {
    a.phone = ADMIN_PHONE;
    a.passwordHash = hashPassword(ADMIN_PASSWORD);
  }
  db.save();
}

const normPhone = (p) => {
  const d = String(p || '').replace(/\D/g, '');
  const full = d.length === 9 ? '998' + d : d;
  if (!/^998\d{9}$/.test(full)) throw bad('Telefon raqami noto\'g\'ri', 'bad_phone');
  return '+' + full;
};
const ADMIN_ROLES = ['admin', 'finance'];
/** Faqat super admin; token eski bo'lsa ham bazadagi holat tekshiriladi */
function requireOwner(ctx) {
  const t = requireUser(ctx, 'admin');
  const me = db.data.users.find((x) => x.id === t.sub);
  if (!me || me.adminRole !== 'owner' || me.status !== 'active') throw forbidden('Faqat super admin uchun', 'owner_only');
  return t;
}
const publicUser = (u) => ({ id: u.id, phone: u.phone, name: u.name, firstName: u.firstName, lastName: u.lastName, birthDate: u.birthDate, gender: u.gender, role: u.role, adminRole: u.adminRole, partnerId: u.partnerId, venueIds: u.venueIds, email: u.email, city: u.city, avatar: u.avatar, goal: u.goal, status: u.status, hasFace: !!u.face, application: u.application, hasPassword: !!u.passwordHash, mustChangePassword: !!u.mustChangePassword, reviewNote: u.reviewNote, createdAt: u.createdAt, lastLoginAt: u.lastLoginAt });
const tokenFor = (u) => signJwt({ sub: u.id, role: u.role, adminRole: u.adminRole, partnerId: u.partnerId, venueIds: u.venueIds, name: u.name });

const checkOtp = (phone, code) => {
  const otp = db.data.otps[phone];
  if (!otp || Date.now() - otp.sentAt > OTP_TTL) throw bad('Kod eskirgan. Yangisini so\'rang', 'otp_expired');
  if (otp.attempts >= MAX_ATTEMPTS) throw bad('Urinishlar tugadi. Yangi kod so\'rang', 'otp_locked');
  if (String(code) !== otp.code) {
    otp.attempts++;
    db.save();
    throw bad(`Kod noto'g'ri. ${MAX_ATTEMPTS - otp.attempts} urinish qoldi`, 'otp_wrong');
  }
  delete db.data.otps[phone];
};
const KINDS = ['coworking', 'library', 'cafe'];

function applyAsPartner(u, body) {
  if (!KINDS.includes(body.kind)) throw bad('Joy turini tanlang', 'invalid');
  const application = {
    company: str(body.company, 2, 80, 'Kompaniya nomi'),
    venueName: str(body.venueName, 2, 80, 'Joy nomi'),
    kind: body.kind,
    district: str(body.district, 2, 40, 'Tuman'),
    address: str(body.address, 5, 140, 'Manzil'),
    hours: String(body.hours || '09:00–21:00').slice(0, 20),
    seats: Math.max(1, Math.min(1000, Number(body.seats) || 10)),
    submittedAt: nowIso(),
  };
  u.name = str(body.name, 3, 60, 'Ism');
  u.application = application;
  u.status = 'pending';
  delete u.reviewNote;
  db.save();
  emit('auth', { type: 'partner.applied', severity: 'warn', title: 'Yangi hamkorlik arizasi', body: `${application.venueName} (${application.company}) · ${u.phone}`, userId: u.id });
}

// --- SMS: Eskiz.uz (ESKIZ_EMAIL va ESKIZ_PASSWORD berilsa haqiqiy SMS, aks holda demo kod) ---
const smsEnabled = () => !!(process.env.ESKIZ_EMAIL && process.env.ESKIZ_PASSWORD);
let eskizToken = null;
async function eskizLogin() {
  const fd = new FormData();
  fd.set('email', process.env.ESKIZ_EMAIL);
  fd.set('password', process.env.ESKIZ_PASSWORD);
  const r = await fetch('https://notify.eskiz.uz/api/auth/login', { method: 'POST', body: fd });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j?.data?.token) throw new Error('Eskiz: kirish muvaffaqiyatsiz');
  eskizToken = j.data.token;
}
async function sendSms(phone, message) {
  try {
    if (!eskizToken) await eskizLogin();
    const send = () => {
      const fd = new FormData();
      fd.set('mobile_phone', phone.replace('+', ''));
      fd.set('message', message);
      fd.set('from', process.env.ESKIZ_FROM || '4546');
      return fetch('https://notify.eskiz.uz/api/message/sms/send', { method: 'POST', headers: { Authorization: `Bearer ${eskizToken}` }, body: fd });
    };
    let r = await send();
    if (r.status === 401) { await eskizLogin(); r = await send(); }
    if (!r.ok) throw new Error(`Eskiz: ${r.status}`);
  } catch (e) {
    console.error('[auth] SMS yuborilmadi:', e.message);
    throw bad('SMS yuborib bo\'lmadi. Birozdan so\'ng qayta urinib ko\'ring', 'sms_failed');
  }
}
const str = (v, min, max, label) => {
  const t = String(v ?? '').trim();
  if (t.length < min) throw bad(`${label} kamida ${min} ta belgi bo'lsin`, 'invalid');
  return t.slice(0, max);
};

serve({
  name: 'auth',
  port: Number(process.env.PORT || 4001),
  routes: [
    // --- Kirish: avval raqam. Administrator raqami bo'lsa parol so'raladi, aks holda SMS kod ---
    ['POST', '/check', ({ body }) => {
      const phone = normPhone(body.phone);
      const u = db.data.users.find((x) => x.phone === phone);
      if (u?.status === 'blocked') throw forbidden('Hisob bloklangan. Qo\'llab-quvvatlashga yozing.');
      if (u?.role === 'admin') return { method: 'password', role: 'admin' };
      const app = body.app === 'partner' ? 'partner' : 'client';
      if (u?.role === app && u.passwordHash) return { method: 'password', role: app };
      // Mijoz ilovasiga hamkor raqami kiritilsa: hamkor sifatida tanib, hamkor kabinetiga yo'naltiriladi
      if (app === 'client' && u?.role === 'partner') return { method: u.passwordHash ? 'password' : 'otp', role: 'partner' };
      return { method: 'otp' };
    }],
    // --- OTP ---
    ['POST', '/otp/request', async ({ body }) => {
      const phone = normPhone(body.phone);
      const app = body.app || 'client';
      const u = db.data.users.find((x) => x.phone === phone);
      if (app === 'admin') throw forbidden('Administratorlar raqam va parol bilan kiradi', 'password_required');
      if (u && u.role !== app && app !== 'client') throw forbidden(u.role === 'client' ? 'Bu raqam mijoz ilovasida ro\'yxatdan o\'tgan. Hamkor uchun boshqa raqam kiriting.' : 'Bu raqam bilan bu ilovaga kirib bo\'lmaydi');
      if (u?.status === 'blocked') throw forbidden('Hisob bloklangan. Qo\'llab-quvvatlashga yozing.');
      const prev = db.data.otps[phone];
      if (prev && Date.now() - prev.sentAt < 30_000) throw bad('Kodni qayta yuborish uchun 30 soniya kuting', 'otp_throttled');
      const real = smsEnabled();
      const code = real ? String(crypto.randomInt(1000, 10000)) : DEMO_CODE;
      db.data.otps[phone] = { code, sentAt: Date.now(), attempts: 0 };
      db.save();
      if (real) await sendSms(phone, `JoySpace: tasdiqlash kodi ${code}. Kodni hech kimga bermang.`);
      return { sent: true, ttlSec: OTP_TTL / 1000, demo: !real };
    }],
    ['POST', '/otp/verify', ({ body }) => {
      const phone = normPhone(body.phone);
      const app = body.app || 'client';
      if (app === 'admin') throw forbidden('Administratorlar raqam va parol bilan kiradi', 'password_required');
      if (['client', 'partner'].includes(app) && db.data.users.some((x) => x.phone === phone && x.role === app && x.passwordHash)) throw forbidden('Parol bilan kiring', 'password_required');
      checkOtp(phone, body.code);
      let u = db.data.users.find((x) => x.phone === phone);
      let isNew = false;
      if (!u) {
        if (app === 'partner') {
          // Har kim kira oladi: yangi hamkor avval ilova ichida ariza to'ldiradi, keyin super admin tasdiqlaydi
          u = { id: uid('u_'), phone, name: 'Yangi hamkor', role: 'partner', partnerId: uid('p_'), venueIds: [], status: 'draft', createdAt: nowIso() };
          db.data.users.push(u);
          isNew = true;
          emit('auth', { type: 'partner.registered', title: 'Yangi hamkor ro\'yxatdan o\'tdi', body: `${u.phone} — ariza to'ldirilmoqda`, userId: u.id });
        } else if (app === 'client') {
          u = { id: uid('u_'), phone, name: body.name || 'Mijoz', city: body.city || 'Toshkent', role: 'client', status: 'active', createdAt: nowIso() };
          db.data.users.push(u);
          isNew = true;
          emit('auth', { type: 'user.registered', title: 'Yangi mijoz', body: `${u.phone} ro'yxatdan o'tdi`, userId: u.id });
        } else throw forbidden();
      }
      if (u.role !== app) throw forbidden('Bu ilova sizning rolingiz uchun emas');
      if (u.status === 'blocked') throw forbidden('Hisob bloklangan');
      u.lastLoginAt = nowIso();
      db.save();
      return { token: tokenFor(u), user: publicUser(u), isNew };
    }],

    // --- Hamkor bo'lish arizasi (o'zi ro'yxatdan o'tadi, admin tasdiqlaydi) ---
    ['POST', '/partner/apply', (ctx) => {
      const t = requireUser(ctx, 'partner');
      const u = db.data.users.find((x) => x.id === t.sub);
      if (!u) throw notFound();
      if (!['draft', 'pending', 'rejected'].includes(u.status)) throw bad('Profilingiz allaqachon faol');
      applyAsPartner(u, ctx.body || {});
      return { token: tokenFor(u), user: publicUser(u) };
    }],
    // Mijoz ilovasida SMSdan keyin "Hamkor" tanlansa: yangi hisob hamkor arizasiga aylanadi
    ['POST', '/become-partner', (ctx) => {
      const t = requireUser(ctx, 'client');
      const u = db.data.users.find((x) => x.id === t.sub);
      if (!u) throw notFound();
      if (Date.now() - +new Date(u.createdAt) > 24 * 3600e3 || u.becameClient || u.name !== 'Mijoz') throw bad('Bu raqam allaqachon mijoz sifatida ishlatilgan. Hamkor uchun boshqa raqam bilan kiring.', 'client_in_use');
      // Hamkor keyin raqam + parol bilan kiradi: parol ariza bilan birga qo'yiladi
      if (!u.passwordHash && String(ctx.body?.password || '').length < 6) throw bad('Parol kamida 6 belgi bo\'lsin', 'password_required');
      // Avval ariza tekshiriladi (xato bo'lsa hisob o'zgarmaydi), keyin hisob hamkorga aylanadi
      applyAsPartner(u, ctx.body || {});
      if (ctx.body?.password) u.passwordHash = hashPassword(String(ctx.body.password));
      u.role = 'partner';
      u.partnerId = uid('p_');
      u.venueIds = [];
      delete u.city;
      db.save();
      return { token: tokenFor(u), user: publicUser(u) };
    }],
    // Joriy holat bilan yangi token (masalan, ariza tasdiqlangach filiallar qo'shiladi)
    ['POST', '/refresh', (ctx) => {
      const t = requireUser(ctx);
      const u = db.data.users.find((x) => x.id === t.sub);
      if (!u || ['blocked', 'deleted'].includes(u.status)) throw forbidden('Hisob faol emas');
      return { token: tokenFor(u), user: publicUser(u) };
    }],

    // --- Admin va hamkor: raqam + parol ---
    ['POST', '/login', ({ body }) => {
      const phone = normPhone(body.phone);
      const role = ['partner', 'client'].includes(body.app) ? body.app : 'admin';
      const u = db.data.users.find((x) => x.phone === phone && x.role === role);
      const lock = (db.data.locks ||= {})[phone];
      if (lock && lock.until > Date.now()) throw forbidden(`Juda ko'p urinish. ${Math.ceil((lock.until - Date.now()) / 60000)} daqiqadan keyin qayta urinib ko'ring`, 'locked');
      if (!u || !checkPassword(body.password, u.passwordHash)) {
        const l = (db.data.locks[phone] = { n: (lock && lock.until > Date.now() ? lock.n : lock?.n || 0) + 1, until: 0 });
        if (l.n >= MAX_ATTEMPTS) { l.until = Date.now() + LOCK_MS; l.n = 0; }
        db.save();
        throw forbidden('Raqam yoki parol noto\'g\'ri', 'bad_credentials');
      }
      if (u.status === 'blocked') throw forbidden('Hisob bloklangan');
      delete db.data.locks[phone];
      u.lastLoginAt = nowIso();
      db.save();
      if (role === 'admin') emit('auth', { type: 'admin.login', title: 'Admin kirdi', body: u.name, actor: u.id });
      return { token: tokenFor(u), user: publicUser(u) };
    }],
    ['POST', '/password', (ctx) => {
      const t = requireUser(ctx);
      const u = db.data.users.find((x) => x.id === t.sub);
      if (!u) throw forbidden();
      if (u.passwordHash && !checkPassword(ctx.body.current, u.passwordHash)) throw forbidden('Joriy parol noto\'g\'ri');
      if (String(ctx.body.next || '').length < 6) throw bad('Yangi parol kamida 6 belgi bo\'lsin');
      if (ctx.body.next === ctx.body.current) throw bad('Yangi parol eskisidan farq qilsin');
      u.passwordHash = hashPassword(ctx.body.next);
      delete u.mustChangePassword;
      db.save();
      return { ok: true, user: publicUser(u) };
    }],
    // Hamkor: "Parolni unutdim" — SMS kod + yangi parol
    ['POST', '/password/reset', ({ body }) => {
      const phone = normPhone(body.phone);
      const role = body.app === 'client' ? 'client' : 'partner';
      const u = db.data.users.find((x) => x.phone === phone && x.role === role);
      if (!u) throw notFound('Bu raqam ro\'yxatdan o\'tmagan');
      if (u.status === 'blocked') throw forbidden('Hisob bloklangan');
      if (String(body.next || '').length < 6) throw bad('Yangi parol kamida 6 belgi bo\'lsin');
      checkOtp(phone, body.code);
      u.passwordHash = hashPassword(body.next);
      delete u.mustChangePassword;
      delete (db.data.locks ||= {})[phone];
      u.lastLoginAt = nowIso();
      db.save();
      return { token: tokenFor(u), user: publicUser(u) };
    }],
    // Super admin: telefon raqamini almashtirish (bronlar, obuna, coinlar saqlanadi)
    ['POST', '/admin/users/:id/phone', (ctx) => {
      const a = requireOwner(ctx);
      const u = db.data.users.find((x) => x.id === ctx.params.id);
      if (!u) throw notFound();
      if (u.adminRole === 'owner') throw bad('Bosh administrator raqami server sozlamasida');
      const phone = normPhone(ctx.body.phone);
      if (phone === u.phone) return publicUser(u);
      if (db.data.users.some((x) => x.phone === phone)) throw bad('Bu raqam boshqa hisobda band');
      const old = u.phone;
      u.phone = phone;
      delete db.data.otps[old];
      delete (db.data.locks ||= {})[old];
      db.save();
      emit('auth', { type: 'user.phone_changed', severity: 'warn', title: 'Telefon raqami almashtirildi', body: `${u.name}: ${old} → ${phone}`, actor: a.sub });
      return publicUser(u);
    }],
    // Super admin istalgan foydalanuvchiga yangi vaqtinchalik parol beradi
    ['POST', '/admin/users/:id/password', (ctx) => {
      const a = requireOwner(ctx);
      const u = db.data.users.find((x) => x.id === ctx.params.id);
      if (!u) throw notFound();
      if (u.adminRole === 'owner') throw bad('Bosh administrator parolini faqat o\'zi o\'zgartiradi');
      if (String(ctx.body.password || '').length < 6) throw bad('Parol kamida 6 belgi bo\'lsin');
      u.passwordHash = hashPassword(ctx.body.password);
      u.mustChangePassword = true;
      db.save();
      delete (db.data.locks ||= {})[u.phone];
      emit('auth', { type: 'user.password_reset', severity: 'warn', title: 'Parol yangilandi', body: `${u.name} · ${u.phone}`, actor: a.sub });
      return publicUser(u);
    }],

    // --- Profil ---
    ['GET', '/me', (ctx) => {
      const t = requireUser(ctx);
      const u = db.data.users.find((x) => x.id === t.sub);
      if (!u) throw notFound();
      return publicUser(u);
    }],
    ['PATCH', '/me', (ctx) => {
      const t = requireUser(ctx);
      const u = db.data.users.find((x) => x.id === t.sub);
      if (!u) throw notFound();
      for (const k of ['name', 'email', 'city', 'firstName', 'lastName']) if (typeof ctx.body[k] === 'string') u[k] = ctx.body[k].trim().slice(0, 80);
      if (ctx.body.firstName || ctx.body.lastName) u.name = `${u.firstName || ''} ${u.lastName || ''}`.trim() || u.name;
      if (ctx.body.birthDate !== undefined) {
        const b = String(ctx.body.birthDate);
        const t = +new Date(`${b}T00:00:00Z`);
        const age = (Date.now() - t) / (365.25 * 864e5);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(b) || isNaN(t) || age < 10 || age > 100) throw bad('Tug\'ilgan sana noto\'g\'ri');
        u.birthDate = b;
      }
      if (ctx.body.gender !== undefined) {
        if (!['m', 'f'].includes(ctx.body.gender)) throw bad('Jins noto\'g\'ri');
        u.gender = ctx.body.gender;
      }
      if (ctx.body.avatar === null || ctx.body.avatar === '') delete u.avatar;
      else if (ctx.body.avatar !== undefined) {
        // Faqat kichik JPEG/PNG/WebP rasm (data URI); boshqa narsa (svg, html, url) rad etiladi
        const a = String(ctx.body.avatar);
        if (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(a)) throw bad('Rasm formati noto\'g\'ri');
        if (a.length > 400_000) throw bad('Rasm juda katta');
        u.avatar = a;
      }
      if (ctx.body.face !== undefined) {
        const f = String(ctx.body.face || '');
        if (!f) delete u.face;
        else {
          if (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(f) || f.length > 700_000) throw bad('Yuz rasmi noto\'g\'ri');
          u.face = f;
          u.faceAt = nowIso();
        }
      }
      if (u.role === 'client') u.becameClient = true;
      db.save();
      return publicUser(u);
    }],
    ['DELETE', '/me', (ctx) => {
      const t = requireUser(ctx, 'client');
      const u = db.data.users.find((x) => x.id === t.sub);
      if (!u) throw notFound();
      // TZ 19.5: anonimlashtirish
      Object.assign(u, { phone: `deleted:${u.id}`, name: 'O\'chirilgan foydalanuvchi', email: undefined, status: 'deleted', deletedAt: nowIso() });
      db.save();
      return { ok: true };
    }],

    // --- Admin ---
    ['GET', '/admin/users', (ctx) => {
      requireUser(ctx, 'admin');
      const { role, q } = ctx.query;
      let list = db.data.users;
      if (role) list = list.filter((u) => u.role === role);
      if (q) list = list.filter((u) => (u.phone + u.name).toLowerCase().includes(q.toLowerCase()));
      return list.map(publicUser);
    }],
    ['PATCH', '/admin/users/:id', (ctx) => {
      const a = requireUser(ctx, 'admin');
      const u = db.data.users.find((x) => x.id === ctx.params.id);
      if (!u) throw notFound();
      if (u.id === a.sub) throw bad('O\'zingizni o\'zgartira olmaysiz');
      if (u.role === 'admin') throw forbidden('Administratorlarni faqat super admin boshqaradi', 'owner_only');
      const wasPending = u.status === 'pending';
      if (ctx.body.status === 'rejected' && !wasPending) throw bad('Faqat ko\'rib chiqilayotgan arizani rad etish mumkin');
      if (ctx.body.status && ['active', 'blocked', 'rejected'].includes(ctx.body.status)) u.status = ctx.body.status;
      if (typeof ctx.body.note === 'string') u.reviewNote = ctx.body.note.trim().slice(0, 200);
      if (Array.isArray(ctx.body.venueIds) && u.role === 'partner') u.venueIds = ctx.body.venueIds;
      if (wasPending && u.status !== 'pending') { u.reviewedAt = nowIso(); u.reviewedBy = a.sub; }
      db.save();
      if (wasPending && u.status === 'active') emit('auth', { type: 'partner.approved', title: 'Hamkor tasdiqlandi', body: `${u.application?.venueName ?? u.name} · ${u.phone}`, actor: a.sub, userIds: [u.id] });
      if (wasPending && u.status === 'rejected') emit('auth', { type: 'partner.rejected', title: 'Hamkorlik arizasi rad etildi', body: `${u.application?.venueName ?? u.name}${u.reviewNote ? ' — ' + u.reviewNote : ''}`, actor: a.sub });
      emit('auth', { type: 'user.updated', title: 'Foydalanuvchi yangilandi', body: `${u.name}: ${u.status}`, actor: a.sub });
      return publicUser(u);
    }],
    // --- Administratorlar: faqat super admin (owner) qo'shadi va boshqaradi ---
    ['POST', '/admin/admins', (ctx) => {
      const a = requireOwner(ctx);
      const phone = normPhone(ctx.body.phone);
      if (!/^\+998\d{9}$/.test(phone)) throw bad('Telefon raqam noto\'g\'ri');
      const name = String(ctx.body.name || '').trim().slice(0, 60);
      if (name.length < 2) throw bad('Ismni kiriting');
      const password = String(ctx.body.password || '');
      if (password.length < 8) throw bad('Parol kamida 8 belgi bo\'lsin');
      const adminRole = ADMIN_ROLES.includes(ctx.body.adminRole) ? ctx.body.adminRole : 'admin';
      if (db.data.users.some((u) => u.phone === phone)) throw bad('Bu raqam band');
      const u = { id: uid('u_'), phone, name, role: 'admin', adminRole, passwordHash: hashPassword(password), status: 'active', createdAt: nowIso(), createdBy: a.sub };
      db.data.users.push(u);
      db.save();
      emit('auth', { type: 'admin.created', severity: 'warn', title: 'Yangi administrator qo\'shildi', body: `${u.name} · ${u.phone}`, actor: a.sub });
      return created(publicUser(u));
    }],
    ['PATCH', '/admin/admins/:id', (ctx) => {
      const a = requireOwner(ctx);
      const u = db.data.users.find((x) => x.id === ctx.params.id && x.role === 'admin');
      if (!u) throw notFound();
      if (u.id === a.sub || u.adminRole === 'owner') throw bad('Super adminni o\'zgartirib bo\'lmaydi');
      if (['active', 'blocked'].includes(ctx.body.status)) u.status = ctx.body.status;
      if (ADMIN_ROLES.includes(ctx.body.adminRole)) u.adminRole = ctx.body.adminRole;
      if (typeof ctx.body.name === 'string' && ctx.body.name.trim().length >= 2) u.name = ctx.body.name.trim().slice(0, 60);
      if (ctx.body.password !== undefined) {
        if (String(ctx.body.password).length < 8) throw bad('Parol kamida 8 belgi bo\'lsin');
        u.passwordHash = hashPassword(String(ctx.body.password));
      }
      db.save();
      emit('auth', { type: 'admin.updated', severity: 'warn', title: 'Administrator yangilandi', body: `${u.name}: ${u.status}`, actor: a.sub });
      return publicUser(u);
    }],
    ['DELETE', '/admin/admins/:id', (ctx) => {
      const a = requireOwner(ctx);
      const i = db.data.users.findIndex((x) => x.id === ctx.params.id && x.role === 'admin');
      if (i < 0) throw notFound();
      const u = db.data.users[i];
      if (u.id === a.sub || u.adminRole === 'owner') throw bad('Super adminni o\'chirib bo\'lmaydi');
      db.data.users.splice(i, 1);
      db.save();
      emit('auth', { type: 'admin.deleted', severity: 'warn', title: 'Administrator o\'chirildi', body: `${u.name} · ${u.phone}`, actor: a.sub });
      return { ok: true };
    }],
    ['POST', '/admin/partners', (ctx) => {
      const a = requireUser(ctx, 'admin');
      const phone = normPhone(ctx.body.phone);
      if (phone.length !== 13) throw bad('Telefon raqam noto\'g\'ri');
      const pw = ctx.body.password ? String(ctx.body.password) : '';
      if (pw && pw.length < 6) throw bad('Parol kamida 6 belgi bo\'lsin');
      const venueIds = Array.isArray(ctx.body.venueIds) ? ctx.body.venueIds.map(String) : [];
      const ex = db.data.users.find((u) => u.phone === phone);
      if (ex) {
        if (ex.role !== 'partner') throw bad(ex.role === 'client' ? 'Bu raqam mijoz sifatida ro\'yxatdan o\'tgan' : 'Bu raqam band');
        ex.venueIds = Array.from(new Set([...(ex.venueIds || []), ...venueIds]));
        const passwordSet = !!pw && (!ex.passwordHash || !!ctx.body.resetPassword);
        if (passwordSet) { ex.passwordHash = hashPassword(pw); ex.mustChangePassword = true; }
        if (['draft', 'pending', 'rejected'].includes(ex.status) && ex.venueIds.length) ex.status = 'active';
        db.save();
        return { ...publicUser(ex), existing: true, passwordSet };
      }
      const u = { id: uid('u_'), phone, name: ctx.body.name || 'Hamkor menejeri', role: 'partner', partnerId: ctx.body.partnerId || uid('p_'), venueIds, status: 'active', createdAt: nowIso(), ...(pw ? { passwordHash: hashPassword(pw), mustChangePassword: true } : {}) };
      db.data.users.push(u);
      db.save();
      emit('auth', { type: 'partner.created', title: 'Hamkor menejeri qo\'shildi', body: `${u.name} · ${u.phone}`, actor: a.sub });
      return created({ ...publicUser(u), existing: false, passwordSet: !!pw });
    }],

    // --- Ichki ---
    ['GET', '/internal/users/:id', (ctx) => {
      requireInternal(ctx);
      const u = db.data.users.find((x) => x.id === ctx.params.id);
      if (!u) throw notFound();
      return publicUser(u);
    }],
    ['GET', '/internal/users/:id/face', (ctx) => {
      requireInternal(ctx);
      const u = db.data.users.find((x) => x.id === ctx.params.id);
      if (!u) throw notFound();
      return { face: u.face || null, at: u.faceAt };
    }],
    ['POST', '/internal/users/:id/face', (ctx) => {
      requireInternal(ctx);
      const u = db.data.users.find((x) => x.id === ctx.params.id);
      if (!u) throw notFound();
      if (!u.face) { u.face = String(ctx.body.face).slice(0, 700_000); u.faceAt = nowIso(); db.save(); }
      return { ok: true };
    }],
    // Hamkor yangi filial qo'shganda — filial hisobiga biriktiriladi
    ['POST', '/internal/users/:id/venues', (ctx) => {
      requireInternal(ctx);
      const u = db.data.users.find((x) => x.id === ctx.params.id);
      if (!u || u.role !== 'partner') throw notFound();
      u.venueIds = Array.from(new Set([...(u.venueIds || []), String(ctx.body.venueId)]));
      db.save();
      return publicUser(u);
    }],
    ['GET', '/admin/stats', (ctx) => (requireUser(ctx, 'admin'), userStats())],
    ['GET', '/internal/stats', (ctx) => (requireInternal(ctx), userStats())],
  ],
});

function userStats() {
      const c = db.data.users.filter((u) => u.role === 'client');
      const weekAgo = Date.now() - 7 * 864e5;
      return { clients: c.length, newWeek: c.filter((u) => +new Date(u.createdAt) > weekAgo).length, partners: db.data.users.filter((u) => u.role === 'partner').length };
}
