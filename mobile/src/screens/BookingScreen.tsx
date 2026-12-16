import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Badge, Button, Card, Chip, Divider, Header, Row, Screen, T } from '../components/ui';
import { roomById, venueById } from '../data/venues';
import {
  addDays,
  bookingBlockers,
  cancelTable,
  dailyStart,
  dayLabel,
  isDaily,
  isFree,
  isPeak,
  Occupancy,
  quote,
  RULES,
  seatsLeft,
  slotState,
  SlotState,
  som,
  startOfDay,
  venueHours,
} from '../logic/rules';
import { isActive, isFrozen } from '../logic/abonement';
import { nowMs } from '../logic/clock';
import { useServerConfig } from '../logic/config';
import { useApp } from '../store/AppStore';
import { useNav } from '../store/Nav';
import { colors, font, radius, space } from '../theme';

export function BookingScreen({ roomId, presetStart, presetHours }: { roomId: string; presetStart?: string; presetHours?: number }) {
  useServerConfig(); // demo rejimda bugungi yaqin vaqtlar ham ochiq bo'ladi
  const room = roomById(roomId);
  const venue = venueById(room.venueId);
  const daily = isDaily(room.type);
  const { occ: myOcc, bookings, balance, abonement, createBooking, level, loadOccupancy, coins } = useApp();
  const active = !!abonement && isActive(abonement);
  const nav = useNav();
  const { open, close } = venueHours(venue);

  const today = startOfDay(new Date(nowMs()));
  const days = useMemo(() => Array.from({ length: 21 }, (_, i) => addDays(today, i)).filter((d) => !(venue.closedDays ?? []).includes(d.getDay())).slice(0, 14), [today.getTime(), venue.closedDays?.join()]);
  // Qidiruvdagi vaqt filtridan kelgan bo'lsa — o'sha kun va soat oldindan tanlanadi
  const preset = presetStart ? new Date(presetStart) : null;
  const [day, setDay] = useState(() => (preset ? days.find((d) => d.getTime() === startOfDay(preset).getTime()) ?? days[0] : days[0]));
  const [hours, setHours] = useState(presetHours ?? (room.type === 'hall' ? 2 : 1));
  const [startHour, setStartHour] = useState<number | null>(preset && !daily ? preset.getHours() : null);
  const [payment, setPayment] = useState<'credit' | 'card' | 'coins'>(active && balance > 0 ? 'credit' : 'card');
  const [loading, setLoading] = useState(false);
  const [serverOcc, setServerOcc] = useState<Occupancy | null>(null);
  // Haqiqiy bandlik: boshqa mijozlar bronlari + hamkor bloklari (har 20 soniyada yangilanadi)
  useEffect(() => {
    let alive = true;
    const load = () => loadOccupancy(venue.id, day, addDays(day, 1)).then((o) => alive && setServerOcc(o));
    load();
    const iv = setInterval(load, 20_000);
    return () => {
      alive = false;
      clearInterval(iv);
    };
  }, [day.getTime(), bookings.length]);
  const occ: Occupancy = serverOcc ? { ...serverOcc, bookings: myOcc.bookings } : myOcc;

  const slots = useMemo(() => {
    const now = nowMs();
    const out: { h: number; free: boolean; peak: boolean; past: boolean; state: SlotState }[] = [];
    for (let h = open; h + hours <= close; h++) {
      const t = new Date(day.getTime() + h * 3600_000);
      const past = t.getTime() - now < RULES.minLeadHours * 3600_000;
      out.push({ h, peak: isPeak(t), past, free: !past && isFree(room, t, hours, occ), state: slotState(room, t, occ) });
    }
    return out;
  }, [day, hours, occ]);

  const start: Date | null = daily
    ? dailyStart(venue, day)
    : startHour !== null
      ? new Date(day.getTime() + startHour * 3600_000)
      : null;
  const effHours = daily && start ? close - start.getHours() : hours;
  const dailyFree = daily && start ? isFree(room, start, 1, occ) : false;
  const seats = room.type === 'hotdesk' && start ? seatsLeft(room, start, occ) : null;
  const q = start ? quote(room, start, effHours) : null;
  const blocker = start ? bookingBlockers(start, venue.id, bookings, level.maxActive) : null;
  const notEnough = payment === 'coins' && q ? (coins < Math.ceil(q.amount / 500) ? `Coin yetarli emas (${coins}). Hamjamiyatda faol bo'ling!` : null) : payment === 'credit' && q ? (!active ? 'Abonement yo\'q' : isFrozen(abonement) ? 'Abonement muzlatilgan' : balance < q.credits ? `Kirish yetarli emas (${balance})` : null) : null;
  const canBook = !!start && !!q && !blocker && !notEnough && (daily ? dailyFree : true);

  const submit = async () => {
    if (!start) return;
    setLoading(true);
    const res = await createBooking(room.id, start, effHours, payment);
    setLoading(false);
    if (!res.ok) {
      Alert.alert('Bron qilinmadi', res.error);
      loadOccupancy(venue.id, day, addDays(day, 1)).then(setServerOcc);
      return;
    }
    nav.replace(payment === 'card' ? { name: 'payment', bookingId: res.value.id } : { name: 'confirmed', bookingId: res.value.id });
  };

  return (
    <Screen
      header={<Header title="Bron" />}
      footer={
        <View>
          {q && (
            <Row style={{ justifyContent: 'space-between', marginBottom: 12 }}>
              <T v="small">Jami</T>
              <View style={{ alignItems: 'flex-end' }}>
                {q.discount > 0 && (
                  <T v="caption" style={{ textDecorationLine: 'line-through' }}>
                    {payment === 'credit' ? `${q.fullCredits} kirish` : som(q.fullAmount)}
                  </T>
                )}
                <Row gap={6}>
                  {q.discount > 0 && <Badge label={`−${q.discount}%`} color={colors.primaryDark} bg="#F6E9C8" />}
                  <T v="h2" style={{ color: colors.primary }}>
                    {payment === 'credit' ? `${q.credits} kirish` : som(q.amount)}
                  </T>
                </Row>
              </View>
            </Row>
          )}
          {(blocker || notEnough) && (
            <T v="small" style={{ color: colors.danger, marginBottom: 8 }}>
              {blocker ?? notEnough}
            </T>
          )}
          {notEnough && payment === 'credit' ? (
            <Button title={!active ? 'Abonement olish' : isFrozen(abonement) ? 'Abonementni boshqarish' : 'Tarifni oshirish'} onPress={() => (active ? nav.goTab('abonement') : nav.push({ name: 'buy' }))} />
          ) : (
            <Button
              title={payment === 'card' ? 'To\'lovga o\'tish' : payment === 'coins' ? 'Coin bilan bron qilish' : 'Kirish bilan bron qilish'}
              onPress={submit}
              disabled={!canBook}
              loading={loading}
            />
          )}
        </View>
      }
    >
      <Card>
        <T v="caption">{venue.name}</T>
        <T v="h2">{room.name}</T>
        <T v="small">
          {room.capacity} kishigacha · {room.equipment.slice(0, 3).join(' · ')}
        </T>
      </Card>

      <Step n={1} title="Sana" />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -space(2) }} contentContainerStyle={{ paddingHorizontal: space(2), gap: 8 }}>
        {days.map((d) => {
          const active = d.getTime() === day.getTime();
          const [wd, rest] = dayLabel(d).split(', ');
          return (
            <Pressable
              key={d.toISOString()}
              onPress={() => {
                setDay(d);
                setStartHour(null);
              }}
              style={[s.day, active && s.dayActive]}
            >
              <T v="caption" style={{ color: active ? 'rgba(255,255,255,0.8)' : colors.textMuted }}>
                {wd}
              </T>
              <T style={{ fontFamily: font.bold, fontSize: 20, color: active ? colors.white : colors.text }}>{d.getDate()}</T>
              <T v="caption" style={{ color: active ? 'rgba(255,255,255,0.8)' : colors.textMuted }}>
                {rest.split(' ')[1]}
              </T>
            </Pressable>
          );
        })}
      </ScrollView>

      {daily ? (
        <>
          <Step n={2} title="Kun bo'yi" />
          <Card>
            <Row style={{ justifyContent: 'space-between' }}>
              <T v="bodyStrong">
                {start ? `${String(start.getHours()).padStart(2, '0')}:00 – ${close}:00` : 'Bugun uchun kech'}
                {venue.open24 ? ' (24/7 kirish)' : ''}
              </T>
              {dailyFree ? (
                <Badge label={seats !== null ? `${seats} o'rin bo'sh` : "Bo'sh"} color={colors.free} bg={colors.freeSoft} />
              ) : (
                <Badge label="Joy yo'q" color={colors.busy} bg={colors.busySoft} />
              )}
            </Row>
            <T v="small" style={{ marginTop: 4 }}>
              Ish kunlari {room.type === 'office' ? '5' : '3'} kirish, dam olish kunlari {room.type === 'office' ? '4' : '2'} kirish.
            </T>
          </Card>
        </>
      ) : (
        <>
          <Step n={2} title="Davomiylik" />
          <Row style={{ flexWrap: 'wrap' }}>
            {[1, 2, 3, 4].map((h) => (
              <Chip
                key={h}
                label={`${h} soat`}
                active={hours === h}
                onPress={() => {
                  setHours(h);
                  setStartHour(null);
                }}
              />
            ))}
          </Row>

          <Step n={3} title="Boshlanish vaqti" />
          <Row gap={14} style={{ marginBottom: 10 }}>
            <Legend color={colors.white} border label="Bo'sh" />
            <Legend color={colors.fewSoft} label="Cho'qqi" />
            <Legend color={colors.busySoft} label="Band" />
          </Row>
          <View style={s.grid}>
            {slots.map((sl) => {
              const active = startHour === sl.h;
              return (
                <Pressable
                  key={sl.h}
                  disabled={!sl.free}
                  onPress={() => setStartHour(sl.h)}
                  style={[
                    s.slot,
                    sl.peak && { backgroundColor: colors.fewSoft },
                    !sl.free && { backgroundColor: colors.busySoft, borderColor: colors.busySoft },
                    active && { backgroundColor: colors.primary, borderColor: colors.primary },
                  ]}
                >
                  <T
                    v="smallStrong"
                    style={{
                      color: active ? colors.white : !sl.free ? colors.busy : colors.text,
                      textDecorationLine: !sl.free && !sl.past ? 'line-through' : 'none',
                    }}
                  >
                    {String(sl.h).padStart(2, '0')}:00
                  </T>
                </Pressable>
              );
            })}
          </View>
          {slots.every((x) => !x.free) && (
            <T v="small" style={{ marginTop: 8 }}>
              Bu kunda bo'sh vaqt yo'q. Boshqa kunni tanlang.
            </T>
          )}
        </>
      )}

      <Step n={daily ? 3 : 4} title="To'lov" />
      <View style={{ gap: 10 }}>
        <PayOption
          active={payment === 'credit'}
          onPress={() => setPayment('credit')}
          icon="wallet-outline"
          title="Kirish bilan"
          sub={active ? `Balans: ${balance} kirish${isFrozen(abonement) ? ' · muzlatilgan' : ''}` : 'Abonement oling — oyiga 225 000 so\'mdan'}
          right={q ? `${q.credits} kirish` : undefined}
        />
        <PayOption
          active={payment === 'card'}
          onPress={() => setPayment('card')}
          icon="card-outline"
          title="Karta (Uzcard, Humo)"
          sub="Click yoki Payme orqali, bir martalik"
          right={q ? som(q.amount) : undefined}
        />
        <PayOption
          active={payment === 'coins'}
          onPress={() => setPayment('coins')}
          icon="sparkles-outline"
          title="Coin bilan — bepul kirish"
          sub={`Hamjamiyatda yig'ilgan coinlar · balans: ${coins} coin`}
          right={q ? `${Math.max(1, Math.ceil(q.amount / 500))} coin` : undefined}
        />
      </View>

      {q && q.peakHours > 0 && !daily && (
        <Row style={{ marginTop: space(1.5), alignItems: 'flex-start' }}>
          <Ionicons name="flash-outline" size={16} color={colors.few} />
          <T v="caption" style={{ flex: 1 }}>
            {q.peakHours} soat cho'qqi vaqtiga to'g'ri keladi (10–13, 17–20). Bo'sh soatlar arzonroq.
          </T>
        </Row>
      )}

      <Card style={{ marginTop: space(2), backgroundColor: colors.primarySoft, shadowOpacity: 0 }}>
        <T v="smallStrong">Bekor qilish qoidasi</T>
        <Divider />
        {cancelTable.map((c) => (
          <Row key={c.label} style={{ justifyContent: 'space-between', paddingVertical: 2 }}>
            <T v="caption" style={{ color: colors.text }}>
              {c.label} oldin
            </T>
            <T v="caption" style={{ color: colors.text }}>
              kirish {c.creditPct}% · pul {c.moneyPct}%
            </T>
          </Row>
        ))}
        <T v="caption" style={{ marginTop: 8 }}>
          Bron vaqtidan 15 daqiqa o'tib QR tekshirilmasa — "kelmagan" deb belgilanadi.
        </T>
      </Card>
    </Screen>
  );
}

function Step({ n, title }: { n: number; title: string }) {
  return (
    <Row style={{ marginTop: space(3), marginBottom: space(1.5) }}>
      <View style={s.stepN}>
        <T style={{ color: colors.white, fontFamily: font.bold, fontSize: 12 }}>{n}</T>
      </View>
      <T v="h2">{title}</T>
    </Row>
  );
}

function Legend({ color, label, border }: { color: string; label: string; border?: boolean }) {
  return (
    <Row gap={6}>
      <View style={{ width: 14, height: 14, borderRadius: 4, backgroundColor: color, borderWidth: border ? 1 : 0, borderColor: colors.border }} />
      <T v="caption">{label}</T>
    </Row>
  );
}

function PayOption({ active, onPress, icon, title, sub, right }: { active: boolean; onPress: () => void; icon: any; title: string; sub: string; right?: string }) {
  return (
    <Pressable onPress={onPress} style={[s.pay, active && { borderColor: colors.primary, backgroundColor: colors.primarySoft }]}>
      <Ionicons name={active ? 'radio-button-on' : 'radio-button-off'} size={20} color={active ? colors.primary : colors.busy} />
      <Ionicons name={icon} size={20} color={colors.text} style={{ marginLeft: 10 }} />
      <View style={{ flex: 1, marginLeft: 10 }}>
        <T v="bodyStrong">{title}</T>
        <T v="caption">{sub}</T>
      </View>
      {right && <T v="smallStrong">{right}</T>}
    </Pressable>
  );
}

const s = StyleSheet.create({
  day: { width: 60, height: 76, borderRadius: radius.card, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  dayActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  slot: { width: '22.5%', height: 44, borderRadius: 10, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  stepN: { width: 22, height: 22, borderRadius: 11, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  pay: { flexDirection: 'row', alignItems: 'center', padding: space(1.5), borderRadius: radius.card, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.white },
});
