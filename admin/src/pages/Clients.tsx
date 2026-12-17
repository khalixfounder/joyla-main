import { Ban, CheckCircle2, Download, KeyRound, FileSpreadsheet, Search, Send } from 'lucide-react';
import { downloadCsv, downloadXlsx, type Col } from '../xlsx';
import { useEffect, useMemo, useState } from 'react';
import type { LiveEvent } from '../api';
import { ago, api, dt, som, useApi } from '../api';
import { AccessModal } from './Users';
import { Badge, Button, Drawer, Empty, Facts, Glass, Page, PageHeader, PanelHead, Segmented, Skeleton, bookingTone, txTone, useToast } from '../ui';

interface User { id: string; name: string; phone: string; city?: string; goal?: string; status: string; createdAt: string; lastLoginAt?: string }
interface Card { brand: string; mask: string; exp?: string; createdAt: string }
interface Money { abonement: { tier: string; months: number; end: string; status: string } | null; credits: number; paid: number; payments: number; failed: number; lastPaymentAt: string | null; cards: Card[] }
interface Usage { bookings: number; active: number; completed: number; noShow: number; cancelled: number; credits: number; last: { number: number; venueName: string; roomName: string; start: string; status: string; createdAt: string } | null }
interface Row extends User { money?: Money; usage?: Usage; hasAb: boolean }
interface Booking { id: string; number: number; venueName: string; roomName: string; start: string; end: string; status: string; payment: string; credits?: number; amount?: number }
interface Tx { id: string; kind: string; amount: number; providerName?: string; status: string; createdAt: string }

const tierName: Record<string, string> = { joyla: 'JoySpace obuna', start: 'Start', pro: 'Pro', business: 'Business' };
const kindName: Record<string, string> = { abonement: 'Obuna', booking: 'Bron', upgrade: 'Tarif oshirish', refund: 'Qaytarish', renewal: 'Yangilash' };
type Filter = 'all' | 'ab' | 'noab' | 'card' | 'blocked';

export function Clients({ query = '', feed, isOwner = false }: { query?: string; feed: LiveEvent[]; isOwner?: boolean }) {
  const users = useApi<User[]>('/auth/admin/users?role=client', 20000);
  const money = useApi<Record<string, Money>>('/payment/admin/clients', 20000);
  const usage = useApi<Record<string, Usage>>('/booking/admin/clients', 20000);
  const [q, setQ] = useState(query);
  const [filter, setFilter] = useState<Filter>('all');
  const [open, setOpen] = useState<Row | null>(null);
  useEffect(() => setQ(query), [query]);

  // Jonli: yangi mijoz, to'lov yoki bron bo'lsa jadval darhol yangilanadi
  const last = feed[0]?.id;
  useEffect(() => {
    if (!last) return;
    users.reload(); money.reload(); usage.reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [last]);

  const rows: Row[] = useMemo(() => (users.data ?? []).map((u) => {
    const m = money.data?.[u.id];
    return { ...u, money: m, usage: usage.data?.[u.id], hasAb: !!m?.abonement && m.abonement.status === 'active' && +new Date(m.abonement.end) > Date.now() };
  }).sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt)), [users.data, money.data, usage.data]);

  const counts = {
    all: rows.length,
    ab: rows.filter((r) => r.hasAb).length,
    noab: rows.filter((r) => !r.hasAb).length,
    card: rows.filter((r) => r.money?.cards.length).length,
    blocked: rows.filter((r) => r.status === 'blocked').length,
  };
  const needle = q.trim().toLowerCase().replace(/[\s+()-]/g, '');
  const list = rows.filter((r) => {
    if (filter === 'ab' && !r.hasAb) return false;
    if (filter === 'noab' && r.hasAb) return false;
    if (filter === 'card' && !r.money?.cards.length) return false;
    if (filter === 'blocked' && r.status !== 'blocked') return false;
    if (needle && !`${r.name}${r.phone}`.toLowerCase().replace(/[\s+()-]/g, '').includes(needle)) return false;
    return true;
  });
  const today = rows.filter((r) => new Date(r.createdAt).toDateString() === new Date().toDateString()).length;
  const revenue = rows.reduce((s, r) => s + (r.money?.paid ?? 0), 0);

  const cols: Col<Row>[] = [
    { title: 'Ism', value: (r) => r.name },
    { title: 'Telefon', value: (r) => r.phone, width: 17 },
    { title: 'Shahar', value: (r) => r.city, width: 14 },
    { title: "Ro'yxatdan o'tgan", value: (r) => r.createdAt, type: 'date' },
    { title: 'Oxirgi kirish', value: (r) => r.lastLoginAt, type: 'datetime' },
    { title: 'Obuna', value: (r) => (r.hasAb ? `${r.money!.abonement!.months} oy` : 'Yo\'q'), type: 'status', tone: (r) => (r.hasAb ? 'plum' : 'dim'), width: 11 },
    { title: 'Obuna tugashi', value: (r) => (r.hasAb ? r.money!.abonement!.end : null), type: 'date' },
    { title: 'Bronlar', value: (r) => r.usage?.bookings ?? 0, type: 'int', sum: true, width: 10 },
    { title: 'Kelmagan', value: (r) => r.usage?.noShow ?? 0, type: 'int', sum: true, width: 11 },
    { title: "To'lovlar soni", value: (r) => r.money?.payments ?? 0, type: 'int', sum: true },
    { title: "To'langan (so'm)", value: (r) => r.money?.paid ?? 0, type: 'money', sum: true },
    { title: 'Kartalar', value: (r) => r.money?.cards.map((c) => `${c.brand} ${c.mask}`).join(', ') },
    { title: 'Holat', value: (r) => (r.status === 'active' ? 'Faol' : r.status === 'blocked' ? 'Bloklangan' : r.status), type: 'status', tone: (r) => (r.status === 'active' ? 'ok' : 'bad'), width: 13 },
  ];
  const file = `joyspace-mijozlar-${new Date().toISOString().slice(0, 10)}`;
  const exportXlsx = () => {
    const paidList = list.filter((r) => (r.money?.paid ?? 0) > 0);
    const total = list.reduce((s, r) => s + (r.money?.paid ?? 0), 0);
    const ab = list.filter((r) => r.hasAb).length;
    downloadXlsx(file, [{ name: 'Mijozlar', title: 'JoySpace — Mijozlar ro\'yxati', subtitle: q ? `Qidiruv: “${q}”` : undefined, cols, rows: list }], {
      title: 'Mijozlar — xulosa',
      items: [
        ['Mijozlar (ro\'yxatda)', list.length, 'int'],
        ['Bugun ro\'yxatdan o\'tgan', today, 'int'],
        ['Faol obunachilar', ab, 'int'],
        ['Obunachilar ulushi', list.length ? Math.round((ab / list.length) * 100) : 0, 'pct'],
        ['To\'lov qilgan mijozlar', paidList.length, 'int'],
        ["Jami to'lov (so'm)", total, 'money'],
        ["Bir mijozdan o'rtacha (so'm)", paidList.length ? Math.round(total / paidList.length) : 0, 'money'],
        ['Jami bronlar', list.reduce((s, r) => s + (r.usage?.bookings ?? 0), 0), 'int'],
        ['Bloklanganlar', list.filter((r) => r.status === 'blocked').length, 'int'],
      ],
    });
  };

  const loading = !users.data;
  return (
    <Page>
      <PageHeader
        title="Mijozlar"
        sub={loading ? 'Yuklanmoqda…' : `${rows.length} ta mijoz · bugun ${today} ta yangi · ${counts.ab} ta faol obunachi · jami to'lov ${som(revenue)}`}
        right={<>
          <Button icon={FileSpreadsheet} onClick={exportXlsx} disabled={!list.length}>Excel yuklab olish</Button>
          <Button kind="ghost" icon={Download} onClick={() => downloadCsv(file, cols, list)} disabled={!list.length}>CSV</Button>
        </>}
      />
      <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
        <Segmented<Filter>
          value={filter}
          onChange={setFilter}
          items={[
            ['all', <>Hammasi <span className="dim">{counts.all}</span></>],
            ['ab', <>Obunachilar <span className="dim">{counts.ab}</span></>],
            ['noab', <>Obunasiz <span className="dim">{counts.noab}</span></>],
            ['card', <>Karta ulagan <span className="dim">{counts.card}</span></>],
            ['blocked', <>Bloklangan <span className="dim">{counts.blocked}</span></>],
          ]}
        />
        <div style={{ position: 'relative', marginLeft: 'auto', width: 260 }}>
          <Search size={15} className="dim" style={{ position: 'absolute', left: 11, top: 11 }} />
          <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ism yoki telefon" aria-label="Jadvalda qidirish" style={{ paddingLeft: 32 }} />
        </div>
      </div>

      <Glass pad={0} style={{ overflow: 'hidden' }}>
        <div style={{ overflowX: 'auto' }}>
          <table className="t">
            <thead>
              <tr>
                <th>Mijoz</th><th>Ro'yxatdan o'tgan</th><th>Oxirgi kirish</th><th>Obuna</th><th className="r">Bronlar</th><th className="r">To'lagan</th><th>Karta</th><th>Holat</th>
              </tr>
            </thead>
            <tbody>
              {list.map((r) => (
                <tr key={r.id} className="clickable" onClick={() => setOpen(r)}>
                  <td>
                    <div style={{ fontWeight: 500 }}>{r.name}</div>
                    <div className="muted num" style={{ fontSize: 12.5 }}>{r.phone}{r.city ? ` · ${r.city}` : ''}</div>
                  </td>
                  <td className="num" title={dt(r.createdAt)}>{ago(r.createdAt)}</td>
                  <td className="muted num">{r.lastLoginAt ? ago(r.lastLoginAt) : '—'}</td>
                  <td>{r.hasAb ? <><Badge tone="plum">{tierName[r.money!.abonement!.tier] ?? r.money!.abonement!.tier}</Badge> <span className="muted" style={{ fontSize: 12.5 }}>{new Date(r.money!.abonement!.end).toLocaleDateString('ru-RU')} gacha</span></> : <span className="dim">Yo'q</span>}</td>
                  <td className="r num">{r.usage?.bookings ?? 0}{r.usage?.active ? <span className="muted"> · {r.usage.active} faol</span> : ''}</td>
                  <td className="r num">{r.money?.paid ? som(r.money.paid) : <span className="dim">—</span>}</td>
                  <td className="num" style={{ whiteSpace: 'nowrap' }}>{r.money?.cards.length ? `${r.money.cards[0].brand} ${r.money.cards[0].mask.slice(-4)}${r.money.cards.length > 1 ? ` +${r.money.cards.length - 1}` : ''}` : <span className="dim">—</span>}</td>
                  <td><Badge tone={r.status === 'active' ? 'ok' : 'bad'} dot>{r.status === 'active' ? 'Faol' : r.status === 'blocked' ? 'Bloklangan' : r.status}</Badge></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {loading && <div style={{ padding: 20 }}><Skeleton h={240} /></div>}
        {!loading && !list.length && <Empty text={q ? `"${q}" bo'yicha mijoz topilmadi` : 'Bu filtrda mijoz yo\'q'} />}
      </Glass>

      <ClientDrawer isOwner={isOwner} row={open} onClose={() => setOpen(null)} onChanged={() => { users.reload(); setOpen(null); }} onMoney={() => money.reload()} />
    </Page>
  );
}

function ClientDrawer({ row, onClose, onChanged, onMoney, isOwner }: { isOwner: boolean; row: Row | null; onClose: () => void; onChanged: () => void; onMoney: () => void }) {
  const bookings = useApi<Booking[]>(row ? `/booking/admin/bookings?userId=${row.id}` : null);
  const txs = useApi<Tx[]>(row ? `/payment/admin/transactions?userId=${row.id}` : null);
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const setStatus = async (status: 'active' | 'blocked') => {
    if (!row) return;
    setBusy(true);
    try {
      await api(`/auth/admin/users/${row.id}`, { method: 'PATCH', body: { status } });
      toast(status === 'blocked' ? `${row.name} bloklandi` : `${row.name} faollashtirildi`);
      onChanged();
    } catch (e) {
      toast((e as Error).message, 'bad');
    } finally {
      setBusy(false);
    }
  };
  const [msgTitle, setMsgTitle] = useState('');
  const [msgBody, setMsgBody] = useState('');
  useEffect(() => { setMsgTitle(''); setMsgBody(''); }, [row?.id]);
  const message = async () => {
    if (!row) return;
    setBusy(true);
    try {
      await api('/notify/admin/broadcast', { method: 'POST', body: { title: msgTitle, body: msgBody, audience: 'one', userIds: [row.id] } });
      toast(`Xabar ${row.name}ga yuborildi`);
      setMsgTitle('');
      setMsgBody('');
    } catch (e) {
      toast((e as Error).message, 'bad');
    } finally {
      setBusy(false);
    }
  };
  const ab = row?.money?.abonement;
  const [access, setAccess] = useState(false);
  return (
    <Drawer open={!!row} onClose={onClose} title={row?.name} sub={row ? `${row.phone}${row.city ? ` · ${row.city}` : ''}` : ''} width={600}>
      {row && (
        <>
          <Facts
            rows={[
              ['Holat', <Badge tone={row.status === 'active' ? 'ok' : 'bad'} dot>{row.status === 'active' ? 'Faol' : 'Bloklangan'}</Badge>],
              ["Ro'yxatdan o'tgan", dt(row.createdAt)],
              ['Oxirgi kirish', row.lastLoginAt ? dt(row.lastLoginAt) : '—'],
              ['Obuna', row.hasAb && ab ? `${tierName[ab.tier] ?? ab.tier} · ${ab.months} oy · ${new Date(ab.end).toLocaleDateString('ru-RU')} gacha` : ab ? `Tugagan (${tierName[ab.tier] ?? ab.tier})` : 'Olinmagan'],
              ['Jami to\'lagan', <span className="num">{som(row.money?.paid ?? 0)} · {row.money?.payments ?? 0} ta to'lov{row.money?.failed ? `, ${row.money.failed} ta rad etilgan` : ''}</span>],
              ['Bronlar', <span className="num">{row.usage?.bookings ?? 0} jami · {row.usage?.completed ?? 0} yakunlangan · {row.usage?.noShow ?? 0} kelmagan · {row.usage?.cancelled ?? 0} bekor</span>],
              ['Ulangan kartalar', row.money?.cards.length ? (
                <div style={{ display: 'grid', gap: 4 }}>
                  {row.money.cards.map((c) => <span key={c.mask} className="num">{c.brand} {c.mask}{c.exp ? ` · ${c.exp}` : ''} <span className="muted">· {ago(c.createdAt)}</span></span>)}
                </div>
              ) : 'Yo\'q'],
            ]}
          />

          <section>
            <PanelHead title="Bronlar" sub={bookings.data ? `${bookings.data.length} ta` : undefined} />
            {bookings.data?.length ? (
              <table className="t">
                <tbody>
                  {bookings.data.slice(0, 12).map((b) => (
                    <tr key={b.id}>
                      <td className="num muted">#{b.number}</td>
                      <td><div>{b.venueName}</div><div className="muted" style={{ fontSize: 12.5 }}>{b.roomName}</div></td>
                      <td className="num" style={{ whiteSpace: 'nowrap' }}>{new Date(b.start).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</td>
                      <td className="r num">{b.payment === 'credit' ? `${b.credits} kirish` : som(b.amount ?? 0)}</td>
                      <td><Badge tone={bookingTone[b.status]?.[1]}>{bookingTone[b.status]?.[0] ?? b.status}</Badge></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : <Empty text={bookings.data ? 'Hali bron qilmagan' : 'Yuklanmoqda…'} />}
          </section>

          <section>
            <PanelHead title="To'lovlar" sub={txs.data ? `${txs.data.length} ta` : undefined} />
            {txs.data?.length ? (
              <table className="t">
                <tbody>
                  {txs.data.slice(0, 12).map((t) => (
                    <tr key={t.id}>
                      <td className="num muted" style={{ whiteSpace: 'nowrap' }}>{dt(t.createdAt)}</td>
                      <td>{kindName[t.kind] ?? t.kind}<div className="muted" style={{ fontSize: 12.5 }}>{t.providerName}</div></td>
                      <td className="r num">{som(t.amount)}</td>
                      <td><Badge tone={txTone[t.status]?.[1]}>{txTone[t.status]?.[0] ?? t.status}</Badge></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : <Empty text={txs.data ? 'To\'lov qilmagan' : 'Yuklanmoqda…'} />}
          </section>

          <section style={{ display: 'grid', gap: 10 }}>
            <PanelHead title="Shaxsiy xabar" />
            <form onSubmit={(e) => { e.preventDefault(); message(); }} style={{ display: 'grid', gap: 8 }}>
              <input className="input" placeholder="Sarlavha" value={msgTitle} maxLength={80} onChange={(e) => setMsgTitle(e.target.value)} aria-label="Xabar sarlavhasi" />
              <textarea className="input" rows={3} placeholder="Matn" value={msgBody} maxLength={400} onChange={(e) => setMsgBody(e.target.value)} aria-label="Xabar matni" style={{ resize: 'vertical' }} />
              <div><Button type="submit" kind="ghost" icon={Send} loading={busy} disabled={msgTitle.trim().length < 3 || msgBody.trim().length < 3}>Yuborish</Button></div>
            </form>
          </section>

          <div style={{ display: 'flex', gap: 8, borderTop: '1px solid var(--line)', paddingTop: 16 }}>
            {row.status === 'active'
              ? <Button kind="danger" icon={Ban} loading={busy} onClick={() => setStatus('blocked')}>Mijozni bloklash</Button>
              : <Button kind="ghost" icon={CheckCircle2} loading={busy} onClick={() => setStatus('active')}>Blokdan chiqarish</Button>}
            {isOwner && <Button kind="ghost" icon={KeyRound} onClick={() => setAccess(true)}>Parol va telefon</Button>}
          </div>
          <AccessModal user={access ? row : null} onClose={() => setAccess(false)} onDone={onChanged} />
        </>
      )}
    </Drawer>
  );
}
