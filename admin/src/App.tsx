import { AnimatePresence, motion } from 'motion/react';
import type { LucideIcon } from 'lucide-react';
import { BarChart3, Building2, CalendarCheck2, Coins as CoinsIcon, CreditCard, Gem, LayoutDashboard, LogOut, MessageSquare, MessagesSquare, ScrollText, Search, ShieldCheck, UserRound, Wallet } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { LiveEvent } from './api';
import { API, api, session, useLive } from './api';
import { Analytics } from './pages/Analytics';
import { Audit } from './pages/Audit';
import { Bookings } from './pages/Bookings';
import { Clients } from './pages/Clients';
import { Coins } from './pages/Coins';
import { Community } from './pages/Community';
import { Dashboard } from './pages/Dashboard';
import { Finance, Payouts } from './pages/Finance';
import { Login } from './pages/Login';
import { Messages } from './pages/Messages';
import { Plans } from './pages/Plans';
import { Profile } from './pages/Profile';
import { UsersPage } from './pages/Users';
import { Venues } from './pages/Venues';
import { ToastProvider, useToast } from './ui';

type PageId = 'profile' | 'dashboard' | 'analytics' | 'clients' | 'finance' | 'payouts' | 'venues' | 'bookings' | 'users' | 'plans' | 'messages' | 'audit' | 'community' | 'coins';
const nav: { group?: string; items: { id: PageId; label: string; icon: LucideIcon }[] }[] = [
  { items: [{ id: 'dashboard', label: 'Umumiy holat', icon: LayoutDashboard }, { id: 'analytics', label: 'Analitika', icon: BarChart3 }, { id: 'clients', label: 'Mijozlar', icon: UserRound }, { id: 'bookings', label: 'Bronlar', icon: CalendarCheck2 }, { id: 'messages', label: 'Xabarlar', icon: MessageSquare }] },
  { group: 'Pul', items: [{ id: 'finance', label: 'To\'lovlar', icon: Wallet }, { id: 'payouts', label: 'Hamkorlarga to\'lov', icon: CreditCard }, { id: 'plans', label: 'Tariflar va promo', icon: Gem }, { id: 'coins', label: 'Coinlar', icon: CoinsIcon }] },
  { group: 'Tarmoq', items: [{ id: 'venues', label: 'Joylar va chegirmalar', icon: Building2 }, { id: 'users', label: 'Hamkorlar va arizalar', icon: ShieldCheck }] },
  { group: 'Hamjamiyat', items: [{ id: 'community', label: 'Guruhlar va lenta', icon: MessagesSquare }] },
  { group: 'Nazorat', items: [{ id: 'audit', label: 'Audit jurnali', icon: ScrollText }] },
];
const pages = new Set<string>([...nav.flatMap((g) => g.items.map((i) => i.id)), 'profile']);

// Brauzerlarda uz-UZ sana formati to'liq emas — qo'lda
const UZ_DAYS = ['Yakshanba', 'Dushanba', 'Seshanba', 'Chorshanba', 'Payshanba', 'Juma', 'Shanba'];
const UZ_MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];
const uzDate = (d: Date) => `${UZ_DAYS[d.getDay()]}, ${d.getDate()}-${UZ_MONTHS[d.getMonth()]}`;

interface Me { name: string; phone: string; adminRole?: string }

function Shell({ onLogout }: { onLogout: () => void }) {
  const initial = location.hash.slice(1) as PageId;
  const [page, setPage] = useState<PageId>(pages.has(initial) ? initial : 'dashboard');
  const [me, setMe] = useState<Me | null>(null);
  const [avatar, setAvatar] = useState<string | undefined>();
  const [feed, setFeed] = useState<LiveEvent[]>([]);
  const [q, setQ] = useState('');
  const [search, setSearch] = useState('');
  const [newClients, setNewClients] = useState(0);
  const toast = useToast();
  const online = useLive((e) => {
    setFeed((f) => [e, ...f].slice(0, 40));
    if (/yangi mijoz/i.test(e.title)) setNewClients((n) => n + 1);
    toast(e.title + (e.body ? ` — ${e.body}` : ''), e.severity === 'warn' ? 'bad' : 'info');
  });
  useEffect(() => {
    api<Me>('/auth/me').then(setMe).catch(() => {});
  }, []);
  // profil sahifasida rasm almashtirilsa, chapdagi avatar ham yangilanadi
  useEffect(() => {
    api<{ avatar?: string }>('/social/me').then((p) => setAvatar(p.avatar ? API + p.avatar : undefined)).catch(() => {});
  }, [page]);
  useEffect(() => {
    location.hash = page;
    document.querySelector('main')?.scrollTo(0, 0);
    if (page === 'clients') setNewClients(0);
  }, [page]);

  const go = (p: string) => setPage(p as PageId);
  const views: Record<PageId, React.ReactNode> = {
    dashboard: <Dashboard feed={feed} go={go} />,
    analytics: <Analytics go={go} />,
    clients: <Clients isOwner={me?.adminRole === 'owner'} query={search} feed={feed} />,
    finance: <Finance />,
    payouts: <Payouts />,
    venues: <Venues isOwner={me?.adminRole === 'owner'} />,
    bookings: <Bookings />,
    users: <UsersPage isOwner={me?.adminRole === 'owner'} />,
    plans: <Plans />,
    messages: <Messages />,
    audit: <Audit />,
    community: <Community />,
    coins: <Coins />,
    profile: <Profile />,
  };

  return (
    <div className="shell">
      <aside style={{ borderRight: '1px solid var(--line)', background: 'var(--surface)', display: 'flex', flexDirection: 'column', minHeight: 0 }}>
        <div className="side-brand" style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '14px 16px', borderBottom: '1px solid var(--line)' }}>
          <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="JoySpace" width={32} height={32} style={{ borderRadius: 9, flexShrink: 0 }} />
          <div className="side-text" style={{ lineHeight: 1.2 }}>
            <div style={{ fontWeight: 600, fontSize: 14.5 }}>JoySpace</div>
            <div className="muted" style={{ fontSize: 12 }}>Boshqaruv paneli</div>
          </div>
        </div>
        <nav style={{ flex: 1, overflowY: 'auto', padding: 10, display: 'grid', gap: 14, alignContent: 'start' }} aria-label="Bo'limlar">
          {nav.map((g, gi) => (
            <div key={gi} style={{ display: 'grid', gap: 1 }}>
              {g.group && <div className="dim nav-group" style={{ fontSize: 12, fontWeight: 500, padding: '4px 10px' }}>{g.group}</div>}
              {g.items.map((it) => (
                <button key={it.id} className="nav-item" title={it.label} aria-current={page === it.id ? 'page' : undefined} onClick={() => setPage(it.id)}>
                  <it.icon size={16} strokeWidth={1.8} />
                  <span>{it.label}</span>
                  {it.id === 'clients' && newClients > 0 && <span className="count" style={{ color: 'var(--plum)' }}>+{newClients}</span>}
                </button>
              ))}
            </div>
          ))}
        </nav>
        <div className="side-foot" style={{ borderTop: '1px solid var(--line)', padding: 12, display: 'flex', alignItems: 'center', gap: 10 }}>
          <button onClick={() => setPage('profile')} title="Profil" aria-label="Profil" className="avatar" style={{ width: 32, height: 32, borderRadius: 16, flexShrink: 0, background: 'var(--plum-soft)', color: 'var(--plum)', display: 'grid', placeItems: 'center', fontWeight: 600, fontSize: 13, overflow: 'hidden', outline: page === 'profile' ? '2px solid var(--plum)' : 'none', outlineOffset: 2 }}>{avatar ? <img src={avatar} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : me?.name?.[0] ?? 'A'}</button>
          <div className="side-text" onClick={() => setPage('profile')} style={{ flex: 1, minWidth: 0, lineHeight: 1.25, cursor: 'pointer' }}>
            <div style={{ fontSize: 13, fontWeight: 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{me?.name ?? '…'}</div>
            <div className="muted" style={{ fontSize: 12 }}>{me?.adminRole === 'finance' ? 'Moliya' : 'Bosh administrator'}</div>
          </div>
          <button title="Chiqish" aria-label="Chiqish" onClick={onLogout} className="icon-btn"><LogOut size={15} /></button>
        </div>
      </aside>

      <main style={{ overflowY: 'auto', overflowX: 'hidden', minWidth: 0 }}>
        <header className="topbar">
          <form onSubmit={(e) => { e.preventDefault(); setSearch(q.trim()); setPage('clients'); }}>
            <Search size={15} className="dim" style={{ position: 'absolute', left: 11, top: 11 }} />
            <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Mijoz: ism yoki telefon" aria-label="Mijozni qidirish" style={{ paddingLeft: 32, height: 36 }} />
          </form>
          <span style={{ marginLeft: 'auto', display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 13 }} className="muted meta" title={online ? 'Jonli ma\'lumot' : 'Ulanish uzildi'}>
            <span className="pulse-dot" style={{ background: online ? 'var(--ok)' : 'var(--bad)' }} />
            <span className="live-text">{online ? 'Jonli' : 'Ulanish uzildi'}</span>
          </span>
          <span className="muted meta date" style={{ fontSize: 13 }}>{uzDate(new Date())}</span>
        </header>
        <div className="content">
          <AnimatePresence mode="wait">
            <motion.div key={page}>{views[page]}</motion.div>
          </AnimatePresence>
        </div>
      </main>
    </div>
  );
}

export default function App() {
  const [authed, setAuthed] = useState(!!session.token);
  useEffect(() => {
    const h = () => setAuthed(false);
    window.addEventListener('joyla:logout', h);
    return () => window.removeEventListener('joyla:logout', h);
  }, []);
  return (
    <ToastProvider>
      {authed ? <Shell onLogout={() => { session.set(null); setAuthed(false); }} /> : <Login onDone={() => setAuthed(true)} />}
    </ToastProvider>
  );
}
