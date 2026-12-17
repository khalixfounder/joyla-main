import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useRef } from 'react';
import { ActivityIndicator, Animated, Easing, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleProp, StyleSheet, Text, TextInput, TextInputProps, TextProps, View, ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Press, Rise, Shine } from './motion';
import { c, f, grad, sp } from './theme';

export type Icon = keyof typeof Ionicons.glyphMap;

const variants = {
  hero: { fontFamily: f.b, fontSize: 32, letterSpacing: -1, color: c.text },
  h1: { fontFamily: f.b, fontSize: 26, letterSpacing: -0.8, color: c.text },
  h2: { fontFamily: f.s, fontSize: 19, letterSpacing: -0.4, color: c.text },
  body: { fontFamily: f.r, fontSize: 15, color: c.text, lineHeight: 21 },
  strong: { fontFamily: f.s, fontSize: 15, color: c.text },
  small: { fontFamily: f.r, fontSize: 13.5, color: c.muted, lineHeight: 19 },
  caption: { fontFamily: f.m, fontSize: 12, color: c.dim },
  kicker: { fontFamily: f.m, fontSize: 13.5, color: c.muted },
};
export function T({ v = 'body', style, ...p }: TextProps & { v?: keyof typeof variants }) {
  return <Text {...p} style={[variants[v], style]} />;
}

export function Glass({ children, style, onPress, glow }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void; glow?: string }) {
  const inner = (
    <View style={[s.glass, glow && { borderColor: glow + '66' }, style]}>
      {children}
    </View>
  );
  return onPress ? <Press onPress={onPress}>{inner}</Press> : inner;
}

export function Button({ title, onPress, kind = 'brand', icon, loading, disabled, style, small }: { title: string; onPress?: () => void; kind?: 'brand' | 'gold' | 'ghost' | 'danger'; icon?: Icon; loading?: boolean; disabled?: boolean; style?: StyleProp<ViewStyle>; small?: boolean }) {
  const h = small ? 42 : 54;
  const color = kind === 'gold' ? c.gold : kind === 'danger' ? c.bad : kind === 'ghost' ? c.text : c.white;
  const body = (
    <View style={{ height: h, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 18 }}>
      {loading ? <ActivityIndicator color={color} /> : icon && <Ionicons name={icon} size={small ? 16 : 19} color={color} />}
      <Text style={{ fontFamily: f.s, fontSize: small ? 14 : 16, color }}>{title}</Text>
    </View>
  );
  return (
    <Press onPress={disabled || loading ? undefined : onPress} style={[{ borderRadius: 14, overflow: 'hidden', opacity: disabled ? 0.4 : 1 }, style]}>
      <View style={{ borderRadius: 14, borderWidth: kind === 'brand' ? 0 : 1, borderColor: kind === 'danger' ? c.bad + '40' : kind === 'gold' ? '#EADFC4' : c.line, backgroundColor: kind === 'brand' ? c.plum : kind === 'gold' ? '#F8F1E1' : c.white }}>{body}</View>
    </Press>
  );
}

export function Badge({ label, color = c.orchid, icon }: { label: string; color?: string; icon?: Icon }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 99, backgroundColor: color + '1F', borderWidth: 1, borderColor: color + '44' }}>
      {icon ? <Ionicons name={icon} size={12} color={color} /> : <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: color }} />}
      <Text style={{ fontFamily: f.m, fontSize: 12, color }}>{label}</Text>
    </View>
  );
}

export function Row({ children, style, gap = 10 }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; gap?: number }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap }, style]}>{children}</View>;
}

/** Fon: gradient + harakatlanuvchi nur */
export function Backdrop() {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.loop(Animated.sequence([Animated.timing(v, { toValue: 1, duration: 9000, easing: Easing.inOut(Easing.sin), useNativeDriver: true }), Animated.timing(v, { toValue: 0, duration: 9000, easing: Easing.inOut(Easing.sin), useNativeDriver: true })])).start();
  }, []);
  return (
    <View style={[StyleSheet.absoluteFill, { overflow: "hidden" }]} pointerEvents="none">
    </View>
  );
}

export function Screen({ kicker, title, right, children, scroll = true, refresh }: { kicker?: string; title?: string; right?: React.ReactNode; children: React.ReactNode; scroll?: boolean; refresh?: React.ReactElement<any> }) {
  const head = (title || kicker) && (
    <Rise style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginBottom: sp(2.5) }}>
      <View style={{ flex: 1 }}>
        {kicker && <T v="kicker" style={{ marginBottom: 6 }}>{kicker}</T>}
        {title && <T v="hero">{title}</T>}
      </View>
      {right}
    </Rise>
  );
  return (
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      {scroll ? (
        <ScrollView contentContainerStyle={{ padding: sp(2.5), paddingBottom: 120, width: '100%', maxWidth: 1080, alignSelf: 'center' }} showsVerticalScrollIndicator={false} refreshControl={refresh} keyboardShouldPersistTaps="handled">
          {head}
          {children}
        </ScrollView>
      ) : (
        <View style={{ flex: 1, padding: sp(2.5), width: '100%', maxWidth: 1080, alignSelf: 'center' }}>
          {head}
          {children}
        </View>
      )}
    </SafeAreaView>
  );
}

export function Section({ title, right }: { title: string; right?: React.ReactNode }) {
  return (
    <Row style={{ justifyContent: 'space-between', marginTop: sp(3.5), marginBottom: sp(1.5) }}>
      <T v="h2">{title}</T>
      {right}
    </Row>
  );
}

export function Sheet({ visible, onClose, title, children }: { visible: boolean; onClose: () => void; title: string; children: React.ReactNode }) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(22,18,26,0.35)' }]} onPress={onClose} />
        <View style={s.sheet}>
          <View style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: c.line, alignSelf: 'center', marginBottom: 16 }} />
          <T v="h1" style={{ marginBottom: 16 }}>{title}</T>
          {children}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export function Input({ label, style, ...p }: TextInputProps & { label?: string }) {
  return (
    <View style={{ marginBottom: 14 }}>
      {label && <T v="small" style={{ marginBottom: 8 }}>{label}</T>}
      <TextInput placeholderTextColor={c.dim} {...p} style={[s.input, style]} />
    </View>
  );
}

export function Empty({ icon, title, text }: { icon: Icon; title: string; text: string }) {
  return (
    <Glass style={{ alignItems: 'center', paddingVertical: sp(4) }}>
      <View style={{ width: 56, height: 56, borderRadius: 18, backgroundColor: c.card2, alignItems: 'center', justifyContent: 'center', marginBottom: 12 }}>
        <Ionicons name={icon} size={26} color={c.orchid} />
      </View>
      <T v="strong">{title}</T>
      <T v="small" style={{ textAlign: 'center', marginTop: 4 }}>{text}</T>
    </Glass>
  );
}

const s = StyleSheet.create({
  glass: { borderRadius: 16, borderWidth: 1, borderColor: c.line, backgroundColor: c.white, padding: sp(2.25), overflow: 'hidden' },
  sheet: { backgroundColor: c.white, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: sp(3), paddingBottom: sp(5), borderWidth: 1, borderColor: c.line },
  input: { height: 52, borderRadius: 12, borderWidth: 1, borderColor: c.line, backgroundColor: c.white, paddingHorizontal: 16, fontFamily: f.m, fontSize: 16, color: c.text },
});
