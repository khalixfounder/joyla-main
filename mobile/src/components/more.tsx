import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Switch, TextInput, TextInputProps, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { Booking } from '../data/types';
import { nowMs } from '../logic/clock';
import { RULES, som } from '../logic/rules';
import { Tx, useApp } from '../store/AppStore';
import { colors, font, radius, size, space } from '../theme';
import { Button, IconName, Row, T } from './ui';

// ---------- Premium ikonka plitkasi: gradient fon + to'liq (filled) ikonka ----------
export type Tone = 'plum' | 'violet' | 'blue' | 'teal' | 'green' | 'amber' | 'coral' | 'rose' | 'slate' | 'red';
export const TONES: Record<Tone, [string, string]> = {
  plum: ['#A23BB0', '#6A1A77'],
  violet: ['#8B6CF0', '#5B3FC4'],
  blue: ['#4A9BF5', '#2563D6'],
  teal: ['#2CC2B5', '#118A82'],
  green: ['#3CCB7F', '#15935A'],
  amber: ['#FFC547', '#F08A1C'],
  coral: ['#FF8A65', '#E8533A'],
  rose: ['#F472B6', '#C2347F'],
  slate: ['#8C95A6', '#5A6272'],
  red: ['#FF6B6B', '#D93A3A'],
};
/** "-outline" ikonkani to'liq variantga aylantiradi (agar mavjud bo'lsa) */
export const filled = (icon: IconName): IconName => {
  const f = icon.replace(/-outline$/, '') as IconName;
  return f in Ionicons.glyphMap ? f : icon;
};
const AUTO: [RegExp, Tone][] = [
  [/card|wallet|cash|receipt/, 'green'], [/notif|alarm|time/, 'coral'], [/chat|help|call/, 'blue'], [/person|people/, 'violet'],
  [/settings|cog|options/, 'slate'], [/heart|star|bookmark/, 'rose'], [/gift|diamond|ticket|trophy/, 'amber'], [/shield|lock|key/, 'teal'],
  [/log-out|trash|close/, 'red'], [/location|map|navigate|business/, 'blue'], [/calendar|snow|pause/, 'teal'], [/document|language|globe|information/, 'slate'],
];
export const toneFor = (icon: string): Tone => AUTO.find(([r]) => r.test(icon))?.[1] ?? 'plum';

export function GlyphTile({ icon, tone, size: px = 38, radius: r, iconSize }: { icon: IconName; tone?: Tone; size?: number; radius?: number; iconSize?: number }) {
  const [a, b] = TONES[tone ?? toneFor(icon)];
  return (
    <LinearGradient colors={[a, b]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ width: px, height: px, borderRadius: r ?? Math.round(px * 0.3), alignItems: 'center', justifyContent: 'center', shadowColor: b, shadowOpacity: 0.28, shadowRadius: 6, shadowOffset: { width: 0, height: 3 }, elevation: 2 }}>
      <View style={{ position: 'absolute', top: 0, left: 0, right: 0, height: '50%', borderTopLeftRadius: r ?? Math.round(px * 0.3), borderTopRightRadius: r ?? Math.round(px * 0.3), backgroundColor: 'rgba(255,255,255,0.12)' }} />
      <Ionicons name={filled(icon)} size={iconSize ?? Math.round(px * 0.5)} color="#fff" />
    </LinearGradient>
  );
}

/** Dinamik QR: token serverda imzolanadi va har 30 soniyada yangilanadi — skrinshot bilan kirib bo'lmaydi */
export function DynamicQR({ booking, size: px = 200 }: { booking: Booking; size?: number }) {
  const { fetchQr } = useApp();
  const [token, setToken] = useState<string | null>(null);
  const [t, setT] = useState(nowMs());
  useEffect(() => {
    let alive = true;
    const load = () => fetchQr(booking.id).then((x) => alive && setToken(x));
    load();
    const iv = setInterval(() => {
      setT(nowMs());
      if (Math.floor(Date.now() / 1000) % RULES.qrWindowSec === 0) load();
    }, 1000);
    return () => {
      alive = false;
      clearInterval(iv);
    };
  }, [booking.id]);
  const win = RULES.qrWindowSec * 1000;
  const left = Math.ceil((win - (t % win)) / 1000);
  return (
    <View style={{ alignItems: 'center' }}>
      <View style={{ padding: 12, backgroundColor: colors.white, borderRadius: 16, width: px + 24, height: px + 24, alignItems: 'center', justifyContent: 'center' }}>
        {token ? <QRCode value={token} size={px} color={colors.primaryDark} /> : <ActivityIndicator color={colors.primary} />}
      </View>
      <Row gap={6} style={{ marginTop: 8 }}>
        <Ionicons name="shield-checkmark-outline" size={13} color={colors.textMuted} />
        <T v="caption">{token ? `QR ${left} soniyada yangilanadi · #${booking.number}` : 'QR yuklanmoqda (internet kerak)…'}</T>
      </Row>
      <View style={{ height: 3, width: px, backgroundColor: colors.border, borderRadius: 2, marginTop: 6, overflow: 'hidden' }}>
        <View style={{ height: 3, width: (px * left) / RULES.qrWindowSec, backgroundColor: colors.accent }} />
      </View>
    </View>
  );
}

/** Provayder tasdig'i (SMS / 3DS). Kod payment-servisga yuboriladi, natija webhook orqali keladi. */
export function PayOtpSheet({ tx, onClose, onDone }: { tx: Tx | null; onClose: () => void; onDone: (tx: Tx) => void }) {
  const { authorize } = useApp();
  const [code, setCode] = useState('');
  const [failNext, setFailNext] = useState(false);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    setCode('');
    setErr(null);
  }, [tx?.id]);
  const confirm = async () => {
    if (!tx) return;
    setLoading(true);
    setErr(null);
    const r = await authorize(tx.id, failNext ? '000000' : code);
    setLoading(false);
    setFailNext(false);
    if (!r.ok) return setErr(r.error);
    if (r.value.status !== 'success') {
      setCode('');
      return setErr(r.value.failReason ?? 'To\'lov o\'tmadi. Boshqa kartani sinab ko\'ring.');
    }
    onDone(r.value);
  };
  return (
    <Sheet visible={!!tx} onClose={onClose} title={tx ? `${tx.providerName} — tasdiqlash` : ''}>
      <T v="h1" style={{ color: colors.primary }}>{tx ? som(tx.amount) : ''}</T>
      <T v="small" style={{ marginTop: 4 }}>Karta egasining telefoniga SMS kod yuborildi (3DS).</T>
      <TextInput value={code} onChangeText={(t) => setCode(t.replace(/\D/g, '').slice(0, 6))} keyboardType="number-pad" placeholder="••••••" placeholderTextColor={colors.busy} style={s.otp} autoFocus />
      {err && <T v="small" style={{ color: colors.danger, marginTop: 8 }}>{err}</T>}
      <Button title="Tasdiqlash" onPress={confirm} disabled={code.length !== 6 && !failNext} loading={loading} style={{ marginTop: space(2) }} />
    </Sheet>
  );
}

export function Countdown({ until, prefix }: { until: string; prefix?: string }) {
  const [t, setT] = useState(nowMs());
  useEffect(() => {
    const iv = setInterval(() => setT(nowMs()), 1000);
    return () => clearInterval(iv);
  }, []);
  const ms = Math.max(0, new Date(until).getTime() - t);
  const m = Math.floor(ms / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  return (
    <T v="smallStrong" style={{ color: colors.few }}>
      {prefix}
      {String(m).padStart(2, '0')}:{String(s).padStart(2, '0')}
    </T>
  );
}

export function Sheet({ visible, onClose, title, children }: { visible: boolean; onClose: () => void; title?: string; children: React.ReactNode }) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <Pressable style={s.backdrop} onPress={onClose} />
        <View style={s.sheet}>
          <View style={s.grabber} />
          {title && (
            <Row style={{ justifyContent: 'space-between', marginBottom: space(2) }}>
              <T v="h2">{title}</T>
              <Pressable accessibilityRole="button" accessibilityLabel="Yopish" onPress={onClose} hitSlop={10}>
                <Ionicons name="close" size={22} color={colors.textMuted} />
              </Pressable>
            </Row>
          )}
          {children}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export function Input({ label, icon, style, ...p }: TextInputProps & { label?: string; icon?: IconName }) {
  const [focused, setFocused] = useState(false);
  // Tashqi bo'shliq (margin) konteynerga, qolgani matn maydoniga — aks holda matn belgi (@) bilan bir chiziqda turmaydi
  const { margin, marginTop, marginBottom, marginVertical, ...textStyle } = (StyleSheet.flatten(style) || {}) as Record<string, any>;
  const plain = p.autoCapitalize === 'none' || p.keyboardType === 'phone-pad' || p.keyboardType === 'number-pad';
  return (
    <View style={{ marginTop: marginTop ?? marginVertical ?? margin ?? space(1.5), marginBottom: marginBottom ?? marginVertical ?? margin }}>
      {label && (
        <T v="caption" style={{ marginBottom: 6 }}>
          {label}
        </T>
      )}
      <View style={[s.input, focused && { borderColor: colors.primary }]}>
        {icon && <Ionicons name={icon} size={18} color={focused ? colors.primary : colors.textMuted} style={{ marginRight: 8 }} />}
        <TextInput
          placeholderTextColor={colors.busy}
          {...(plain ? { autoCorrect: false, spellCheck: false } : null)}
          {...p}
          onFocus={(e) => { setFocused(true); p.onFocus?.(e); }}
          onBlur={(e) => { setFocused(false); p.onBlur?.(e); }}
          style={[s.inputText, Platform.OS === 'web' && ({ outlineStyle: 'none' } as object), textStyle]}
        />
      </View>
    </View>
  );
}

export function ToggleRow({ label, sub, value, onChange }: { label: string; sub?: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <Row style={{ paddingVertical: 10 }}>
      <View style={{ flex: 1 }}>
        <T v="body">{label}</T>
        {sub && <T v="caption">{sub}</T>}
      </View>
      <Switch value={value} onValueChange={onChange} trackColor={{ true: colors.primary, false: colors.border }} thumbColor={colors.white} />
    </Row>
  );
}

export function ListItem({
  icon,
  label,
  sub,
  onPress,
  right,
  danger,
  badge,
}: {
  icon: IconName;
  label: string;
  sub?: string;
  onPress?: () => void;
  right?: React.ReactNode;
  danger?: boolean;
  badge?: number;
}) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [s.item, pressed && { backgroundColor: colors.bg }]}>
      <GlyphTile icon={icon} tone={danger ? 'red' : undefined} size={36} />
      <View style={{ flex: 1, marginLeft: 12 }}>
        <T v="body" style={danger ? { color: colors.danger } : undefined}>
          {label}
        </T>
        {sub && <T v="caption">{sub}</T>}
      </View>
      {!!badge && (
        <View style={s.badge}>
          <T style={{ color: colors.white, fontFamily: font.bold, fontSize: 11 }}>{badge}</T>
        </View>
      )}
      {right ?? (onPress && <Ionicons name="chevron-forward" size={18} color={colors.busy} />)}
    </Pressable>
  );
}

export function Segment<K extends string>({ items, value, onChange }: { items: [K, string][]; value: K; onChange: (k: K) => void }) {
  return (
    <View style={s.segment}>
      {items.map(([k, label]) => (
        <Pressable key={k} onPress={() => onChange(k)} style={[s.segItem, value === k && s.segActive]}>
          <T v="smallStrong" style={{ color: value === k ? colors.white : colors.text }}>
            {label}
          </T>
        </Pressable>
      ))}
    </View>
  );
}

export function Progress({ value, color = colors.primary, height = 8, track = colors.border }: { value: number; color?: string; height?: number; track?: string }) {
  return (
    <View style={{ height, borderRadius: height, backgroundColor: track, overflow: 'hidden' }}>
      <View style={{ height, width: `${Math.max(0, Math.min(100, value * 100))}%`, backgroundColor: color, borderRadius: height }} />
    </View>
  );
}

export function SectionTitle({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  return (
    <Row style={{ justifyContent: 'space-between', marginTop: space(3), marginBottom: space(1.5) }}>
      <T v="h2">{title}</T>
      {action && (
        <Pressable onPress={onAction} hitSlop={8}>
          <T v="smallStrong" style={{ color: colors.primary }}>
            {action}
          </T>
        </Pressable>
      )}
    </Row>
  );
}

export function IconBtn({ icon, onPress, badge, dark }: { icon: IconName; onPress: () => void; badge?: number; dark?: boolean }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [s.round, dark && { backgroundColor: 'rgba(255,255,255,0.15)', borderColor: 'rgba(255,255,255,0.28)', shadowOpacity: 0 }, pressed && { transform: [{ scale: 0.94 }] }]} hitSlop={6}>
      <Ionicons name={icon} size={20} color={dark ? colors.white : colors.primary} />
      {!!badge && (
        <View style={[s.badge, { position: 'absolute', top: -4, right: -4, marginRight: 0, borderWidth: 2, borderColor: colors.white, minWidth: 22, height: 22, borderRadius: 11 }]}>
          <T style={{ color: colors.white, fontFamily: font.bold, fontSize: 10 }}>{badge > 9 ? '9+' : badge}</T>
        </View>
      )}
    </Pressable>
  );
}

export function Toast({ text }: { text: string | null }) {
  if (!text) return null;
  return (
    <View style={s.toast} pointerEvents="none">
      <T v="smallStrong" style={{ color: colors.white }}>
        {text}
      </T>
    </View>
  );
}

export function useToast(): [string | null, (t: string) => void] {
  const [text, setText] = useState<string | null>(null);
  useEffect(() => {
    if (!text) return;
    const t = setTimeout(() => setText(null), 2200);
    return () => clearTimeout(t);
  }, [text]);
  return [text, setText];
}

const s = StyleSheet.create({
  otp: { marginTop: space(2), height: 60, borderRadius: radius.input, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.bg, textAlign: 'center', letterSpacing: 10, fontSize: 24, fontFamily: font.semibold, color: colors.text },
  backdrop: { flex: 1, backgroundColor: 'rgba(26,18,32,0.45)' },
  sheet: { width: '100%', maxWidth: 640, alignSelf: 'center', backgroundColor: colors.white, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: space(3), paddingBottom: space(5) },
  grabber: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border, marginBottom: space(2), marginTop: -8 },
  input: {
    height: 52,
    borderRadius: radius.input,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.bg,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: space(2),
  },
  inputText: { flex: 1, fontFamily: font.medium, fontSize: size.md, color: colors.text },
  item: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, paddingHorizontal: space(2) },
  itemIcon: { width: 36, height: 36, borderRadius: 10, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  badge: { minWidth: 20, height: 20, borderRadius: 10, backgroundColor: colors.danger, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5, marginRight: 6 },
  segment: { flexDirection: 'row', backgroundColor: colors.white, borderRadius: 999, padding: 4, borderWidth: 1, borderColor: colors.border },
  segItem: { flex: 1, height: 38, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  segActive: { backgroundColor: colors.primary },
  round: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.white, borderWidth: 1, borderColor: '#ECE6F0', alignItems: 'center', justifyContent: 'center', shadowColor: '#3B1046', shadowOpacity: 0.08, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 2 },
  toast: { position: 'absolute', bottom: 110, alignSelf: 'center', backgroundColor: colors.text, paddingHorizontal: 18, paddingVertical: 12, borderRadius: 999 },
});
