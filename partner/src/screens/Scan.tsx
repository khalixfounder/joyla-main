import { Ionicons } from '@expo/vector-icons';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useRef, useState } from 'react';
import * as Haptics from 'expo-haptics';
import { Animated, Easing, Image, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Booking, api, dateShort, hhmm, payLabel } from '../api';
import { ResultBurst, Rise } from '../motion';
import { useSession } from '../store';
import { c, f, sp } from '../theme';
import { Button, Row, T } from '../ui';
import { VenueSwitcher } from './Today';

type Faces = { reference: string | null; arrival: string | null; face: { status: string; method?: string; score?: number; enrolled?: boolean } | null; arrivedAt: string | null };
type Result = { ok: boolean; error?: string; booking?: Booking; preview?: boolean; faces?: Faces };

function FaceBox({ uri, label }: { uri: string | null; label: string }) {
  return (
    <View style={{ flex: 1, alignItems: 'center' }}>
      <View style={{ width: '100%', aspectRatio: 3 / 4, borderRadius: 14, overflow: 'hidden', backgroundColor: c.card2, borderWidth: 1, borderColor: c.line, alignItems: 'center', justifyContent: 'center' }}>
        {uri ? <Image source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="cover" /> : <Ionicons name="person-outline" size={40} color={c.dim} />}
      </View>
      <T v="caption" style={{ marginTop: 6 }}>{label}</T>
    </View>
  );
}

const faceText = (f: Faces | undefined) => {
  if (!f?.arrivedAt) return { label: '"Keldim" bosilmagan — yuz tekshiruvi yo\'q', color: c.bad, icon: 'alert-circle' as const };
  const st = f.face?.status;
  if (st === 'matched') return { label: `Yuz mos keldi (avtomatik${f.face?.score ? `, ${Math.round(f.face.score * 100)}%` : ''})`, color: c.ok, icon: 'checkmark-circle' as const };
  if (f.face?.enrolled) return { label: 'Birinchi tashrif — namuna saqlandi. Yuzni solishtiring', color: c.warn, icon: 'person-add' as const };
  return { label: 'Rasmlarni ko\'z bilan solishtiring', color: c.warn, icon: 'eye' as const };
};

function ScanFrame() {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.loop(Animated.sequence([Animated.timing(v, { toValue: 1, duration: 1800, easing: Easing.inOut(Easing.quad), useNativeDriver: true }), Animated.timing(v, { toValue: 0, duration: 1800, easing: Easing.inOut(Easing.quad), useNativeDriver: true })])).start();
  }, []);
  const corner = (pos: object) => <View style={[{ position: 'absolute', width: 36, height: 36, borderColor: c.gold }, pos]} />;
  return (
    <View style={{ width: 250, height: 250 }}>
      {corner({ top: 0, left: 0, borderTopWidth: 4, borderLeftWidth: 4, borderTopLeftRadius: 20 })}
      {corner({ top: 0, right: 0, borderTopWidth: 4, borderRightWidth: 4, borderTopRightRadius: 20 })}
      {corner({ bottom: 0, left: 0, borderBottomWidth: 4, borderLeftWidth: 4, borderBottomLeftRadius: 20 })}
      {corner({ bottom: 0, right: 0, borderBottomWidth: 4, borderRightWidth: 4, borderBottomRightRadius: 20 })}
      <Animated.View style={{ position: 'absolute', left: 14, right: 14, height: 3, borderRadius: 2, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [16, 230] }) }] }}>
        <LinearGradient colors={['transparent', c.orchid, 'transparent']} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={{ flex: 1, borderRadius: 2 }} />
      </Animated.View>
    </View>
  );
}

/** Kamera mavjudmi: ilovada — ha; brauzerda faqat https yoki localhost'da */
const webCamOk = () => Platform.OS !== 'web' || (typeof window !== 'undefined' && window.isSecureContext && !!navigator.mediaDevices?.getUserMedia);

export function ScanScreen() {
  const { venue } = useSession();
  const [perm, requestPerm] = useCameraPermissions();
  const [result, setResult] = useState<Result | null>(null);
  const [manual, setManual] = useState('');
  const [manualOpen, setManualOpen] = useState(false);
  const [torch, setTorch] = useState(false);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const up = useRef(new Animated.Value(0)).current;
  const camOk = webCamOk();

  useEffect(() => {
    Animated.spring(up, { toValue: result ? 1 : 0, useNativeDriver: true, speed: 16, bounciness: 5 }).start();
  }, [result]);

  const check = async (token: string) => {
    if (lock.current || !venue) return;
    lock.current = true;
    setBusy(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    try {
      const r = await api<Result>('/booking/partner/scan', { method: 'POST', body: { token, venueId: venue.id, preview: true } });
      setResult(r);
      if (!r.ok) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
    } catch (e) {
      setResult({ ok: false, error: (e as Error).message });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
    } finally {
      setBusy(false);
      setManualOpen(false);
    }
  };
  const accept = async () => {
    const b = result?.booking;
    if (!b) return;
    setBusy(true);
    try {
      const done = await api<Booking>(`/booking/partner/bookings/${b.id}/checkin`, { method: 'POST' });
      setResult({ ok: true, booking: done });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    } catch (e) {
      setResult({ ok: false, error: (e as Error).message, booking: b });
    } finally {
      setBusy(false);
    }
  };
  const next = () => {
    setResult(null);
    setManual('');
    setTimeout(() => (lock.current = false), 700);
  };

  const ft = faceText(result?.faces);
  return (
    <View style={{ flex: 1, backgroundColor: '#07040B' }}>
      {/* ---- To'liq ekran kamera ---- */}
      {camOk && perm?.granted ? (
        <CameraView style={StyleSheet.absoluteFill} facing="back" enableTorch={torch} barcodeScannerSettings={{ barcodeTypes: ['qr'] }} onBarcodeScanned={busy || result ? undefined : ({ data }) => check(data)} />
      ) : (
        <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center', padding: sp(4) }]}>
          <View style={s.noCamIcon}><Ionicons name={camOk ? 'camera-outline' : 'keypad-outline'} size={34} color="#fff" /></View>
          <T style={{ color: '#fff', fontFamily: f.b, fontSize: 18, textAlign: 'center', marginTop: 16 }}>
            {camOk ? 'Kameraga ruxsat bering' : 'Bron raqami bilan tekshiring'}
          </T>
          <T style={{ color: 'rgba(255,255,255,0.65)', textAlign: 'center', marginTop: 6, fontFamily: f.r, fontSize: 14 }}>
            {camOk ? "Mijoz QR kodini o'qish uchun orqa kamera kerak" : "Brauzer bu manzilda kamerani bermaydi (faqat ilova yoki https). Mijozdan bron raqamini so'rang."}
          </T>
          {camOk ? <Button title="Ruxsat berish" icon="camera" onPress={requestPerm} style={{ marginTop: 18 }} /> : <Button title="Bron raqamini kiritish" icon="keypad" onPress={() => setManualOpen(true)} style={{ marginTop: 18 }} />}
        </View>
      )}

      {/* Qorong'i niqob + ramka */}
      {camOk && perm?.granted && !result && (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}>
          <View style={s.maskHole}>
            <ScanFrame />
          </View>
          <View style={s.hintPill}><Ionicons name="qr-code-outline" size={15} color="#fff" /><T style={{ color: '#fff', fontFamily: f.s, fontSize: 13.5 }}>{busy ? 'Tekshirilmoqda…' : "Mijoz QR kodini ramkaga to'g'rilang"}</T></View>
        </View>
      )}

      {/* ---- Tepa panel ---- */}
      <SafeAreaView edges={['top']} style={s.top} pointerEvents="box-none">
        <View style={{ flex: 1 }}>
          <T style={{ color: 'rgba(255,255,255,0.7)', fontFamily: f.s, fontSize: 12, letterSpacing: 1 }}>KIRISH NAZORATI</T>
          <T style={{ color: '#fff', fontFamily: f.b, fontSize: 24 }}>QR skaner</T>
        </View>
        <VenueSwitcher />
      </SafeAreaView>

      {/* ---- Pastki boshqaruv ---- */}
      {!result && (
        <View style={s.bottom} pointerEvents="box-none">
          {manualOpen ? (
            <View style={s.manualCard}>
              <Row style={{ justifyContent: 'space-between' }}>
                <T v="strong">Bron raqami</T>
                <Pressable accessibilityRole="button" accessibilityLabel="Yopish" onPress={() => setManualOpen(false)} hitSlop={10}><Ionicons name="close" size={22} color={c.muted} /></Pressable>
              </Row>
              <Row style={{ marginTop: 12 }}>
                <TextInput autoFocus value={manual} onChangeText={setManual} placeholder="#1004" placeholderTextColor={c.dim} keyboardType="number-pad" style={s.manual} onSubmitEditing={() => manual.replace('#', '').length >= 3 && check(manual)} />
                <Button title="Tekshirish" small disabled={manual.replace('#', '').length < 3} loading={busy} onPress={() => check(manual)} />
              </Row>
            </View>
          ) : (
            <Row style={{ justifyContent: 'center' }} gap={14}>
              <Pressable onPress={() => setManualOpen(true)} style={s.roundCtl}><Ionicons name="keypad" size={22} color="#fff" /><T style={s.ctlText}>Raqam</T></Pressable>
              {camOk && perm?.granted && Platform.OS !== 'web' && (
                <Pressable onPress={() => setTorch((t) => !t)} style={[s.roundCtl, torch && { backgroundColor: c.white }]}>
                  <Ionicons name={torch ? 'flashlight' : 'flashlight-outline'} size={22} color={torch ? c.plum : '#fff'} />
                  <T style={[s.ctlText, torch && { color: c.plum }]}>Chiroq</T>
                </Pressable>
              )}
            </Row>
          )}
        </View>
      )}

      {/* ---- Natija paneli (pastdan chiqadi) ---- */}
      {result && (
        <Animated.View style={[s.sheet, { transform: [{ translateY: up.interpolate({ inputRange: [0, 1], outputRange: [500, 0] }) }] }]}>
          {result.preview && result.booking ? (
            <>
              <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <View style={{ flex: 1 }}>
                  <T v="h2" numberOfLines={1}>{result.booking.clientName}</T>
                  <T v="caption">#{result.booking.number} · {result.booking.roomName} · {hhmm(result.booking.start)}–{hhmm(result.booking.end)} · {payLabel(result.booking)}</T>
                </View>
                <Pressable accessibilityRole="button" accessibilityLabel="Yopish" onPress={next} hitSlop={10}><Ionicons name="close" size={24} color={c.muted} /></Pressable>
              </Row>
              <Row style={{ marginTop: 12, alignItems: 'flex-start' }} gap={10}>
                <FaceBox uri={result.faces?.reference ?? null} label="Profil namunasi" />
                <FaceBox uri={result.faces?.arrival ?? null} label={result.faces?.arrivedAt ? `Keldim · ${hhmm(result.faces.arrivedAt)}` : 'Keldim selfisi'} />
              </Row>
              <Row gap={6} style={{ marginTop: 10, padding: 10, borderRadius: 12, backgroundColor: ft.color + '14' }}>
                <Ionicons name={ft.icon} size={16} color={ft.color} />
                <T v="small" style={{ color: ft.color, flex: 1 }}>{ft.label}</T>
              </Row>
              <Row style={{ marginTop: sp(2) }}>
                <Button title="Rad etish" kind="ghost" style={{ flex: 1 }} onPress={next} />
                <Button title="Qabul qilish" icon="checkmark" style={{ flex: 2 }} loading={busy} onPress={accept} />
              </Row>
            </>
          ) : (
            <View style={{ alignItems: 'center', paddingTop: 4 }}>
              <ResultBurst ok={result.ok} size={88} />
              <T v="h1" style={{ marginTop: -18 }}>{result.ok ? 'Kirish ruxsat etildi' : 'Rad etildi'}</T>
              {result.ok && result.booking ? (
                <T v="small" style={{ textAlign: 'center', marginTop: 8, color: c.text }}>#{result.booking.number} · {result.booking.clientName}{'\n'}{result.booking.roomName} · {dateShort(result.booking.start)}–{hhmm(result.booking.end)}</T>
              ) : (
                <T v="small" style={{ textAlign: 'center', marginTop: 8 }}>{result.error}</T>
              )}
              <Button title="Keyingi mijoz" icon="scan" style={{ marginTop: sp(2.5), alignSelf: 'stretch' }} onPress={next} />
            </View>
          )}
        </Animated.View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  top: { position: 'absolute', left: 0, right: 0, top: 0, flexDirection: 'row', alignItems: 'flex-end', paddingHorizontal: sp(2.5), paddingTop: Platform.OS === 'web' ? sp(2) : 0, paddingBottom: sp(1.5), backgroundColor: 'rgba(7,4,11,0.45)' },
  maskHole: { padding: 18, borderRadius: 34, backgroundColor: 'rgba(255,255,255,0.04)', shadowColor: '#000', shadowOpacity: 0.9, shadowRadius: 220, shadowOffset: { width: 0, height: 0 } },
  hintPill: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 22, backgroundColor: 'rgba(7,4,11,0.6)', borderRadius: 18, paddingHorizontal: 14, paddingVertical: 8 },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: sp(2.5), paddingBottom: 118 },
  roundCtl: { width: 74, height: 74, borderRadius: 37, backgroundColor: 'rgba(255,255,255,0.16)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.25)', alignItems: 'center', justifyContent: 'center', gap: 2 },
  ctlText: { color: '#fff', fontFamily: f.s, fontSize: 11 },
  manualCard: { backgroundColor: c.white, borderRadius: 24, padding: sp(2), alignSelf: 'center', width: '100%', maxWidth: 520 },
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: c.white, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: sp(2.5), paddingBottom: 118, maxWidth: 620, alignSelf: 'center', width: '100%', shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 20, elevation: 12 },
  noCamIcon: { width: 72, height: 72, borderRadius: 24, backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center' },
  manual: { flex: 1, height: 46, borderRadius: 14, borderWidth: 1, borderColor: c.line, backgroundColor: c.card, paddingHorizontal: 14, fontFamily: f.m, fontSize: 16, color: c.text },
});
