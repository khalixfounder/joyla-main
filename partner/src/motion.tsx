import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, PressableProps, StyleProp, StyleSheet, Text, TextStyle, View, ViewStyle } from 'react-native';
import { c } from './theme';

const ease = Easing.bezier(0.22, 1, 0.36, 1);

/** Pastdan suzib chiqish (ketma-ket kechikish bilan) */
export function Rise({ children, delay = 0, style, distance = 18 }: { children: React.ReactNode; delay?: number; style?: StyleProp<ViewStyle>; distance?: number }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: 1, duration: 700, delay, easing: ease, useNativeDriver: true }).start();
  }, []);
  return (
    <Animated.View style={[style, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [distance, 0] }) }] }]}>
      {children}
    </Animated.View>
  );
}

/** Bosilganda prujinali kichrayish + haptik */
export function Press({ children, style, onPress, haptic = true, scaleTo = 0.97, ...rest }: PressableProps & { style?: StyleProp<ViewStyle>; children: React.ReactNode; haptic?: boolean; scaleTo?: number }) {
  const s = useRef(new Animated.Value(1)).current;
  const to = (v: number) => Animated.spring(s, { toValue: v, useNativeDriver: true, speed: 40, bounciness: 6 }).start();
  const fl = StyleSheet.flatten(style) || {};
  const outer: ViewStyle = { flex: fl.flex, flexGrow: fl.flexGrow, flexShrink: fl.flexShrink, flexBasis: fl.flexBasis, alignSelf: fl.alignSelf, width: fl.width, minWidth: fl.minWidth, maxWidth: fl.maxWidth };
  return (
    <Pressable
      {...rest}
      style={outer}
      onPressIn={() => to(scaleTo)}
      onPressOut={() => to(1)}
      onPress={(e) => {
        if (haptic) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        onPress?.(e);
      }}
    >
      <Animated.View style={[style, fl.flex != null || fl.width != null ? { width: '100%', flex: undefined, flexGrow: undefined, flexBasis: undefined } : null, { transform: [{ scale: s }] }]}>{children}</Animated.View>
    </Pressable>
  );
}

/** Sanaladigan raqam */
export function CountUp({ value, format = (n: number) => Math.round(n).toLocaleString('ru-RU'), style }: { value: number; format?: (n: number) => string; style?: StyleProp<TextStyle> }) {
  const v = useRef(new Animated.Value(0)).current;
  const [text, setText] = useState(format(0));
  useEffect(() => {
    const id = v.addListener(({ value: x }) => setText(format(x)));
    Animated.timing(v, { toValue: value, duration: 1400, easing: ease, useNativeDriver: false }).start();
    return () => v.removeListener(id);
  }, [value]);
  return <Text style={style}>{text}</Text>;
}

/** Tugma ustidan o'tadigan yaltiroq chiziq */
export function Shine({ radius = 16 }: { radius?: number }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.loop(Animated.sequence([Animated.timing(v, { toValue: 1, duration: 1800, easing: Easing.inOut(Easing.quad), useNativeDriver: true }), Animated.delay(2200)])).start();
  }, []);
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { overflow: 'hidden', borderRadius: radius }]}>
      <Animated.View style={{ position: 'absolute', top: -20, bottom: -20, width: 60, transform: [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [-80, 420] }) }, { rotate: '20deg' }] }}>
        <LinearGradient colors={['transparent', 'rgba(255,255,255,0.35)', 'transparent']} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={{ flex: 1 }} />
      </Animated.View>
    </View>
  );
}

/** Jonli nuqta (pulsatsiya) */
export function PulseDot({ color = c.ok, size = 8 }: { color?: string; size?: number }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.loop(Animated.timing(v, { toValue: 1, duration: 1800, easing: Easing.out(Easing.quad), useNativeDriver: true })).start();
  }, []);
  return (
    <View style={{ width: size * 3, height: size * 3, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View style={{ position: 'absolute', width: size * 3, height: size * 3, borderRadius: size * 1.5, backgroundColor: color, opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.5, 0] }), transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }) }] }} />
      <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color }} />
    </View>
  );
}

/** Skeleton yuklanish */
export function Shimmer({ height = 80, style }: { height?: number; style?: StyleProp<ViewStyle> }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.loop(Animated.timing(v, { toValue: 1, duration: 1300, easing: Easing.linear, useNativeDriver: true })).start();
  }, []);
  return (
    <View style={[{ height, borderRadius: 18, backgroundColor: c.card, overflow: 'hidden' }, style]}>
      <Animated.View style={{ position: "absolute", top: 0, bottom: 0, left: 0, right: 0, transform: [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [-300, 300] }) }] }}>
        <LinearGradient colors={['transparent', 'rgba(255,255,255,0.7)', 'transparent']} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={{ flex: 1 }} />
      </Animated.View>
    </View>
  );
}

/** Natija animatsiyasi: halqalar + belgi (QR skan) */
export function ResultBurst({ ok, size = 120 }: { ok: boolean; size?: number }) {
  const s = useRef(new Animated.Value(0)).current;
  const rings = [useRef(new Animated.Value(0)).current, useRef(new Animated.Value(0)).current, useRef(new Animated.Value(0)).current];
  useEffect(() => {
    Haptics.notificationAsync(ok ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Error);
    Animated.spring(s, { toValue: 1, useNativeDriver: true, speed: 12, bounciness: 14 }).start();
    rings.forEach((r, i) => Animated.timing(r, { toValue: 1, duration: 1400, delay: i * 220, easing: Easing.out(Easing.quad), useNativeDriver: true }).start());
  }, []);
  const color = ok ? c.ok : c.bad;
  return (
    <View style={{ width: size * 2, height: size * 2, alignItems: 'center', justifyContent: 'center' }}>
      {rings.map((r, i) => (
        <Animated.View key={i} style={{ position: 'absolute', width: size, height: size, borderRadius: size / 2, borderWidth: 2, borderColor: color, opacity: r.interpolate({ inputRange: [0, 1], outputRange: [0.8, 0] }), transform: [{ scale: r.interpolate({ inputRange: [0, 1], outputRange: [0.8, 2] }) }] }} />
      ))}
      <Animated.View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color, alignItems: 'center', justifyContent: 'center', transform: [{ scale: s }], shadowColor: color, shadowOpacity: 0.6, shadowRadius: 30, shadowOffset: { width: 0, height: 0 } }}>
        <Ionicons name={ok ? 'checkmark' : 'close'} size={size * 0.55} color={c.bg} />
      </Animated.View>
    </View>
  );
}
