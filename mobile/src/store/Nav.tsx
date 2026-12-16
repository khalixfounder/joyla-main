import React, { createContext, useContext, useEffect, useState } from 'react';
import { BackHandler } from 'react-native';
import { RoomType, VenueKind } from '../data/types';

export type Tab = 'home' | 'search' | 'bookings' | 'community' | 'abonement' | 'profile';

export type Route =
  | { name: 'tabs' }
  | { name: 'venue'; venueId: string }
  | { name: 'reviews'; venueId: string }
  | { name: 'booking'; roomId: string; start?: string; hours?: number }
  | { name: 'payment'; bookingId: string }
  | { name: 'confirmed'; bookingId: string }
  | { name: 'booking-detail'; bookingId: string }
  | { name: 'review'; bookingId: string }
  | { name: 'buy'; tier?: string }
  | { name: 'freeze' }
  | { name: 'guest' }
  | { name: 'credits' }
  | { name: 'notifications' }
  | { name: 'chat' }
  | { name: 'help' }
  | { name: 'settings' }
  | { name: 'personal' }
  | { name: 'saved' }
  | { name: 'payments' }
  | { name: 'how' }
  | { name: 'arrive'; bookingId: string }
  | { name: 'chat-room'; chatId: string }
  | { name: 'user'; id: string }
  | { name: 'coins' }
  | { name: 'call'; chatId: string; video: boolean; title?: string }
  | { name: 'route'; venueId: string };

export interface SearchPreset {
  types?: RoomType[];
  onlyFree?: boolean;
  minCapacity?: number;
  favorites?: boolean;
  kinds?: VenueKind[];
  mapMode?: boolean;
  stamp?: number;
}

interface Nav {
  route: Route;
  tab: Tab;
  depth: number;
  push: (r: Route) => void;
  pop: () => void;
  replace: (r: Route) => void;
  reset: () => void;
  goTab: (t: Tab, preset?: SearchPreset) => void;
  preset: SearchPreset;
}

const Ctx = createContext<Nav | null>(null);

export function NavProvider({ children }: { children: React.ReactNode }) {
  const [stack, setStack] = useState<Route[]>([{ name: 'tabs' }]);
  const [tab, setTab] = useState<Tab>('home');
  const [preset, setPreset] = useState<SearchPreset>({});

  const push = (r: Route) => setStack((s) => [...s, r]);
  const pop = () => setStack((s) => (s.length > 1 ? s.slice(0, -1) : s));
  const replace = (r: Route) => setStack((s) => [...s.slice(0, -1), r]);
  const reset = () => setStack([{ name: 'tabs' }]);
  const goTab = (t: Tab, p?: SearchPreset) => {
    if (p) setPreset({ ...p, stamp: Date.now() });
    setTab(t);
    setStack([{ name: 'tabs' }]);
  };

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (stack.length > 1) {
        pop();
        return true;
      }
      if (tab !== 'home') {
        setTab('home');
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [stack.length, tab]);

  return (
    <Ctx.Provider value={{ route: stack[stack.length - 1], tab, depth: stack.length, push, pop, replace, reset, goTab, preset }}>
      {children}
    </Ctx.Provider>
  );
}

export function useNav() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useNav outside provider');
  return c;
}
