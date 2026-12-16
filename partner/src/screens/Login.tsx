import { Ionicons } from '@expo/vector-icons';
import React, { useRef, useState } from 'react';
import { Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { User, api } from '../api';
import { Rise } from '../motion';
import { useSession } from '../store';
import { c, f, sp } from '../theme';
import { Button, Glass, Input, T } from '../ui';

/** Kirish: istalgan raqam → SMS kod → ichkariga. Yangi raqam bo'lsa ilova ichida ariza ochiladi. */
export function LoginScreen() {
  const { signIn } = useSession();
  const [step, setStep] = useState<'phone' | 'code'>('phone');
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [phone, setPhone] = useState('+998 ');
  const [code, setCode] = useState('');
  const [demo, setDemo] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const codeRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const phoneOk = phone.replace(/\D/g, '').length === 12;

  const request = async () => {
    setBusy(true);
    setErr(null);
    try {
      const r = await api<{ demo?: boolean }>('/auth/otp/request', { method: 'POST', body: { phone, app: 'partner' } });
      setDemo(!!r.demo);
      setStep('code');
      setTimeout(() => codeRef.current?.focus(), 300);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const verify = async (v: string) => {
    setBusy(true);
    setErr(null);
    try {
      const r = await api<{ token: string; user: User }>('/auth/otp/verify', { method: 'POST', body: { phone, app: 'partner', code: v } });
      await signIn(r.token, r.user);
    } catch (e) {
      setErr((e as Error).message);
      setCode('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1 }}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ flexGrow: 1, padding: sp(3), paddingBottom: sp(5), justifyContent: 'space-between' }} keyboardShouldPersistTaps="handled">
          <Rise style={{ alignItems: 'center', marginTop: sp(6) }}>
            <Image source={require('../../assets/icon.png')} style={{ width: 84, height: 84, borderRadius: 24, borderWidth: 1, borderColor: c.line }} accessibilityLabel="Joyla" />
            <T v="kicker" style={{ marginTop: sp(2.5) }}>Joyla Hamkor</T>
            <T v="hero" style={{ textAlign: 'center', marginTop: 8 }}>{'Joyingizni\nboshqaring'}</T>
            <T v="small" style={{ textAlign: 'center', marginTop: 10, maxWidth: 320 }}>Coworking, kutubxona yoki kafe egalari uchun: bronlar, QR orqali kirish, jadval va daromad.</T>
          </Rise>

          <Rise delay={120} style={{ marginTop: sp(4) }}>
            <View style={{ flexDirection: 'row', backgroundColor: c.card, borderRadius: 12, padding: 4, marginBottom: 12 }}>
              {([['login', 'Kirish'], ['signup', "Ro'yxatdan o'tish"]] as const).map(([m, l]) => (
                <Pressable key={m} accessibilityRole="tab" accessibilityState={{ selected: mode === m }} onPress={() => { setMode(m); setStep('phone'); setErr(null); }}
                  style={{ flex: 1, height: 40, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: mode === m ? c.white : 'transparent', borderWidth: mode === m ? 1 : 0, borderColor: c.line }}>
                  <Text style={{ fontFamily: mode === m ? f.s : f.m, fontSize: 14, color: mode === m ? c.text : c.muted }}>{l}</Text>
                </Pressable>
              ))}
            </View>
            <Glass>
              {step === 'phone' ? (
                <>
                  <Input label="Telefon raqamingiz" value={phone} onChangeText={setPhone} keyboardType="phone-pad" autoComplete="tel" onSubmitEditing={() => phoneOk && request()} />
                  <Button title={mode === 'login' ? 'SMS kod olish' : 'Ro\'yxatdan o\'tish'} icon="arrow-forward" loading={busy} disabled={!phoneOk} onPress={request} />
                </>
              ) : (
                <>
                  <Pressable onPress={() => { setStep('phone'); setCode(''); setErr(null); }} accessibilityRole="button" accessibilityLabel="Orqaga" hitSlop={10} style={{ flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 2, paddingVertical: 6, paddingRight: 10, marginBottom: 8, marginLeft: -4 }}>
                    <Ionicons name="chevron-back" size={20} color={c.text} />
                    <Text style={{ fontFamily: f.s, fontSize: 14, color: c.text }}>Orqaga</Text>
                  </Pressable>
                  <T v="small" style={{ marginBottom: 12 }}>{phone} raqamiga SMS kod yuborildi{demo ? ' · demo rejim: 1234' : ''}</T>
                  <TextInput
                    ref={codeRef}
                    value={code}
                    onChangeText={(v) => {
                      const d = v.replace(/\D/g, '').slice(0, 4);
                      setCode(d);
                      if (d.length === 4) verify(d);
                    }}
                    keyboardType="number-pad"
                    maxLength={4}
                    autoComplete="sms-otp"
                    textContentType="oneTimeCode"
                    accessibilityLabel="SMS kod"
                    editable={!busy}
                    style={{ height: 70, borderRadius: 18, borderWidth: 1, borderColor: c.orchid + '66', backgroundColor: c.card, textAlign: 'center', fontFamily: f.b, fontSize: 34, letterSpacing: 18, color: c.text, ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : {}) }}
                  />
                </>
              )}
              {err && <T v="small" style={{ color: c.bad, marginTop: 12 }}>{err}</T>}
            </Glass>
          </Rise>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
