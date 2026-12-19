import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useContext, useEffect, useState } from 'react';
import { User, Venue, api, setToken } from './api';

interface Session {
  ready: boolean;
  loaded: boolean;
  refresh: () => Promise<void>;
  user: User | null;
  venues: Venue[];
  venue: Venue | null;
  setVenue: (id: string) => void;
  signIn: (token: string, user: User) => Promise<void>;
  signOut: () => void;
  reloadVenues: () => Promise<void>;
}
const Ctx = createContext<Session | null>(null);
const KEY = 'joyla.partner.session';

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [venues, setVenues] = useState<Venue[]>([]);
  const [venueId, setVenueId] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);

  const reloadVenues = async () => {
    const v = await api<Venue[]>('/venue/partner/venues').finally(() => setLoaded(true));
    setVenues(v);
    setVenueId((cur) => (cur && v.some((x) => x.id === cur) ? cur : v[0]?.id ?? null));
  };

  useEffect(() => {
    (async () => {
      try {
        // Mijoz ilovasidan hamkor raqami va paroli bilan kirilganda token #t= orqali keladi
        if (typeof window !== 'undefined' && window.location?.hash?.startsWith('#t=')) {
          const t = decodeURIComponent(window.location.hash.slice(3));
          window.history?.replaceState?.(null, '', window.location.pathname + window.location.search);
          setToken(t);
          const r = await api<{ token: string; user: User }>('/auth/refresh', { method: 'POST' }).catch(() => null);
          if (r?.user.role === 'partner') await AsyncStorage.setItem(KEY, JSON.stringify({ token: r.token, user: r.user }));
          setToken(null);
        }
        const raw = await AsyncStorage.getItem(KEY);
        if (raw) {
          const s = JSON.parse(raw);
          setToken(s.token);
          setUser(s.user);
          setVenueId(s.venueId ?? null);
          // Joriy holat bilan yangi token: admin filial biriktirgan/olgan bo'lsa darhol kuchga kiradi
          try {
            const r = await api<{ token: string; user: User }>('/auth/refresh', { method: 'POST' });
            setToken(r.token);
            setUser(r.user);
            await AsyncStorage.setItem(KEY, JSON.stringify({ ...s, token: r.token, user: r.user }));
          } catch {}
          await reloadVenues().catch(() => {});
        }
      } finally {
        setReady(true);
      }
    })();
  }, []);

  const persist = (patch: Record<string, unknown>) => AsyncStorage.getItem(KEY).then((raw) => AsyncStorage.setItem(KEY, JSON.stringify({ ...(raw ? JSON.parse(raw) : {}), ...patch })));

  const value: Session = {
    ready,
    loaded,
    user,
    refresh: async () => {
      const r = await api<{ token: string; user: User }>('/auth/refresh', { method: 'POST' });
      setToken(r.token);
      setUser(r.user);
      await persist({ token: r.token, user: r.user });
      await reloadVenues().catch(() => {});
    },
    venues,
    venue: venues.find((v) => v.id === venueId) ?? null,
    setVenue: (id) => {
      setVenueId(id);
      persist({ venueId: id });
    },
    signIn: async (token, u) => {
      setToken(token);
      setUser(u);
      await AsyncStorage.setItem(KEY, JSON.stringify({ token, user: u }));
      await reloadVenues();
    },
    signOut: () => {
      setToken(null);
      setUser(null);
      setVenues([]);
      setLoaded(false);
      AsyncStorage.removeItem(KEY);
    },
    reloadVenues,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSession() {
  const s = useContext(Ctx);
  if (!s) throw new Error('SessionProvider yo\'q');
  return s;
}

/** Ma'lumotni yuklash va avtomatik yangilash */
export function useLoad<T>(path: string | null, refreshMs = 0) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const load = async (manual = false) => {
    if (!path) return;
    if (manual) setRefreshing(true);
    try {
      setData(await api<T>(path));
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setRefreshing(false);
    }
  };
  useEffect(() => {
    setData(null);
    load();
    if (!refreshMs) return;
    const t = setInterval(load, refreshMs);
    return () => clearInterval(t);
  }, [path]);
  return { data, error, refreshing, reload: load };
}
