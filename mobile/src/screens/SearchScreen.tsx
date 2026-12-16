import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { VenueCard } from '../components/VenueCard';
import { AvailBadge, Button, Card, Chip, Empty, Row, T } from '../components/ui';
import { Room, RoomType, VenueKind } from '../data/types';
import { kindInfo } from '../components/VenueMedia';
import { distanceKm, venues } from '../data/venues';
import { addDays, Availability, dailyStart, isDaily, isFree, quote, RULES, startOfDay, venueAvailability, venueFrom, venueHours } from '../logic/rules';
import { nowMs } from '../logic/clock';
import { useApp } from '../store/AppStore';
import { useNav } from '../store/Nav';
import { colors, font, radius, size, space } from '../theme';

type Sort = 'avail' | 'distance' | 'price' | 'rating';

const typeChips: { id: RoomType; label: string }[] = [
  { id: 'meeting', label: 'Meeting room' },
  { id: 'hotdesk', label: 'Hot desk' },
  { id: 'office', label: 'Ofis' },
  { id: 'hall', label: 'Zal' },
];
const featureChips = ['24/7', 'Parking', 'Tinch zona', 'Event zona', 'Kitob fondi', 'Kofe'];
const kindChips: VenueKind[] = ['coworking', 'library', 'cafe'];
const DAY_NAMES = ['Yak', 'Dush', 'Sesh', 'Chor', 'Pay', 'Jum', 'Shan'];
type When = { day: number; hour: number; hours: number };
const capChips = [1, 4, 6, 10];

export function SearchScreen() {
  const { occ, waitlist, toggleWaitlist, favorites } = useApp();
  const nav = useNav();
  const [q, setQ] = useState('');
  const [types, setTypes] = useState<RoomType[]>(nav.preset.types ?? []);
  const [features, setFeatures] = useState<string[]>([]);
  const [minCap, setMinCap] = useState(nav.preset.minCapacity ?? 1);
  const [minRating, setMinRating] = useState(false);
  const [onlyFree, setOnlyFree] = useState(!!nav.preset.onlyFree);
  const [onlyFav, setOnlyFav] = useState(!!nav.preset.favorites);
  const [sort, setSort] = useState<Sort>('avail');
  const [mode, setMode] = useState<'list' | 'map'>('list');
  const [showFilters, setShowFilters] = useState(false);
  const [kinds, setKinds] = useState<VenueKind[]>(nav.preset.kinds ?? []);
  // Vaqt filtri: qaysi kuni, soat nechadan, necha soatga — faqat o'sha vaqtda bo'sh joylar
  const [when, setWhen] = useState<When | null>(null);
  const [showWhen, setShowWhen] = useState(false);
  const today = startOfDay(new Date(nowMs()));
  const whenStart = when ? new Date(addDays(today, when.day).getTime() + when.hour * 3600e3) : null;
  const earliest = nowMs() + RULES.minLeadHours * 3600e3;

  useEffect(() => {
    setTypes(nav.preset.types ?? []);
    setOnlyFree(!!nav.preset.onlyFree);
    setOnlyFav(!!nav.preset.favorites);
    setKinds(nav.preset.kinds ?? []);
    if (nav.preset.onlyFree) setMode('map');
  }, [nav.preset.stamp]);

  const toggle = <X,>(arr: X[], x: X) => (arr.includes(x) ? arr.filter((y) => y !== x) : [...arr, x]);

  const results = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const order: Record<Availability, number> = { free: 0, few: 1, busy: 2 };
    return venues
      .map((v) => {
        let rooms = v.rooms.filter((r) => r.active !== false && (types.length === 0 || types.includes(r.type)) && r.capacity >= minCap);
        // Tanlangan vaqtda bo'sh xonalar (boshqa mijozlar bronlari va hamkor bloklari hisobga olinadi)
        let free: { room: Room; start: Date; hours: number }[] = [];
        if (when && whenStart) {
          const { open, close } = venueHours(v);
          free = rooms
            .map((room) => {
              if (isDaily(room.type)) {
                const st = dailyStart(v, addDays(today, when.day));
                return st && st.getHours() <= when.hour && isFree(room, st, 1, occ) ? { room, start: st, hours: close - st.getHours() } : null;
              }
              const fits = when.hour >= open && when.hour + when.hours <= close && whenStart.getTime() >= earliest;
              return fits && isFree(room, whenStart, when.hours, occ) ? { room, start: whenStart, hours: when.hours } : null;
            })
            .filter((x): x is { room: Room; start: Date; hours: number } => !!x);
          rooms = free.map((f) => f.room);
        }
        return {
          v,
          rooms,
          free,
          a: venueAvailability(v, occ),
          d: distanceKm(v.lat, v.lng),
          minPrice: venueFrom(v).credits,
        };
      })
      .filter(({ v, rooms, a }) => {
        if (rooms.length === 0) return false;
        if (kinds.length && !kinds.includes(v.kind ?? 'coworking')) return false;
        if (needle && ![v.name, v.district, v.address, v.landmark].some((s) => s.toLowerCase().includes(needle))) return false;
        if (features.some((f) => !v.features.includes(f))) return false;
        if (minRating && v.rating < 4.0) return false;
        if (onlyFree && a.state === 'busy') return false;
        if (onlyFav && !favorites.includes(v.id)) return false;
        return true;
      })
      .sort((x, y) => {
        if (sort === 'distance') return x.d - y.d;
        if (sort === 'price') return x.minPrice - y.minPrice;
        if (sort === 'rating') return y.v.rating - x.v.rating;
        return order[x.a.state] - order[y.a.state] || x.d - y.d;
      });
  }, [q, types, features, minCap, minRating, onlyFree, onlyFav, sort, occ, favorites, kinds, when]);

  const activeFilters = types.length + features.length + (minCap > 1 ? 1 : 0) + (minRating ? 1 : 0) + (onlyFree ? 1 : 0) + (onlyFav ? 1 : 0);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
      <View style={{ padding: space(2), paddingBottom: space(1) }}>
        <Row>
          <View style={s.search}>
            <Ionicons name="search" size={18} color={colors.textMuted} />
            <TextInput
              value={q}
              onChangeText={setQ}
              placeholder="Manzil, tuman, metro"
              placeholderTextColor={colors.busy}
              style={s.input}
            />
            {q.length > 0 && (
              <Pressable onPress={() => setQ('')} hitSlop={8}>
                <Ionicons name="close-circle" size={18} color={colors.busy} />
              </Pressable>
            )}
          </View>
          <Pressable onPress={() => setShowFilters((x) => !x)} style={[s.iconBtn, activeFilters > 0 && { backgroundColor: colors.primary }]}>
            <Ionicons name="options-outline" size={20} color={activeFilters > 0 ? colors.white : colors.primary} />
            {activeFilters > 0 && (
              <View style={s.dot}>
                <T style={{ color: colors.primary, fontSize: 10, fontFamily: font.bold }}>{activeFilters}</T>
              </View>
            )}
          </Pressable>
        </Row>

        <Row style={{ marginTop: space(1.5) }}>
          {kindChips.map((k) => (
            <Pressable key={k} onPress={() => setKinds(toggle(kinds, k))} style={[s.kind, kinds.includes(k) && s.kindOn]}>
              <Ionicons name={kindInfo[k].icon} size={18} color={kinds.includes(k) ? colors.white : colors.primary} />
              <T v="caption" numberOfLines={1} style={{ marginTop: 3, color: kinds.includes(k) ? colors.white : colors.text }}>
                {kindInfo[k].label}
              </T>
            </Pressable>
          ))}
        </Row>

        <Pressable onPress={() => setShowWhen(!showWhen)} style={[s.when, when && s.whenOn]}>
          <Ionicons name="time-outline" size={18} color={when ? colors.white : colors.primary} />
          <T v="smallStrong" style={{ flex: 1, marginLeft: 8, color: when ? colors.white : colors.text }}>
            {when && whenStart
              ? `${when.day === 0 ? 'Bugun' : when.day === 1 ? 'Ertaga' : `${DAY_NAMES[whenStart.getDay()]}, ${whenStart.getDate()}`} · ${String(when.hour).padStart(2, '0')}:00–${String(when.hour + when.hours).padStart(2, '0')}:00`
              : 'Qachon? Kun va vaqtni tanlang'}
          </T>
          {when ? (
            <Pressable onPress={() => setWhen(null)} hitSlop={10}>
              <Ionicons name="close-circle" size={18} color={colors.white} />
            </Pressable>
          ) : (
            <Ionicons name={showWhen ? 'chevron-up' : 'chevron-down'} size={18} color={colors.textMuted} />
          )}
        </Pressable>
        {showWhen && <WhenPicker value={when} onChange={setWhen} onDone={() => setShowWhen(false)} />}

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: space(1.5), marginHorizontal: -space(2) }} contentContainerStyle={{ paddingHorizontal: space(2), gap: 8 }}>
          {typeChips.map((c) => (
            <Chip key={c.id} label={c.label} active={types.includes(c.id)} onPress={() => setTypes(toggle(types, c.id))} />
          ))}
          <Chip label="Bo'sh" icon="checkmark-circle-outline" active={onlyFree} onPress={() => setOnlyFree(!onlyFree)} />
          <Chip label="Sevimli" icon="heart-outline" active={onlyFav} onPress={() => setOnlyFav(!onlyFav)} />
        </ScrollView>

        {showFilters && (
          <Card style={{ marginTop: space(1.5) }}>
            <T v="smallStrong">Sig'im (kishi)</T>
            <Row style={{ marginTop: 8, flexWrap: 'wrap' }}>
              {capChips.map((c) => (
                <Chip key={c} label={c === 1 ? 'Har qanday' : `${c}+`} active={minCap === c} onPress={() => setMinCap(c)} />
              ))}
            </Row>
            <T v="smallStrong" style={{ marginTop: space(2) }}>
              Xususiyatlar
            </T>
            <Row style={{ marginTop: 8, flexWrap: 'wrap' }}>
              {featureChips.map((f) => (
                <Chip key={f} label={f} active={features.includes(f)} onPress={() => setFeatures(toggle(features, f))} />
              ))}
              <Chip label="Reyting 4.0+" icon="star-outline" active={minRating} onPress={() => setMinRating(!minRating)} />
            </Row>
            <T v="smallStrong" style={{ marginTop: space(2) }}>
              Saralash
            </T>
            <Row style={{ marginTop: 8, flexWrap: 'wrap' }}>
              {(
                [
                  ['avail', 'Bo\'sh joy'],
                  ['distance', 'Masofa'],
                  ['price', 'Narx'],
                  ['rating', 'Reyting'],
                ] as [Sort, string][]
              ).map(([id, label]) => (
                <Chip key={id} label={label} active={sort === id} onPress={() => setSort(id)} />
              ))}
            </Row>
            <Button
              title="Tozalash"
              kind="ghost"
              onPress={() => {
                setTypes([]);
                setFeatures([]);
                setMinCap(1);
                setMinRating(false);
                setOnlyFree(false);
                setSort('avail');
                setKinds([]);
                setWhen(null);
              }}
            />
          </Card>
        )}

        <Row style={{ marginTop: space(1.5), justifyContent: 'space-between' }}>
          <T v="small">{when ? `${results.length} ta joyda shu vaqtda bo'sh o'rin bor` : `${results.length} ta joy topildi`}</T>
          <View style={s.segment}>
            {(['list', 'map'] as const).map((m) => (
              <Pressable key={m} onPress={() => setMode(m)} style={[s.segItem, mode === m && s.segActive]}>
                <Ionicons name={m === 'list' ? 'list' : 'map-outline'} size={15} color={mode === m ? colors.white : colors.text} />
                <T v="caption" style={{ marginLeft: 4, color: mode === m ? colors.white : colors.text }}>
                  {m === 'list' ? 'Ro\'yxat' : 'Xarita'}
                </T>
              </Pressable>
            ))}
          </View>
        </Row>
      </View>

      {mode === 'map' ? (
        <MapView items={results.map((r) => ({ id: r.v.id, name: r.v.name, lat: r.v.lat, lng: r.v.lng, state: r.a.state }))} />
      ) : (
        <ScrollView contentContainerStyle={{ padding: space(2), paddingTop: space(1), gap: space(1.5), paddingBottom: space(4) }}>
          {results.length === 0 ? (
            <Empty
              icon="search-outline"
              title="Mos joy topilmadi"
              text={when ? "Bu vaqtda hamma joy band. Boshqa soat yoki kunni tanlang — boshqa mijozlar bron qilgan vaqtlar avtomatik chiqarib tashlanadi." : "Filtrlarni yumshating yoki yaqin joylarni ko'ring. Kutish ro'yxatiga qo'shilsangiz, joy bo'shaganda xabar beramiz."}
              action={
                <Button
                  title="Filtrlarni tozalash"
                  kind="secondary"
                  onPress={() => {
                    setTypes([]);
                    setFeatures([]);
                    setMinCap(1);
                    setOnlyFree(false);
                    setQ('');
                    setKinds([]);
                    setWhen(null);
                  }}
                />
              }
            />
          ) : (
            results.map(({ v, a, free }) => (
              <View key={v.id}>
                <VenueCard venue={v} />
                {when && free.length > 0 && (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 8 }} contentContainerStyle={{ gap: 8 }}>
                    {free.map((f) => {
                      const qq = quote(f.room, f.start, f.hours);
                      return (
                        <Pressable key={f.room.id} onPress={() => nav.push({ name: 'booking', roomId: f.room.id, start: f.start.toISOString(), hours: f.hours })} style={s.freeRoom}>
                          <Row gap={6}>
                            <View style={s.freeDot} />
                            <T v="smallStrong" numberOfLines={1}>{f.room.name}</T>
                          </Row>
                          <T v="caption" style={{ marginTop: 2 }}>
                            {qq.credits} kredit{qq.discount ? ` (−${qq.discount}%)` : ''} · bron →
                          </T>
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                )}
                {a.state === 'busy' && (
                  <Pressable onPress={() => toggleWaitlist(v.id)} style={s.wait}>
                    <Ionicons name={waitlist.includes(v.id) ? 'notifications' : 'notifications-outline'} size={16} color={colors.primary} />
                    <T v="smallStrong" style={{ color: colors.primary, marginLeft: 6 }}>
                      {waitlist.includes(v.id) ? 'Kutish ro\'yxatidasiz' : 'Joy bo\'shasa xabar bering'}
                    </T>
                  </Pressable>
                )}
              </View>
            ))
          )}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

/** Kun, boshlanish soati va davomiylik tanlash */
function WhenPicker({ value, onChange, onDone }: { value: When | null; onChange: (w: When) => void; onDone: () => void }) {
  const today = startOfDay(new Date(nowMs()));
  const [day, setDay] = useState(value?.day ?? 0);
  const [hour, setHour] = useState(value?.hour ?? Math.min(20, new Date(nowMs() + RULES.minLeadHours * 3600e3).getHours() + 1));
  const [hours, setHours] = useState(value?.hours ?? 2);
  const minHour = day === 0 ? new Date(nowMs() + RULES.minLeadHours * 3600e3).getHours() + 1 : 7;
  const hoursList = Array.from({ length: 23 - 7 }, (_, i) => i + 7).filter((h) => h >= minHour && h + hours <= 23);
  return (
    <Card style={{ marginTop: space(1) }}>
      <T v="smallStrong">Kun</T>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 8 }} contentContainerStyle={{ gap: 8 }}>
        {Array.from({ length: 14 }, (_, i) => {
          const d = addDays(today, i);
          const on = day === i;
          return (
            <Pressable key={i} onPress={() => setDay(i)} style={[s.day, on && s.dayOn]}>
              <T v="caption" style={{ color: on ? 'rgba(255,255,255,0.85)' : colors.textMuted }}>{i === 0 ? 'Bugun' : i === 1 ? 'Ertaga' : DAY_NAMES[d.getDay()]}</T>
              <T style={{ fontFamily: font.bold, fontSize: 18, color: on ? colors.white : colors.text }}>{d.getDate()}</T>
            </Pressable>
          );
        })}
      </ScrollView>
      <T v="smallStrong" style={{ marginTop: space(2) }}>Davomiylik</T>
      <Row style={{ marginTop: 8, flexWrap: 'wrap' }}>
        {[1, 2, 3, 4, 6, 8].map((h) => (
          <Chip key={h} label={`${h} soat`} active={hours === h} onPress={() => setHours(h)} />
        ))}
      </Row>
      <T v="smallStrong" style={{ marginTop: space(2) }}>Boshlanish</T>
      {hoursList.length === 0 ? (
        <T v="small" style={{ marginTop: 8 }}>Bugun uchun kech — ertangi kunni tanlang.</T>
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 8 }} contentContainerStyle={{ gap: 8 }}>
          {hoursList.map((h) => (
            <Chip key={h} label={`${String(h).padStart(2, '0')}:00`} active={hour === h} onPress={() => setHour(h)} />
          ))}
        </ScrollView>
      )}
      <Button
        title="Bo'sh joylarni ko'rsatish"
        icon="search"
        disabled={!hoursList.includes(hour)}
        style={{ marginTop: space(2) }}
        onPress={() => {
          onChange({ day, hour, hours });
          onDone();
        }}
      />
    </Card>
  );
}

/** Sxematik xarita (MVP prototip). Ishlab chiqishda: Yandex/Google Maps SDK. */
function MapView({ items }: { items: { id: string; name: string; lat: number; lng: number; state: Availability }[] }) {
  const nav = useNav();
  const [sel, setSel] = useState<string | null>(null);
  const bounds = { minLat: 41.27, maxLat: 41.38, minLng: 69.19, maxLng: 69.35 };
  const [w, setW] = useState(0);
  const [h, setH] = useState(0);
  const color = (st: Availability) => (st === 'free' ? colors.free : st === 'few' ? colors.few : colors.busy);
  const selected = items.find((i) => i.id === sel);
  return (
    <View style={{ flex: 1, margin: space(2), marginTop: space(1) }}>
      <View
        style={s.map}
        onLayout={(e) => {
          setW(e.nativeEvent.layout.width);
          setH(e.nativeEvent.layout.height);
        }}
      >
        {/* Ko'chalar va daryo — dekorativ */}
        <View style={[s.road, { top: '45%', left: 0, right: 0, height: 6 }]} />
        <View style={[s.road, { left: '52%', top: 0, bottom: 0, width: 6 }]} />
        <View style={[s.road, { top: '20%', left: '10%', right: '30%', height: 4, transform: [{ rotate: '-12deg' }] }]} />
        <View style={[s.river, { left: '30%', top: 0, bottom: 0 }]} />
        <View style={s.you}>
          <View style={s.youDot} />
        </View>
        {w > 0 &&
          items.map((it) => {
            const x = ((it.lng - bounds.minLng) / (bounds.maxLng - bounds.minLng)) * w;
            const y = (1 - (it.lat - bounds.minLat) / (bounds.maxLat - bounds.minLat)) * h;
            const active = sel === it.id;
            return (
              <Pressable key={it.id} onPress={() => setSel(it.id)} style={[s.pin, { left: x - 16, top: y - 32 }]} hitSlop={8}>
                <Ionicons name="location" size={active ? 40 : 32} color={active ? colors.primary : color(it.state)} />
              </Pressable>
            );
          })}
      </View>
      {selected && (
        <Card onPress={() => nav.push({ name: 'venue', venueId: selected.id })} style={{ position: 'absolute', left: 12, right: 12, bottom: 12 }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <T v="bodyStrong">{selected.name}</T>
            <AvailBadge state={selected.state} />
          </Row>
          <T v="smallStrong" style={{ color: colors.primary, marginTop: 6 }}>
            Ochish →
          </T>
        </Card>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  search: {
    flex: 1,
    height: 48,
    borderRadius: radius.input,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: space(1.5),
  },
  input: { flex: 1, marginLeft: 8, fontFamily: font.regular, fontSize: size.md, color: colors.text },
  iconBtn: { width: 48, height: 48, borderRadius: radius.input, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  dot: { position: 'absolute', top: 6, right: 6, width: 16, height: 16, borderRadius: 8, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  segment: { flexDirection: 'row', backgroundColor: colors.white, borderRadius: 999, padding: 3, borderWidth: 1, borderColor: colors.border },
  segItem: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, height: 30, borderRadius: 999 },
  segActive: { backgroundColor: colors.primary },
  kind: { flex: 1, height: 58, borderRadius: 14, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  kindOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  when: { marginTop: space(1), height: 48, borderRadius: radius.input, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.white, flexDirection: 'row', alignItems: 'center', paddingHorizontal: space(1.5) },
  whenOn: { backgroundColor: colors.primaryDark, borderColor: colors.primaryDark },
  day: { width: 58, height: 60, borderRadius: 14, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.white },
  dayOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  freeRoom: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, backgroundColor: colors.freeSoft, borderWidth: 1, borderColor: colors.free, maxWidth: 220 },
  freeDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.free },
  wait: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', height: 40, marginTop: -4, backgroundColor: colors.primarySoft, borderBottomLeftRadius: 12, borderBottomRightRadius: 12 },
  map: { flex: 1, borderRadius: 16, backgroundColor: '#EFEAF1', overflow: 'hidden', borderWidth: 1, borderColor: colors.border },
  road: { position: 'absolute', backgroundColor: '#FFFFFF' },
  river: { position: 'absolute', width: 10, backgroundColor: '#CFE3F2', transform: [{ rotate: '8deg' }] },
  pin: { position: 'absolute' },
  you: { position: 'absolute', left: '53%', top: '52%', width: 22, height: 22, borderRadius: 11, backgroundColor: 'rgba(124,32,134,0.2)', alignItems: 'center', justifyContent: 'center' },
  youDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.primary, borderWidth: 2, borderColor: colors.white },
});
