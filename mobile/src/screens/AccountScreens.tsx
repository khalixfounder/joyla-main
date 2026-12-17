import { CardGrid } from '../components/CardGrid';
import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Animated, FlatList, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import { Input, ListItem, SectionTitle, Segment, ToggleRow } from '../components/more';
import { VenueCard } from '../components/VenueCard';
import { AddCardSheet } from '../components/AddCardSheet';
import { Badge, Button, Card, Chip, Empty, Header, IconName, Row, Screen, T } from '../components/ui';
import { ChatMsg, Lang, Notice } from '../data/types';
import { venues } from '../data/venues';
import { isActive, tierById } from '../logic/abonement';
import { DAY, HOUR, nowMs } from '../logic/clock';
import { ago, dateLabel, hhmm, som } from '../logic/rules';
import { useApp } from '../store/AppStore';
import { Route, useNav } from '../store/Nav';
import { colors, font, radius, space } from '../theme';

// ================================================================ Profil
export function ProfileScreen() {
  const app = useApp();
  const { user, abonement, balance, bookings, level, score, unread } = app;
  const nav = useNav();
  const mine = bookings.filter((b) => !b.guest);
  const visits = mine.filter((b) => b.status === 'checked_in' || b.status === 'completed').length;
  const noShows = mine.filter((b) => b.status === 'no_show').length;
  const hours = mine
    .filter((b) => b.status === 'checked_in' || b.status === 'completed')
    .reduce((a, b) => a + (+new Date(b.end) - +new Date(b.start)) / HOUR, 0);

  return (
    <Screen>
      <Pressable onPress={() => nav.push({ name: 'personal' })}>
        <Row>
          <Avatar uri={user?.avatar} name={user?.name} size={56} />
          <View style={{ marginLeft: 12, flex: 1 }}>
            <T v="h2">{user?.name}</T>
            <T v="small">
              {user?.phone} · {user?.city}
            </T>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.busy} />
        </Row>
      </Pressable>

      <Row style={{ marginTop: space(2) }}>
        <Stat label="Tashrif" value={String(visits)} />
        <Stat label="Soat ishladi" value={String(Math.round(hours))} />
        <Stat label="Davomat" value={String(score)} color={level.color} />
      </Row>

      <Card onPress={() => nav.goTab('abonement')} style={{ marginTop: space(2) }}>
        <Row>
          <Ionicons name="card" size={22} color={colors.primary} />
          <View style={{ flex: 1 }}>
            <T v="bodyStrong">{abonement && isActive(abonement) ? `Joyla ${tierById(abonement.tier).name}` : 'Abonement yo\'q'}</T>
            <T v="caption">{abonement && isActive(abonement) ? `${balance} kirish · ${dateLabel(new Date(abonement.end))} gacha` : 'Oyiga 225 000 so\'mdan'}</T>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.busy} />
        </Row>
      </Card>

      {noShows > 0 && (
        <Card style={{ marginTop: space(2), backgroundColor: '#FBE7E7', shadowOpacity: 0 }}>
          <T v="smallStrong" style={{ color: colors.danger }}>
            Kelmagan bronlar: {noShows}
          </T>
          <T v="caption" style={{ color: colors.text }}>
            Ketma-ket 3 marta kelmasangiz, 14 kun bron qilish cheklanadi.
          </T>
        </Card>
      )}

      <Card style={{ marginTop: space(2), padding: 0, paddingVertical: 4 }}>
        <ListItem icon="notifications-outline" label="Bildirishnomalar" badge={unread} onPress={() => nav.push({ name: 'notifications' })} />
        <ListItem icon="heart-outline" label="Sevimlilar va kutish ro'yxati" onPress={() => nav.push({ name: 'saved' })} />
        <ListItem icon="wallet-outline" label="Kirishlar tarixi" onPress={() => nav.push({ name: 'credits' })} />
        <ListItem icon="receipt-outline" label="To'lovlar va kartalar" onPress={() => nav.push({ name: 'payments' })} />
      </Card>

      <Card style={{ marginTop: space(2), padding: 0, paddingVertical: 4 }}>
        <ListItem icon="chatbubble-ellipses-outline" label="Joyla AI yordamchi" sub="24/7 javob · kerak bo'lsa operator ulanadi" onPress={() => nav.push({ name: 'chat' })} />
        <ListItem icon="help-buoy-outline" label="Ko'p so'raladigan savollar" onPress={() => nav.push({ name: 'help' })} />
        <ListItem icon="information-circle-outline" label="Joyla qanday ishlaydi" onPress={() => nav.push({ name: 'how' })} />
        <ListItem icon="settings-outline" label="Sozlamalar" onPress={() => nav.push({ name: 'settings' })} />
      </Card>


      <Button
        title="Chiqish"
        kind="ghost"
        style={{ marginTop: space(2) }}
        onPress={() =>
          Alert.alert('Chiqish', 'Hisobdan chiqasizmi?', [
            { text: 'Bekor', style: 'cancel' },
            { text: 'Chiqish', style: 'destructive', onPress: app.logout },
          ])
        }
      />
      <T v="caption" style={{ textAlign: 'center' }}>
        Joyla
      </T>
    </Screen>
  );
}

function Avatar({ uri, name, size }: { uri?: string; name?: string; size: number }) {
  const st = { width: size, height: size, borderRadius: size / 2 };
  if (uri) return <Image source={{ uri }} style={[st, { backgroundColor: colors.border }]} />;
  return (
    <View style={[s.avatar, st]}>
      <T style={{ color: colors.white, fontFamily: font.bold, fontSize: size * 0.4 }}>{(name || '?').slice(0, 1).toUpperCase()}</T>
    </View>
  );
}

/** Galereyadan rasm tanlash: kvadratga kesiladi, 256px JPEG ga kichraytiriladi */
async function pickAvatar(): Promise<string | null> {
  if (Platform.OS !== 'web') {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Ruxsat kerak', 'Rasm tanlash uchun galereyaga ruxsat bering.');
      return null;
    }
  }
  const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 1 });
  if (res.canceled || !res.assets?.[0]) return null;
  const a = res.assets[0];
  const side = Math.min(a.width || 256, a.height || 256);
  const actions: ImageManipulator.Action[] = [];
  if (a.width && a.height && a.width !== a.height) {
    actions.push({ crop: { originX: (a.width - side) / 2, originY: (a.height - side) / 2, width: side, height: side } });
  }
  actions.push({ resize: { width: 256, height: 256 } });
  const out = await ImageManipulator.manipulateAsync(a.uri, actions, { compress: 0.7, format: ImageManipulator.SaveFormat.JPEG, base64: true });
  return out.base64 ? `data:image/jpeg;base64,${out.base64}` : null;
}

function AvatarEditor() {
  const { user, updateProfile } = useApp();
  const [busy, setBusy] = useState(false);
  const change = async () => {
    try {
      const data = await pickAvatar();
      if (!data) return;
      setBusy(true);
      const r = await updateProfile({ avatar: data });
      if (!r.ok) Alert.alert('Xato', r.error);
    } catch {
      Alert.alert('Xato', 'Rasmni yuklab bo\'lmadi');
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    setBusy(true);
    const r = await updateProfile({ avatar: undefined });
    setBusy(false);
    if (!r.ok) Alert.alert('Xato', r.error);
  };
  return (
    <View style={{ alignItems: 'center', marginBottom: space(2) }}>
      <Pressable onPress={change} disabled={busy} style={({ pressed }) => [{ opacity: pressed ? 0.85 : 1 }]}>
        <Avatar uri={user?.avatar} name={user?.name} size={96} />
        <View style={s.camBadge}>
          {busy ? <ActivityIndicator size="small" color={colors.white} /> : <Ionicons name="camera" size={16} color={colors.white} />}
        </View>
      </Pressable>
      <Row gap={16} style={{ marginTop: 10 }}>
        <Pressable onPress={change} disabled={busy} hitSlop={8}>
          <T v="smallStrong" style={{ color: colors.primary }}>{user?.avatar ? 'Rasmni almashtirish' : 'Rasm qo\'yish'}</T>
        </Pressable>
        {!!user?.avatar && (
          <Pressable onPress={remove} disabled={busy} hitSlop={8}>
            <T v="smallStrong" style={{ color: colors.danger }}>O'chirish</T>
          </Pressable>
        )}
      </Row>
    </View>
  );
}

function Stat({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <View style={s.stat}>
      <T style={{ fontFamily: font.bold, fontSize: 22, color: color ?? colors.primary }}>{value}</T>
      <T v="caption">{label}</T>
    </View>
  );
}

// ================================================================ Bildirishnomalar (TZ 15)
const noticeIcon: Record<Notice['kind'], IconName> = {
  booking: 'calendar-outline',
  payment: 'card-outline',
  credit: 'wallet-outline',
  abonement: 'ribbon-outline',
  system: 'information-circle-outline',
  support: 'chatbubble-outline',
};

export function NotificationsScreen() {
  const { notices, markAllRead } = useApp();
  const nav = useNav();
  useEffect(() => {
    const t = setTimeout(markAllRead, 1500);
    return () => clearTimeout(t);
  }, []);
  return (
    <Screen header={<Header title="Bildirishnomalar" />}>
      {notices.length === 0 ? (
        <Empty icon="notifications-outline" title="Hozircha xabar yo'q" text="Bron, to'lov va abonement haqidagi xabarlar shu yerda va Telegram'da." />
      ) : (
        <View style={{ gap: 10 }}>
          {notices.map((n) => (
            <Card
              key={n.id}
              onPress={n.bookingId ? () => nav.push({ name: 'booking-detail', bookingId: n.bookingId! }) : n.kind === 'support' ? () => nav.push({ name: 'chat' }) : undefined}
              style={!n.read ? { borderLeftWidth: 3, borderLeftColor: colors.accent } : undefined}
            >
              <Row style={{ alignItems: 'flex-start' }}>
                <View style={s.nIcon}>
                  <Ionicons name={noticeIcon[n.kind]} size={18} color={colors.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Row style={{ justifyContent: 'space-between' }}>
                    <T v="smallStrong" style={{ flex: 1 }}>
                      {n.title}
                    </T>
                    <T v="caption">{ago(n.at)}</T>
                  </Row>
                  <T v="small" style={{ marginTop: 2 }}>
                    {n.body}
                  </T>
                </View>
              </Row>
            </Card>
          ))}
        </View>
      )}
    </Screen>
  );
}

// ================================================================ Chat (TZ 14, ekran 19) — Joyla AI yordamchi
const quickReplies: [string, IconName][] = [
  ['Bronlarim qachon?', 'calendar-outline'],
  ['Bronni bekor qilmoqchiman', 'close-circle-outline'],
  ["Joyga qanday boraman?", 'navigate-outline'],
  ['Kirishlarim qancha qoldi?', 'ticket-outline'],
  ["To'lov o'tmadi", 'card-outline'],
  ["Yaqin bo'sh joy top", 'location-outline'],
];
const skills: [string, string, IconName, string][] = [
  ['Bronlar', 'vaqt, bekor qilish', 'calendar', 'Bronlarim qachon?'],
  ['Yo\'l', 'navigator, taksi', 'navigate', 'Joyga qanday boraman?'],
  ['Kirishlar', 'balans, abonement', 'ticket', 'Kirishlarim qancha qoldi?'],
  ['Joy topish', 'eng yaqinlari', 'location', "Yaqin bo'sh joy top"],
];

function AiAvatar({ size = 30 }: { size?: number }) {
  return (
    <LinearGradient colors={['#A23BB0', '#5B1466']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center' }}>
      <Ionicons name="sparkles" size={size * 0.5} color="#fff" />
    </LinearGradient>
  );
}

function Typing() {
  const a = useRef([0, 1, 2].map(() => new Animated.Value(0.3))).current;
  useEffect(() => {
    const loops = a.map((v, i) =>
      Animated.loop(Animated.sequence([Animated.delay(i * 160), Animated.timing(v, { toValue: 1, duration: 320, useNativeDriver: true }), Animated.timing(v, { toValue: 0.3, duration: 320, useNativeDriver: true }), Animated.delay((2 - i) * 160)])),
    );
    loops.forEach((l) => l.start());
    return () => loops.forEach((l) => l.stop());
  }, []);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
      <AiAvatar size={28} />
      <View style={[s.bubble, s.op, { flexDirection: 'row', gap: 5, paddingVertical: 14 }]}>
        {a.map((v, i) => <Animated.View key={i} style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: colors.primary, opacity: v }} />)}
      </View>
    </View>
  );
}

export function ChatScreen() {
  const { chat, sendChat, ticket } = useApp();
  const nav = useNav();
  const [text, setText] = useState('');
  const listRef = useRef<FlatList>(null);
  const send = (t: string) => {
    if (!t.trim()) return;
    Haptics.selectionAsync().catch(() => {});
    sendChat(t.trim());
    setText('');
  };
  const last = chat[chat.length - 1];
  const typing = !!last && last.from === 'me' && nowMs() - +new Date(last.at) < 8000;
  useEffect(() => {
    setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 60);
  }, [chat.length, typing]);
  const act = (a: NonNullable<ChatMsg['actions']>[number]) => {
    Haptics.selectionAsync().catch(() => {});
    if (a.tab) nav.goTab(a.tab);
    else if (a.to) nav.push(a.to as Route);
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.white }} edges={['top', 'bottom']}>
      <View style={s.aiHead}>
        <Pressable onPress={nav.pop} hitSlop={10} style={{ padding: 4 }}><Ionicons name="chevron-back" size={24} color={colors.primary} /></Pressable>
        <AiAvatar size={42} />
        <View style={{ flex: 1 }}>
          <Row gap={6}>
            <T v="bodyStrong">Joyla AI</T>
            <View style={s.aiTag}><T style={{ fontFamily: font.bold, fontSize: 10, color: colors.primary }}>24/7</T></View>
          </Row>
          <Row gap={5}>
            <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: colors.free }} />
            <T v="caption" style={{ color: typing ? colors.primary : colors.textMuted }}>{typing ? 'yozmoqda…' : 'onlayn'}</T>
          </Row>
        </View>
        {ticket ? <View style={s.ticketPill}><T style={{ fontFamily: font.semibold, fontSize: 11.5, color: colors.textMuted }}>#T-{ticket}</T></View> : null}
        <Pressable onPress={() => nav.push({ name: 'help' })} hitSlop={8} style={s.headIcon}><Ionicons name="help-circle-outline" size={22} color={colors.primary} /></Pressable>
      </View>
      <LinearGradient colors={['#F7F2F9', '#F1EAF5', '#F8F4FA']} style={{ flex: 1 }}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }} keyboardVerticalOffset={0}>
          <FlatList
            ref={listRef}
            data={chat}
            keyExtractor={(m) => m.id}
            contentContainerStyle={{ padding: space(2), gap: 10, flexGrow: 1 }}
            ListHeaderComponent={
              <View style={{ marginBottom: space(1) }}>
                <LinearGradient colors={['#5B1466', '#7C2086', '#9B3AA8']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.aiHero}>
                  <Row gap={10}>
                    <View style={s.heroIcon}><Ionicons name="sparkles" size={20} color="#fff" /></View>
                    <View style={{ flex: 1 }}>
                      <T style={{ fontFamily: font.bold, fontSize: 17, color: '#fff' }}>Salom! Men Joyla AI</T>
                      <T style={{ fontFamily: font.regular, fontSize: 13, color: 'rgba(255,255,255,0.8)', marginTop: 2 }}>Bronlaringiz va kirishlaringizni bilaman — darhol javob beraman. Murakkab masalada operator ulanadi.</T>
                    </View>
                  </Row>
                  <View style={s.skillGrid}>
                    {skills.map(([t1, t2, ic, q]) => (
                      <Pressable key={t1} onPress={() => send(q)} style={s.skill}>
                        <View style={s.skillIcon}><Ionicons name={ic} size={16} color="#fff" /></View>
                        <View style={{ flex: 1 }}>
                          <T style={{ fontFamily: font.semibold, fontSize: 13.5, color: '#fff' }}>{t1}</T>
                          <T style={{ fontFamily: font.regular, fontSize: 11.5, color: 'rgba(255,255,255,0.72)' }} numberOfLines={1}>{t2}</T>
                        </View>
                      </Pressable>
                    ))}
                  </View>
                </LinearGradient>
              </View>
            }
            ListFooterComponent={typing ? <Typing /> : undefined}
            renderItem={({ item }) => {
              const me = item.from === 'me';
              if (me)
                return (
                  <LinearGradient colors={['#93309F', '#6E1B7A']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[s.bubble, s.me]}>
                    <T v="body" style={{ color: colors.white }}>{item.text}</T>
                    <Row gap={3} style={{ alignSelf: 'flex-end', marginTop: 2 }}>
                      <T v="caption" style={{ color: 'rgba(255,255,255,0.75)' }}>{hhmm(new Date(item.at))}</T>
                      <Ionicons name="checkmark-done" size={13} color="rgba(255,255,255,0.85)" />
                    </Row>
                  </LinearGradient>
                );
              const bot = item.from === 'bot';
              return (
                <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
                  {bot ? <AiAvatar size={28} /> : <View style={s.opAvatar}><T style={{ fontFamily: font.bold, fontSize: 12, color: '#fff' }}>M</T></View>}
                  <View style={{ maxWidth: '84%', flexShrink: 1 }}>
                    <View style={[s.bubble, s.op, { maxWidth: '100%' }]}>
                      <T v="caption" style={{ marginBottom: 2, color: bot ? colors.primary : '#15834D', fontFamily: font.semibold }}>{bot ? 'Joyla AI' : 'Operator Madina'}</T>
                      <T v="body" style={{ color: colors.text }}>{item.text}</T>
                      <T v="caption" style={{ color: colors.textMuted, alignSelf: 'flex-end', marginTop: 2 }}>{hhmm(new Date(item.at))}</T>
                    </View>
                    {!!item.actions?.length && (
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
                        {item.actions.map((a: NonNullable<ChatMsg["actions"]>[number]) => (
                          <Pressable key={a.label} onPress={() => act(a)} style={s.actBtn}>
                            <Ionicons name={(a.icon + '-outline') as IconName} size={15} color={colors.primary} />
                            <T style={{ fontFamily: font.semibold, fontSize: 13, color: colors.primary }}>{a.label}</T>
                            <Ionicons name="chevron-forward" size={13} color={colors.primary} />
                          </Pressable>
                        ))}
                      </View>
                    )}
                  </View>
                </View>
              );
            }}
          />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: space(2), gap: 8, paddingBottom: 10 }} style={{ flexGrow: 0 }}>
            {quickReplies.map(([q, ic]) => (
              <Pressable key={q} onPress={() => send(q)} style={s.qr}>
                <Ionicons name={ic} size={15} color={colors.primary} />
                <T style={{ fontFamily: font.medium, fontSize: 13, color: colors.text }}>{q}</T>
              </Pressable>
            ))}
          </ScrollView>
          <View style={s.composer}>
            <View style={s.composerPill}>
              <Ionicons name="sparkles-outline" size={18} color={colors.primary} />
              <TextInput
                value={text}
                onChangeText={setText}
                placeholder="Joyla AI'dan so'rang…"
                placeholderTextColor={colors.textMuted}
                style={s.composerInput}
                multiline
                {...(Platform.OS === 'web' ? ({ onKeyPress: (e: { nativeEvent: { key: string; shiftKey?: boolean }; preventDefault: () => void }) => { if (e.nativeEvent.key === 'Enter' && !e.nativeEvent.shiftKey) { e.preventDefault(); send(text); } } } as object) : {})}
              />
            </View>
            <Pressable accessibilityLabel="Yuborish" onPress={() => send(text)} disabled={!text.trim()} style={{ opacity: text.trim() ? 1 : 0.45 }}>
              <LinearGradient colors={['#A23BB0', '#6E1B7A']} style={s.send}><Ionicons name="arrow-up" size={20} color={colors.white} /></LinearGradient>
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </LinearGradient>
    </SafeAreaView>
  );
}

// ================================================================ FAQ (TZ 14.5)
const faq: [string, string][] = [
  ['Abonement qanday ishlaydi?', 'Tarif (Start, Pro, Business) va muddat (1–12 oy) tanlaysiz. Har 30 kunda kirishlar qo\'shiladi, ular bilan istalgan hamkor joyini bron qilasiz.'],
  ['Bronni qanday bekor qilaman?', '"Bronlar" → bronni oching → "Bronni bekor qilish". 24 soatdan oldin — to\'liq qaytadi, 2 soatdan kam qolganda — qaytmaydi.'],
  ['Kirish qachon yonadi?', 'Har davr kirishlari davr tugagach yana 30 kun amal qiladi. Muzlatish paytida muddat ham uzayadi.'],
  ['Muzlatish qanday ishlaydi?', '3 oylikdan boshlab muzlatish kunlari bor. Kamida 7 kunga. Shu kunlar abonement va kirishlar muddatiga qo\'shiladi.'],
  ['Joyga qanday kiraman?', 'Bron sahifasidagi QR kodni qabulxonada ko\'rsating. QR har 30 soniyada yangilanadi — skrinshot ishlamaydi.'],
  ['To\'lov o\'tmadi, nima qilay?', 'Joy 15 daqiqa saqlanadi. Boshqa karta yoki Click/Payme bilan urinib ko\'ring.'],
  ['Kelsam, joy bo\'lmasa-chi?', 'Chatda "Joyga keldim, joy yo\'q" deb yozing. 1 soat ichida yaqin muqobil joy beramiz yoki to\'liq qaytaramiz.'],
  ['Nega bir joyga tashrif limiti bor?', 'Har hamkorda abonement uchun joylar soni cheklangan. Limit har 30 kunda yangilanadi, tarmoqdagi boshqa joylar ochiq.'],
];

export function HelpScreen() {
  const nav = useNav();
  const [open, setOpen] = useState<number | null>(0);
  return (
    <Screen header={<Header title="Yordam" />}>
      <Card style={{ backgroundColor: colors.primaryDark }}>
        <T style={{ color: colors.white, fontFamily: font.semibold, fontSize: 18 }}>Javob topmadingizmi?</T>
        <T style={{ color: 'rgba(255,255,255,0.75)', fontFamily: font.regular, fontSize: 13, marginTop: 4 }}>Operator 10 daqiqada javob beradi · Telegram bot 24/7</T>
        <Button title="Chatga yozish" icon="chatbubble-ellipses" style={{ marginTop: space(2), height: 44, backgroundColor: colors.accent }} onPress={() => nav.push({ name: 'chat' })} />
      </Card>
      <SectionTitle title="Ko'p so'raladigan savollar" />
      <View style={{ gap: 10 }}>
        {faq.map(([q, a], i) => (
          <Card key={q} onPress={() => setOpen(open === i ? null : i)}>
            <Row>
              <T v="bodyStrong" style={{ flex: 1 }}>
                {q}
              </T>
              <Ionicons name={open === i ? 'chevron-up' : 'chevron-down'} size={18} color={colors.textMuted} />
            </Row>
            {open === i && (
              <T v="small" style={{ marginTop: 8, color: colors.text }}>
                {a}
              </T>
            )}
          </Card>
        ))}
      </View>
    </Screen>
  );
}

// ================================================================ Sozlamalar (ekran 41)
export function SettingsScreen() {
  const app = useApp();
  const { settings, setSettings, online, lastSync, sync } = app;
  const langs: [Lang, string][] = [
    ['uz', 'O\'zbekcha'],
    ['ru', 'Русский'],
    ['en', 'English'],
  ];
  return (
    <Screen header={<Header title="Sozlamalar" />}>
      <SectionTitle title="Til" />
      <Segment
        items={langs}
        value={settings.lang}
        onChange={(l) => {
          setSettings({ lang: l });
          if (l !== 'uz') Alert.alert('Til', 'Rus va ingliz tarjimasi tayyorlanmoqda. Hozircha o\'zbekcha.');
        }}
      />

      <SectionTitle title="Bildirishnomalar" />
      <Card style={{ paddingVertical: 4 }}>
        <ToggleRow label="Telegram bot" sub="Bron, to'lov, eslatmalar" value={settings.notifTelegram} onChange={(v) => setSettings({ notifTelegram: v })} />
        <ToggleRow label="SMS" sub="Kod va muhim holatlar (o'chirib bo'lmaydi)" value={true} onChange={() => Alert.alert('SMS', 'Muhim xabarlar (bron bekor bo\'ldi) doim SMS bilan keladi.')} />
        <ToggleRow label="Email" sub="Chek va oylik hisobot" value={settings.notifEmail} onChange={(v) => setSettings({ notifEmail: v })} />
        <ToggleRow label="Aksiya va yangiliklar" sub="22:00–08:00 da yuborilmaydi" value={settings.marketing} onChange={(v) => setSettings({ marketing: v })} />
      </Card>

      <SectionTitle title="Maxfiylik" />
      <Card style={{ paddingVertical: 4 }}>
        <ToggleRow label="Telefonimni hamkorga ko'rsatish" sub="Faqat bron uchun" value={settings.shareContact} onChange={(v) => setSettings({ shareContact: v })} />
      </Card>

      <SectionTitle title="Server ulanishi" />
      <Card>
        <Row>
          <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: online ? colors.free : colors.danger, marginRight: 8 }} />
          <T v="body" style={{ flex: 1 }}>{online ? 'Onlayn — ma\'lumotlar serverdan' : 'Oflayn — oxirgi saqlangan holat'}</T>
        </Row>
        <T v="caption">Oxirgi sinxron: {lastSync ? `${dateLabel(new Date(lastSync))} ${hhmm(new Date(lastSync))}` : '—'}</T>
        <Row style={{ flexWrap: 'wrap', marginTop: 10 }}>
          <Chip label="Hozir yangilash" icon="refresh" onPress={() => sync()} />
        </Row>
      </Card>
    </Screen>
  );
}

// ================================================================ Shaxsiy ma'lumotlar (ekran 42, TZ 19.5)
export function PersonalScreen() {
  const { user, updateProfile, deleteAccount } = useApp();
  const nav = useNav();
  const [name, setName] = useState(user?.name ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  return (
    <Screen
      header={<Header title="Shaxsiy ma'lumotlar" />}
      footer={
        <Button
          title="Saqlash"
          disabled={name.trim().length < 2}
          onPress={async () => {
            const r = await updateProfile({ name: name.trim(), email: email.trim() || undefined });
            if (!r.ok) return Alert.alert('Xato', r.error);
            nav.pop();
          }}
        />
      }
    >
      <AvatarEditor />
      <Input label="Ism" icon="person-outline" value={name} onChangeText={setName} />
      <Input label="Telefon (o'zgartirish — operator orqali)" icon="call-outline" value={user?.phone} editable={false} />
      <Input label="Email (ixtiyoriy, chek uchun)" icon="mail-outline" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" />
      <Input label="Shahar" icon="location-outline" value={user?.city} editable={false} />

      <SectionTitle title="Huquqlaringiz" />
      <Card style={{ padding: 0, paddingVertical: 4 }}>
        <ListItem icon="eye-outline" label="Ma'lumotlarimni ko'rish" sub="Profil, bronlar va to'lovlar tarixi — darhol" onPress={() => nav.push({ name: 'payments' })} />
        <ListItem icon="download-outline" label="Nusxasini olish" sub="Email'ga yuboriladi" onPress={() => Alert.alert('So\'rov qabul qilindi', 'Ma\'lumotlar nusxasi 3 ish kunida emailga yuboriladi.')} />
        <ListItem
          icon="trash-outline"
          danger
          label="Hisobni o'chirish"
          sub="30 kun ichida anonimlashtiriladi"
          onPress={() =>
            Alert.alert('Hisobni o\'chirish', 'Shaxsiy ma\'lumotlar 30 kun ichida anonimlashtiriladi. Moliyaviy yozuvlar qonun bo\'yicha 5 yil saqlanadi. Faol abonement bekor bo\'ladi.', [
              { text: 'Bekor', style: 'cancel' },
              { text: 'O\'chirish', style: 'destructive', onPress: async () => { const r = await deleteAccount(); if (!r.ok) Alert.alert('Xato', r.error); } },
            ])
          }
        />
      </Card>
    </Screen>
  );
}

// ================================================================ Sevimlilar va kutish ro'yxati (ekran 20)
export function SavedScreen() {
  const { favorites, waitlist, toggleWaitlist } = useApp();
  const [tab, setTab] = useState<'fav' | 'wait'>('fav');
  const list = venues.filter((v) => (tab === 'fav' ? favorites : waitlist).includes(v.id));
  return (
    <Screen header={<Header title="Saqlanganlar" />}>
      <Segment
        items={[
          ['fav', `Sevimlilar (${favorites.length})`],
          ['wait', `Kutish ro'yxati (${waitlist.length})`],
        ]}
        value={tab}
        onChange={setTab}
      />
      <View style={{ gap: space(1.5), marginTop: space(2) }}>
        {list.length === 0 ? (
          <Empty
            icon={tab === 'fav' ? 'heart-outline' : 'notifications-outline'}
            title={tab === 'fav' ? 'Sevimli joy yo\'q' : 'Kutish ro\'yxati bo\'sh'}
            text={tab === 'fav' ? 'Joy kartasidagi ♡ ni bosing.' : 'Band joyda "Joy bo\'shasa xabar bering" ni bosing — bo\'shashi bilan Telegram\'ga xabar keladi.'}
          />
        ) : (
          <CardGrid>{list.map((v) => (
            <View key={v.id}>
              <VenueCard venue={v} />
              {tab === 'wait' && <Button title="Ro'yxatdan chiqish" kind="ghost" onPress={() => toggleWaitlist(v.id)} />}
            </View>
          ))}</CardGrid>
        )}
      </View>
    </Screen>
  );
}

// ================================================================ To'lovlar
export function PaymentsScreen() {
  const { payments, cards, removeCard } = useApp();
  const [adding, setAdding] = useState(false);
  return (
    <Screen header={<Header title="To'lovlar va kartalar" />}>
      <SectionTitle title="Kartalarim" action="+ Karta qo'shish" onAction={() => setAdding(true)} />
      <Card style={{ padding: 0, paddingVertical: 4 }}>
        {cards.length === 0 ? (
          <T v="small" style={{ padding: space(2) }}>
            Hali karta ulanmagan. Uzcard, Humo yoki Visa kartangizni bir marta ulang — keyin bir tegishda to'laysiz.
          </T>
        ) : (
          cards.map((c) => (
            <ListItem
              key={c.id}
              icon="card-outline"
              label={`${c.brand} ${c.mask}`}
              sub={`${c.exp ? `Muddati ${c.exp} · ` : ''}Token · raqam Joyla'da saqlanmaydi`}
              right={
                <Pressable onPress={() => removeCard(c.id)} hitSlop={8}>
                  <Ionicons name="trash-outline" size={18} color={colors.danger} />
                </Pressable>
              }
            />
          ))
        )}
      </Card>
      <Button title="Karta qo'shish" kind="ghost" icon="add-circle-outline" onPress={() => setAdding(true)} style={{ marginTop: space(1.5) }} />
      <AddCardSheet visible={adding} onClose={() => setAdding(false)} />
      <SectionTitle title="Tarix" />
      <Card style={{ paddingVertical: 4 }}>
        {payments.length === 0 ? (
          <T v="small" style={{ paddingVertical: 12 }}>
            To'lovlar yo'q
          </T>
        ) : (
          payments.map((p, i) => (
            <Row key={p.id} style={[s.tr, i === 0 && { borderTopWidth: 0 }]}>
              <Ionicons
                name={p.status === 'success' ? 'checkmark-circle' : p.status === 'failed' ? 'close-circle' : 'return-down-back'}
                size={18}
                color={p.status === 'success' ? colors.free : p.status === 'failed' ? colors.danger : colors.textMuted}
              />
              <View style={{ flex: 1 }}>
                <T v="small" style={{ color: colors.text }}>
                  {p.purpose}
                </T>
                <T v="caption">
                  {p.provider} · {ago(p.at)}
                </T>
              </View>
              <T v="smallStrong" style={{ color: p.amount < 0 ? colors.free : colors.text }}>
                {p.amount < 0 ? `+${som(-p.amount)}` : som(p.amount)}
              </T>
            </Row>
          ))
        )}
      </Card>
    </Screen>
  );
}

const s = StyleSheet.create({
  camBadge: { position: 'absolute', right: 0, bottom: 0, width: 32, height: 32, borderRadius: 16, backgroundColor: colors.primary, borderWidth: 3, borderColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  avatar: { width: 56, height: 56, borderRadius: 28, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  stat: { flex: 1, backgroundColor: colors.white, borderRadius: radius.card, paddingVertical: 12, alignItems: 'center', borderWidth: 1, borderColor: colors.border },
  nIcon: { width: 36, height: 36, borderRadius: 10, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  bubble: { maxWidth: '82%', paddingHorizontal: 13, paddingVertical: 9, borderRadius: 18 },
  me: { alignSelf: 'flex-end', borderBottomRightRadius: 6 },
  op: { alignSelf: 'flex-start', backgroundColor: colors.white, borderBottomLeftRadius: 6, shadowColor: '#3B1046', shadowOpacity: 0.07, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 1 },
  aiHead: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: space(1.5), paddingVertical: 10, backgroundColor: colors.white, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  aiTag: { backgroundColor: colors.primarySoft, borderRadius: 6, paddingHorizontal: 5, paddingVertical: 1 },
  ticketPill: { backgroundColor: colors.bg, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 4 },
  headIcon: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  aiHero: { borderRadius: 22, padding: 16 },
  heroIcon: { width: 40, height: 40, borderRadius: 13, backgroundColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center' },
  skillGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14 },
  skill: { flexGrow: 1, flexBasis: '46%', flexDirection: 'row', alignItems: 'center', gap: 9, backgroundColor: 'rgba(255,255,255,0.12)', borderRadius: 14, padding: 10, borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)' },
  skillIcon: { width: 30, height: 30, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' },
  opAvatar: { width: 28, height: 28, borderRadius: 14, backgroundColor: '#15834D', alignItems: 'center', justifyContent: 'center' },
  actBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: colors.white, borderRadius: 14, paddingHorizontal: 11, paddingVertical: 8, borderWidth: 1, borderColor: '#E7D6EC' },
  qr: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.white, borderRadius: 18, paddingHorizontal: 12, paddingVertical: 8, borderWidth: 1, borderColor: '#EADDEF' },
  composer: { flexDirection: 'row', alignItems: 'flex-end', paddingHorizontal: space(1.5), paddingTop: 8, paddingBottom: 10, gap: 8, backgroundColor: 'rgba(255,255,255,0.92)', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  composerPill: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 46, borderRadius: 23, backgroundColor: colors.white, borderWidth: 1, borderColor: '#E6D9EB', paddingLeft: 14, paddingRight: 8 },
  composerInput: { flex: 1, maxHeight: 120, paddingTop: 12, paddingBottom: 12, fontFamily: font.regular, fontSize: 15, color: colors.text, ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : {}) },
  send: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  tr: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderTopWidth: 1, borderTopColor: colors.border, gap: 10 },
});
