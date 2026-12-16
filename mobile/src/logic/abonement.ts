import { Abonement, CreditLot, Duration, Tier, TierId } from '../data/types';
import { DAY, nowMs } from './clock';

// TZ 9.2 tariflari (oylik kirishlar) × 1Fit uslubidagi muddatlar
export const tiers: Tier[] = [
  { id: 'start', name: 'Start', monthPrice: 300000, credits: 5, perks: ['Haftasiga 1 kun ish yoki 5 soat meeting room'] },
  { id: 'pro', name: 'Pro', monthPrice: 600000, credits: 12, perks: ['Haftasiga 1–2 kun hot desk', 'Ommabop tanlov'] },
  { id: 'business', name: 'Business', monthPrice: 1200000, credits: 30, perks: ['Haftasiga 3 kun yoki kichik jamoa', 'Eng arzon kirish'] },
];

export const durations: Duration[] = [
  { months: 1, discount: 0, freezeDays: 0, guestPasses: 0, installment: false, label: '1 oy' },
  { months: 3, discount: 10, freezeDays: 14, guestPasses: 1, installment: true, label: '3 oy' },
  { months: 6, discount: 15, freezeDays: 21, guestPasses: 2, installment: true, label: '6 oy' },
  { months: 12, discount: 25, freezeDays: 30, guestPasses: 2, installment: true, label: '12 oy' },
];

export const PERIOD_DAYS = 30;
export const CARRY_DAYS = 30; // TZ 9.3: qoldiq kirishlar 30 kunga uzaytiriladi
export const MIN_FREEZE_DAYS = 7;
export const REFUND_WINDOW_DAYS = 14; // TZ 9.3

export const tierById = (id: TierId) => tiers.find((t) => t.id === id)!;
export const durationBy = (m: number) => durations.find((d) => d.months === m)!;

export interface PriceQuote {
  monthly: number;
  total: number;
  full: number;
  saving: number;
  perCredit: number;
  promoOff: number;
}

/** Promo kodlar (demo). Do'st kodi — 10% chegirma */
export function promoDiscount(code: string | undefined, ownCode?: string): number {
  if (!code) return 0;
  const c = code.trim().toUpperCase();
  if (!c) return 0;
  if (ownCode && c === ownCode.toUpperCase()) return 0;
  if (c === 'CSPACE') return 15;
  if (c === 'JOYLA10' || /^JOY-[A-Z0-9]{4}$/.test(c)) return 10;
  return 0;
}

export function priceFor(tier: TierId, months: number, promoPct = 0): PriceQuote {
  const t = tierById(tier);
  const d = durationBy(months);
  const full = t.monthPrice * months;
  const afterDuration = Math.round((full * (100 - d.discount)) / 100 / 1000) * 1000;
  const promoOff = Math.round((afterDuration * promoPct) / 100 / 1000) * 1000;
  const total = afterDuration - promoOff;
  return {
    monthly: Math.round(total / months / 1000) * 1000,
    total,
    full,
    saving: full - total,
    perCredit: Math.round(total / (t.credits * months) / 100) * 100,
    promoOff,
  };
}

export function isActive(a: Abonement | null, at = nowMs()) {
  return !!a && at < new Date(a.end).getTime();
}

export function isFrozen(a: Abonement | null, at = nowMs()) {
  return !!a?.frozenUntil && at < new Date(a.frozenUntil).getTime() && at >= new Date(a.frozenFrom!).getTime();
}

export const daysLeft = (iso: string, at = nowMs()) => Math.max(0, Math.ceil((new Date(iso).getTime() - at) / DAY));

/** Lotlardan sarflash: eng tez yonadiganidan boshlab */
export function takeFromLots(lots: CreditLot[], amount: number, at = nowMs()) {
  const usable = lots
    .filter((l) => l.remaining > 0 && new Date(l.expiresAt).getTime() > at)
    .sort((a, b) => +new Date(a.expiresAt) - +new Date(b.expiresAt));
  let need = amount;
  const uses: { lotId: string; amount: number }[] = [];
  for (const l of usable) {
    if (need <= 0) break;
    const take = Math.min(l.remaining, need);
    uses.push({ lotId: l.id, amount: take });
    need -= take;
  }
  if (need > 0) return null;
  const next = lots.map((l) => {
    const u = uses.find((x) => x.lotId === l.id);
    return u ? { ...l, remaining: l.remaining - u.amount } : l;
  });
  return { lots: next, uses };
}

export const lotBalance = (lots: CreditLot[], at = nowMs()) =>
  lots.filter((l) => new Date(l.expiresAt).getTime() > at).reduce((a, l) => a + l.remaining, 0);

/** Eng yaqin yonadigan kirishlar */
export function nextExpiry(lots: CreditLot[], at = nowMs()) {
  const l = lots
    .filter((x) => x.remaining > 0 && new Date(x.expiresAt).getTime() > at)
    .sort((a, b) => +new Date(a.expiresAt) - +new Date(b.expiresAt))[0];
  return l ? { amount: l.remaining, at: l.expiresAt } : null;
}

// ---------- 1Fit davomat darajasi ----------
export type AttendanceLevel = 'ideal' | 'stable' | 'unstable';

export function attendanceLevel(score: number): { level: AttendanceLevel; label: string; maxActive: number; color: string } {
  if (score >= 31) return { level: 'ideal', label: 'Ideal davomat', maxActive: 5, color: '#1E9E5A' };
  if (score >= 6) return { level: 'stable', label: 'Barqaror davomat', maxActive: 3, color: '#C98A00' };
  return { level: 'unstable', label: 'Beqaror davomat', maxActive: 1, color: '#D33A3A' };
}

export const SCORE = { start: 40, visit: 4, cancel: -1, lateCancel: -3, noShow: -15, max: 100 };
