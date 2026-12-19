import Constants from 'expo-constants';
import { Platform } from 'react-native';

/** Dev rejimda telefon kompyuterdagi API gateway'ga Expo host IP orqali ulanadi */
function baseUrl() {
  const env = process.env.EXPO_PUBLIC_API_URL;
  if (env) return env;
  // Brauzerda (Expo web) — sahifa ochilgan kompyuterning o'zi
  if (Platform.OS === 'web' && typeof window !== 'undefined') return `http://${window.location.hostname}:8090/api`;
  const host = Constants.expoConfig?.hostUri?.split(':')[0] ?? 'localhost';
  return `http://${host}:8090/api`;
}
export const API = baseUrl();

let token: string | null = null;
export const setToken = (t: string | null) => (token = t);
export const getToken = () => token;

export class ApiError extends Error {
  constructor(public status: number, message: string, public code?: string) {
    super(message);
  }
}

export async function api<T = any>(path: string, opts: { method?: string; body?: unknown; idem?: string } = {}): Promise<T> {
  let r: Response;
  try {
    r = await fetch(API + path, {
      method: opts.method ?? 'GET',
      headers: {
        'content-type': 'application/json',
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        ...(opts.idem ? { 'idempotency-key': opts.idem } : {}),
      },
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    });
  } catch {
    throw new ApiError(0, 'Internet yoki server bilan aloqa yo\'q. Qayta urinib ko\'ring.');
  }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new ApiError(r.status, j.error ?? `Xato ${r.status}`, j.code);
  return j as T;
}

/** Provayder nomi → payment-servis ID'si */
export const providerId = (name: string) =>
  ({ Click: 'click', Payme: 'payme', Uzcard: 'uzcard', Humo: 'humo', 'Alif Nasiya': 'alif', 'Uzum Nasiya': 'uzum' })[name] ?? name.toLowerCase();

/** Boshqaruv paneli manzili (admin raqami bilan kirilganda shu yerga o'tiladi) */
export const ADMIN_URL = process.env.EXPO_PUBLIC_ADMIN_URL || (API.includes(':8090') ? API.replace(/:8090\/api$/, ':5173/') : API.replace(/\/api$/, '/admin/'));
/** Hamkor kabineti manzili (hamkor raqami bilan kirilganda shu yerga o'tiladi) */
export const PARTNER_URL = process.env.EXPO_PUBLIC_PARTNER_URL || (API.includes(':8090') ? API.replace(/:8090\/api$/, ':8082/') : API.replace(/\/api$/, '/partner/'));
