import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import { Pressable, RefreshControl, Share, Text, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient as SvgGrad, Path, Rect, Stop } from 'react-native-svg';
import { compact, som } from '../api';
import { CountUp, Rise, Shimmer } from '../motion';
import { useLoad, useSession } from '../store';
import { c, f, sp } from '../theme';
import { Empty, Glass, Row, Screen, Section, T } from '../ui';
import { FinanceBody } from './Finance';
import { VenueSwitcher } from './Today';

interface Bk { id: string; number: number; userId: string; clientName: string; roomId: string; roomName: string; start: string; end: string; hours: number; payment: string; status: string }
interface Earn { gross: number; net: number; commission: number; at: string }
const DAY = 86400e3;
const PERIODS = [[7, '7 kun'], [30, '30 kun'], [90, '90 kun']] as const;
const CAME = ['checked_in', 'completed'];
const CANCEL = ['cancelled', 'rejected', 'expired'];
const WD = ['Ya', 'Du', 'Se', 'Cho', 'Pa', 'Ju', 'Sh'];
const pct = (a: number, b: number) => (b ? Math.round(((a - b) / b) * 100) : a ? 100 : 0);
const dayKey = (t: number) => new Date(t).toISOString().slice(0, 10);

/** Hamkor uchun hisobot: tahlil (grafiklar) + moliya */
export function ReportsScreen() {
  const [mode, setMode] = useState<'stats' | 'money'>('stats');
  const top = (
    <View style={{ flexDirection: 'row', backgroundColor: c.card, borderRadius: 12, padding: 4, marginBottom: sp(2) }}>
      {([['stats', 'Tahlil', 'stats-chart'], ['money', 'Moliya', 'wallet']] as const).map(([m, l, i]) => (
        <Pressable key={m} accessibilityRole="tab" accessibilityState={{ selected: mode === m }} onPress={() => setMode(m)}
          style={{ flex: 1, height: 38, borderRadius: 9, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: mode === m ? c.white : 'transparent', borderWidth: mode === m ? 1 : 0, borderColor: c.line }}>
          <Ionicons name={i} size={15} color={mode === m ? c.plum : c.muted} />
          <Text style={{ fontFamily: mode === m ? f.s : f.m, fontSize: 14, color: mode === m ? c.text : c.muted }}>{l}</Text>
        </Pressable>
      ))}
    </View>
  );
  return mode === 'money' ? <FinanceBody top={top} /> : <Stats top={top} />;
}

function Stats({ top }: { top: React.ReactNode }) {
  const { venue } = useSession();
  const [days, setDays] = useState<number>(30);
  const [now] = useState(() => Date.now());
  const from = new Date(now - 2 * days * DAY).toISOString();
  const bq = useLoad<Bk[]>(venue ? `/booking/partner/bookings?venueId=${venue.id}&from=${from}` : null, 30000);
  const fq = useLoad<{ earnings: Earn[] }>(venue ? `/payment/partner/finance?venueId=${venue.id}&from=${from}` : null, 30000);

  const r = useMemo(() => {
    if (!bq.data || !fq.data) return null;
    const cut = now - days * DAY;
    // Boshlangan bronlar + vaqtidan oldin kelib qabul qilinganlar (aks holda erta kelgan mijoz hisobotga tushmaydi)
    const all = bq.data.filter((b) => +new Date(b.start) <= now || CAME.includes(b.status));
    const cur = all.filter((b) => +new Date(b.start) >= cut);
    const prev = all.filter((b) => +new Date(b.start) < cut);
    const eCur = fq.data.earnings.filter((e) => +new Date(e.at) >= cut);
    const ePrev = fq.data.earnings.filter((e) => +new Date(e.at) < cut);
    const sum = (l: Earn[]) => l.reduce((s, e) => s + e.net, 0);
    const came = (l: Bk[]) => l.filter((b) => CAME.includes(b.status)).length;
    const noShow = (l: Bk[]) => l.filter((b) => b.status === 'no_show').length;
    const hrs = (l: Bk[]) => l.filter((b) => !CANCEL.includes(b.status)).reduce((s, b) => s + b.hours, 0);

    // Kunlik qatorlar (90 kunda haftalik guruhlanadi)
    const step = days > 30 ? 7 : 1;
    const n = Math.ceil(days / step);
    const series = Array.from({ length: n }, (_, i) => {
      const a = cut + i * step * DAY, z = a + step * DAY;
      const inR = (t: number) => t >= a && t < z;
      return {
        label: new Date(a).getDate() + '.' + String(new Date(a).getMonth() + 1).padStart(2, '0'),
        rev: fq.data!.earnings.filter((e) => inR(+new Date(e.at))).reduce((s, e) => s + e.net, 0),
        bk: cur.filter((b) => inR(+new Date(b.start)) && !CANCEL.includes(b.status)).length,
      };
    });
    const hours = Array.from({ length: 24 }, (_, h) => cur.filter((b) => !CANCEL.includes(b.status) && new Date(b.start).getHours() === h).length);
    const week = Array.from({ length: 7 }, (_, d) => cur.filter((b) => !CANCEL.includes(b.status) && new Date(b.start).getDay() === d).length);
    const rooms = new Map<string, number>();
    for (const b of cur) if (!CANCEL.includes(b.status)) rooms.set(b.roomName, (rooms.get(b.roomName) || 0) + b.hours);
    const clients = new Map<string, { name: string; n: number }>();
    for (const b of cur) if (!CANCEL.includes(b.status)) { const x = clients.get(b.userId) ?? { name: b.clientName, n: 0 }; x.n++; clients.set(b.userId, x); }
    const status = [
      { label: 'Keldi', n: came(cur), color: c.ok },
      { label: 'Kutilmoqda', n: cur.filter((b) => ['confirmed', 'pending'].includes(b.status)).length, color: c.plum },
      { label: 'Kelmadi', n: noShow(cur), color: c.warn },
      { label: 'Bekor', n: cur.filter((b) => CANCEL.includes(b.status)).length, color: c.dim },
    ];
    const ended = came(cur) + noShow(cur);
    return {
      rev: sum(eCur), revD: pct(sum(eCur), sum(ePrev)),
      bk: cur.length, bkD: pct(cur.length, prev.length),
      visits: came(cur), visitsD: pct(came(cur), came(prev)),
      hrs: hrs(cur), hrsD: pct(hrs(cur), hrs(prev)),
      avg: eCur.length ? sum(eCur) / eCur.length : 0,
      noShowPct: ended ? Math.round((noShow(cur) / ended) * 100) : 0,
      uniq: clients.size, repeat: [...clients.values()].filter((x) => x.n > 1).length,
      series, hours, week, status,
      rooms: [...rooms.entries()].sort((a, b) => b[1] - a[1]),
      top: [...clients.values()].sort((a, b) => b.n - a.n).slice(0, 5),
      peak: hours.indexOf(Math.max(...hours)),
    };
  }, [bq.data, fq.data, days, now]);

  const share = () => r && venue && Share.share({
    message: `${venue.name} — ${days} kunlik hisobot (JoySpace)\nDaromad (sof): ${som(r.rev)}\nBronlar: ${r.bk}\nTashriflar: ${r.visits}\nBand soatlar: ${r.hrs}\nO'rtacha chek: ${som(r.avg)}\nKelmaganlar: ${r.noShowPct}%\nMijozlar: ${r.uniq} (qaytganlar: ${r.repeat})`,
  }).catch(() => {});

  return (
    <Screen kicker="Hisobot" title="Tahlil" right={<VenueSwitcher />} refresh={<RefreshControl refreshing={bq.refreshing} onRefresh={() => { bq.reload(true); fq.reload(true); }} tintColor={c.orchid} />}>
      {top}
      <Row style={{ justifyContent: 'space-between', marginBottom: sp(2) }}>
        <Row gap={6}>
          {PERIODS.map(([d, l]) => (
            <Pressable key={d} onPress={() => setDays(d)} style={{ paddingHorizontal: 12, height: 32, borderRadius: 99, justifyContent: 'center', borderWidth: 1, borderColor: days === d ? c.plum : c.line, backgroundColor: days === d ? c.plumSoft : c.white }}>
              <Text style={{ fontFamily: days === d ? f.s : f.m, fontSize: 13, color: days === d ? c.plum : c.muted }}>{l}</Text>
            </Pressable>
          ))}
        </Row>
        <Pressable accessibilityRole="button" onPress={share} accessibilityLabel="Hisobotni ulashish" style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: c.line }}>
          <Ionicons name="share-outline" size={17} color={c.text} />
        </Pressable>
      </Row>

      {!r ? <Shimmer height={320} /> : (
        <>
          <Rise>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
              <Kpi label="Sof daromad" value={r.rev} fmt={compact} delta={r.revD} icon="trending-up" wide />
              <Kpi label="Bronlar" value={r.bk} delta={r.bkD} icon="calendar" />
              <Kpi label="Tashriflar" value={r.visits} delta={r.visitsD} icon="walk" />
              <Kpi label="Band soatlar" value={r.hrs} delta={r.hrsD} icon="time" />
              <Kpi label="O'rtacha chek" value={r.avg} fmt={compact} icon="receipt" />
            </View>
          </Rise>

          <Section title="Daromad dinamikasi" />
          <Glass>
            <T v="small">Sof daromad (komissiyadan keyin), {days > 30 ? 'haftalik' : 'kunlik'}</T>
            <AreaChart values={r.series.map((x) => x.rev)} labels={r.series.map((x) => x.label)} />
          </Glass>

          <Section title="Bronlar soni" />
          <Glass>
            <Columns values={r.series.map((x) => x.bk)} labels={r.series.map((x) => x.label)} />
          </Glass>

          <Section title="Bron holatlari" />
          <Glass>
            <Row gap={18}>
              <Donut parts={r.status} />
              <View style={{ flex: 1, gap: 8 }}>
                {r.status.map((p) => (
                  <Row key={p.label} style={{ justifyContent: 'space-between' }}>
                    <Row gap={8}><View style={{ width: 9, height: 9, borderRadius: 3, backgroundColor: p.color }} /><T v="small" style={{ color: c.text }}>{p.label}</T></Row>
                    <T v="strong">{p.n}</T>
                  </Row>
                ))}
                <View style={{ height: 1, backgroundColor: c.line, marginVertical: 2 }} />
                <Row style={{ justifyContent: 'space-between' }}><T v="small">Kelmaganlar ulushi</T><T v="strong" style={{ color: r.noShowPct > 15 ? c.bad : c.text }}>{r.noShowPct}%</T></Row>
              </View>
            </Row>
          </Glass>

          <Section title="Eng band soatlar" right={r.hours.some(Boolean) ? <T v="small">Cho'qqi: {String(r.peak).padStart(2, '0')}:00</T> : undefined} />
          <Glass>
            <Columns values={r.hours.slice(7, 23)} labels={r.hours.slice(7, 23).map((_, i) => String(i + 7))} highlight={r.peak - 7} every={3} />
          </Glass>

          <Section title="Hafta kunlari" />
          <Glass>
            <Columns values={[1, 2, 3, 4, 5, 6, 0].map((d) => r.week[d])} labels={[1, 2, 3, 4, 5, 6, 0].map((d) => WD[d])} every={1} />
          </Glass>

          <Section title="Xonalar bo'yicha" right={<T v="small">band soat</T>} />
          <Glass>
            {!r.rooms.length ? <Empty icon="grid-outline" title="Ma'lumot yo'q" text="Bu davrda xonalar band qilinmagan" /> : r.rooms.map(([name, h]) => (
              <View key={name} style={{ marginBottom: 12 }}>
                <Row style={{ justifyContent: 'space-between', marginBottom: 6 }}><T v="small" style={{ color: c.text }}>{name}</T><T v="strong">{h} soat</T></Row>
                <View style={{ height: 8, borderRadius: 4, backgroundColor: c.card2, overflow: 'hidden' }}>
                  <View style={{ width: `${Math.max(4, (h / r.rooms[0][1]) * 100)}%`, height: 8, borderRadius: 4, backgroundColor: c.plum }} />
                </View>
              </View>
            ))}
          </Glass>

          <Section title="Mijozlar" right={<T v="small">{r.uniq} ta · {r.repeat} ta qaytgan</T>} />
          <Glass>
            {!r.top.length ? <Empty icon="people-outline" title="Hali mijoz yo'q" text="Bronlar paydo bo'lganda shu yerda chiqadi" /> : r.top.map((x, i) => (
              <Row key={x.name + i} style={{ paddingVertical: 9, borderBottomWidth: i < r.top.length - 1 ? 1 : 0, borderBottomColor: c.line }}>
                <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: c.plumSoft, alignItems: 'center', justifyContent: 'center' }}><Text style={{ fontFamily: f.s, color: c.plum }}>{x.name.slice(0, 1)}</Text></View>
                <T v="strong" style={{ flex: 1 }} numberOfLines={1}>{x.name}</T>
                <T v="small">{x.n} ta bron</T>
              </Row>
            ))}
          </Glass>
        </>
      )}
    </Screen>
  );
}

function Kpi({ label, value, delta, icon, fmt, wide }: { label: string; value: number; delta?: number; icon: React.ComponentProps<typeof Ionicons>['name']; fmt?: (n: number) => string; wide?: boolean }) {
  const up = (delta ?? 0) >= 0;
  return (
    <View style={{ flexBasis: wide ? '100%' : '47%', flexGrow: 1, padding: 14, borderRadius: 16, borderWidth: 1, borderColor: c.line, backgroundColor: wide ? c.plumSoft : c.white }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <T v="small">{label}</T>
        <Ionicons name={icon} size={15} color={c.plum} />
      </Row>
      <Row gap={8} style={{ marginTop: 6, alignItems: 'flex-end' }}>
        <CountUp value={value} format={fmt} style={{ fontFamily: f.b, fontSize: wide ? 30 : 24, color: c.text }} />
        {delta !== undefined && (
          <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 4, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 99, backgroundColor: up ? '#E6F4EC' : '#FBEAEA' }}>
            <Ionicons name={up ? 'arrow-up' : 'arrow-down'} size={11} color={up ? c.ok : c.bad} />
            <Text style={{ fontFamily: f.s, fontSize: 11, color: up ? c.ok : c.bad }}>{Math.abs(delta)}%</Text>
          </View>
        )}
      </Row>
      {delta !== undefined && <T v="small" style={{ fontSize: 11, marginTop: 2 }}>oldingi davrga nisbatan</T>}
    </View>
  );
}

/** Maydonli chiziqli grafik (svg) */
export function AreaChart({ values, labels }: { values: number[]; labels: string[] }) {
  const [w, setW] = useState(0);
  const H = 150, pad = 6;
  const max = Math.max(1, ...values);
  const x = (i: number) => pad + (i * (w - pad * 2)) / Math.max(1, values.length - 1);
  const y = (v: number) => H - 8 - (v / max) * (H - 24);
  const line = values.map((v, i) => `${i ? 'L' : 'M'}${x(i)},${y(v)}`).join(' ');
  const every = Math.ceil(labels.length / 6);
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ marginTop: 10 }}>
      <Row style={{ justifyContent: 'space-between', marginBottom: 4 }}>
        <T v="small" style={{ fontSize: 11 }}>maks {compact(max)}</T>
        <T v="small" style={{ fontSize: 11 }}>jami {compact(values.reduce((a, b) => a + b, 0))}</T>
      </Row>
      {w > 0 && (
        <Svg width={w} height={H}>
          <Defs>
            <SvgGrad id="ar" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={c.plum} stopOpacity={0.22} />
              <Stop offset="1" stopColor={c.plum} stopOpacity={0} />
            </SvgGrad>
          </Defs>
          {[0.25, 0.5, 0.75].map((g) => <Rect key={g} x={0} y={H - 8 - g * (H - 24)} width={w} height={1} fill={c.line} />)}
          <Path d={`${line} L${x(values.length - 1)},${H - 8} L${x(0)},${H - 8} Z`} fill="url(#ar)" />
          <Path d={line} stroke={c.plum} strokeWidth={2.2} fill="none" strokeLinejoin="round" strokeLinecap="round" />
          {values.length > 0 && <Circle cx={x(values.length - 1)} cy={y(values[values.length - 1])} r={4} fill={c.plum} stroke="#fff" strokeWidth={2} />}
        </Svg>
      )}
      <Labels labels={labels} every={every} />
    </View>
  );
}

export function Columns({ values, labels, highlight = -1, every }: { values: number[]; labels: string[]; highlight?: number; every?: number }) {
  const max = Math.max(1, ...values);
  const ev = every ?? Math.ceil(labels.length / 7);
  return (
    <View style={{ marginTop: 6 }}>
      <View style={{ height: 120, flexDirection: 'row', alignItems: 'flex-end', gap: values.length > 20 ? 2 : 5 }}>
        {values.map((v, i) => (
          <View key={i} style={{ flex: 1, minWidth: 0, alignItems: 'center', justifyContent: 'flex-end', height: '100%' }}>
            {values.length <= 16 && v > 0 && <Text style={{ fontFamily: f.m, fontSize: 10, color: c.muted, marginBottom: 3 }}>{v}</Text>}
            <View style={{ width: '100%', height: `${Math.max(v ? 4 : 2, (v / max) * 88)}%`, borderRadius: 5, backgroundColor: i === highlight ? c.plum : v ? '#C99BD0' : c.card2 }} />
          </View>
        ))}
      </View>
      <Labels labels={labels} every={ev} />
    </View>
  );
}

function Labels({ labels, every }: { labels: string[]; every: number }) {
  return (
    <View style={{ flexDirection: 'row', marginTop: 6 }}>
      {labels.map((l, i) => (
        <View key={i} style={{ flex: 1, minWidth: 0, alignItems: 'center', overflow: 'visible' }}>
          {i % every === 0 && <Text style={{ width: 44, textAlign: 'center', fontFamily: f.m, fontSize: 10, color: c.dim }}>{l}</Text>}
        </View>
      ))}
    </View>
  );
}

function Donut({ parts }: { parts: { n: number; color: string }[] }) {
  const S = 112, R = 44, W = 14, C = 2 * Math.PI * R;
  const total = parts.reduce((s, p) => s + p.n, 0);
  let off = 0;
  return (
    <View style={{ width: S, height: S, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={S} height={S} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
        <Circle cx={S / 2} cy={S / 2} r={R} stroke={c.card2} strokeWidth={W} fill="none" />
        {total > 0 && parts.map((p, i) => {
          const len = (p.n / total) * C;
          const el = <Circle key={i} cx={S / 2} cy={S / 2} r={R} stroke={p.color} strokeWidth={W} fill="none" strokeDasharray={`${len} ${C - len}`} strokeDashoffset={-off} />;
          off += len;
          return el;
        })}
      </Svg>
      <Text style={{ fontFamily: f.b, fontSize: 22, color: c.text }}>{total}</Text>
      <Text style={{ fontFamily: f.m, fontSize: 11, color: c.muted }}>bron</Text>
    </View>
  );
}
