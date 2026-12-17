import { useCallback, useEffect, useRef, useState } from 'react';

export const API = (import.meta.env.VITE_API as string | undefined) ?? 'http://localhost:8090/api';
const KEY = 'joyla.admin.token';

// Mijoz/hamkor ilovasidan admin raqami bilan kirilganda token #t= orqali uzatiladi
if (typeof window !== 'undefined' && window.location.hash.startsWith('#t=')) {
  localStorage.setItem('joyla.admin.token', decodeURIComponent(window.location.hash.slice(3)));
  history.replaceState(null, '', window.location.pathname + window.location.search);
}
export const session = {
  get token() {
    return localStorage.getItem(KEY);
  },
  set(t: string | null) {
    if (t) localStorage.setItem(KEY, t);
    else localStorage.removeItem(KEY);
  },
};

export class ApiError extends Error {
  status: number;
  code?: string;
  constructor(status: number, message: string, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export async function api<T = unknown>(path: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  let r: Response;
  try {
    r = await fetch(API + path, {
      method: opts.method ?? 'GET',
      headers: { 'content-type': 'application/json', ...(session.token ? { authorization: `Bearer ${session.token}` } : {}) },
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    });
  } catch {
    throw new ApiError(0, 'Serverga ulanib bo\'lmadi. Gateway ishlayaptimi?');
  }
  const j = await r.json().catch(() => ({}));
  if (r.status === 401) {
    session.set(null);
    window.dispatchEvent(new Event('joyla:logout'));
  }
  if (!r.ok) throw new ApiError(r.status, j.error ?? `Xato ${r.status}`, j.code);
  return j as T;
}

/** Ma'lumot yuklash + ixtiyoriy avtomatik yangilash */
export function useApi<T>(path: string | null, refreshMs = 0) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const alive = useRef(true);
  const load = useCallback(async () => {
    if (!path) return;
    try {
      const d = await api<T>(path);
      if (alive.current) {
        setData(d);
        setError(null);
      }
    } catch (e) {
      if (alive.current) setError((e as Error).message);
    } finally {
      if (alive.current) setLoading(false);
    }
  }, [path]);
  useEffect(() => {
    alive.current = true;
    setLoading(true);
    load();
    const t = refreshMs ? setInterval(load, refreshMs) : undefined;
    return () => {
      alive.current = false;
      if (t) clearInterval(t);
    };
  }, [load, refreshMs]);
  return { data, error, loading, reload: load };
}

export interface LiveEvent {
  id: string;
  type: string;
  source: string;
  title: string;
  body?: string;
  severity?: 'info' | 'warn';
  venueId?: string;
  amount?: number;
  at: string;
}

/** Jonli hodisalar oqimi (notify-servis SSE) */
export function useLive(onEvent: (e: LiveEvent) => void) {
  const [online, setOnline] = useState(false);
  const cb = useRef(onEvent);
  cb.current = onEvent;
  useEffect(() => {
    if (!session.token) return;
    const es = new EventSource(`${API}/notify/stream?token=${encodeURIComponent(session.token)}`);
    es.addEventListener('hello', () => setOnline(true));
    es.addEventListener('event', (m) => cb.current(JSON.parse((m as MessageEvent).data)));
    es.onerror = () => setOnline(false);
    return () => es.close();
  }, []);
  return online;
}

export const som = (n: number) => `${Math.round(n).toLocaleString('ru-RU').replace(/ /g, ' ')} so'm`;
export const compact = (n: number) => (n >= 1e9 ? `${(n / 1e9).toFixed(1)} mlrd` : n >= 1e6 ? `${(n / 1e6).toFixed(1)} mln` : n >= 1e3 ? `${Math.round(n / 1e3)} ming` : String(Math.round(n)));
export const ago = (iso: string) => {
  const s = (Date.now() - +new Date(iso)) / 1000;
  if (s < 60) return 'hozir';
  if (s < 3600) return `${Math.floor(s / 60)} daq oldin`;
  if (s < 86400) return `${Math.floor(s / 3600)} soat oldin`;
  return new Date(iso).toLocaleDateString('ru-RU');
};
export const dt = (iso: string) => new Date(iso).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
