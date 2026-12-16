import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Alert, View } from 'react-native';
import { API, som } from '../api';
import { Rise } from '../motion';
import { useSession } from '../store';
import { c, sp } from '../theme';
import { Button, Glass, Row, Screen, Section, T } from '../ui';
import { VenueSwitcher } from './Today';

export function SettingsScreen() {
  const { venue, user, signOut } = useSession();
  if (!venue) return null;

  return (
    <Screen kicker="Filial" title="Sozlamalar" right={<VenueSwitcher />}>
      <Rise>
        <Glass>
          <T v="h2">{venue.name}</T>
          <T v="small" style={{ marginTop: 4 }}>{venue.address} · {venue.hours}</T>
          <Row style={{ marginTop: 14 }} gap={8}>
            <View style={{ flex: 1, padding: 12, borderRadius: 14, backgroundColor: c.card }}><T v="caption">Komissiya (kredit)</T><T v="strong">{Math.round(venue.commission.credit * 100)}%</T></View>
            <View style={{ flex: 1, padding: 12, borderRadius: 14, backgroundColor: c.card }}><T v="caption">Tashrif limiti</T><T v="strong">{venue.monthlyLimit} / 30 kun</T></View>
          </Row>
        </Glass>
      </Rise>

      <Section title="Bron qabul qilish" />
      <Rise delay={80}>
        <Glass>
          <T v="strong">To'liq onlayn bron</T>
          <T v="small">Mijoz ilovada tarif tanlaydi, to'laydi va bron darhol tasdiqlanadi. Sizdan tasdiq talab qilinmaydi — faqat kirishda QR kodni skanerlaysiz.</T>
        </Glass>
      </Rise>

      <Section title="Xonalar va narxlar" />
      <Rise delay={140}>
        <Glass style={{ paddingVertical: 6 }}>
          {venue.rooms.map((r, i) => (
            <Row key={r.id} style={{ paddingVertical: 12, borderTopWidth: i ? 1 : 0, borderTopColor: c.line }}>
              <View style={{ flex: 1 }}>
                <T v="strong" style={{ fontSize: 14 }}>{r.name}</T>
                <T v="caption">{r.capacity} kishi · {som(r.price)} / {['meeting', 'hall'].includes(r.type) ? 'soat' : 'kun'}</T>
              </View>
            </Row>
          ))}
        </Glass>
      </Rise>

      <Section title="Hisob" />
      <Rise delay={200}>
        <Glass>
          <Row>
            <Ionicons name="person-circle-outline" size={34} color={c.orchid} />
            <View style={{ flex: 1 }}>
              <T v="strong">{user?.name}</T>
              <T v="caption">{user?.phone} · {user?.venueIds.length} filial</T>
            </View>
          </Row>
          <T v="caption" style={{ marginTop: 12 }}>Server: {API}</T>
          <Button title="Chiqish" kind="danger" small style={{ marginTop: sp(2) }} onPress={() => Alert.alert('Chiqish', 'Hisobdan chiqasizmi?', [{ text: 'Bekor', style: 'cancel' }, { text: 'Chiqish', style: 'destructive', onPress: signOut }])} />
        </Glass>
      </Rise>

    </Screen>
  );
}
