import { Ionicons } from '@expo/vector-icons';
import React, { useRef, useState } from 'react';
import { Image, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ADMIN_URL, User, api } from '../api';
import { Rise } from '../motion';
import { useSession } from '../store';
import { c, f, sp } from '../theme';
import { Button, Glass, Input, T } from '../ui';

/** Kirish: istalgan raqam → SMS kod → ichkariga. Yangi raqam bo'lsa ilova ichida ariza ochiladi. */
export function LoginScreen() {
  const { signIn } = useSession();
  const [step, setStep] = useState<'phone' | 'code' | 'password'>('phone');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('+998 ');
  const [code, setCode] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const codeRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const phoneOk = phone.replace(/\D/g, '').length === 12;

  // Administrator raqami bo'lsa parol so'raladi, aks holda SMS kod yuboriladi
  const request = async () => {
    setBusy(true);
    setErr(null);
    try {
      const chk = await api<{ method: 'password' | 'otp' }>('/auth/check', { method: 'POST', body: { phone } });
      if (chk.method === 'password') { setPassword(''); setStep('password'); return; }
      await api('/auth/otp/request', { method: 'POST', body: { phone, app: 'partner' } });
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

  const adminLogin = async () => {
    setBusy(true);
    setErr(null);
    try {
      const r = await api<{ token: string }>('/auth/login', { method: 'POST', body: { phone, password } });
      const url = `${ADMIN_URL}#t=${encodeURIComponent(r.token)}`;
      if (Platform.OS === 'web' && typeof window !== 'undefined') window.location.href = url;
      else Linking.openURL(url);
    } catch (e) {
      setErr((e as Error).message);
      setPassword('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1 }}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ flexGrow: 1, padding: sp(3), paddingBottom: sp(5), justifyContent: 'space-between' }} keyboardShouldPersistTaps="handled">
          <Rise style={{ alignItems: 'center', marginTop: sp(6) }}>
            <Image source={require('../../assets/icon.png')} style={{ width: 84, height: 84, borderRadius: 24, borderWidth: 1, borderColor: c.line }} accessibilityLabel="JoySpace" />
            <T v="kicker" style={{ marginTop: sp(2.5) }}>JoySpace Hamkor</T>
            <T v="hero" style={{ textAlign: 'center', marginTop: 8 }}>{'Joyingizni\nboshqaring'}</T>
            <T v="small" style={{ textAlign: 'center', marginTop: 10, maxWidth: 320 }}>Coworking, ofis, kutubxona, choyxona va sport joylari uchun: bronlar, QR kirish, jadval va daromad.</T>
          </Rise>

          <Rise delay={120} style={{ marginTop: sp(4) }}>
            <Glass>
              {step === 'phone' ? (
                <>
                  <Input label="Telefon raqamingiz" value={phone} onChangeText={setPhone} keyboardType="phone-pad" autoComplete="tel" onSubmitEditing={() => phoneOk && request()} />
                  <Button title="Davom etish" icon="arrow-forward" loading={busy} disabled={!phoneOk} onPress={request} />
                </>
              ) : step === 'password' ? (
                <>
                  <Pressable onPress={() => { setStep('phone'); setErr(null); }} accessibilityRole="button" accessibilityLabel="Orqaga" hitSlop={10} style={{ flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 2, paddingVertical: 6, paddingRight: 10, marginBottom: 8, marginLeft: -4 }}>
                    <Ionicons name="chevron-back" size={20} color={c.text} />
                    <Text style={{ fontFamily: f.s, fontSize: 14, color: c.text }}>Orqaga</Text>
                  </Pressable>
                  <Input label={`${phone} · parol`} value={password} onChangeText={setPassword} secureTextEntry autoComplete="current-password" autoFocus onSubmitEditing={() => password && adminLogin()} />
                  <Button title="Kirish" icon="lock-open-outline" loading={busy} disabled={!password} onPress={adminLogin} />
                </>
              ) : (
                <>
                  <Pressable onPress={() => { setStep('phone'); setCode(''); setErr(null); }} accessibilityRole="button" accessibilityLabel="Orqaga" hitSlop={10} style={{ flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 2, paddingVertical: 6, paddingRight: 10, marginBottom: 8, marginLeft: -4 }}>
                    <Ionicons name="chevron-back" size={20} color={c.text} />
                    <Text style={{ fontFamily: f.s, fontSize: 14, color: c.text }}>Orqaga</Text>
                  </Pressable>
                  <T v="small" style={{ marginBottom: 12 }}>{phone} raqamiga SMS kod yuborildi</T>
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
