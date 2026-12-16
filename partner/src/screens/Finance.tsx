import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import { RefreshControl, View } from 'react-native';
import { compact, dateShort, som } from '../api';
import { CountUp, Rise, Shimmer, Shine } from '../motion';
import { useLoad, useSession } from '../store';
import { c, f, grad, sp } from '../theme';
import { Badge, Empty, Glass, Row, Screen, Section, T } from '../ui';
import { VenueSwitcher } from './Today';

interface Fin {
  summary: { visits: number; credits: number; gross: number; commission: number; net: number; unpaid: number; unpaidCount: number };
  earnings: { id: string; number: number; payment: string; credits: number; gross: number; commission: number; net: number; at: string; payoutId?: string }[];
  payouts: { id: string; amount: number; count: number; status: string; createdAt: string; paidAt?: string; bankRef?: string }[];
  nextPayout: string;
  creditValue: number;
}

export function FinanceScreen() {
  return <FinanceBody />;
}

export function FinanceBody({ top }: { top?: React.ReactNode }) {
  const { venue } = useSession();
  const q = useLoad<Fin>(venue ? `/payment/partner/finance?venueId=${venue.id}` : null, 10000);
  const d = q.data;
  const M = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];
  const np = d ? new Date(d.nextPayout) : null;

  return (
    <Screen kicker={top ? 'Hisobot' : 'Daromad'} title="Moliya" right={<VenueSwitcher />} refresh={<RefreshControl refreshing={q.refreshing} onRefresh={() => q.reload(true)} tintColor={c.orchid} />}>
      {top}
      {!d ? <Shimmer height={200} /> : (
        <>
          <Rise>
            <View style={{ borderRadius: 18, overflow: 'hidden' }}>
              <View style={{ padding: sp(3), backgroundColor: c.plumSoft }}>
                <T v="kicker">To'lanadi</T>
                <CountUp value={d.summary.unpaid} format={(n) => som(n)} style={{ fontFamily: f.b, fontSize: 36, color: c.text, letterSpacing: -1.2, marginTop: 8 }} />
                <Row style={{ marginTop: 10 }} gap={8}>
                  <Ionicons name="calendar-outline" size={15} color={c.gold} />
                  <T v="small" style={{ color: c.gold }}>{np ? `${np.getDate()}-${M[np.getMonth()]} · bank o'tkazmasi` : ''}</T>
                </Row>
              </View>
            </View>
          </Rise>
          <Rise delay={100}>
            <Row gap={12} style={{ marginTop: sp(2) }}>
              {[['Tashrif', d.summary.visits], ['Kirish', d.summary.credits], ['Jami (net)', d.summary.net]].map(([l, v], i) => (
                <Glass key={l as string} style={{ flex: 1, padding: 14 }}>
                  <CountUp value={v as number} format={i === 2 ? compact : undefined} style={{ fontFamily: f.b, fontSize: 22, color: c.text }} />
                  <T v="caption">{l as string}</T>
                </Glass>
              ))}
            </Row>
          </Rise>

          <Section title="Hisob-kitob" />
          <Rise delay={160}>
            <Glass>
              {[
                [`Kirish bronlar (${d.summary.credits} × ${som(d.creditValue)})`, som(d.earnings.filter((e) => e.payment === 'credit').reduce((s, e) => s + e.gross, 0))],
                ["Karta bilan to'lovlar", som(d.earnings.filter((e) => e.payment === 'card').reduce((s, e) => s + e.gross, 0))],
                [`Joyla komissiyasi (${venue ? Math.round(venue.commission.credit * 100) : 20}% / ${venue ? Math.round(venue.commission.card * 100) : 15}%)`, `−${som(d.summary.commission)}`],
              ].map(([k, v], i) => (
                <Row key={k} style={{ justifyContent: 'space-between', paddingVertical: 8 }}>
                  <T v="small" style={{ flex: 1, color: i === 2 ? c.dim : c.muted }}>{k}</T>
                  <T v="strong" style={{ color: i === 2 ? c.dim : c.text }}>{v}</T>
                </Row>
              ))}
              <View style={{ height: 1, backgroundColor: c.line, marginVertical: 8 }} />
              <Row style={{ justifyContent: 'space-between' }}>
                <T v="h2">Sizga</T>
                <T v="h2" style={{ color: c.gold }}>{som(d.summary.net)}</T>
              </Row>
              <T v="caption" style={{ marginTop: 10 }}>Kelmagan (no-show) bronlar ham to'lanadi. Mijoz bekor qilsa — qaytarish qoidasiga ko'ra.</T>
            </Glass>
          </Rise>

          <Section title="O'tkazmalar" />
          {d.payouts.length === 0 ? <Empty icon="card-outline" title="Hali o'tkazma yo'q" text="Joyla har oyning 5-sanasida yig'ilgan summani o'tkazadi." /> : (
            <Glass style={{ paddingVertical: 6 }}>
              {d.payouts.map((p, i) => (
                <Row key={p.id} style={{ paddingVertical: 12, borderTopWidth: i ? 1 : 0, borderTopColor: c.line }}>
                  <View style={{ width: 38, height: 38, borderRadius: 12, overflow: 'hidden' }}>
                    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F8F1E1' }}><Ionicons name="arrow-down" size={18} color={c.gold} /></View>
                  </View>
                  <View style={{ flex: 1 }}>
                    <T v="strong">{som(p.amount)}</T>
                    <T v="caption">{dateShort(p.paidAt ?? p.createdAt)} · {p.count} tashrif {p.bankRef ? `· ${p.bankRef}` : ''}</T>
                  </View>
                  <Badge label={p.status === 'paid' ? "O'tkazildi" : 'Jarayonda'} color={p.status === 'paid' ? c.ok : c.warn} />
                </Row>
              ))}
            </Glass>
          )}

          <Section title="Tashriflar" />
          {d.earnings.length === 0 ? <Empty icon="receipt-outline" title="Hozircha tashrif yo'q" text="Mijoz QR orqali kirishi bilan daromad shu yerda paydo bo'ladi." /> : (
            <Glass style={{ paddingVertical: 6 }}>
              {d.earnings.slice(0, 30).map((e, i) => (
                <Row key={e.id} style={{ paddingVertical: 10, borderTopWidth: i ? 1 : 0, borderTopColor: c.line }}>
                  <View style={{ flex: 1 }}>
                    <T v="strong" style={{ fontSize: 14 }}>Bron #{e.number}</T>
                    <T v="caption">{dateShort(e.at)} · {e.payment === 'credit' ? `${e.credits} kirish` : 'karta'}</T>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <T v="strong" style={{ fontSize: 14 }}>+{som(e.net)}</T>
                    <T v="caption" style={{ color: e.payoutId ? c.ok : c.dim }}>{e.payoutId ? "to'langan" : 'kutilmoqda'}</T>
                  </View>
                </Row>
              ))}
            </Glass>
          )}
        </>
      )}
      {q.error && <T v="small" style={{ color: c.bad, marginTop: sp(2) }}>{q.error}</T>}
    </Screen>
  );
}
