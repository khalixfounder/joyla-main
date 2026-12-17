import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { Image, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Rise } from '../motion';
import { useSession } from '../store';
import { c, sp } from '../theme';
import { Button, Glass, Row, T } from '../ui';

const kindName: Record<string, string> = { coworking: 'Coworking', library: 'Kutubxona', cafe: 'Kafe' };

/** Ariza ko'rib chiqilmoqda yoki filial hali biriktirilmagan */
export function PendingScreen() {
  const { user, refresh, signOut } = useSession();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const check = async () => {
    setBusy(true);
    setErr(null);
    try {
      await refresh();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => {
    const id = setInterval(() => refresh().catch(() => {}), 20000);
    return () => clearInterval(id);
  }, []);

  const a = user?.application;
  const rejected = user?.status === 'rejected';
  const pending = user?.status === 'pending';
  const title = rejected ? 'Ariza rad etildi' : pending ? 'Arizangiz ko\'rib chiqilmoqda' : 'Filial hali biriktirilmagan';
  const text = rejected
    ? user?.reviewNote || 'Batafsil ma\'lumot uchun JoySpace bilan bog\'laning.'
    : pending
      ? 'JoySpace jamoasi ma\'lumotlarni tekshiradi va siz bilan bog\'lanadi. Tasdiqlangach, shu yerning o\'zida kabinetingiz ochiladi.'
      : 'Profilingiz faol, lekin unga hali filial biriktirilmagan. JoySpace administratori filialingizni qo\'shgach, u shu yerda paydo bo\'ladi.';

  return (
    <SafeAreaView style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ padding: sp(3), gap: 16 }}>
        <Rise style={{ alignItems: 'center', marginTop: sp(4) }}>
          <View style={{ width: 72, height: 72, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: (rejected ? c.bad : c.gold) + '22', borderWidth: 1, borderColor: (rejected ? c.bad : c.gold) + '55' }}>
            <Ionicons name={rejected ? 'close-circle-outline' : 'hourglass-outline'} size={34} color={rejected ? c.bad : c.gold} />
          </View>
          <T v="h1" style={{ marginTop: sp(2.5), textAlign: 'center' }}>{title}</T>
          <T v="small" style={{ marginTop: 8, textAlign: 'center', maxWidth: 330 }}>{text}</T>
        </Rise>

        {a && (
          <Rise delay={100}>
            <Glass>
              <Row style={{ marginBottom: 14 }}>
                <Image source={require('../../assets/icon.png')} style={{ width: 36, height: 36, borderRadius: 10 }} />
                <View style={{ flex: 1 }}>
                  <T v="strong">{a.venueName}</T>
                  <T v="small">{a.company}</T>
                </View>
              </Row>
              {([
                ['Turi', kindName[a.kind] ?? a.kind],
                ['Tuman', a.district],
                ['Manzil', a.address],
                ['Ish o\'rinlari', a.seats ? String(a.seats) : '—'],
                ['Telefon', user?.phone ?? ''],
                ['Yuborilgan', new Date(a.submittedAt).toLocaleDateString('ru-RU')],
              ] as [string, string][]).map(([k, v]) => (
                <Row key={k} style={{ justifyContent: 'space-between', paddingVertical: 8, borderTopWidth: 1, borderTopColor: c.line }}>
                  <T v="small">{k}</T>
                  <T v="body" style={{ flexShrink: 1, textAlign: 'right' }}>{v}</T>
                </Row>
              ))}
            </Glass>
          </Rise>
        )}

        <Rise delay={160}>
          <Button title="Holatni tekshirish" icon="refresh" loading={busy} onPress={check} />
          <Button title="Chiqish" kind="ghost" style={{ marginTop: 10 }} onPress={signOut} />
          {err && <T v="small" style={{ color: c.bad, marginTop: 10 }}>{err}</T>}
        </Rise>
      </ScrollView>
    </SafeAreaView>
  );
}
