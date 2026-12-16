import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Image, Platform, Pressable, ScrollView, StyleSheet, Switch, TextInput, View } from 'react-native';
import { Venue, api, photoUri, som } from '../api';
import { pickImage } from '../images';
import { Rise } from '../motion';
import { useSession } from '../store';
import { c, f, sp } from '../theme';
import { Badge, Button, Glass, Icon, Input, Row, Screen, Section, Sheet, T } from '../ui';

const DAYS = ['Yak', 'Du', 'Se', 'Chor', 'Pay', 'Ju', 'Sha'];
const WEEK = [1, 2, 3, 4, 5, 6, 0];
const KINDS: { id: string; label: string; icon: Icon }[] = [
  { id: 'coworking', label: 'Kovorking', icon: 'business-outline' },
  { id: 'library', label: 'Kutubxona', icon: 'library-outline' },
  { id: 'cafe', label: 'Kafe', icon: 'cafe-outline' },
];
const ROOM_PRESETS: { type: string; name: string; capacity: number; price: number; label: string }[] = [
  { type: 'hotdesk', name: 'Hot desk', capacity: 1, price: 120000, label: 'Hot desk · kun' },
  { type: 'meeting', name: 'Uchrashuv xonasi', capacity: 6, price: 150000, label: 'Uchrashuv · soat' },
  { type: 'office', name: 'Xususiy ofis', capacity: 4, price: 450000, label: 'Ofis · kun' },
  { type: 'hall', name: 'Tadbirlar zali', capacity: 40, price: 600000, label: 'Zal · soat' },
];
const hh = (n: number) => `${String(n).padStart(2, '0')}:00`;

export const statusMeta = (s: string) =>
  s === 'active' ? { label: 'Faol', color: c.ok } : s === 'pending' ? { label: 'Tekshiruvda', color: c.warn } : { label: s === 'hidden' ? 'Yashirilgan' : 'Yopiq', color: c.muted };

async function currentPos(): Promise<{ lat: number; lng: number } | null> {
  try {
    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.geolocation) {
      return await new Promise((res) => navigator.geolocation.getCurrentPosition((p) => res({ lat: p.coords.latitude, lng: p.coords.longitude }), () => res(null), { timeout: 8000 }));
    }
    const perm = await Location.requestForegroundPermissionsAsync();
    if (!perm.granted) return null;
    const p = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
    return { lat: p.coords.latitude, lng: p.coords.longitude };
  } catch {
    return null;
  }
}

function Stepper({ value, onChange, min, max }: { value: number; onChange: (n: number) => void; min: number; max: number }) {
  return (
    <Row gap={0} style={s.stepper}>
      <Pressable style={s.stepBtn} onPress={() => onChange(Math.max(min, value - 1))}><Ionicons name="remove" size={18} color={c.text} /></Pressable>
      <T style={{ fontFamily: f.s, fontSize: 16, minWidth: 58, textAlign: 'center', fontVariant: ['tabular-nums'] }}>{hh(value)}</T>
      <Pressable style={s.stepBtn} onPress={() => onChange(Math.min(max, value + 1))}><Ionicons name="add" size={18} color={c.text} /></Pressable>
    </Row>
  );
}

function Chip({ label, on, onPress, icon }: { label: string; on: boolean; onPress: () => void; icon?: Icon }) {
  return (
    <Pressable onPress={onPress} style={[s.chip, on && { backgroundColor: c.plumSoft, borderColor: c.plum + '55' }]}>
      {icon && <Ionicons name={icon} size={14} color={on ? c.plum : c.muted} />}
      <T style={{ fontFamily: f.m, fontSize: 13, color: on ? c.plum : c.muted }}>{label}</T>
    </Pressable>
  );
}

/** Bron soatlari: qaysi soatdan qaysi soatgacha mijoz band qila oladi + dam olish kunlari */
function ScheduleEditor({ open24, from, to, closed, set }: { open24: boolean; from: number; to: number; closed: number[]; set: (p: { open24?: boolean; from?: number; to?: number; closed?: number[] }) => void }) {
  return (
    <View>
      <Row style={{ justifyContent: 'space-between' }}>
        <View style={{ flex: 1 }}>
          <T v="strong">24/7 ochiq</T>
          <T v="caption">Kechayu kunduz bron qilish mumkin</T>
        </View>
        <Switch value={open24} onValueChange={(v) => set({ open24: v, ...(v ? { from: 0, to: 24 } : { from: 9, to: 21 }) })} trackColor={{ true: c.plum, false: c.line }} thumbColor="#fff" />
      </Row>
      {!open24 && (
        <Row style={{ marginTop: 14, justifyContent: 'space-between' }}>
          <View><T v="caption" style={{ marginBottom: 6 }}>Ochiladi</T><Stepper value={from} min={0} max={to - 2} onChange={(n) => set({ from: n })} /></View>
          <Ionicons name="arrow-forward" size={16} color={c.dim} style={{ marginTop: 20 }} />
          <View><T v="caption" style={{ marginBottom: 6 }}>Yopiladi</T><Stepper value={to} min={from + 2} max={24} onChange={(n) => set({ to: n })} /></View>
        </Row>
      )}
      <T v="caption" style={{ marginTop: 16, marginBottom: 8 }}>Dam olish kunlari (bron yopiq)</T>
      <Row gap={6} style={{ flexWrap: 'wrap' }}>
        {WEEK.map((d) => (
          <Chip key={d} label={DAYS[d]} on={closed.includes(d)} onPress={() => set({ closed: closed.includes(d) ? closed.filter((x) => x !== d) : [...closed, d] })} />
        ))}
      </Row>
    </View>
  );
}

function NewBranchSheet({ visible, onClose, onCreated }: { visible: boolean; onClose: () => void; onCreated: (v: Venue) => void }) {
  const { venue } = useSession();
  const [form, setForm] = useState({ name: '', address: '', district: '', landmark: '', phone: '' });
  const [kind, setKind] = useState(venue?.kind || 'coworking');
  const [rooms, setRooms] = useState<string[]>(['hotdesk', 'meeting']);
  const [prices, setPrices] = useState<Record<string, string>>(Object.fromEntries(ROOM_PRESETS.map((r) => [r.type, String(r.price)])));
  const [sch, setSch] = useState({ open24: false, from: 9, to: 21, closed: [] as number[] });
  const [pos, setPos] = useState<{ lat: number; lng: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [busy, setBusy] = useState(false);
  const up = (k: keyof typeof form) => (v: string) => setForm((x) => ({ ...x, [k]: v }));

  const submit = async () => {
    setBusy(true);
    try {
      const v = await api<Venue>('/venue/partner/venues', {
        method: 'POST',
        body: {
          ...form, kind, ...(pos ?? {}),
          rooms: ROOM_PRESETS.filter((r) => rooms.includes(r.type)).map((r) => ({ type: r.type, name: r.name, capacity: r.capacity, price: Number(prices[r.type]) || r.price })),
          open24: sch.open24, bookFrom: sch.open24 ? 0 : sch.from, bookTo: sch.open24 ? 24 : sch.to, closedDays: sch.closed,
        },
      });
      setForm({ name: '', address: '', district: '', landmark: '', phone: '' });
      setPos(null);
      onCreated(v);
    } catch (e) {
      Alert.alert('Saqlanmadi', (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet visible={visible} onClose={onClose} title="Yangi filial">
      <ScrollView style={{ maxHeight: 560 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <Input label="Filial nomi" placeholder="Masalan: Chilonzor filiali" value={form.name} onChangeText={up('name')} />
        <Input label="Manzil" placeholder="Ko'cha, uy" value={form.address} onChangeText={up('address')} />
        <Row gap={10}>
          <View style={{ flex: 1 }}><Input label="Tuman" placeholder="Chilonzor" value={form.district} onChangeText={up('district')} /></View>
          <View style={{ flex: 1 }}><Input label="Telefon" placeholder="+998" keyboardType="phone-pad" value={form.phone} onChangeText={up('phone')} /></View>
        </Row>
        <Input label="Mo'ljal" placeholder="Metro yonida" value={form.landmark} onChangeText={up('landmark')} />

        <T v="small" style={{ marginBottom: 8 }}>Joy turi</T>
        <Row gap={6} style={{ flexWrap: 'wrap', marginBottom: 16 }}>
          {KINDS.map((k) => <Chip key={k.id} label={k.label} icon={k.icon} on={kind === k.id} onPress={() => setKind(k.id)} />)}
        </Row>

        <T v="small" style={{ marginBottom: 8 }}>Xaritadagi joylashuv</T>
        <Pressable onPress={async () => { setLocating(true); const p = await currentPos(); setLocating(false); if (p) setPos(p); else Alert.alert('Joylashuv olinmadi', 'Ruxsat bering yoki keyinroq filial sozlamalarida kiriting.'); }} style={[s.locBtn, pos && { borderColor: c.ok + '66', backgroundColor: '#F1F8F4' }]}>
          {locating ? <ActivityIndicator color={c.plum} /> : <Ionicons name={pos ? 'checkmark-circle' : 'locate-outline'} size={18} color={pos ? c.ok : c.plum} />}
          <T style={{ fontFamily: f.m, fontSize: 14, color: pos ? c.ok : c.plum, flex: 1 }}>{pos ? `${pos.lat.toFixed(5)}, ${pos.lng.toFixed(5)}` : 'Hozir filialdaman — joylashuvni olish'}</T>
        </Pressable>

        <T v="small" style={{ marginTop: 16, marginBottom: 8 }}>Xonalar va narxlar</T>
        {ROOM_PRESETS.map((r) => {
          const on = rooms.includes(r.type);
          return (
            <Row key={r.type} style={[s.roomRow, on && { borderColor: c.plum + '44' }]}>
              <Pressable onPress={() => setRooms(on ? rooms.filter((x) => x !== r.type) : [...rooms, r.type])} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                <Ionicons name={on ? 'checkbox' : 'square-outline'} size={20} color={on ? c.plum : c.dim} />
                <T style={{ fontFamily: f.m, fontSize: 14, color: c.text }}>{r.label}</T>
              </Pressable>
              {on && <TextInput value={prices[r.type]} onChangeText={(t) => setPrices((p) => ({ ...p, [r.type]: t.replace(/\D/g, '') }))} keyboardType="number-pad" style={s.price} />}
            </Row>
          );
        })}
        <T v="caption" style={{ marginTop: 2, marginBottom: 16 }}>Narxlar so'mda. Yakuniy narx va chegirmani Joyla jamoasi tasdiqlaydi.</T>

        <T v="small" style={{ marginBottom: 10 }}>Bron soatlari</T>
        <Glass style={{ marginBottom: 16 }}>
          <ScheduleEditor open24={sch.open24} from={sch.from} to={sch.to} closed={sch.closed} set={(p) => setSch((x) => ({ ...x, ...p }))} />
        </Glass>
      </ScrollView>
      <Button title="Tekshiruvga yuborish" icon="send" loading={busy} disabled={form.name.trim().length < 2 || form.address.trim().length < 5 || rooms.length === 0} onPress={submit} />
    </Sheet>
  );
}

function BranchEditor({ v, onBack }: { v: Venue; onBack: () => void }) {
  const { reloadVenues } = useSession();
  const [desc, setDesc] = useState(v.description || '');
  const [phone, setPhone] = useState(v.phone || '');
  const [landmark, setLandmark] = useState(v.landmark || '');
  const [features, setFeatures] = useState((v.features || []).join(', '));
  const [sch, setSch] = useState({ open24: v.open24, from: v.bookFrom ?? 9, to: v.bookTo ?? 21, closed: v.closedDays ?? [] });
  const [rooms, setRooms] = useState(v.rooms.map((r) => ({ id: r.id, active: r.active !== false })));
  const [pos, setPos] = useState({ lat: v.lat, lng: v.lng });
  const [busy, setBusy] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const photos = v.photos || [];

  const save = async () => {
    setBusy(true);
    try {
      await api(`/venue/partner/venues/${v.id}`, {
        method: 'PATCH',
        body: {
          description: desc, phone, landmark, features: features.split(',').map((x) => x.trim()).filter(Boolean), lat: pos.lat, lng: pos.lng,
          open24: sch.open24, bookFrom: sch.open24 ? 0 : sch.from, bookTo: sch.open24 ? 24 : sch.to, closedDays: sch.closed, rooms,
        },
      });
      await reloadVenues();
      Alert.alert('Saqlandi', 'Mijozlar ilovasida darhol yangilanadi.');
    } catch (e) {
      Alert.alert('Saqlanmadi', (e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const photoAct = async (fn: () => Promise<unknown>) => {
    setPhotoBusy(true);
    try {
      await fn();
      await reloadVenues();
    } catch (e) {
      Alert.alert('Bajarilmadi', (e as Error).message);
    } finally {
      setPhotoBusy(false);
    }
  };
  const addPhoto = async () => {
    const data = await pickImage({ width: 1280 });
    if (data) photoAct(() => api(`/venue/partner/venues/${v.id}/photos`, { method: 'POST', body: { data } }));
  };
  const file = (p: string) => p.split('/').pop() || '';
  const st = statusMeta(v.status);

  return (
    <Screen>
      <Row style={{ marginBottom: sp(2) }}>
        <Pressable onPress={onBack} style={s.back}><Ionicons name="chevron-back" size={20} color={c.text} /></Pressable>
        <View style={{ flex: 1 }}>
          <T v="h1" numberOfLines={1}>{v.name}</T>
          <T v="caption" numberOfLines={1}>{v.address}</T>
        </View>
        <Badge label={st.label} color={st.color} />
      </Row>
      {v.status === 'pending' && (
        <Row gap={8} style={{ padding: 12, borderRadius: 12, backgroundColor: '#FBF4E8', marginBottom: sp(1) }}>
          <Ionicons name="time-outline" size={16} color={c.warn} />
          <T v="small" style={{ color: c.warn, flex: 1 }}>Joyla jamoasi tekshirmoqda. Rasmlar va jadvalni hozirdan to'ldiring — tasdiqlangach mijozlarga xaritada ko'rinadi.</T>
        </Row>
      )}

      <Section title="Rasmlar" right={<T v="caption">{photos.length}/12 · birinchisi muqova</T>} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
        <Pressable onPress={addPhoto} disabled={photoBusy || photos.length >= 12} style={s.addPhoto}>
          {photoBusy ? <ActivityIndicator color={c.plum} /> : <Ionicons name="camera-outline" size={26} color={c.plum} />}
          <T v="caption" style={{ color: c.plum, marginTop: 6 }}>Rasm qo'shish</T>
        </Pressable>
        {photos.map((p, i) => (
          <View key={p} style={s.photo}>
            <Image source={{ uri: photoUri(p) }} style={StyleSheet.absoluteFill} />
            {i === 0 && <View style={s.coverTag}><T style={{ fontFamily: f.s, fontSize: 10.5, color: '#fff' }}>MUQOVA</T></View>}
            <Row gap={6} style={{ position: 'absolute', right: 6, bottom: 6 }}>
              {i > 0 && p.startsWith('/') && (
                <Pressable style={s.photoBtn} onPress={() => photoAct(() => api(`/venue/partner/venues/${v.id}/photos/${file(p)}/cover`, { method: 'POST' }))}><Ionicons name="star-outline" size={14} color={c.text} /></Pressable>
              )}
              {p.startsWith('/') && (
                <Pressable style={s.photoBtn} onPress={() => Alert.alert('Rasmni o\'chirish', 'Rostdan o\'chirasizmi?', [{ text: 'Bekor', style: 'cancel' }, { text: 'O\'chirish', style: 'destructive', onPress: () => photoAct(() => api(`/venue/partner/venues/${v.id}/photos/${file(p)}`, { method: 'DELETE' })) }])}><Ionicons name="trash-outline" size={14} color={c.bad} /></Pressable>
              )}
            </Row>
          </View>
        ))}
      </ScrollView>

      <Section title="Bron soatlari" right={<T v="caption">{sch.open24 ? '24/7' : `${hh(sch.from)}–${hh(sch.to)}`}</T>} />
      <Glass><ScheduleEditor open24={sch.open24} from={sch.from} to={sch.to} closed={sch.closed} set={(p) => setSch((x) => ({ ...x, ...p }))} /></Glass>

      <Section title="Xonalar" />
      <Glass style={{ paddingVertical: 4 }}>
        {v.rooms.map((r, i) => {
          const on = rooms.find((x) => x.id === r.id)?.active !== false;
          return (
            <Row key={r.id} style={{ paddingVertical: 12, borderTopWidth: i ? 1 : 0, borderTopColor: c.line }}>
              <View style={{ flex: 1 }}>
                <T v="strong" style={{ fontSize: 14, color: on ? c.text : c.dim }}>{r.name}</T>
                <T v="caption">{r.capacity} kishi · {som(r.price)} / {['meeting', 'hall'].includes(r.type) ? 'soat' : 'kun'}</T>
              </View>
              <Switch value={on} onValueChange={(val) => setRooms((list) => list.map((x) => (x.id === r.id ? { ...x, active: val } : x)))} trackColor={{ true: c.plum, false: c.line }} thumbColor="#fff" />
            </Row>
          );
        })}
      </Glass>
      <T v="caption" style={{ marginTop: 8 }}>O'chirilgan xona mijozlarga vaqtincha ko'rinmaydi. Narxni o'zgartirish uchun Joyla menejeriga yozing.</T>

      <Section title="Ma'lumot" />
      <Input label="Tavsif" value={desc} onChangeText={setDesc} multiline placeholder="Joy haqida qisqacha: muhit, qulayliklar..." style={{ height: 110, paddingTop: 14, textAlignVertical: 'top' }} />
      <Row gap={10}>
        <View style={{ flex: 1 }}><Input label="Telefon" value={phone} onChangeText={setPhone} keyboardType="phone-pad" /></View>
        <View style={{ flex: 1 }}><Input label="Mo'ljal" value={landmark} onChangeText={setLandmark} /></View>
      </Row>
      <Input label="Qulayliklar (vergul bilan)" value={features} onChangeText={setFeatures} placeholder="Wi-Fi, Kofe, Parkovka, Printer" />

      <Section title="Xaritada" right={<T v="caption" style={{ fontVariant: ['tabular-nums'] }}>{pos.lat.toFixed(5)}, {pos.lng.toFixed(5)}</T>} />
      <Button title="Joriy joylashuvni olish" kind="ghost" icon="locate-outline" small onPress={async () => { const p = await currentPos(); if (p) setPos(p); else Alert.alert('Joylashuv olinmadi', 'Qurilmada joylashuvga ruxsat bering.'); }} />

      <Button title="O'zgarishlarni saqlash" icon="checkmark" loading={busy} style={{ marginTop: sp(3) }} onPress={save} />
    </Screen>
  );
}

export function BranchesScreen() {
  const { venues, venue, setVenue, user, signOut, refresh } = useSession();
  const [editId, setEditId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const editing = venues.find((v) => v.id === editId);
  useEffect(() => { if (editId && !editing) setEditId(null); }, [editing, editId]);

  if (editing) return <BranchEditor key={editing.id} v={editing} onBack={() => setEditId(null)} />;

  const active = venues.filter((v) => v.status === 'active').length;
  const pending = venues.filter((v) => v.status === 'pending').length;
  const seats = venues.reduce((n, v) => n + v.rooms.reduce((m, r) => m + (r.type === 'hotdesk' ? (r as any).seats || r.capacity : r.capacity), 0), 0);

  return (
    <Screen kicker={venues[0]?.partner || 'Hamkor'} title="Filiallar" right={<Button title="Filial" icon="add" small onPress={() => setAdding(true)} />}>
      <Rise>
        <Row gap={10}>
          {[['Faol', active, c.ok], ['Tekshiruvda', pending, c.warn], ['Joylar', seats, c.plum]].map(([l, n, col]) => (
            <Glass key={l as string} style={{ flex: 1, padding: 14 }}>
              <T style={{ fontFamily: f.b, fontSize: 26, color: col as string, letterSpacing: -0.8, fontVariant: ['tabular-nums'] }}>{n as number}</T>
              <T v="caption">{l as string}</T>
            </Glass>
          ))}
        </Row>
      </Rise>

      <View style={{ gap: 12, marginTop: sp(2.5) }}>
        {venues.map((v, i) => {
          const st = statusMeta(v.status);
          const cover = v.photos?.[0];
          const cur = venue?.id === v.id;
          return (
            <Rise key={v.id} delay={40 + i * 40}>
              <Glass style={{ padding: 0 }} onPress={() => setEditId(v.id)}>
                <Row gap={0} style={{ alignItems: 'stretch' }}>
                  <View style={{ width: 96, backgroundColor: v.color + '22', alignItems: 'center', justifyContent: 'center' }}>
                    {cover ? <Image source={{ uri: photoUri(cover) }} style={StyleSheet.absoluteFill} /> : <Ionicons name="image-outline" size={24} color={v.color} />}
                  </View>
                  <View style={{ flex: 1, padding: 14, gap: 4 }}>
                    <Row style={{ justifyContent: 'space-between' }}>
                      <T v="strong" numberOfLines={1} style={{ flex: 1 }}>{v.name}</T>
                      <Badge label={st.label} color={st.color} />
                    </Row>
                    <T v="caption" numberOfLines={1}>{v.address}</T>
                    <Row gap={12} style={{ marginTop: 4 }}>
                      <Row gap={4}><Ionicons name="time-outline" size={13} color={c.muted} /><T v="caption">{v.open24 ? '24/7' : v.hours}</T></Row>
                      <Row gap={4}><Ionicons name="grid-outline" size={13} color={c.muted} /><T v="caption">{v.rooms.length} xona</T></Row>
                      <Row gap={4}><Ionicons name="images-outline" size={13} color={c.muted} /><T v="caption">{v.photos?.length || 0}</T></Row>
                    </Row>
                    {!cur && venues.length > 1 && (
                      <Pressable onPress={() => setVenue(v.id)} hitSlop={8}><T style={{ fontFamily: f.s, fontSize: 12.5, color: c.plum, marginTop: 4 }}>Ish filiali qilish</T></Pressable>
                    )}
                    {cur && venues.length > 1 && <T style={{ fontFamily: f.s, fontSize: 12.5, color: c.ok, marginTop: 4 }}>✓ Hozirgi ish filiali</T>}
                  </View>
                </Row>
              </Glass>
            </Rise>
          );
        })}
      </View>

      <Pressable onPress={() => setAdding(true)} style={s.addCard}>
        <Ionicons name="add-circle-outline" size={22} color={c.plum} />
        <View style={{ flex: 1 }}>
          <T v="strong" style={{ color: c.plum }}>{venues.length + 1}-filialni qo'shish</T>
          <T v="caption">Tekshiruvdan so'ng mijozlar xaritasida rasm bilan chiqadi</T>
        </View>
      </Pressable>

      {venue && (
        <>
          <Section title="Shartlar" />
          <Glass>
            <Row gap={8}>
              <View style={s.term}><T v="caption">Komissiya (kirish)</T><T v="strong">{Math.round(venue.commission.credit * 100)}%</T></View>
              <View style={s.term}><T v="caption">Komissiya (karta)</T><T v="strong">{Math.round(venue.commission.card * 100)}%</T></View>
              <View style={s.term}><T v="caption">Tashrif limiti</T><T v="strong">{venue.monthlyLimit}/oy</T></View>
            </Row>
            <T v="small" style={{ marginTop: 12 }}>Bron to'liq onlayn: mijoz to'laydi, keladi, "Keldim" bosib selfi oladi, siz QR ni skanerlab qabul qilasiz. To'lovlar har oy bank o'tkazmasida.</T>
          </Glass>
        </>
      )}

      <Section title="Hisob" />
      <Glass>
        <Row>
          <View style={s.avatar}><T style={{ fontFamily: f.b, color: c.plum, fontSize: 16 }}>{(user?.name || 'H').slice(0, 1).toUpperCase()}</T></View>
          <View style={{ flex: 1 }}>
            <T v="strong">{user?.name}</T>
            <T v="caption">{user?.phone} · {venues.length} filial</T>
          </View>
        </Row>
        <Button title="Chiqish" kind="danger" small style={{ marginTop: sp(2) }} onPress={() => Alert.alert('Chiqish', 'Hisobdan chiqasizmi?', [{ text: 'Bekor', style: 'cancel' }, { text: 'Chiqish', style: 'destructive', onPress: signOut }])} />
      </Glass>

      <NewBranchSheet
        visible={adding}
        onClose={() => setAdding(false)}
        onCreated={async (v) => {
          setAdding(false);
          await refresh().catch(() => {});
          setEditId(v.id);
          Alert.alert('Filial yuborildi', 'Joyla jamoasi tekshirib tasdiqlaydi. Hozir rasmlarni qo\'shing — mijozlar birinchi navbatda rasmga qaraydi.');
        }}
      />
    </Screen>
  );
}

const s = StyleSheet.create({
  stepper: { borderWidth: 1, borderColor: c.line, borderRadius: 12, overflow: 'hidden' },
  stepBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', backgroundColor: c.card },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, borderWidth: 1, borderColor: c.line, backgroundColor: c.white },
  locBtn: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: 12, borderWidth: 1, borderColor: c.line, borderStyle: 'dashed' },
  roomRow: { borderWidth: 1, borderColor: c.line, borderRadius: 12, paddingLeft: 12, paddingRight: 6, minHeight: 52, marginBottom: 8 },
  price: { width: 110, height: 40, borderRadius: 10, borderWidth: 1, borderColor: c.line, paddingHorizontal: 10, textAlign: 'right', fontFamily: f.m, fontSize: 14, color: c.text },
  back: { width: 40, height: 40, borderRadius: 12, borderWidth: 1, borderColor: c.line, alignItems: 'center', justifyContent: 'center' },
  addPhoto: { width: 120, height: 120, borderRadius: 14, borderWidth: 1, borderStyle: 'dashed', borderColor: c.plum + '66', backgroundColor: c.plumSoft, alignItems: 'center', justifyContent: 'center' },
  photo: { width: 160, height: 120, borderRadius: 14, overflow: 'hidden', backgroundColor: c.card2 },
  coverTag: { position: 'absolute', left: 8, top: 8, paddingHorizontal: 7, paddingVertical: 3, borderRadius: 6, backgroundColor: 'rgba(22,18,26,0.7)' },
  photoBtn: { width: 28, height: 28, borderRadius: 8, backgroundColor: 'rgba(255,255,255,0.94)', alignItems: 'center', justifyContent: 'center' },
  addCard: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 12, padding: 16, borderRadius: 16, borderWidth: 1, borderStyle: 'dashed', borderColor: c.plum + '55' },
  term: { flex: 1, padding: 12, borderRadius: 12, backgroundColor: c.card },
  avatar: { width: 44, height: 44, borderRadius: 14, backgroundColor: c.plumSoft, alignItems: 'center', justifyContent: 'center' },
});
