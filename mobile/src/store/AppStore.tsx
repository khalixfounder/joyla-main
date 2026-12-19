import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { api, getToken, providerId, setToken } from '../api';

export interface PartnerApplication { name: string; company: string; venueName: string; kind: string; district: string; address: string; seats?: number; password: string }
import {
  Abonement,
  Booking,
  ChatMsg,
  CreditLot,
  LedgerEntry,
  Need,
  Notice,
  PartnerBlock,
  Payment,
  Review,
  SavedCard,
  Settings,
  TierId,
  User,
  Venue,
} from '../data/types';
import { hydrateVenues, venueById, venues } from '../data/venues';
import { applyPlans, attendanceLevel, isActive, isFrozen, lotBalance, SCORE } from '../logic/abonement';
import { HOUR, now, nowMs } from '../logic/clock';
import { dayLabel, hhmm, Occupancy } from '../logic/rules';
import { syncBookingReminders } from '../logic/reminders';
import { assistantReply } from '../logic/assistant';

// Arxitektura: pul, kirish, bron va QR — faqat serverda (payment / booking servislari).
// Ilova ularning keshini saqlaydi va UI sozlamalarini (sevimlilar, chat, sharhlar) lokal tutadi.

export interface State {
  token: string | null;
  user: User | null;
  abonement: Abonement | null;
  lots: CreditLot[];
  ledger: LedgerEntry[];
  bookings: Booking[];
  payments: Payment[];
  cards: SavedCard[];
  notices: Notice[];
  chat: ChatMsg[];
  ticket: number | null;
  myReviews: Review[];
  favorites: string[];
  waitlist: string[];
  guestsGifted: { phone: string; at: string }[];
  settings: Settings;
  score: number;
  coins: number;
  readIds: string[];
  flags: { lowNotice?: string; reminded?: Record<string, '24' | '2' | '30'> };
  lastSync: string | null;
}

const initial: State = {
  token: null,
  user: null,
  abonement: null,
  lots: [],
  ledger: [],
  bookings: [],
  payments: [],
  cards: [],
  notices: [],
  chat: [],
  ticket: null,
  myReviews: [],
  favorites: [],
  waitlist: [],
  guestsGifted: [],
  settings: { lang: 'uz', notifTelegram: true, notifSms: true, notifEmail: false, marketing: false, shareContact: true },
  score: SCORE.start,
  coins: 0,
  readIds: [],
  flags: {},
  lastSync: null,
};

const KEY = 'joyla.client.v3';
const uid = () => Math.random().toString(36).slice(2, 10);

export type Registration = { firstName: string; lastName: string; birthDate: string; gender: 'm' | 'f' };
export type Result<T = true> = { ok: true; value: T } | { ok: false; error: string };
const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });
async function run<T>(fn: () => Promise<T>): Promise<Result<T>> {
  try {
    return { ok: true, value: await fn() };
  } catch (e) {
    return fail((e as Error).message);
  }
}

export interface Tx {
  id: string;
  amount: number;
  status: 'awaiting_otp' | 'success' | 'failed' | 'refunded' | 'expired';
  providerName: string;
  failReason?: string;
}

export interface BuyInput {
  tier: TierId;
  months: 1 | 3 | 6 | 12;
  promo?: string;
  method: 'card' | 'installment';
  provider: string;
  coins?: number;
}

// ---------------------------------------------------------------- Server → ilova modeli
interface ServerWallet {
  abonement: (Abonement & { status: string; guests?: { phone: string; at: string }[] }) | null;
  active: boolean;
  lots: { id: string; amount: number; left: number; expiresAt: string }[];
  ledger: LedgerEntry[];
}
interface ServerTx {
  id: string;
  kind: string;
  amount: number;
  providerName: string;
  status: string;
  createdAt: string;
  paidAt?: string;
  meta?: { tier?: string; months?: number; number?: number; reason?: string };
}
interface ServerEvent {
  id: string;
  type: string;
  title: string;
  body?: string;
  at: string;
  bookingId?: string;
}

const kindLabel = (t: ServerTx) =>
  t.kind === 'abonement'
    ? `JoySpace obuna, ${t.meta?.months ?? ''} oy`
    : t.kind === 'booking'
      ? `Bron #${t.meta?.number ?? ''}`
      : t.kind === 'upgrade'
        ? `Tarifni oshirish → ${t.meta?.tier ?? ''}`
        : t.kind === 'renewal'
          ? 'Avtomatik yangilash'
          : `Qaytarish${t.meta?.reason ? ` · ${t.meta.reason}` : ''}`;

function mapPayments(list: ServerTx[]): Payment[] {
  return list
    .filter((t) => ['success', 'failed', 'refunded'].includes(t.status))
    .map((t) => ({
      id: t.id,
      amount: t.kind === 'refund' ? -t.amount : t.amount,
      provider: t.providerName,
      purpose: kindLabel(t),
      status: (t.kind === 'refund' ? 'refunded' : t.status) as Payment['status'],
      at: t.paidAt ?? t.createdAt,
      idempotencyKey: t.id,
    }));
}

const noticeKind = (type: string): Notice['kind'] =>
  type.startsWith('booking') ? 'booking' : type.startsWith('credits') ? 'credit' : type.startsWith('abonement') ? 'abonement' : type.startsWith('payment') ? 'payment' : 'system';

// ---------------------------------------------------------------- Store
interface Store extends State {
  ready: boolean;
  online: boolean;
  balance: number;
  /** Faol (muzlatilmagan) obuna — joylarda chegirma ishlaydi */
  member: boolean;
  level: ReturnType<typeof attendanceLevel>;
  unread: number;
  occ: Occupancy;
  sync: () => Promise<void>;
  // auth
  requestOtp: (phone9: string, app?: 'client' | 'partner') => Promise<Result>;
  verifyOtp: (phone9: string, code: string) => Promise<Result<{ isNew: boolean; hasPassword: boolean }>>;
  becomePartner: (p: PartnerApplication) => Promise<Result<true>>;
  completeProfile: (p: Registration) => Promise<Result>;
  checkPhone: (phone9: string) => Promise<Result<'password' | 'otp' | 'admin' | 'partner' | 'partnerOtp'>>;
  /** Hamkor kabineti uchun token: parol, SMS kod yoki SMS kod + yangi parol bilan */
  partnerLogin: (phone9: string, p: { password?: string; code?: string; next?: string }) => Promise<Result<string>>;
  passwordLogin: (phone9: string, password: string) => Promise<Result<{ hasPassword: boolean; mustChangePassword: boolean }>>;
  resetPassword: (phone9: string, code: string, next: string) => Promise<Result<true>>;
  setPassword: (next: string, current?: string) => Promise<Result<true>>;
  adminLogin: (phone9: string, password: string) => Promise<Result<string>>;
  setNeed: (n: Need) => void;
  updateProfile: (p: Partial<User>) => Promise<Result>;
  logout: () => void;
  deleteAccount: () => Promise<Result>;
  // abonement (payment-servis)
  checkoutAbonement: (i: BuyInput) => Promise<Result<Tx>>;
  checkoutUpgrade: (tier: TierId, provider?: string) => Promise<Result<Tx>>;
  authorize: (txId: string, code: string) => Promise<Result<Tx>>;
  scheduleDowngrade: (t: TierId) => Promise<Result>;
  freeze: (days: number) => Promise<Result>;
  unfreeze: () => Promise<Result>;
  toggleAutoRenew: () => Promise<Result>;
  refundAbonement: () => Promise<Result<number>>;
  giftGuest: (phone9: string) => Promise<Result>;
  // bron (booking-servis)
  createBooking: (roomId: string, start: Date, hours: number, payment: 'card' | 'coins') => Promise<Result<Booking>>;
  arrive: (bookingId: string, selfie: string) => Promise<Result<Booking>>;
  checkoutBooking: (bookingId: string, provider: string) => Promise<Result<Tx>>;
  cancelBooking: (id: string) => Promise<Result<{ credits: number; amount: number }>>;
  fetchQr: (id: string) => Promise<string | null>;
  loadOccupancy: (venueId: string, from: Date, to: Date) => Promise<Occupancy>;
  submitReview: (bookingId: string, r: { stars: number; quality: number; clean: number; internet: number; text: string }) => void;
  // lokal
  toggleFavorite: (venueId: string) => void;
  toggleWaitlist: (venueId: string) => void;
  markAllRead: () => void;
  sendChat: (text: string) => void;
  setSettings: (p: Partial<Settings>) => void;
  saveCard: (c: SavedCard) => void;
  removeCard: (id: string) => void;
}

const Ctx = createContext<Store | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<State>(initial);
  const [ready, setReady] = useState(false);
  const [online, setOnline] = useState(true);
  // Barcha joylar bo'yicha haqiqiy bandlik (boshqa mijozlar bronlari + hamkor bloklari), keyingi 14 kun
  const [market, setMarket] = useState<{ busy: NonNullable<Occupancy['busy']>; blocks: PartnerBlock[] }>({ busy: [], blocks: [] });
  const ref = useRef(state);
  ref.current = state;
  const commit = (next: State) => {
    ref.current = next;
    setState(next);
  };
  const update = (fn: (s: State) => State) => commit(fn(ref.current));

  // ---------------- sinxronlash
  const sync = async () => {
    try {
      const from = new Date(Date.now() - 3600e3).toISOString();
      const to = new Date(Date.now() + 14 * 864e5).toISOString();
      const [vs, busy, blocks] = await Promise.all([
        api<Venue[]>('/venue/venues'),
        api<NonNullable<Occupancy['busy']>>(`/booking/availability/all?from=${from}&to=${to}`).catch(() => null),
        api<PartnerBlock[]>(`/venue/blocks?from=${from}&to=${to}`).catch(() => null),
      ]);
      hydrateVenues(vs);
      if (busy && blocks) setMarket({ busy, blocks });
      setOnline(true);
    } catch {
      setOnline(false);
      return;
    }
    if (!getToken()) return;
    try {
      const [w, bk, tx, ev] = await Promise.all([
        api<ServerWallet>('/payment/wallet/my'),
        api<{ bookings: Booking[]; score: number }>('/booking/bookings/my'),
        api<ServerTx[]>('/payment/transactions/my'),
        api<ServerEvent[]>('/notify/notifications/my').catch(() => [] as ServerEvent[]),
      ]);
      const serverCards = await api<SavedCard[]>('/payment/cards').catch(() => null);
      const coinWallet = await api<{ balance: number }>('/payment/coins/my').catch(() => null);
      const plans = await api<Parameters<typeof applyPlans>[0]>('/payment/plans').catch(() => null);
      if (plans) applyPlans(plans);
      syncBookingReminders(bk.bookings);
      update((s) => {
        const serverNotices: Notice[] = ev.map((e) => ({ id: e.id, title: e.title, body: e.body ?? '', at: e.at, kind: noticeKind(e.type), bookingId: e.bookingId, read: s.readIds.includes(e.id) }));
        const localNotices = s.notices.filter((n) => n.id.startsWith('l_'));
        const ab = w.active && w.abonement ? { ...w.abonement, paid: w.abonement.total } : null;
        return reminders({
          ...s,
          abonement: ab,
          guestsGifted: w.abonement?.guests ?? [],
          lots: w.lots.map((l) => ({ id: l.id, amount: l.amount, remaining: l.left, expiresAt: l.expiresAt, source: 'period' as const })),
          ledger: [...w.ledger].reverse(),
          bookings: [
            // sync so'rovidan keyin yaratilgan bronlar eskirgan javob bilan o'chib ketmasin
            ...s.bookings.filter((x) => !bk.bookings.some((b) => b.id === x.id) && Date.now() - new Date(x.createdAt ?? 0).getTime() < 60_000),
            ...bk.bookings.map((b) => ({ ...b, reviewed: s.bookings.find((x) => x.id === b.id)?.reviewed })),
          ],
          score: bk.score,
          coins: coinWallet?.balance ?? s.coins,
          payments: mapPayments(tx),
          cards: serverCards ?? s.cards,
          notices: [...serverNotices, ...localNotices].sort((a, b) => +new Date(b.at) - +new Date(a.at)).slice(0, 100),
          lastSync: new Date().toISOString(),
        });
      });
    } catch (e) {
      if ((e as { status?: number }).status === 401) logout();
    }
  };

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((raw) => {
        if (raw) {
          const loaded: State = { ...initial, ...JSON.parse(raw) };
          setToken(loaded.token);
          commit(loaded);
        }
      })
      .finally(() => {
        setReady(true);
        sync();
      });
    const iv = setInterval(sync, 10_000);
    const sub = AppState.addEventListener('change', (st) => st === 'active' && sync());
    return () => {
      clearInterval(iv);
      sub.remove();
    };
  }, []);

  useEffect(() => {
    if (ready) AsyncStorage.setItem(KEY, JSON.stringify(state)).catch(() => {});
  }, [state, ready]);

  const balance = lotBalance(state.lots);
  const level = attendanceLevel(state.score);
  const unread = state.notices.filter((n) => !n.read).length;
  const occ = useMemo<Occupancy>(() => {
    // O'z bronlarimni "boshqalar" ro'yxatidan chiqaramiz — ular alohida "mine" bo'lib ko'rinadi
    const mine = new Set(state.bookings.map((b) => `${b.roomId}|${b.start}`));
    return { bookings: state.bookings, blocks: market.blocks, busy: market.busy.filter((b) => !mine.has(`${b.roomId}|${b.start}`)) };
  }, [state.bookings, market]);

  /** Serverga amal yuborib, keyin holatni yangilaydi */
  const act = async <T,>(fn: () => Promise<T>): Promise<Result<T>> => {
    const r = await run(fn);
    sync();
    return r;
  };

  // ---------------- auth
  const requestOtp = (phone9: string, app: 'client' | 'partner' = 'client') => run(async () => (await api('/auth/otp/request', { method: 'POST', body: { phone: `+998${phone9}`, app } }), true as const));
  type AuthUser = { id: string; phone: string; name: string; city?: string; email?: string; avatar?: string; hasPassword?: boolean; mustChangePassword?: boolean };
  const startSession = (r: { token: string; user: AuthUser }) => {
    setToken(r.token);
    const promoCode = `JOY-${r.user.id.replace(/[^a-z0-9]/gi, '').slice(-4).toUpperCase()}`;
    commit({ ...initial, favorites: ref.current.favorites, settings: ref.current.settings, token: r.token, user: { phone: r.user.phone, name: r.user.name, city: r.user.city ?? 'Toshkent', email: r.user.email, avatar: r.user.avatar, promoCode } });
    sync();
  };
  const verifyOtp = (phone9: string, code: string) =>
    run(async () => {
      const r = await api<{ token: string; user: AuthUser; isNew: boolean }>('/auth/otp/verify', { method: 'POST', body: { phone: `+998${phone9}`, code, app: 'client' } });
      startSession(r);
      return { isNew: r.isNew, hasPassword: !!r.user.hasPassword };
    });
  const passwordLogin = (phone9: string, password: string) =>
    run(async () => {
      const r = await api<{ token: string; user: AuthUser }>('/auth/login', { method: 'POST', body: { phone: `+998${phone9}`, password, app: 'client' } });
      startSession(r);
      return { hasPassword: true, mustChangePassword: !!r.user.mustChangePassword };
    });
  const resetPassword = (phone9: string, code: string, next: string) =>
    run(async () => {
      startSession(await api<{ token: string; user: AuthUser }>('/auth/password/reset', { method: 'POST', body: { phone: `+998${phone9}`, code, next, app: 'client' } }));
      return true as const;
    });
  const setPassword = (next: string, current?: string) => run(async () => (await api('/auth/password', { method: 'POST', body: { next, current } }), true as const));
  const updateProfile = (p: Partial<User>) =>
    run(async () => {
      await api('/auth/me', { method: 'PATCH', body: { name: p.name, email: p.email, city: p.city, ...('avatar' in p ? { avatar: p.avatar ?? null } : {}) } });
      update((s) => (s.user ? { ...s, user: { ...s.user, ...p } } : s));
      return true as const;
    });
  const completeProfile = (p: Registration) =>
    run(async () => {
      await api('/auth/me', { method: 'PATCH', body: { ...p, city: 'Toshkent' } });
      update((s) => (s.user ? { ...s, user: { ...s.user, name: `${p.firstName} ${p.lastName}` } } : s));
      return true as const;
    });
  const checkPhone = (phone9: string) =>
    run(async () => {
      const r = await api<{ method: 'password' | 'otp'; role?: string }>('/auth/check', { method: 'POST', body: { phone: `+998${phone9}` } });
      if (r.role === 'partner') return r.method === 'password' ? 'partner' : 'partnerOtp';
      return r.method === 'password' ? (r.role === 'client' ? 'password' : 'admin') : 'otp';
    });
  const partnerLogin = (phone9: string, p: { password?: string; code?: string; next?: string }) =>
    run(async () => {
      const path = p.password ? '/auth/login' : p.next ? '/auth/password/reset' : '/auth/otp/verify';
      return (await api<{ token: string }>(path, { method: 'POST', body: { phone: `+998${phone9}`, ...p, app: 'partner' } })).token;
    });
  const adminLogin = (phone9: string, password: string) => run(async () => (await api<{ token: string }>('/auth/login', { method: 'POST', body: { phone: `+998${phone9}`, password } })).token);
  /** Yangi hisob hamkor arizasiga aylanadi; mijoz ilovasidan chiqiladi (hamkor ilovasida davom etadi) */
  const becomePartner = (p: PartnerApplication) =>
    run(async () => {
      await api('/auth/become-partner', { method: 'POST', body: p });
      setToken(null);
      return true as const;
    });
  const setNeed = (n: Need) => update((s) => (s.user ? { ...s, user: { ...s.user, need: n } } : s));
  const logout = () => {
    setToken(null);
    commit({ ...initial, favorites: ref.current.favorites, settings: ref.current.settings });
  };
  const deleteAccount = () =>
    run(async () => {
      await api('/auth/me', { method: 'DELETE' });
      setToken(null);
      commit(initial);
      return true as const;
    });

  // ---------------- abonement
  const checkoutAbonement = (i: BuyInput) =>
    run(() => api<Tx>('/payment/checkout/abonement', { method: 'POST', body: { tier: i.tier, months: i.months, promo: i.promo, provider: providerId(i.provider), coins: i.coins }, idem: `ab:${i.tier}:${i.months}:${uid()}` }));
  const checkoutUpgrade = (tier: TierId, provider = 'Click') => run(() => api<Tx>('/payment/checkout/upgrade', { method: 'POST', body: { tier, provider: providerId(provider) } }));
  const authorize = (txId: string, code: string) => act(() => api<Tx>(`/payment/transactions/${txId}/authorize`, { method: 'POST', body: { code } }));
  const scheduleDowngrade = (tier: TierId) => act(async () => (await api('/payment/abonement/downgrade', { method: 'POST', body: { tier } }), true as const));
  const freeze = (days: number) => {
    const t = nowMs();
    const conflict = ref.current.bookings.find((b) => ['pending', 'confirmed', 'hold'].includes(b.status) && +new Date(b.start) < t + days * 24 * HOUR && +new Date(b.end) > t);
    if (conflict) return Promise.resolve(fail(`Muzlatish davrida bron bor (#${conflict.number}). Avval uni bekor qiling.`));
    return act(async () => (await api('/payment/abonement/freeze', { method: 'POST', body: { days } }), true as const));
  };
  const unfreeze = () => act(async () => (await api('/payment/abonement/unfreeze', { method: 'POST' }), true as const));
  const toggleAutoRenew = () => act(async () => (await api('/payment/abonement/auto-renew', { method: 'POST', body: { value: !ref.current.abonement?.autoRenew } }), true as const));
  const refundAbonement = () => act(async () => (await api<{ amount: number }>('/payment/abonement/refund', { method: 'POST' })).amount);
  const giftGuest = (phone9: string) => act(async () => (await api('/payment/abonement/guest', { method: 'POST', body: { phone: phone9 } }), true as const));

  // ---------------- bron
  const createBooking: Store['createBooking'] = (roomId, start, hours, payment) =>
    act(async () => {
      const b = await api<Booking>('/booking/bookings', { method: 'POST', body: { roomId, start: start.toISOString(), hours, payment }, idem: `bk:${roomId}:${start.toISOString()}:${payment}` });
      update((s) => ({ ...s, bookings: [b, ...s.bookings.filter((x) => x.id !== b.id)] }));
      return b;
    });
  const arrive = (bookingId: string, selfie: string) =>
    act(async () => {
      const b = await api<Booking>(`/booking/bookings/${bookingId}/arrive`, { method: 'POST', body: { selfie } });
      update((s) => ({ ...s, bookings: s.bookings.map((x) => (x.id === b.id ? { ...x, ...b } : x)) }));
      return b;
    });
  const checkoutBooking = (bookingId: string, provider: string) => run(() => api<Tx>('/payment/checkout/booking', { method: 'POST', body: { bookingId, provider: providerId(provider) } }));
  const cancelBooking = (id: string) =>
    act(async () => {
      const b = await api<Booking>(`/booking/bookings/${id}/cancel`, { method: 'POST' });
      update((s) => ({ ...s, bookings: s.bookings.map((x) => (x.id === id ? { ...x, ...b } : x)) }));
      return { credits: b.refundCredits ?? 0, amount: b.refundAmount ?? 0 };
    });
  const fetchQr = async (id: string) => {
    try {
      return (await api<{ token: string }>(`/booking/bookings/${id}/qr`)).token;
    } catch {
      return null;
    }
  };
  const loadOccupancy = async (venueId: string, from: Date, to: Date): Promise<Occupancy> => {
    const q = `from=${from.toISOString()}&to=${to.toISOString()}`;
    const [busy, blocks] = await Promise.all([
      api<{ roomId: string; start: string; end: string }[]>(`/booking/availability?venueId=${venueId}&${q}`).catch(() => []),
      api<PartnerBlock[]>(`/venue/venues/${venueId}/blocks?from=${from.toISOString()}`).catch(() => []),
    ]);
    const mine = new Set(ref.current.bookings.map((b) => `${b.roomId}|${b.start}`));
    return { bookings: ref.current.bookings, blocks, busy: busy.filter((b) => !mine.has(`${b.roomId}|${b.start}`)) };
  };

  const submitReview: Store['submitReview'] = (bookingId, r) =>
    update((s) => {
      const b = s.bookings.find((x) => x.id === bookingId);
      if (!b) return s;
      const rev: Review = { id: uid(), venueId: b.venueId, author: s.user?.name ?? 'Siz', stars: r.stars, text: r.text, quality: r.quality, clean: r.clean, internet: r.internet, at: now().toISOString(), mine: true, status: 'moderation' };
      return { ...s, myReviews: [rev, ...s.myReviews], bookings: s.bookings.map((x) => (x.id === bookingId ? { ...x, reviewed: true } : x)) };
    });

  // ---------------- lokal
  const toggle = (arr: string[], x: string) => (arr.includes(x) ? arr.filter((y) => y !== x) : [...arr, x]);
  const toggleFavorite = (v: string) => update((s) => ({ ...s, favorites: toggle(s.favorites, v) }));
  const toggleWaitlist = (v: string) => update((s) => ({ ...s, waitlist: toggle(s.waitlist, v) }));
  const markAllRead = () => update((s) => ({ ...s, readIds: Array.from(new Set([...s.readIds, ...s.notices.map((n) => n.id)])).slice(-300), notices: s.notices.map((n) => ({ ...n, read: true })) }));
  const setSettings = (p: Partial<Settings>) => update((s) => ({ ...s, settings: { ...s.settings, ...p } }));
  // Karta serverda (payment-servis) saqlanadi — admin mijozning ulangan kartalarini ko'radi. Faqat niqob, raqam emas.
  const saveCard = (c: SavedCard) => {
    update((s) => (s.cards.some((x) => x.mask === c.mask) ? s : { ...s, cards: [c, ...s.cards] }));
    api<SavedCard>('/payment/cards', { method: 'POST', body: { mask: c.mask, brand: c.brand, exp: c.exp } })
      .then((srv) => update((s) => ({ ...s, cards: s.cards.map((x) => (x.mask === srv.mask ? { ...x, id: srv.id } : x)) })))
      .catch(() => {});
  };
  const removeCard = (id: string) => {
    update((s) => ({ ...s, cards: s.cards.filter((c) => c.id !== id) }));
    if (id.startsWith('card_')) api(`/payment/cards/${id}`, { method: 'DELETE' }).catch(() => {});
  };

  const sendChat = (text: string) => {
    const s0 = ref.current;
    const ticket = s0.ticket ?? 2000 + Math.floor(Math.random() * 7000);
    commit({ ...s0, ticket, chat: [...s0.chat, { id: uid(), from: 'me', text, at: now().toISOString() }] });
    // JoySpace AI: foydalanuvchi holatini bilib, darhol javob beradi
    const st = ref.current;
    const r = assistantReply(text, { name: st.user?.name?.split(' ')[0], abonement: st.abonement, balance: lotBalance(st.lots), bookings: st.bookings });
    setTimeout(() => {
      update((s) => ({ ...s, chat: [...s.chat, { id: uid(), from: 'bot', text: r.text, at: now().toISOString(), actions: r.actions as ChatMsg['actions'] }] }));
    }, 1100 + Math.min(1400, r.text.length * 8));
    if (!r.escalate) return;
    setTimeout(() => {
      const reply = `Salom! Men operator Madina. Murojaat #T-${ticket} bo'yicha ishlayapman — bir necha daqiqada aniq javob beraman.`;
      update((s) => ({
        ...s,
        chat: [...s.chat, { id: uid(), from: 'operator', text: reply, at: now().toISOString() }],
        notices: [{ id: `l_${uid()}`, kind: 'support', title: 'Operator ulandi', body: reply.slice(0, 80), at: now().toISOString(), read: false }, ...s.notices],
      }));
    }, 6500);
  };

  const value: Store = {
    ...state,
    ready,
    online,
    balance,
    member: !!state.abonement && isActive(state.abonement) && !isFrozen(state.abonement),
    level,
    unread,
    occ,
    sync,
    requestOtp,
    verifyOtp,
    checkPhone,
    partnerLogin,
    passwordLogin,
    resetPassword,
    setPassword,
    adminLogin,
    becomePartner,
    completeProfile,
    setNeed,
    updateProfile,
    logout,
    deleteAccount,
    checkoutAbonement,
    checkoutUpgrade,
    authorize,
    scheduleDowngrade,
    freeze,
    unfreeze,
    toggleAutoRenew,
    refundAbonement,
    giftGuest,
    createBooking,
    arrive,
    checkoutBooking,
    cancelBooking,
    fetchQr,
    loadOccupancy,
    submitReview,
    toggleFavorite,
    toggleWaitlist,
    markAllRead,
    sendChat,
    setSettings,
    saveCard,
    removeCard,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** Lokal eslatmalar (24 soat va 2 soat oldin) va "kirish kam" xabari — server ma'lumotiga tegmaydi */
function reminders(s: State): State {
  const t = nowMs();
  const reminded = { ...(s.flags.reminded ?? {}) };
  const add: Notice[] = [];
  for (const b of s.bookings) {
    if (b.status !== 'confirmed') continue;
    const st = +new Date(b.start);
    const where = `${venueById(b.venueId).name}, ${dayLabel(new Date(b.start))} ${hhmm(new Date(b.start))}`;
    if (!reminded[b.id] && st - t <= 24 * HOUR && st - t > 2 * HOUR) {
      reminded[b.id] = '24';
      add.push({ id: `l_${b.id}_24`, kind: 'booking', title: 'Ertaga bron', body: `#${b.number}: ${where}. QR kod ilovada.`, bookingId: b.id, at: new Date(t).toISOString(), read: false });
    } else if (reminded[b.id] !== '30' && st - t <= 30 * 60e3 && st > t) {
      reminded[b.id] = '30';
      add.push({ id: `l_${b.id}_30`, kind: 'booking', title: '⏰ 30 daqiqadan keyin bron', body: `#${b.number}: ${where}. Yetib kelgach "Keldim" ni bosing.`, bookingId: b.id, at: new Date(t).toISOString(), read: false });
    } else if (!reminded[b.id]?.match(/^(2|30)$/) && st - t <= 2 * HOUR && st - t > 30 * 60e3) {
      reminded[b.id] = '2';
      const m = Math.round((st - t) / 60e3);
      const left = m >= 60 ? `${Math.floor(m / 60)} soat${m % 60 ? ` ${m % 60} daqiqa` : ''}dan keyin` : `${m} daqiqadan keyin`;
      add.push({ id: `l_${b.id}_2`, kind: 'booking', title: `${left} bron`, body: `#${b.number}: ${where}. Kechiksangiz, 15 daqiqa kutamiz.`, bookingId: b.id, at: new Date(t).toISOString(), read: false });
    }
  }
  let flags = { ...s.flags, reminded };
  // Obuna tugashidan 3 kun oldin eslatma (avtomatik yechilmaydi)
  const ab = s.abonement;
  if (ab && isActive(ab, t) && +new Date(ab.end) - t <= 3 * 864e5 && s.flags.lowNotice !== ab.end) {
    flags = { ...flags, lowNotice: ab.end };
    add.push({ id: `l_end_${ab.end}`, kind: 'abonement', title: 'Obuna 3 kundan keyin tugaydi', body: 'Chegirmalar uzilmasligi uchun obunani yangilang.', at: new Date(t).toISOString(), read: false });
  }
  return add.length ? { ...s, flags, notices: [...add, ...s.notices] } : { ...s, flags };
}

export function useApp() {
  const s = useContext(Ctx);
  if (!s) throw new Error('AppProvider yo\'q');
  return s;
}

export const allVenues = venues;
