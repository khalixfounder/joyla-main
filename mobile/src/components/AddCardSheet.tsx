import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Platform, StyleSheet, TextInput, View } from 'react-native';
import { SavedCard } from '../data/types';
import { useApp } from '../store/AppStore';
import { colors, font, radius, space } from '../theme';
import { Sheet } from './more';
import { Button, Row, T } from './ui';

/** Karta turi raqam boshidan aniqlanadi: 8600 — Uzcard, 9860 — Humo, 4 — Visa */
export function cardBrand(num: string): SavedCard['brand'] | null {
  if (num.startsWith('8600') || num.startsWith('5614')) return 'Uzcard';
  if (num.startsWith('9860')) return 'Humo';
  if (num.startsWith('4')) return 'Visa';
  return null;
}

const groups = (d: string) => d.replace(/(\d{4})(?=\d)/g, '$1 ');
const brandGrad: Record<SavedCard['brand'], [string, string]> = {
  Uzcard: ['#2B0059', '#7C2086'],
  Humo: ['#0F3B2E', '#1E9E5A'],
  Visa: ['#14213D', '#3A5BA0'],
};

type Step = 'form' | 'sms' | 'done';

/**
 * Karta ulash: raqam + muddat → bank SMS kodi → token saqlanadi.
 * Ilovada faqat niqoblangan raqam va provayder tokeni qoladi (PCI DSS: to'liq raqam saqlanmaydi).
 */
export function AddCardSheet({ visible, onClose, onSaved }: { visible: boolean; onClose: () => void; onSaved?: (c: SavedCard) => void }) {
  const { saveCard, user } = useApp();
  const [num, setNum] = useState('');
  const [exp, setExp] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<Step>('form');
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const flip = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      setNum('');
      setExp('');
      setCode('');
      setErr(null);
      setStep('form');
    }
  }, [visible]);

  const brand = cardBrand(num);
  const mm = Number(exp.slice(0, 2));
  const expOk = exp.length === 4 && mm >= 1 && mm <= 12 && Number(exp.slice(2)) >= 26;
  const formOk = num.length === 16 && !!brand && expOk;
  const grad = brandGrad[brand ?? 'Uzcard'];
  const phone = user?.phone ? `+998 •• ••• ${String(user.phone).slice(-4, -2)} ${String(user.phone).slice(-2)}` : 'karta egasining raqami';

  const pulse = () => {
    flip.setValue(0);
    Animated.spring(flip, { toValue: 1, useNativeDriver: Platform.OS !== 'web', friction: 6 }).start();
  };

  const sendSms = async () => {
    if (!formOk) return setErr(!brand ? 'Faqat Uzcard, Humo yoki Visa kartalari' : !expOk ? 'Amal qilish muddati noto\'g\'ri' : 'Karta raqami 16 ta raqam');
    setErr(null);
    setLoading(true);
    await new Promise((r) => setTimeout(r, 700)); // bankka so'rov (demo)
    setLoading(false);
    setStep('sms');
  };
  const verify = async () => {
    if (code === '000000') return setErr('Bank kodni rad etdi. Qaytadan urinib ko\'ring.');
    setErr(null);
    setLoading(true);
    await new Promise((r) => setTimeout(r, 700));
    const c: SavedCard = { id: Math.random().toString(36).slice(2), mask: `${num.slice(0, 4)} •••• ${num.slice(-4)}`, brand: brand ?? 'Uzcard', exp: `${exp.slice(0, 2)}/${exp.slice(2)}` };
    saveCard(c);
    setLoading(false);
    setStep('done');
    pulse();
    onSaved?.(c);
  };

  const shown = groups((num + '•'.repeat(16 - num.length)).slice(0, 16));
  const scale = flip.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 1.04, 1] });

  return (
    <Sheet visible={visible} onClose={onClose} title={step === 'sms' ? 'SMS tasdiqlash' : 'Karta ulash'}>
      <Animated.View style={{ transform: [{ scale }] }}>
        <LinearGradient colors={grad} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.card}>
          <View style={s.blob} />
          <Row style={{ justifyContent: 'space-between' }}>
            <T style={s.cardLabel}>Joyla · to'lov kartasi</T>
            <T style={s.brand}>{brand ?? 'KARTA'}</T>
          </Row>
          <View style={s.chip} />
          <T style={s.num}>{shown}</T>
          <Row style={{ justifyContent: 'space-between' }}>
            <View>
              <T style={s.cardLabel}>Egasi</T>
              <T style={s.cardVal}>{(user?.name || 'MIJOZ').toUpperCase()}</T>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <T style={s.cardLabel}>Muddati</T>
              <T style={s.cardVal}>{exp ? `${exp.slice(0, 2)}${exp.length > 2 ? '/' + exp.slice(2) : ''}` : 'MM/YY'}</T>
            </View>
          </Row>
          {step === 'done' && (
            <View style={s.doneBadge}>
              <Ionicons name="checkmark-circle" size={16} color={colors.white} />
              <T style={{ color: colors.white, fontFamily: font.semibold, fontSize: 12 }}>Ulandi</T>
            </View>
          )}
        </LinearGradient>
      </Animated.View>

      {step === 'form' && (
        <>
          <T v="caption" style={{ marginTop: space(2), marginBottom: 6 }}>
            Karta raqami
          </T>
          <View style={s.field}>
            <Ionicons name="card-outline" size={18} color={colors.textMuted} />
            <TextInput
              value={groups(num)}
              onChangeText={(t) => setNum(t.replace(/\D/g, '').slice(0, 16))}
              keyboardType="number-pad"
              placeholder="0000 0000 0000 0000"
              placeholderTextColor={colors.busy}
              style={s.fieldText}
              autoFocus
            />
            {brand && <T v="smallStrong" style={{ color: colors.primary }}>{brand}</T>}
          </View>
          <T v="caption" style={{ marginTop: space(1.5), marginBottom: 6 }}>
            Amal qilish muddati
          </T>
          <View style={[s.field, { width: 150 }]}>
            <Ionicons name="calendar-outline" size={18} color={colors.textMuted} />
            <TextInput
              value={exp.length > 2 ? `${exp.slice(0, 2)}/${exp.slice(2)}` : exp}
              onChangeText={(t) => setExp(t.replace(/\D/g, '').slice(0, 4))}
              keyboardType="number-pad"
              placeholder="MM/YY"
              placeholderTextColor={colors.busy}
              style={s.fieldText}
            />
          </View>
          {err && <T v="small" style={{ color: colors.danger, marginTop: 8 }}>{err}</T>}
          <Row style={{ marginTop: space(1.5), alignItems: 'flex-start' }}>
            <Ionicons name="shield-checkmark-outline" size={16} color={colors.free} />
            <T v="caption" style={{ flex: 1 }}>
              Karta raqami Joyla'da saqlanmaydi — bank token beradi. CVV so'ralmaydi (Uzcard/Humo).
            </T>
          </Row>
          <Button title="SMS kod olish" onPress={sendSms} loading={loading} disabled={!formOk} style={{ marginTop: space(2) }} />
        </>
      )}

      {step === 'sms' && (
        <>
          <T v="small" style={{ marginTop: space(2) }}>
            Bank {phone} raqamiga 6 xonali kod yubordi. Demo: istalgan 6 raqam.
          </T>
          <TextInput
            value={code}
            onChangeText={(t) => setCode(t.replace(/\D/g, '').slice(0, 6))}
            keyboardType="number-pad"
            placeholder="••••••"
            placeholderTextColor={colors.busy}
            style={s.otp}
            autoFocus
          />
          {err && <T v="small" style={{ color: colors.danger, marginTop: 8 }}>{err}</T>}
          <Button title="Kartani ulash" onPress={verify} loading={loading} disabled={code.length !== 6} style={{ marginTop: space(2) }} />
        </>
      )}

      {step === 'done' && (
        <>
          <T v="h2" style={{ marginTop: space(2) }}>Karta ulandi</T>
          <T v="small" style={{ marginTop: 4 }}>
            Endi abonement va pullik bronlarni bir tegishda to'laysiz.
          </T>
          <Button title="Tayyor" onPress={onClose} style={{ marginTop: space(2) }} />
        </>
      )}
    </Sheet>
  );
}

const s = StyleSheet.create({
  card: { borderRadius: 18, padding: space(2.5), height: 190, justifyContent: 'space-between', overflow: 'hidden' },
  blob: { position: 'absolute', width: 220, height: 220, borderRadius: 110, backgroundColor: 'rgba(255,255,255,0.08)', right: -60, top: -80 },
  chip: { width: 38, height: 28, borderRadius: 6, backgroundColor: '#E9C77B', opacity: 0.9 },
  cardLabel: { color: 'rgba(255,255,255,0.7)', fontSize: 11, fontFamily: font.medium },
  cardVal: { color: colors.white, fontSize: 14, fontFamily: font.semibold, letterSpacing: 1 },
  brand: { color: colors.white, fontSize: 16, fontFamily: font.bold, letterSpacing: 1 },
  num: { color: colors.white, fontSize: 21, fontFamily: font.semibold, letterSpacing: 2 },
  doneBadge: { position: 'absolute', right: 14, bottom: 58, flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.free, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  field: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1.5, borderColor: colors.border, borderRadius: radius.input, paddingHorizontal: 14, height: 52, backgroundColor: colors.white },
  fieldText: { flex: 1, fontSize: 17, fontFamily: font.semibold, color: colors.text, letterSpacing: 1, ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null) },
  otp: { marginTop: space(2), height: 56, borderRadius: radius.input, borderWidth: 1.5, borderColor: colors.primary, textAlign: 'center', fontSize: 26, letterSpacing: 10, fontFamily: font.bold, color: colors.text, ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null) },
});
