import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { useEffect, useRef, useState } from 'react';
import { Alert, Animated, Easing, Linking, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Countdown, DynamicQR, Input, PayOtpSheet, Segment, Sheet } from '../components/more';
import { Badge, Button, Card, Divider, Empty, Header, IconName, Row, Screen, Stars, T } from '../components/ui';
import { Booking, BookingStatus, SavedCard } from '../data/types';
import { roomById, venueById } from '../data/venues';
import { nowMs } from '../logic/clock';
import { dayLabel, ddmm, hhmm, MONTHS, refundRule, RULES, som } from '../logic/rules';
import { Tx, useApp } from '../store/AppStore';
import { useNav } from '../store/Nav';
import { colors, font, radius, space } from '../theme';
import { useServerConfig } from '../logic/config';

export const statusMap: Record<BookingStatus, { label: string; color: string; bg: string; icon: IconName }> = {
  hold: { label: 'To\'lov kutilmoqda', color: colors.few, bg: colors.fewSoft, icon: 'card-outline' },
  pending: { label: 'Tasdiq kutilmoqda', color: colors.few, bg: colors.fewSoft, icon: 'hourglass-outline' },
  confirmed: { label: 'Tasdiqlangan', color: colors.free, bg: colors.freeSoft, icon: 'checkmark-circle' },
  checked_in: { label: 'Kelgan', color: colors.primary, bg: colors.primarySoft, icon: 'enter-outline' },
  completed: { label: 'Yakunlangan', color: colors.textMuted, bg: colors.busySoft, icon: 'flag-outline' },
  no_show: { label: 'Kelmagan', color: colors.danger, bg: '#FBE7E7', icon: 'close-circle' },
  cancelled: { label: 'Bekor qilingan', color: colors.busy, bg: colors.busySoft, icon: 'ban-outline' },
  rejected: { label: 'Rad etilgan', color: colors.danger, bg: '#FBE7E7', icon: 'alert-circle' },
  expired: { label: 'Muddati o\'tgan', color: colors.busy, bg: colors.busySoft, icon: 'time-outline' },
};

export const when = (b: Booking) => {
  const s = new Date(b.start);
  return `${dayLabel(s)}, ${hhmm(s)}–${hhmm(new Date(b.end))}`;
};

// ---------- To'lov (TZ 11.1–11.2, ekran 11) ----------
const providers: { id: string; label: string; sub: string; icon: IconName }[] = [
  { id: 'Click', label: 'Click', sub: 'Uzcard, Humo', icon: 'phone-portrait-outline' },
  { id: 'Payme', label: 'Payme', sub: 'Uzcard, Humo, Visa', icon: 'wallet-outline' },
];

export function PaymentScreen({ bookingId }: { bookingId: string }) {
  const { bookings, cards, checkoutBooking, cancelBooking, saveCard } = useApp();
  const [tx, setTx] = useState<Tx | null>(null);
  const nav = useNav();
  const b = bookings.find((x) => x.id === bookingId);
  const [provider, setProvider] = useState('Click');
  const [card, setCard] = useState<SavedCard | null>(cards[0] ?? null);
  const [loading, setLoading] = useState(false);
  const [newCard, setNewCard] = useState('');

  if (!b) return <Screen header={<Header title="To'lov" />}>{null}</Screen>;
  const v = venueById(b.venueId);
  const expired = b.status !== 'hold';

  const startPay = async () => {
    setLoading(true);
    const r = await checkoutBooking(b.id, provider);
    setLoading(false);
    if (!r.ok) return Alert.alert('To\'lov boshlanmadi', r.error);
    setTx(r.value);
  };
  const paid = () => {
    setTx(null);
    if (!card && newCard.length >= 16) saveCard({ id: Math.random().toString(36).slice(2), mask: `8600 •••• ${newCard.slice(-4)}`, brand: 'Uzcard' });
    nav.replace({ name: 'confirmed', bookingId: b.id });
  };

  return (
    <Screen
      header={<Header title="To'lov" />}
      footer={
        expired ? (
          <Button title="Qaytadan bron qilish" onPress={() => nav.replace({ name: 'booking', roomId: b.roomId })} />
        ) : (
          <View>
            <Row style={{ justifyContent: 'space-between', marginBottom: 12 }}>
              <T v="small">To'lanadi</T>
              <T v="h2" style={{ color: colors.primary }}>
                {som(b.amount)}
              </T>
            </Row>
            <Button title={`${provider} orqali to'lash`} onPress={startPay} loading={loading} disabled={!card && newCard.replace(/\D/g, '').length < 16} />
          </View>
        )
      }
    >
      {!expired && b.holdUntil && (
        <Card style={{ backgroundColor: colors.fewSoft, shadowOpacity: 0 }}>
          <Row>
            <Ionicons name="time-outline" size={20} color={colors.few} />
            <T v="small" style={{ flex: 1, color: colors.text }}>
              Joy siz uchun saqlanmoqda
            </T>
            <Countdown until={b.holdUntil} />
          </Row>
        </Card>
      )}
      {expired && (
        <Card style={{ backgroundColor: colors.busySoft, shadowOpacity: 0 }}>
          <T v="smallStrong">Bron holati: {statusMap[b.status].label}</T>
          <T v="caption">To'lov {RULES.holdMinutes} daqiqada o'tmadi, joy bo'shatildi.</T>
        </Card>
      )}

      <Card style={{ marginTop: space(2) }}>
        <T v="caption">Bron #{b.number}</T>
        <T v="bodyStrong">{v.name}</T>
        <T v="small">
          {roomById(b.roomId).name} · {when(b)}
        </T>
        <Divider />
        <Row style={{ justifyContent: 'space-between' }}>
          <T v="small">Kirish narxi</T>
          <T v="smallStrong">{som(b.fullAmount ?? b.amount)}</T>
        </Row>
        {!!b.discount && (b.fullAmount ?? 0) > b.amount && (
          <Row style={{ justifyContent: 'space-between', marginTop: 4 }}>
            <T v="small">Obuna chegirmasi (−{b.discount}%)</T>
            <T v="smallStrong" style={{ color: colors.free }}>−{som((b.fullAmount ?? 0) - b.amount)}</T>
          </Row>
        )}
        <Row style={{ justifyContent: 'space-between', marginTop: 4 }}>
          <T v="small">Xizmat haqi</T>
          <T v="smallStrong">0 so'm</T>
        </Row>
        <T v="caption" style={{ marginTop: 6 }}>
          Yashirin to'lov yo'q. Narx hamkor narxidan yuqori emas.
        </T>
      </Card>

      <T v="h2" style={{ marginTop: space(3), marginBottom: space(1.5) }}>
        Provayder
      </T>
      <View style={{ gap: 10 }}>
        {providers.map((p) => (
          <Pressable key={p.id} onPress={() => setProvider(p.id)} style={[s.opt, provider === p.id && s.optActive]}>
            <Ionicons name={provider === p.id ? 'radio-button-on' : 'radio-button-off'} size={20} color={provider === p.id ? colors.primary : colors.busy} />
            <Ionicons name={p.icon} size={20} color={colors.text} style={{ marginLeft: 10 }} />
            <View style={{ flex: 1, marginLeft: 10 }}>
              <T v="bodyStrong">{p.label}</T>
              <T v="caption">{p.sub}</T>
            </View>
          </Pressable>
        ))}
      </View>

      <T v="h2" style={{ marginTop: space(3), marginBottom: space(1.5) }}>
        Karta
      </T>
      <View style={{ gap: 10 }}>
        {cards.map((c) => (
          <Pressable key={c.id} onPress={() => setCard(c)} style={[s.opt, card?.id === c.id && s.optActive]}>
            <Ionicons name={card?.id === c.id ? 'radio-button-on' : 'radio-button-off'} size={20} color={card?.id === c.id ? colors.primary : colors.busy} />
            <Ionicons name="card" size={20} color={colors.primaryDark} style={{ marginLeft: 10 }} />
            <T v="bodyStrong" style={{ flex: 1, marginLeft: 10 }}>
              {c.brand} {c.mask}
            </T>
          </Pressable>
        ))}
        <Pressable onPress={() => setCard(null)} style={[s.opt, !card && s.optActive]}>
          <Ionicons name={!card ? 'radio-button-on' : 'radio-button-off'} size={20} color={!card ? colors.primary : colors.busy} />
          <Ionicons name="add-circle-outline" size={20} color={colors.text} style={{ marginLeft: 10 }} />
          <T v="bodyStrong" style={{ flex: 1, marginLeft: 10 }}>
            Yangi karta
          </T>
        </Pressable>
        {!card && (
          <Input
            label="Karta raqami"
            icon="card-outline"
            keyboardType="number-pad"
            placeholder="8600 0000 0000 0000"
            value={newCard.replace(/(\d{4})(?=\d)/g, '$1 ')}
            onChangeText={(t) => setNewCard(t.replace(/\D/g, '').slice(0, 16))}
          />
        )}
      </View>

      {!expired && (
        <Button title="Bronni bekor qilish" kind="ghost" onPress={async () => { const r = await cancelBooking(b.id); if (!r.ok) return Alert.alert('Xato', r.error); nav.pop(); }} style={{ marginTop: space(1) }} />
      )}

      <PayOtpSheet tx={tx} onClose={() => setTx(null)} onDone={paid} />
    </Screen>
  );
}

// ---------- Tasdiq ekrani (TZ 5.1-6, 21.3) ----------
/** Tasdiq belgisi: prujinali paydo bo'lish + tarqaluvchi halqalar */
function SuccessMark({ pending }: { pending: boolean }) {
  const pop = useRef(new Animated.Value(0)).current;
  const ring = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Haptics.notificationAsync(pending ? Haptics.NotificationFeedbackType.Warning : Haptics.NotificationFeedbackType.Success).catch(() => {});
    Animated.spring(pop, { toValue: 1, useNativeDriver: true, speed: 9, bounciness: 14 }).start();
    const loop = Animated.loop(Animated.timing(ring, { toValue: 1, duration: 1800, easing: Easing.out(Easing.cubic), useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [pop, ring, pending]);
  const bg = pending ? colors.few : colors.free;
  return (
    <View style={{ alignItems: 'center', justifyContent: 'center', width: 140, height: 140 }}>
      {[0, 0.5].map((off) => {
        const t = Animated.modulo(Animated.add(ring, off), 1);
        return (
          <Animated.View
            key={off}
            style={{ position: 'absolute', width: 72, height: 72, borderRadius: 36, borderWidth: 2, borderColor: bg, opacity: t.interpolate({ inputRange: [0, 1], outputRange: [0.7, 0] }), transform: [{ scale: t.interpolate({ inputRange: [0, 1], outputRange: [1, 1.9] }) }] }}
          />
        );
      })}
      <Animated.View style={[s.check, { backgroundColor: bg, transform: [{ scale: pop }, { rotate: pop.interpolate({ inputRange: [0, 1], outputRange: ['-30deg', '0deg'] }) }] }]}>
        <Ionicons name={pending ? 'hourglass-outline' : 'checkmark'} size={34} color={colors.white} />
      </Animated.View>
    </View>
  );
}

export function ConfirmedScreen({ bookingId }: { bookingId: string }) {
  const { bookings } = useApp();
  const nav = useNav();
  const b = bookings.find((x) => x.id === bookingId);
  if (!b) return <Screen header={<Header title="Bron" />}><Empty icon="calendar-outline" title="Bron topilmadi" text="Bron ro'yxati yangilanmoqda. Bronlar bo'limini oching." /></Screen>;
  const v = venueById(b.venueId);
  const r = roomById(b.roomId);
  const pending = b.status === 'pending';
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.primaryDark }}>
      <View style={{ flex: 1, padding: space(3), justifyContent: 'center' }}>
        <View style={{ alignItems: 'center' }}>
          <SuccessMark pending={pending} />
          <T style={{ color: colors.white, fontFamily: font.semibold, fontSize: 24, marginTop: space(2) }}>{pending ? 'Bron yuborildi' : 'Bron tasdiqlandi'}</T>
          <T style={{ color: 'rgba(255,255,255,0.75)', marginTop: 4, fontFamily: font.regular, textAlign: 'center' }}>
            {pending ? `Hamkor ${RULES.partnerConfirmMinutes} daqiqa ichida tasdiqlaydi. Javob bo'lmasa — to'liq qaytaramiz.` : `Bron #${b.number}`}
          </T>
        </View>
        <View style={s.ticket}>
          {pending ? (
            <Row style={{ justifyContent: 'center' }}>
              <T v="small">Tasdiq kutilmoqda:</T>
              {b.pendingUntil && <Countdown until={b.pendingUntil} />}
            </Row>
          ) : b.arrivedAt ? (
            <DynamicQR booking={b} size={170} />
          ) : (
            <View style={{ alignItems: 'center', gap: 6 }}>
              <Ionicons name="scan-circle-outline" size={44} color={colors.primary} />
              <T v="smallStrong" style={{ textAlign: 'center' }}>Joyga yetib kelgach "Keldim" ni bosing</T>
              <T v="caption" style={{ textAlign: 'center' }}>Face-controldan so'ng QR kod ochiladi. 30 daqiqa oldin eslatamiz.</T>
            </View>
          )}
          <Divider />
          <T v="bodyStrong">{v.name}</T>
          <T v="small">{r.name}</T>
          <T v="smallStrong" style={{ marginTop: 6 }}>
            {when(b)}
          </T>
          <T v="small">{v.address}</T>
          <T v="small">
            Hamkor: {v.phone} · {v.hours}
          </T>
          <Row style={{ marginTop: 6 }}>
            <Badge label={b.payment === 'credit' ? `${b.credits} kirish` : som(b.amount)} icon={b.payment === 'credit' ? 'wallet-outline' : 'card-outline'} />
          </Row>
        </View>
        <Button title="Yo'l ko'rsatish" icon="navigate" onPress={() => nav.push({ name: 'route', venueId: v.id })} style={{ marginTop: space(2), backgroundColor: colors.accent }} />
        <Button title="Mening bronlarim" kind="onDark" onPress={() => nav.goTab('bookings')} style={{ marginTop: space(1.5) }} />
        <T style={{ color: 'rgba(255,255,255,0.7)', textAlign: 'center', fontFamily: font.regular, fontSize: 12 }}>
          Eslatma 24 soat, 2 soat va 30 daqiqa oldin keladi
        </T>
      </View>
    </SafeAreaView>
  );
}

// ---------- Mening bronlarim (ekran 13) ----------
export function BookingsScreen() {
  const { bookings } = useApp();
  const nav = useNav();
  const [tab, setTab] = useState<'active' | 'history'>('active');
  const t = nowMs();
  const mine = bookings.filter((b) => !b.guest);
  // Hamkor QR ni skanerlab qabul qilgach ("Kelgan") bron Tarixga o'tadi
  const active = mine.filter((b) => ['hold', 'pending', 'confirmed'].includes(b.status) && +new Date(b.end) > t);
  const history = mine.filter((b) => !active.includes(b));
  const list = (tab === 'active' ? active : history).sort((a, b) => (tab === 'active' ? +new Date(a.start) - +new Date(b.start) : +new Date(b.start) - +new Date(a.start)));
  const toReview = history.filter((b) => b.status === 'completed' && !b.reviewed).length;

  return (
    <Screen>
      <T v="h1">Bronlarim</T>
      <View style={{ marginVertical: space(2) }}>
        <Segment
          items={[
            ['active', `Faol (${active.length})`],
            ['history', `Tarix${toReview ? ` · ${toReview} baho` : ''}`],
          ]}
          value={tab}
          onChange={setTab}
        />
      </View>
      {list.length === 0 ? (
        <Empty
          icon="calendar-outline"
          title={tab === 'active' ? 'Faol bron yo\'q' : 'Tarix bo\'sh'}
          text="Yaqin atrofdagi bo'sh joyni toping va 3 daqiqada bron qiling."
          action={<Button title="Joy topish" onPress={() => nav.goTab('search', {})} />}
        />
      ) : (
        <View style={{ gap: space(1.5) }}>
          {list.map((b) => (
            <BookingRow key={b.id} b={b} />
          ))}
        </View>
      )}
    </Screen>
  );
}

export function BookingRow({ b, onPress }: { b: Booking; onPress?: () => void }) {
  const nav = useNav();
  const st = statusMap[b.status];
  const v = venueById(b.venueId);
  const r = roomById(b.roomId);
  const s0 = new Date(b.start);
  return (
    <Card onPress={onPress ?? (() => nav.push(b.status === 'hold' ? { name: 'payment', bookingId: b.id } : { name: 'booking-detail', bookingId: b.id }))}>
      <Row>
        <View style={s.date}>
          <T style={{ fontFamily: font.bold, fontSize: 20, color: colors.primary }}>{s0.getDate()}</T>
          <T v="caption">{MONTHS[s0.getMonth()]}</T>
        </View>
        <View style={{ flex: 1, marginLeft: 12 }}>
          <T v="bodyStrong" numberOfLines={1}>
            {v.name}
          </T>
          <T v="small" numberOfLines={1}>
            {r.name} · {hhmm(s0)}–{hhmm(new Date(b.end))}
          </T>
          <Row style={{ marginTop: 6, flexWrap: 'wrap' }}>
            <Badge label={st.label} color={st.color} bg={st.bg} icon={st.icon} />
            <T v="caption">
              #{b.number} · {b.payment === 'credit' ? `${b.credits} kirish` : som(b.amount)}
            </T>
          </Row>
        </View>
        <Ionicons name="chevron-forward" size={18} color={colors.busy} />
      </Row>
    </Card>
  );
}

// ---------- Bron tafsiloti va bekor qilish (ekran 14, 15) ----------
export function BookingDetailScreen({ bookingId }: { bookingId: string }) {
  const { bookings, cancelBooking } = useApp();
  const nav = useNav();
  const b = bookings.find((x) => x.id === bookingId);
  if (!b) return <Screen header={<Header title="Bron" />}>{null}</Screen>;
  const v = venueById(b.venueId);
  const r = roomById(b.roomId);
  const st = statusMap[b.status];
  const canCancel = b.status === 'confirmed' || b.status === 'pending';
  const rule = b.status === 'pending' ? { creditPct: 100, moneyPct: 100, label: 'tasdiqlanmagan' } : refundRule(new Date(b.start));
  const refundText =
    b.payment === 'credit' ? `${Math.floor((b.credits * rule.creditPct) / 100)} kirish qaytadi (${rule.creditPct}%)` : `${som((b.amount * rule.moneyPct) / 100)} qaytadi (${rule.moneyPct}%)`;

  const onCancel = () =>
    Alert.alert('Bronni bekor qilasizmi?', `Boshlanishigacha: ${rule.label}.\n${refundText}.\nKech bekor qilish davomat baliga ta'sir qiladi.`, [
      { text: 'Yo\'q', style: 'cancel' },
      {
        text: 'Bekor qilish',
        style: 'destructive',
        onPress: async () => {
          const res = await cancelBooking(b.id);
          if (!res.ok) Alert.alert('Xato', res.error);
          else Alert.alert('Bekor qilindi', res.value.credits || res.value.amount ? `Qaytarildi: ${res.value.credits ? `${res.value.credits} kirish ` : ''}${res.value.amount ? som(res.value.amount) : ''}` : 'Qoidaga ko\'ra qaytarish yo\'q.');
        },
      },
    ]);

  const steps: { label: string; done: boolean }[] = [
    { label: 'Yaratildi', done: true },
    { label: b.payment === 'card' ? 'To\'landi' : 'Kirish band qilindi', done: b.status !== 'hold' },
    { label: 'Hamkor tasdiqladi', done: ['confirmed', 'checked_in', 'completed', 'no_show'].includes(b.status) },
    { label: 'Keldim + face-control', done: !!b.arrivedAt || ['checked_in', 'completed'].includes(b.status) },
    { label: 'QR skanerlandi — qabul qilindi', done: ['checked_in', 'completed'].includes(b.status) },
    { label: 'Baho', done: !!b.reviewed },
  ];

  return (
    <Screen header={<Header title={`Bron #${b.number}`} />}>
      <Card style={{ alignItems: 'center' }}>
        <Badge label={st.label} color={st.color} bg={st.bg} icon={st.icon} />
        {b.status === 'confirmed' && b.arrivedAt && (
          <View style={{ marginTop: space(2) }}>
            <DynamicQR booking={b} size={190} />
            <T v="caption" style={{ marginTop: 8, textAlign: 'center' }}>
              Face-control o'tdi. QR ni qabulxonada ko'rsating — xodim skanerlab qabul qiladi.
            </T>
          </View>
        )}
        {b.status === 'confirmed' && !b.arrivedAt && <ArriveBlock id={b.id} start={b.start} />}
        {b.status === 'pending' && b.pendingUntil && (
          <Row style={{ marginTop: space(1.5) }}>
            <T v="small">Hamkor javobi:</T>
            <Countdown until={b.pendingUntil} />
          </Row>
        )}
        {b.status === 'rejected' && (
          <T v="small" style={{ marginTop: 8, textAlign: 'center' }}>
            Sabab: {b.rejectReason}. To'liq qaytarildi.
          </T>
        )}
      </Card>

      <Card style={{ marginTop: space(2) }}>
        {steps.map((x, i) => (
          <Row key={x.label} style={{ paddingVertical: 4 }}>
            <Ionicons name={x.done ? 'checkmark-circle' : 'ellipse-outline'} size={18} color={x.done ? colors.free : colors.busy} />
            <T v="small" style={{ color: x.done ? colors.text : colors.textMuted }}>
              {i + 1}. {x.label}
            </T>
          </Row>
        ))}
      </Card>

      <Card style={{ marginTop: space(2), gap: 6 }}>
        <T v="h2">{v.name}</T>
        <T v="small">{r.name}</T>
        <Divider />
        <Line icon="calendar-outline" text={when(b)} />
        <Line icon="location-outline" text={`${v.address} · ${v.landmark}`} />
        <Line icon="call-outline" text={`${v.phone} · ${v.hours}`} />
        <Line icon={b.payment === 'credit' ? 'wallet-outline' : 'card-outline'} text={b.payment === 'credit' ? `${b.credits} kirish` : som(b.amount)} />
        {(b.status === 'cancelled' || b.status === 'rejected') && (
          <Line icon="return-down-back-outline" text={`Qaytarildi: ${b.payment === 'credit' ? `${b.refundCredits ?? 0} kirish` : som(b.refundAmount ?? 0)}`} />
        )}
      </Card>

      {canCancel && (
        <Card style={{ marginTop: space(2), backgroundColor: colors.primarySoft, shadowOpacity: 0 }}>
          <T v="smallStrong">Hozir bekor qilsangiz</T>
          <T v="small" style={{ color: colors.text, marginTop: 2 }}>
            {refundText}
          </T>
        </Card>
      )}

      <View style={{ gap: 10, marginTop: space(2) }}>
        {(b.status === 'completed' || b.status === 'checked_in') && !b.reviewed && (
          <Button title="Baho berish" icon="star-outline" onPress={() => nav.push({ name: 'review', bookingId: b.id })} />
        )}
        {b.status === 'confirmed' && (
          <Button title="Yo'l ko'rsatish" icon="navigate" kind="secondary" onPress={() => nav.push({ name: 'route', venueId: v.id })} />
        )}
        <Button title="Muammo bor — operator" icon="chatbubble-ellipses-outline" kind="secondary" onPress={() => nav.push({ name: 'chat' })} />
        {canCancel && <Button title="Bronni bekor qilish" kind="danger" onPress={onCancel} />}
        {['cancelled', 'rejected', 'expired', 'completed'].includes(b.status) && (
          <Button title="Yana bron qilish" kind="ghost" onPress={() => nav.push({ name: 'booking', roomId: b.roomId })} />
        )}
      </View>
    </Screen>
  );
}

// ---------- Baho berish (ekran 16, TZ 13.4: 3 ta savol) ----------
export function ReviewScreen({ bookingId }: { bookingId: string }) {
  const { bookings, submitReview } = useApp();
  const nav = useNav();
  const b = bookings.find((x) => x.id === bookingId)!;
  const v = venueById(b.venueId);
  const [stars, setStars] = useState(0);
  const [quality, setQuality] = useState(0);
  const [clean, setClean] = useState(0);
  const [internet, setInternet] = useState(0);
  const [text, setText] = useState('');
  return (
    <Screen
      header={<Header title="Baho berish" />}
      footer={
        <Button
          title="Yuborish"
          disabled={!stars || !quality || !clean || !internet}
          onPress={() => {
            submitReview(b.id, { stars, quality, clean, internet, text: text.trim() });
            Alert.alert('Rahmat!', 'Sharhingiz 24 soat ichida moderatsiyadan o\'tib, chop etiladi.');
            nav.pop();
          }}
        />
      }
    >
      <Card style={{ alignItems: 'center' }}>
        <T v="caption">
          {ddmm(new Date(b.start))} · #{b.number}
        </T>
        <T v="h2" style={{ marginTop: 4 }}>
          {v.name}
        </T>
        <T v="small" style={{ marginTop: space(2) }}>
          Umumiy baho
        </T>
        <View style={{ marginTop: 8 }}>
          <Stars value={stars} onChange={setStars} sizePx={36} />
        </View>
      </Card>
      <Card style={{ marginTop: space(2), gap: space(2) }}>
        {(
          [
            ['Xizmat sifati', quality, setQuality],
            ['Tozalik', clean, setClean],
            ['Internet', internet, setInternet],
          ] as const
        ).map(([label, val, set]) => (
          <Row key={label} style={{ justifyContent: 'space-between' }}>
            <T v="body">{label}</T>
            <Stars value={val} onChange={set} sizePx={22} />
          </Row>
        ))}
      </Card>
      <TextInput
        value={text}
        onChangeText={setText}
        placeholder="Izoh (ixtiyoriy): nima yoqdi, nimani yaxshilash kerak?"
        placeholderTextColor={colors.busy}
        multiline
        style={s.textarea}
        maxLength={500}
      />
      <T v="caption" style={{ marginTop: 6 }}>
        Haqoratli kontent o'chiriladi. Bir bron — bitta sharh.
      </T>
    </Screen>
  );
}

function Line({ icon, text }: { icon: IconName; text: string }) {
  return (
    <Row style={{ alignItems: 'flex-start' }}>
      <Ionicons name={icon} size={17} color={colors.primary} />
      <T v="small" style={{ flex: 1, color: colors.text }}>
        {text}
      </T>
    </Row>
  );
}

const s = StyleSheet.create({
  check: { width: 72, height: 72, borderRadius: 36, backgroundColor: colors.free, alignItems: 'center', justifyContent: 'center' },
  ticket: { marginTop: space(3), backgroundColor: colors.white, borderRadius: 20, padding: space(2.5) },
  date: { width: 52, height: 56, borderRadius: 12, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  opt: { flexDirection: 'row', alignItems: 'center', padding: space(1.5), borderRadius: radius.card, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.white },
  optActive: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  otp: {
    marginTop: space(2),
    height: 60,
    borderRadius: radius.input,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.bg,
    textAlign: 'center',
    letterSpacing: 10,
    fontSize: 24,
    fontFamily: font.semibold,
    color: colors.text,
  },
  textarea: {
    marginTop: space(2),
    minHeight: 110,
    borderRadius: radius.card,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.white,
    padding: space(2),
    textAlignVertical: 'top',
    fontFamily: font.regular,
    fontSize: 15,
    color: colors.text,
  },
});

/** "Keldim" tugmasi: bron boshlanishidan 1 soat oldin ochiladi */
function ArriveBlock({ id, start }: { id: string; start: string }) {
  const nav = useNav();
  const [, tick] = React.useState(0);
  React.useEffect(() => {
    const t = setInterval(() => tick((x) => x + 1), 15000);
    return () => clearInterval(t);
  }, []);
  const cfg = useServerConfig();
  const opensAt = +new Date(start) - cfg.arriveBeforeMin * 60e3;
  const open = cfg.demo || Date.now() >= opensAt;
  const mins = Math.ceil((opensAt - Date.now()) / 60e3);
  return (
    <View style={{ marginTop: space(2), alignItems: 'center', alignSelf: 'stretch' }}>
      <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name="happy-outline" size={36} color={colors.primary} />
      </View>
      <T v="bodyStrong" style={{ marginTop: 10 }}>Yetib keldingizmi?</T>
      <Button title={open ? 'Keldim' : mins > 90 ? `"Keldim" ${Math.round(mins / 60)} soatdan keyin ochiladi` : `"Keldim" ${mins} daqiqadan keyin ochiladi`} icon="scan-outline" disabled={!open} onPress={() => nav.push({ name: 'arrive', bookingId: id })} style={{ marginTop: space(2), alignSelf: 'stretch' }} />
    </View>
  );
}
