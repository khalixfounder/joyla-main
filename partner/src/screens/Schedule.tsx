import React, { useState } from 'react';
import { Alert, Pressable, ScrollView, View } from 'react-native';
import { Block, Booking, api, dayLabel, hhmm, statusInfo } from '../api';
import { Rise, Shimmer } from '../motion';
import { useLoad, useSession } from '../store';
import { c, f, sp } from '../theme';
import { Button, Glass, Row, Screen, Sheet, T } from '../ui';
import { VenueSwitcher } from './Today';

const ACTIVE = ['hold', 'pending', 'confirmed', 'checked_in'];

export function ScheduleScreen() {
  const { venue } = useSession();
  const [dayIdx, setDayIdx] = useState(0);
  const [sel, setSel] = useState<{ roomId: string; h: number } | null>(null);
  const [len, setLen] = useState(1);
  const [reason, setReason] = useState("Ta'mir");
  const [busy, setBusy] = useState(false);
  const base = new Date(); base.setHours(0, 0, 0, 0);
  const day = new Date(base.getTime() + dayIdx * 864e5);
  const days = Array.from({ length: 7 }, (_, i) => new Date(base.getTime() + i * 864e5));
  const bq = useLoad<Booking[]>(venue ? `/booking/partner/bookings?venueId=${venue.id}&from=${day.toISOString()}&to=${new Date(+day + 864e5).toISOString()}` : null, 15000);
  const blq = useLoad<Block[]>(venue ? `/venue/partner/venues/${venue.id}/blocks` : null, 15000);
  if (!venue) return null;
  const open = venue.open24 ? 8 : 9, close = venue.open24 ? 21 : 18;
  const hours = Array.from({ length: close - open }, (_, i) => open + i);

  const cell = (roomId: string, h: number) => {
    const s = +day + h * 3600e3, e = s + 3600e3;
    const blk = (blq.data ?? []).find((b) => b.roomId === roomId && +new Date(b.start) < e && +new Date(b.end) > s);
    if (blk) return { kind: 'block' as const, blk };
    const bk = (bq.data ?? []).find((b) => b.roomId === roomId && ACTIVE.includes(b.status) && +new Date(b.start) < e && +new Date(b.end) > s);
    if (bk) return { kind: 'booking' as const, bk };
    return { kind: 'free' as const };
  };
  const tap = (roomId: string, h: number) => {
    const x = cell(roomId, h);
    if (x.kind === 'block') {
      Alert.alert('Blokni olib tashlash', `${x.blk.reason}\n${hhmm(x.blk.start)}–${hhmm(x.blk.end)}`, [
        { text: 'Yopish', style: 'cancel' },
        { text: 'Olib tashlash', style: 'destructive', onPress: async () => { await api(`/venue/partner/blocks/${x.blk.id}`, { method: 'DELETE' }).catch((e) => Alert.alert('Xato', e.message)); blq.reload(); } },
      ]);
    } else if (x.kind === 'booking') {
      Alert.alert(`Bron #${x.bk.number}`, `${x.bk.clientName}\n${hhmm(x.bk.start)}–${hhmm(x.bk.end)} · ${statusInfo[x.bk.status].label}`);
    } else {
      setLen(1);
      setSel({ roomId, h });
    }
  };
  const doBlock = async () => {
    if (!sel) return;
    const start = new Date(+day + sel.h * 3600e3);
    const end = new Date(+start + Math.min(len, close - sel.h) * 3600e3);
    const go = async () => {
      setBusy(true);
      try {
        await api(`/venue/partner/venues/${venue.id}/blocks`, { method: 'POST', body: { roomId: sel.roomId, start, end, reason } });
        setSel(null);
        blq.reload();
      } catch (e) {
        Alert.alert("Bloklab bo'lmadi", (e as Error).message);
      } finally {
        setBusy(false);
      }
    };
    if (+start - Date.now() < 24 * 3600e3) Alert.alert('24 soatdan kam qoldi', "Kech bloklash hamkor reytingiga ta'sir qiladi.", [{ text: 'Bekor', style: 'cancel' }, { text: 'Baribir', onPress: go }]);
    else go();
  };
  const color = (k: string, b?: Booking) => (k === 'block' ? '#9A94A2' : k === 'booking' ? (b?.status === 'pending' ? c.warn : b?.status === 'checked_in' ? c.ok : c.orchid) : '#E7F4EC');

  return (
    <Screen kicker="Bandlik" title="Jadval" right={<VenueSwitcher />}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingBottom: sp(2) }}>
        {days.map((d, i) => {
          const on = i === dayIdx;
          return (
            <Pressable key={i} onPress={() => setDayIdx(i)} style={{ width: 62, paddingVertical: 12, borderRadius: 18, alignItems: 'center', backgroundColor: on ? c.plum : c.white, borderWidth: 1, borderColor: on ? c.plum : c.line }}>
              <T v="caption" style={{ color: on ? '#fff' : c.dim }}>{i === 0 ? 'Bugun' : dayLabel(d).split(',')[0]}</T>
              <T style={{ fontFamily: f.b, fontSize: 20, color: on ? '#fff' : c.text, marginTop: 2 }}>{d.getDate()}</T>
            </Pressable>
          );
        })}
      </ScrollView>
      <Row style={{ flexWrap: 'wrap', marginBottom: sp(2) }} gap={14}>
        {[['#CDE9D8', "Bo'sh"], [c.orchid, 'JoySpace bron'], ['#9A94A2', 'Bloklangan']].map(([col, l]) => (
          <Row key={l} gap={6}><View style={{ width: 12, height: 12, borderRadius: 4, backgroundColor: col }} /><T v="caption">{l}</T></Row>
        ))}
      </Row>
      {!bq.data || !blq.data ? <Shimmer height={260} /> : (
        <Rise>
          <Glass style={{ padding: 14 }}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View>
                <Row gap={0} style={{ marginLeft: 104 }}>
                  {hours.map((h) => <T key={h} v="caption" style={{ width: 38, textAlign: 'center' }}>{h}</T>)}
                </Row>
                {venue.rooms.map((r) => (
                  <Row key={r.id} gap={0} style={{ marginTop: 8 }}>
                    <View style={{ width: 104, paddingRight: 8 }}>
                      <T v="strong" style={{ fontSize: 13 }} numberOfLines={1}>{r.name}</T>
                      <T v="caption">{r.capacity} kishi</T>
                    </View>
                    {hours.map((h) => {
                      const x = cell(r.id, h);
                      const past = +day + (h + 1) * 3600e3 <= Date.now();
                      return <Pressable key={h} disabled={past} onPress={() => tap(r.id, h)} style={{ width: 34, height: 34, marginRight: 4, borderRadius: 9, backgroundColor: color(x.kind, x.kind === 'booking' ? x.bk : undefined), opacity: past ? 0.3 : 1, borderWidth: 1, borderColor: c.line }} />;
                    })}
                  </Row>
                ))}
              </View>
            </ScrollView>
          </Glass>
        </Rise>
      )}
      <T v="caption" style={{ marginTop: sp(2) }}>Bo'sh katakni bosing — bloklash. Bloklangan katak — olib tashlash. Bloklangan vaqtga mijozlar bron qila olmaydi.</T>

      <Sheet visible={!!sel} onClose={() => setSel(null)} title="Vaqtni bloklash">
        {sel && (
          <>
            <T v="body">{venue.rooms.find((r) => r.id === sel.roomId)?.name} · {dayLabel(day)}, {sel.h}:00 dan</T>
            <T v="small" style={{ marginTop: 16, marginBottom: 8 }}>Davomiyligi</T>
            <Row style={{ flexWrap: 'wrap' }} gap={8}>
              {[1, 2, 4, close - sel.h].filter((x, i, a) => x > 0 && x <= close - sel.h && a.indexOf(x) === i).map((x) => (
                <Pressable key={x} onPress={() => setLen(x)} style={{ paddingHorizontal: 14, paddingVertical: 9, borderRadius: 12, backgroundColor: len === x ? c.plum : c.card, borderWidth: 1, borderColor: len === x ? c.orchid : c.line }}>
                  <T v="strong" style={{ fontSize: 13 }}>{x === close - sel.h ? 'Kun oxirigacha' : `${x} soat`}</T>
                </Pressable>
              ))}
            </Row>
            <T v="small" style={{ marginTop: 16, marginBottom: 8 }}>Sabab</T>
            <Row style={{ flexWrap: 'wrap' }} gap={8}>
              {["Ta'mir", "O'z mijozimiz", 'Yopiq tadbir', 'Tozalash'].map((r) => (
                <Pressable key={r} onPress={() => setReason(r)} style={{ paddingHorizontal: 14, paddingVertical: 9, borderRadius: 12, backgroundColor: reason === r ? c.plum : c.card, borderWidth: 1, borderColor: reason === r ? c.orchid : c.line }}>
                  <T v="strong" style={{ fontSize: 13 }}>{r}</T>
                </Pressable>
              ))}
            </Row>
            <Button title="Bloklash" icon="lock-closed" style={{ marginTop: sp(3) }} loading={busy} onPress={doBlock} />
          </>
        )}
      </Sheet>
    </Screen>
  );
}
