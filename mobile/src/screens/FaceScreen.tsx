import { Ionicons } from '@expo/vector-icons';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Easing, Image, Platform, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { DynamicQR } from '../components/more';
import { Button, Row, T } from '../components/ui';
import { roomById, venueById } from '../data/venues';
import { compress } from '../logic/images';
import { hhmm } from '../logic/rules';
import { useApp } from '../store/AppStore';
import { useNav } from '../store/Nav';
import { colors, font, space } from '../theme';

/**
 * "Keldim" → face-control → QR. Old kamera bilan jonli selfi olinadi (galereyadan emas),
 * serverga yuboriladi; birinchi marta namuna sifatida saqlanadi, keyingilarida solishtiriladi.
 * Hamkor skanerda profil rasmi va shu selfini yonma-yon ko'rib qabul qiladi.
 */
/** Brauzer jonli kamerani bera oladimi (https yoki localhost). Aks holda — telefonning o'z kamerasi orqali selfi */
const webLiveCamera = () =>
  Platform.OS !== 'web' || (typeof window !== 'undefined' && window.isSecureContext && !!navigator.mediaDevices?.getUserMedia);

/** Telefonning old kamerasini ochadi (input capture="user") — http'da ham ishlaydi */
function nativeSelfie(): Promise<string | null> {
  return new Promise((res) => {
    const el = document.createElement('input');
    el.type = 'file';
    el.accept = 'image/*';
    el.setAttribute('capture', 'user');
    // Safari/iOS: element sahifada bo'lmasa click() ishlamaydi
    el.style.cssText = 'position:fixed;left:-9999px;opacity:0;';
    document.body.appendChild(el);
    const done = (v: string | null) => { el.remove(); res(v); };
    el.onchange = () => done(el.files?.[0] ? URL.createObjectURL(el.files[0]) : null);
    el.addEventListener('cancel', () => done(null));
    el.click();
  });
}

export function FaceScreen({ bookingId }: { bookingId: string }) {
  const { bookings, arrive } = useApp();
  const nav = useNav();
  const b = bookings.find((x) => x.id === bookingId);
  const [perm, requestPerm] = useCameraPermissions();
  const cam = useRef<CameraView>(null);
  const [shot, setShot] = useState<string | null>(null);
  const [phase, setPhase] = useState<'camera' | 'checking' | 'done' | 'error'>(b?.arrivedAt ? 'done' : 'camera');
  const [err, setErr] = useState<string | null>(null);
  const scan = useRef(new Animated.Value(0)).current;
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const l1 = Animated.loop(Animated.sequence([Animated.timing(scan, { toValue: 1, duration: 1600, easing: Easing.inOut(Easing.quad), useNativeDriver: true }), Animated.timing(scan, { toValue: 0, duration: 1600, easing: Easing.inOut(Easing.quad), useNativeDriver: true })]));
    const l2 = Animated.loop(Animated.sequence([Animated.timing(pulse, { toValue: 1, duration: 900, useNativeDriver: true }), Animated.timing(pulse, { toValue: 0, duration: 900, useNativeDriver: true })]));
    l1.start();
    l2.start();
    return () => { l1.stop(); l2.stop(); };
  }, []);

  if (!b) return null;
  const v = venueById(b.venueId);

  const live = webLiveCamera() && perm?.canAskAgain !== false;
  const capture = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    try {
      let uri: string | null = null;
      if (live) {
        if (!cam.current) return;
        const pic = await cam.current.takePictureAsync({ quality: 0.8, skipProcessing: false });
        uri = pic?.uri ?? null;
      } else {
        uri = await nativeSelfie();
        if (!uri) return; // foydalanuvchi bekor qildi
      }
      if (!uri) throw new Error('Rasm olinmadi');
      setShot(uri);
      setPhase('checking');
      const data = await compress(uri, 480, 0.6);
      if (!data) throw new Error('Rasmni tayyorlab bo\'lmadi');
      const r = await arrive(b.id, data);
      if (!r.ok) throw new Error(r.error);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setPhase('done');
    } catch (e) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
      setErr((e as Error).message);
      setPhase('error');
    }
  };

  if (phase === 'done') {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.primaryDark }}>
        <View style={{ flex: 1, padding: space(3), justifyContent: 'center' }}>
          <Row gap={8} style={{ justifyContent: 'center' }}>
            <Ionicons name="shield-checkmark" size={22} color={colors.accent} />
            <T style={{ color: colors.white, fontFamily: font.semibold, fontSize: 20 }}>Face-control o'tdi</T>
          </Row>
          <T style={{ color: 'rgba(255,255,255,0.75)', textAlign: 'center', marginTop: 6, fontFamily: font.regular }}>
            QR kodni qabulxonada ko'rsating — xodim skanerlab qabul qiladi
          </T>
          <View style={s.ticket}>
            <DynamicQR booking={b} size={200} />
            <T v="bodyStrong" style={{ marginTop: space(2) }}>{v.name}</T>
            <T v="small">{roomById(b.roomId).name} · {hhmm(new Date(b.start))}–{hhmm(new Date(b.end))}</T>
          </View>
          <Button title="Tayyor" kind="onDark" onPress={nav.pop} style={{ marginTop: space(2) }} />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#0B0612' }}>
      <Row style={{ padding: space(2), justifyContent: 'space-between' }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Yopish" onPress={nav.pop} hitSlop={10}><Ionicons name="close" size={26} color={colors.white} /></Pressable>
        <T style={{ color: colors.white, fontFamily: font.semibold }}>Face-control · #{b.number}</T>
        <View style={{ width: 26 }} />
      </Row>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ width: 276, height: 366, alignItems: 'center', justifyContent: 'center' }}>
        <View style={s.oval}>
          {shot ? (
            <Image source={{ uri: shot }} style={StyleSheet.absoluteFill} />
          ) : live && perm?.granted ? (
            <CameraView ref={cam} style={StyleSheet.absoluteFill} facing="front" />
          ) : !live ? (
            <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center', padding: 24 }]}>
              <Ionicons name="camera-reverse-outline" size={56} color={colors.accent} />
              <T style={{ color: colors.white, textAlign: 'center', marginTop: 12 }}>Pastdagi tugmani bosing — old kamera ochiladi, selfi oling</T>
            </View>
          ) : (
            <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center', padding: 24 }]}>
              <Ionicons name="happy-outline" size={56} color={colors.accent} />
              <T style={{ color: colors.white, textAlign: 'center', marginTop: 12 }}>Yuzingizni tasdiqlash uchun old kameraga ruxsat bering</T>
              <Button title="Ruxsat berish" onPress={requestPerm} style={{ marginTop: 16, height: 44 }} />
            </View>
          )}
          {(phase === 'camera' || phase === 'checking') && (perm?.granted || !live) && (
            <Animated.View pointerEvents="none" style={[s.scanLine, { transform: [{ translateY: scan.interpolate({ inputRange: [0, 1], outputRange: [20, 330] }) }] }]} />
          )}
        </View>
        <Animated.View style={[s.ring, { left: 0, top: 0 }, { opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.3, 0.9] }), borderColor: phase === 'error' ? colors.danger : colors.accent }]} pointerEvents="none" />
        </View>
        <T style={{ color: colors.white, marginTop: space(3), fontFamily: font.semibold, fontSize: 17 }}>
          {phase === 'checking' ? 'Tekshirilmoqda…' : phase === 'error' ? 'Tasdiqlanmadi' : 'Yuzingizni ovalga joylang'}
        </T>
        <T style={{ color: 'rgba(255,255,255,0.65)', marginTop: 6, textAlign: 'center', paddingHorizontal: 40, fontFamily: font.regular }}>
          {phase === 'error' ? err : `${v.name}. Ko'zoynak va niqobsiz, yorug' joyda.`}
        </T>
      </View>
      <View style={{ padding: space(3) }}>
        {phase === 'checking' ? (
          <ActivityIndicator color={colors.accent} size="large" />
        ) : phase === 'error' ? (
          <Button title="Qayta urinish" icon="refresh" onPress={() => { setShot(null); setErr(null); setPhase('camera'); }} />
        ) : (
          <Pressable accessibilityRole="button" accessibilityLabel="Suratga olish" onPress={capture} disabled={live && !perm?.granted} style={[s.shutter, live && !perm?.granted && { opacity: 0.4 }]}>
            <View style={s.shutterIn} />
          </Pressable>
        )}
      </View>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  oval: { width: 260, height: 350, borderRadius: 175, overflow: 'hidden', backgroundColor: '#1A1222' },
  ring: { position: 'absolute', width: 276, height: 366, borderRadius: 183, borderWidth: 3 },
  scanLine: { position: 'absolute', left: 30, right: 30, height: 2, backgroundColor: colors.accent, shadowColor: colors.accent, shadowOpacity: 1, shadowRadius: 8 },
  shutter: { alignSelf: 'center', width: 76, height: 76, borderRadius: 38, borderWidth: 4, borderColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  shutterIn: { width: 60, height: 60, borderRadius: 30, backgroundColor: colors.white },
  ticket: { marginTop: space(3), backgroundColor: colors.white, borderRadius: 20, padding: space(2.5), alignItems: 'center' },
});
