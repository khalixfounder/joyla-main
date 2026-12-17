import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { Progress, SectionTitle } from '../components/more';
import { AvailBadge, Badge, Button, Card, Divider, Header, IconName, Row, Screen, Stars, T } from '../components/ui';
import { DiscountTag, Gallery, KindChip } from '../components/VenueMedia';
import { Review } from '../data/types';
import { distanceKm, seedReviews, venueById } from '../data/venues';
import { ago, cancelTable, isDaily, roomTypeLabel, som, venueAvailability, venueHours } from '../logic/rules';

const offSom = (n: number, d: number) => Math.round((n * (100 - d)) / 100 / 1000) * 1000;
import { useApp } from '../store/AppStore';
import { useNav } from '../store/Nav';
import { colors, font, space } from '../theme';
import { openTaxi } from '../logic/navigate';

const sourceLabel = { manual: 'Bandlik: hamkor qo\'lda yangilaydi', excel: 'Bandlik: Excel import', calendar: 'Bandlik: kalendar bilan sinxron' };

const typeIcon: Record<string, IconName> = {
  hotdesk: 'laptop-outline',
  meeting: 'chatbubbles-outline',
  office: 'briefcase-outline',
  hall: 'mic-outline',
  daypass: 'cafe-outline',
};

export function VenueScreen({ venueId }: { venueId: string }) {
  const v = venueById(venueId);
  const { occ, waitlist, toggleWaitlist, favorites, toggleFavorite, myReviews, member } = useApp();
  const nav = useNav();
  const avail = venueAvailability(v, occ);
  const fav = favorites.includes(v.id);
  const reviews: Review[] = [...myReviews.filter((r) => r.venueId === v.id), ...seedReviews(v.id)];
  const { open, close } = venueHours(v);

  return (
    <Screen
      header={
        <Header
          title={v.name}
          right={
            <Pressable onPress={() => toggleFavorite(v.id)} hitSlop={10}>
              <Ionicons name={fav ? 'heart' : 'heart-outline'} size={22} color={fav ? colors.danger : colors.text} />
            </Pressable>
          }
        />
      }
    >
      <View>
        <Gallery venue={v} height={240} />
        <View pointerEvents="none" style={{ position: 'absolute', left: 12, top: 12 }}>
          <KindChip kind={v.kind} dark />
        </View>
        {!!v.discount && (
          <View pointerEvents="none" style={{ position: 'absolute', left: 12, bottom: 14 }}>
            <DiscountTag value={v.discount} />
          </View>
        )}
      </View>
      <Row style={{ marginTop: space(2), justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <View style={{ flex: 1 }}>
          <T v="h1">{v.name}</T>
          <Pressable onPress={() => nav.push({ name: 'reviews', venueId: v.id })}>
            <Row gap={6} style={{ marginTop: 4 }}>
              <Stars value={v.rating} sizePx={14} />
              <T v="smallStrong">{v.rating.toFixed(1)}</T>
              <T v="small" style={{ textDecorationLine: 'underline' }}>
                {v.reviews} sharh
              </T>
            </Row>
          </Pressable>
        </View>
        <AvailBadge state={avail.state} />
      </Row>

      <Row style={{ marginTop: space(1.5), flexWrap: 'wrap' }}>
        {v.verified && <Badge label="Tasdiqlangan hamkor" icon="shield-checkmark" />}
<Badge label="Onlayn bron · darhol tasdiq" icon="flash" />
        {!!v.discount && <Badge label={`Joyla chegirmasi −${v.discount}%`} icon="pricetag" color={colors.primaryDark} bg="#F6E9C8" />}
        <Badge label={sourceLabel[v.source]} icon="sync-outline" color={colors.textMuted} bg={colors.busySoft} />
      </Row>

      <T v="small" style={{ marginTop: space(2), color: colors.text }}>
        {v.description}
      </T>

      {(v.discount ?? 0) > 0 && (
        <Pressable onPress={() => (member ? undefined : nav.push({ name: 'buy' }))} accessibilityRole="button" style={s.memberCard}>
          <View style={s.memberPct}>
            <T style={{ color: colors.white, fontFamily: font.bold, fontSize: 18 }}>−{v.discount}%</T>
          </View>
          <View style={{ flex: 1 }}>
            <T v="bodyStrong">{member ? 'Obunachi narxi qo\'llanadi' : 'Joyla obunachilariga chegirma'}</T>
            <T v="caption">{member ? 'Barcha xonalarga chegirma avtomatik hisoblanadi' : 'Obuna bo\'ling va bu yerda doim arzon kiring'}</T>
          </View>
          {!member && <Ionicons name="chevron-forward" size={18} color={colors.primary} />}
        </Pressable>
      )}

      <Card style={{ marginTop: space(2), gap: 10 }}>
        <Info icon="location-outline" text={`${v.address} · ${v.landmark}`} />
        {v.metro && <Info icon="subway-outline" text={`Metro: ${v.metro}`} />}
        <Info icon="navigate-outline" text={`${distanceKm(v.lat, v.lng).toFixed(1)} km sizdan`} />
        <Info icon="time-outline" text={`Ish vaqti: ${v.hours}${v.open24 ? ` (bron ${open}:00–${close}:00)` : ''}`} />
        <Info icon="sparkles-outline" text={v.features.join(' · ')} />
        <Row style={{ marginTop: 4 }}>
          <Button title="Taksi" icon="car-sport" kind="secondary" style={{ flex: 1, height: 44, backgroundColor: '#FCE000', borderColor: '#FCE000' }} onPress={() => openTaxi({ lat: v.lat, lng: v.lng, name: v.name })} />
          <Button title="Yo'l" icon="navigate" kind="secondary" style={{ flex: 1, height: 44 }} onPress={() => nav.push({ name: 'route', venueId: v.id })} />
          <Button title="Qo'ng'iroq" icon="call" kind="secondary" style={{ flex: 1, height: 44 }} onPress={() => Linking.openURL(`tel:${v.phone.replace(/\s/g, '')}`)} />
        </Row>
      </Card>

      <SectionTitle title="Xonalar va narxlar" />
      <View style={{ gap: space(1.5) }}>
        {v.rooms.map((r) => {
          const d = v.discount ?? 0;
          const unit = isDaily(r.type) ? 'kun' : 'soat';
          return (
            <Card key={r.id}>
              <Row style={{ alignItems: 'flex-start' }}>
                <View style={{ width: 44, height: 44, borderRadius: 12, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
                  <Ionicons name={typeIcon[r.type]} size={22} color={colors.primary} />
                </View>
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <T v="bodyStrong">{r.name}</T>
                  <T v="small">
                    {roomTypeLabel[r.type]} · {r.type === 'hotdesk' ? `${r.seats ?? 20} o'rin` : `${r.capacity} kishigacha`}{r.areaM2 ? ` · ${r.areaM2} m²` : ''}
                  </T>
                  <T v="caption" style={{ marginTop: 4 }}>
                    {r.equipment.join(' · ')}
                  </T>
                </View>
              </Row>
              <Divider />
              <Row style={{ justifyContent: 'space-between' }}>
                <View>
                  <T v="bodyStrong" style={{ color: member && d ? colors.primary : colors.text }}>
                    {som(member ? offSom(r.price, d) : r.price)} / {unit}
                  </T>
                  {d > 0 && (
                    <T v="caption">
                      {member ? <T v="caption" style={{ textDecorationLine: 'line-through' }}>{som(r.price)}</T> : `Obuna bilan ${som(offSom(r.price, d))}`}
                    </T>
                  )}
                </View>
                <Button title="Bron" style={{ height: 42, paddingHorizontal: 22 }} onPress={() => nav.push({ name: 'booking', roomId: r.id })} />
              </Row>
            </Card>
          );
        })}
      </View>

      {avail.state !== 'free' && (
        <Button
          title={waitlist.includes(v.id) ? 'Kutish ro\'yxatidasiz' : 'Joy bo\'shasa xabar bering'}
          icon={waitlist.includes(v.id) ? 'notifications' : 'notifications-outline'}
          kind="secondary"
          onPress={() => toggleWaitlist(v.id)}
          style={{ marginTop: space(2) }}
        />
      )}

      <SectionTitle title="Bekor qilish qoidasi" />
      <Card>
        {cancelTable.map((c, i) => (
          <Row key={c.label} style={{ justifyContent: 'space-between', paddingVertical: 6, borderTopWidth: i ? 1 : 0, borderTopColor: colors.border }}>
            <T v="small" style={{ flex: 1 }}>
              {c.label} oldin
            </T>
            <T v="smallStrong" style={{ width: 80, textAlign: 'right' }}>
              pul {c.moneyPct}%
            </T>
          </Row>
        ))}
      </Card>

      <SectionTitle title="Sharhlar" action="Hammasi" onAction={() => nav.push({ name: 'reviews', venueId: v.id })} />
      <View style={{ gap: space(1.5) }}>
        {reviews.slice(0, 2).map((r) => (
          <ReviewCard key={r.id} r={r} />
        ))}
      </View>
    </Screen>
  );
}

export function ReviewCard({ r }: { r: Review }) {
  return (
    <Card>
      <Row style={{ justifyContent: 'space-between' }}>
        <Row>
          <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
            <T v="smallStrong" style={{ color: colors.primary }}>
              {r.author.slice(0, 1)}
            </T>
          </View>
          <View>
            <T v="smallStrong">{r.author}</T>
            <T v="caption">{ago(r.at)}</T>
          </View>
        </Row>
        <Stars value={r.stars} sizePx={12} />
      </Row>
      {!!r.text && (
        <T v="small" style={{ marginTop: 8, color: colors.text }}>
          {r.text}
        </T>
      )}
      {r.quality !== undefined && (
        <T v="caption" style={{ marginTop: 6 }}>
          Sifat {r.quality}/5 · Tozalik {r.clean}/5 · Internet {r.internet}/5
        </T>
      )}
      {r.status === 'moderation' && (
        <View style={{ marginTop: 8 }}>
          <Badge label="Moderatsiyada (24 soat)" icon="hourglass-outline" color={colors.few} bg={colors.fewSoft} />
        </View>
      )}
    </Card>
  );
}

export function ReviewsScreen({ venueId }: { venueId: string }) {
  const v = venueById(venueId);
  const { myReviews } = useApp();
  const list = [...myReviews.filter((r) => r.venueId === v.id), ...seedReviews(v.id)];
  const dist = [5, 4, 3, 2, 1].map((n) => ({ n, c: list.filter((r) => r.stars === n).length }));
  return (
    <Screen header={<Header title="Sharhlar" />}>
      <Card>
        <Row style={{ alignItems: 'center' }} gap={16}>
          <View style={{ alignItems: 'center' }}>
            <T style={{ fontSize: 40, fontFamily: 'InterTight_700Bold', color: colors.text }}>{v.rating.toFixed(1)}</T>
            <Stars value={v.rating} sizePx={14} />
            <T v="caption" style={{ marginTop: 4 }}>
              {v.reviews} sharh
            </T>
          </View>
          <View style={{ flex: 1, gap: 4 }}>
            {dist.map((d) => (
              <Row key={d.n} gap={6}>
                <T v="caption" style={{ width: 10 }}>
                  {d.n}
                </T>
                <View style={{ flex: 1 }}>
                  <Progress value={list.length ? d.c / list.length : 0} color="#F2A900" height={6} />
                </View>
              </Row>
            ))}
          </View>
        </Row>
        <T v="caption" style={{ marginTop: 10 }}>
          Sharh faqat kelgan mijozdan, 1 bron — 1 sharh.
        </T>
      </Card>
      <View style={{ gap: space(1.5), marginTop: space(2) }}>
        {list.map((r) => (
          <ReviewCard key={r.id} r={r} />
        ))}
      </View>
    </Screen>
  );
}

function Info({ icon, text }: { icon: IconName; text: string }) {
  return (
    <Row style={{ alignItems: 'flex-start' }}>
      <Ionicons name={icon} size={18} color={colors.primary} />
      <T v="small" style={{ flex: 1, color: colors.text }}>
        {text}
      </T>
    </Row>
  );
}

const s = StyleSheet.create({
  memberCard: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: space(2), padding: space(2), borderRadius: 14, backgroundColor: colors.primarySoft, borderWidth: 1, borderColor: colors.primary + '33' },
  memberPct: { minWidth: 62, height: 44, paddingHorizontal: 8, borderRadius: 12, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
});
