import { Ionicons } from '@expo/vector-icons';
import React, { useRef, useState } from 'react';
import { Image, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ADMIN_URL, User, api } from '../api';
import { Rise } from '../motion';
import { useSession } from '../store';
import { c, f, sp } from '../theme';
import { Button, Glass, Input, T } from '../ui';

let tempPassword = '';

export function LoginScreen() {
  const { signIn } = useSession();
  const [step, setStep] = useState<'phone' | 'code' | 'password' | 'reset'>('phone');
  const [role, setRole] = useState<'admin' | 'partner'>('partner');
  const [next, setNext] = useState('');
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
      const chk = await api<{ method: 'password' | 'otp'; role?: 'admin' | 'partner' }>('/auth/check', { method: 'POST', body: { phone, app: 'partner' } });
      if (chk.method === 'password') { setRole(chk.role ?? 'admin'); setPassword(''); setStep('password'); return; }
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

  const forgot = async () => {
    setBusy(true);
    setErr(null);
    try {
      await api('/auth/otp/request', { method: 'POST', body: { phone, app: 'partner' } });
      setCode('');
      setNext('');
      setStep('reset');
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const reset = async () => {
    setBusy(true);
    setErr(null);
    try {
      const r = await api<{ token: string; user: User }>('/auth/password/reset', { method: 'POST', body: { phone, code, next } });
      await signIn(r.token, r.user);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const adminLogin = async () => {
    setBusy(true);
    setErr(null);
    try {
      if (role === 'partner') {
        const p = await api<{ token: string; user: User }>('/auth/login', { method: 'POST', body: { phone, password, app: 'partner' } });
        tempPassword = password;
        await signIn(p.token, p.user);
        return;
      }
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
                  {role === 'partner' && (
                    <Pressable onPress={forgot} disabled={busy} accessibilityRole="button" hitSlop={8} style={{ alignSelf: 'center', marginTop: 14, padding: 4 }}>
                      <Text style={{ fontFamily: f.s, fontSize: 14, color: c.plum }}>Parolni unutdim</Text>
                    </Pressable>
                  )}
                </>
              ) : step === 'reset' ? (
                <>
                  <Pressable onPress={() => { setStep('password'); setErr(null); }} accessibilityRole="button" accessibilityLabel="Orqaga" hitSlop={10} style={{ flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 2, paddingVertical: 6, paddingRight: 10, marginBottom: 8, marginLeft: -4 }}>
                    <Ionicons name="chevron-back" size={20} color={c.text} />
                    <Text style={{ fontFamily: f.s, fontSize: 14, color: c.text }}>Orqaga</Text>
                  </Pressable>
                  <Input label={`${phone} · SMS kod`} value={code} onChangeText={(v) => setCode(v.replace(/\D/g, '').slice(0, 4))} keyboardType="number-pad" autoComplete="sms-otp" autoFocus />
                  <Input label="Yangi parol" value={next} onChangeText={setNext} secureTextEntry autoComplete="new-password" onSubmitEditing={() => code.length === 4 && next.length >= 6 && reset()} />
                  <Button title="Saqlash va kirish" icon="checkmark" loading={busy} disabled={code.length !== 4 || next.length < 6} onPress={reset} />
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

/** Admin bergan vaqtinchalik parol bilan birinchi kirishda o'z parolini qo'yadi */
export function SetPasswordScreen({ current }: { current?: string }) {
  const { refresh, signOut, user } = useSession();
  const hasOld = user?.hasPassword !== false;
  const [cur, setCur] = useState(current ?? tempPassword);
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const ok = (!hasOld || cur) && next.length >= 6 && next === again;
  const save = async () => {
    setBusy(true);
    setErr(null);
    try {
      await api('/auth/password', { method: 'POST', body: { current: hasOld ? cur : undefined, next } });
      await refresh();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <SafeAreaView style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ flexGrow: 1, padding: sp(3), justifyContent: 'center', width: '100%', maxWidth: 480, alignSelf: 'center' }} keyboardShouldPersistTaps="handled">
        <T v="hero" style={{ marginBottom: sp(2.5) }}>{hasOld ? 'Yangi parol' : 'Parol qo\'ying'}</T>
        <Glass>
          {hasOld && <Input label="Vaqtinchalik parol" value={cur} onChangeText={setCur} secureTextEntry autoComplete="current-password" />}
          <Input label="Yangi parol (kamida 6 belgi)" value={next} onChangeText={setNext} secureTextEntry autoComplete="new-password" />
          <Input label="Yangi parolni takrorlang" value={again} onChangeText={setAgain} secureTextEntry autoComplete="new-password" onSubmitEditing={() => ok && save()} />
          {!!again && next !== again && <T v="small" style={{ color: c.bad, marginBottom: 10 }}>Parollar mos emas</T>}
          <Button title="Saqlash" icon="checkmark" loading={busy} disabled={!ok} onPress={save} />
          {err && <T v="small" style={{ color: c.bad, marginTop: 12 }}>{err}</T>}
        </Glass>
        <Pressable onPress={signOut} accessibilityRole="button" style={{ alignSelf: 'center', marginTop: 18, padding: 6 }}>
          <Text style={{ fontFamily: f.s, fontSize: 14, color: c.muted }}>Chiqish</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}
