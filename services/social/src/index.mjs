// SOCIAL SERVICE — hamjamiyat: profillar (username), obuna, guruh va shaxsiy chatlar (Telegram uslubi),
// postlar + like + izoh, video chat xonalari, guruh o'yinlari (viktorina), yulduzlar va coin mukofotlari.
// O'z bazasi: social/data/db.json. Coin hamyoni payment servisida (pul domeni) — bu yerdan faqat /internal orqali.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { HttpError, bad, call, created, emit, env, forbidden, notFound, nowIso, requireInternal, requireUser, serve, store, uid } from './lib.mjs';

const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MEDIA = path.join(process.env.DATA_DIR || path.join(dir, 'data'), 'media');
fs.mkdirSync(MEDIA, { recursive: true });
const VIDEO_BASE = process.env.VIDEO_BASE_URL || 'https://meet.ffmuc.net';

export const INTERESTS = ['IT', 'Dizayn', 'Startap', 'Marketing', 'Kitob', 'Ingliz tili', 'IELTS', 'Freelance', 'Fotografiya', 'Sport', 'Shaxmat', 'Musiqa'];
const LEVELS = [[0, 'Yangi'], [50, 'Faol'], [200, 'Yulduz'], [500, 'Super'], [1500, 'Afsona']];
const level = (stars) => {
  let i = 0;
  for (let k = 0; k < LEVELS.length; k++) if (stars >= LEVELS[k][0]) i = k;
  return { name: LEVELS[i][1], index: i, next: LEVELS[i + 1]?.[0] ?? null, from: LEVELS[i][0] };
};
const RULES = { msgStarsPerDay: 30, socialCoinsPerDay: 60, storyHours: 24, storiesPerWeek: 6, storyCoinPrice: 2 };
const WEEK = 7 * 864e5;
/** Mijozning shu haftadagi storislari (o'chirilganlari ham hisoblanadi — o'chirib qayta qo'yish limitni aylanib o'tmaydi) */
function storyQuota(userId) {
  const mine = D().stories.filter((x) => x.userId === userId && Date.now() - +new Date(x.at) < WEEK).sort((a, b) => a.at.localeCompare(b.at));
  const used = mine.length;
  const free = Math.max(0, RULES.storiesPerWeek - used);
  // eng eski storis haftadan chiqqanda bepul joy bo'shaydi
  const nextFreeAt = free > 0 || !mine.length ? null : new Date(+new Date(mine[used - RULES.storiesPerWeek].at) + WEEK).toISOString();
  return { used, limit: RULES.storiesPerWeek, free, price: RULES.storyCoinPrice, nextFreeAt };
}

const QUIZ_BANK = [
  ['Toshkentdagi birinchi metro bekati qaysi yili ochilgan?', ['1977', '1985', '1991', '1966'], 0],
  ['"Startap" so\'zi qaysi tildan kelgan?', ['Nemis', 'Ingliz', 'Fransuz', 'Rus'], 1],
  ['HTML nima?', ['Dasturlash tili', 'Belgilash (markup) tili', 'Ma\'lumotlar bazasi', 'Operatsion tizim'], 1],
  ['Pomodoro usulida bitta sikl necha daqiqa?', ['15', '25', '45', '60'], 1],
  ['"Deadline" so\'zining ma\'nosi?', ['Oxirgi muddat', 'Yig\'ilish', 'Ta\'til', 'Maosh'], 0],
  ['Figma qanday dastur?', ['Buxgalteriya', 'Dizayn', 'Video montaj', 'Antivirus'], 1],
  ['Shaxmatda qaysi dona faqat diagonal yuradi?', ['Ot', 'Fil', 'Ruh', 'Farzin'], 1],
  ['IELTS da eng yuqori ball?', ['8.0', '9.0', '10', '7.5'], 1],
  ['"MVP" startapda nimani anglatadi?', ['Most Valuable Player', 'Minimum Viable Product', 'Main Value Plan', 'Market Value Price'], 1],
  ['Coworking so\'zining asosiy g\'oyasi?', ['Uyda ishlash', 'Umumiy ish joyi', 'Ofis ijarasi 10 yilga', 'Fabrika'], 1],
];

const DEMO = [
  ['u_demo_dilnoza', 'dilnoza', 'Dilnoza Karimova', 'Product designer · Figma ishqibozi', ['Dizayn', 'Startap'], 340],
  ['u_demo_jasur', 'jasur_dev', 'Jasur Aliyev', 'Backend dasturchi, Node.js', ['IT', 'Startap', 'Shaxmat'], 820],
  ['u_demo_malika', 'malika.ielts', 'Malika Yusupova', 'IELTS 8.0 · ingliz tili mentori', ['Ingliz tili', 'IELTS', 'Kitob'], 560],
  ['u_demo_sardor', 'sardor', 'Sardor Rahimov', 'Marketing va SMM', ['Marketing', 'Freelance'], 150],
  ['u_demo_nilufar', 'nilufar_reads', 'Nilufar Qodirova', 'Haftada 1 kitob', ['Kitob', 'Fotografiya'], 95],
];
const GROUPS = [
  ['g_it', 'Dasturchilar', 'IT', '💻', '#2B0059', 'Kod, texnologiya va coworkingda birga ishlash'],
  ['g_design', 'Dizaynerlar', 'Dizayn', '🎨', '#7C2086', 'UI/UX, Figma, portfolio review'],
  ['g_startup', 'Startaplar', 'Startap', '🚀', '#B4236C', 'G\'oyalar, jamoa topish, investorlar'],
  ['g_english', 'English Club', 'Ingliz tili', '🇬🇧', '#1F5FA8', 'Har kuni ingliz tilida suhbat'],
  ['g_ielts', 'IELTS 7+', 'IELTS', '📝', '#0E7C66', 'Speaking partnerlar va mock testlar'],
  ['g_books', 'Kitobxonlar', 'Kitob', '📚', '#8A6A1F', 'Oyiga 4 kitob challenge'],
  ['g_freelance', 'Freelancerlar', 'Freelance', '🧑‍💻', '#5B3DB5', 'Buyurtmalar, narxlar, tajriba'],
  ['g_chess', 'Shaxmat klubi', 'Shaxmat', '♟️', '#333040', 'Coworkingda tanaffusda bir partiya'],
];

function seed() {
  const t = Date.now();
  const at = (minAgo) => new Date(t - minAgo * 60e3).toISOString();
  const profiles = {};
  for (const [id, username, name, bio, interests, stars] of DEMO)
    profiles[id] = { userId: id, username, name, bio, interests, stars, followers: [], following: [], usernameSet: true, demo: true, createdAt: at(60 * 24 * 20) };
  profiles.u_demo_jasur.followers = ['u_demo_dilnoza', 'u_demo_sardor'];
  profiles.u_demo_dilnoza.following = ['u_demo_jasur'];
  profiles.u_demo_sardor.following = ['u_demo_jasur'];
  const chats = GROUPS.map(([id, name, interest, emoji, color, description]) => {
    const members = DEMO.filter((d) => d[4].includes(interest)).map((d) => d[0]);
    return { id, type: 'group', name, interest, emoji, color, description, ownerId: 'system', admins: [], members, official: true, createdAt: at(60 * 24 * 30), lastAt: at(90) };
  });
  const messages = [];
  const say = (chatId, userId, text, minAgo) => messages.push({ id: uid('m_'), chatId, userId, text, kind: 'text', reactions: {}, at: at(minAgo) });
  say('g_it', 'u_demo_jasur', 'Salom hammaga! Bugun C Space Chustda kim bor? Birga ishlaymiz 💪', 180);
  say('g_it', 'u_demo_jasur', 'Node 24 dagi yangi test runner ni sinab ko\'rdim — juda tez.', 95);
  say('g_design', 'u_demo_dilnoza', 'Portfolio review shanba kuni 15:00 da, Park filialida. Kim qo\'shiladi?', 120);
  say('g_startup', 'u_demo_jasur', 'Fintech g\'oya uchun dizayner qidiryapmiz 🚀', 300);
  say('g_startup', 'u_demo_sardor', 'Marketing tomonini olishim mumkin', 240);
  say('g_english', 'u_demo_malika', 'Today\'s topic: remote work vs office. What do you prefer?', 60);
  say('g_ielts', 'u_demo_malika', 'Speaking partner kerak bo\'lsa yozing, har kuni 19:00 da call qilamiz 📞', 200);
  say('g_books', 'u_demo_nilufar', 'Bu oy "Atomic Habits" ni o\'qiyapmiz 📖', 400);
  for (const c of chats) {
    const last = messages.filter((m) => m.chatId === c.id).at(-1);
    if (last) { c.lastAt = last.at; c.lastText = last.text; }
  }
  const posts = [
    { id: uid('p_'), userId: 'u_demo_dilnoza', text: 'C Space Park\'dagi yangi meeting room 😍 Yorug\', tinch va Wi-Fi tez. Shu hafta 3 ta mijoz bilan uchrashuv o\'tkazdim.', likes: ['u_demo_jasur', 'u_demo_malika', 'u_demo_sardor'], comments: [{ id: uid('c_'), userId: 'u_demo_jasur', text: 'Haqiqatan zo\'r joy!', at: at(50) }], at: at(70) },
    { id: uid('p_'), userId: 'u_demo_jasur', text: 'Bugun 6 soat deep work — Pomodoro + coworking = 🔥. JoySpace\'da 820 ⭐ yig\'dim, keyingi daraja yaqin!', likes: ['u_demo_dilnoza', 'u_demo_sardor'], comments: [], at: at(160) },
    { id: uid('p_'), userId: 'u_demo_malika', text: 'IELTS speaking club har payshanba Kitob uyi kutubxonasida. Bepul! JoySpace guruhimizga qo\'shiling 📝', likes: ['u_demo_nilufar'], comments: [], at: at(320) },
  ];
  const games = [];
  return { profiles, chats, messages, posts, games, reads: {}, reports: [] };
}

const db = store(dir, seed);
const D = () => db.data;
D().reports ||= [];
D().reads ||= {};
D().stories ||= [];
// Brend: Joyla → JoySpace (saqlangan matnlar)
for (const p of Object.values(D().profiles || {})) if (p.name === 'Joyla foydalanuvchisi') p.name = 'JoySpace foydalanuvchisi';
for (const p of D().posts || []) if (typeof p.text === 'string') p.text = p.text.replace(/\bJoyla\b/g, 'JoySpace');
db.save();
// Demo storislar: hamjamiyat bo'sh ko'rinmasligi uchun (har ishga tushganda yangilanadi)
{
  const now = Date.now();
  const demo = [
    ['u_demo_dilnoza', 'Bugun Park filialida portfolio review 🎨 15:00 da kutaman!', '#B4236B'],
    ['u_demo_jasur', 'Deep work rejimi: 4 soat, 0 notification 🔥', '#2B0059'],
    ['u_demo_malika', 'IELTS speaking club — payshanba, 19:00. Joy bor! 🗣️', '#0E7C66'],
  ];
  D().stories = D().stories.filter((x) => !x.demo || +new Date(x.expiresAt) > now);
  for (const [userId, text, bg] of process.env.DEMO_MODE === '1' ? demo : []) {
    if (!D().profiles[userId] || D().stories.some((x) => x.demo && x.userId === userId)) continue;
    const at = new Date(now - Math.floor(Math.random() * 5 + 1) * 3600e3);
    D().stories.push({ id: uid('st_'), userId, text, bg, at: at.toISOString(), expiresAt: new Date(+at + 864e5).toISOString(), views: {}, likes: [], demo: true });
  }
  for (const c of D().chats) if (c.call) c.call = undefined;
  // Ishlab chiqarishda (DEMO_MODE yoqilmagan) namuna profillar va ularning yozuvlari o'chiriladi
  if (process.env.DEMO_MODE !== '1') {
    const fake = new Set(Object.values(D().profiles).filter((x) => x.demo).map((x) => x.userId));
    if (fake.size) {
      for (const id of fake) delete D().profiles[id];
      D().messages = D().messages.filter((m) => !fake.has(m.userId));
      D().posts = D().posts.filter((x) => !fake.has(x.userId));
      D().stories = D().stories.filter((x) => !fake.has(x.userId));
      for (const x of Object.values(D().profiles)) {
        if (Array.isArray(x.followers)) x.followers = x.followers.filter((f) => !fake.has(f));
        if (Array.isArray(x.following)) x.following = x.following.filter((f) => !fake.has(f));
      }
      for (const c of D().chats) {
        if (Array.isArray(c.members)) c.members = c.members.filter((m) => !fake.has(m));
        const last = D().messages.filter((m) => m.chatId === c.id).at(-1);
        c.lastAt = last?.at; c.lastText = last?.text;
      }
      for (const x of D().posts) {
        if (Array.isArray(x.likes)) x.likes = x.likes.filter((f) => !fake.has(f));
        if (Array.isArray(x.comments)) x.comments = x.comments.filter((cm) => !fake.has(cm.userId));
      }
    }
  }
  db.save();
}

// ---------- Yordamchilar ----------
const day = () => new Date(Date.now() + 5 * 3600e3).toISOString().slice(0, 10); // Toshkent kuni
const isUsername = (s) => /^[a-z0-9_.]{3,20}$/.test(s);
async function profileOf(userId, name, role) {
  let p = D().profiles[userId];
  // Hamkor va adminlar ham profil/storis yuritadi: rasmiy belgi bilan, reyting va coinlarsiz
  const staff = role === 'partner' || role === 'admin' ? role : undefined;
  if (p && staff && p.role !== staff) { p.role = staff; db.save(); }
  if (!p) {
    let display = name;
    if (!display) {
      const u = await call(env.AUTH_URL, `/internal/users/${userId}`, { timeout: 1500 }).catch(() => null);
      display = u?.name;
    }
    const tr = String(display || '').toLowerCase().replace(/o'|oʻ/g, 'o').replace(/g'|gʻ/g, 'g').replace(/sh/g, 'sh').replace(/[^a-z0-9]/g, '').slice(0, 14);
    let base = tr.length >= 3 && !/^(mijoz|joyla|joyspace)/.test(tr) ? tr : 'user' + userId.replace(/[^a-z0-9]/gi, '').slice(-5).toLowerCase();
    while (Object.values(D().profiles).some((x) => x.username === base)) base += Math.floor(Math.random() * 10);
    p = D().profiles[userId] = { userId, username: base, name: display || 'JoySpace foydalanuvchisi', bio: '', interests: [], stars: 0, followers: [], following: [], usernameSet: false, createdAt: nowIso(), ...(staff ? { role: staff } : {}) };
    db.save();
  }
  return p;
}
const P = (id) => D().profiles[id];
const brief = (id) => {
  const p = P(id);
  if (!p) return { userId: id, username: 'deleted', name: 'Foydalanuvchi', stars: 0, level: level(0) };
  return { userId: p.userId, username: p.username, name: p.name, avatar: p.avatar, stars: p.stars, level: level(p.stars), verified: !!p.role || p.stars >= 500, ...(p.role ? { staff: p.role } : {}) };
};
const fullProfile = (p, viewer) => ({
  ...brief(p.userId), bio: p.bio, interests: p.interests, followers: p.followers.length, following: p.following.length,
  isFollowing: viewer ? p.followers.includes(viewer) : false, followsYou: viewer ? p.following.includes(viewer) : false,
  posts: D().posts.filter((x) => x.userId === p.userId && !x.hidden).length, usernameSet: p.usernameSet, createdAt: p.createdAt,
  rank: Object.values(D().profiles).filter((x) => !x.blocked && x.stars > p.stars).length + 1,
});

function saveImage(data, prefix) {
  const m = /^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(data || ''));
  if (!m) throw bad('Rasm JPG, PNG yoki WEBP bo\'lsin');
  const buf = Buffer.from(m[2], 'base64');
  if (buf.length > 4 * 1024 * 1024) throw bad('Rasm 4 MB dan oshmasin');
  const file = `${prefix}-${uid('')}.${m[1] === 'jpeg' ? 'jpg' : m[1]}`;
  fs.writeFileSync(path.join(MEDIA, file), buf);
  return `/social/media/${file}`;
}

/** Yulduz va coin berish. Ijtimoiy coinlar kuniga cheklangan (spamga qarshi); o'yin va tashrif — cheklovsiz. */
function award(userId, stars, coins, reason, { capped = true } = {}) {
  const p = P(userId);
  if (!p || p.demo || p.blocked || p.role) return { stars: 0, coins: 0 };
  const d = day();
  if (p.daily?.day !== d) p.daily = { day: d, coins: 0, msgStars: 0 };
  p.stars += stars;
  let c = coins;
  if (capped) {
    c = Math.max(0, Math.min(coins, RULES.socialCoinsPerDay - p.daily.coins));
    p.daily.coins += c;
  }
  db.save();
  if (c > 0) call(env.PAYMENT_URL, '/internal/coins/earn', { method: 'POST', body: { userId, amount: c, reason } }).catch((e) => console.error('[social] coin', e.message));
  return { stars, coins: c };
}
const notifyUser = (userId, title, body, extra = {}) => {
  if (P(userId)?.demo) return;
  emit('social', { type: 'social.notice', userId, title, body, ...extra });
};

const chat = (id) => {
  const c = D().chats.find((x) => x.id === id);
  if (!c) throw notFound('Chat topilmadi');
  return c;
};
const member = (c, userId) => {
  if (!c.members.includes(userId)) throw forbidden('Avval guruhga qo\'shiling');
};
const unread = (c, userId) => {
  const last = D().reads[c.id]?.[userId];
  return D().messages.filter((m) => m.chatId === c.id && m.userId !== userId && (!last || m.at > last)).length;
};
const chatView = (c, viewer) => {
  const other = c.type === 'direct' ? c.members.find((x) => x !== viewer) : null;
  const o = other ? brief(other) : null;
  return {
    id: c.id, type: c.type, name: o ? o.name : c.name, emoji: c.emoji, color: c.color, description: c.description, interest: c.interest, official: !!c.official,
    peer: o, members: c.members.length, joined: c.members.includes(viewer), isAdmin: c.ownerId === viewer || c.admins?.includes(viewer),
    lastAt: c.lastAt, lastText: c.lastText, unread: c.members.includes(viewer) ? unread(c, viewer) : 0,
    call: callView(c),
    activeGame: D().games.some((g) => g.chatId === c.id && +new Date(g.endsAt) > Date.now()),
  };
};
const msgView = (m) => ({ ...m, user: m.userId === 'system' ? null : brief(m.userId) });

// ---------- Qo'ng'iroqlar (jonli holat xotirada; signal navbati) ----------
const CALLS = new Map(); // chatId -> { peers: Map, queue: [], seq, emptySince }
const ICE = [
  { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] },
  ...(process.env.TURN_URLS ? [{ urls: process.env.TURN_URLS.split(','), username: process.env.TURN_USER, credential: process.env.TURN_PASS }] : []),
];
const CALL_HTML = fs.readFileSync(path.join(dir, 'src', 'call.html'), 'utf8');
const peerView = (x) => ({ peerId: x.peerId, userId: x.userId, name: x.name, username: x.username, avatar: x.avatar, audio: x.audio, video: x.video });
const callView = (c) => {
  if (!c.call) return null;
  const live = CALLS.get(c.id);
  return { ...c.call, participants: live ? live.peers.size : 0, people: live ? [...live.peers.values()].map((x) => ({ userId: x.userId, name: x.name, avatar: x.avatar })) : [] };
};
function dropPeer(c, live, peerId) {
  live.peers.delete(peerId);
  live.queue.push({ seq: ++live.seq, from: peerId, to: '*', type: 'leave', at: Date.now() });
  if (!live.peers.size) live.emptySince = Date.now();
}
function endCall(c, how = 'ended') {
  if (!c.call) return;
  const min = Math.max(1, Math.round((Date.now() - +new Date(c.call.startedAt)) / 60000));
  const live = CALLS.get(c.id);
  if (live) live.queue.push({ seq: ++live.seq, from: 'system', to: '*', type: 'end', at: Date.now() });
  CALLS.delete(c.id);
  postSystem(c, how === 'missed' ? '📵 Javobsiz qo\'ng\'iroq' : `Qo'ng'iroq tugadi · ${min} daq`);
  c.call = undefined;
  db.save();
}
// Faol bo'lmagan ishtirokchilarni chiqarish va bo'sh qolgan qo'ng'iroqni yopish
setInterval(() => {
  for (const [chatId, live] of CALLS) {
    const c = D().chats.find((x) => x.id === chatId);
    if (!c) { CALLS.delete(chatId); continue; }
    for (const [pid, x] of live.peers) if (Date.now() - x.lastSeen > 15000) dropPeer(c, live, pid);
    if (!live.peers.size && live.emptySince && Date.now() - live.emptySince > (c.type === 'direct' ? 45000 : 90000)) endCall(c, c.type === 'direct' && live.seq === 0 ? 'missed' : 'ended');
  }
  for (const c of D().chats) if (c.call && !CALLS.has(c.id)) { c.call = undefined; db.save(); } // servis qayta ishga tushganda
}, 5000).unref();

const storyView = (x, viewer) => ({
  id: x.id, userId: x.userId, image: x.image, text: x.text, bg: x.bg, at: x.at, expiresAt: x.expiresAt,
  seen: x.userId === viewer || !!x.views[viewer], likes: x.likes.length, liked: x.likes.includes(viewer),
  ...(x.userId === viewer ? { views: Object.keys(x.views).length } : {}),
});
const story = (id) => {
  const x = D().stories.find((y) => y.id === id && !y.hidden);
  if (!x) throw notFound('Storis topilmadi');
  return x;
};
const postView = (p, viewer) => ({
  id: p.id, text: p.text, image: p.image, at: p.at, user: brief(p.userId), likes: p.likes.length, liked: p.likes.includes(viewer),
  comments: p.comments.map((c) => ({ ...c, user: brief(c.userId) })), mine: p.userId === viewer, chatId: p.chatId,
});
const gameView = (g, viewer) => {
  const mine = g.answers[viewer];
  const over = +new Date(g.endsAt) <= Date.now();
  return {
    id: g.id, chatId: g.chatId, title: g.title, question: g.question, options: g.options, reward: g.reward, endsAt: g.endsAt, createdAt: g.createdAt,
    answered: mine ? mine.i : null, correct: mine || over ? g.answer : null, players: Object.keys(g.answers).length,
    winners: g.winners.slice(0, 10).map((p) => brief(p.userId)), over,
  };
};
function postSystem(c, text, kind = 'system', extra = {}) {
  const m = { id: uid('m_'), chatId: c.id, userId: 'system', text, kind, reactions: {}, at: nowIso(), ...extra };
  D().messages.push(m);
  c.lastAt = m.at;
  c.lastText = text;
  return m;
}
function startGame(c, createdBy, q) {
  const [question, options, answer] = q || QUIZ_BANK[Math.floor(Math.random() * QUIZ_BANK.length)];
  const g = { id: uid('gm_'), chatId: c.id, title: 'Viktorina', question, options, answer, reward: 20, createdBy, createdAt: nowIso(), endsAt: new Date(Date.now() + 30 * 60e3).toISOString(), answers: {}, winners: [] };
  D().games.push(g);
  postSystem(c, `🎮 Yangi viktorina: ${question}`, 'game', { gameId: g.id });
  return g;
}

// Har guruhda kuniga bitta avtomatik viktorina (tashkiliy o'yin)
setInterval(() => {
  const d = day();
  let dirty = false;
  for (const c of D().chats) {
    if (c.type !== 'group' || c.blocked || c.autoGameDay === d) continue;
    if (c.members.length < 2) continue;
    c.autoGameDay = d;
    startGame(c, 'system');
    dirty = true;
  }
  if (dirty) db.save();
}, 60_000);

serve({
  name: 'social',
  port: Number(process.env.PORT || 4006),
  routes: [
    ['GET', '/interests', () => INTERESTS],
    ['GET', '/media/:file', ({ params, res }) => {
      const file = path.basename(params.file);
      if (!/^[\w-]+\.(jpg|png|webp)$/.test(file)) throw notFound();
      const full = path.join(MEDIA, file);
      if (!fs.existsSync(full)) throw notFound('Rasm topilmadi');
      res.writeHead(200, { 'content-type': file.endsWith('.png') ? 'image/png' : file.endsWith('.webp') ? 'image/webp' : 'image/jpeg', 'cache-control': 'public, max-age=31536000, immutable', 'access-control-allow-origin': '*' });
      fs.createReadStream(full).pipe(res);
      return undefined;
    }],

    // --- Profil ---
    ['GET', '/me', async (ctx) => {
      const u = requireUser(ctx, 'client', 'partner', 'admin');
      const p = await profileOf(u.sub, u.name, u.role);
      // Ism ro'yxatdan o'tishdan keyin kiritiladi: hamjamiyatda o'zgartirilmagan bo'lsa, asosiy profildan olamiz
      if (!p.nameCustom) {
        const au = await call(env.AUTH_URL, `/internal/users/${u.sub}`, { timeout: 1500 }).catch(() => null);
        if (au?.name && au.name !== p.name) { p.name = au.name; db.save(); }
      }
      const coins = p.role ? { balance: 0 } : await call(env.PAYMENT_URL, `/internal/coins/${u.sub}`, { timeout: 1500 }).catch(() => ({ balance: 0 }));
      return { ...fullProfile(p, u.sub), coins: coins.balance, dailyClaimed: p.dailyClaim === day(), rules: RULES, levels: LEVELS, storyQuota: p.role ? null : storyQuota(u.sub) };
    }],
    ['PATCH', '/me', async (ctx) => {
      const u = requireUser(ctx, 'client', 'partner', 'admin');
      const p = await profileOf(u.sub, u.name, u.role);
      const b = ctx.body;
      if (b.username !== undefined) {
        const un = String(b.username).trim().toLowerCase().replace(/^@/, '');
        if (!isUsername(un)) throw bad('Username: 3–20 belgi, faqat lotin harflari, raqam, _ va .', 'bad_username');
        if (Object.values(D().profiles).some((x) => x.username === un && x.userId !== u.sub)) throw bad('Bu username band', 'username_taken');
        p.username = un;
        p.usernameSet = true;
      }
      if (typeof b.name === 'string' && b.name.trim().length >= 2 && b.name.trim() !== p.name) { p.name = b.name.trim().slice(0, 60); p.nameCustom = true; }
      if (typeof b.bio === 'string') p.bio = b.bio.trim().slice(0, 160);
      if (Array.isArray(b.interests)) p.interests = b.interests.filter((x) => INTERESTS.includes(x)).slice(0, 8);
      if (b.avatar === null) delete p.avatar;
      else if (b.avatar) p.avatar = saveImage(b.avatar, 'av');
      db.save();
      // Qiziqishlarga mos rasmiy guruhlarga avtomatik qo'shamiz
      if (Array.isArray(b.interests) && !p.role) for (const c of D().chats) if (c.official && p.interests.includes(c.interest) && !c.members.includes(u.sub)) c.members.push(u.sub);
      db.save();
      return fullProfile(p, u.sub);
    }],
    ['POST', '/daily', async (ctx) => {
      const u = requireUser(ctx, 'client');
      const p = await profileOf(u.sub, u.name);
      if (p.dailyClaim === day()) throw bad('Bugungi bonus olingan', 'already');
      const y = new Date(Date.now() + 5 * 3600e3 - 864e5).toISOString().slice(0, 10);
      p.streak = p.dailyClaim === y ? (p.streak || 0) + 1 : 1;
      p.dailyClaim = day();
      const bonus = Math.min(10, 2 + p.streak);
      const r = award(u.sub, bonus, bonus, `Kunlik bonus · ${p.streak} kun ketma-ket`, { capped: false });
      return { ...r, streak: p.streak };
    }],
    ['GET', '/users', async (ctx) => {
      const u = requireUser(ctx);
      const q = String(ctx.query.q || '').toLowerCase().replace(/^@/, '');
      const me = P(u.sub);
      let list = Object.values(D().profiles).filter((p) => !p.blocked && p.userId !== u.sub);
      if (q) list = list.filter((p) => (p.username + ' ' + p.name).toLowerCase().includes(q));
      else if (me?.interests?.length) list.sort((a, b) => b.interests.filter((i) => me.interests.includes(i)).length - a.interests.filter((i) => me.interests.includes(i)).length || b.stars - a.stars);
      return list.slice(0, 50).map((p) => fullProfile(p, u.sub));
    }],
    ['GET', '/users/:username', (ctx) => {
      const u = requireUser(ctx);
      const p = Object.values(D().profiles).find((x) => x.username === ctx.params.username.toLowerCase() || x.userId === ctx.params.username);
      if (!p || p.blocked) throw notFound('Foydalanuvchi topilmadi');
      return { ...fullProfile(p, u.sub), recentPosts: D().posts.filter((x) => x.userId === p.userId && !x.hidden).slice(-10).reverse().map((x) => postView(x, u.sub)) };
    }],
    ['POST', '/users/:id/follow', async (ctx) => {
      const u = requireUser(ctx, 'client');
      const me = await profileOf(u.sub, u.name);
      const p = P(ctx.params.id);
      if (!p) throw notFound();
      if (p.userId === u.sub) throw bad('O\'zingizga obuna bo\'lib bo\'lmaydi');
      if (!p.followers.includes(u.sub)) {
        p.followers.push(u.sub);
        me.following.push(p.userId);
        if (!(p.rewardedBy ||= []).includes(u.sub)) {
          p.rewardedBy.push(u.sub);
          award(p.userId, 2, 1, 'Yangi obunachi');
        }
        notifyUser(p.userId, 'Yangi obunachi', `@${me.username} sizga obuna bo'ldi`);
      }
      db.save();
      return fullProfile(p, u.sub);
    }],
    ['DELETE', '/users/:id/follow', (ctx) => {
      const u = requireUser(ctx, 'client');
      const p = P(ctx.params.id), me = P(u.sub);
      if (!p || !me) throw notFound();
      p.followers = p.followers.filter((x) => x !== u.sub);
      me.following = me.following.filter((x) => x !== p.userId);
      db.save();
      return fullProfile(p, u.sub);
    }],
    ['GET', '/users/:id/followers', (ctx) => {
      const u = requireUser(ctx);
      const p = P(ctx.params.id);
      if (!p) throw notFound();
      const ids = ctx.query.kind === 'following' ? p.following : p.followers;
      return ids.map(P).filter(Boolean).map((x) => fullProfile(x, u.sub));
    }],
    ['GET', '/leaderboard', (ctx) => {
      const u = requireUser(ctx);
      const list = Object.values(D().profiles).filter((p) => !p.blocked && !p.role).sort((a, b) => b.stars - a.stars);
      return { top: list.slice(0, 50).map((p, i) => ({ ...brief(p.userId), rank: i + 1 })), me: list.findIndex((p) => p.userId === u.sub) + 1 };
    }],

    // --- Chatlar (guruh + shaxsiy) ---
    ['GET', '/chats', async (ctx) => {
      const u = requireUser(ctx, 'client');
      await profileOf(u.sub, u.name);
      return D().chats.filter((c) => !c.blocked && c.members.includes(u.sub)).map((c) => chatView(c, u.sub)).sort((a, b) => String(b.lastAt).localeCompare(String(a.lastAt)));
    }],
    ['GET', '/groups', (ctx) => {
      const u = requireUser(ctx);
      const me = P(u.sub);
      const q = String(ctx.query.q || '').toLowerCase();
      let list = D().chats.filter((c) => c.type === 'group' && !c.blocked);
      if (q) list = list.filter((c) => (c.name + c.description + c.interest).toLowerCase().includes(q));
      const score = (c) => (me?.interests?.includes(c.interest) ? 1000 : 0) + c.members.length;
      return list.sort((a, b) => score(b) - score(a)).map((c) => chatView(c, u.sub));
    }],
    ['POST', '/groups', async (ctx) => {
      const u = requireUser(ctx, 'client');
      const p = await profileOf(u.sub, u.name);
      const name = String(ctx.body.name || '').trim();
      if (name.length < 3) throw bad('Guruh nomi kamida 3 belgi');
      const interest = INTERESTS.includes(ctx.body.interest) ? ctx.body.interest : 'IT';
      const c = { id: uid('g_'), type: 'group', name: name.slice(0, 40), description: String(ctx.body.description || '').slice(0, 200), interest, emoji: String(ctx.body.emoji || '💬').slice(0, 4), color: '#7C2086', ownerId: u.sub, admins: [], members: [u.sub], createdAt: nowIso(), lastAt: nowIso() };
      D().chats.push(c);
      postSystem(c, `@${p.username} guruhni yaratdi`);
      award(u.sub, 5, 2, 'Guruh yaratildi');
      db.save();
      return created(chatView(c, u.sub));
    }],
    ['POST', '/groups/:id/join', async (ctx) => {
      const u = requireUser(ctx, 'client');
      const p = await profileOf(u.sub, u.name);
      const c = chat(ctx.params.id);
      if (c.type !== 'group' || c.blocked) throw bad('Bu guruhga qo\'shilib bo\'lmaydi');
      if (!c.members.includes(u.sub)) {
        c.members.push(u.sub);
        postSystem(c, `@${p.username} guruhga qo'shildi`);
        db.save();
      }
      return chatView(c, u.sub);
    }],
    ['POST', '/groups/:id/leave', (ctx) => {
      const u = requireUser(ctx, 'client');
      const c = chat(ctx.params.id);
      c.members = c.members.filter((x) => x !== u.sub);
      db.save();
      return { ok: true };
    }],
    ['POST', '/dm/:userId', async (ctx) => {
      const u = requireUser(ctx, 'client');
      await profileOf(u.sub, u.name);
      const other = P(ctx.params.userId);
      if (!other || other.userId === u.sub) throw notFound('Foydalanuvchi topilmadi');
      let c = D().chats.find((x) => x.type === 'direct' && x.members.includes(u.sub) && x.members.includes(other.userId));
      if (!c) {
        c = { id: uid('dm_'), type: 'direct', members: [u.sub, other.userId], ownerId: u.sub, admins: [], createdAt: nowIso(), lastAt: nowIso() };
        D().chats.push(c);
        db.save();
      }
      return chatView(c, u.sub);
    }],
    ['GET', '/chats/:id', (ctx) => {
      const u = requireUser(ctx);
      const c = chat(ctx.params.id);
      if (c.type === 'direct') member(c, u.sub);
      return { ...chatView(c, u.sub), memberList: c.members.slice(0, 200).map(brief) };
    }],
    ['GET', '/chats/:id/messages', (ctx) => {
      const u = requireUser(ctx);
      const c = chat(ctx.params.id);
      if (c.type === 'direct') member(c, u.sub);
      const after = ctx.query.after;
      let list = D().messages.filter((m) => m.chatId === c.id && (!after || m.at > after || (m.editedAt && m.editedAt > after)));
      if (!after) list = list.slice(-100);
      if (c.members.includes(u.sub)) {
        (D().reads[c.id] ||= {})[u.sub] = nowIso();
        db.save();
      }
      return { messages: list.map(msgView), call: chatView(c, u.sub).call, games: D().games.filter((g) => g.chatId === c.id).slice(-5).map((g) => gameView(g, u.sub)) };
    }],
    ['POST', '/chats/:id/messages', async (ctx) => {
      const u = requireUser(ctx, 'client');
      const p = await profileOf(u.sub, u.name);
      if (p.blocked) throw forbidden('Hisobingiz hamjamiyatda cheklangan');
      const c = chat(ctx.params.id);
      member(c, u.sub);
      const text = String(ctx.body.text || '').trim();
      let image;
      if (ctx.body.image) image = saveImage(ctx.body.image, 'msg');
      if (!text && !image) throw bad('Xabar bo\'sh');
      const reply = ctx.body.replyTo ? D().messages.find((m) => m.id === ctx.body.replyTo && m.chatId === c.id) : null;
      const m = { id: uid('m_'), chatId: c.id, userId: u.sub, text: text.slice(0, 2000), image, kind: 'text', reactions: {}, replyTo: reply ? { id: reply.id, text: reply.text.slice(0, 80), name: brief(reply.userId).name } : undefined, at: nowIso() };
      D().messages.push(m);
      if (D().messages.length > 20000) D().messages.splice(0, D().messages.length - 20000);
      c.lastAt = m.at;
      c.lastText = `${c.type === 'group' ? p.name.split(' ')[0] + ': ' : ''}${text || '📷 Rasm'}`.slice(0, 90);
      (D().reads[c.id] ||= {})[u.sub] = m.at;
      // Xabar uchun yulduz (kuniga cheklangan), coin berilmaydi — spamga qarshi
      const d = day();
      if (p.daily?.day !== d) p.daily = { day: d, coins: 0, msgStars: 0 };
      if (p.daily.msgStars < RULES.msgStarsPerDay) { p.daily.msgStars++; p.stars++; }
      if (c.type === 'direct') for (const o of c.members) if (o !== u.sub) notifyUser(o, `@${p.username}`, text.slice(0, 80) || '📷 Rasm', { chatId: c.id });
      db.save();
      return created(msgView(m));
    }],
    ['DELETE', '/messages/:id', (ctx) => {
      const u = requireUser(ctx);
      const m = D().messages.find((x) => x.id === ctx.params.id);
      if (!m) throw notFound();
      if (m.userId !== u.sub && u.role !== 'admin') throw forbidden();
      m.text = 'Xabar o\'chirildi';
      m.image = undefined;
      m.deleted = true;
      m.editedAt = nowIso();
      db.save();
      return { ok: true };
    }],
    ['POST', '/messages/:id/react', (ctx) => {
      const u = requireUser(ctx, 'client');
      const m = D().messages.find((x) => x.id === ctx.params.id);
      if (!m) throw notFound();
      member(chat(m.chatId), u.sub);
      const e = String(ctx.body.emoji || '❤️');
      if (!['❤️', '👍', '🔥', '😂', '👏', '😮'].includes(e)) throw bad('Bu reaksiya yo\'q');
      const list = (m.reactions[e] ||= []);
      const i = list.indexOf(u.sub);
      if (i >= 0) list.splice(i, 1);
      else {
        list.push(u.sub);
        if (m.userId !== u.sub && m.userId !== 'system') award(m.userId, 1, 0, 'Reaksiya');
      }
      if (!list.length) delete m.reactions[e];
      m.editedAt = nowIso();
      db.save();
      return msgView(m);
    }],

    // --- Video/audio qo'ng'iroq: ilova ichida (WebRTC). Signal shu servis orqali, media — to'g'ridan-to'g'ri ---
    ['POST', '/chats/:id/call', async (ctx) => {
      const u = requireUser(ctx, 'client');
      const p = await profileOf(u.sub, u.name);
      if (p.blocked) throw forbidden('Hisobingiz hamjamiyatda cheklangan');
      const c = chat(ctx.params.id);
      member(c, u.sub);
      if (c.call && CALLS.has(c.id)) return callView(c);
      c.call = { id: uid('call_'), startedBy: brief(u.sub), startedAt: nowIso(), video: ctx.body.video !== false };
      CALLS.set(c.id, { peers: new Map(), queue: [], seq: 0, emptySince: Date.now() });
      postSystem(c, `${c.call.video ? '📹 Video' : '📞 Audio'} qo'ng'iroq: @${p.username} boshladi — qo'shiling!`, 'call', { call: { id: c.call.id, video: c.call.video } });
      award(u.sub, 3, 1, 'Video chat');
      if (c.type === 'direct') for (const o of c.members) if (o !== u.sub) notifyUser(o, c.call.video ? '📹 Video qo\'ng\'iroq' : '📞 Qo\'ng\'iroq', `@${p.username} sizga qo'ng'iroq qilyapti`, { chatId: c.id, call: true });
      db.save();
      return callView(c);
    }],
    ['DELETE', '/chats/:id/call', (ctx) => {
      const u = requireUser(ctx, 'client');
      const c = chat(ctx.params.id);
      member(c, u.sub);
      endCall(c, c.type === 'direct' && CALLS.get(c.id)?.peers.size === 0 ? 'missed' : 'ended');
      return { ok: true };
    }],
    ['GET', '/call/:chatId', ({ res }) => {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      res.end(CALL_HTML);
      return undefined;
    }],
    ['POST', '/calls/:chatId/join', async (ctx) => {
      const u = requireUser(ctx, 'client');
      const p = await profileOf(u.sub, u.name);
      const c = chat(ctx.params.chatId);
      member(c, u.sub);
      const live = CALLS.get(c.id);
      if (!c.call || !live) throw bad('Qo\'ng\'iroq tugagan', 'call_ended');
      // Bir foydalanuvchi bitta qurilmadan: eski ulanishni yopamiz
      for (const [pid, x] of live.peers) if (x.userId === u.sub) dropPeer(c, live, pid);
      const peerId = uid('pe_');
      live.peers.set(peerId, { peerId, userId: u.sub, name: p.name, username: p.username, avatar: p.avatar, lastSeen: Date.now(), audio: true, video: c.call.video, joinedAt: nowIso() });
      live.emptySince = 0;
      return { peerId, call: callView(c), seq: live.seq, ice: ICE, peers: [...live.peers.values()].filter((x) => x.peerId !== peerId).map(peerView) };
    }],
    ['GET', '/calls/:chatId/poll', (ctx) => {
      const u = requireUser(ctx, 'client');
      const c = chat(ctx.params.chatId);
      const live = CALLS.get(c.id);
      if (!live || !c.call) return { ended: true, peers: [], signals: [] };
      const me = live.peers.get(ctx.query.peer);
      if (!me || me.userId !== u.sub) return { ended: false, gone: true, peers: [], signals: [] };
      me.lastSeen = Date.now();
      const since = Number(ctx.query.since) || 0;
      const signals = live.queue.filter((x) => x.seq > since && (x.to === me.peerId || (x.to === '*' && x.from !== me.peerId)));
      return { ended: false, seq: live.seq, peers: [...live.peers.values()].filter((x) => x.peerId !== me.peerId).map(peerView), signals, call: callView(c) };
    }],
    ['POST', '/calls/:chatId/signal', (ctx) => {
      const u = requireUser(ctx, 'client');
      const c = chat(ctx.params.chatId);
      const live = CALLS.get(c.id);
      const me = live?.peers.get(ctx.body.peer);
      if (!live || !me || me.userId !== u.sub) throw bad('Qo\'ng\'iroqda emassiz', 'not_in_call');
      const { to, type, data } = ctx.body;
      if (!['offer', 'answer', 'ice', 'state'].includes(type)) throw bad('Signal turi noto\'g\'ri');
      if (type === 'state') { me.audio = !!data?.audio; me.video = !!data?.video; }
      live.queue.push({ seq: ++live.seq, from: me.peerId, to: to || '*', type, data, at: Date.now() });
      if (live.queue.length > 600) live.queue.splice(0, live.queue.length - 600);
      return { ok: true, seq: live.seq };
    }],
    ['POST', '/calls/:chatId/leave', (ctx) => {
      const u = requireUser(ctx, 'client');
      const c = chat(ctx.params.chatId);
      const live = CALLS.get(c.id);
      const me = live?.peers.get(ctx.body.peer);
      if (live && me && me.userId === u.sub) dropPeer(c, live, me.peerId);
      return { ok: true };
    }],

    // --- Storislar (24 soat, Telegram uslubi) ---
    ['GET', '/stories', (ctx) => {
      const u = requireUser(ctx);
      const me = P(u.sub);
      const now = Date.now();
      const live = D().stories.filter((x) => +new Date(x.expiresAt) > now && !x.hidden && !P(x.userId)?.blocked);
      const byUser = new Map();
      for (const x of live) (byUser.get(x.userId) || byUser.set(x.userId, []).get(x.userId)).push(x);
      const rank = (id) => (id === u.sub ? 0 : me?.following.includes(id) ? 1 : 2);
      return [...byUser.entries()].map(([userId, items]) => {
        items.sort((a, b) => a.at.localeCompare(b.at));
        const views = items.map((x) => storyView(x, u.sub));
        return { user: brief(userId), items: views, allSeen: views.every((x) => x.seen), lastAt: items.at(-1).at, mine: userId === u.sub };
      }).sort((a, b) => rank(a.user.userId) - rank(b.user.userId) || Number(a.allSeen) - Number(b.allSeen) || b.lastAt.localeCompare(a.lastAt));
    }],
    ['POST', '/stories', async (ctx) => {
      const u = requireUser(ctx, 'client', 'partner', 'admin');
      const me = await profileOf(u.sub, u.name, u.role);
      if (me.blocked) throw forbidden('Hisobingiz hamjamiyatda cheklangan');
      const text = String(ctx.body.text || '').trim().slice(0, 300);
      if (!ctx.body.image && text.length < 1) throw bad('Rasm yoki matn qo\'shing');
      const mineToday = D().stories.filter((x) => x.userId === u.sub && Date.now() - +new Date(x.at) < 864e5).length;
      if (mineToday >= 30) throw bad('Kuniga ko\'pi bilan 30 ta storis');
      const bg = /^#[0-9a-f]{6}$/i.test(ctx.body.bg) ? ctx.body.bg : '#7C2086';
      const id = uid('st_');
      const image = ctx.body.image ? saveImage(ctx.body.image, 'story') : undefined; // avval rasm tekshiriladi — xato rasm uchun coin yechilmaydi
      // Haftasiga 6 ta bepul; undan keyin har biri 2 coin (hamkor/admin rasmiy storislari cheklanmaydi)
      let paid = 0;
      if (!me.role && storyQuota(u.sub).free === 0) {
        paid = RULES.storyCoinPrice;
        try {
          await call(env.PAYMENT_URL, '/internal/coins/spend', { method: 'POST', body: { userId: u.sub, amount: paid, bookingId: id, reason: 'Qo\'shimcha storis' } });
        } catch (e) {
          if (e.code === 'no_coins') throw new HttpError(402, `Bu haftadagi ${RULES.storiesPerWeek} ta bepul storis tugadi. Keyingisi ${paid} coin — coiningiz yetarli emas`, 'no_coins');
          throw e;
        }
      }
      const x = { id, userId: u.sub, image, text, bg, at: nowIso(), expiresAt: new Date(Date.now() + RULES.storyHours * 3600e3).toISOString(), views: {}, likes: [], ...(paid ? { paidCoins: paid } : {}) };
      D().stories.push(x);
      // pullik storis uchun coin qaytarilmaydi (aks holda yechilgan coin qaytib kelardi)
      const r = award(u.sub, 3, paid ? 0 : 2, 'Storis');
      db.save();
      return created({ ...storyView(x, u.sub), award: r, paidCoins: paid, quota: me.role ? null : storyQuota(u.sub) });
    }],
    ['POST', '/stories/:id/view', (ctx) => {
      const u = requireUser(ctx);
      const x = story(ctx.params.id);
      if (x.userId !== u.sub && !x.views[u.sub]) { x.views[u.sub] = nowIso(); db.save(); }
      return { ok: true };
    }],
    ['POST', '/stories/:id/like', async (ctx) => {
      const u = requireUser(ctx, 'client');
      const me = await profileOf(u.sub, u.name);
      const x = story(ctx.params.id);
      const i = x.likes.indexOf(u.sub);
      if (i >= 0) x.likes.splice(i, 1);
      else {
        x.likes.push(u.sub);
        if (x.userId !== u.sub) { notifyUser(x.userId, '❤️ Storis', `@${me.username} storisingizni yoqtirdi`); award(x.userId, 1, 0, 'Storis like'); }
      }
      db.save();
      return storyView(x, u.sub);
    }],
    ['POST', '/stories/:id/reply', async (ctx) => {
      const u = requireUser(ctx, 'client');
      const me = await profileOf(u.sub, u.name);
      if (me.blocked) throw forbidden('Hisobingiz hamjamiyatda cheklangan');
      const x = story(ctx.params.id);
      const text = String(ctx.body.text || '').trim().slice(0, 1000);
      if (!text) throw bad('Javob bo\'sh');
      if (x.userId === u.sub) throw bad('O\'z storisingizga javob yozib bo\'lmaydi');
      if (P(x.userId)?.role) throw bad('Rasmiy storisga javob yozib bo\'lmaydi — joy sahifasidan bog\'laning', 'no_reply');
      let c = D().chats.find((y) => y.type === 'direct' && y.members.includes(u.sub) && y.members.includes(x.userId));
      if (!c) { c = { id: uid('dm_'), type: 'direct', members: [u.sub, x.userId], ownerId: u.sub, admins: [], createdAt: nowIso(), lastAt: nowIso() }; D().chats.push(c); }
      const m = { id: uid('m_'), chatId: c.id, userId: u.sub, text, kind: 'text', reactions: {}, story: { id: x.id, image: x.image, text: x.text.slice(0, 80), bg: x.bg }, at: nowIso() };
      D().messages.push(m);
      c.lastAt = m.at;
      c.lastText = `↪︎ Storisga javob: ${text}`.slice(0, 90);
      (D().reads[c.id] ||= {})[u.sub] = m.at;
      notifyUser(x.userId, `@${me.username}`, `Storisingizga javob: ${text.slice(0, 60)}`, { chatId: c.id });
      db.save();
      return created({ chatId: c.id });
    }],
    ['GET', '/stories/:id/viewers', (ctx) => {
      const u = requireUser(ctx);
      const x = story(ctx.params.id);
      if (x.userId !== u.sub && u.role !== 'admin') throw forbidden();
      return Object.entries(x.views).sort((a, b) => b[1].localeCompare(a[1])).map(([id, at]) => ({ ...brief(id), at, liked: x.likes.includes(id) }));
    }],
    ['DELETE', '/stories/:id', (ctx) => {
      const u = requireUser(ctx);
      const x = story(ctx.params.id);
      if (x.userId !== u.sub && u.role !== 'admin') throw forbidden();
      x.hidden = true;
      db.save();
      return { ok: true };
    }],

    // --- O'yinlar (guruh viktorinalari) ---
    ['POST', '/chats/:id/games', async (ctx) => {
      const u = requireUser(ctx, 'client');
      await profileOf(u.sub, u.name);
      const c = chat(ctx.params.id);
      member(c, u.sub);
      if (c.type !== 'group') throw bad('O\'yin faqat guruhda');
      if (D().games.some((g) => g.chatId === c.id && +new Date(g.endsAt) > Date.now())) throw bad('Guruhda faol o\'yin bor — avval uni tugating', 'game_active');
      const b = ctx.body || {};
      let q;
      if (b.question) {
        const opts = Array.isArray(b.options) ? b.options.map((x) => String(x).trim().slice(0, 60)).filter(Boolean) : [];
        if (String(b.question).trim().length < 5 || opts.length < 2 || opts.length > 4) throw bad('Savol va 2–4 ta javob kiriting');
        const ans = Number(b.answer);
        if (!(ans >= 0 && ans < opts.length)) throw bad('To\'g\'ri javobni belgilang');
        q = [String(b.question).trim().slice(0, 200), opts, ans];
      }
      const g = startGame(c, u.sub, q);
      award(u.sub, 3, 0, 'O\'yin tashkil qildi');
      db.save();
      return created(gameView(g, u.sub));
    }],
    ['POST', '/games/:id/answer', async (ctx) => {
      const u = requireUser(ctx, 'client');
      const p = await profileOf(u.sub, u.name);
      const g = D().games.find((x) => x.id === ctx.params.id);
      if (!g) throw notFound('O\'yin topilmadi');
      member(chat(g.chatId), u.sub);
      if (+new Date(g.endsAt) <= Date.now()) throw bad('O\'yin tugagan');
      if (g.answers[u.sub]) throw bad('Siz javob bergansiz', 'answered');
      if (g.createdBy === u.sub) throw bad('O\'z savolingizga javob bera olmaysiz');
      const i = Number(ctx.body.option);
      if (!(i >= 0 && i < g.options.length)) throw bad('Javob noto\'g\'ri');
      g.answers[u.sub] = { i, at: nowIso() };
      let win = null;
      if (i === g.answer) {
        g.winners.push(u.sub);
        // Birinchi 3 kishiga bonus
        const place = g.winners.length;
        const reward = place === 1 ? g.reward * 2 : place <= 3 ? Math.round(g.reward * 1.5) : g.reward;
        win = award(u.sub, reward, reward, `Viktorina g'olibi #${place}`, { capped: false });
        win.place = place;
        if (place === 1) postSystem(chat(g.chatId), `🏆 @${p.username} viktorinada birinchi bo'ldi! +${reward} ⭐`);
      }
      db.save();
      return { game: gameView(g, u.sub), correct: i === g.answer, win };
    }],
    ['GET', '/games', (ctx) => {
      const u = requireUser(ctx);
      const mine = new Set(D().chats.filter((c) => c.members.includes(u.sub)).map((c) => c.id));
      return D().games.filter((g) => mine.has(g.chatId)).slice(-30).reverse().map((g) => ({ ...gameView(g, u.sub), chat: chatView(chat(g.chatId), u.sub) }));
    }],

    // --- Lenta (postlar) ---
    ['GET', '/feed', (ctx) => {
      const u = requireUser(ctx);
      const me = P(u.sub);
      let list = D().posts.filter((p) => !p.hidden && !P(p.userId)?.blocked);
      if (ctx.query.scope === 'following') list = list.filter((p) => me?.following.includes(p.userId) || p.userId === u.sub);
      return list.slice().sort((a, b) => b.at.localeCompare(a.at)).slice(0, 60).map((p) => postView(p, u.sub));
    }],
    ['POST', '/posts', async (ctx) => {
      const u = requireUser(ctx, 'client');
      const me = await profileOf(u.sub, u.name);
      if (me.blocked) throw forbidden('Hisobingiz hamjamiyatda cheklangan');
      const text = String(ctx.body.text || '').trim();
      if (text.length < 2 && !ctx.body.image) throw bad('Post matnini yozing');
      const p = { id: uid('p_'), userId: u.sub, text: text.slice(0, 1500), image: ctx.body.image ? saveImage(ctx.body.image, 'post') : undefined, likes: [], comments: [], at: nowIso() };
      D().posts.push(p);
      const r = award(u.sub, 5, 3, 'Yangi post');
      for (const f of me.followers) notifyUser(f, `@${me.username} yangi post`, text.slice(0, 80));
      db.save();
      return created({ ...postView(p, u.sub), award: r });
    }],
    ['DELETE', '/posts/:id', (ctx) => {
      const u = requireUser(ctx);
      const p = D().posts.find((x) => x.id === ctx.params.id);
      if (!p) throw notFound();
      if (p.userId !== u.sub && u.role !== 'admin') throw forbidden();
      p.hidden = true;
      db.save();
      return { ok: true };
    }],
    ['POST', '/posts/:id/like', async (ctx) => {
      const u = requireUser(ctx, 'client');
      const me = await profileOf(u.sub, u.name);
      const p = D().posts.find((x) => x.id === ctx.params.id && !x.hidden);
      if (!p) throw notFound('Post topilmadi');
      const i = p.likes.indexOf(u.sub);
      if (i >= 0) p.likes.splice(i, 1);
      else {
        p.likes.push(u.sub);
        if (p.userId !== u.sub && !(p.likedOnce ||= []).includes(u.sub)) {
          p.likedOnce.push(u.sub);
          award(p.userId, 1, 1, 'Postga like');
          notifyUser(p.userId, '❤️ Like', `@${me.username} postingizni yoqtirdi`);
        }
      }
      db.save();
      return postView(p, u.sub);
    }],
    ['POST', '/posts/:id/comments', async (ctx) => {
      const u = requireUser(ctx, 'client');
      const me = await profileOf(u.sub, u.name);
      const p = D().posts.find((x) => x.id === ctx.params.id && !x.hidden);
      if (!p) throw notFound('Post topilmadi');
      const text = String(ctx.body.text || '').trim();
      if (text.length < 1) throw bad('Izoh bo\'sh');
      p.comments.push({ id: uid('c_'), userId: u.sub, text: text.slice(0, 500), at: nowIso() });
      award(u.sub, 2, 1, 'Izoh');
      if (p.userId !== u.sub) {
        award(p.userId, 1, 0, 'Postga izoh');
        notifyUser(p.userId, '💬 Izoh', `@${me.username}: ${text.slice(0, 60)}`);
      }
      db.save();
      return postView(p, u.sub);
    }],
    ['POST', '/report', (ctx) => {
      const u = requireUser(ctx, 'client');
      const { kind, id, reason } = ctx.body;
      if (!['post', 'message', 'user'].includes(kind)) throw bad('Shikoyat turi noto\'g\'ri');
      D().reports.push({ id: uid('rp_'), kind, targetId: String(id), reason: String(reason || '').slice(0, 200), by: u.sub, at: nowIso(), status: 'open' });
      db.save();
      emit('social', { type: 'social.report', severity: 'warn', title: 'Hamjamiyatda shikoyat', body: `${kind}: ${String(reason || '').slice(0, 60)}` });
      return { ok: true };
    }],

    // --- Admin (moderatsiya) ---
    ['GET', '/admin/overview', (ctx) => {
      requireUser(ctx, 'admin');
      const profiles = Object.values(D().profiles).filter((p) => !p.demo);
      const since = Date.now() - 7 * 864e5;
      const days = Array.from({ length: 14 }, (_, i) => {
        const d = new Date(Date.now() - (13 - i) * 864e5).toISOString().slice(0, 10);
        return { day: d, messages: D().messages.filter((m) => m.at.slice(0, 10) === d && m.userId !== 'system').length, posts: D().posts.filter((p) => p.at.slice(0, 10) === d).length };
      });
      return {
        users: profiles.length, active7: profiles.filter((p) => D().messages.some((m) => m.userId === p.userId && +new Date(m.at) > since) || D().posts.some((x) => x.userId === p.userId && +new Date(x.at) > since)).length,
        groups: D().chats.filter((c) => c.type === 'group').length, directs: D().chats.filter((c) => c.type === 'direct').length,
        messages: D().messages.filter((m) => m.userId !== 'system').length, posts: D().posts.filter((p) => !p.hidden).length,
        likes: D().posts.reduce((s, p) => s + p.likes.length, 0), games: D().games.length, gamePlays: D().games.reduce((s, g) => s + Object.keys(g.answers).length, 0),
        stars: profiles.reduce((s, p) => s + p.stars, 0), openReports: D().reports.filter((r) => r.status === 'open').length, days,
        top: Object.values(D().profiles).filter((p) => !p.role).sort((a, b) => b.stars - a.stars).slice(0, 10).map((p) => brief(p.userId)),
      };
    }],
    ['GET', '/admin/groups', (ctx) => {
      requireUser(ctx, 'admin');
      return D().chats.filter((c) => c.type === 'group').map((c) => ({ ...chatView(c, 'admin'), blocked: !!c.blocked, messages: D().messages.filter((m) => m.chatId === c.id).length, owner: c.ownerId === 'system' ? null : brief(c.ownerId), createdAt: c.createdAt }));
    }],
    ['PATCH', '/admin/groups/:id', (ctx) => {
      const a = requireUser(ctx, 'admin');
      const c = chat(ctx.params.id);
      if (typeof ctx.body.blocked === 'boolean') c.blocked = ctx.body.blocked;
      if (typeof ctx.body.official === 'boolean') c.official = ctx.body.official;
      db.save();
      emit('social', { type: 'social.moderation', title: c.blocked ? 'Guruh bloklandi' : 'Guruh yangilandi', body: c.name, actor: a.sub });
      return { ok: true };
    }],
    ['POST', '/admin/groups/:id/games', (ctx) => {
      requireUser(ctx, 'admin');
      const c = chat(ctx.params.id);
      const b = ctx.body || {};
      const q = b.question ? [String(b.question), b.options, Number(b.answer)] : undefined;
      const g = startGame(c, 'system', q);
      if (Number.isInteger(b.reward) && b.reward > 0 && b.reward <= 500) g.reward = b.reward;
      db.save();
      return created(gameView(g, 'admin'));
    }],
    ['GET', '/admin/posts', (ctx) => {
      requireUser(ctx, 'admin');
      return D().posts.slice().reverse().slice(0, 200).map((p) => ({ ...postView(p, 'admin'), hidden: !!p.hidden, reports: D().reports.filter((r) => r.targetId === p.id).length }));
    }],
    ['PATCH', '/admin/posts/:id', (ctx) => {
      requireUser(ctx, 'admin');
      const p = D().posts.find((x) => x.id === ctx.params.id);
      if (!p) throw notFound();
      if (typeof ctx.body.hidden === 'boolean') p.hidden = ctx.body.hidden;
      db.save();
      return { ok: true };
    }],
    ['GET', '/admin/users', (ctx) => {
      requireUser(ctx, 'admin');
      return Object.values(D().profiles).sort((a, b) => b.stars - a.stars).slice(0, 500).map((p) => ({ ...fullProfile(p), blocked: !!p.blocked, demo: !!p.demo, messages: D().messages.filter((m) => m.userId === p.userId).length }));
    }],
    ['PATCH', '/admin/users/:id', (ctx) => {
      const a = requireUser(ctx, 'admin');
      const p = P(ctx.params.id);
      if (!p) throw notFound();
      if (typeof ctx.body.blocked === 'boolean') p.blocked = ctx.body.blocked;
      if (Number.isInteger(ctx.body.stars)) p.stars = Math.max(0, p.stars + ctx.body.stars);
      db.save();
      emit('social', { type: 'social.moderation', title: p.blocked ? 'Foydalanuvchi cheklandi' : 'Profil yangilandi', body: '@' + p.username, actor: a.sub });
      return fullProfile(p);
    }],
    ['GET', '/admin/reports', (ctx) => {
      requireUser(ctx, 'admin');
      return D().reports.slice().reverse().map((r) => ({ ...r, byUser: brief(r.by) }));
    }],
    ['PATCH', '/admin/reports/:id', (ctx) => {
      requireUser(ctx, 'admin');
      const r = D().reports.find((x) => x.id === ctx.params.id);
      if (!r) throw notFound();
      r.status = 'closed';
      db.save();
      return { ok: true };
    }],

    // --- Ichki: boshqa servislardan mukofot (masalan, joyga tashrif) ---
    ['POST', '/internal/award', async (ctx) => {
      requireInternal(ctx);
      const { userId, stars = 0, coins = 0, reason = 'Mukofot', name } = ctx.body;
      await profileOf(userId, name);
      return award(userId, Number(stars) || 0, Number(coins) || 0, reason, { capped: false });
    }],
    ['GET', '/internal/profiles/:id', (ctx) => {
      requireInternal(ctx);
      const p = P(ctx.params.id);
      if (!p) throw notFound();
      return fullProfile(p);
    }],
  ],
});
