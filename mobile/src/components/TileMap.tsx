import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Image, PanResponder, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Venue } from '../data/types';
import { distanceKm, userLocation } from '../data/venues';
import { openTaxi } from '../logic/navigate';
import { useNav } from '../store/Nav';
import { Availability } from '../logic/rules';
import { colors, font, radius, shadow } from '../theme';
import { kindInfo, photoUri } from './VenueMedia';
import { Row, Stars, T } from './ui';

/**
 * Haqiqiy xarita: Google xarita tayllari (o'zbekcha yozuvlar, do'kon/POI belgilari yashirilgan — toza fon). Native modul talab qilmaydi —
 * Expo Go, iOS, Android va webda bir xil ishlaydi. Har bir filial — rasmli marker; bosilsa karta ochiladi.
 */
export const TILE = 256;
export const MIN_Z = 10, MAX_Z = 18;
// POI (do'kon, kafe) belgilari o'chirilgan — xaritada faqat bizning filiallar ko'rinadi
const STYLE = encodeURIComponent('s.t:2|p.v:off');
export const tileUrl = (z: number, x: number, y: number) =>
  `https://mt${(x + y) % 4}.google.com/vt/lyrs=m&x=${x}&y=${y}&z=${z}&hl=uz&scale=2&apistyle=${STYLE}`;
export const MAP_ATTR = 'Xarita © Google';

export const project = (lat: number, lng: number, z: number) => {
  const n = TILE * 2 ** z;
  const s = Math.sin((lat * Math.PI) / 180);
  return { x: ((lng + 180) / 360) * n, y: (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n };
};
export const unproject = (x: number, y: number, z: number) => {
  const n = TILE * 2 ** z;
  const lng = (x / n) * 360 - 180;
  const lat = (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / n))) * 180) / Math.PI;
  return { lat, lng };
};

export type MapItem = { venue: Venue; state?: Availability; note?: string };
const stateColor: Record<Availability, string> = { free: colors.free, few: colors.few, busy: colors.busy };

export function TileMap({ items, onOpen, style, initialId }: { items: MapItem[]; onOpen: (venueId: string) => void; style?: object; initialId?: string }) {
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [z, setZ] = useState(12);
  const [center, setCenter] = useState(userLocation);
  const [sel, setSel] = useState<string | null>(initialId ?? null);
  const fitted = useRef(false);
  const start = useRef({ x: 0, y: 0 });
  const live = useRef({ z, center });
  live.current = { z, center };

  // Barcha filiallar ko'rinadigan masshtab
  const fit = () => {
    if (!items.length || !size.w) return;
    const lats = items.map((i) => i.venue.lat), lngs = items.map((i) => i.venue.lng);
    const c = { lat: (Math.min(...lats) + Math.max(...lats)) / 2, lng: (Math.min(...lngs) + Math.max(...lngs)) / 2 };
    let zz = MAX_Z;
    while (zz > MIN_Z) {
      const a = project(Math.max(...lats), Math.min(...lngs), zz), b = project(Math.min(...lats), Math.max(...lngs), zz);
      if (b.x - a.x < size.w - 80 && b.y - a.y < size.h - 160) break;
      zz--;
    }
    setZ(Math.min(zz, 15));
    setCenter(c);
  };
  useEffect(() => {
    if (!fitted.current && size.w && items.length) {
      fitted.current = true;
      const first = initialId && items.find((i) => i.venue.id === initialId);
      if (first) {
        setZ(15);
        setCenter({ lat: first.venue.lat, lng: first.venue.lng });
      } else fit();
    }
  }, [size.w, items.length]);

  const pan = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) + Math.abs(g.dy) > 4,
        onPanResponderGrant: () => {
          start.current = project(live.current.center.lat, live.current.center.lng, live.current.z);
        },
        onPanResponderMove: (_, g) => {
          setCenter(unproject(start.current.x - g.dx, start.current.y - g.dy, live.current.z));
        },
      }),
    [],
  );

  const zoom = (d: number) => {
    Haptics.selectionAsync().catch(() => {});
    setZ((v) => Math.max(MIN_Z, Math.min(MAX_Z, v + d)));
  };
  const focus = (v: Venue) => {
    Haptics.selectionAsync().catch(() => {});
    setSel(v.id);
    setCenter({ lat: v.lat - 0.004 * 2 ** (13 - z), lng: v.lng });
  };

  const c = project(center.lat, center.lng, z);
  const left = c.x - size.w / 2, top = c.y - size.h / 2;
  const tiles: { key: string; x: number; y: number; url: string }[] = [];
  if (size.w) {
    const n = 2 ** z;
    for (let tx = Math.floor(left / TILE); tx <= Math.floor((left + size.w) / TILE); tx++)
      for (let ty = Math.floor(top / TILE); ty <= Math.floor((top + size.h) / TILE); ty++) {
        if (ty < 0 || ty >= n) continue;
        const wx = ((tx % n) + n) % n;
        tiles.push({ key: `${z}/${tx}/${ty}`, x: tx * TILE - left, y: ty * TILE - top, url: tileUrl(z, wx, ty) });
      }
  }
  const me = project(userLocation.lat, userLocation.lng, z);
  // Yaqin filiallar klasterga birlashadi (1Fit kabi): bosilsa — yaqinlashadi
  const clusters = useMemo(() => {
    const out: { x: number; y: number; items: MapItem[] }[] = [];
    const R = 44;
    for (const it of items.slice().sort((a, b) => b.venue.lat - a.venue.lat)) {
      const p = project(it.venue.lat, it.venue.lng, z);
      const hit = it.venue.id !== sel && z < MAX_Z ? out.find((c) => c.items[0].venue.id !== sel && Math.hypot(c.x - p.x, c.y - p.y) < R) : undefined;
      if (hit) {
        hit.items.push(it);
        hit.x = (hit.x * (hit.items.length - 1) + p.x) / hit.items.length;
        hit.y = (hit.y * (hit.items.length - 1) + p.y) / hit.items.length;
      } else out.push({ x: p.x, y: p.y, items: [it] });
    }
    return out;
  }, [items, z, sel]);
  const zoomTo = (cl: { items: MapItem[] }) => {
    Haptics.selectionAsync().catch(() => {});
    const lats = cl.items.map((i) => i.venue.lat), lngs = cl.items.map((i) => i.venue.lng);
    setCenter({ lat: (Math.min(...lats) + Math.max(...lats)) / 2, lng: (Math.min(...lngs) + Math.max(...lngs)) / 2 });
    setZ((v) => Math.min(MAX_Z, v + 2));
  };
  const selected = items.find((i) => i.venue.id === sel);

  return (
    <View
      style={[s.wrap, style]}
      onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
      {...(Platform.OS === 'web' ? ({ onWheel: (e: { deltaY: number }) => { if (Math.abs(e.deltaY) > 4) setZ((v) => Math.max(MIN_Z, Math.min(MAX_Z, v + (e.deltaY < 0 ? 1 : -1)))); } } as object) : {})}
    >
      <View style={StyleSheet.absoluteFill} {...pan.panHandlers}>
        {tiles.map((t) => (
          <Image key={t.key} source={{ uri: t.url }} style={{ position: 'absolute', left: t.x, top: t.y, width: TILE, height: TILE }} />
        ))}
        <View pointerEvents="none" style={[s.me, { left: me.x - left - 9, top: me.y - top - 9 }]}>
          <View style={s.meDot} />
        </View>
        {clusters.map((cl) => {
          const x = cl.x - left, y = cl.y - top;
          if (x < -60 || y < -80 || x > size.w + 60 || y > size.h + 30) return null;
          if (cl.items.length > 1)
            return <Cluster key={cl.items[0].venue.id + cl.items.length} x={x} y={y} count={cl.items.length} onPress={() => zoomTo(cl)} />;
          const it = cl.items[0];
          return <Marker key={it.venue.id} item={it} x={x} y={y} active={sel === it.venue.id} label={z >= 14} onPress={() => focus(it.venue)} />;
        })}
      </View>

      <View style={s.ctrls}>
        <Ctrl icon="add" onPress={() => zoom(1)} />
        <Ctrl icon="remove" onPress={() => zoom(-1)} />
        <Ctrl icon="scan-outline" onPress={fit} />
        <Ctrl icon="locate" onPress={() => { setCenter(userLocation); setZ(14); }} />
      </View>
      <View pointerEvents="none" style={s.attr}>
        <Text style={{ fontSize: 9, color: colors.textMuted }}>{MAP_ATTR}</Text>
      </View>

      {selected && <MapCard item={selected} onClose={() => setSel(null)} onOpen={() => onOpen(selected.venue.id)} />}
    </View>
  );
}

function Cluster({ x, y, count, onPress }: { x: number; y: number; count: number; onPress: () => void }) {
  const S = count > 9 ? 48 : 42;
  return (
    <Pressable onPress={onPress} hitSlop={6} style={{ position: 'absolute', left: x - S / 2, top: y - S / 2, zIndex: 5 }}>
      <View style={[s.cluster, { width: S, height: S, borderRadius: S / 2 }]}>
        <Text style={{ fontFamily: font.bold, fontSize: 15, color: colors.white }}>{count}</Text>
      </View>
    </Pressable>
  );
}

function Marker({ item, x, y, active, label, onPress }: { item: MapItem; x: number; y: number; active: boolean; label: boolean; onPress: () => void }) {
  const v = item.venue;
  const sc = useRef(new Animated.Value(active ? 1 : 0)).current;
  useEffect(() => {
    Animated.spring(sc, { toValue: active ? 1 : 0, useNativeDriver: true, speed: 20, bounciness: 12 }).start();
  }, [active]);
  const photo = v.photos?.[0];
  const ring = item.state ? stateColor[item.state] : colors.primary;
  const S = 40;
  return (
    <Animated.View style={{ position: 'absolute', left: x - S / 2, top: y - S - 8, alignItems: 'center', zIndex: active ? 10 : 1, transform: [{ scale: sc.interpolate({ inputRange: [0, 1], outputRange: [1, 1.25] }) }] }}>
      <Pressable onPress={onPress} hitSlop={6} style={{ alignItems: 'center' }}>
        <View style={[s.pin, { width: S, height: S, borderRadius: S / 2, borderColor: active ? colors.primary : colors.white }]}>
          {photo ? (
            <Image source={{ uri: photoUri(photo) }} style={{ width: S - 6, height: S - 6, borderRadius: (S - 6) / 2 }} />
          ) : (
            <View style={{ width: S - 6, height: S - 6, borderRadius: (S - 6) / 2, backgroundColor: v.color || colors.primary, alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name={kindInfo[v.kind ?? 'coworking'].icon} size={18} color={colors.white} />
            </View>
          )}
          <View style={[s.state, { backgroundColor: ring }]} />
        </View>
        <View style={[s.tip, { borderTopColor: active ? colors.primary : colors.white }]} />
        {(label || active) && (
          <View style={s.label}>
            <Text numberOfLines={1} style={{ fontFamily: font.semibold, fontSize: 11, color: colors.text, maxWidth: 120 }}>
              {v.name.replace('C Space ', '')}
            </Text>
          </View>
        )}
      </Pressable>
    </Animated.View>
  );
}

function MapCard({ item, onClose, onOpen }: { item: MapItem; onClose: () => void; onOpen: () => void }) {
  const v = item.venue;
  const up = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    up.setValue(0);
    Animated.spring(up, { toValue: 1, useNativeDriver: true, speed: 16, bounciness: 6 }).start();
  }, [v.id]);
  const km = distanceKm(v.lat, v.lng);
  const photo = v.photos?.[0];
  const nav = useNav();
  return (
    <Animated.View style={[s.card, { opacity: up, transform: [{ translateY: up.interpolate({ inputRange: [0, 1], outputRange: [40, 0] }) }] }]}>
      <Pressable onPress={onOpen}>
        <Row gap={12} style={{ alignItems: 'flex-start' }}>
          {photo ? (
            <Image source={{ uri: photoUri(photo) }} style={s.cardImg} />
          ) : (
            <View style={[s.cardImg, { backgroundColor: v.color || colors.primary, alignItems: 'center', justifyContent: 'center' }]}>
              <Ionicons name={kindInfo[v.kind ?? 'coworking'].icon} size={28} color={colors.white} />
            </View>
          )}
          <View style={{ flex: 1 }}>
            <T v="bodyStrong" numberOfLines={1}>{v.name}</T>
            <T v="caption" numberOfLines={1}>{v.district} · {v.address}</T>
            <Row gap={6} style={{ marginTop: 4 }}>
              <Stars value={v.rating} sizePx={12} />
              <T v="caption">{v.rating.toFixed(1)} · {km < 1 ? `${Math.round(km * 1000)} m` : `${km.toFixed(1)} km`} · {v.hours}</T>
            </Row>
            {item.note && <T v="caption" style={{ color: colors.free, marginTop: 2 }}>{item.note}</T>}
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Yopish" onPress={onClose} hitSlop={10}>
            <Ionicons name="close" size={20} color={colors.textMuted} />
          </Pressable>
        </Row>
      </Pressable>
      <Row gap={8} style={{ marginTop: 12 }}>
        <Pressable onPress={onOpen} style={[s.cta, { backgroundColor: colors.primary, flex: 1.3 }]}>
          <Text style={s.ctaText}>Bron qilish</Text>
        </Pressable>
        <Pressable onPress={() => openTaxi({ lat: v.lat, lng: v.lng, name: v.name })} style={[s.cta, { backgroundColor: '#FCE000' }]}>
          <Ionicons name="car-sport" size={16} color="#21201F" />
          <Text style={[s.ctaText, { color: '#21201F' }]}>Taksi</Text>
        </Pressable>
        <Pressable onPress={() => nav.push({ name: 'route', venueId: v.id })} style={[s.cta, { backgroundColor: colors.primarySoft }]}>
          <Ionicons name="navigate" size={16} color={colors.primary} />
        </Pressable>
      </Row>
    </Animated.View>
  );
}

function Ctrl({ icon, onPress }: { icon: keyof typeof Ionicons.glyphMap; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={s.ctrl}>
      <Ionicons name={icon} size={20} color={colors.text} />
    </Pressable>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, overflow: 'hidden', backgroundColor: '#F2EFE9', borderRadius: 18, ...(Platform.OS === 'web' ? ({ cursor: 'grab', userSelect: 'none' } as object) : {}) },
  cluster: { backgroundColor: colors.primary, borderWidth: 3, borderColor: 'rgba(255,255,255,0.95)', alignItems: 'center', justifyContent: 'center', ...shadow, shadowOpacity: 0.28, elevation: 6 },
  pin: { backgroundColor: colors.white, borderWidth: 3, alignItems: 'center', justifyContent: 'center', ...shadow, shadowOpacity: 0.25, elevation: 5 },
  state: { position: 'absolute', right: -2, top: -2, width: 13, height: 13, borderRadius: 7, borderWidth: 2, borderColor: colors.white },
  tip: { width: 0, height: 0, borderLeftWidth: 7, borderRightWidth: 7, borderTopWidth: 9, borderLeftColor: 'transparent', borderRightColor: 'transparent', marginTop: -1 },
  label: { marginTop: 2, backgroundColor: 'rgba(255,255,255,0.95)', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6 },
  me: { position: 'absolute', width: 18, height: 18, borderRadius: 9, backgroundColor: 'rgba(37,125,224,0.25)', alignItems: 'center', justifyContent: 'center' },
  meDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#257DE0', borderWidth: 2, borderColor: colors.white },
  ctrls: { position: 'absolute', right: 10, top: 10, gap: 8 },
  ctrl: { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center', ...shadow, shadowOpacity: 0.15 },
  attr: { position: 'absolute', left: 8, bottom: 4, backgroundColor: 'rgba(255,255,255,0.8)', paddingHorizontal: 5, borderRadius: 4 },
  card: { position: 'absolute', left: 10, right: 10, bottom: 10, backgroundColor: colors.white, borderRadius: radius.card + 4, padding: 12, ...shadow, shadowOpacity: 0.18, elevation: 8 },
  cardImg: { width: 76, height: 76, borderRadius: 12 },
  cta: { height: 44, borderRadius: 12, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  ctaText: { fontFamily: font.semibold, color: colors.white, fontSize: 14 },
});
