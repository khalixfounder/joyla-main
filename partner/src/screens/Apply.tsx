import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { User, api } from '../api';
import { Rise } from '../motion';
import { useSession } from '../store';
import { c, f, sp } from '../theme';
import { Button, Glass, Input, T } from '../ui';

const KINDS: [string, string][] = [['coworking', 'Coworking'], ['library', 'Kutubxona'], ['cafe', 'Kafe']];
const DISTRICTS = ['Chilonzor', 'Yunusobod', 'Mirzo-Ulug\'bek', 'Mirobod', 'Shayxontohur', 'Yakkasaroy', 'Olmazor', 'Sergeli', 'Uchtepa', 'Yashnobod', 'Bektemir', 'Yangihayot'];

function Chips({ items, value, onChange }: { items: [string, string][]; value: string; onChange: (v: string) => void }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 }}>
      {items.map(([k, l]) => {
        const on = k === value;
        return (
          <Pressable key={k} onPress={() => onChange(k)} accessibilityRole="radio" accessibilityState={{ selected: on }} style={{ paddingHorizontal: 14, height: 38, borderRadius: 12, justifyContent: 'center', borderWidth: 1, borderColor: on ? c.orchid : c.line, backgroundColor: on ? c.plumSoft : c.white }}>
            <Text style={{ fontFamily: on ? f.s : f.m, fontSize: 13.5, color: on ? c.plum : c.muted }}>{l}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Yangi hamkor: joy haqida ariza (kirgandan keyin, ilova ichida) */
export function ApplyScreen() {
  const { user, signIn, signOut } = useSession();
  const a = user?.application;
  const [name, setName] = useState(user?.name && user.name !== 'Yangi hamkor' ? user.name : '');
  const [company, setCompany] = useState(a?.company ?? '');
  const [venueName, setVenueName] = useState(a?.venueName ?? '');
  const [kind, setKind] = useState(a?.kind ?? 'coworking');
  const [district, setDistrict] = useState(a?.district ?? '');
  const [address, setAddress] = useState(a?.address ?? '');
  const [seats, setSeats] = useState(a?.seats ? String(a.seats) : '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const missing = [
    name.trim().length < 3 && 'ism',
    company.trim().length < 2 && 'kompaniya nomi',
    venueName.trim().length < 2 && 'joy nomi',
    !district && 'tuman',
    address.trim().length < 5 && 'manzil (kamida 5 belgi)',
  ].filter(Boolean) as string[];
  const ok = missing.length === 0;

  const submit = async () => {
    setBusy(true);
    setErr(null);
    try {
      const r = await api<{ token: string; user: User }>('/auth/partner/apply', { method: 'POST', body: { name, company, venueName, kind, district, address, seats: Number(seats) || undefined } });
      await signIn(r.token, r.user);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1 }}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ padding: sp(3), paddingBottom: sp(6) }} keyboardShouldPersistTaps="handled">
          <Pressable onPress={signOut} accessibilityRole="button" accessibilityLabel="Orqaga" hitSlop={10} style={{ flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 2, paddingVertical: 6, paddingRight: 10, marginBottom: 8, marginLeft: -4 }}>
                    <Ionicons name="chevron-back" size={20} color={c.text} />
                    <Text style={{ fontFamily: f.s, fontSize: 14, color: c.text }}>Orqaga</Text>
                  </Pressable>
          <Rise style={{ marginTop: sp(1), marginBottom: sp(3) }}>
            <Image source={require('../../assets/icon.png')} style={{ width: 52, height: 52, borderRadius: 16, borderWidth: 1, borderColor: c.line }} accessibilityLabel="JoySpace" />
            <T v="h1" style={{ marginTop: sp(2) }}>{user?.status === 'rejected' ? 'Arizani qayta yuborish' : 'Joyingiz haqida'}</T>
            <T v="small" style={{ marginTop: 6 }}>
              {user?.status === 'rejected'
                ? `Oldingi ariza rad etildi${user.reviewNote ? ': ' + user.reviewNote : ''}. Ma'lumotlarni to'g'rilab qayta yuboring.`
                : 'JoySpace jamoasi arizani tekshirib, kabinetingizni ochib beradi. Shundan so\'ng mijozlar joyingizni ilovada ko\'radi va bron qiladi.'}
            </T>
          </Rise>
          <Rise delay={100}>
            <Glass>
              <Input label="Ismingiz" value={name} onChangeText={setName} placeholder="Ism va familiya" autoComplete="name" />
              <Input label="Kompaniya nomi" value={company} onChangeText={setCompany} placeholder="Masalan: Ijod Hub MChJ" />
              <Input label="Joy nomi (mijozlar shu nomni ko'radi)" value={venueName} onChangeText={setVenueName} placeholder="Masalan: Ijod Hub Chilonzor" />
              <T v="small" style={{ marginBottom: 8 }}>Joy turi</T>
              <Chips items={KINDS} value={kind} onChange={setKind} />
              <T v="small" style={{ marginBottom: 8 }}>Tuman</T>
              <Chips items={DISTRICTS.map((d) => [d, d])} value={district} onChange={setDistrict} />
              <Input label="Manzil" value={address} onChangeText={setAddress} placeholder="Ko'cha, uy, mo'ljal" />
              <Input label="Ish o'rinlari soni" value={seats} onChangeText={(v) => setSeats(v.replace(/\D/g, '').slice(0, 4))} keyboardType="number-pad" placeholder="Taxminan" />
              <Button title="Arizani yuborish" icon="send" loading={busy} disabled={!ok} onPress={submit} />
              {!ok && <T v="small" style={{ marginTop: 10, textAlign: 'center' }}>To'ldiring: {missing.join(', ')}</T>}
              {err && <T v="small" style={{ color: c.bad, marginTop: 12 }}>{err}</T>}
            </Glass>
            <Button title="Chiqish" kind="ghost" small style={{ marginTop: 12 }} onPress={signOut} />
          </Rise>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
