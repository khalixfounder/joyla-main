import { Ionicons } from '@expo/vector-icons';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Image, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { api, photoUri } from '../api';
import { pickImage } from '../images';
import { useSession } from '../store';
import { c, f, sp } from '../theme';
import { Badge, Button, Glass, Input, Row, Screen, Section, Sheet, T } from '../ui';

interface Me { userId: string; username: string; name: string; avatar?: string; bio?: string; followers: number; usernameSet?: boolean }
interface Story { id: string; image?: string; text: string; bg: string; at: string; expiresAt: string; views?: number; likes: number }
interface Group { mine: boolean; items: Story[] }

const BGS = ['#7C2086', '#2B0059', '#13804B', '#A15C00', '#16121A', '#C2342C'];
const left = (iso: string) => {
  const h = Math.max(0, Math.round((+new Date(iso) - Date.now()) / 3600e3));
  return h >= 1 ? `${h} soat qoldi` : 'tez orada o\'chadi';
};

/** Hamkor profili: rasm, ism, username, bio va storislar (mijozlar hamjamiyatda ko'radi) */
export function ProfileScreen() {
  const { user, venue, venues, signOut } = useSession();
  const [me, setMe] = useState<Me | null>(null);
  const [stories, setStories] = useState<Story[]>([]);
  const [form, setForm] = useState({ name: '', username: '', bio: '' });
  const [saving, setSaving] = useState(false);
  const [busyAvatar, setBusyAvatar] = useState(false);
  const [compose, setCompose] = useState(false);

  const load = useCallback(async () => {
    const [m, g] = await Promise.all([api<Me>('/social/me'), api<Group[]>('/social/stories').catch(() => [])]);
    setMe(m);
    setForm({ name: m.name, username: m.username, bio: m.bio || '' });
    setStories(g.find((x) => x.mine)?.items ?? []);
  }, []);
  useEffect(() => { load().catch((e) => Alert.alert('Profil yuklanmadi', e.message)); }, [load]);

  const changeAvatar = async () => {
    const img = await pickImage({ square: true, width: 600 });
    if (!img) return;
    setBusyAvatar(true);
    try { setMe(await api<Me>('/social/me', { method: 'PATCH', body: { avatar: img } })); }
    catch (e: any) { Alert.alert('Rasm saqlanmadi', e.message); }
    setBusyAvatar(false);
  };
  const save = async () => {
    setSaving(true);
    try {
      const body: Record<string, string> = { bio: form.bio };
      if (form.name.trim() !== me?.name) body.name = form.name.trim();
      if (form.username.trim() !== me?.username) body.username = form.username.trim();
      setMe(await api<Me>('/social/me', { method: 'PATCH', body }));
      Alert.alert('Saqlandi', 'Profil yangilandi');
    } catch (e: any) { Alert.alert('Saqlanmadi', e.message); }
    setSaving(false);
  };
  const remove = (id: string) => Alert.alert('Storisni o\'chirish', 'Bu storis mijozlarga boshqa ko\'rinmaydi.', [
    { text: 'Bekor', style: 'cancel' },
    { text: 'O\'chirish', style: 'destructive', onPress: async () => { await api(`/social/stories/${id}`, { method: 'DELETE' }).catch(() => null); load(); } },
  ]);

  if (!me) return <Screen kicker="Hisob" title="Profil"><ActivityIndicator color={c.orchid} style={{ marginTop: sp(4) }} /></Screen>;
  const dirty = form.name.trim() !== me.name || form.username.trim() !== me.username || form.bio !== (me.bio || '');

  return (
    <Screen kicker="Hisob" title="Profil">
      <Glass style={{ alignItems: 'center', paddingVertical: sp(3) }}>
        <Pressable onPress={changeAvatar} accessibilityRole="button" accessibilityLabel="Rasmni almashtirish">
          {me.avatar ? <Image source={{ uri: photoUri(me.avatar) }} style={s.avatar} /> : (
            <View style={[s.avatar, { backgroundColor: c.plum, alignItems: 'center', justifyContent: 'center' }]}>
              <T style={{ color: c.white, fontFamily: f.b, fontSize: 34 }}>{me.name.slice(0, 1).toUpperCase()}</T>
            </View>
          )}
          <View style={s.cam}>{busyAvatar ? <ActivityIndicator size="small" color={c.white} /> : <Ionicons name="camera" size={16} color={c.white} />}</View>
        </Pressable>
        <Row gap={6} style={{ marginTop: 12 }}>
          <T v="h2">{me.name}</T>
          <Ionicons name="shield-checkmark" size={18} color={c.orchid} />
        </Row>
        <T v="small">@{me.username}</T>
        <Row gap={8} style={{ marginTop: 10 }}>
          <Badge label="Hamkor" icon="business" />
          <Badge label={`${me.followers} obunachi`} icon="people" color={c.muted} />
        </Row>
      </Glass>

      <Section title="Storislar" right={<Button title="Qo'shish" icon="add" small onPress={() => setCompose(true)} />} />
      {stories.length === 0 ? (
        <Glass>
          <T v="strong">Hali storis yo'q</T>
          <T v="small" style={{ marginTop: 4 }}>Joyingiz rasmi, aksiya yoki tadbir haqida storis qo'ying — mijozlar Hamjamiyat bo'limida ko'radi. Storis 24 soat turadi.</T>
        </Glass>
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
          {stories.map((x) => (
            <View key={x.id} style={[s.story, { backgroundColor: x.bg }]}>
              {x.image && <Image source={{ uri: photoUri(x.image) }} style={StyleSheet.absoluteFill} />}
              {!!x.text && <T numberOfLines={4} style={s.storyText}>{x.text}</T>}
              <View style={s.storyFoot}>
                <Row gap={4}><Ionicons name="eye" size={13} color={c.white} /><T style={s.storyMeta}>{x.views ?? 0}</T></Row>
                <Row gap={4}><Ionicons name="heart" size={13} color="#FF6B81" /><T style={s.storyMeta}>{x.likes}</T></Row>
                <Pressable onPress={() => remove(x.id)} hitSlop={8} accessibilityLabel="O'chirish"><Ionicons name="trash" size={15} color={c.white} /></Pressable>
              </View>
              <T style={s.storyLeft}>{left(x.expiresAt)}</T>
            </View>
          ))}
        </ScrollView>
      )}

      <Section title="Ma'lumotlar" />
      <Glass>
        <Input label="Ko'rinadigan ism" value={form.name} onChangeText={(v) => setForm({ ...form, name: v })} maxLength={60} placeholder="Masalan: C Space Chilonzor" />
        <Input label="Username" value={form.username} onChangeText={(v) => setForm({ ...form, username: v.replace(/[^a-zA-Z0-9_.]/g, '').toLowerCase() })} maxLength={20} autoCapitalize="none" />
        <Input label="Bio" value={form.bio} onChangeText={(v) => setForm({ ...form, bio: v })} maxLength={160} multiline placeholder="Joyingiz haqida qisqacha" style={{ height: 84, textAlignVertical: 'top', paddingTop: 12 }} />
        <Button title="Saqlash" onPress={save} loading={saving} disabled={!dirty || form.name.trim().length < 2} />
      </Glass>

      <Section title="Hisob" />
      <Glass>
        <Info icon="call" label="Telefon" value={user?.phone ?? '—'} />
        <Info icon="business" label="Filiallar" value={`${venues.length} ta`} />
        <Info icon="location" label="Faol filial" value={venue?.name ?? '—'} last />
      </Glass>
      <Button title="Chiqish" kind="danger" style={{ marginTop: sp(2) }} onPress={() => Alert.alert('Chiqish', 'Hisobdan chiqasizmi?', [{ text: 'Bekor', style: 'cancel' }, { text: 'Chiqish', style: 'destructive', onPress: signOut }])} />

      <StoryComposer visible={compose} onClose={() => setCompose(false)} onDone={() => { setCompose(false); load(); }} />
    </Screen>
  );
}

function Info({ icon, label, value, last }: { icon: React.ComponentProps<typeof Ionicons>['name']; label: string; value: string; last?: boolean }) {
  return (
    <Row style={[{ paddingVertical: 12, justifyContent: 'space-between' }, !last && { borderBottomWidth: 1, borderBottomColor: c.line }]}>
      <Row gap={10}><Ionicons name={icon} size={18} color={c.orchid} /><T v="small">{label}</T></Row>
      <T v="strong" numberOfLines={1} style={{ flexShrink: 1, textAlign: 'right' }}>{value}</T>
    </Row>
  );
}

function StoryComposer({ visible, onClose, onDone }: { visible: boolean; onClose: () => void; onDone: () => void }) {
  const [image, setImage] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [bg, setBg] = useState(BGS[0]);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (!visible) { setImage(null); setText(''); setBg(BGS[0]); } }, [visible]);
  const publish = async () => {
    setBusy(true);
    try {
      await api('/social/stories', { method: 'POST', body: { image: image ?? undefined, text, bg } });
      onDone();
    } catch (e: any) { Alert.alert('Storis joylanmadi', e.message); }
    setBusy(false);
  };
  return (
    <Sheet visible={visible} onClose={onClose} title="Yangi storis">
      <Pressable onPress={async () => setImage(await pickImage({ width: 1080 }))} style={[s.preview, { backgroundColor: bg }]}>
        {image ? <Image source={{ uri: image }} style={StyleSheet.absoluteFill} resizeMode="cover" /> : (
          <View style={{ alignItems: 'center', gap: 6 }}>
            <Ionicons name="image" size={28} color={c.white} />
            <T style={{ color: c.white, fontFamily: f.s }}>Rasm tanlash</T>
          </View>
        )}
        {!!text && <T numberOfLines={3} style={[s.storyText, { fontSize: 16 }]}>{text}</T>}
      </Pressable>
      <TextInput value={text} onChangeText={setText} maxLength={300} placeholder="Matn (ixtiyoriy): aksiya, tadbir, yangilik…" placeholderTextColor={c.dim} style={s.textIn} multiline />
      {!image && (
        <Row gap={8} style={{ marginBottom: 14 }}>
          {BGS.map((x) => <Pressable key={x} onPress={() => setBg(x)} style={[s.dot, { backgroundColor: x }, bg === x && { borderColor: c.text }]} accessibilityLabel="Fon rangi" />)}
        </Row>
      )}
      <Row gap={10}>
        {image && <Button title="Rasmni olib tashlash" kind="ghost" small onPress={() => setImage(null)} />}
        <Button title="Joylash" icon="send" onPress={publish} loading={busy} disabled={!image && !text.trim()} style={{ flex: 1 }} />
      </Row>
    </Sheet>
  );
}

const s = StyleSheet.create({
  avatar: { width: 96, height: 96, borderRadius: 48 },
  cam: { position: 'absolute', right: 0, bottom: 0, width: 32, height: 32, borderRadius: 16, backgroundColor: c.plum, borderWidth: 3, borderColor: c.white, alignItems: 'center', justifyContent: 'center' },
  story: { width: 124, height: 200, borderRadius: 16, overflow: 'hidden', justifyContent: 'center', padding: 10 },
  storyText: { color: c.white, fontFamily: f.s, fontSize: 13, textAlign: 'center', textShadowColor: 'rgba(0,0,0,0.4)', textShadowRadius: 4 },
  storyFoot: { position: 'absolute', left: 8, right: 8, bottom: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: 'rgba(0,0,0,0.45)', borderRadius: 10, paddingHorizontal: 8, paddingVertical: 5 },
  storyMeta: { color: c.white, fontFamily: f.s, fontSize: 12 },
  storyLeft: { position: 'absolute', top: 8, left: 8, color: c.white, fontFamily: f.m, fontSize: 11, backgroundColor: 'rgba(0,0,0,0.35)', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, overflow: 'hidden' },
  preview: { height: 260, borderRadius: 18, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', marginBottom: 12, padding: 14 },
  textIn: { minHeight: 52, borderWidth: 1, borderColor: c.line, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12, fontFamily: f.r, fontSize: 15, color: c.text, marginBottom: 12 },
  dot: { width: 30, height: 30, borderRadius: 15, borderWidth: 2, borderColor: 'transparent' },
});
