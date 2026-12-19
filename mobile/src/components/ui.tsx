import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useRef } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  Pressable,
  ScrollView,
  StyleProp,
  StyleSheet,
  Text,
  TextProps,
  TextStyle,
  View,
  ViewStyle,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Availability } from '../logic/rules';
import { useNav } from '../store/Nav';
import { colors, font, radius, shadow, size, space } from '../theme';

export type IconName = keyof typeof Ionicons.glyphMap;

type Variant = 'h1' | 'h2' | 'body' | 'bodyStrong' | 'small' | 'smallStrong' | 'caption';
const variants: Record<Variant, TextStyle> = {
  h1: { fontFamily: font.semibold, fontSize: size.lg, lineHeight: 30, color: colors.text },
  h2: { fontFamily: font.semibold, fontSize: size.md + 2, lineHeight: 24, color: colors.text },
  body: { fontFamily: font.regular, fontSize: size.md, lineHeight: 22, color: colors.text },
  bodyStrong: { fontFamily: font.semibold, fontSize: size.md, lineHeight: 22, color: colors.text },
  small: { fontFamily: font.regular, fontSize: size.sm, lineHeight: 20, color: colors.textMuted },
  smallStrong: { fontFamily: font.semibold, fontSize: size.sm, lineHeight: 20, color: colors.text },
  caption: { fontFamily: font.medium, fontSize: size.xs, lineHeight: 16, color: colors.textMuted },
};

export function T({ v = 'body', style, ...p }: TextProps & { v?: Variant }) {
  return <Text {...p} style={[{ flexShrink: 1 }, variants[v], style]} />;
}

/** Bosilganda prujinali kichrayish (premium his) */
export function usePress(to = 0.96) {
  const v = useRef(new Animated.Value(1)).current;
  const spring = (n: number) => Animated.spring(v, { toValue: n, useNativeDriver: true, speed: 40, bounciness: n === 1 ? 10 : 0 }).start();
  return { scale: v, onPressIn: () => spring(to), onPressOut: () => spring(1) };
}

/** Tashqi (joylashuv) va ichki (ko'rinish) stillarni ajratish — animatsion qobiq layoutni buzmasligi uchun */
const OUTER = new Set([
  'flex', 'flexGrow', 'flexShrink', 'flexBasis', 'alignSelf', 'position', 'left', 'right', 'top', 'bottom', 'zIndex',
  'margin', 'marginTop', 'marginBottom', 'marginLeft', 'marginRight', 'marginHorizontal', 'marginVertical', 'marginStart', 'marginEnd',
  'width', 'minWidth', 'maxWidth',
]);
export function splitStyle(style?: StyleProp<ViewStyle>) {
  const flat = (StyleSheet.flatten(style) || {}) as Record<string, unknown>;
  const outer: Record<string, unknown> = {};
  const inner: Record<string, unknown> = {};
  for (const k of Object.keys(flat)) (OUTER.has(k) ? outer : inner)[k] = flat[k];
  return { outer: outer as ViewStyle, inner: inner as ViewStyle };
}

const tap = () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});

/** Gradient ustidan o'tib turadigan yaltirash */
function Shine() {
  const x = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(2200),
        Animated.timing(x, { toValue: 1, duration: 1100, easing: Easing.inOut(Easing.cubic), useNativeDriver: true }),
        Animated.timing(x, { toValue: 0, duration: 0, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [x]);
  return (
    <Animated.View
      pointerEvents="none"
      style={{ position: 'absolute', top: -20, bottom: -20, width: 60, transform: [{ translateX: x.interpolate({ inputRange: [0, 1], outputRange: [-120, 460] }) }, { rotate: '20deg' }] }}
    >
      <LinearGradient colors={['transparent', 'rgba(255,255,255,0.35)', 'transparent']} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={{ flex: 1 }} />
    </Animated.View>
  );
}

export function Button({
  title,
  onPress,
  kind = 'primary',
  icon,
  disabled,
  loading,
  style,
}: {
  title: string;
  onPress?: () => void;
  kind?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'onDark';
  icon?: IconName;
  disabled?: boolean;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const press = usePress(0.965);
  const fg = kind === 'primary' || kind === 'danger' || kind === 'onDark' ? colors.white : colors.primary;
  const grad: [string, string, ...string[]] | null =
    kind === 'primary' ? [colors.primary, colors.primary] : kind === 'danger' ? [colors.danger, colors.danger] : null;
  const inactive = disabled || loading;
  const { outer, inner } = splitStyle(style);
  const h = (inner.height as number | undefined) ?? 52;
  return (
    <Animated.View style={[{ transform: [{ scale: press.scale }], opacity: disabled ? 0.45 : 1 }, outer]}>
      <Pressable
        onPress={inactive ? undefined : () => { tap(); onPress?.(); }}
        onPressIn={inactive ? undefined : press.onPressIn}
        onPressOut={press.onPressOut}
        style={[styles.btn, { backgroundColor: grad ? undefined : kind === 'secondary' ? colors.white : 'transparent', overflow: 'hidden' }, kind === 'secondary' && { borderWidth: 1.5, borderColor: colors.primary }, kind === 'onDark' && { borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.35)' }, inner, { height: h, borderRadius: (inner.borderRadius as number | undefined) ?? Math.min(radius.button, h / 2) }]}
      >
        {grad && !inner.backgroundColor && <LinearGradient colors={grad} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.fill} />}
                {loading ? (
          <ActivityIndicator color={fg} />
        ) : (
          <>
            {icon && <Ionicons name={icon} size={18} color={fg} style={{ marginRight: 8 }} />}
            <Text style={{ color: fg, fontFamily: font.semibold, fontSize: size.md, letterSpacing: 0.2 }}>{title}</Text>
          </>
        )}
      </Pressable>
    </Animated.View>
  );
}

export function Card({ children, style, onPress }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void }) {
  const press = usePress(0.975);
  if (onPress) {
    const { outer, inner } = splitStyle(style);
    return (
      <Animated.View style={[outer, { transform: [{ scale: press.scale }] }]}>
        <Pressable onPress={() => { tap(); onPress(); }} onPressIn={press.onPressIn} onPressOut={press.onPressOut} style={[styles.card, inner, outer.flex != null || outer.flexGrow != null ? { flex: 1 } : null]}>
          {children}
        </Pressable>
      </Animated.View>
    );
  }
  return <View style={[styles.card, style]}>{children}</View>;
}

/** Ro'yxat elementlari ketma-ket ko'tarilib chiqishi uchun */
export function Rise({ children, delay = 0, style }: { children: React.ReactNode; delay?: number; style?: StyleProp<ViewStyle> }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: 1, duration: 520, delay, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [v, delay]);
  return (
    <Animated.View style={[style, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) }] }]}>{children}</Animated.View>
  );
}

export function Chip({ label, active, onPress, icon }: { label: string; active?: boolean; onPress?: () => void; icon?: IconName }) {
  return (
    <Pressable onPress={onPress} style={[styles.chip, active && { backgroundColor: colors.primary, borderColor: colors.primary }]}>
      {icon && <Ionicons name={icon} size={14} color={active ? colors.white : colors.text} style={{ marginRight: 6 }} />}
      <Text style={{ fontFamily: font.medium, fontSize: size.sm, color: active ? colors.white : colors.text }}>{label}</Text>
    </Pressable>
  );
}

const availMap: Record<Availability, { label: string; fg: string; bg: string; icon: IconName }> = {
  free: { label: 'Bo\'sh', fg: colors.free, bg: colors.freeSoft, icon: 'checkmark-circle' },
  few: { label: 'Kam joy', fg: colors.few, bg: colors.fewSoft, icon: 'alert-circle' },
  busy: { label: 'Band', fg: colors.busy, bg: colors.busySoft, icon: 'close-circle' },
};

export function AvailBadge({ state }: { state: Availability }) {
  const a = availMap[state];
  return (
    <View style={[styles.badge, { backgroundColor: a.bg }]}>
      <Ionicons name={a.icon} size={13} color={a.fg} />
      <Text style={{ marginLeft: 4, color: a.fg, fontFamily: font.semibold, fontSize: size.xs }}>{a.label}</Text>
    </View>
  );
}

export function Badge({ label, color = colors.primary, bg = colors.primarySoft, icon }: { label: string; color?: string; bg?: string; icon?: IconName }) {
  return (
    <View style={[styles.badge, { backgroundColor: bg }]}>
      {icon && <Ionicons name={icon} size={13} color={color} style={{ marginRight: 4 }} />}
      <Text style={{ color, fontFamily: font.semibold, fontSize: size.xs }}>{label}</Text>
    </View>
  );
}

export function Row({ children, style, gap = 8 }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; gap?: number }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap }, style]}>{children}</View>;
}

export function Header({ title, right }: { title?: string; right?: React.ReactNode }) {
  const nav = useNav();
  const press = usePress(0.85);
  return (
    <View style={styles.header}>
      <Animated.View style={{ transform: [{ scale: press.scale }] }}>
        <Pressable onPress={nav.pop} onPressIn={press.onPressIn} onPressOut={press.onPressOut} hitSlop={12} style={styles.iconBtn} accessibilityRole="button" accessibilityLabel="Orqaga">
          <Ionicons name="chevron-back" size={22} color={colors.text} />
        </Pressable>
      </Animated.View>
      <T v="bodyStrong" numberOfLines={1} style={{ flex: 1, textAlign: 'center' }}>
        {title ?? ''}
      </T>
      <View style={{ width: 40, alignItems: 'flex-end' }}>{right}</View>
    </View>
  );
}

/** Keng ekranda (planshet/kompyuter) kontentni o'qish kengligida markazga oladi */
export function WideFrame({ children, max = 720 }: { children: React.ReactNode; max?: number }) {
  const { width } = useWindowDimensions();
  if (width <= max + 40) return <>{children}</>;
  return <View style={{ flex: 1, width: '100%', maxWidth: max, alignSelf: 'center' }}>{children}</View>;
}

export function Screen({
  children,
  header,
  footer,
  scroll = true,
  pad = true,
}: {
  children: React.ReactNode;
  header?: React.ReactNode;
  footer?: React.ReactNode;
  scroll?: boolean;
  pad?: boolean;
}) {
  const enter = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(enter, { toValue: 1, duration: 420, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [enter]);
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const wide = width > 700; // planshet / katta ekran: kontent markazda, o'qish kengligida
  const frame: ViewStyle | null = wide ? { width: '100%', maxWidth: 640, alignSelf: 'center' } : null;
  const anim = { flex: 1, opacity: enter, transform: [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }] };
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
      {header}
      <Animated.View style={anim}>
        {scroll ? (
          <ScrollView contentContainerStyle={[pad && { padding: space(2) }, { paddingBottom: space(4) }, frame]} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            {children}
          </ScrollView>
        ) : (
          <View style={[{ flex: 1 }, pad && { padding: space(2) }, frame]}>{children}</View>
        )}
      </Animated.View>
      {footer && (
        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, space(2)) + 4 }]}>
          <View style={frame}>{footer}</View>
        </View>
      )}
    </SafeAreaView>
  );
}

export function Stars({ value, onChange, sizePx = 16 }: { value: number; onChange?: (n: number) => void; sizePx?: number }) {
  return (
    <Row gap={4}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Pressable key={i} onPress={onChange ? () => onChange(i) : undefined} hitSlop={6}>
          <Ionicons name={i <= Math.round(value) ? 'star' : 'star-outline'} size={sizePx} color="#F2A900" />
        </Pressable>
      ))}
    </Row>
  );
}

export function Empty({ icon, title, text, action }: { icon: IconName; title: string; text: string; action?: React.ReactNode }) {
  const f = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(f, { toValue: 1, duration: 1600, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(f, { toValue: 0, duration: 1600, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [f]);
  return (
    <View style={{ alignItems: 'center', paddingVertical: space(6), paddingHorizontal: space(3) }}>
      <Animated.View style={[styles.emptyIcon, { transform: [{ translateY: f.interpolate({ inputRange: [0, 1], outputRange: [0, -8] }) }] }]}>
        <Ionicons name={icon} size={30} color={colors.primary} />
      </Animated.View>
      <T v="h2" style={{ marginTop: space(2), textAlign: 'center' }}>
        {title}
      </T>
      <T v="small" style={{ marginTop: 6, textAlign: 'center' }}>
        {text}
      </T>
      {action && <View style={{ marginTop: space(2), alignSelf: 'stretch' }}>{action}</View>}
    </View>
  );
}

export function Divider() {
  return <View style={{ height: 1, backgroundColor: colors.border, marginVertical: space(1.5) }} />;
}

/** Rasm o'rniga brend rangidagi muqova (haqiqiy rasmlar hamkor profilidan keladi) */
export function Cover({ color, label, height = 120, icon = 'business' }: { color: string; label: string; height?: number; icon?: IconName }) {
  return (
    <View style={{ height, backgroundColor: color, borderRadius: radius.card, overflow: 'hidden', justifyContent: 'flex-end', padding: 12 }}>
      <LinearGradient colors={['transparent', 'rgba(43,0,89,0.55)']} style={styles.fill} />
      <View style={[styles.blob, { backgroundColor: colors.accent, right: -30, top: -40 }]} />
      <View style={[styles.blob, { backgroundColor: colors.primary, left: -50, bottom: -70, opacity: 0.6 }]} />
      <Ionicons name={icon} size={28} color="rgba(255,255,255,0.9)" style={{ position: 'absolute', right: 14, bottom: 12 }} />
      <Text style={{ color: colors.white, fontFamily: font.bold, fontSize: 14, opacity: 0.95 }}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  btn: {
    height: 52,
    borderRadius: radius.button,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space(3),
  },
  fill: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 },
  glow: { borderRadius: radius.button, shadowColor: colors.primary, shadowOpacity: 0.35, shadowRadius: 14, shadowOffset: { width: 0, height: 8 }, elevation: 6 },
  card: { backgroundColor: colors.card, borderRadius: radius.card, padding: space(2), borderWidth: 1, borderColor: colors.border },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    height: 36,
    borderRadius: radius.chip,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.white,
  },
  badge: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, height: 24, borderRadius: 999, alignSelf: 'flex-start' },
  header: { height: 52, flexDirection: 'row', alignItems: 'center', paddingHorizontal: space(1) },
  iconBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.white, borderWidth: 1, borderColor: '#ECE6F0', alignItems: 'center', justifyContent: 'center', shadowColor: '#3B1046', shadowOpacity: 0.07, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 2 },
  footer: {
    padding: space(2),
    paddingBottom: space(3),
    backgroundColor: colors.white,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  emptyIcon: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  blob: { position: 'absolute', width: 140, height: 140, borderRadius: 70, opacity: 0.35 },
});
