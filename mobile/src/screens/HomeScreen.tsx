import { CardGrid } from '../components/CardGrid';
import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { GlyphTile, IconBtn, Progress, SectionTitle, Tone } from '../components/more';
import { VenueCard } from '../components/VenueCard';
import { kindInfo } from '../components/VenueMedia';
import { Badge, Card, IconName, Row, Screen, T } from '../components/ui';
import { Booking, Need, RoomType, Venue, VenueKind } from '../data/types';
import { distanceKm, roomById, venueById, venues } from '../data/venues';
import { nowMs } from '../logic/clock';
import { daysLeft, isActive, isFrozen, priceFor } from '../logic/abonement';
import { dateLabel, dayLabel, hhmm, Occupancy, som, venueAvailability } from '../logic/rules';
import { useApp } from '../store/AppStore';
import { useNav } from '../store/Nav';
import { colors, font, radius, space } from '../theme';

export const needTypes: Record<Need, RoomType[]> = {
  solo: ['hotdesk', 'daypass'],
  team: ['office'],
  meeting: ['meeting'],
  event: ['hall'],
};

const quick: { need: Need; label: string; icon: IconName; tone: Tone }[] = [
  { need: 'solo', label: 'Yakka ish', icon: 'laptop', tone: 'plum' },
  { need: 'meeting', label: 'Uchrashuv', icon: 'chatbubbles', tone: 'blue' },
  { need: 'team', label: 'Jamoa', icon: 'people', tone: 'green' },
  { need: 'event', label: 'Tadbir', icon: 'mic', tone: 'amber' },
];
const kindTone: Record<string, Tone> = { coworking: 'plum', office: 'violet', library: 'teal', cafe: 'coral', choyxona: 'amber', sport: 'green' };

/** TZ 5.1 (4): 3 ta tavsiya — bo'sh joy, masofa va reyting bo'yicha */
export function recommend(need: Need | undefined, occ: Occupancy, n = 3): Venue[] {
  const types = need ? needTypes[need] : undefined;
  const order = { free: 0, few: 1, busy: 2 };
  return venues
    .filter((v) => !types || v.rooms.some((r) => types.includes(r.type)))
    .map((v) => ({ v, a: venueAvailability(v, occ), d: distanceKm(v.lat, v.lng) }))
    .sort((x, y) => order[x.a.state] - order[y.a.state] || x.d - y.d - (y.v.rating - x.v.rating) * 2)
    .slice(0, n)
    .map((x) => x.v);
}

export function HomeScreen() {
  const { user, balance, abonement, bookings, occ, unread, favorites } = useApp();
  const nav = useNav();
  const upcoming = bookings
    .filter((b) => !b.guest && ['confirmed', 'pending', 'checked_in'].includes(b.status) && +new Date(b.end) > nowMs())
    .sort((a, b) => +new Date(a.start) - +new Date(b.start))[0];
  const freeToday = venues.filter((v) => venueAvailability(v, occ).state === 'free').slice(0, 6);
  const recs = recommend(user?.need, occ);
  const favVenues = venues.filter((v) => favorites.includes(v.id));
  const deals = venues.filter((v) => (v.discount ?? 0) > 0).sort((a, b) => (b.discount ?? 0) - (a.discount ?? 0));

  return (
    <Screen>
      <Row style={{ justifyContent: 'space-between' }}>
        <View style={{ flex: 1 }}>
          <T v="small">Salom, {user?.name} 👋</T>
          <T v="h1">Bugun qayerda ishlaysiz?</T>
        </View>
        <Row>
          <IconBtn icon="chatbubble-ellipses-outline" onPress={() => nav.push({ name: 'chat' })} />
          <IconBtn icon="notifications-outline" badge={unread} onPress={() => nav.push({ name: 'notifications' })} />
        </Row>
      </Row>

      <Pressable onPress={() => nav.goTab('search', {})} style={s.search}>
        <Ionicons name="search" size={18} color={colors.textMuted} />
        <T v="small" style={{ marginLeft: 8 }}>
          Manzil, tuman, metro yoki joy nomi
        </T>
      </Pressable>

      <AbonementCard />

      {upcoming && <UpcomingCard b={upcoming} />}

      <Row gap={10} style={{ marginTop: space(2), alignItems: 'stretch' }}>
        <Pressable onPress={() => nav.goTab('search', { stamp: Date.now(), onlyFree: false, mapMode: true })} style={[s.bigTile, { backgroundColor: '#EAF4FF' }]}>
          <Ionicons name="map" size={24} color="#1F5FA8" />
          <T v="bodyStrong" style={{ marginTop: 8 }}>Xarita</T>
          <T v="caption">{venues.length} ta filial · Yandex Go taksi</T>
        </Pressable>
        <Pressable onPress={() => nav.goTab('community')} style={[s.bigTile, { backgroundColor: colors.primarySoft }]}>
          <Ionicons name="chatbubbles" size={24} color={colors.primary} />
          <T v="bodyStrong" style={{ marginTop: 8 }}>Hamjamiyat</T>
          <T v="caption">Guruhlar, o'yinlar, ⭐ va coinlar</T>
        </Pressable>
      </Row>

      <Row style={{ marginTop: space(3), flexWrap: 'wrap' }} gap={8}>
        {quick.map((q) => (
          <Pressable key={q.need} onPress={() => nav.goTab('search', { types: needTypes[q.need] })} style={s.quick}>
            <GlyphTile icon={q.icon} tone={q.tone} size={42} />
            <T v="caption" style={{ color: colors.text, marginTop: 8, fontFamily: font.semibold }}>
              {q.label}
            </T>
          </Pressable>
        ))}
      </Row>

      <SectionTitle title="Qayerda ishlaysiz?" />
      <View style={s.kindGrid}>
        {(['coworking', 'office', 'library', 'cafe', 'choyxona', 'sport'] as VenueKind[]).map((k) => (
          <Pressable key={k} onPress={() => nav.goTab('search', { kinds: [k] })} style={s.kindTile}>
            <GlyphTile icon={kindInfo[k].icon} tone={kindTone[k]} size={40} />
            <T v="smallStrong" numberOfLines={1} style={{ marginTop: 8 }}>
              {kindInfo[k].label}
            </T>
            <T v="caption">{venues.filter((v) => (v.kind ?? 'coworking') === k).length} ta joy</T>
          </Pressable>
        ))}
      </View>

      {deals.length > 0 && (
        <>
          <SectionTitle title="Chegirmalar −50% gacha" action="Hammasi" onAction={() => nav.goTab('search', {})} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -space(2) }} contentContainerStyle={{ paddingHorizontal: space(2), gap: space(1.5) }}>
            {deals.map((v) => (
              <VenueCard key={v.id} venue={v} compact />
            ))}
          </ScrollView>
        </>
      )}

      {favVenues.length > 0 && (
        <>
          <SectionTitle title="Sevimlilar" action="Hammasi" onAction={() => nav.push({ name: 'saved' })} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -space(2) }} contentContainerStyle={{ paddingHorizontal: space(2), gap: space(1.5) }}>
            {favVenues.map((v) => (
              <VenueCard key={v.id} venue={v} compact />
            ))}
          </ScrollView>
        </>
      )}

      <SectionTitle title="Siz uchun tavsiya" action="Hammasi" onAction={() => nav.goTab('search', {})} />
      <CardGrid>
        {recs.map((v) => (
          <VenueCard key={v.id} venue={v} />
        ))}
      </CardGrid>

      <SectionTitle title="Bugun bo'sh" action="Xaritada" onAction={() => nav.goTab('search', { onlyFree: true })} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -space(2) }} contentContainerStyle={{ paddingHorizontal: space(2), gap: space(1.5) }}>
        {freeToday.map((v) => (
          <VenueCard key={v.id} venue={v} compact />
        ))}
      </ScrollView>

      <Card onPress={() => nav.push({ name: 'how' })} style={{ marginTop: space(3), backgroundColor: colors.primarySoft, shadowOpacity: 0 }}>
        <Row>
          <Ionicons name="information-circle-outline" size={22} color={colors.primary} />
          <View style={{ flex: 1 }}>
            <T v="bodyStrong">JoySpace qanday ishlaydi</T>
            <T v="caption">Kirishlar, cho'qqi vaqti, bekor qilish qoidalari</T>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.primary} />
        </Row>
      </Card>
    </Screen>
  );
}

function AbonementCard() {
  const { abonement: a, bookings } = useApp();
  const nav = useNav();
  if (!a || !isActive(a)) {
    const from = priceFor(12).monthly;
    return (
      <Pressable onPress={() => nav.push({ name: 'buy' })} style={s.abon}>
        <Badge label={a ? 'Obuna tugagan' : 'JoySpace obuna'} icon="diamond" color={colors.primaryDark} bg={colors.accent} />
        <T style={{ color: colors.white, fontFamily: font.semibold, fontSize: 22, marginTop: 10, lineHeight: 28 }}>Har joyda 50% gacha chegirma</T>
        <T style={{ color: 'rgba(255,255,255,0.75)', fontFamily: font.regular, fontSize: 14, marginTop: 4 }}>
          Oyiga {from.toLocaleString('ru-RU')} so'mdan · bir marta to'lov, avtomatik yechilmaydi.
        </T>
        <View style={s.abonBtn}>
          <T v="smallStrong" style={{ color: colors.primaryDark }}>Obuna bo'lish →</T>
        </View>
      </Pressable>
    );
  }
  const frozen = isFrozen(a);
  const total = (+new Date(a.end) - +new Date(a.start)) || 1;
  const frac = 1 - (+new Date(a.end) - nowMs()) / total;
  const saved = bookings.filter((b) => b.member && !['cancelled', 'rejected', 'expired', 'hold'].includes(b.status)).reduce((x, b) => x + Math.max(0, (b.fullAmount ?? b.amount) - b.amount), 0);
  return (
    <Pressable onPress={() => nav.goTab('abonement')} style={s.abon}>
      <Row style={{ justifyContent: 'space-between' }}>
        <T style={{ color: 'rgba(255,255,255,0.75)', fontFamily: font.medium, fontSize: 13 }}>JoySpace obuna · {daysLeft(a.end)} kun qoldi</T>
        {frozen ? <Badge label="Muzlatilgan" icon="snow-outline" color={colors.primaryDark} bg="#CFE3F2" /> : <Badge label="Faol" icon="checkmark" color={colors.primaryDark} bg={colors.accent} />}
      </Row>
      <T style={{ color: 'rgba(255,255,255,0.7)', fontFamily: font.medium, fontSize: 12, marginTop: 10 }}>Tejaganingiz</T>
      <T style={{ color: colors.white, fontFamily: font.bold, fontSize: 32, lineHeight: 38 }}>{som(saved)}</T>
      <View style={{ marginTop: 10 }}>
        <Progress value={1 - frac} color={colors.accent} height={6} track="rgba(255,255,255,0.18)" />
      </View>
      <T style={{ color: 'rgba(255,255,255,0.75)', fontSize: 12, marginTop: 8, fontFamily: font.regular }}>
        {frozen ? `Muzlatilgan: ${dateLabel(new Date(a.frozenUntil!))} gacha` : `${dateLabel(new Date(a.end))} gacha · har joyda 10–50% chegirma`}
      </T>
    </Pressable>
  );
}

function UpcomingCard({ b }: { b: Booking }) {
  const nav = useNav();
  return (
    <Card onPress={() => nav.push({ name: 'booking-detail', bookingId: b.id })} style={{ marginTop: space(2) }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Badge label={b.status === 'pending' ? 'Tasdiq kutilmoqda' : b.status === 'checked_in' ? 'Hozir shu yerdasiz' : 'Keyingi bron'} icon="time-outline" />
        <T v="caption">#{b.number}</T>
      </Row>
      <T v="bodyStrong" style={{ marginTop: 8 }}>
        {venueById(b.venueId).name} · {roomById(b.roomId).name}
      </T>
      <T v="small">
        {dayLabel(new Date(b.start))}, {hhmm(new Date(b.start))}–{hhmm(new Date(b.end))}
      </T>
      {b.status === 'confirmed' && (
        <Row gap={6} style={{ marginTop: 8 }}>
          <Ionicons name={b.arrivedAt ? 'qr-code-outline' : 'scan-outline'} size={16} color={colors.primary} />
          <T v="smallStrong" style={{ color: colors.primary }}>
            {b.arrivedAt ? 'QR kodni ochish' : 'Yetib kelgach — "Keldim"'}
          </T>
        </Row>
      )}
    </Card>
  );
}

const s = StyleSheet.create({
  bigTile: { flex: 1, padding: 14, borderRadius: 16 },
  kindGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  kindTile: { flexGrow: 1, flexBasis: '30%', minWidth: 96, padding: 12, borderRadius: radius.card, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border },
  kindIcon: { width: 38, height: 38, borderRadius: 12, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  search: {
    marginTop: space(2),
    height: 52,
    borderRadius: radius.input,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: space(2),
  },
  abon: { marginTop: space(2), backgroundColor: colors.primaryDark, borderRadius: 18, padding: space(2.5), overflow: 'hidden' },
  abonBtn: { marginTop: space(2), alignSelf: 'flex-start', backgroundColor: colors.white, paddingHorizontal: 16, height: 38, borderRadius: 999, justifyContent: 'center' },
  blob: { position: 'absolute', width: 180, height: 180, borderRadius: 90, backgroundColor: colors.accent, opacity: 0.3 },
  quick: {
    flex: 1,
    minWidth: '22%',
    height: 76,
    borderRadius: radius.card,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
});
