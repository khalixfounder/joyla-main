import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Image, PanResponder, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Polyline } from 'react-native-svg';
import { MAX_Z, MIN_Z, project, TILE, tileUrl, unproject } from '../components/TileMap';
import { kindInfo, photoUri } from '../components/VenueMedia';
import { venueById } from '../data/venues';
import { bearing, currentLocation, distM, fetchRoute, LatLng, RouteInfo, RouteMode, RouteStep, watchLocation } from '../logic/location';
import { openTaxi } from '../logic/navigate';
import { useNav } from '../store/Nav';
import { colors, font, shadow } from '../theme';

const fmtDist = (m: number) => (m < 1000 ? `${Math.max(10, Math.round(m / 10) * 10)} m` : `${(m / 1000).toFixed(1)} km`);
const fmtTime = (s: number) => {
  const m = Math.max(1, Math.round(s / 60));
  return m < 60 ? `${m} daq` : `${Math.floor(m / 60)} soat ${m % 60} daq`;
};
const clock = (ms: number) => {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

/** Marshrutdagi eng yaqin nuqta indeksi va undan uzoqlik */
function nearest(points: LatLng[], p: LatLng) {
  let best = 0, bd = Infinity;
  for (let i = 0; i < points.length; i++) {
    const d = distM(points[i], p);
    if (d < bd) { bd = d; best = i; }
  }
  return { i: best, off: bd };
}
const pathLen = (pts: LatLng[], from: number, to = pts.length - 1) => {
  let s = 0;
  for (let i = from; i < to; i++) s += distM(pts[i], pts[i + 1]);
  return s;
};

/** Ilova ichidagi yo'l ko'rsatish: marshrut (mashina/piyoda) va "Ketdik" — jonli navigatsiya */
export function RouteScreen({ venueId }: { venueId: string }) {
  const nav = useNav();
  const v = venueById(venueId);
  const dest = { lat: v.lat, lng: v.lng };
  const [from, setFrom] = useState<LatLng | null>(null);
  const [real, setReal] = useState(true);
  const [mode, setMode] = useState<RouteMode>('car');
  const [route, setRoute] = useState<Record<RouteMode, RouteInfo | null>>({ car: null, foot: null });
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [z, setZ] = useState(13);
  const [center, setCenter] = useState<LatLng>(dest);
  // Navigatsiya
  const [going, setGoing] = useState(false);
  const [pos, setPos] = useState<LatLng | null>(null);
  const [heading, setHeading] = useState(0);
  const [follow, setFollow] = useState(true);
  const [arrived, setArrived] = useState(false);
  const lastPos = useRef<LatLng | null>(null);
  const rerouting = useRef(0);
  const start = useRef({ x: 0, y: 0 });
  const live = useRef({ z, center });
  live.current = { z, center };

  useEffect(() => {
    currentLocation().then(({ pos, real }) => { setFrom(pos); setReal(real); });
  }, []);
  useEffect(() => {
    if (!from) return;
    (['car', 'foot'] as RouteMode[]).forEach((m) => fetchRoute(from, dest, m).then((r) => setRoute((x) => ({ ...x, [m]: r }))));
  }, [from]);

  const cur = route[mode];
  const me = pos ?? from;

  // Marshrut to'liq ko'rinadigan masshtab
  const fit = () => {
    const pts = cur?.points.length ? cur.points : from ? [from, dest] : [dest];
    if (!size.w) return;
    const lats = pts.map((p) => p.lat), lngs = pts.map((p) => p.lng);
    let zz = MAX_Z;
    while (zz > MIN_Z) {
      const a = project(Math.max(...lats), Math.min(...lngs), zz), b = project(Math.min(...lats), Math.max(...lngs), zz);
      if (b.x - a.x < size.w - 70 && b.y - a.y < size.h - 300) break;
      zz--;
    }
    const mid = project((Math.max(...lats) + Math.min(...lats)) / 2, (Math.max(...lngs) + Math.min(...lngs)) / 2, zz);
    setZ(zz);
    setCenter(unproject(mid.x, mid.y + 110, zz)); // pastdagi kartochka uchun joy
  };
  useEffect(() => { if (!going) fit(); }, [cur, size.w]);

  // ---- "Ketdik": joylashuvni kuzatish ----
  useEffect(() => {
    if (!going) return;
    if (from) setPos(from);
    return watchLocation((p, h) => {
      const prev = lastPos.current;
      if (prev && distM(prev, p) > 3) setHeading(h ?? bearing(prev, p));
      lastPos.current = p;
      setPos(p);
    });
  }, [going]);

  // Kamerani foydalanuvchi ortidan yurgizish (u ekranning pastroq qismida turadi)
  useEffect(() => {
    if (!going || !follow || !me || !size.h) return;
    const q = project(me.lat, me.lng, z);
    setCenter(unproject(q.x, q.y - size.h * 0.12, z));
  }, [me?.lat, me?.lng, going, follow, z, size.h]);

  // Progress: qolgan masofa, keyingi burilish, yo'ldan chiqib ketish
  const prog = useMemo(() => {
    if (!going || !cur || !me) return null;
    const { i, off } = nearest(cur.points, me);
    const left = pathLen(cur.points, i) + Math.min(off, 50);
    const remain = cur.distance ? (cur.duration * left) / cur.distance : left / (mode === 'car' ? 8 : 1.3);
    let next: RouteStep | null = null, toNext = 0;
    for (const st of cur.steps) {
      if (st.kind === 'depart') continue;
      const si = nearest(cur.points, st.at).i;
      if (si > i + 0 || (st.kind === 'arrive' && si >= i)) {
        next = st;
        toNext = pathLen(cur.points, i, si) + (si === i ? distM(me, st.at) : 0);
        break;
      }
    }
    if (!next) next = cur.steps[cur.steps.length - 1] ?? null;
    return { idx: i, off, left, remain, next, toNext };
  }, [going, cur, me?.lat, me?.lng]);

  useEffect(() => {
    if (!prog || !me) return;
    if (prog.left < 40 || distM(me, dest) < 40) {
      if (!arrived) { setArrived(true); Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}); }
      return;
    }
    // Yo'ldan chiqib ketdi — marshrutni yangilash (15 soniyada bir marta)
    if (prog.off > (mode === 'car' ? 70 : 45) && Date.now() - rerouting.current > 15000) {
      rerouting.current = Date.now();
      fetchRoute(me, dest, mode).then((r) => setRoute((x) => ({ ...x, [mode]: r })));
    }
  }, [prog?.left, prog?.off]);

  const go = () => {
    if (!cur) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    setArrived(false);
    setFollow(true);
    setZ(mode === 'car' ? 16 : 17);
    if (from && cur.points[1]) setHeading(bearing(cur.points[0], cur.points[1]));
    setGoing(true);
  };
  const stop = () => {
    Haptics.selectionAsync().catch(() => {});
    setGoing(false);
    setPos(null);
    setFollow(true);
    setTimeout(fit, 0);
  };

  const pan = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) + Math.abs(g.dy) > 4,
    onPanResponderGrant: () => { setFollow(false); start.current = project(live.current.center.lat, live.current.center.lng, live.current.z); },
    onPanResponderMove: (_, g) => setCenter(unproject(start.current.x - g.dx, start.current.y - g.dy, live.current.z)),
  }), []);

  const c = project(center.lat, center.lng, z);
  const left = c.x - size.w / 2, top = c.y - size.h / 2;
  const tiles: { key: string; x: number; y: number; url: string }[] = [];
  if (size.w) {
    const n = 2 ** z;
    for (let tx = Math.floor(left / TILE); tx <= Math.floor((left + size.w) / TILE); tx++)
      for (let ty = Math.floor(top / TILE); ty <= Math.floor((top + size.h) / TILE); ty++)
        if (ty >= 0 && ty < n) tiles.push({ key: `${z}/${tx}/${ty}`, x: tx * TILE - left, y: ty * TILE - top, url: tileUrl(z, ((tx % n) + n) % n, ty) });
  }
  const px = (p: LatLng) => { const q = project(p.lat, p.lng, z); return { x: q.x - left, y: q.y - top }; };
  // Navigatsiyada faqat qolgan qism chiziladi
  const shown = cur ? (going && prog && me ? [me, ...cur.points.slice(prog.idx + 1)] : cur.points) : [];
  const line = shown.map((p) => { const q = px(p); return `${q.x.toFixed(1)},${q.y.toFixed(1)}`; }).join(' ');
  const d = px(dest);
  const mePx = me ? px(me) : null;
  const photo = v.photos?.[0];
  const accent = mode === 'car' ? colors.primary : '#257DE0';

  return (
    <View style={{ flex: 1, backgroundColor: '#F2EFE9' }} onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
      <View style={StyleSheet.absoluteFill} {...pan.panHandlers}>
        {tiles.map((t) => <Image key={t.key} source={{ uri: t.url }} style={{ position: 'absolute', left: t.x, top: t.y, width: TILE, height: TILE }} />)}
        {size.w > 0 && cur && (
          <Svg width={size.w} height={size.h} style={StyleSheet.absoluteFill} pointerEvents="none">
            <Polyline points={line} fill="none" stroke="#FFFFFF" strokeWidth={going ? 12 : 9} strokeLinejoin="round" strokeLinecap="round" />
            <Polyline points={line} fill="none" stroke={accent} strokeWidth={going ? 7 : 5} strokeLinejoin="round" strokeLinecap="round" strokeDasharray={mode === 'foot' ? (going ? '1,12' : '1,9') : undefined} />
          </Svg>
        )}
        {mePx && (going ? (
          <View pointerEvents="none" style={[s.arrowWrap, { left: mePx.x - 22, top: mePx.y - 22 }]}>
            <View style={[s.arrow, { transform: [{ rotate: `${heading - 45}deg` }] }]}>
              <Ionicons name="navigate" size={22} color={accent} />
            </View>
          </View>
        ) : (
          <View pointerEvents="none" style={[s.me, { left: mePx.x - 14, top: mePx.y - 14 }]}><View style={s.meDot} /></View>
        ))}
        <View pointerEvents="none" style={{ position: 'absolute', left: d.x - 25, top: d.y - 60, alignItems: 'center' }}>
          <View style={s.pin}>
            {photo ? <Image source={{ uri: photoUri(photo) }} style={{ width: 42, height: 42, borderRadius: 21 }} /> : <View style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: v.color || colors.primary, alignItems: 'center', justifyContent: 'center' }}><Ionicons name={kindInfo[v.kind ?? 'coworking'].icon} size={18} color="#fff" /></View>}
          </View>
          <View style={s.tip} />
        </View>
      </View>

      {going ? (
        <SafeAreaView edges={['top']} style={s.navTop} pointerEvents="box-none">
          <View style={[s.turnCard, { backgroundColor: arrived ? colors.free : accent }]}>
            <View style={s.turnIcon}>
              {arrived || prog?.next?.kind === 'arrive' ? (
                <Ionicons name="flag" size={30} color="#fff" />
              ) : prog?.next?.kind === 'round' ? (
                <Ionicons name="sync" size={30} color="#fff" />
              ) : prog?.next?.kind === 'uturn' ? (
                <Ionicons name="arrow-undo" size={30} color="#fff" />
              ) : (
                <View style={{ transform: [{ rotate: `${prog?.next?.turn ?? 0}deg` }] }}><Ionicons name="arrow-up" size={32} color="#fff" /></View>
              )}
            </View>
            <View style={{ flex: 1 }}>
              {arrived ? (
                <>
                  <Text style={s.turnDist}>Yetib keldingiz!</Text>
                  <Text style={s.turnText} numberOfLines={2}>{v.name} · {v.address}</Text>
                </>
              ) : prog?.next ? (
                <>
                  <Text style={s.turnDist}>{fmtDist(prog.toNext)}</Text>
                  <Text style={s.turnText} numberOfLines={1}>{prog.next.text}</Text>
                  {!!prog.next.street && prog.next.kind !== 'arrive' && <Text style={s.turnStreet} numberOfLines={1}>{prog.next.street}</Text>}
                </>
              ) : (
                <Text style={s.turnText}>Marshrut hisoblanmoqda…</Text>
              )}
            </View>
          </View>
          {!real && <View style={s.warn}><Text style={s.warnText}>Joylashuvga ruxsat bering — aks holda navigatsiya joyingizni ko'rmaydi</Text></View>}
        </SafeAreaView>
      ) : (
        <SafeAreaView edges={['top']} style={s.topBar} pointerEvents="box-none">
          <Pressable onPress={nav.pop} style={s.roundBtn}><Ionicons name="chevron-back" size={22} color={colors.text} /></Pressable>
          <View style={s.titlePill}>
            <Text style={{ fontFamily: font.semibold, fontSize: 14, color: colors.text }} numberOfLines={1}>{v.name}</Text>
            {!real && <Text style={{ fontFamily: font.regular, fontSize: 11.5, color: colors.textMuted }}>Joylashuv aniqlanmadi — shahar markazidan</Text>}
          </View>
          <View style={{ gap: 8 }}>
            <Pressable onPress={() => { Haptics.selectionAsync().catch(() => {}); setZ((x) => Math.min(MAX_Z, x + 1)); }} style={s.roundBtn}><Ionicons name="add" size={20} color={colors.text} /></Pressable>
            <Pressable onPress={() => setZ((x) => Math.max(MIN_Z, x - 1))} style={s.roundBtn}><Ionicons name="remove" size={20} color={colors.text} /></Pressable>
            <Pressable onPress={fit} style={s.roundBtn}><Ionicons name="scan-outline" size={19} color={colors.text} /></Pressable>
          </View>
        </SafeAreaView>
      )}

      {going && (
        <View style={s.sideCtrls} pointerEvents="box-none">
          <Pressable onPress={() => setZ((x) => Math.min(MAX_Z, x + 1))} style={s.roundBtn}><Ionicons name="add" size={20} color={colors.text} /></Pressable>
          <Pressable onPress={() => setZ((x) => Math.max(MIN_Z, x - 1))} style={s.roundBtn}><Ionicons name="remove" size={20} color={colors.text} /></Pressable>
          {!follow && (
            <Pressable onPress={() => setFollow(true)} style={[s.roundBtn, { backgroundColor: accent }]}><Ionicons name="locate" size={20} color="#fff" /></Pressable>
          )}
        </View>
      )}

      {going ? (
        <SafeAreaView edges={['bottom']} style={s.sheet}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ flex: 1 }}>
              <Text style={s.etaBig}>{prog ? fmtTime(prog.remain) : '…'}</Text>
              <Text style={s.etaSub}>
                {prog ? `${fmtDist(prog.left)} · ${clock(Date.now() + prog.remain * 1000)} da yetib borasiz` : ''}
              </Text>
            </View>
            <Pressable onPress={stop} style={[s.cta, { backgroundColor: arrived ? colors.primary : '#E5484D', paddingHorizontal: 20 }]}>
              <Ionicons name={arrived ? 'checkmark' : 'close'} size={18} color="#fff" />
              <Text style={s.ctaText}>{arrived ? 'Tayyor' : "To'xtatish"}</Text>
            </Pressable>
          </View>
        </SafeAreaView>
      ) : (
        <SafeAreaView edges={['bottom']} style={s.sheet}>
          <View style={s.modes}>
            {(['car', 'foot'] as RouteMode[]).map((m) => {
              const r = route[m];
              const on = mode === m;
              return (
                <Pressable key={m} onPress={() => { Haptics.selectionAsync().catch(() => {}); setMode(m); }} style={[s.mode, on && { backgroundColor: m === 'car' ? colors.primary : '#257DE0' }]}>
                  <Ionicons name={m === 'car' ? 'car' : 'walk'} size={20} color={on ? colors.white : colors.text} />
                  <View>
                    <Text style={[s.modeTime, on && { color: colors.white }]}>{r ? fmtTime(r.duration) : '…'}</Text>
                    <Text style={[s.modeDist, on && { color: 'rgba(255,255,255,0.85)' }]}>{r ? `${fmtDist(r.distance)} · ${m === 'car' ? 'mashinada' : 'piyoda'}` : m === 'car' ? 'Mashinada' : 'Piyoda'}</Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
          {!cur && <View style={{ paddingVertical: 8, alignItems: 'center' }}><ActivityIndicator color={colors.primary} /></View>}
          <Text style={s.addr} numberOfLines={2}>{v.address}{v.landmark ? ` · ${v.landmark}` : ''}</Text>
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
            <Pressable accessibilityLabel="Ketdik" disabled={!cur} onPress={go} style={[s.cta, { backgroundColor: accent, flex: 1.3, opacity: cur ? 1 : 0.5 }]}>
              <Ionicons name="navigate" size={18} color="#fff" />
              <Text style={s.ctaText}>Ketdik</Text>
            </Pressable>
            <Pressable onPress={() => openTaxi({ lat: v.lat, lng: v.lng, name: v.name }, from ?? undefined)} style={[s.cta, { backgroundColor: '#FCE000', flex: 1 }]}>
              <Ionicons name="car-sport" size={18} color="#21201F" />
              <Text style={[s.ctaText, { color: '#21201F' }]}>Yandex Go</Text>
            </Pressable>
          </View>
        </SafeAreaView>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  topBar: { position: 'absolute', left: 12, right: 12, top: 0, flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingTop: Platform.OS === 'web' ? 12 : 0 },
  navTop: { position: 'absolute', left: 12, right: 12, top: 0, paddingTop: Platform.OS === 'web' ? 12 : 0, gap: 8 },
  turnCard: { flexDirection: 'row', alignItems: 'center', gap: 14, borderRadius: 20, padding: 14, ...shadow, shadowOpacity: 0.25 },
  turnIcon: { width: 52, height: 52, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' },
  turnDist: { fontFamily: font.bold, fontSize: 24, color: '#fff' },
  turnText: { fontFamily: font.semibold, fontSize: 15, color: '#fff', marginTop: 1 },
  turnStreet: { fontFamily: font.regular, fontSize: 13, color: 'rgba(255,255,255,0.85)', marginTop: 1 },
  warn: { backgroundColor: 'rgba(33,32,31,0.85)', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8 },
  warnText: { fontFamily: font.medium, fontSize: 12.5, color: '#fff' },
  sideCtrls: { position: 'absolute', right: 12, bottom: 130, gap: 8 },
  roundBtn: { width: 42, height: 42, borderRadius: 21, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center', ...shadow, shadowOpacity: 0.16 },
  titlePill: { flex: 1, minHeight: 42, borderRadius: 21, backgroundColor: colors.white, paddingHorizontal: 16, justifyContent: 'center', ...shadow, shadowOpacity: 0.16 },
  me: { position: 'absolute', width: 28, height: 28, borderRadius: 14, backgroundColor: 'rgba(37,125,224,0.22)', alignItems: 'center', justifyContent: 'center' },
  meDot: { width: 14, height: 14, borderRadius: 7, backgroundColor: '#257DE0', borderWidth: 3, borderColor: '#fff' },
  arrowWrap: { position: 'absolute', width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(37,125,224,0.16)', alignItems: 'center', justifyContent: 'center' },
  arrow: { width: 34, height: 34, borderRadius: 17, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', ...shadow, shadowOpacity: 0.3 },
  pin: { width: 50, height: 50, borderRadius: 25, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: colors.primary, ...shadow, shadowOpacity: 0.3 },
  tip: { width: 0, height: 0, borderLeftWidth: 8, borderRightWidth: 8, borderTopWidth: 10, borderLeftColor: 'transparent', borderRightColor: 'transparent', borderTopColor: colors.primary, marginTop: -1 },
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: colors.white, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 16, paddingBottom: 20, ...shadow, shadowOpacity: 0.18 },
  modes: { flexDirection: 'row', gap: 10 },
  mode: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 16, backgroundColor: colors.busySoft },
  modeTime: { fontFamily: font.bold, fontSize: 17, color: colors.text },
  modeDist: { fontFamily: font.medium, fontSize: 12.5, color: colors.textMuted },
  addr: { marginTop: 12, fontFamily: font.regular, fontSize: 13.5, color: colors.textMuted },
  etaBig: { fontFamily: font.bold, fontSize: 22, color: colors.text },
  etaSub: { fontFamily: font.medium, fontSize: 13, color: colors.textMuted, marginTop: 2 },
  cta: { height: 50, borderRadius: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  ctaText: { fontFamily: font.semibold, fontSize: 15, color: colors.white },
});
