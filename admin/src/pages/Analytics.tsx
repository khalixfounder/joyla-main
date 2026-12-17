import { CalendarCheck2, Coins, Gem, Wallet } from 'lucide-react';
import { useMemo, useState } from 'react';
import { compact, som, useApi } from '../api';
import { ColumnChart, DonutChart, Funnel, Heatmap, LineChart, RankBars, RingStat, SERIES, foldSlices } from '../charts';
import { Glass, KpiStrip, Page, PageHeader, PanelHead, Segmented, Skeleton, bookingTone } from '../ui';
import type { FinanceData } from './Dashboard';

interface Booking { id: string; userId: string; venueId: string; venueName: string; roomType?: string; start: string; createdAt: string; status: string; payment: string; credits?: number; amount?: number; fullAmount?: number; member?: boolean; hours?: number }
interface Venue { id: string; name: string; kind?: string; district?: string }
interface User { id: string; createdAt: string; status: string }
interface Money { abonement: unknown; paid: number; payments: number; cards: { brand: string }[] }

type Range = '7' | '30' | 'all';
const DAY = 864e5;
const WEEK = ['Du', 'Se', 'Ch', 'Pa', 'Ju', 'Sh', 'Ya'];
const HOURS = Array.from({ length: 16 }, (_, i) => i + 7); // 07..22
const kindName: Record<string, string> = { coworking: 'Coworking', office: 'Ofis', library: 'Kutubxona', cafe: 'Kafe', choyxona: 'Choyxona', sport: 'Sport' };
const providerName: Record<string, string> = { uzcard: 'Uzcard', humo: 'Humo', click: 'Click', payme: 'Payme', visa: 'Visa' };
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const ddmm = (d: Date) => `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}`;
const LIVE = ['hold', 'pending', 'confirmed', 'checked_in', 'completed', 'no_show'];

export function Analytics({ go }: { go: (p: string) => void }) {
  const fin = useApi<FinanceData>('/payment/admin/finance', 30000);
  const bk = useApi<Booking[]>('/booking/admin/bookings', 30000);
  const vs = useApi<Venue[]>('/venue/admin/venues');
  const us = useApi<User[]>('/auth/admin/users?role=client', 30000);
  const money = useApi<Record<string, Money>>('/payment/admin/clients', 30000);
  const [range, setRange] = useState<Range>('30');

  const a = useMemo(() => {
    if (!bk.data || !vs.data || !us.data || !money.data) return null;
    const since = range === 'all' ? 0 : Date.now() - +range * DAY;
    const list = bk.data.filter((b) => +new Date(b.createdAt) >= since);
    const vmap = new Map(vs.data.map((v) => [v.id, v]));
    const count = <K extends string>(fn: (b: Booking) => K | undefined, src = list) => {
      const m: Record<string, number> = {};
      for (const b of src) { const k = fn(b); if (k) m[k] = (m[k] || 0) + 1; }
      return m;
    };

    // Issiqlik xaritasi: bron boshlanish vaqti
    const heat = WEEK.map(() => HOURS.map(() => 0));
    for (const b of list.filter((x) => LIVE.includes(x.status))) {
      const d = new Date(b.start);
      const hi = HOURS.indexOf(d.getHours());
      if (hi >= 0) heat[(d.getDay() + 6) % 7][hi]++;
    }

    // Voronka
    const clients = us.data;
    const withCard = clients.filter((u) => (money.data![u.id]?.cards.length ?? 0) > 0).length;
    const withAb = clients.filter((u) => !!money.data![u.id]?.abonement).length;
    const perUser = count((b) => (LIVE.includes(b.status) ? b.userId : undefined), bk.data);
    const booked = clients.filter((u) => perUser[u.id] > 0).length;
    const repeat = clients.filter((u) => perUser[u.id] > 1).length;

    // Kunlik ro'yxatdan o'tish (14 kun)
    const regDays = Array.from({ length: 14 }, (_, i) => {
      const d = new Date(Date.now() - (13 - i) * DAY);
      const key = d.toDateString();
      return { label: ddmm(d), value: clients.filter((u) => new Date(u.createdAt).toDateString() === key).length };
    });

    const status = count((b) => b.status);
    const completed = (status.completed || 0) + (status.checked_in || 0);
    const noShow = status.no_show || 0;
    const cancelled = status.cancelled || 0;
    const valid = list.filter((b) => LIVE.includes(b.status));
    const memberBk = valid.filter((b) => b.member);
    const saved = memberBk.reduce((s, b) => s + Math.max(0, (b.fullAmount ?? b.amount ?? 0) - (b.amount ?? 0)), 0);
    const paying = Object.values(money.data).filter((m) => m.paid > 0).length;
    const brands = foldSlices(Object.entries(Object.values(money.data).flatMap((m) => m.cards).reduce<Record<string, number>>((o, c) => ((o[c.brand] = (o[c.brand] || 0) + 1), o), {})).map(([label, value]) => ({ label, value })));

    const perVenue = count((b) => (LIVE.includes(b.status) ? b.venueId : undefined));
    const top = Object.entries(perVenue).sort((x, y) => y[1] - x[1]).slice(0, 8).map(([id, n]) => ({ label: vmap.get(id)?.name ?? id, sub: vmap.get(id)?.district, value: n }));

    return {
      total: list.length, heat, regDays, top, brands, paying,
      funnel: [
        { label: 'Ro\'yxatdan o\'tgan', value: clients.length },
        { label: 'Obuna olgan', value: withAb },
        { label: 'Bron qilgan', value: booked },
        { label: 'Qayta bron qilgan', value: repeat, hint: '2+ bron' },
      ],
      rates: {
        cardRate: clients.length ? (withCard / clients.length) * 100 : 0,
        abRate: clients.length ? (withAb / clients.length) * 100 : 0,
        show: completed + noShow ? (completed / (completed + noShow)) * 100 : 0,
        cancel: list.length ? (cancelled / list.length) * 100 : 0,
        repeat: booked ? (repeat / booked) * 100 : 0,
      },
      memberShare: valid.length ? (memberBk.length / valid.length) * 100 : 0,
      saved,
      statusSlices: foldSlices(Object.entries(status).map(([k, v]) => ({ label: bookingTone[k]?.[0] ?? k, value: v }))),
      kindSlices: foldSlices(Object.entries(count((b) => (LIVE.includes(b.status) ? vmap.get(b.venueId)?.kind ?? 'coworking' : undefined))).map(([k, v]) => ({ label: kindName[k] ?? cap(k), value: v }))),
      districtSlices: foldSlices(Object.entries(count((b) => (LIVE.includes(b.status) ? vmap.get(b.venueId)?.district ?? 'Boshqa' : undefined))).map(([k, v]) => ({ label: k, value: v }))),
      paySlices: foldSlices(Object.entries(count((b) => (LIVE.includes(b.status) ? b.payment : undefined))).map(([k, v]) => ({ label: k === 'credit' ? 'Kirish (eski)' : k === 'coins' ? 'Coin bilan' : 'Karta bilan', value: v }))),
    };
  }, [bk.data, vs.data, us.data, money.data, range]);

  const f = fin.data;
  const tierSlices = f ? foldSlices(Object.entries(f.byMonths ?? {}).map(([k, v]) => ({ label: `${k} oy`, value: v }))) : [];
  const provSlices = f ? foldSlices(Object.entries(f.byProvider).map(([k, v]) => ({ label: providerName[k] ?? cap(k), value: v }))) : [];
  const rangeName = range === 'all' ? 'hamma vaqt' : `oxirgi ${range} kun`;

  return (
    <Page>
      <PageHeader title="Analitika"
        right={<Segmented<Range> value={range} onChange={setRange} items={[['7', '7 kun'], ['30', '30 kun'], ['all', 'Hammasi']]} />} />

      {a && f ? (
        <KpiStrip items={[
          { icon: Wallet, label: 'Bir mijozdan o\'rtacha tushum', value: compact(a.paying ? f.revenue / a.paying : 0), foot: `${a.paying} ta to'lovchi mijoz`, onClick: () => go('clients') },
          { icon: CalendarCheck2, label: 'Bronlar', value: a.total, foot: rangeName, onClick: () => go('bookings') },
          { icon: Coins, label: 'Obunachilar ulushi', value: `${a.memberShare.toFixed(0)}%`, foot: 'chegirma bilan qilingan bronlar' },
          { icon: Gem, label: 'Mijozlar tejagani', value: compact(a.saved), foot: `${f.activeAbonements} faol obunachi` },
        ]} />
      ) : <Skeleton h={104} />}

      <div className="g-main stretch">
        <Glass pad={0}>
          <PanelHead title="Mijozlar voronkasi" sub="Ro'yxatdan o'tishdan qayta bron qilishgacha, hamma vaqt" />
          <div style={{ padding: 20 }}>{a ? <Funnel steps={a.funnel} /> : <Skeleton h={260} />}</div>
        </Glass>
        <Glass pad={0}>
          <PanelHead title="Asosiy ko'rsatkichlar" sub="Foizlarda" />
          {a ? (
            <div style={{ display: 'grid' }}>
              <RingStat label="Karta ulash" value={a.rates.cardRate} foot="ro'yxatdan o'tganlardan" />
              <RingStat label="Obunaga o'tish" value={a.rates.abRate} foot="ro'yxatdan o'tganlardan" color={SERIES[1]} />
              <RingStat label="Kelish ko'rsatkichi" value={a.rates.show} foot="kelgan / (kelgan + kelmagan)" color={SERIES[2]} />
              <RingStat label="Qayta bron" value={a.rates.repeat} foot="bron qilganlardan 2+ marta" color={SERIES[3]} />
            </div>
          ) : <div style={{ padding: 20 }}><Skeleton h={260} /></div>}
        </Glass>
      </div>

      <div className="g-2 stretch">
        <Glass pad={0}>
          <PanelHead title="Kunlik tushum" sub="Oxirgi 14 kun, so'm" />
          <div style={{ padding: '16px 20px 12px' }}>{f ? <LineChart data={f.days.map((d) => ({ label: `${d.day.slice(8, 10)}.${d.day.slice(5, 7)}`, value: d.amount, sub: `${d.count} ta to'lov` }))} format={som} /> : <Skeleton h={240} />}</div>
        </Glass>
        <Glass pad={0}>
          <PanelHead title="Yangi mijozlar" sub="Kunlik ro'yxatdan o'tish, 14 kun" />
          <div style={{ padding: '16px 20px 12px' }}>{a ? <ColumnChart data={a.regDays} height={212} format={(n) => `${n} ta mijoz`} /> : <Skeleton h={240} />}</div>
        </Glass>
      </div>

      <div className="g-3">
        <Glass pad={0}>
          <PanelHead title="Obuna muddatlari" sub="Sotilgan obunalar" />
          <div style={{ padding: 20 }}>{f ? <DonutChart data={tierSlices} centerLabel="obuna" /> : <Skeleton h={168} />}</div>
        </Glass>
        <Glass pad={0}>
          <PanelHead title="To'lov tizimlari" sub="Tushum ulushi" />
          <div style={{ padding: 20 }}>{f ? <DonutChart data={provSlices} format={compact} centerLabel="so'm" /> : <Skeleton h={168} />}</div>
        </Glass>
        <Glass pad={0}>
          <PanelHead title="Bron holatlari" sub={rangeName} />
          <div style={{ padding: 20 }}>{a ? <DonutChart data={a.statusSlices} centerLabel="bron" /> : <Skeleton h={168} />}</div>
        </Glass>
        <Glass pad={0}>
          <PanelHead title="Joy turlari" sub={`Bronlar, ${rangeName}`} />
          <div style={{ padding: 20 }}>{a ? <DonutChart data={a.kindSlices} centerLabel="bron" /> : <Skeleton h={168} />}</div>
        </Glass>
        <Glass pad={0}>
          <PanelHead title="Hududlar" sub={`Bronlar, ${rangeName}`} />
          <div style={{ padding: 20 }}>{a ? <DonutChart data={a.districtSlices} centerLabel="bron" /> : <Skeleton h={168} />}</div>
        </Glass>
        <Glass pad={0}>
          <PanelHead title="Ulangan kartalar" sub="Mijozlar kartalari, turi bo'yicha" />
          <div style={{ padding: 20 }}>{a ? <DonutChart data={a.brands} centerLabel="karta" /> : <Skeleton h={168} />}</div>
        </Glass>
      </div>

      <Glass pad={0}>
        <PanelHead title="Bandlik xaritasi" sub={`Bron boshlanish vaqti: hafta kuni va soat, ${rangeName}`} />
        <div style={{ padding: 20 }}>{a ? <Heatmap rows={WEEK} cols={HOURS.map((h) => String(h).padStart(2, '0'))} values={a.heat} /> : <Skeleton h={200} />}</div>
      </Glass>

      <div className="g-2 stretch">
        <Glass pad={0}>
          <PanelHead title="Eng band joylar" sub={`Bronlar soni, ${rangeName}`} />
          <div style={{ padding: 20 }}>{a ? (a.top.length ? <RankBars data={a.top.map((t) => ({ ...t, sub: t.sub ?? undefined }))} /> : <span className="muted">Bu davrda bron yo'q</span>) : <Skeleton h={220} />}</div>
        </Glass>
        <Glass pad={0}>
          <PanelHead title="To'lov usuli" sub={`Bronlar, ${rangeName}`} />
          <div style={{ padding: 20 }}>{a ? <DonutChart data={a.paySlices} centerLabel="bron" /> : <Skeleton h={168} />}</div>
        </Glass>
      </div>
    </Page>
  );
}
