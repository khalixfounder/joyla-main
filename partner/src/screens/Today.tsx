import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import { Alert, Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { Booking, api, dateShort, hhmm, payLabel, som, statusInfo } from '../api';
import { CountUp, PulseDot, Rise, Shimmer } from '../motion';
import { useLoad, useSession } from '../store';
import { c, f, sp } from '../theme';
import { Badge, Button, Empty, Glass, Input, Row, Screen, Section, Sheet, T } from '../ui';
import { AreaChart, Columns } from './Reports';

const reasons = ["Xona ta'mirda", 'Texnik nosozlik', "Ikki marta band bo'lib qolgan", 'Yopiq tadbir'];

export function VenueSwitcher() {
  const { venues, venue, setVenue } = useSession();
  const [open, setOpen] = useState(false);
  if (!venue) return null;
  return (
    <>
      <Pressable onPress={() => setOpen(true)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 14, backgroundColor: c.card, borderWidth: 1, borderColor: c.line }}>
        <Ionicons name="business" size={14} color={c.orchid} />
        <T v="strong" style={{ fontSize: 13 }} numberOfLines={1}>{venue.name.replace('C Space ', '')}</T>
        {venues.length > 1 && <Ionicons name="chevron-down" size={14} color={c.muted} />}
      </Pressable>
      <Sheet visible={open && venues.length > 1} onClose={() => setOpen(false)} title="Filial">
        <ScrollView style={{ maxHeight: 420 }}>
          {venues.map((v) => (
            <Pressable key={v.id} onPress={() => { setVenue(v.id); setOpen(false); }} style={{ padding: 14, borderRadius: 14, backgroundColor: v.id === venue.id ? c.plum + '33' : 'transparent', marginBottom: 4 }}>
              <T v="strong">{v.name}</T>
              <T v="caption">{v.district || v.address} · {v.status === 'active' ? 'onlayn bron' : v.status === 'pending' ? 'tekshiruvda' : 'yopiq'}</T>
            </Pressable>
          ))}
        </ScrollView>
      </Sheet>
    </>
  );
}

function Countdown({ until }: { until: string }) {
  const [, tick] = useState(0);
  React.useEffect(() => {
    const t = setInterval(() => tick((x) => x + 1), 1000);
    return () => clearInterval(t);
  }, []);
  const s = Math.max(0, Math.floor((+new Date(until) - Date.now()) / 1000));
  return <Badge label={`${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`} color={s < 180 ? c.bad : c.warn} icon="time-outline" />;
}

export function TodayScreen() {
  const { venue } = useSession();
  const from = new Date(); from.setHours(0, 0, 0, 0);
  const to = new Date(from.getTime() + 864e5 * 7);
  const q = useLoad<Booking[]>(venue ? `/booking/partner/bookings?venueId=${venue.id}&from=${from.toISOString()}&to=${to.toISOString()}` : null, 8000);
  const [rejectFor, setRejectFor] = useState<Booking | null>(null);
  const [custom, setCustom] = useState('');
  const [busy, setBusy] = useState<string | null>(null);

  const act = async (b: Booking, action: string, body?: object) => {
    setBusy(b.id + action);
    try {
      await api(`/booking/partner/bookings/${b.id}/${action}`, { method: 'POST', body });
      await q.reload();
    } catch (e) {
      Alert.alert('Bajarilmadi', (e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const list = q.data ?? [];
  const isToday = (b: Booking) => new Date(b.start).toDateString() === new Date().toDateString();
  const today = list.filter(isToday);
  const pending = list.filter((b) => b.status === 'pending');
  const inside = today.filter((b) => b.status === 'checked_in').length;
  const expected = today.filter((b) => b.status === 'confirmed').length;
  const upcoming = list.filter((b) => !isToday(b) && ['confirmed', 'pending'].includes(b.status));
  const hour = new Date().getHours();

  return (
    <Screen kicker={hour < 12 ? 'Xayrli tong' : hour < 18 ? 'Xayrli kun' : 'Xayrli kech'} title="Bugun" right={<VenueSwitcher />}
      refresh={<RefreshControl refreshing={q.refreshing} onRefresh={() => q.reload(true)} tintColor={c.orchid} />}>
      <Rise delay={80}>
        <Row gap={12}>
          {[['Jami bron', today.length, c.orchid], ['Ichkarida', inside, c.ok], ['Kutilmoqda', expected, c.gold]].map(([l, v, col], i) => (
            <Glass key={l as string} style={{ flex: 1, padding: 16 }}>
              <CountUp value={v as number} style={{ fontFamily: f.b, fontSize: 30, color: col as string, letterSpacing: -1 }} />
              <T v="caption" style={{ marginTop: 2 }}>{l as string}</T>
            </Glass>
          ))}
        </Row>
      </Rise>

      <Rise delay={140}><WeekPulse /></Rise>

      {pending.length > 0 && <Section title="Tasdiq kutmoqda" right={<Row gap={2}><PulseDot color={c.warn} size={6} /><T v="caption" style={{ color: c.warn }}>{pending.length} ta</T></Row>} />}
      {!q.data && <Shimmer height={120} />}
      {pending.map((b, i) => (
        <Rise key={b.id} delay={i * 60} style={{ marginBottom: 12 }}>
          <Glass glow={c.warn}>
            <Row style={{ justifyContent: 'space-between' }}>
              <T v="h2">#{b.number} · {b.roomName}</T>
              {b.pendingUntil && <Countdown until={b.pendingUntil} />}
            </Row>
            <T v="small" style={{ marginTop: 4 }}>{b.clientName} · {dateShort(b.start)}–{hhmm(b.end)}</T>
            <T v="small">{payLabel(b)}</T>
            <Row style={{ marginTop: 14 }}>
              <Button title="Tasdiqlash" icon="checkmark" small style={{ flex: 1 }} loading={busy === b.id + 'confirm'} onPress={() => act(b, 'confirm')} />
              <Button title="Rad etish" kind="ghost" small style={{ flex: 1 }} onPress={() => setRejectFor(b)} />
            </Row>
          </Glass>
        </Rise>
      ))}

      <Section title="Bugungi jadval" />
      {q.data && today.length === 0 && <Empty icon="calendar-outline" title="Bugun bron yo'q" text="Mijozlar band qilishi bilan shu yerda paydo bo'ladi." />}
      <View style={{ gap: 12 }}>
        {today.map((b, i) => {
          const st = statusInfo[b.status];
          const t = Date.now();
          const canCheckIn = b.status === 'confirmed' && t >= +new Date(b.start) - 30 * 60e3 && t <= +new Date(b.end);
          const canNoShow = b.status === 'confirmed' && t > +new Date(b.start) + 15 * 60e3;
          return (
            <Rise key={b.id} delay={i * 50}>
              <Glass>
                <Row style={{ alignItems: 'flex-start' }}>
                  <View style={{ width: 58, alignItems: 'center', paddingVertical: 4, borderRightWidth: 1, borderRightColor: c.line, marginRight: 4 }}>
                    <T style={{ fontFamily: f.b, fontSize: 17, color: c.text }}>{hhmm(b.start)}</T>
                    <T v="caption">{hhmm(b.end)}</T>
                  </View>
                  <View style={{ flex: 1, gap: 4 }}>
                    <T v="strong">{b.roomName}</T>
                    <T v="caption">#{b.number} · {b.clientName} · {payLabel(b)}</T>
                    <Row gap={6}>
                      <Badge label={st.label} color={st.color} />
                      {b.status === 'confirmed' && b.arrivedAt && <Badge label={`Keldim · ${hhmm(b.arrivedAt)}`} color={c.ok} icon="happy-outline" />}
                    </Row>
                  </View>
                </Row>
                {(canCheckIn || canNoShow) && (
                  <Row style={{ marginTop: 12 }}>
                    {canCheckIn && <Button title="Kirdi" icon="log-in-outline" small style={{ flex: 1 }} loading={busy === b.id + 'checkin'} onPress={() => act(b, 'checkin')} />}
                    {canNoShow && (
                      <Button title="Kelmadi" kind="danger" small style={{ flex: 1 }} onPress={() => Alert.alert('Kelmadi', 'Kirish qaytarilmaydi, mijoz davomat bali pasayadi. Sizga to\'lanadi.', [{ text: 'Bekor', style: 'cancel' }, { text: 'Belgilash', style: 'destructive', onPress: () => act(b, 'noshow') }])} />
                    )}
                  </Row>
                )}
              </Glass>
            </Rise>
          );
        })}
      </View>

      {upcoming.length > 0 && (
        <>
          <Section title="Keyingi kunlar" />
          <Glass style={{ paddingVertical: 6 }}>
            {upcoming.slice(0, 8).map((b, i) => (
              <Row key={b.id} style={{ paddingVertical: 10, borderTopWidth: i ? 1 : 0, borderTopColor: c.line }}>
                <View style={{ flex: 1 }}>
                  <T v="strong" style={{ fontSize: 14 }}>{dateShort(b.start)} · {b.roomName}</T>
                  <T v="caption">#{b.number} · {b.clientName}</T>
                </View>
                <Badge label={statusInfo[b.status].label} color={statusInfo[b.status].color} />
              </Row>
            ))}
          </Glass>
        </>
      )}
      {q.error && <T v="small" style={{ color: c.bad, marginTop: sp(2) }}>{q.error}</T>}

      <Sheet visible={!!rejectFor} onClose={() => setRejectFor(null)} title={`#${rejectFor?.number ?? ''} ni rad etish`}>
        <View style={{ gap: 8, marginBottom: 14 }}>
          {reasons.map((r) => <Button key={r} title={r} kind="ghost" small onPress={() => { const b = rejectFor!; setRejectFor(null); act(b, 'reject', { reason: r }); }} />)}
        </View>
        <Input placeholder="Boshqa sabab" value={custom} onChangeText={setCustom} />
        <Button title="Rad etish" kind="danger" disabled={custom.trim().length < 3} onPress={() => { const b = rejectFor!; setRejectFor(null); act(b, 'reject', { reason: custom.trim() }); setCustom(''); }} />
      </Sheet>
    </Screen>
  );
}

/** Oxirgi 7 kun: sof daromad grafigi, bronlar va soatlar bo'yicha bandlik */
function WeekPulse() {
  const { venue } = useSession();
  const [now] = useState(() => Date.now());
  const from = new Date(now - 7 * 864e5);
  from.setHours(0, 0, 0, 0);
  // Bugungi bronlar to'liq kiradi (yuqoridagi "Jami bron" bilan bir xil son)
  const dayEnd = new Date(now);
  dayEnd.setHours(23, 59, 59, 999);
  const bq = useLoad<Booking[]>(venue ? `/booking/partner/bookings?venueId=${venue.id}&from=${from.toISOString()}&to=${dayEnd.toISOString()}` : null, 60000);
  const fq = useLoad<{ earnings: { net: number; at: string }[] }>(venue ? `/payment/partner/finance?venueId=${venue.id}&from=${from.toISOString()}` : null, 60000);
  const r = useMemo(() => {
    if (!bq.data || !fq.data) return null;
    const days = Array.from({ length: 7 }, (_, i) => new Date(from.getTime() + (i + 1) * 864e5));
    const key = (d: Date | string) => new Date(d).toDateString();
    const live = bq.data.filter((b) => !['cancelled', 'rejected', 'expired', 'hold'].includes(b.status));
    const rev = days.map((d) => fq.data!.earnings.filter((e) => key(e.at) === key(d)).reduce((x, e) => x + e.net, 0));
    const hours = Array.from({ length: 15 }, (_, i) => live.filter((b) => new Date(b.start).getHours() === i + 8).length);
    const members = live.filter((b) => (b as Booking & { member?: boolean }).member).length;
    return {
      rev, hours, total: rev.reduce((a, b) => a + b, 0), count: live.length,
      members: live.length ? Math.round((members / live.length) * 100) : 0,
      labels: days.map((d) => ['Ya', 'Du', 'Se', 'Ch', 'Pa', 'Ju', 'Sh'][d.getDay()]),
      peak: hours.indexOf(Math.max(...hours)),
    };
  }, [bq.data, fq.data]);
  if (!venue) return null;
  return (
    <>
      <Section title="So'nggi 7 kun" />
      {!r ? <Shimmer height={220} /> : (
        <Glass>
          <Row style={{ justifyContent: 'space-between', alignItems: 'flex-end' }}>
            <View>
              <T v="caption">Sof daromad</T>
              <CountUp value={r.total} format={som} style={{ fontFamily: f.b, fontSize: 24, color: c.text, letterSpacing: -0.5 }} />
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <T v="caption">{r.count} bron · obunachilar {r.members}%</T>
            </View>
          </Row>
          <AreaChart values={r.rev} labels={r.labels} />
          <View style={{ height: 1, backgroundColor: c.line, marginVertical: 14 }} />
          <Row style={{ justifyContent: 'space-between' }}>
            <T v="strong" style={{ fontSize: 14 }}>Soatlar bo'yicha bandlik</T>
            {r.hours[r.peak] > 0 && <Badge label={`Cho'qqi ${r.peak + 8}:00`} color={c.orchid} icon="flash-outline" />}
          </Row>
          <Columns values={r.hours} labels={r.hours.map((_, i) => `${i + 8}`)} highlight={r.hours[r.peak] > 0 ? r.peak : -1} every={2} />
        </Glass>
      )}
    </>
  );
}
