import { ArrowRight, CalendarCheck2, CreditCard, Gem, UserRound, Wallet } from 'lucide-react';
import type { LiveEvent } from '../api';
import { ago, compact, som, useApi } from '../api';
import { DonutChart, LineChart, RankBars, foldSlices } from '../charts';
import { Glass, KpiStrip, Page, PageHeader, PanelHead, Skeleton } from '../ui';

export interface FinanceData {
  revenue: number; providerFees: number; partnerGross: number; commission: number; partnerUnpaid: number; paidOut: number;
  activeAbonements: number; refundedCount: number; subscriptionRevenue: number; bookingRevenue: number;
  days: { day: string; amount: number; count: number }[]; byProvider: Record<string, number>; byTier: Record<string, number>; byMonths: Record<string, number>;
}
interface BookingStats { total: number; active: number; completed: number; noShow: number; cancelled: number; rejected: number; pending: number; days: { day: string; count: number }[]; perVenue: Record<string, number> }
interface Venue { id: string; name: string; status: string }
interface Client { id: string; name: string; phone: string; city?: string; createdAt: string }

const short = (d: string) => `${d.slice(8, 10)}.${d.slice(5, 7)}`;

export function Dashboard({ feed, go }: { feed: LiveEvent[]; go: (p: string) => void }) {
  const fin = useApi<FinanceData>('/payment/admin/finance', 15000);
  const bs = useApi<BookingStats>('/booking/admin/stats', 15000);
  const us = useApi<{ clients: number; newWeek: number; partners: number }>('/auth/admin/stats', 15000);
  const clients = useApi<Client[]>('/auth/admin/users?role=client', 15000);
  const vs = useApi<Venue[]>('/venue/admin/venues');
  const events = useApi<LiveEvent[]>('/notify/admin/events', 30000);
  const list = [...feed, ...(events.data ?? []).filter((e) => !feed.some((f) => f.id === e.id))].slice(0, 14);
  const vName = (id: string) => vs.data?.find((v) => v.id === id)?.name ?? id;
  const newest = (clients.data ?? []).slice().sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt)).slice(0, 7);
  const f = fin.data;
  const revenue14 = f?.days.reduce((s, d) => s + d.amount, 0) ?? 0;

  return (
    <Page>
      <PageHeader title="Umumiy holat" />

      {f && bs.data && us.data ? (
        <KpiStrip
          items={[
            { icon: Wallet, label: 'Tushum, 14 kun', value: compact(revenue14), foot: `jami ${compact(f.revenue)}`, spark: f.days.map((d) => d.amount), onClick: () => go('finance') },
            { icon: UserRound, label: 'Mijozlar', value: us.data.clients, delta: { text: `+${us.data.newWeek} shu hafta`, good: us.data.newWeek > 0 }, onClick: () => go('clients') },
            { icon: Gem, label: 'Faol obunachilar', value: f.activeAbonements, foot: `obunadan ${compact(f.subscriptionRevenue)}`, onClick: () => go('clients') },
            { icon: CalendarCheck2, label: 'Bronlar', value: bs.data.total, foot: `${bs.data.active} faol · ${bs.data.noShow} kelmagan`, spark: bs.data.days.map((d) => d.count), onClick: () => go('bookings') },
            { icon: CreditCard, label: 'Hamkorlarga qarz', value: compact(f.partnerUnpaid), foot: `${compact(f.paidOut)} o'tkazilgan`, onClick: () => go('payouts') },
          ]}
        />
      ) : <Skeleton h={104} />}

      <div className="g-main stretch">
        <Glass pad={0}>
          <PanelHead title="Kunlik tushum" sub="Muvaffaqiyatli to'lovlar, so'm" />
          <div style={{ padding: 20 }}>{f ? <LineChart data={f.days.map((d) => ({ label: short(d.day), value: d.amount, sub: `${d.count} ta to'lov` }))} format={som} height={260} /> : <Skeleton h={240} />}</div>
        </Glass>
        <Glass pad={0}>
          <PanelHead title="Pul taqsimoti" sub="Hamma vaqt uchun" right={<button className="icon-btn" title="To'lovlar" onClick={() => go('finance')}><ArrowRight size={15} /></button>} />
          {f ? (
            <table className="t">
              <tbody>
                <tr><td>Mijozlar to'lagan</td><td className="r num">{som(f.revenue)}</td></tr>
                <tr><td className="muted">To'lov tizimlari komissiyasi</td><td className="r num muted">−{som(f.providerFees)}</td></tr>
                <tr><td className="muted">Hamkorlar ulushi</td><td className="r num muted">−{som(f.partnerGross - f.commission)}</td></tr>
                <tr style={{ background: 'var(--subtle)' }}><td style={{ fontWeight: 600 }}>JoySpace daromadi</td><td className="r num" style={{ fontWeight: 600 }}>{som(f.commission)}</td></tr>
                <tr><td className="muted">Obunalardan tushum</td><td className="r num muted">{som(f.subscriptionRevenue)}</td></tr>
                <tr><td className="muted">Qaytarilgan to'lovlar</td><td className="r num muted">{f.refundedCount} ta</td></tr>
              </tbody>
            </table>
          ) : <div style={{ padding: 20 }}><Skeleton h={220} /></div>}
        </Glass>
      </div>

      <div className="g-3">
        <Glass pad={0}>
          <PanelHead title="Obuna muddatlari" sub="Sotilgan obunalar" right={<button className="icon-btn" title="Analitika" onClick={() => go('analytics')}><ArrowRight size={15} /></button>} />
          <div style={{ padding: 20 }}>{f ? <DonutChart data={foldSlices(Object.entries(f.byMonths ?? {}).map(([k, v]) => ({ label: `${k} oy`, value: v })))} centerLabel="obuna" /> : <Skeleton h={168} />}</div>
        </Glass>
        <Glass pad={0}>
          <PanelHead title="To'lov tizimlari" sub="Tushum ulushi" />
          <div style={{ padding: 20 }}>{f ? <DonutChart data={foldSlices(Object.entries(f.byProvider).map(([k, v]) => ({ label: k.charAt(0).toUpperCase() + k.slice(1), value: v })))} format={compact} centerLabel="so'm" /> : <Skeleton h={168} />}</div>
        </Glass>
        <Glass pad={0}>
          <PanelHead title="Bron holatlari" sub="Hamma vaqt" />
          <div style={{ padding: 20 }}>{bs.data ? <DonutChart data={foldSlices([{ label: 'Faol', value: bs.data.active }, { label: 'Yakunlangan', value: bs.data.completed }, { label: 'Bekor qilingan', value: bs.data.cancelled }, { label: 'Kelmagan', value: bs.data.noShow }, { label: 'Rad etilgan', value: bs.data.rejected }])} centerLabel="bron" /> : <Skeleton h={168} />}</div>
        </Glass>
      </div>

      <div className="g-2 stretch">
        <Glass pad={0}>
          <PanelHead title="Yangi mijozlar" sub="Ro'yxatdan o'tganlar, eng so'nggisi tepada" right={<button className="icon-btn" title="Barcha mijozlar" onClick={() => go('clients')}><ArrowRight size={15} /></button>} />
          {clients.data ? (
            <table className="t">
              <tbody>
                {newest.map((c) => (
                  <tr key={c.id} className="clickable" onClick={() => go('clients')}>
                    <td><div style={{ fontWeight: 500 }}>{c.name}</div><div className="muted num" style={{ fontSize: 12.5 }}>{c.phone}</div></td>
                    <td className="muted">{c.city ?? '—'}</td>
                    <td className="r muted num">{ago(c.createdAt)}</td>
                  </tr>
                ))}
                {!newest.length && <tr><td className="muted">Hali mijoz yo'q</td></tr>}
              </tbody>
            </table>
          ) : <div style={{ padding: 20 }}><Skeleton h={220} /></div>}
        </Glass>
        <Glass pad={0}>
          <PanelHead title="Hodisalar" sub="Ilova, hamkorlar va to'lovlardan" right={<span className="pulse-dot" title="Jonli" />} />
          <div style={{ maxHeight: 340, overflowY: 'auto' }}>
            <table className="t">
              <tbody>
                {list.map((e) => (
                  <tr key={e.id}>
                    <td style={{ width: 10, paddingRight: 0 }}><span style={{ display: 'block', width: 6, height: 6, borderRadius: 3, background: e.severity === 'warn' ? 'var(--warn)' : e.source === 'payment' ? 'var(--gold)' : e.source === 'auth' ? 'var(--ok)' : 'var(--plum)' }} /></td>
                    <td><div style={{ fontWeight: 500 }}>{e.title}</div>{e.body && <div className="muted" style={{ fontSize: 12.5 }}>{e.body}</div>}</td>
                    <td className="r muted num" style={{ whiteSpace: 'nowrap' }}>{ago(e.at)}</td>
                  </tr>
                ))}
                {!list.length && <tr><td className="muted">Hozircha hodisa yo'q</td></tr>}
              </tbody>
            </table>
          </div>
        </Glass>
      </div>

      <Glass pad={0}>
        <PanelHead title="Joylar bo'yicha bronlar" sub="Eng ko'p band qilingan 8 ta joy" right={<button className="icon-btn" title="Joylar" onClick={() => go('venues')}><ArrowRight size={15} /></button>} />
        <div style={{ padding: 20 }}>
          {bs.data ? (Object.keys(bs.data.perVenue).length
            ? <RankBars data={Object.entries(bs.data.perVenue).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([id, n]) => ({ label: vName(id), value: n }))} />
            : <span className="muted">Hali bron yo'q</span>) : <Skeleton h={160} />}
        </div>
      </Glass>
    </Page>
  );
}
