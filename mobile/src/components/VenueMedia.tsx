import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, NativeScrollEvent, NativeSyntheticEvent, StyleSheet, Text, View } from 'react-native';
import { API } from '../api';
import { Venue, VenueKind } from '../data/types';
import { colors, font, radius } from '../theme';
import { Cover, IconName } from './ui';

export const kindInfo: Record<VenueKind, { label: string; icon: IconName }> = {
  coworking: { label: 'Coworking', icon: 'business-outline' },
  office: { label: 'Ofis', icon: 'briefcase-outline' },
  library: { label: 'Kutubxona', icon: 'library-outline' },
  cafe: { label: 'Kafe', icon: 'cafe-outline' },
  choyxona: { label: 'Choyxona', icon: 'restaurant-outline' },
  sport: { label: 'Sport', icon: 'barbell-outline' },
};

export const photoUri = (p: string) => (p.startsWith('http') ? p : API + p);

/** Rasm silliq paydo bo'ladi (yuklanguncha brend rangidagi fon) */
function FadeImage({ uri, style }: { uri: string; style: object }) {
  const o = useRef(new Animated.Value(0)).current;
  return (
    <Animated.Image
      source={{ uri }}
      onLoad={() => Animated.timing(o, { toValue: 1, duration: 450, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start()}
      style={[style, { opacity: o }]}
      resizeMode="cover"
    />
  );
}

/** Oltin rangli chegirma belgisi, paydo bo'lganda sakraydi */
export function DiscountTag({ value, size = 'md' }: { value?: number; size?: 'sm' | 'md' }) {
  const s = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.spring(s, { toValue: 1, useNativeDriver: true, speed: 14, bounciness: 14 }).start();
  }, [s]);
  if (!value) return null;
  return (
    <Animated.View style={{ transform: [{ scale: s }, { rotate: s.interpolate({ inputRange: [0, 1], outputRange: ['-12deg', '0deg'] }) }], borderRadius: 999, overflow: 'hidden' }}>
      <LinearGradient colors={['#F3DFAE', '#C9A45C']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ paddingHorizontal: size === 'sm' ? 8 : 11, height: size === 'sm' ? 22 : 28, justifyContent: 'center' }}>
        <Text style={{ color: colors.primaryDark, fontFamily: font.bold, fontSize: size === 'sm' ? 11 : 13 }}>−{value}%</Text>
      </LinearGradient>
    </Animated.View>
  );
}

export function KindChip({ kind, dark }: { kind?: VenueKind; dark?: boolean }) {
  const k = kindInfo[kind ?? 'coworking'];
  return (
    <View style={[st.kind, dark && { backgroundColor: 'rgba(0,0,0,0.45)' }]}>
      <Ionicons name={k.icon} size={12} color={dark ? '#fff' : colors.primary} />
      <Text style={{ marginLeft: 4, fontFamily: font.semibold, fontSize: 11, color: dark ? '#fff' : colors.primary }}>{k.label}</Text>
    </View>
  );
}

/** Kartadagi muqova: admin yuklagan birinchi rasm, bo'lmasa brend rangli muqova */
export function VenueCover({ venue, height }: { venue: Venue; height: number }) {
  const p = venue.photos?.[0];
  if (!p) return <Cover color={venue.color} label={venue.partner} height={height} icon={({ library: 'library', cafe: 'cafe', choyxona: 'restaurant', sport: 'barbell', office: 'briefcase' } as const)[venue.kind as 'library'] ?? 'business'} />;
  return (
    <View style={{ height, borderRadius: radius.card, overflow: 'hidden', backgroundColor: venue.color }}>
      <FadeImage uri={photoUri(p)} style={st.fill} />
      <LinearGradient colors={['transparent', 'rgba(20,0,40,0.55)']} style={st.fill} />
    </View>
  );
}

/** Joy sahifasidagi galereya: varaqlanadi, nuqtalar animatsiyali */
export function Gallery({ venue, height = 230 }: { venue: Venue; height?: number }) {
  const photos = venue.photos ?? [];
  const [w, setW] = useState(0);
  const x = useRef(new Animated.Value(0)).current;
  const [idx, setIdx] = useState(0);
  if (!photos.length) return <VenueCover venue={venue} height={height} />;
  const onEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => setIdx(Math.round(e.nativeEvent.contentOffset.x / Math.max(1, w)));
  return (
    <View style={{ height, borderRadius: radius.card, overflow: 'hidden', backgroundColor: venue.color }} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      {w > 0 && (
        <Animated.ScrollView
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          onMomentumScrollEnd={onEnd}
          onScroll={Animated.event([{ nativeEvent: { contentOffset: { x } } }], { useNativeDriver: true })}
          scrollEventThrottle={16}
        >
          {photos.map((p, i) => (
            <View key={p} style={{ width: w, height, overflow: 'hidden' }}>
              <Animated.View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, transform: [{ translateX: x.interpolate({ inputRange: [(i - 1) * w, i * w, (i + 1) * w], outputRange: [-w * 0.25, 0, w * 0.25] }) }] }}>
                <FadeImage uri={photoUri(p)} style={{ width: w, height }} />
              </Animated.View>
            </View>
          ))}
        </Animated.ScrollView>
      )}
      <LinearGradient pointerEvents="none" colors={['transparent', 'rgba(20,0,40,0.5)']} style={[st.fill, { top: height * 0.55 }]} />
      {photos.length > 1 && (
        <View pointerEvents="none" style={st.dots}>
          {photos.map((p, i) => (
            <Animated.View
              key={p}
              style={[st.dot, { width: idx === i ? 18 : 6, opacity: idx === i ? 1 : 0.6 }]}
            />
          ))}
        </View>
      )}
      <View pointerEvents="none" style={st.counter}>
        <Ionicons name="images-outline" size={12} color="#fff" />
        <Text style={{ color: '#fff', fontFamily: font.semibold, fontSize: 11, marginLeft: 4 }}>
          {idx + 1}/{photos.length}
        </Text>
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  fill: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 },
  kind: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, height: 22, borderRadius: 999, backgroundColor: colors.primarySoft, alignSelf: 'flex-start' },
  dots: { position: 'absolute', bottom: 12, left: 0, right: 0, flexDirection: 'row', justifyContent: 'center', gap: 5 },
  dot: { height: 6, borderRadius: 3, backgroundColor: '#fff' },
  counter: { position: 'absolute', top: 12, right: 12, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, height: 24, borderRadius: 12, backgroundColor: 'rgba(0,0,0,0.4)' },
});
