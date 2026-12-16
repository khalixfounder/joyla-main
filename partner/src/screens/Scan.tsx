import { Ionicons } from '@expo/vector-icons';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, StyleSheet, TextInput, View } from 'react-native';
import { Booking, api, dateShort, hhmm, payLabel } from '../api';
import { ResultBurst, Rise } from '../motion';
import { useSession } from '../store';
import { c, f, grad, sp } from '../theme';
import { Button, Glass, Row, Screen, T } from '../ui';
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
    <View style={{ width: 230, height: 230 }}>
      {corner({ top: 0, left: 0, borderTopWidth: 4, borderLeftWidth: 4, borderTopLeftRadius: 20 })}
      {corner({ top: 0, right: 0, borderTopWidth: 4, borderRightWidth: 4, borderTopRightRadius: 20 })}
      {corner({ bottom: 0, left: 0, borderBottomWidth: 4, borderLeftWidth: 4, borderBottomLeftRadius: 20 })}
      {corner({ bottom: 0, right: 0, borderBottomWidth: 4, borderRightWidth: 4, borderBottomRightRadius: 20 })}
      <Animated.View style={{ position: 'absolute', left: 14, right: 14, height: 3, borderRadius: 2, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [16, 210] }) }] }}>
        <LinearGradient colors={['transparent', c.orchid, 'transparent']} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={{ flex: 1, borderRadius: 2 }} />
      </Animated.View>
    </View>
  );
}

export function ScanScreen() {
  const { venue } = useSession();
  const [perm, requestPerm] = useCameraPermissions();
  const [result, setResult] = useState<Result | null>(null);
  const [manual, setManual] = useState('');
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);

  const check = async (token: string) => {
    if (lock.current || !venue) return;
    lock.current = true;
    setBusy(true);
    try {
      setResult(await api<Result>('/booking/partner/scan', { method: 'POST', body: { token, venueId: venue.id, preview: true } }));
    } catch (e) {
      setResult({ ok: false, error: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };
  const accept = async () => {
    const b = result?.booking;
    if (!b) return;
    setBusy(true);
    try {
      const done = await api<Booking>(`/booking/partner/bookings/${b.id}/checkin`, { method: 'POST' });
      setResult({ ok: true, booking: done });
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

  return (
    <Screen kicker="Kirish nazorati" title="QR skaner" right={<VenueSwitcher />}>
      <Rise delay={60}>
        <View style={s.cam}>
          {result?.preview && result.booking ? (
            <View style={[StyleSheet.absoluteFill, { backgroundColor: c.white, padding: sp(2) }]}>
              <Row style={{ justifyContent: 'space-between' }}>
                <View style={{ flex: 1 }}>
                  <T v="h2" numberOfLines={1}>{result.booking.clientName}</T>
                  <T v="caption">#{result.booking.number} · {result.booking.roomName} · {hhmm(result.booking.start)}–{hhmm(result.booking.end)} · {payLabel(result.booking)}</T>
                </View>
              </Row>
              <Row style={{ marginTop: 12, alignItems: 'flex-start' }} gap={10}>
                <FaceBox uri={result.faces?.reference ?? null} label="Profil namunasi" />
                <FaceBox uri={result.faces?.arrival ?? null} label={result.faces?.arrivedAt ? `Keldim · ${hhmm(result.faces.arrivedAt)}` : 'Keldim selfisi'} />
              </Row>
              {(() => { const ft = faceText(result.faces); return (
                <Row gap={6} style={{ marginTop: 10, padding: 10, borderRadius: 12, backgroundColor: ft.color + '14' }}>
                  <Ionicons name={ft.icon} size={16} color={ft.color} />
                  <T v="small" style={{ color: ft.color, flex: 1 }}>{ft.label}</T>
                </Row>
              ); })()}
            </View>
          ) : result ? (
            <View style={[StyleSheet.absoluteFill, { backgroundColor: result.ok ? '#E7F4EC' : '#FBE9E7' }, { alignItems: 'center', justifyContent: 'center', padding: sp(3) }]}>
              <ResultBurst ok={result.ok} size={96} />
              <T v="h1" style={{ marginTop: -20 }}>{result.ok ? 'Kirish ruxsat etildi' : 'Rad etildi'}</T>
              {result.ok && result.booking ? (
                <T v="small" style={{ textAlign: 'center', marginTop: 8, color: c.text }}>#{result.booking.number} · {result.booking.clientName}{'\n'}{result.booking.roomName} · {dateShort(result.booking.start)}–{hhmm(result.booking.end)}</T>
              ) : (
                <T v="small" style={{ textAlign: 'center', marginTop: 8 }}>{result.error}</T>
              )}
            </View>
          ) : !perm ? null : !perm.granted ? (
            <View style={[StyleSheet.absoluteFill, { backgroundColor: c.card }, { alignItems: 'center', justifyContent: 'center', padding: sp(3) }]}>
              <Ionicons name="scan-outline" size={54} color={c.orchid} />
              <T v="strong" style={{ textAlign: 'center', marginVertical: 14 }}>Mijoz QR kodini o'qish uchun kameraga ruxsat bering</T>
              <Button title="Ruxsat berish" onPress={requestPerm} small />
            </View>
          ) : (
            <>
              <CameraView style={StyleSheet.absoluteFill} facing="back" barcodeScannerSettings={{ barcodeTypes: ['qr'] }} onBarcodeScanned={busy ? undefined : ({ data }) => check(data)} />
              <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(11,6,18,0.25)' }]}>
                <ScanFrame />
                <T v="caption" style={{ color: '#fff', marginTop: 18 }}>QR kodni ramkaga to'g'rilang</T>
              </View>
            </>
          )}
        </View>
      </Rise>
      {result?.preview ? (
        <Row style={{ marginTop: sp(2) }}>
          <Button title="Rad etish" kind="ghost" style={{ flex: 1 }} onPress={next} />
          <Button title="Qabul qilish" icon="checkmark" style={{ flex: 2 }} loading={busy} onPress={accept} />
        </Row>
      ) : result && <Button title="Keyingi mijoz" icon="scan" style={{ marginTop: sp(2) }} onPress={next} />}

      <Rise delay={160}>
        <Glass style={{ marginTop: sp(2.5) }}>
          <T v="strong">QR o'qilmasa — bron raqami</T>
          <Row style={{ marginTop: 12 }}>
            <TextInput value={manual} onChangeText={setManual} placeholder="#1004" placeholderTextColor={c.dim} keyboardType="number-pad" style={s.manual} />
            <Button title="Tekshirish" small disabled={manual.replace('#', '').length < 3 || !!result} loading={busy} onPress={() => check(manual)} />
          </Row>
        </Glass>
      </Rise>
      <Rise delay={240}>
        <Glass style={{ marginTop: sp(2) }}>
          {[
            ['shield-checkmark-outline', 'QR server imzosi bilan himoyalangan va har 30 soniyada yangilanadi — skrinshot o\'tmaydi'],
            ['happy-outline', 'Mijoz joyga kelib "Keldim" ni bosadi va selfi oladi. Siz profil rasmi bilan solishtirib qabul qilasiz'],
            ['time-outline', 'Kirish bron boshlanishidan 30 daqiqa oldin ochiladi'],
            ['business-outline', 'Boshqa filial broni avtomatik rad etiladi'],
          ].map(([i, t]) => (
            <Row key={t} style={{ alignItems: 'flex-start', marginVertical: 6 }}>
              <Ionicons name={i as any} size={18} color={c.gold} />
              <T v="small" style={{ flex: 1 }}>{t}</T>
            </Row>
          ))}
        </Glass>
      </Rise>
    </Screen>
  );
}

const s = StyleSheet.create({
  cam: { height: 400, borderRadius: 28, overflow: 'hidden', backgroundColor: '#000', borderWidth: 1, borderColor: c.line },
  manual: { flex: 1, height: 46, borderRadius: 14, borderWidth: 1, borderColor: c.line, backgroundColor: c.card, paddingHorizontal: 14, fontFamily: f.m, fontSize: 16, color: c.text },
});
