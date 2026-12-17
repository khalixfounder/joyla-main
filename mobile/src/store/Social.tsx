import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { api, getToken } from '../api';
import { useApp } from './AppStore';

// Hamjamiyat holati: social-servis (profil, chatlar) + payment-servisdagi coin balansi.
export interface Level { name: string; index: number; next: number | null; from: number }
export interface Brief { userId: string; username: string; name: string; avatar?: string; stars: number; level: Level; verified?: boolean; staff?: 'partner' | 'admin' }
export interface Profile extends Brief {
  bio: string; interests: string[]; followers: number; following: number; isFollowing: boolean; followsYou: boolean; posts: number; usernameSet: boolean; rank: number; createdAt: string;
}
export interface Me extends Profile { coins: number; dailyClaimed: boolean }
export interface CallInfo { id: string; startedBy: Brief; startedAt: string; video: boolean; participants: number; people?: { userId: string; name: string; avatar?: string }[] }
export interface Chat {
  id: string; type: 'group' | 'direct'; name: string; emoji?: string; color?: string; description?: string; interest?: string; official: boolean; peer: Brief | null;
  members: number; joined: boolean; isAdmin: boolean; lastAt?: string; lastText?: string; unread: number; call: CallInfo | null; activeGame: boolean;
}
export interface Msg {
  id: string; chatId: string; userId: string; text: string; image?: string; kind: 'text' | 'system' | 'call' | 'game'; reactions: Record<string, string[]>;
  replyTo?: { id: string; text: string; name: string }; at: string; deleted?: boolean; user: Brief | null; gameId?: string; call?: { id: string; video: boolean }; editedAt?: string;
  story?: { id: string; image?: string; text: string; bg: string };
}
export interface Game { id: string; chatId: string; question: string; options: string[]; reward: number; endsAt: string; answered: number | null; correct: number | null; players: number; winners: Brief[]; over: boolean }
export interface Post { id: string; text: string; image?: string; at: string; user: Brief; likes: number; liked: boolean; comments: { id: string; userId: string; text: string; at: string; user: Brief }[]; mine: boolean }

interface Social {
  me: Me | null;
  chats: Chat[];
  unread: number;
  interests: string[];
  refreshMe: () => Promise<void>;
  refreshChats: () => Promise<void>;
  setMe: (m: Me) => void;
}
const Ctx = createContext<Social | null>(null);

export function SocialProvider({ children }: { children: React.ReactNode }) {
  const { token, sync } = useApp();
  const [me, setMeState] = useState<Me | null>(null);
  const [chats, setChats] = useState<Chat[]>([]);
  const [interests, setInterests] = useState<string[]>([]);
  const alive = useRef(true);

  const refreshMe = async () => {
    if (!getToken()) return;
    try {
      const m = await api<Me>('/social/me');
      if (alive.current) setMeState(m);
    } catch {}
  };
  const refreshChats = async () => {
    if (!getToken()) return;
    try {
      const c = await api<Chat[]>('/social/chats');
      if (alive.current) setChats(c);
    } catch {}
  };

  useEffect(() => {
    alive.current = true;
    if (!token) {
      setMeState(null);
      setChats([]);
      return;
    }
    refreshMe();
    refreshChats();
    api<string[]>('/social/interests').then(setInterests).catch(() => {});
    const iv = setInterval(() => {
      if (AppState.currentState === 'active') refreshChats();
    }, 4000);
    const iv2 = setInterval(refreshMe, 30000);
    return () => {
      alive.current = false;
      clearInterval(iv);
      clearInterval(iv2);
    };
  }, [token]);

  const setMe = (m: Me) => {
    setMeState(m);
    sync();
  };

  return <Ctx.Provider value={{ me, chats, unread: chats.reduce((s, c) => s + c.unread, 0), interests, refreshMe, refreshChats, setMe }}>{children}</Ctx.Provider>;
}

export function useSocial() {
  const s = useContext(Ctx);
  if (!s) throw new Error('SocialProvider yo\'q');
  return s;
}
