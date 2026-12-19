import Constants from 'expo-constants';

/** Dev rejimda telefon kompyuterdagi gateway'ga Expo host IP orqali ulanadi */
function baseUrl() {
  const env = process.env.EXPO_PUBLIC_API_URL;
  if (env) return env;
  const host = Constants.expoConfig?.hostUri?.split(':')[0] ?? 'localhost';
  return `http://${host}:8090/api`;
}
export const API = baseUrl();

let token: string | null = null;
export const setToken = (t: string | null) => (token = t);

export class ApiError extends Error {
  constructor(public status: number, message: string, public code?: string) {
    super(message);
  }
}

export async function api<T = any>(path: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  let r: Response;
  try {
    r = await fetch(API + path, {
      method: opts.method ?? 'GET',
      headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    });
  } catch {
    throw new ApiError(0, `Serverga ulanib bo'lmadi (${API})`);
  }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new ApiError(r.status, j.error ?? `Xato ${r.status}`, j.code);
  return j as T;
}

export const som = (n: number) => `${Math.round(n).toLocaleString('ru-RU').replace(/[\s  ,]/g, ' ')} so'm`;
export const compact = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)} mln` : n >= 1e3 ? `${Math.round(n / 1e3)} ming` : String(Math.round(n)));
export const hhmm = (iso: string | Date) => {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};
const M = ['yan', 'fev', 'mar', 'apr', 'may', 'iyun', 'iyul', 'avg', 'sen', 'okt', 'noy', 'dek'];
const W = ['Yak', 'Dush', 'Sesh', 'Chor', 'Pay', 'Jum', 'Shan'];
export const dayLabel = (d: Date) => `${W[d.getDay()]}, ${d.getDate()} ${M[d.getMonth()]}`;
export const dateShort = (iso: string) => {
  const d = new Date(iso);
  return `${d.getDate()} ${M[d.getMonth()]}, ${hhmm(d)}`;
};

export interface Room { id: string; name: string; type: string; capacity: number; price: number; active?: boolean }
export interface Venue {
  id: string; name: string; partner?: string; district: string; address: string; landmark?: string; hours: string; open24: boolean; autoConfirm: boolean; monthlyLimit: number; rooms: Room[]; color: string; status: string;
  commission: { credit: number; card: number }; discount?: number; photos?: string[]; bookFrom?: number; bookTo?: number; closedDays?: number[]; description?: string; phone?: string; kind?: string; lat: number; lng: number; features?: string[]; rating?: number; reviews?: number; seats?: number;
}
export const photoUri = (p: string) => (p.startsWith('http') ? p : API + p);
export interface Booking {
  id: string; number: number; clientName: string; venueId: string; roomId: string; roomName: string; roomType: string; start: string; end: string;
  status: 'hold' | 'pending' | 'confirmed' | 'checked_in' | 'completed' | 'no_show' | 'cancelled' | 'rejected' | 'expired';
  payment: 'credit' | 'card' | 'coins'; credits: number; amount: number; coins?: number; pendingUntil?: string; rejectReason?: string; arrivedAt?: string; face?: { status: string; method?: string };
}
export const payLabel = (b: Booking) => (b.payment === 'credit' ? `${b.credits} kirish` : b.payment === 'coins' ? `${b.coins} coin` : som(b.amount));
export interface Block { id: string; roomId: string; start: string; end: string; reason: string; late?: boolean }
export interface Application { company: string; venueName: string; kind: string; district: string; address: string; hours?: string; seats?: number; submittedAt: string }
export interface User { id: string; name: string; phone: string; role?: string; venueIds: string[]; status?: 'active' | 'draft' | 'pending' | 'rejected' | 'blocked'; application?: Application; reviewNote?: string; hasPassword?: boolean; mustChangePassword?: boolean }

export const statusInfo: Record<Booking['status'], { label: string; color: string }> = {
  hold: { label: "To'lov kutilmoqda", color: '#A15C00' },
  pending: { label: 'Tasdiq kutmoqda', color: '#A15C00' },
  confirmed: { label: 'Tasdiqlangan', color: '#7C2086' },
  checked_in: { label: 'Ichkarida', color: '#13804B' },
  completed: { label: 'Yakunlangan', color: '#6B6573' },
  no_show: { label: 'Kelmadi', color: '#C2342C' },
  cancelled: { label: 'Bekor qilingan', color: '#9A94A2' },
  rejected: { label: 'Rad etilgan', color: '#C2342C' },
  expired: { label: "Muddati o'tgan", color: '#6F6180' },
};

/** Boshqaruv paneli manzili (admin raqami bilan kirilganda shu yerga o'tiladi) */
export const ADMIN_URL = process.env.EXPO_PUBLIC_ADMIN_URL || (API.includes(':8090') ? API.replace(/:8090\/api$/, ':5173/') : API.replace(/\/api$/, '/admin/'));
