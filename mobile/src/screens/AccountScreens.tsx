import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useRef, useState } from 'react';
import { Alert, FlatList, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Input, ListItem, SectionTitle, Segment, ToggleRow } from '../components/more';
import { VenueCard } from '../components/VenueCard';
import { AddCardSheet } from '../components/AddCardSheet';
import { Badge, Button, Card, Chip, Empty, Header, IconName, Row, Screen, T } from '../components/ui';
import { Lang, Notice } from '../data/types';
import { venues } from '../data/venues';
import { isActive, tierById } from '../logic/abonement';
import { DAY, HOUR, nowMs } from '../logic/clock';
import { ago, dateLabel, hhmm, som } from '../logic/rules';
import { API } from '../api';
import { useApp } from '../store/AppStore';
import { useNav } from '../store/Nav';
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
          <View style={s.avatar}>
            <T style={{ color: colors.white, fontFamily: font.bold, fontSize: 22 }}>{user?.name.slice(0, 1).toUpperCase()}</T>
          </View>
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
            <T v="caption">{abonement && isActive(abonement) ? `${balance} kredit · ${dateLabel(new Date(abonement.end))} gacha` : 'Oyiga 225 000 so\'mdan'}</T>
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
        <ListItem icon="wallet-outline" label="Kreditlar tarixi" onPress={() => nav.push({ name: 'credits' })} />
        <ListItem icon="receipt-outline" label="To'lovlar va kartalar" onPress={() => nav.push({ name: 'payments' })} />
      </Card>

      <Card style={{ marginTop: space(2), padding: 0, paddingVertical: 4 }}>
        <ListItem icon="chatbubble-ellipses-outline" label="Operator bilan chat" sub="Har kuni 09:00–22:00" onPress={() => nav.push({ name: 'chat' })} />
        <ListItem icon="help-buoy-outline" label="Ko'p so'raladigan savollar" onPress={() => nav.push({ name: 'help' })} />
        <ListItem icon="information-circle-outline" label="Joyla qanday ishlaydi" onPress={() => nav.push({ name: 'how' })} />
        <ListItem icon="settings-outline" label="Sozlamalar" onPress={() => nav.push({ name: 'settings' })} />
      </Card>


      <Button
        title="Chiqish"
        kind="ghost"
        style={{ marginTop: space(2) }}
        onPress={() =>
          Alert.alert('Chiqish', 'Demo ma\'lumotlar o\'chadi.', [
            { text: 'Bekor', style: 'cancel' },
            { text: 'Chiqish', style: 'destructive', onPress: app.logout },
          ])
        }
      />
      <T v="caption" style={{ textAlign: 'center' }}>
        Joyla 0.2 · prototip
      </T>
    </Screen>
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

// ================================================================ Chat (TZ 14, ekran 19)
const quickReplies = ['Bronni bekor qilmoqchiman', 'Joyga keldim, joy yo\'q', 'To\'lov o\'tmadi', 'Kredit qachon yonadi?'];

export function ChatScreen() {
  const { chat, sendChat, ticket } = useApp();
  const nav = useNav();
  const [text, setText] = useState('');
  const listRef = useRef<FlatList>(null);
  const send = (t: string) => {
    if (!t.trim()) return;
    sendChat(t.trim());
    setText('');
  };
  useEffect(() => {
    setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 50);
  }, [chat.length]);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top', 'bottom']}>
      <Header title={ticket ? `Yordam · #T-${ticket}` : 'Yordam'} />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }} keyboardVerticalOffset={0}>
        <FlatList
          ref={listRef}
          data={chat}
          keyExtractor={(m) => m.id}
          contentContainerStyle={{ padding: space(2), gap: 8, flexGrow: 1 }}
          ListHeaderComponent={
            <Card style={{ marginBottom: space(1), backgroundColor: colors.primarySoft, shadowOpacity: 0 }}>
              <T v="smallStrong">Operator 10 daqiqa ichida javob beradi</T>
              <T v="caption">Har kuni 09:00–22:00. Bron 2 soatdan kam qolgan favqulodda holatda — navbatchi operator.</T>
            </Card>
          }
          renderItem={({ item }) => {
            const me = item.from === 'me';
            return (
              <View style={[s.bubble, me ? s.me : s.op]}>
                {!me && (
                  <T v="caption" style={{ marginBottom: 2, color: colors.primary }}>
                    {item.from === 'bot' ? 'Joyla bot' : 'Operator Madina'}
                  </T>
                )}
                <T v="body" style={{ color: me ? colors.white : colors.text }}>
                  {item.text}
                </T>
                <T v="caption" style={{ color: me ? 'rgba(255,255,255,0.7)' : colors.textMuted, alignSelf: 'flex-end', marginTop: 2 }}>
                  {hhmm(new Date(item.at))}
                </T>
              </View>
            );
          }}
        />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: space(2), gap: 8, paddingBottom: 8 }} style={{ flexGrow: 0 }}>
          {quickReplies.map((q) => (
            <Chip key={q} label={q} onPress={() => send(q)} />
          ))}
          <Chip label="FAQ" icon="help-circle-outline" onPress={() => nav.push({ name: 'help' })} />
        </ScrollView>
        <View style={s.composer}>
          <TextInput value={text} onChangeText={setText} placeholder="Xabar yozing..." placeholderTextColor={colors.busy} style={s.composerInput} multiline />
          <Pressable onPress={() => send(text)} style={[s.send, !text.trim() && { opacity: 0.4 }]}>
            <Ionicons name="send" size={18} color={colors.white} />
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

// ================================================================ FAQ (TZ 14.5)
const faq: [string, string][] = [
  ['Abonement qanday ishlaydi?', 'Tarif (Start, Pro, Business) va muddat (1–12 oy) tanlaysiz. Har 30 kunda kreditlar qo\'shiladi, ular bilan istalgan hamkor joyini bron qilasiz.'],
  ['Bronni qanday bekor qilaman?', '"Bronlar" → bronni oching → "Bronni bekor qilish". 24 soatdan oldin — to\'liq qaytadi, 2 soatdan kam qolganda — qaytmaydi.'],
  ['Kredit qachon yonadi?', 'Har davr kreditlari davr tugagach yana 30 kun amal qiladi. Muzlatish paytida muddat ham uzayadi.'],
  ['Muzlatish qanday ishlaydi?', '3 oylikdan boshlab muzlatish kunlari bor. Kamida 7 kunga. Shu kunlar abonement va kreditlar muddatiga qo\'shiladi.'],
  ['Joyga qanday kiraman?', 'Bron sahifasidagi QR kodni qabulxonada ko\'rsating. QR har 30 soniyada yangilanadi — skrinshot ishlamaydi.'],
  ['To\'lov o\'tmadi, nima qilay?', 'Joy 15 daqiqa saqlanadi. Boshqa karta yoki provayder (Click/Payme) bilan urinib ko\'ring.'],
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
          if (l !== 'uz') Alert.alert('Til', 'Rus va ingliz tarjimasi tayyorlanmoqda (TZ 15.3). Hozircha o\'zbekcha.');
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
        <ToggleRow label="Telefonimni hamkorga ko'rsatish" sub="Faqat bron uchun (TZ 19.4)" value={settings.shareContact} onChange={(v) => setSettings({ shareContact: v })} />
      </Card>

      <SectionTitle title="Server ulanishi" />
      <Card>
        <Row>
          <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: online ? colors.free : colors.danger, marginRight: 8 }} />
          <T v="body" style={{ flex: 1 }}>{online ? 'Onlayn — ma\'lumotlar serverdan' : 'Oflayn — oxirgi saqlangan holat'}</T>
        </Row>
        <T v="caption" style={{ marginTop: 6 }}>API: {API}</T>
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
          list.map((v) => (
            <View key={v.id}>
              <VenueCard venue={v} />
              {tab === 'wait' && <Button title="Ro'yxatdan chiqish" kind="ghost" onPress={() => toggleWaitlist(v.id)} />}
            </View>
          ))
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
      <Badge label="Webhook idempotent: bitta to'lov ikki marta hisoblanmaydi" icon="shield-checkmark-outline" color={colors.textMuted} bg={colors.busySoft} />
    </Screen>
  );
}

const s = StyleSheet.create({
  avatar: { width: 56, height: 56, borderRadius: 28, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  stat: { flex: 1, backgroundColor: colors.white, borderRadius: radius.card, paddingVertical: 12, alignItems: 'center', borderWidth: 1, borderColor: colors.border },
  nIcon: { width: 36, height: 36, borderRadius: 10, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  bubble: { maxWidth: '82%', padding: 12, borderRadius: 16 },
  me: { alignSelf: 'flex-end', backgroundColor: colors.primary, borderBottomRightRadius: 4 },
  op: { alignSelf: 'flex-start', backgroundColor: colors.white, borderBottomLeftRadius: 4 },
  composer: { flexDirection: 'row', alignItems: 'flex-end', padding: space(1.5), backgroundColor: colors.white, borderTopWidth: 1, borderTopColor: colors.border, gap: 8 },
  composerInput: { flex: 1, minHeight: 44, maxHeight: 120, borderRadius: 22, backgroundColor: colors.bg, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 12, fontFamily: font.regular, fontSize: 15, color: colors.text },
  send: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  tr: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderTopWidth: 1, borderTopColor: colors.border, gap: 10 },
});
