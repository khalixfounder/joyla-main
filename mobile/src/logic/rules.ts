import { Booking, PartnerBlock, Room, RoomType, Venue } from '../data/types';
import { venueById } from '../data/venues';
import { HOUR, MINUTE_MS, now, nowMs } from './clock';

// ---------- Formatlash ----------
export const som = (n: number) => `${Math.round(n).toLocaleString('ru-RU').replace(/[\s,  ]/g, ' ')} so'm`;

export const roomTypeLabel: Record<RoomType, string> = {
  hotdesk: 'Hot desk',
  meeting: 'Meeting room',
  office: 'Ofis',
  hall: 'Zal',
  daypass: 'Kunlik pass',
};

/** Kunlik bron qilinadigan turlar (soatlik emas) */
export const isDaily = (t: RoomType) => t === 'hotdesk' || t === 'office' || t === 'daypass';

const WEEKDAYS = ['Yak', 'Dush', 'Sesh', 'Chor', 'Pay', 'Jum', 'Shan'];
export const MONTHS = ['yan', 'fev', 'mar', 'apr', 'may', 'iyun', 'iyul', 'avg', 'sen', 'okt', 'noy', 'dek'];
export const dayLabel = (d: Date) => `${WEEKDAYS[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]}`;
export const weekday = (d: Date) => WEEKDAYS[d.getDay()];
export const dateLabel = (d: Date) => `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
export const hhmm = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
export const ddmm = (d: Date) => `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}`;

export const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
export const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
export const sameDay = (a: Date, b: Date) => startOfDay(a).getTime() === startOfDay(b).getTime();

export function ago(iso: string) {
  const m = Math.round((nowMs() - new Date(iso).getTime()) / MINUTE_MS);
  if (m < 1) return 'hozir';
  if (m < 60) return `${m} daqiqa oldin`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} soat oldin`;
  const d = new Date(iso);
  return `${d.getDate()} ${MONTHS[d.getMonth()]}, ${hhmm(d)}`;
}

// ---------- TZ 9.1: Kirish birligi ----------
/** Cho'qqi vaqti: ish kunlari 10:00–13:00 va 17:00–20:00 (hamkor belgilaydi) */
export function isPeak(d: Date) {
  const day = d.getDay();
  if (day === 0 || day === 6) return false;
  const h = d.getHours();
  return (h >= 10 && h < 13) || (h >= 17 && h < 20);
}

export function creditsPerUnit(room: Room, peak: boolean): number {
  switch (room.type) {
    case 'meeting':
      return room.capacity <= 6 ? (peak ? 2 : 1) : peak ? 3 : 2;
    case 'hotdesk':
      return peak ? 3 : 2;
    case 'office':
      return peak ? 5 : 4;
    case 'daypass':
      return 1;
    case 'hall':
      return peak ? 6 : 5; // TZ'da yo'q — taklif, pilotda tasdiqlanadi
  }
}

export interface Quote {
  credits: number;
  amount: number;
  peakHours: number;
  /** chegirmasiz narx */
  fullCredits: number;
  fullAmount: number;
  discount: number;
}

/** Narx: obuna faol bo'lsa joyning chegirmasi (server bilan bir xil formula) */
export function quote(room: Room, start: Date, hours: number, member = false): Quote {
  const q = baseQuote(room, start, hours);
  const d = member ? Math.max(0, Math.min(50, venueById(room.venueId).discount ?? 0)) : 0;
  return {
    peakHours: q.peakHours,
    credits: Math.max(1, Math.floor((q.credits * (100 - d)) / 100)),
    amount: Math.round((q.amount * (100 - d)) / 100 / 1000) * 1000,
    fullCredits: q.credits,
    fullAmount: q.amount,
    discount: d,
  };
}

/** Joyning eng arzon narxi (chegirma bilan) — ro'yxat kartalari uchun */
export function venueFrom(v: Venue) {
  const d = v.discount ?? 0;
  const rooms = v.rooms.filter((r) => r.active !== false);
  const minCredit = Math.min(...rooms.map((r) => creditsPerUnit(r, false)));
  const cheapest = rooms.reduce((a, r) => (r.price < a.price ? r : a), rooms[0]);
  return {
    credits: Math.max(1, Math.floor((minCredit * (100 - d)) / 100)),
    fullCredits: minCredit,
    price: cheapest ? Math.round((cheapest.price * (100 - d)) / 100 / 1000) * 1000 : 0,
    fullPrice: cheapest?.price ?? 0,
    unit: cheapest && (cheapest.type === 'meeting' || cheapest.type === 'hall') ? 'soat' : 'kun',
    discount: d,
  };
}

function baseQuote(room: Room, start: Date, hours: number) {
  if (isDaily(room.type)) {
    const weekdayPeak = start.getDay() !== 0 && start.getDay() !== 6;
    return { credits: creditsPerUnit(room, weekdayPeak), amount: room.price, peakHours: weekdayPeak ? 1 : 0 };
  }
  let credits = 0;
  let amount = 0;
  let peakHours = 0;
  for (let i = 0; i < hours; i++) {
    const h = new Date(start.getTime() + i * HOUR);
    const p = isPeak(h);
    if (p) peakHours++;
    credits += creditsPerUnit(room, p);
    // TZ 10.3: bo'sh vaqtda narx pasayadi, cho'qqida ro'yxat narxi
    amount += p ? room.price : Math.round((room.price * 0.85) / 1000) * 1000;
  }
  return { credits, amount, peakHours };
}

// ---------- TZ 12.1: Bekor qilish jadvali ----------
export interface RefundRule {
  label: string;
  creditPct: number;
  moneyPct: number;
  late: boolean;
}

export const cancelTable: RefundRule[] = [
  { label: '24 soatdan ko\'p', creditPct: 100, moneyPct: 100, late: false },
  { label: '6–24 soat', creditPct: 100, moneyPct: 80, late: false },
  { label: '2–6 soat', creditPct: 50, moneyPct: 50, late: true },
  { label: '2 soatdan kam', creditPct: 0, moneyPct: 0, late: true },
];

export function refundRule(start: Date, at = now()): RefundRule {
  const h = (start.getTime() - at.getTime()) / HOUR;
  if (h > 24) return cancelTable[0];
  if (h >= 6) return cancelTable[1];
  if (h >= 2) return cancelTable[2];
  return cancelTable[3];
}

// ---------- Bandlik ----------
/** Bron qilinadigan soatlar: ish vaqti matnidan ("09:00–21:00"), 24/7 bo'lsa 08–21 */
export function venueHours(v: Venue) {
  if (typeof v.bookFrom === 'number' && typeof v.bookTo === 'number') return { open: v.bookFrom, close: Math.min(v.bookTo, 24) };
  if (v.open24) return { open: 8, close: 21 };
  const m = /(\d{1,2})[:.]\d{2}\D+(\d{1,2})[:.]\d{2}/.exec(v.hours || '');
  if (m) {
    const open = Number(m[1]);
    const close = Number(m[2]) === 0 ? 24 : Number(m[2]);
    if (open < close) return { open, close: Math.min(close, 23) };
  }
  return { open: 9, close: 18 };
}

/** Kunlik joy (stol/ofis) uchun boshlanish: bugun bo'lsa eng yaqin ruxsat etilgan soat */
export function dailyStart(v: Venue, day: Date): Date | null {
  const { open, close } = venueHours(v);
  const first = new Date(day.getTime() + open * HOUR);
  const earliest = nowMs() + RULES.minLeadHours * HOUR;
  if (first.getTime() >= earliest) return first;
  const h = Math.ceil((earliest - day.getTime()) / HOUR);
  return h < close - 1 ? new Date(day.getTime() + h * HOUR) : null;
}

/** Ko'p o'rinli zonada shu kuni bo'sh o'rinlar soni */
export function seatsLeft(room: Room, at: Date, occ: Occupancy) {
  const s = at.getTime();
  const e = s + HOUR;
  const taken = (occ.busy ?? []).filter((b) => b.roomId === room.id && s < +new Date(b.end) && +new Date(b.start) < e).length;
  return Math.max(0, (room.seats ?? 20) - taken);
}

export const ACTIVE: Booking['status'][] = ['hold', 'pending', 'confirmed', 'checked_in'];

const overlaps = (aS: number, aE: number, bS: number, bE: number) => aS < bE && bS < aE;

/** Bandlik: mening bronlarim + boshqa mijozlarning bandligi (booking-servis /availability) + hamkor bloklari */
export interface Occupancy {
  bookings: Booking[];
  blocks: PartnerBlock[];
  busy?: { roomId: string; start: string; end: string }[];
}

export type SlotState = 'free' | 'mine' | 'booked' | 'blocked' | 'others';

/** Bitta soat holati */
export function slotState(room: Room, hourStart: Date, occ: Occupancy): SlotState {
  const s = hourStart.getTime();
  const e = s + HOUR;
  if (occ.blocks.some((b) => b.roomId === room.id && overlaps(s, e, +new Date(b.start), +new Date(b.end)))) return 'blocked';
  const mine = occ.bookings.find((x) => x.roomId === room.id && ACTIVE.includes(x.status) && overlaps(s, e, +new Date(x.start), +new Date(x.end)));
  if (mine) return 'mine';
  const taken = (occ.busy ?? []).filter((b) => b.roomId === room.id && overlaps(s, e, +new Date(b.start), +new Date(b.end))).length;
  // Hot desk / o'quv zali — ko'p o'rinli: o'rinlar tugagandagina band
  if (room.type === 'hotdesk') return taken >= (room.seats ?? 20) ? 'others' : 'free';
  if (taken > 0) return 'others';
  return 'free';
}

/** Xona shu oraliqda bo'shmi (TZ 17.2: bir xonada bir vaqtda ikki faol bron yo'q) */
export function isFree(room: Room, start: Date, hours: number, occ: Occupancy, ignoreId?: string) {
  const occ2 = ignoreId ? { ...occ, bookings: occ.bookings.filter((b) => b.id !== ignoreId) } : occ;
  for (let i = 0; i < hours; i++) {
    if (slotState(room, new Date(start.getTime() + i * HOUR), occ2) !== 'free') return false;
  }
  return true;
}

export type Availability = 'free' | 'few' | 'busy';

/** TZ 6.3: Bo'sh / Kam joy (<20%) / Band — bugungi qolgan soatlar bo'yicha */
export function venueAvailability(v: Venue, occ: Occupancy, day = now()): { state: Availability; freePct: number } {
  const { open, close } = venueHours(v);
  const t0 = nowMs();
  let total = 0;
  let free = 0;
  for (const r of v.rooms) {
    if (isDaily(r.type)) {
      total += 4;
      if (isFree(r, new Date(startOfDay(day).getTime() + open * HOUR), 1, occ)) free += 4;
      continue;
    }
    for (let h = open; h < close; h++) {
      const t = new Date(startOfDay(day).getTime() + h * HOUR);
      if (t.getTime() < t0) continue;
      total++;
      if (isFree(r, t, 1, occ)) free++;
    }
  }
  if (total === 0) return { state: 'busy', freePct: 0 };
  const pct = Math.round((free / total) * 100);
  return { state: pct === 0 ? 'busy' : pct < 20 ? 'few' : 'free', freePct: pct };
}

// ---------- TZ 6.5, 9.5 va 1Fit qoidalari ----------
export const RULES = {
  maxPerDay: 2, // TZ 9.5
  minLeadHours: 2, // TZ 6.5
  maxAheadDays: 90,
  bookingWindowDays: 14, // UI'da ko'rsatiladigan kunlar
  noShowGraceMin: 15, // TZ 12.3
  noShowLimit: 3,
  noShowBanDays: 14,
  holdMinutes: 15, // TZ 5.3
  partnerConfirmMinutes: 15, // TZ 6.4
  checkinEarlyMin: 30,
  qrWindowSec: 30,
};

export function noShowBanUntil(bookings: Booking[]): Date | null {
  const finished = bookings
    .filter((b) => ['no_show', 'checked_in', 'completed'].includes(b.status))
    .sort((a, b) => +new Date(b.start) - +new Date(a.start));
  const streak = finished.slice(0, RULES.noShowLimit);
  if (streak.length === RULES.noShowLimit && streak.every((b) => b.status === 'no_show')) {
    const until = new Date(new Date(streak[0].start).getTime() + RULES.noShowBanDays * 24 * HOUR);
    return until.getTime() > nowMs() ? until : null;
  }
  return null;
}

export function bookingBlockers(start: Date, venueId: string, bookings: Booking[], maxActive: number): string | null {
  const t = nowMs();
  const mine = bookings.filter((b) => !b.guest);
  const ban = noShowBanUntil(mine);
  if (ban) return `Ketma-ket ${RULES.noShowLimit} marta kelmagansiz. Bron ${dateLabel(ban)} gacha cheklangan.`;
  const active = mine.filter((b) => ACTIVE.includes(b.status) && +new Date(b.end) > t);
  if (active.length >= maxActive) return `Davomat darajangiz bo'yicha bir vaqtda ${maxActive} tadan ko'p faol bron bo'lmaydi.`;
  const day = mine.filter((b) => !['cancelled', 'rejected', 'expired'].includes(b.status) && sameDay(new Date(b.start), start));
  if (day.length >= RULES.maxPerDay) return `Bir kunda ${RULES.maxPerDay} tadan ortiq bron qilib bo'lmaydi.`;
  if (day.some((b) => b.venueId === venueId)) return 'Bitta joyda kuniga bitta bron. Boshqa joyni tanlang.';
  if (start.getTime() - t < RULES.minLeadHours * HOUR) return `Bron kamida ${RULES.minLeadHours} soat oldin qilinadi.`;
  if (start.getTime() - t > RULES.maxAheadDays * 24 * HOUR) return '90 kundan uzoqqa bron qilib bo\'lmaydi.';
  return null;
}

/** Abonement davrida shu joyga tashriflar soni (1Fit: har zalga oylik limit) */
export function venueVisitsInPeriod(bookings: Booking[], venueId: string, periodStart: string, periodEnd: string) {
  const s = +new Date(periodStart);
  const e = +new Date(periodEnd);
  return bookings.filter(
    (b) =>
      !b.guest &&
      b.venueId === venueId &&
      b.payment === 'credit' &&
      ['pending', 'confirmed', 'checked_in', 'completed', 'no_show'].includes(b.status) &&
      +new Date(b.start) >= s &&
      +new Date(b.start) < e,
  ).length;
}

// ---------- QR (TZ 7.4, 27.1) ----------
/** Dinamik QR: har 30 soniyada yangilanadi — skrinshot bilan kirib bo'lmaydi */
export const qrToken = (b: Booking, at = nowMs()) => `JOYLA|${b.id}|${Math.floor(at / (RULES.qrWindowSec * 1000))}`;

export type QrResult = { ok: true; booking: Booking } | { ok: false; error: string; booking?: Booking };

export function validateQr(token: string, venueId: string, bookings: Booking[], at = nowMs()): QrResult {
  const parts = token.trim().split('|');
  let booking: Booking | undefined;
  let fresh = true;
  if (parts.length === 3 && parts[0] === 'JOYLA') {
    booking = bookings.find((b) => b.id === parts[1]);
    const w = Number(parts[2]);
    const cur = Math.floor(at / (RULES.qrWindowSec * 1000));
    fresh = w === cur || w === cur - 1;
  } else if (/^#?\d{3,6}$/.test(token.trim())) {
    // Qo'lda kiritish: bron raqami (QR o'qilmasa)
    const n = Number(token.replace('#', ''));
    booking = bookings.find((b) => b.number === n);
  } else return { ok: false, error: 'Bu JoySpace QR kodi emas' };
  if (!booking) return { ok: false, error: 'Bron topilmadi' };
  if (booking.venueId !== venueId) return { ok: false, error: `Bu bron boshqa joyniki: ${venueById(booking.venueId).name}`, booking };
  if (!fresh) return { ok: false, error: 'QR eskirgan (skrinshot?). Mijoz ilovani qayta ochsin', booking };
  if (booking.status === 'checked_in') return { ok: false, error: 'Mijoz allaqachon kirgan', booking };
  if (booking.status === 'pending') return { ok: false, error: 'Bron hali tasdiqlanmagan', booking };
  if (booking.status !== 'confirmed') return { ok: false, error: `Bron holati: ${booking.status}`, booking };
  const s = +new Date(booking.start);
  const e = +new Date(booking.end);
  if (at < s - RULES.checkinEarlyMin * MINUTE_MS) return { ok: false, error: `Juda erta. Kirish ${hhmm(new Date(s - RULES.checkinEarlyMin * MINUTE_MS))} dan`, booking };
  if (at > e) return { ok: false, error: 'Bron muddati o\'tgan', booking };
  return { ok: true, booking };
}
