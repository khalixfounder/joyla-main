import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, IconName, Row, T } from '../components/ui';
import { ADMIN_URL, PARTNER_URL, api } from '../api';
import { useApp } from '../store/AppStore';
import { colors, font, radius, size, space } from '../theme';

const fmtBirth = (d: string) => [d.slice(0, 2), d.slice(2, 4), d.slice(4, 8)].filter(Boolean).join('.');
const DISTRICTS = ['Chilonzor', 'Yunusobod', "Mirzo-Ulug'bek", 'Mirobod', 'Shayxontohur', 'Yakkasaroy', 'Olmazor', 'Sergeli', 'Uchtepa', 'Yashnobod'];

export function AuthScreen() {
  const { requestOtp, verifyOtp, completeProfile, setNeed, becomePartner, logout, checkPhone, adminLogin, passwordLogin, partnerLogin, resetPassword, setPassword: savePassword } = useApp();
  // Raqam kimga tegishli: mijoz shu ilovada qoladi, admin va hamkor o'z kabinetiga o'tadi
  const [who, setWho] = useState<'client' | 'admin' | 'partner'>('client');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [tempPw, setTempPw] = useState<string | undefined>(undefined);
  const [resetting, setResetting] = useState(false);
  const [password, setPassword] = useState('');
  const [birth, setBirth] = useState('');
  const [gender, setGender] = useState<'m' | 'f' | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [step, setStep] = useState<'intro' | 'phone' | 'password' | 'code' | 'role' | 'profile' | 'partner' | 'partnerDone' | 'newpass'>('intro');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [first, setFirst] = useState('');
  const [last, setLast] = useState('');
  // Hamkor arizasi
  const [company, setCompany] = useState('');
  const [venueName, setVenueName] = useState('');
  const [kind, setKind] = useState('coworking');
  const [district, setDistrict] = useState('');
  const [address, setAddress] = useState('');
  const [loading, setLoading] = useState(false);
  // Ro'yxatdan o'tishda rol SMSdan oldin tanlanadi
  const [chosen, setChosen] = useState<'client' | 'partner' | null>(null);
  const [verified, setVerified] = useState(false);

  const digits = phone.replace(/\D/g, '');
  const fmtPhone = (d: string) => {
    const p = [d.slice(0, 2), d.slice(2, 5), d.slice(5, 7), d.slice(7, 9)].filter(Boolean);
    return p.join(' ');
  };

  /** Token bilan boshqa kabinetga o'tish (admin paneli yoki hamkor kabineti) */
  const openCabinet = (base: string, token: string) => {
    const url = `${base}#t=${encodeURIComponent(token)}`;
    if (Platform.OS === 'web' && typeof window !== 'undefined') window.location.href = url;
    else Linking.openURL(url);
  };
  // Avval raqam tekshiriladi: parolli raqamga parol maydoni, aks holda SMS kod
  const onPhone = async () => {
    setLoading(true);
    setErr(null);
    const r = await checkPhone(digits);
    setLoading(false);
    if (!r.ok) return setErr(r.error);
    setResetting(false);
    const w = r.value === 'admin' ? 'admin' : r.value === 'partner' || r.value === 'partnerOtp' ? 'partner' : 'client';
    setWho(w);
    if (r.value === 'otp' || r.value === 'partnerOtp') sendCode(w === 'partner' ? 'partner' : 'client');
    else { setPassword(''); setStep('password'); }
  };
  const loginAdmin = async () => {
    setLoading(true);
    setErr(null);
    if (who === 'partner') {
      const p = await partnerLogin(digits, { password });
      setLoading(false);
      if (!p.ok) { setPassword(''); return setErr(p.error); }
      return openCabinet(PARTNER_URL, p.value);
    }
    if (who === 'client') {
      const p = await passwordLogin(digits, password);
      setLoading(false);
      if (!p.ok) { setPassword(''); return setErr(p.error); }
      if (p.value.mustChangePassword) { setTempPw(password); setNext(''); setAgain(''); return setStep('newpass'); }
      return setNeed('solo');
    }
    const r = await adminLogin(digits, password);
    setLoading(false);
    if (!r.ok) { setPassword(''); return setErr(r.error); }
    openCabinet(ADMIN_URL, r.value);
  };
  const sendCode = async (app: 'client' | 'partner' = who === 'partner' ? 'partner' : 'client') => {
    setLoading(true);
    setErr(null);
    const r = await requestOtp(digits, app);
    setLoading(false);
    if (!r.ok) return setErr(r.error);
    setStep('code');
  };
  const forgot = async () => {
    setResetting(true);
    setCode('');
    setNext('');
    await sendCode();
  };
  const finishPassword = async () => {
    setLoading(true);
    setErr(null);
    if (resetting && who === 'partner') {
      const p = await partnerLogin(digits, { code, next });
      setLoading(false);
      if (!p.ok) return setErr(p.error);
      return openCabinet(PARTNER_URL, p.value);
    }
    const r = resetting ? await resetPassword(digits, code, next) : await savePassword(next, tempPw);
    setLoading(false);
    if (!r.ok) return setErr(r.error);
    setResetting(false);
    setNeed('solo');
  };
  const checkCode = async () => {
    if (resetting) { setNext(''); setAgain(''); setTempPw(undefined); return setStep('newpass'); }
    setLoading(true);
    setErr(null);
    if (who === 'partner') {
      // Parol qo'yilmagan eski hamkor: SMS bilan kiradi, hamkor kabinetida darhol parol qo'yadi
      const p = await partnerLogin(digits, { code });
      setLoading(false);
      if (!p.ok) { setCode(''); return setErr(p.error); }
      return openCabinet(PARTNER_URL, p.value);
    }
    const r = await verifyOtp(digits, code);
    setLoading(false);
    if (!r.ok) {
      setCode('');
      return setErr(r.error);
    }
    setVerified(true);
    setNext('');
    setAgain('');
    if (r.value.isNew) setStep(chosen ? (chosen === 'client' ? 'profile' : 'partner') : 'role');
    else if (!r.value.hasPassword) { setTempPw(undefined); setNext(''); setAgain(''); setStep('newpass'); }
    else setNeed('solo');
  };
  const saveProfile = async () => {
    setLoading(true);
    setErr(null);
    const r = await completeProfile({ firstName: first.trim(), lastName: last.trim(), birthDate: birthIso!, gender: gender! });
    setLoading(false);
    if (!r.ok) return setErr(r.error);
    setTempPw(undefined);
    setNext('');
    setAgain('');
    setStep('newpass');
  };
  const sendApplication = async () => {
    setLoading(true);
    setErr(null);
    const r = await becomePartner({ name: `${first.trim()} ${last.trim()}`, company: company.trim(), venueName: venueName.trim(), kind, district, address: address.trim(), password: next });
    setLoading(false);
    if (!r.ok) return setErr(r.error);
    setStep('partnerDone');
  };
  const goBack = () => {
    setErr(null);
    if (step === 'phone') setStep('intro');
    else if (step === 'password') setStep('phone');
    else if (step === 'newpass' && resetting) { setCode(''); setStep('code'); }
    else if (step === 'code') { setCode(''); setStep('phone'); }
    else if (step === 'profile' || step === 'partner') setStep('role');
    else if (step === 'role') {
      if (verified) { logout(); setVerified(false); }
      setChosen(null);
      setStep('intro');
    }
  };
  const canBack = step !== 'intro' && step !== 'partnerDone';
  const nameOk = first.trim().length >= 2 && last.trim().length >= 2;
  const bd = birth.replace(/\D/g, '');
  const birthIso = (() => {
    if (bd.length !== 8) return null;
    const iso = `${bd.slice(4)}-${bd.slice(2, 4)}-${bd.slice(0, 2)}`;
    const d = new Date(`${iso}T00:00:00Z`);
    const age = (Date.now() - +d) / (365.25 * 864e5);
    return !isNaN(+d) && d.toISOString().slice(0, 10) === iso && age >= 10 && age <= 100 ? iso : null;
  })();
  const profileOk = nameOk && !!birthIso && !!gender;
  // Ariza yuborilmasa nima yetishmayotgani ko'rsatiladi (tugma sababsiz o'chiq turmasin)
  const partnerMissing = [
    !nameOk && 'ism va familiya',
    company.trim().length < 2 && 'kompaniya nomi',
    venueName.trim().length < 2 && 'joy nomi',
    !district && 'tuman',
    address.trim().length < 5 && 'manzil (kamida 5 belgi)',
    next.length < 6 ? 'parol (kamida 6 belgi)' : next !== again && 'parolni bir xil takrorlang',
  ].filter(Boolean) as string[];
  const partnerOk = partnerMissing.length === 0;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.white }}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        {/* Kichik ekran va ochiq klaviaturada ham hech narsa kesilmaydi: kontent aylantiriladi */}
        <ScrollView contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled" bounces={false} showsVerticalScrollIndicator={false}>
        <View style={s.hero}>
          <Row gap={10}>
            <Image source={require('../../assets/icon.png')} style={s.logo} accessibilityLabel="JoySpace" />
            <T style={{ color: colors.text, fontFamily: font.bold, fontSize: 26 }}>JoySpace</T>
          </Row>
          <T style={{ color: colors.text, fontFamily: font.bold, fontSize: 30, marginTop: space(4), lineHeight: 36, letterSpacing: -0.6 }}>
            Ish joyi uchun bitta ilova
          </T>
        </View>

        <View style={s.sheet}>
          {canBack && (
            <Pressable onPress={goBack} accessibilityRole="button" accessibilityLabel="Orqaga" hitSlop={10} style={s.back}>
              <Ionicons name="chevron-back" size={20} color={colors.text} />
              <T v="smallStrong" style={{ color: colors.text }}>Orqaga</T>
            </Pressable>
          )}
          {step === 'intro' && (
            <>
              <T v="h1">Qanday ishlaydi</T>
              <View style={{ gap: space(2), marginTop: space(2) }}>
                {[
                  ['diamond-outline', 'JoySpace obunasini oling', '1, 3, 6 yoki 12 oyga, bir marta to\'lov. Hamkor joylarda 50% gacha chegirma.'],
                  ['map-outline', 'Joy tanlang', 'Coworking, ofis, kutubxona, choyxona, sport — bo\'sh joy real vaqtda.'],
                  ['qr-code-outline', 'QR bilan kiring', 'Qabulxonada QR kodni ko\'rsating. Shartnoma, depozit yo\'q.'],
                ].map(([icon, title, text], i) => (
                  <Row key={title} style={{ alignItems: 'flex-start' }} gap={12}>
                    <View style={s.stepIcon}>
                      <Ionicons name={icon as any} size={20} color={colors.primary} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <T v="bodyStrong">
                        {i + 1}. {title}
                      </T>
                      <T v="small">{text}</T>
                    </View>
                  </Row>
                ))}
              </View>
              <Button title="Telefon raqam bilan kirish" icon="call-outline" onPress={() => { setChosen(null); setStep('phone'); }} style={{ marginTop: space(3) }} />
            </>
          )}

          {step === 'phone' && (
            <>
              <T v="h1">Telefon raqamingiz</T>
              <T v="small" style={{ marginTop: 4 }}>
                Kirish yoki ro'yxatdan o'tish uchun
              </T>
              <View style={s.inputRow}>
                <T v="bodyStrong" style={{ marginRight: 8 }}>
                  +998
                </T>
                <TextInput
                  value={fmtPhone(digits)}
                  onChangeText={(t) => setPhone(t.replace(/\D/g, '').slice(0, 9))}
                  keyboardType="phone-pad"
                  style={[s.input, Platform.OS === 'web' && ({ outlineStyle: 'none' } as object)]}
                  autoFocus
                />
              </View>
              <Button title="Davom etish" onPress={onPhone} disabled={digits.length !== 9} loading={loading} style={{ marginTop: space(2) }} />
              <T v="caption" style={{ marginTop: space(2), textAlign: 'center' }}>
                Davom etish orqali ommaviy oferta va maxfiylik siyosatiga rozilik bildirasiz
              </T>
            </>
          )}

          {step === 'password' && (
            <>
              <T v="h1">Parol</T>
              <T v="small" style={{ marginTop: 4 }}>+998 {fmtPhone(digits)}{who === 'admin' ? ' · administrator' : who === 'partner' ? ' · hamkor' : ''}</T>
              <View style={s.inputRow}>
                <Ionicons name="lock-closed-outline" size={20} color={colors.textMuted} style={{ marginRight: 8 }} />
                <TextInput
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry
                  autoComplete="current-password"
                  onSubmitEditing={() => password && loginAdmin()}
                  style={[s.input, Platform.OS === 'web' && ({ outlineStyle: 'none' } as object)]}
                  autoFocus
                />
              </View>
              <Button title="Kirish" onPress={loginAdmin} disabled={!password} loading={loading} style={{ marginTop: space(2) }} />
              {who !== 'admin' && <Button title="Parolni unutdim" kind="ghost" onPress={forgot} disabled={loading} />}
            </>
          )}

          {step === 'newpass' && (
            <>
              <T v="h1">{resetting ? 'Yangi parol' : 'Parol qo\'ying'}</T>
              <T v="small" style={{ marginTop: 4 }}>+998 {fmtPhone(digits)}</T>
              {[[next, setNext, 'Yangi parol (kamida 6 belgi)'], [again, setAgain, 'Parolni takrorlang']].map(([v, set, ph], i) => (
                <View key={i} style={s.inputRow}>
                  <Ionicons name="lock-closed-outline" size={20} color={colors.textMuted} style={{ marginRight: 8 }} />
                  <TextInput
                    value={v as string}
                    onChangeText={set as (t: string) => void}
                    placeholder={ph as string}
                    placeholderTextColor={colors.textMuted}
                    secureTextEntry
                    autoComplete="new-password"
                    autoFocus={i === 0}
                    onSubmitEditing={() => next.length >= 6 && next === again && finishPassword()}
                    style={[s.input, Platform.OS === 'web' && ({ outlineStyle: 'none' } as object)]}
                  />
                </View>
              ))}
              {!!again && next !== again && <T v="small" style={{ color: colors.danger, marginTop: 8 }}>Parollar mos emas</T>}
              <Button title="Saqlash" onPress={finishPassword} disabled={next.length < 6 || next !== again} loading={loading} style={{ marginTop: space(2) }} />
            </>
          )}

          {step === 'code' && (
            <>
              <T v="h1">SMS kod</T>
              <T v="small" style={{ marginTop: 4 }}>
                +998 {fmtPhone(digits)} raqamiga yuborildi
              </T>
              <TextInput
                value={code}
                onChangeText={(t) => setCode(t.replace(/\D/g, '').slice(0, 4))}
                keyboardType="number-pad"
                placeholder="• • • •"
                placeholderTextColor={colors.busy}
                style={[s.inputRow, s.input, { flex: 0, textAlign: 'center', letterSpacing: 12, fontSize: 24 }, Platform.OS === 'web' && ({ outlineStyle: 'none' } as object)]}
                autoFocus
              />
              <Button title="Tasdiqlash" onPress={checkCode} loading={loading} disabled={code.length !== 4} style={{ marginTop: space(2) }} />
            </>
          )}

          {err && (
            <T v="small" style={{ color: colors.danger, marginTop: space(1.5) }}>
              {err}
            </T>
          )}

          {step === 'role' && (
            <>
              <T v="h1">Kim sifatida davom etasiz?</T>
              <View style={{ gap: space(1.5), marginTop: space(2) }}>
                {([
                  ['client', 'person-outline', 'Mijoz', 'Joy band qilaman: coworking, kutubxona, kafe'],
                  ['partner', 'business-outline', 'Hamkor', 'Joyim bor va mijoz qabul qilmoqchiman'],
                ] as const).map(([id, icon, title, text]) => (
                  <Pressable key={id} accessibilityRole="button" onPress={() => { setErr(null); if (verified) setStep(id === 'client' ? 'profile' : 'partner'); else { setChosen(id); setStep('phone'); } }} style={s.roleCard}>
                    <View style={s.stepIcon}><Ionicons name={icon} size={22} color={colors.primary} /></View>
                    <View style={{ flex: 1 }}>
                      <T v="bodyStrong">{title}</T>
                      <T v="small">{text}</T>
                    </View>
                    <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
                  </Pressable>
                ))}
              </View>
            </>
          )}

          {step === 'profile' && (
            <>
              <T v="h1">Ro'yxatdan o'tish</T>
              <NameField label="Ism" value={first} onChange={setFirst} autoFocus contentType="givenName" />
              <NameField label="Familiya" value={last} onChange={setLast} contentType="familyName" />
              <NameField label="Tug'ilgan sana (kk.oo.yyyy)" value={fmtBirth(bd)} onChange={(t) => setBirth(t.replace(/\D/g, '').slice(0, 8))} icon="calendar-outline" numeric valid={!!birthIso} />
              <T v="caption" style={{ marginTop: space(2) }}>Jins</T>
              <Row gap={10} style={{ marginTop: 8 }}>
                {([['m', 'male', 'Erkak'], ['f', 'female', 'Ayol']] as const).map(([k, ic, l]) => (
                  <Pressable key={k} accessibilityRole="radio" accessibilityState={{ selected: gender === k }} onPress={() => setGender(k)} style={[s.gender, gender === k && s.genderOn]}>
                    <Ionicons name={ic} size={18} color={gender === k ? colors.white : colors.primary} />
                    <T v="bodyStrong" style={{ color: gender === k ? colors.white : colors.text }}>{l}</T>
                  </Pressable>
                ))}
              </Row>
              <Button title="Ro'yxatdan o'tish" onPress={saveProfile} loading={loading} disabled={!profileOk} style={{ marginTop: space(3) }} />
              <Button title="Orqaga" kind="ghost" onPress={() => setStep('role')} />
            </>
          )}

          {step === 'partner' && (
            <>
              <T v="h1">Hamkorlik arizasi</T>
              <NameField label="Ism" value={first} onChange={setFirst} autoFocus contentType="givenName" />
              <NameField label="Familiya" value={last} onChange={setLast} contentType="familyName" />
              <NameField label="Kompaniya nomi" value={company} onChange={setCompany} icon="briefcase-outline" />
              <NameField label="Joy nomi" value={venueName} onChange={setVenueName} icon="business-outline" />
              <T v="caption" style={{ marginTop: space(2) }}>Joy turi</T>
              <Row style={{ marginTop: 8, flexWrap: 'wrap' }}>
                {[['coworking', 'Coworking'], ['library', 'Kutubxona'], ['cafe', 'Kafe']].map(([k, l]) => (
                  <Pressable key={k} onPress={() => setKind(k)} style={[s.city, kind === k && s.cityActive]}>
                    <T v="smallStrong" style={{ color: kind === k ? colors.white : colors.text }}>{l}</T>
                  </Pressable>
                ))}
              </Row>
              <T v="caption" style={{ marginTop: space(2) }}>Tuman</T>
              <Row style={{ marginTop: 8, flexWrap: 'wrap' }}>
                {DISTRICTS.map((d) => (
                  <Pressable key={d} onPress={() => setDistrict(d)} style={[s.city, district === d && s.cityActive]}>
                    <T v="smallStrong" style={{ color: district === d ? colors.white : colors.text }}>{d}</T>
                  </Pressable>
                ))}
              </Row>
              <NameField label="Manzil" value={address} onChange={setAddress} icon="location-outline" valid={address.trim().length >= 5} />
              <T v="caption" style={{ marginTop: space(2) }}>Kabinetga kirish uchun parol</T>
              {[[next, setNext, 'Parol (kamida 6 belgi)'], [again, setAgain, 'Parolni takrorlang']].map(([v, set, ph], i) => (
                <View key={i} style={s.inputRow}>
                  <Ionicons name="lock-closed-outline" size={20} color={colors.textMuted} style={{ marginRight: 8 }} />
                  <TextInput
                    value={v as string}
                    onChangeText={set as (t: string) => void}
                    placeholder={ph as string}
                    placeholderTextColor={colors.textMuted}
                    secureTextEntry
                    autoComplete="new-password"
                    style={[s.input, Platform.OS === 'web' && ({ outlineStyle: 'none' } as object)]}
                  />
                </View>
              ))}
              {!!again && next !== again && <T v="small" style={{ color: colors.danger, marginTop: 8 }}>Parollar mos emas</T>}
              <Button title="Arizani yuborish" onPress={sendApplication} loading={loading} disabled={!partnerOk} style={{ marginTop: space(2.5) }} />
              {!partnerOk && <T v="small" style={{ marginTop: space(1), textAlign: 'center' }}>To'ldiring: {partnerMissing.join(', ')}</T>}
              <Button title="Orqaga" kind="ghost" onPress={() => setStep('role')} />
            </>
          )}

          {step === 'partnerDone' && (
            <>
              <View style={[s.stepIcon, { width: 56, height: 56, borderRadius: 16 }]}><Ionicons name="checkmark-done" size={28} color={colors.primary} /></View>
              <T v="h1" style={{ marginTop: space(2) }}>Ariza yuborildi</T>
              <T v="small" style={{ marginTop: 6 }}>
                JoySpace jamoasi arizani ko'rib chiqadi. Tasdiqlangach, shu raqam va parolingiz bilan kirib, joyingizni boshqarasiz.
              </T>
              <Button title="Tushunarli" onPress={() => { logout(); setStep('intro'); }} style={{ marginTop: space(3) }} />
            </>
          )}
        </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

/** Ism maydoni: ikonka, suzuvchi yorliq, fokusda silliq ramka va soya */
function NameField({ label, value, onChange, onSubmit, autoFocus, contentType, icon = 'person-outline', numeric, valid }: { label: string; value: string; onChange: (v: string) => void; onSubmit?: () => void; autoFocus?: boolean; contentType?: 'givenName' | 'familyName'; icon?: IconName; numeric?: boolean; valid?: boolean }) {
  const [focus, setFocus] = useState(false);
  const f = useRef(new Animated.Value(0)).current;
  const lift = useRef(new Animated.Value(value ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(f, { toValue: focus ? 1 : 0, duration: 220, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
  }, [focus, f]);
  useEffect(() => {
    Animated.timing(lift, { toValue: focus || value ? 1 : 0, duration: 200, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
  }, [focus, value, lift]);
  const ok = valid ?? value.trim().length >= 2;
  return (
    <Animated.View
      style={[
        s.field,
        {
          borderColor: f.interpolate({ inputRange: [0, 1], outputRange: [colors.border, colors.primary] }),
          backgroundColor: f.interpolate({ inputRange: [0, 1], outputRange: [colors.bg, colors.white] }),
          shadowOpacity: f.interpolate({ inputRange: [0, 1], outputRange: [0, 0.18] }),
        },
      ]}
    >
      <Ionicons name={icon} size={20} color={focus ? colors.primary : colors.textMuted} />
      <View style={{ flex: 1, marginLeft: 12, justifyContent: 'center', alignSelf: 'stretch' }}>
        <Animated.Text
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: 0,
            fontFamily: font.medium,
            color: focus ? colors.primary : colors.textMuted,
            fontSize: lift.interpolate({ inputRange: [0, 1], outputRange: [16, 12] }),
            top: lift.interpolate({ inputRange: [0, 1], outputRange: [19, 8] }),
          }}
        >
          {label}
        </Animated.Text>
        <TextInput
          value={value}
          onChangeText={onChange}
          onFocus={() => setFocus(true)}
          onBlur={() => setFocus(false)}
          autoFocus={autoFocus}
          autoCapitalize={numeric ? 'none' : 'words'}
          keyboardType={numeric ? 'number-pad' : 'default'}
          autoComplete={contentType === 'familyName' ? 'name-family' : contentType === 'givenName' ? 'name-given' : 'off'}
          textContentType={contentType ?? 'none'}
          returnKeyType="next"
          onSubmitEditing={onSubmit}
          maxLength={80}
          style={[s.fieldInput, Platform.OS === 'web' && ({ outlineStyle: 'none' } as object)]}
        />
      </View>
      {ok && <Ionicons name="checkmark-circle" size={20} color={colors.free} />}
    </Animated.View>
  );
}

const s = StyleSheet.create({
  field: {
    marginTop: space(2),
    height: 60,
    borderRadius: radius.input,
    borderWidth: 1.5,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: space(2),
    shadowColor: colors.primary,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
  },
  fieldInput: { height: 60, paddingTop: 18, fontFamily: font.semibold, fontSize: size.md + 1, color: colors.text },
  hero: { padding: space(3), paddingTop: space(5), paddingBottom: space(1) },
  logo: { width: 44, height: 44, borderRadius: 12 },
  back: { flexDirection: 'row', alignItems: 'center', gap: 2, alignSelf: 'flex-start', paddingVertical: 6, paddingRight: 10, marginBottom: space(1), marginLeft: -4 },
  roleCard: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: space(2), borderRadius: radius.card, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.bg },
  sheet: { backgroundColor: colors.white, padding: space(3), paddingTop: space(1), paddingBottom: space(4) },
  inputRow: {
    marginTop: space(2),
    height: 56,
    borderRadius: radius.input,
    borderWidth: 1.5,
    borderColor: colors.border,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: space(2),
    backgroundColor: colors.bg,
  },
  input: { flex: 1, fontFamily: font.medium, fontSize: size.md + 2, color: colors.text },
  city: { paddingHorizontal: 16, height: 38, borderRadius: 999, borderWidth: 1, borderColor: colors.border, justifyContent: 'center' },
  cityActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  gender: { flex: 1, height: 52, borderRadius: radius.input, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.bg, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  genderOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  stepIcon: { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
});

/** Kirib turgan, lekin paroli yo'q (yoki admin vaqtinchalik parol bergan) mijozni aniqlaydi */
export function usePasswordCheck(phone?: string) {
  const [state, setState] = useState<'ok' | 'set' | 'change'>('ok');
  useEffect(() => {
    if (!phone) return setState('ok');
    let alive = true;
    api<{ hasPassword?: boolean; mustChangePassword?: boolean }>('/auth/me')
      .then((me) => alive && setState(me.mustChangePassword ? 'change' : me.hasPassword === false ? 'set' : 'ok'))
      .catch(() => {});
    return () => { alive = false; };
  }, [phone]);
  return { state, done: () => setState('ok') };
}

export function SetPasswordScreen({ mode, onDone }: { mode: 'set' | 'change'; onDone: () => void }) {
  const { setPassword, logout } = useApp();
  const [cur, setCur] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const ok = (mode === 'set' || cur.length > 0) && next.length >= 6 && next === again;
  const save = async () => {
    setLoading(true);
    setErr(null);
    const r = await setPassword(next, mode === 'change' ? cur : undefined);
    setLoading(false);
    if (!r.ok) return setErr(r.error);
    onDone();
  };
  const fields: [string, string, (t: string) => void, string][] = [
    ...(mode === 'change' ? [['cur', cur, setCur, 'Vaqtinchalik parol'] as [string, string, (t: string) => void, string]] : []),
    ['next', next, setNext, 'Yangi parol (kamida 6 belgi)'],
    ['again', again, setAgain, 'Parolni takrorlang'],
  ];
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: space(3), width: '100%', maxWidth: 480, alignSelf: 'center' }} keyboardShouldPersistTaps="handled">
        <T v="h1">{mode === 'change' ? 'Yangi parol' : 'Parol qo\'ying'}</T>
        {fields.map(([k, v, set, ph], i) => (
          <View key={k} style={s.inputRow}>
            <Ionicons name="lock-closed-outline" size={20} color={colors.textMuted} style={{ marginRight: 8 }} />
            <TextInput value={v} onChangeText={set} placeholder={ph} placeholderTextColor={colors.textMuted} secureTextEntry autoComplete={k === 'cur' ? 'current-password' : 'new-password'} autoFocus={i === 0} onSubmitEditing={() => ok && save()} style={[s.input, Platform.OS === 'web' && ({ outlineStyle: 'none' } as object)]} />
          </View>
        ))}
        {!!again && next !== again && <T v="small" style={{ color: colors.danger, marginTop: 8 }}>Parollar mos emas</T>}
        {err && <T v="small" style={{ color: colors.danger, marginTop: 8 }}>{err}</T>}
        <Button title="Saqlash" onPress={save} disabled={!ok} loading={loading} style={{ marginTop: space(2) }} />
        <Button title="Chiqish" kind="ghost" onPress={logout} />
      </ScrollView>
    </SafeAreaView>
  );
}
