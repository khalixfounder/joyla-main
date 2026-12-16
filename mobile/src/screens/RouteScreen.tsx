import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Image, PanResponder, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Polyline } from 'react-native-svg';
import { MAX_Z, MIN_Z, project, TILE, tileUrl, unproject } from '../components/TileMap';
import { kindInfo, photoUri } from '../components/VenueMedia';
import { venueById } from '../data/venues';
import { nowMs } from '../logic/clock';
import { bearing, currentLocation, distM, fetchRoutes, LatLng, RouteInfo, RouteMode, RouteStep, watchLocation } from '../logic/location';
import { openTaxi } from '../logic/navigate';
import { hush, say } from '../logic/voice';
import { useApp } from '../store/AppStore';
import { useNav } from '../store/Nav';
import { colors, font, shadow } from '../theme';

const fmtDist = (m: number) => (m < 1000 ? `${Math.max(10, Math.round(m / 10) * 10)} m` : `${(m / 1000).toFixed(1)} km`);
const sayDist = (m: number) => (m < 1000 ? `${Math.round(m / 50) * 50 || 50} metr` : `${(m / 1000).toFixed(1).replace('.0', '')} kilometr`);
const fmtTime = (s: number) => {
  const m = Math.max(1, Math.round(s / 60));
  return m < 60 ? `${m} daq` : `${Math.floor(m / 60)} soat ${m % 60} daq`;
};
const clock = (ms: number) => {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};
const lower = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);

/** Marshrutdagi eng yaqin nuqta indeksi va undan uzoqlik (metr) */
function nearest(points: LatLng[], p: LatLng, from = 0) {
  let best = from, bd = Infinity;
  for (let i = from; i < points.length; i++) {
    const d = distM(points[i], p);
    if (d < bd) { bd = d; best = i; }
  }
  return { i: best, off: bd };
}
/** Har bir nuqtagacha yig'ilgan masofa */
const cumulative = (pts: LatLng[]) => {
  const c = [0];
  for (let i = 1; i < pts.length; i++) c.push(c[i - 1] + distM(pts[i - 1], pts[i]));
  return c;
};
/** Marshrut bo'ylab d metrdagi nuqta va yo'nalish (simulyatsiya uchun) */
function pointAt(pts: LatLng[], cum: number[], d: number): { p: LatLng; h: number } {
  if (d <= 0) return { p: pts[0], h: pts[1] ? bearing(pts[0], pts[1]) : 0 };
  for (let i = 1; i < pts.length; i++) {
    if (cum[i] >= d) {
      const seg = cum[i] - cum[i - 1] || 1, k = (d - cum[i - 1]) / seg;
      const a = pts[i - 1], b = pts[i];
      return { p: { lat: a.lat + (b.lat - a.lat) * k, lng: a.lng + (b.lng - a.lng) * k }, h: bearing(a, b) };
    }
  }
  const n = pts.length;
  return { p: pts[n - 1], h: n > 1 ? bearing(pts[n - 2], pts[n - 1]) : 0 };
}

function TurnIcon({ step, size = 30, color = '#fff' }: { step?: RouteStep | null; size?: number; color?: string }) {
  if (!step || step.kind === 'arrive') return <Ionicons name="flag" size={size} color={color} />;
  if (step.kind === 'round') return <Ionicons name="sync" size={size} color={color} />;
  if (step.kind === 'uturn') return <Ionicons name="arrow-undo" size={size} color={color} />;
  if (step.kind === 'depart') return <Ionicons name="navigate" size={size - 2} color={color} />;
  return <View style={{ transform: [{ rotate: `${step.turn ?? 0}deg` }] }}><Ionicons name="arrow-up" size={size} color={color} /></View>;
}

/** Ilova ichidagi navigator: marshrut (mashina/piyoda, muqobil yo'llar), "Ketdik" — ovozli jonli navigatsiya */
export function RouteScreen({ venueId }: { venueId: string }) {
  const nav = useNav();
  const { bookings } = useApp();
  const v = venueById(venueId);
  const dest = { lat: v.lat, lng: v.lng };
  const [from, setFrom] = useState<LatLng | null>(null);
  const [real, setReal] = useState(true);
  const [mode, setMode] = useState<RouteMode>('car');
  const [routes, setRoutes] = useState<Record<RouteMode, RouteInfo[] | null>>({ car: null, foot: null });
  const [alt, setAlt] = useState<Record<RouteMode, number>>({ car: 0, foot: 0 });
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [z, setZ] = useState(13);
  const [center, setCenter] = useState<LatLng>(dest);
  const [stepsOpen, setStepsOpen] = useState(false);
  // Navigatsiya holati
  const [going, setGoing] = useState(false);
  const [pos, setPos] = useState<LatLng | null>(null);
  const [heading, setHeading] = useState(0);
  const [speed, setSpeed] = useState<number | null>(null);
  const [follow, setFollow] = useState(true);
  const [arrived, setArrived] = useState(false);
  const [muted, setMuted] = useState(false);
  const [sim, setSim] = useState(false);
  const lastPos = useRef<LatLng | null>(null);
  const lastFix = useRef(0);
  const rerouting = useRef(0);
  const spoken = useRef(new Set<string>());
  const simRef = useRef<{ pts: LatLng[]; cum: number[]; d: number } | null>(null);
  const start = useRef({ x: 0, y: 0 });
  const live = useRef({ z, center });
  live.current = { z, center };
  const wide = size.w >= 760;
  const PANEL = 420;

  useEffect(() => {
    currentLocation().then(({ pos, real }) => { setFrom(pos); setReal(real); });
  }, []);
  useEffect(() => {
    if (!from) return;
    (['car', 'foot'] as RouteMode[]).forEach((m) => fetchRoutes(from, dest, m).then((r) => setRoutes((x) => ({ ...x, [m]: r }))));
  }, [from]);

  const list = routes[mode];
  const cur = list?.[Math.min(alt[mode], (list?.length ?? 1) - 1)] ?? null;
  const me = pos ?? from;
  const accent = mode === 'car' ? colors.primary : '#257DE0';

  // Bosqichlar: marshrutdagi indeksi va boshidan masofasi
  const plan = useMemo(() => {
    if (!cur) return null;
    const cum = cumulative(cur.points);
    let last = 0;
    const steps = cur.steps.map((st) => {
      const i = nearest(cur.points, st.at, last).i;
      last = i;
      return { st, i, at: cum[i] };
    });
    return { cum, steps };
  }, [cur]);

  // Marshrut to'liq ko'rinadigan masshtab (keng ekranda chap panel hisobga olinadi)
  const fit = () => {
    const pts = cur?.points.length ? cur.points : from ? [from, dest] : [dest];
    if (!size.w) return;
    const lats = pts.map((p) => p.lat), lngs = pts.map((p) => p.lng);
    const availW = wide ? size.w - PANEL - 100 : size.w - 70;
    const availH = wide ? size.h - 140 : size.h - 320;
    let zz = MAX_Z;
    while (zz > MIN_Z) {
      const a = project(Math.max(...lats), Math.min(...lngs), zz), b = project(Math.min(...lats), Math.max(...lngs), zz);
      if (b.x - a.x < availW && b.y - a.y < availH) break;
      zz--;
    }
    const mid = project((Math.max(...lats) + Math.min(...lats)) / 2, (Math.max(...lngs) + Math.min(...lngs)) / 2, zz);
    setZ(zz);
    setCenter(unproject(mid.x - (wide ? (PANEL + 16) / 2 : 0), mid.y + (wide ? 0 : 120), zz));
  };
  useEffect(() => { if (!going) fit(); }, [cur, size.w, size.h]);

  // ---- Joylashuv: haqiqiy GPS yoki demo simulyatsiya ----
  useEffect(() => {
    if (!going || sim) return;
    if (from && !pos) setPos(from);
    return watchLocation((p, h, sp) => {
      const prev = lastPos.current;
      const t = Date.now();
      if (prev && distM(prev, p) > 3) {
        setHeading(h ?? bearing(prev, p));
        if (sp == null && lastFix.current) setSpeed(distM(prev, p) / ((t - lastFix.current) / 1000));
      }
      if (sp != null) setSpeed(sp);
      lastPos.current = p;
      lastFix.current = t;
      setPos(p);
    });
  }, [going, sim]);

  useEffect(() => {
    if (!going || !sim || !cur) return;
    const cum = cumulative(cur.points);
    const startD = me ? cum[nearest(cur.points, me).i] : 0;
    simRef.current = { pts: cur.points, cum, d: startD };
    const real = mode === 'car' ? 15 : 1.4; // m/s
    const step = real * (mode === 'car' ? 4 : 10) * 0.25; // tezlashtirilgan
    setSpeed(real);
    const id = setInterval(() => {
      const s = simRef.current;
      if (!s) return;
      s.d = Math.min(s.d + step, s.cum[s.cum.length - 1]);
      const { p, h } = pointAt(s.pts, s.cum, s.d);
      setPos(p);
      setHeading(h);
      if (s.d >= s.cum[s.cum.length - 1]) { clearInterval(id); setSpeed(0); }
    }, 250);
    return () => clearInterval(id);
  }, [going, sim]);

  // Ekran o'chmasin
  useEffect(() => {
    if (!going) return;
    const on = activateKeepAwakeAsync('joyla-nav').then(() => true).catch(() => false);
    return () => {
      on.then((ok) => { if (ok) return deactivateKeepAwake('joyla-nav'); }).catch(() => {});
    };
  }, [going]);
  useEffect(() => () => hush(), []);

  // Kamera foydalanuvchi ortidan yuradi; tezlikka qarab masshtab
  useEffect(() => {
    if (!going || !follow || !me || !size.h) return;
    const q = project(me.lat, me.lng, z);
    setCenter(unproject(q.x - (wide ? (PANEL + 16) / 2 : 0), q.y - size.h * (wide ? 0.05 : 0.14), z));
  }, [me?.lat, me?.lng, going, follow, z, size.h, size.w]);

  // Progress: qolgan masofa, keyingi va undan keyingi manyovr
  const prog = useMemo(() => {
    if (!going || !cur || !me || !plan) return null;
    const { i, off } = nearest(cur.points, me);
    const total = plan.cum[plan.cum.length - 1];
    const left = Math.max(0, total - plan.cum[i]) + Math.min(off, 50);
    const remain = cur.distance ? (cur.duration * left) / cur.distance : left / (mode === 'car' ? 8 : 1.3);
    const k = plan.steps.findIndex((x) => x.st.kind !== 'depart' && x.i > i);
    const ni = k >= 0 ? k : plan.steps.length - 1;
    const next = plan.steps[ni];
    const after = plan.steps[ni + 1];
    const toNext = next ? Math.max(0, next.at - plan.cum[i]) : left;
    return { idx: i, off, left, remain, next: next?.st ?? null, nextIdx: ni, after: after?.st ?? null, toNext, afterGap: after && next ? after.at - next.at : Infinity };
  }, [going, cur, plan, me?.lat, me?.lng]);

  // Ovozli ko'rsatmalar, yetib kelish, yo'ldan chiqish
  useEffect(() => {
    if (!prog || !me) return;
    if (prog.left < 35 || distM(me, dest) < 35) {
      if (!arrived) {
        setArrived(true);
        setSim(false);
        if (!muted) say('Manzilga yetib keldingiz');
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      }
      return;
    }
    const n = prog.next;
    if (n && !muted) {
      const marks = mode === 'car' ? [700, 250, 45] : [120, 25];
      const hit = marks.find((m) => prog.toNext <= m && !spoken.current.has(`${prog.nextIdx}:${m}`));
      if (hit !== undefined) {
        marks.filter((m) => m >= hit).forEach((m) => spoken.current.add(`${prog.nextIdx}:${m}`));
        const last = hit === marks[marks.length - 1];
        const thenTxt = last && prog.after && prog.afterGap < 120 ? `, so'ng ${lower(prog.after.text)}` : '';
        say(last ? `${n.text}${thenTxt}` : `${sayDist(prog.toNext)}dan so'ng ${lower(n.text)}`);
        if (last) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      }
    }
    // Yo'ldan chiqib ketdi — yangi marshrut (15 soniyada bir marta)
    if (!sim && prog.off > (mode === 'car' ? 70 : 45) && Date.now() - rerouting.current > 15000) {
      rerouting.current = Date.now();
      if (!muted) say("Yo'l qayta hisoblanmoqda");
      fetchRoutes(me, dest, mode).then((r) => { spoken.current.clear(); setRoutes((x) => ({ ...x, [mode]: r })); setAlt((a) => ({ ...a, [mode]: 0 })); });
    }
  }, [prog?.toNext, prog?.off, prog?.left]);

  const go = (simulate = false) => {
    if (!cur) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    spoken.current.clear();
    setArrived(false);
    setFollow(true);
    setStepsOpen(false);
    setZ(mode === 'car' ? 16 : 17);
    if (cur.points[1]) setHeading(bearing(cur.points[0], cur.points[1]));
    setSim(simulate);
    setGoing(true);
    const first = cur.steps.find((s) => s.kind !== 'depart');
    if (!muted) say(`Marshrut boshlandi. ${fmtTime(cur.duration).replace('daq', 'daqiqa')}, ${sayDist(cur.distance)}.${first ? ` ${first.text}.` : ''}`);
  };
  const stop = () => {
    Haptics.selectionAsync().catch(() => {});
    hush();
    setGoing(false);
    setSim(false);
    setPos(null);
    setSpeed(null);
    setFollow(true);
    setTimeout(fit, 0);
  };

  const pan = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) + Math.abs(g.dy) > 4,
    onPanResponderGrant: () => { setFollow(false); start.current = project(live.current.center.lat, live.current.center.lng, live.current.z); },
    onPanResponderMove: (_, g) => setCenter(unproject(start.current.x - g.dx, start.current.y - g.dy, live.current.z)),
  }), []);
  const zoom = (d: number) => { Haptics.selectionAsync().catch(() => {}); setZ((x) => Math.max(MIN_Z, Math.min(MAX_Z, x + d))); };

  // Shu joyda bugungi bron bo'lsa — yetib kelganda "Keldim"
  const booking = bookings.find((b) => !b.guest && b.venueId === venueId && b.status === 'confirmed' && +new Date(b.end) > nowMs());

  // ---- Chizish ----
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
  const toLine = (pts: LatLng[]) => pts.map((p) => { const q = px(p); return `${q.x.toFixed(1)},${q.y.toFixed(1)}`; }).join(' ');
  const shown = cur ? (going && prog && me ? [me, ...cur.points.slice(prog.idx + 1)] : cur.points) : [];
  const line = toLine(shown);
  const alts = !going && list && list.length > 1 ? list.filter((r) => r !== cur).map((r) => toLine(r.points)) : [];
  const d = px(dest);
  const mePx = me ? px(me) : null;
  const photo = v.photos?.[0];
  const panelPos = wide ? { left: 16, bottom: 16, width: PANEL, borderRadius: 24 } : { left: 0, right: 0, bottom: 0, borderTopLeftRadius: 24, borderTopRightRadius: 24 };

  return (
    <View
      style={{ flex: 1, backgroundColor: '#F2EFE9', overflow: 'hidden' }}
      onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
      {...(Platform.OS === 'web' ? ({ onWheel: (e: { deltaY: number }) => { if (Math.abs(e.deltaY) > 4) zoom(e.deltaY < 0 ? 1 : -1); } } as object) : {})}
    >
      <View style={StyleSheet.absoluteFill} {...pan.panHandlers}>
        {tiles.map((t) => <Image key={t.key} source={{ uri: t.url }} style={{ position: 'absolute', left: t.x, top: t.y, width: TILE, height: TILE }} />)}
        {size.w > 0 && cur && (
          <Svg width={size.w} height={size.h} style={StyleSheet.absoluteFill} pointerEvents="none">
            {alts.map((l, i) => (
              <React.Fragment key={i}>
                <Polyline points={l} fill="none" stroke="#FFFFFF" strokeWidth={8} strokeLinejoin="round" strokeLinecap="round" />
                <Polyline points={l} fill="none" stroke="#A9A3B2" strokeWidth={5} strokeLinejoin="round" strokeLinecap="round" />
              </React.Fragment>
            ))}
            <Polyline points={line} fill="none" stroke="#FFFFFF" strokeWidth={going ? 13 : 10} strokeLinejoin="round" strokeLinecap="round" />
            <Polyline points={line} fill="none" stroke={accent} strokeWidth={going ? 8 : 6} strokeLinejoin="round" strokeLinecap="round" strokeDasharray={mode === 'foot' ? (going ? '1,13' : '1,10') : undefined} />
          </Svg>
        )}
        {mePx && (going ? (
          <View pointerEvents="none" style={[s.arrowWrap, { left: mePx.x - 26, top: mePx.y - 26 }]}>
            <View style={[s.arrow, { transform: [{ rotate: `${heading - 45}deg` }] }]}>
              <Ionicons name="navigate" size={24} color={accent} />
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

      {/* ---- Tepa ---- */}
      {going ? (
        <SafeAreaView edges={['top']} style={[s.navTop, wide && { right: undefined, width: PANEL }]} pointerEvents="box-none">
          <View style={[s.turnCard, { backgroundColor: arrived ? colors.free : '#1F1B24' }]}>
            <View style={[s.turnIcon, { backgroundColor: arrived ? 'rgba(255,255,255,0.2)' : accent }]}>
              <TurnIcon step={arrived ? null : prog?.next} size={32} />
            </View>
            <View style={{ flex: 1 }}>
              {arrived ? (
                <>
                  <Text style={s.turnDist}>Yetib keldingiz!</Text>
                  <Text style={s.turnText} numberOfLines={2}>{v.name}</Text>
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
          {!arrived && prog?.after && prog.afterGap < 400 && (
            <View style={s.thenPill}>
              <Text style={s.thenText}>Keyin</Text>
              <TurnIcon step={prog.after} size={16} />
              <Text style={s.thenText} numberOfLines={1}>{prog.after.text}</Text>
            </View>
          )}
          {sim && <View style={s.simPill}><Ionicons name="play" size={12} color="#21201F" /><Text style={s.simText}>Demo simulyatsiya · tezlashtirilgan</Text></View>}
          {!real && !sim && <View style={s.warn}><Text style={s.warnText}>Joylashuvga ruxsat bering — aks holda navigator joyingizni ko'rmaydi</Text></View>}
        </SafeAreaView>
      ) : (
        <SafeAreaView edges={['top']} style={[s.topBar, wide && { right: undefined, width: PANEL }]} pointerEvents="box-none">
          <Pressable onPress={nav.pop} style={s.roundBtn}><Ionicons name="chevron-back" size={22} color={colors.text} /></Pressable>
          <View style={s.titlePill}>
            <Text style={{ fontFamily: font.semibold, fontSize: 14, color: colors.text }} numberOfLines={1}>{v.name}</Text>
            <Text style={{ fontFamily: font.regular, fontSize: 11.5, color: colors.textMuted }} numberOfLines={1}>
              {real ? 'Joriy joylashuvingizdan' : 'Joylashuv aniqlanmadi — shahar markazidan'}
            </Text>
          </View>
        </SafeAreaView>
      )}

      {/* ---- O'ng boshqaruv ---- */}
      <View style={[s.sideCtrls, going ? { bottom: wide ? 24 : 150 } : { top: Platform.OS === 'web' ? 12 : 54 }]} pointerEvents="box-none">
        <Pressable onPress={() => zoom(1)} style={s.roundBtn}><Ionicons name="add" size={20} color={colors.text} /></Pressable>
        <Pressable onPress={() => zoom(-1)} style={s.roundBtn}><Ionicons name="remove" size={20} color={colors.text} /></Pressable>
        {going ? (
          <>
            <Pressable accessibilityLabel="Ovoz" onPress={() => { const m = !muted; setMuted(m); if (m) hush(); }} style={s.roundBtn}>
              <Ionicons name={muted ? 'volume-mute' : 'volume-high'} size={19} color={muted ? colors.textMuted : colors.text} />
            </Pressable>
            {!follow && <Pressable onPress={() => setFollow(true)} style={[s.roundBtn, { backgroundColor: accent }]}><Ionicons name="locate" size={20} color="#fff" /></Pressable>}
          </>
        ) : (
          <Pressable onPress={fit} style={s.roundBtn}><Ionicons name="scan-outline" size={19} color={colors.text} /></Pressable>
        )}
      </View>

      {going && speed != null && !arrived && (
        <View pointerEvents="none" style={[s.speed, wide ? { left: PANEL + 32, bottom: 24 } : { left: 14, bottom: 150 }]}>
          <Text style={s.speedNum}>{Math.round(speed * 3.6)}</Text>
          <Text style={s.speedUnit}>km/soat</Text>
        </View>
      )}

      {/* ---- Pastki panel ---- */}
      {going ? (
        <SafeAreaView edges={wide ? [] : ['bottom']} style={[s.sheet, panelPos]}>
          {arrived ? (
            <View style={{ gap: 12 }}>
              <Text style={s.etaBig}>{v.name}</Text>
              <Text style={s.etaSub}>{v.address}</Text>
              <View style={{ flexDirection: 'row', gap: 10 }}>
                {booking ? (
                  <Pressable onPress={() => { stop(); nav.push(booking.arrivedAt ? { name: 'booking-detail', bookingId: booking.id } : { name: 'arrive', bookingId: booking.id }); }} style={[s.cta, { backgroundColor: colors.primary, flex: 1 }]}>
                    <Ionicons name={booking.arrivedAt ? 'qr-code' : 'scan'} size={18} color="#fff" />
                    <Text style={s.ctaText}>{booking.arrivedAt ? 'QR kodni ochish' : 'Keldim — face-control'}</Text>
                  </Pressable>
                ) : (
                  <Pressable onPress={() => { stop(); nav.push({ name: 'venue', venueId: v.id }); }} style={[s.cta, { backgroundColor: colors.primary, flex: 1 }]}>
                    <Text style={s.ctaText}>Joy bron qilish</Text>
                  </Pressable>
                )}
                <Pressable onPress={stop} style={[s.cta, { backgroundColor: colors.busySoft, paddingHorizontal: 18 }]}>
                  <Text style={[s.ctaText, { color: colors.text }]}>Yopish</Text>
                </Pressable>
              </View>
            </View>
          ) : (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={{ flex: 1 }}>
                <Text style={s.etaBig}>{prog ? fmtTime(prog.remain) : '…'}</Text>
                <Text style={s.etaSub}>{prog ? `${fmtDist(prog.left)} · ${clock(Date.now() + prog.remain * 1000)} da yetib borasiz` : ''}</Text>
              </View>
              <Pressable onPress={stop} style={[s.cta, { backgroundColor: '#E5484D', paddingHorizontal: 20 }]}>
                <Ionicons name="close" size={18} color="#fff" />
                <Text style={s.ctaText}>To'xtatish</Text>
              </Pressable>
            </View>
          )}
        </SafeAreaView>
      ) : (
        <SafeAreaView edges={wide ? [] : ['bottom']} style={[s.sheet, panelPos]}>
          <View style={s.modes}>
            {(['car', 'foot'] as RouteMode[]).map((m) => {
              const r = routes[m]?.[Math.min(alt[m], (routes[m]?.length ?? 1) - 1)];
              const on = mode === m;
              return (
                <Pressable key={m} onPress={() => { Haptics.selectionAsync().catch(() => {}); setMode(m); }} style={[s.mode, on && { backgroundColor: m === 'car' ? colors.primary : '#257DE0' }]}>
                  <Ionicons name={m === 'car' ? 'car' : 'walk'} size={20} color={on ? colors.white : colors.text} />
                  <View style={{ flex: 1 }}>
                    <Text style={[s.modeTime, on && { color: colors.white }]} numberOfLines={1}>{r ? fmtTime(r.duration) : '…'}</Text>
                    <Text style={[s.modeDist, on && { color: 'rgba(255,255,255,0.85)' }]} numberOfLines={1}>{r ? `${fmtDist(r.distance)} · ${m === 'car' ? 'mashinada' : 'piyoda'}` : m === 'car' ? 'Mashinada' : 'Piyoda'}</Text>
                  </View>
                </Pressable>
              );
            })}
          </View>

          {list && list.length > 1 && (
            <View style={s.altRow}>
              {list.map((r, i) => {
                const on = i === alt[mode];
                return (
                  <Pressable key={i} onPress={() => { Haptics.selectionAsync().catch(() => {}); setAlt((a) => ({ ...a, [mode]: i })); }} style={[s.altChip, on && { borderColor: accent, backgroundColor: mode === 'car' ? colors.primarySoft : '#E7F0FC' }]}>
                    <Text style={[s.altTitle, on && { color: accent }]}>{i === 0 ? 'Eng tez' : `${i + 1}-yo'l`}</Text>
                    <Text style={s.altSub}>{fmtTime(r.duration)} · {fmtDist(r.distance)}</Text>
                  </Pressable>
                );
              })}
            </View>
          )}

          {!cur && <View style={{ paddingVertical: 8, alignItems: 'center' }}><ActivityIndicator color={colors.primary} /></View>}
          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 12, gap: 8 }}>
            <Ionicons name="location" size={15} color={colors.textMuted} />
            <Text style={s.addr} numberOfLines={1}>{v.address}{v.landmark ? ` · ${v.landmark}` : ''}</Text>
            {!!plan && plan.steps.length > 1 && (
              <Pressable onPress={() => setStepsOpen((x) => !x)} hitSlop={8} style={s.stepsBtn}>
                <Ionicons name="list" size={15} color={colors.primary} />
                <Text style={s.stepsBtnText}>{stepsOpen ? 'Yopish' : `Bosqichlar (${plan.steps.length - 1})`}</Text>
              </Pressable>
            )}
          </View>

          {stepsOpen && plan && (
            <ScrollView style={{ maxHeight: wide ? 300 : 220, marginTop: 10 }}>
              {plan.steps.filter((x) => x.st.kind !== 'depart').map((x, k) => (
                <View key={k} style={s.stepRow}>
                  <View style={[s.stepIcon, { backgroundColor: mode === 'car' ? colors.primarySoft : '#E7F0FC' }]}><TurnIcon step={x.st} size={18} color={accent} /></View>
                  <View style={{ flex: 1 }}>
                    <Text style={s.stepText} numberOfLines={1}>{x.st.text}</Text>
                    {!!x.st.street && <Text style={s.stepStreet} numberOfLines={1}>{x.st.street}</Text>}
                  </View>
                  <Text style={s.stepDist}>{fmtDist(x.at)}</Text>
                </View>
              ))}
            </ScrollView>
          )}

          <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
            <Pressable accessibilityLabel="Ketdik" disabled={!cur} onPress={() => go(false)} style={[s.cta, { backgroundColor: accent, flex: 1.4, opacity: cur ? 1 : 0.5 }]}>
              <Ionicons name="navigate" size={18} color="#fff" />
              <Text style={s.ctaText}>Ketdik</Text>
            </Pressable>
            <Pressable onPress={() => openTaxi({ lat: v.lat, lng: v.lng, name: v.name }, from ?? undefined)} style={[s.cta, { backgroundColor: '#FCE000', flex: 1 }]}>
              <Ionicons name="car-sport" size={18} color="#21201F" />
              <Text style={[s.ctaText, { color: '#21201F' }]}>Yandex Go</Text>
            </Pressable>
          </View>
          <Pressable accessibilityLabel="Demo yurish" disabled={!cur} onPress={() => go(true)} style={s.simBtn}>
            <Ionicons name="play-circle-outline" size={16} color={colors.textMuted} />
            <Text style={s.simBtnText}>Demo: marshrutni simulyatsiya qilish</Text>
          </Pressable>
        </SafeAreaView>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  topBar: { position: 'absolute', left: 16, right: 70, top: 0, flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingTop: Platform.OS === 'web' ? 12 : 0 },
  navTop: { position: 'absolute', left: 16, right: 16, top: 0, paddingTop: Platform.OS === 'web' ? 12 : 0, gap: 8 },
  turnCard: { flexDirection: 'row', alignItems: 'center', gap: 14, borderRadius: 22, padding: 14, ...shadow, shadowOpacity: 0.3 },
  turnIcon: { width: 56, height: 56, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  turnDist: { fontFamily: font.bold, fontSize: 26, color: '#fff' },
  turnText: { fontFamily: font.semibold, fontSize: 15, color: '#fff', marginTop: 1 },
  turnStreet: { fontFamily: font.regular, fontSize: 13, color: 'rgba(255,255,255,0.75)', marginTop: 1 },
  thenPill: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#2E2935', borderRadius: 14, paddingHorizontal: 12, paddingVertical: 7, maxWidth: '100%' },
  thenText: { fontFamily: font.semibold, fontSize: 13, color: '#fff' },
  simPill: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#FCE000', borderRadius: 12, paddingHorizontal: 10, paddingVertical: 5 },
  simText: { fontFamily: font.semibold, fontSize: 12, color: '#21201F' },
  warn: { backgroundColor: 'rgba(33,32,31,0.85)', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8 },
  warnText: { fontFamily: font.medium, fontSize: 12.5, color: '#fff' },
  sideCtrls: { position: 'absolute', right: 16, gap: 8 },
  roundBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center', ...shadow, shadowOpacity: 0.16 },
  titlePill: { flex: 1, minHeight: 44, borderRadius: 22, backgroundColor: colors.white, paddingHorizontal: 16, paddingVertical: 4, justifyContent: 'center', ...shadow, shadowOpacity: 0.16 },
  me: { position: 'absolute', width: 28, height: 28, borderRadius: 14, backgroundColor: 'rgba(37,125,224,0.22)', alignItems: 'center', justifyContent: 'center' },
  meDot: { width: 14, height: 14, borderRadius: 7, backgroundColor: '#257DE0', borderWidth: 3, borderColor: '#fff' },
  arrowWrap: { position: 'absolute', width: 52, height: 52, borderRadius: 26, backgroundColor: 'rgba(37,125,224,0.16)', alignItems: 'center', justifyContent: 'center' },
  arrow: { width: 38, height: 38, borderRadius: 19, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', ...shadow, shadowOpacity: 0.3 },
  pin: { width: 50, height: 50, borderRadius: 25, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: colors.primary, ...shadow, shadowOpacity: 0.3 },
  tip: { width: 0, height: 0, borderLeftWidth: 8, borderRightWidth: 8, borderTopWidth: 10, borderLeftColor: 'transparent', borderRightColor: 'transparent', borderTopColor: colors.primary, marginTop: -1 },
  speed: { position: 'absolute', width: 62, height: 62, borderRadius: 31, backgroundColor: '#fff', borderWidth: 3, borderColor: '#1F1B24', alignItems: 'center', justifyContent: 'center', ...shadow, shadowOpacity: 0.2 },
  speedNum: { fontFamily: font.bold, fontSize: 20, color: '#1F1B24', lineHeight: 22 },
  speedUnit: { fontFamily: font.medium, fontSize: 9, color: colors.textMuted },
  sheet: { position: 'absolute', backgroundColor: colors.white, padding: 16, paddingBottom: 18, ...shadow, shadowOpacity: 0.18 },
  modes: { flexDirection: 'row', gap: 10 },
  mode: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 16, backgroundColor: colors.busySoft },
  modeTime: { fontFamily: font.bold, fontSize: 17, color: colors.text },
  modeDist: { fontFamily: font.medium, fontSize: 12.5, color: colors.textMuted },
  altRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  altChip: { flex: 1, borderWidth: 1.5, borderColor: colors.border, borderRadius: 14, paddingHorizontal: 10, paddingVertical: 8 },
  altTitle: { fontFamily: font.semibold, fontSize: 13, color: colors.text },
  altSub: { fontFamily: font.regular, fontSize: 12, color: colors.textMuted, marginTop: 1 },
  addr: { flex: 1, fontFamily: font.regular, fontSize: 13.5, color: colors.textMuted },
  stepsBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: colors.primarySoft, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 6 },
  stepsBtnText: { fontFamily: font.semibold, fontSize: 12.5, color: colors.primary },
  stepRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  stepIcon: { width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  stepText: { fontFamily: font.semibold, fontSize: 14, color: colors.text },
  stepStreet: { fontFamily: font.regular, fontSize: 12.5, color: colors.textMuted },
  stepDist: { fontFamily: font.medium, fontSize: 12.5, color: colors.textMuted },
  etaBig: { fontFamily: font.bold, fontSize: 22, color: colors.text },
  etaSub: { fontFamily: font.medium, fontSize: 13, color: colors.textMuted, marginTop: 2 },
  cta: { height: 52, borderRadius: 15, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  ctaText: { fontFamily: font.semibold, fontSize: 15, color: colors.white },
  simBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 10, paddingVertical: 4 },
  simBtnText: { fontFamily: font.medium, fontSize: 12.5, color: colors.textMuted },
});
