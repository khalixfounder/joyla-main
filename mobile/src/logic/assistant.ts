import { Abonement, Booking } from '../data/types';
import { distanceKm, venueById, venues } from '../data/venues';
import { Route } from '../store/Nav';
import { tiers } from './abonement';
import { nowMs } from './clock';
import { refundRule, som } from './rules';

/** Javob ostidagi tugma: ilovaning kerakli ekraniga olib boradi */
export interface ChatAction { label: string; icon: string; to?: Route; tab?: 'search' | 'bookings' }
export interface AssistantReply { text: string; actions?: ChatAction[]; escalate?: boolean }

interface Ctx { name?: string; abonement: Abonement | null; balance: number; bookings: Booking[] }

const has = (t: string, ...w: string[]) => w.some((x) => t.includes(x));
const dayTime = (iso: string) => {
  const d = new Date(iso);
  const today = new Date();
  const tm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  if (d.toDateString() === today.toDateString()) return `bugun ${tm}`;
  const tmr = new Date(today.getTime() + 86400000);
  if (d.toDateString() === tmr.toDateString()) return `ertaga ${tm}`;
  return `${d.getDate()}.${String(d.getMonth() + 1).padStart(2, '0')} ${tm}`;
};

/**
 * Joyla AI yordamchisi: foydalanuvchi holatini (bronlar, kirishlar, abonement) bilib javob beradi
 * va kerakli ekranga tugma taklif qiladi. Hal qilib bo'lmaydigan muammo — operatorga uzatiladi.
 */
export function assistantReply(raw: string, c: Ctx): AssistantReply {
  const t = raw.toLowerCase().replace(/[‘’`ʻʼ]/g, "'");
  const upcoming = c.bookings
    .filter((b) => !b.guest && ['hold', 'pending', 'confirmed'].includes(b.status) && +new Date(b.end) > nowMs())
    .sort((a, b) => +new Date(a.start) - +new Date(b.start));
  const next = upcoming[0];
  const nv = next ? venueById(next.venueId) : null;

  if (has(t, 'bekor', 'otmen', 'cancel')) {
    if (!next) return { text: "Sizda hozir faol bron yo'q — bekor qiladigan narsa topilmadi. Yangi joy topib beraymi?", actions: [{ label: 'Joy topish', icon: 'search', tab: 'search' }] };
    const r = refundRule(new Date(next.start));
    const back = next.payment === 'credit' ? `${Math.round((next.credits * r.creditPct) / 100)} kirish` : next.payment === 'coins' ? 'coinlar to\'liq' : som(Math.round((next.amount * r.moneyPct) / 100));
    return {
      text: `Eng yaqin broningiz: ${nv?.name}, ${dayTime(next.start)}. Hozir bekor qilsangiz ${r.label} qoidasi bo'yicha ${back} qaytadi.${r.late ? ' Vaqt kam qolgani uchun qaytarish qisman.' : ''}`,
      actions: [{ label: `Bron #${next.number}`, icon: 'calendar', to: { name: 'booking-detail', bookingId: next.id } }],
    };
  }
  if (has(t, "joy yo'q", 'joy yoq', 'band ekan', 'kirgizmadi', 'kiritmadi', 'joy topilmadi')) {
    return { text: "Uzr, bu yoqimsiz holat. Hamkor menejeriga xabar berdim — 60 daqiqada yaqin muqobil joy topamiz yoki kirish to'liq qaytariladi. Operator ham ulanmoqda.", escalate: true };
  }
  if (has(t, "to'lov", 'tolov', 'pul', 'karta', 'click', 'payme')) {
    return { text: "To'lov o'tmagan bo'lsa joy 15 daqiqa saqlanadi — boshqa karta yoki Click/Payme bilan qayta urinib ko'ring. Pul yechilib, bron tasdiqlanmagan bo'lsa, 5 ish kunigacha avtomatik qaytadi. Operator tekshirib beradi.", escalate: true, actions: [{ label: 'Kartalarim', icon: 'card', to: { name: 'payments' } }] };
  }
  if (has(t, 'yo\'l', 'yol', 'qanday boraman', 'manzil', 'qayerda', 'navigator', 'taksi')) {
    if (nv) return { text: `${nv.name} — ${nv.address}${nv.landmark ? ` (${nv.landmark})` : ''}. Sizdan taxminan ${distanceKm(nv.lat, nv.lng).toFixed(1)} km. Navigatorni ochaymi?`, actions: [{ label: "Yo'l ko'rsatish", icon: 'navigate', to: { name: 'route', venueId: nv.id } }] };
    return { text: "Qaysi joyga borasiz? Avval joyni tanlang — so'ng \"Yo'l\" tugmasi ilova ichida navigatorni ochadi.", actions: [{ label: 'Joylar', icon: 'map', tab: 'search' }] };
  }
  if (has(t, 'keldim', 'qr', 'face', 'qanday kiraman', 'kirish qanday')) {
    if (next) return { text: `Joyga yetib kelgach bron sahifasida "Keldim" ni bosing → yuzingizni tasdiqlang → QR ochiladi. Qabulxona xodimi QR ni skanerlaydi. Bron: ${nv?.name}, ${dayTime(next.start)}.`, actions: [{ label: 'Keldim', icon: 'scan', to: { name: 'booking-detail', bookingId: next.id } }] };
    return { text: '"Keldim" → face-control → QR. Buning uchun avval tasdiqlangan bron kerak.' };
  }
  if (has(t, 'kirish', 'limit', 'balans', 'qoldi', 'necha', 'yonadi')) {
    if (!c.abonement) return { text: "Sizda hali abonement yo'q. Abonement bilan har 30 kunda kirishlar beriladi va istalgan hamkorda ishlatasiz. Yoki bronni karta/coin bilan to'lashingiz mumkin.", actions: [{ label: 'Abonement tanlash', icon: 'diamond', to: { name: 'buy' } }] };
    const end = new Date(c.abonement.periodEnd);
    return { text: `Hisobingizda ${c.balance} kirish bor. Joriy davr ${end.getDate()}.${String(end.getMonth() + 1).padStart(2, '0')} gacha. Davr tugaganda ishlatilmagan kirishlar yana 30 kun amal qiladi, so'ng yonadi.`, actions: [{ label: 'Abonementim', icon: 'diamond', to: { name: 'credits' } }] };
  }
  if (has(t, 'abonement', 'tarif', 'narx', 'qancha turadi', 'obuna')) {
    const list = tiers.map((x) => `${x.name} — ${som(x.monthPrice)}/oy, ${x.credits} kirish`).join('; ');
    return { text: `Tariflar: ${list}. 3+ oyga olsangiz chegirma va muzlatish kunlari bor.`, actions: [{ label: 'Tariflarni ko\'rish', icon: 'diamond', to: { name: 'buy' } }] };
  }
  if (has(t, 'yaqin', 'bo\'sh joy', 'bosh joy', 'joy top', 'qayerda ishlasam', 'coworking', 'kutubxona', 'kafe')) {
    const near = venues.slice().sort((a, b) => distanceKm(a.lat, a.lng) - distanceKm(b.lat, b.lng)).slice(0, 3);
    return {
      text: `Sizga eng yaqin joylar: ${near.map((v) => `${v.name} (${distanceKm(v.lat, v.lng).toFixed(1)} km)`).join(', ')}.`,
      actions: near.map((v) => ({ label: v.name.replace('C Space ', ''), icon: 'business', to: { name: 'venue', venueId: v.id } })),
    };
  }
  if (has(t, 'bron', 'bronlarim', 'qachon')) {
    if (!upcoming.length) return { text: "Faol broningiz yo'q. Joy topib, 3 daqiqada bron qilish mumkin.", actions: [{ label: 'Joy topish', icon: 'search', tab: 'search' }] };
    return { text: `Faol bronlaringiz: ${upcoming.slice(0, 3).map((b) => `${venueById(b.venueId).name} — ${dayTime(b.start)}`).join('; ')}.`, actions: upcoming.slice(0, 2).map((b) => ({ label: `#${b.number}`, icon: 'calendar', to: { name: 'booking-detail', bookingId: b.id } })) };
  }
  if (has(t, 'salom', 'assalom', 'hello', 'privet', 'hi')) {
    return { text: `Assalomu alaykum${c.name ? `, ${c.name}` : ''}! Men Joyla AI yordamchisiman. Bron, kirishlar, to'lov, yo'l yoki yaqin joylar haqida so'rang — darhol javob beraman.` };
  }
  if (has(t, 'operator', 'odam', 'jonli', 'shikoyat')) return { text: 'Operatorni ulayapman — 10 daqiqa ichida javob beradi (09:00–22:00).', escalate: true };
  return { text: "Savolingizni to'liq tushunmadim. Operatorga uzatdim — u 10 daqiqada javob beradi. Hozircha quyidagilardan birini tanlashingiz mumkin.", escalate: true };
}
