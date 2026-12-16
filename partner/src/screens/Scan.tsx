import { Ionicons } from '@expo/vector-icons';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, TextInput, View } from 'react-native';
import { Booking, api, dateShort, hhmm } from '../api';
import { ResultBurst, Rise } from '../motion';
import { useSession } from '../store';
import { c, f, grad, sp } from '../theme';
import { Button, Glass, Row, Screen, T } from '../ui';
import { VenueSwitcher } from './Today';

type Result = { ok: boolean; error?: string; booking?: Booking };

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
      setResult(await api<Result>('/booking/partner/scan', { method: 'POST', body: { token, venueId: venue.id } }));
    } catch (e) {
      setResult({ ok: false, error: (e as Error).message });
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
          {result ? (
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
      {result && <Button title="Keyingi mijoz" icon="scan" style={{ marginTop: sp(2) }} onPress={next} />}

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
  cam: { height: 360, borderRadius: 28, overflow: 'hidden', backgroundColor: '#000', borderWidth: 1, borderColor: c.line },
  manual: { flex: 1, height: 46, borderRadius: 14, borderWidth: 1, borderColor: c.line, backgroundColor: c.card, paddingHorizontal: 14, fontFamily: f.m, fontSize: 16, color: c.text },
});
