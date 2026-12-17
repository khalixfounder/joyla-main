import { Download, FileSpreadsheet, Search, XCircle } from 'lucide-react';
import { downloadCsv, downloadXlsx, type Col } from '../xlsx';
import { useMemo, useState } from 'react';
import { api, dt, som, useApi } from '../api';
import { Badge, Button, Drawer, Empty, Facts, Glass, Page, PageHeader, Segmented, Skeleton, bookingTone, useToast } from '../ui';

interface Booking {
  id: string; number: number; userId: string; clientName: string; clientPhone?: string; venueId: string; venueName: string; roomName: string; roomType?: string;
  start: string; end: string; hours?: number; status: string; payment: string; credits: number; amount: number; discount?: number; fullCredits?: number; fullAmount?: number; member?: boolean; coins?: number; createdAt: string;
  checkedInAt?: string; cancelledBy?: string; refundCredits?: number; refundAmount?: number;
}
interface User { id: string; name: string; phone: string }
interface Venue { id: string; name: string }
type Range = 'today' | 'tomorrow' | 'week' | 'all';

const DAY = 864e5;
const hm = (iso: string) => new Date(iso).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
const dm = (iso: string) => new Date(iso).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' });
const ACTIVE = ['hold', 'pending', 'confirmed'];
const DEAD = ['cancelled', 'rejected', 'expired'];

export function Bookings() {
  const list = useApi<Booking[]>('/booking/admin/bookings', 10000);
  const users = useApi<User[]>('/auth/admin/users?role=client', 30000);
  const venues = useApi<Venue[]>('/venue/admin/venues');
  const [range, setRange] = useState<Range>('all');
  const [status, setStatus] = useState('');
  const [venue, setVenue] = useState('');
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<Booking | null>(null);

  const who = useMemo(() => new Map((users.data ?? []).map((u) => [u.id, u])), [users.data]);
  const name = (b: Booking) => who.get(b.userId)?.name ?? b.clientName;
  const phone = (b: Booking) => who.get(b.userId)?.phone ?? b.clientPhone ?? '';

  const now = new Date();
  const t0 = +new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const within = (b: Booking, r: Range) => {
    const s = +new Date(b.start);
    if (r === 'today') return s >= t0 && s < t0 + DAY;
    if (r === 'tomorrow') return s >= t0 + DAY && s < t0 + 2 * DAY;
    if (r === 'week') return s >= t0 && s < t0 + 7 * DAY;
    return true;
  };
  const count = (r: Range) => (list.data ?? []).filter((b) => within(b, r)).length;
  const needle = q.trim().toLowerCase();
  const rows = (list.data ?? []).filter((b) =>
    within(b, range) && (!status || b.status === status) && (!venue || b.venueId === venue) &&
    (!needle || `#${b.number} ${name(b)} ${phone(b)} ${b.venueName}`.toLowerCase().includes(needle)));
  // Kun bo'yicha ko'rinishda — vaqt tartibida (kim qachon keladi), "hammasi"da — eng yangisi tepada
  const sorted = range === 'all' ? rows : rows.slice().sort((a, b) => +new Date(a.start) - +new Date(b.start));
  const members = rows.filter((b) => b.member && !DEAD.includes(b.status)).length;
  const money = rows.filter((b) => b.payment === 'card' && !DEAD.includes(b.status)).reduce((s, b) => s + b.amount, 0);

  const RANGE: Record<Range, string> = { today: 'Bugun', tomorrow: 'Ertaga', week: '7 kun', all: 'Barcha davr' };
  const cols: Col<Booking>[] = [
    { title: '№', value: (b) => String(b.number), width: 8 },
    { title: 'Mijoz', value: name },
    { title: 'Telefon', value: phone, width: 17 },
    { title: 'Joy', value: (b) => b.venueName },
    { title: 'Xona', value: (b) => b.roomName },
    { title: 'Boshlanish', value: (b) => b.start, type: 'datetime' },
    { title: 'Tugash', value: (b) => b.end, type: 'datetime' },
    { title: "To'lov", value: (b) => (b.payment === 'coins' ? 'Coin' : 'Karta'), width: 10 },
    { title: "Kirish narxi (so'm)", value: (b) => (b.payment === 'card' ? b.fullAmount ?? b.amount : null), type: 'money', sum: true },
    { title: 'Chegirma', value: (b) => b.discount || null, type: 'pct' },
    { title: "To'langan (so'm)", value: (b) => (b.payment === 'card' ? b.amount : null), type: 'money', sum: true },
    { title: 'Obunachi', value: (b) => (b.member ? 'Ha' : ''), type: 'status', tone: (b) => (b.member ? 'plum' : 'dim'), width: 11 },
    { title: 'Holat', value: (b) => bookingTone[b.status]?.[0] ?? b.status, type: 'status', tone: (b) => bookingTone[b.status]?.[1] },
  ];
  const file = `joyspace-bronlar-${new Date().toISOString().slice(0, 10)}`;
  const venueName = venue ? venues.data?.find((v) => v.id === venue)?.name : undefined;
  const exportXlsx = () => {
    const live = rows.filter((b) => !DEAD.includes(b.status));
    const paid = live.filter((b) => b.payment === 'card');
    const saved = paid.reduce((s, b) => s + Math.max(0, (b.fullAmount ?? b.amount) - b.amount), 0);
    downloadXlsx(file, [{ name: 'Bronlar', title: 'JoySpace — Bronlar hisoboti', subtitle: [RANGE[range], venueName ?? 'Barcha joylar'].join('  ·  '), cols, rows: sorted }], {
      title: 'Bronlar — xulosa',
      items: [
        ['Davr', RANGE[range]],
        ['Joy', venueName ?? 'Barcha joylar'],
        ['Jami bronlar', rows.length, 'int'],
        ['Faol / bajarilgan bronlar', live.length, 'int'],
        ['Bekor / rad / muddati o\'tgan', rows.length - live.length, 'int'],
        ['Obunachilar bronlari', members, 'int'],
        ['Obunachilar ulushi', live.length ? Math.round((members / live.length) * 100) : 0, 'pct'],
        ["Karta orqali tushum (so'm)", money, 'money'],
        ["O'rtacha chek (so'm)", paid.length ? Math.round(money / paid.length) : 0, 'money'],
        ["Mijozlar tejagani (so'm)", saved, 'money'],
      ],
    });
  };

  return (
    <Page>
      <PageHeader
        title="Bronlar"
        sub={list.data ? `${rows.length} ta bron · ${members} tasi obunachi · ${som(money)} karta orqali` : 'Yuklanmoqda…'}
        right={<>
          <Button icon={FileSpreadsheet} onClick={exportXlsx} disabled={!rows.length}>Excel yuklab olish</Button>
          <Button kind="ghost" icon={Download} onClick={() => downloadCsv(file, cols, sorted)} disabled={!rows.length}>CSV</Button>
        </>}
      />
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        <Segmented<Range> value={range} onChange={setRange} items={[
          ['today', <>Bugun <span className="dim">{count('today')}</span></>],
          ['tomorrow', <>Ertaga <span className="dim">{count('tomorrow')}</span></>],
          ['week', <>7 kun <span className="dim">{count('week')}</span></>],
          ['all', <>Hammasi <span className="dim">{count('all')}</span></>],
        ]} />
        <select className="input" value={venue} onChange={(e) => setVenue(e.target.value)} style={{ width: 220 }} aria-label="Joy">
          <option value="">Barcha joylar</option>
          {(venues.data ?? []).map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
        </select>
        <select className="input" value={status} onChange={(e) => setStatus(e.target.value)} style={{ width: 190 }} aria-label="Holat">
          <option value="">Barcha holatlar</option>
          {Object.entries(bookingTone).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}
        </select>
        <div style={{ position: 'relative', marginLeft: 'auto', width: 260 }}>
          <Search size={15} className="dim" style={{ position: 'absolute', left: 11, top: 11 }} />
          <input className="input" placeholder="Raqam, mijoz yoki telefon" value={q} onChange={(e) => setQ(e.target.value)} style={{ paddingLeft: 32 }} aria-label="Qidirish" />
        </div>
      </div>
      <Glass pad={0} style={{ overflow: 'hidden' }}>
        <table className="t">
          <thead><tr><th>Raqam</th><th>Mijoz</th><th>Joy va xona</th><th>Sana</th><th>Vaqt</th><th className="r">Narx</th><th>Holat</th></tr></thead>
          <tbody>
            {sorted.map((b) => (
              <tr key={b.id} className="clickable" onClick={() => setOpen(b)}>
                <td className="num muted">#{b.number}</td>
                <td><div style={{ fontWeight: 500 }}>{name(b)}</div><div className="muted num" style={{ fontSize: 12.5 }}>{phone(b)}</div></td>
                <td><div>{b.venueName}</div><div className="muted" style={{ fontSize: 12.5 }}>{b.roomName}</div></td>
                <td className="num">{dm(b.start)}</td>
                <td className="num">{hm(b.start)}–{hm(b.end)}</td>
                <td className="r num">{b.payment === 'credit' ? `${b.credits} kirish` : b.payment === 'coins' ? `${b.coins ?? 0} coin` : som(b.amount)}{b.discount ? <div className="muted" style={{ fontSize: 12 }}>obuna −{b.discount}%</div> : null}</td>
                <td><Badge tone={bookingTone[b.status]?.[1]} dot>{bookingTone[b.status]?.[0] ?? b.status}</Badge></td>
              </tr>
            ))}
          </tbody>
        </table>
        {!list.data && <div style={{ padding: 20 }}><Skeleton h={240} /></div>}
        {list.data && !rows.length && <Empty text={range === 'today' ? 'Bugun uchun bron yo\'q' : 'Bu filtrda bron yo\'q'} />}
      </Glass>
      <BookingDrawer b={open} name={open ? name(open) : ''} phone={open ? phone(open) : ''} onClose={() => setOpen(null)} onChanged={() => { list.reload(); setOpen(null); }} />
    </Page>
  );
}

function BookingDrawer({ b, name, phone, onClose, onChanged }: { b: Booking | null; name: string; phone: string; onClose: () => void; onChanged: () => void }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const cancel = async () => {
    if (!b || !confirm(`#${b.number} bekor qilinsinmi? Mijozga to'liq qaytariladi.`)) return;
    setBusy(true);
    try {
      await api(`/booking/admin/bookings/${b.id}/cancel`, { method: 'POST' });
      toast(`#${b.number} bekor qilindi, to'liq qaytarildi`);
      onChanged();
    } catch (e) {
      toast((e as Error).message, 'bad');
    } finally {
      setBusy(false);
    }
  };
  const extra: [string, React.ReactNode][] = [];
  if (b?.checkedInAt) extra.push(['Kirgan', dt(b.checkedInAt)]);
  if (b?.status === 'cancelled') extra.push(['Qaytarilgan', `${som(b.refundAmount ?? 0)}${b.cancelledBy === 'admin' ? ' · operator bekor qilgan' : ''}`]);
  return (
    <Drawer open={!!b} onClose={onClose} title={b ? `Bron #${b.number}` : ''} sub={b ? `${b.venueName} · ${b.roomName}` : ''}>
      {b && (
        <>
          <Facts rows={[
            ['Holat', <Badge tone={bookingTone[b.status]?.[1]} dot>{bookingTone[b.status]?.[0] ?? b.status}</Badge>],
            ['Mijoz', <span>{name} <span className="muted num">{phone}</span></span>],
            ['Vaqt', <span className="num">{new Date(b.start).toLocaleDateString('ru-RU')} · {hm(b.start)}–{hm(b.end)}</span>],
            ["To'lov", b.payment === 'credit'
              ? <span className="num">{b.credits} kirish</span>
              : b.payment === 'coins' ? <span className="num">{b.coins ?? 0} coin</span>
              : <span className="num">{som(b.amount)} karta orqali{b.discount ? ` (obuna −${b.discount}%, chegirmasiz ${som(b.fullAmount ?? b.amount)})` : ''}</span>],
            ['Yaratilgan', dt(b.createdAt)],
            ...extra,
          ]} />
          {ACTIVE.includes(b.status) && (
            <div style={{ borderTop: '1px solid var(--line)', paddingTop: 16, display: 'grid', gap: 8, justifyItems: 'start' }}>
              <Button kind="danger" icon={XCircle} loading={busy} onClick={cancel}>Bronni bekor qilish</Button>
              <span className="muted" style={{ fontSize: 12.5 }}>Mijozga pul to'liq qaytariladi va ilovasiga xabar boradi.</span>
            </div>
          )}
        </>
      )}
    </Drawer>
  );
}
