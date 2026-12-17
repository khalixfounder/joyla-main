import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Image, KeyboardAvoidingView, Linking, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { api } from '../api';
import { Input, Progress, Segment, Sheet, Toast, useToast } from '../components/more';
import { Avatar, GroupAvatar, LevelBadge, NameLine, PostCard, StatPill } from '../components/social';
import { StoriesBar } from '../components/Stories';
import { Button, Card, Empty, Header, Row, Screen, T, WideFrame } from '../components/ui';
import { photoUri } from '../components/VenueMedia';
import { pickImage } from '../logic/images';
import { ago, hhmm, som } from '../logic/rules';
import { useNav } from '../store/Nav';
import { Brief, Chat, Game, Me, Msg, Post, Profile, useSocial } from '../store/Social';
import { colors, font, radius, space } from '../theme';

type Tab = 'chats' | 'feed' | 'groups' | 'top';
const REACTIONS = ['❤️', '👍', '🔥', '😂', '👏', '😮'];
const timeShort = (iso?: string) => {
  if (!iso) return '';
  const d = new Date(iso);
  return Date.now() - +d < 864e5 ? hhmm(d) : `${d.getDate()}.${String(d.getMonth() + 1).padStart(2, '0')}`;
};
const dayTitle = (iso: string) => {
  const d = new Date(iso), t = new Date();
  const y = new Date(t.getTime() - 864e5);
  if (d.toDateString() === t.toDateString()) return 'Bugun';
  if (d.toDateString() === y.toDateString()) return 'Kecha';
  return `${d.getDate()} ${['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'][d.getMonth()]}`;
};

// =====================================================================================  Asosiy
export function CommunityScreen() {
  const { me, chats, refreshChats, refreshMe } = useSocial();
  const nav = useNav();
  const [tab, setTab] = useState<Tab>('chats');
  const [people, setPeople] = useState(false);
  const [toast, showToast] = useToast();

  const claim = async () => {
    try {
      const r = await api<{ stars: number; coins: number; streak: number }>('/social/daily', { method: 'POST' });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      showToast(`+${r.stars} ⭐  +${r.coins} coin · ${r.streak} kun ketma-ket`);
      refreshMe();
    } catch (e) {
      showToast((e as Error).message);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}><WideFrame>
      <View style={{ paddingHorizontal: space(2), paddingTop: space(1) }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <View>
            <T v="caption">JoySpace hamjamiyati</T>
            <T v="h1">Hamjamiyat</T>
          </View>
          <Row gap={10}>
            <Pressable onPress={() => setPeople(true)} style={s.round}><Ionicons name="person-add-outline" size={20} color={colors.primary} /></Pressable>
            <Pressable onPress={() => me && nav.push({ name: 'user', id: me.userId })}>{me ? <Avatar user={me} size={42} ring /> : <View style={s.round} />}</Pressable>
          </Row>
        </Row>
      </View>
      {me?.usernameSet && <StoriesBar />}
      <View style={{ paddingHorizontal: space(2) }}>
        {me && <MeCard me={me} onClaim={claim} />}
        <View style={{ marginTop: space(1.5) }}>
          <Segment<Tab> items={[['chats', 'Chatlar'], ['feed', 'Lenta'], ['groups', 'Guruhlar'], ['top', 'Reyting']]} value={tab} onChange={setTab} />
        </View>
      </View>
      <View style={{ flex: 1 }}>
        {tab === 'chats' && <ChatList chats={chats} onRefresh={refreshChats} onGroups={() => setTab('groups')} />}
        {tab === 'feed' && <Feed onToast={showToast} />}
        {tab === 'groups' && <Groups onToast={showToast} />}
        {tab === 'top' && <Leaderboard />}
      </View>
      <PeopleSheet visible={people} onClose={() => setPeople(false)} />
      {me && !me.usernameSet && <Onboarding me={me} />}
      <Toast text={toast} />
    </WideFrame></SafeAreaView>
  );
}

function MeCard({ me, onClaim }: { me: Me; onClaim: () => void }) {
  const nav = useNav();
  const next = me.level.next;
  const frac = next ? (me.stars - me.level.from) / (next - me.level.from) : 1;
  return (
    <LinearGradient colors={[colors.primaryDark, colors.primary]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.meCard}>
      <Row style={{ justifyContent: 'space-between' }}>
        <View style={{ flex: 1 }}>
          <Text style={{ color: 'rgba(255,255,255,0.7)', fontFamily: font.medium, fontSize: 12 }}>@{me.username} · #{me.rank} reytingda</Text>
          <Text style={{ color: colors.white, fontFamily: font.bold, fontSize: 18, marginTop: 2 }}>{me.level.name} daraja</Text>
        </View>
        <Pressable onPress={me.dailyClaimed ? undefined : onClaim} style={[s.daily, me.dailyClaimed && { opacity: 0.55 }]}>
          <Ionicons name={me.dailyClaimed ? 'checkmark-circle' : 'gift'} size={16} color={colors.primaryDark} />
          <Text style={{ fontFamily: font.semibold, fontSize: 12.5, color: colors.primaryDark }}>{me.dailyClaimed ? 'Olindi' : 'Kunlik bonus'}</Text>
        </Pressable>
      </Row>
      <View style={{ marginTop: 10 }}>
        <Progress value={frac} color={colors.accent} height={6} />
        <Text style={{ color: 'rgba(255,255,255,0.65)', fontSize: 11, marginTop: 5, fontFamily: font.regular }}>
          {next ? `Keyingi darajagacha ${next - me.stars} ⭐` : 'Eng yuqori daraja!'}
        </Text>
      </View>
      <Row gap={8} style={{ marginTop: 10, alignItems: 'stretch' }}>
        <StatPill icon="star" value={me.stars} label="yulduz" color="#F2C94C" onPress={() => nav.push({ name: 'coins' })} />
        <StatPill icon="logo-bitcoin" value={me.coins} label={`coin ≈ ${som(me.coins * 500)}`} color="#F2C94C" onPress={() => nav.push({ name: 'coins' })} />
        <StatPill icon="people" value={me.followers} label="obunachi" color={colors.accent} onPress={() => nav.push({ name: 'user', id: me.userId })} />
      </Row>
    </LinearGradient>
  );
}

// =====================================================================================  Chatlar ro'yxati
function ChatList({ chats, onRefresh, onGroups }: { chats: Chat[]; onRefresh: () => Promise<void>; onGroups: () => void }) {
  const nav = useNav();
  const [refreshing, setRefreshing] = useState(false);
  return (
    <ScrollView contentContainerStyle={{ paddingVertical: space(1), paddingBottom: space(4) }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await onRefresh(); setRefreshing(false); }} tintColor={colors.primary} />}>
      {chats.length === 0 && <Empty icon="chatbubbles-outline" title="Hali chat yo'q" text="Qiziqishlaringiz bo'yicha guruhlarga qo'shiling — yoshlar bilan tanishing, birga ishlang." action={<Button title="Guruhlarni ko'rish" onPress={onGroups} />} />}
      {chats.map((c) => (
        <Pressable key={c.id} onPress={() => nav.push({ name: 'chat-room', chatId: c.id })} style={({ pressed }) => [s.chatRow, pressed && { backgroundColor: colors.primarySoft }]}>
          <View>
            {c.type === 'direct' ? <Avatar user={c.peer} size={52} /> : <GroupAvatar emoji={c.emoji} color={c.color} size={52} />}
            {c.call && <View style={s.liveDot}><Ionicons name={c.call.video ? 'videocam' : 'call'} size={10} color={colors.white} /></View>}
          </View>
          <View style={{ flex: 1, marginLeft: 12 }}>
            <Row style={{ justifyContent: 'space-between' }}>
              <Row gap={4} style={{ flex: 1 }}>
                <T v="bodyStrong" numberOfLines={1} style={{ flexShrink: 1 }}>{c.name}</T>
                {c.official && <Ionicons name="checkmark-circle" size={14} color={colors.primary} />}
                {c.activeGame && <Text style={{ fontSize: 12 }}>🎮</Text>}
              </Row>
              <T v="caption">{timeShort(c.lastAt)}</T>
            </Row>
            <Row style={{ justifyContent: 'space-between', marginTop: 2 }}>
              <T v="small" numberOfLines={1} style={{ flex: 1 }}>{c.call ? `${c.call.video ? '📹 Video' : '📞 Audio'} qo'ng'iroq — qo'shiling` : c.lastText || (c.type === 'group' ? `${c.members} a'zo` : 'Yozishni boshlang')}</T>
              {c.unread > 0 && <LinearGradient colors={['#9B3AA8', '#6A1A75']} style={s.unread}><Text style={{ color: colors.white, fontFamily: font.bold, fontSize: 11.5 }}>{c.unread > 99 ? '99+' : c.unread}</Text></LinearGradient>}
            </Row>
          </View>
        </Pressable>
      ))}
    </ScrollView>
  );
}

// =====================================================================================  Chat xonasi (Telegram uslubi)
export function ChatRoomScreen({ chatId }: { chatId: string }) {
  const nav = useNav();
  const { me, refreshChats, refreshMe } = useSocial();
  const [info, setInfo] = useState<(Chat & { memberList: Brief[] }) | null>(null);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [games, setGames] = useState<Record<string, Game>>({});
  const [call, setCall] = useState<Chat['call']>(null);
  const [text, setText] = useState('');
  const [reply, setReply] = useState<Msg | null>(null);
  const [action, setAction] = useState<Msg | null>(null);
  const [newGame, setNewGame] = useState(false);
  const [members, setMembers] = useState(false);
  const [sending, setSending] = useState(false);
  const [toast, showToast] = useToast();
  const scroll = useRef<any>(null);
  const last = useRef<string | null>(null);

  const merge = (list: Msg[]) =>
    setMsgs((cur) => {
      const map = new Map(cur.map((m) => [m.id, m]));
      for (const m of list) map.set(m.id, m);
      return [...map.values()].sort((a, b) => a.at.localeCompare(b.at));
    });
  const load = async () => {
    try {
      const r = await api<{ messages: Msg[]; call: Chat['call']; games: Game[] }>(`/social/chats/${chatId}/messages${last.current ? `?after=${encodeURIComponent(last.current)}` : ''}`);
      const stamp = new Date(Date.now() - 1000).toISOString();
      if (r.messages.length) merge(r.messages);
      last.current = stamp;
      setCall(r.call);
      setGames((g) => ({ ...g, ...Object.fromEntries(r.games.map((x) => [x.id, x])) }));
    } catch {}
  };
  const loadInfo = () => api<Chat & { memberList: Brief[] }>(`/social/chats/${chatId}`).then(setInfo).catch(() => {});

  useEffect(() => {
    loadInfo();
    load();
    const iv = setInterval(load, 2500);
    return () => {
      clearInterval(iv);
      refreshChats();
    };
  }, [chatId]);
  useEffect(() => {
    setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 60);
  }, [msgs.length]);

  const join = async () => {
    await api(`/social/groups/${chatId}/join`, { method: 'POST' }).catch(() => {});
    loadInfo();
    load();
    refreshChats();
  };
  const send = async (image?: string) => {
    const t = text.trim();
    if (!t && !image) return;
    setSending(true);
    try {
      const m = await api<Msg>(`/social/chats/${chatId}/messages`, { method: 'POST', body: { text: image ? t : t, image, replyTo: reply?.id } });
      merge([m]);
      setText('');
      setReply(null);
      Haptics.selectionAsync().catch(() => {});
    } catch (e) {
      showToast((e as Error).message);
    } finally {
      setSending(false);
    }
  };
  const attach = async () => {
    const img = await pickImage({ width: 1080 });
    if (img) send(img);
  };
  const startCall = async (video: boolean) => {
    try {
      const c = await api<NonNullable<Chat['call']>>(`/social/chats/${chatId}/call`, { method: 'POST', body: { video } });
      setCall(c);
      nav.push({ name: 'call', chatId, video: c.video, title: info?.name });
      load();
    } catch (e) {
      showToast((e as Error).message);
    }
  };
  const joinCall = () => call && nav.push({ name: 'call', chatId, video: call.video, title: info?.name });
  const react = async (m: Msg, emoji: string) => {
    setAction(null);
    try {
      merge([await api<Msg>(`/social/messages/${m.id}/react`, { method: 'POST', body: { emoji } })]);
    } catch (e) {
      showToast((e as Error).message);
    }
  };
  const del = async (m: Msg) => {
    setAction(null);
    await api(`/social/messages/${m.id}`, { method: 'DELETE' }).catch(() => {});
    merge([{ ...m, text: 'Xabar o\'chirildi', deleted: true, image: undefined }]);
  };
  const answer = async (g: Game, option: number) => {
    try {
      const r = await api<{ game: Game; correct: boolean; win: { stars: number; coins: number; place: number } | null }>(`/social/games/${g.id}/answer`, { method: 'POST', body: { option } });
      setGames((x) => ({ ...x, [g.id]: r.game }));
      Haptics.notificationAsync(r.correct ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Error).catch(() => {});
      showToast(r.correct ? `To'g'ri! ${r.win?.place === 1 ? '🏆 Birinchi! ' : ''}+${r.win?.stars} ⭐ +${r.win?.coins} coin` : 'Afsus, noto\'g\'ri javob');
      refreshMe();
    } catch (e) {
      showToast((e as Error).message);
    }
  };

  const joined = info ? info.joined : true;
  const isGroup = info?.type === 'group';
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.white }} edges={['top', 'bottom']}><WideFrame>
      <View style={s.roomHead}>
        <Pressable onPress={nav.pop} hitSlop={10} style={s.backBtn}><Ionicons name="chevron-back" size={24} color={colors.primary} /></Pressable>
        <Pressable style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 }} onPress={() => (info?.type === 'direct' && info.peer ? nav.push({ name: 'user', id: info.peer.userId }) : setMembers(true))}>
          {info?.type === 'direct' ? <Avatar user={info.peer} size={40} /> : <GroupAvatar emoji={info?.emoji} color={info?.color} size={40} />}
          <View style={{ flex: 1 }}>
            <Row gap={4}>
              <T v="bodyStrong" numberOfLines={1} style={{ flexShrink: 1 }}>{info?.name ?? '…'}</T>
              {info?.official && <Ionicons name="checkmark-circle" size={15} color={colors.primary} />}
            </Row>
            <T v="caption" numberOfLines={1} style={call ? { color: colors.free } : undefined}>
              {call ? `${call.video ? 'Video' : 'Audio'} qo'ng'iroq · ${call.participants} kishi` : info?.type === 'direct' ? `@${info.peer?.username}` : `${info?.members ?? 0} a'zo`}
            </T>
          </View>
        </Pressable>
        {joined && <Pressable accessibilityLabel="Audio qo'ng'iroq" onPress={() => (call ? joinCall() : startCall(false))} hitSlop={6} style={s.headBtn}><Ionicons name="call-outline" size={21} color={colors.primary} /></Pressable>}
        {joined && <Pressable accessibilityLabel="Video qo'ng'iroq" onPress={() => (call ? joinCall() : startCall(true))} hitSlop={6} style={s.headBtn}><Ionicons name="videocam-outline" size={23} color={colors.primary} /></Pressable>}
        {joined && isGroup && <Pressable onPress={() => setNewGame(true)} hitSlop={6} style={s.headBtn}><Ionicons name="game-controller-outline" size={22} color={colors.primary} /></Pressable>}
      </View>
      {call && (
        <Pressable onPress={joinCall}>
          <LinearGradient colors={['#1FA463', '#15834D']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={s.callBar}>
            <View style={s.livePulse} />
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.white, fontFamily: font.semibold, fontSize: 14 }}>{call.video ? 'Video' : 'Audio'} qo'ng'iroq davom etmoqda</Text>
              <Text style={{ color: 'rgba(255,255,255,0.8)', fontFamily: font.regular, fontSize: 12 }} numberOfLines={1}>{call.people?.length ? call.people.map((p) => p.name.split(' ')[0]).join(', ') : `@${call.startedBy.username} boshladi`}</Text>
            </View>
            <View style={s.joinPill}><Text style={{ color: '#15834D', fontFamily: font.bold, fontSize: 13 }}>Qo'shilish</Text></View>
          </LinearGradient>
        </Pressable>
      )}
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <LinearGradient colors={['#F3ECF6', '#ECE4F1', '#F6F1F8']} style={{ flex: 1 }}>
        <ScrollView ref={scroll} contentContainerStyle={{ padding: space(1.5), paddingBottom: space(2), gap: 4 }} keyboardShouldPersistTaps="handled">
          {msgs.length === 0 && (
            <View style={s.emptyChat}>
              <Text style={{ fontSize: 44 }}>👋</Text>
              <T v="bodyStrong" style={{ marginTop: 8 }}>Hali xabar yo'q</T>
              <T v="small" style={{ textAlign: 'center', marginTop: 4 }}>Birinchi bo'lib salom yozing</T>
            </View>
          )}
          {msgs.map((m, i) => {
            const prev = msgs[i - 1];
            const sep = !prev || new Date(prev.at).toDateString() !== new Date(m.at).toDateString();
            const head = sep ? <View key={m.id + '-d'} style={s.dateSep}><Text style={s.dateSepText}>{dayTitle(m.at)}</Text></View> : null;
            if (m.kind === 'game' && m.gameId && games[m.gameId]) return <React.Fragment key={m.id}>{head}<GameCard game={games[m.gameId]} mine={false} onAnswer={answer} /></React.Fragment>;
            if (m.kind === 'call')
              return (
                <React.Fragment key={m.id}>
                  {head}
                  <View style={s.callCard}>
                    <View style={[s.callIcon, { backgroundColor: call && call.id === m.call?.id ? '#E3F5EB' : colors.primarySoft }]}>
                      <Ionicons name={m.call?.video === false ? 'call' : 'videocam'} size={20} color={call && call.id === m.call?.id ? colors.free : colors.primary} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <T v="smallStrong">{m.call?.video === false ? 'Audio qo\'ng\'iroq' : 'Video qo\'ng\'iroq'}</T>
                      <T v="caption">{m.user ? `@${m.user.username}` : m.text.replace(/^.*?@/, '@').split(' ')[0]} · {hhmm(new Date(m.at))}</T>
                    </View>
                    {call && call.id === m.call?.id && <Pressable onPress={joinCall} style={s.callJoin}><Text style={{ color: colors.white, fontFamily: font.semibold, fontSize: 13 }}>Qo'shilish</Text></Pressable>}
                  </View>
                </React.Fragment>
              );
            if (m.userId === 'system' || m.kind !== 'text')
              return (
                <React.Fragment key={m.id}>
                  {head}
                  <View style={s.sys}><T v="caption" style={{ color: colors.text, textAlign: 'center' }}>{m.text}</T></View>
                </React.Fragment>
              );
            const showHead = sep || !prev || prev.userId !== m.userId || +new Date(m.at) - +new Date(prev.at) > 5 * 60e3;
            return <React.Fragment key={m.id}>{head}<Bubble m={m} mine={m.userId === me?.userId} group={isGroup} showHead={showHead} onLong={() => setAction(m)} onReact={(e) => react(m, e)} onUser={() => m.user && nav.push({ name: 'user', id: m.user.userId })} /></React.Fragment>;
          })}
        </ScrollView>
        </LinearGradient>
        {joined ? (
          <View>
            {reply && (
              <Row style={s.replyBar}>
                <View style={{ width: 3, alignSelf: 'stretch', backgroundColor: colors.primary, borderRadius: 2 }} />
                <View style={{ flex: 1 }}>
                  <T v="caption" style={{ color: colors.primary }}>{reply.user?.name}</T>
                  <T v="small" numberOfLines={1}>{reply.text}</T>
                </View>
                <Pressable onPress={() => setReply(null)}><Ionicons name="close" size={18} color={colors.textMuted} /></Pressable>
              </Row>
            )}
            <Row style={s.composer} gap={8}>
              <View style={s.inputPill}>
                <Pressable onPress={attach} hitSlop={8} style={{ paddingLeft: 12, paddingBottom: 10 }}><Ionicons name="attach" size={24} color={colors.textMuted} style={{ transform: [{ rotate: '45deg' }] }} /></Pressable>
                <TextInput value={text} onChangeText={setText} placeholder="Xabar" placeholderTextColor={colors.busy} multiline
                  onKeyPress={(e: any) => { if (Platform.OS === 'web' && e.nativeEvent.key === 'Enter' && !e.nativeEvent.shiftKey) { e.preventDefault?.(); send(); } }}
                  style={[s.input, Platform.OS === 'web' && ({ outlineStyle: 'none' } as object)]} />
                <Pressable onPress={attach} hitSlop={8} style={{ paddingRight: 12, paddingBottom: 10 }}><Ionicons name="camera-outline" size={23} color={colors.textMuted} /></Pressable>
              </View>
              <Pressable onPress={() => send()} disabled={sending || !text.trim()}>
                <LinearGradient colors={text.trim() ? ['#9B3AA8', '#6A1A75'] : ['#CFC6D6', '#BDB3C6']} style={s.send}>
                  {sending ? <ActivityIndicator color={colors.white} size="small" /> : <Ionicons name="arrow-up" size={22} color={colors.white} />}
                </LinearGradient>
              </Pressable>
            </Row>
          </View>
        ) : (
          <View style={{ padding: space(2), backgroundColor: colors.white }}>
            <Button title="Guruhga qo'shilish" icon="add" onPress={join} />
          </View>
        )}
      </KeyboardAvoidingView>

      <Sheet visible={!!action} onClose={() => setAction(null)} title="Xabar">
        <Row style={{ justifyContent: 'space-between', marginBottom: space(2) }}>
          {REACTIONS.map((e) => (
            <Pressable key={e} onPress={() => action && react(action, e)} style={s.reactBtn}><Text style={{ fontSize: 26 }}>{e}</Text></Pressable>
          ))}
        </Row>
        <Button title="Javob berish" icon="arrow-undo-outline" kind="secondary" onPress={() => { setReply(action); setAction(null); }} />
        {action?.userId === me?.userId && !action?.deleted && <Button title="O'chirish" icon="trash-outline" kind="ghost" onPress={() => action && del(action)} style={{ marginTop: 8 }} />}
        {action && action.userId !== me?.userId && (
          <Button title="Shikoyat qilish" kind="ghost" onPress={() => { api('/social/report', { method: 'POST', body: { kind: 'message', id: action.id, reason: 'Nomaqbul xabar' } }).catch(() => {}); setAction(null); showToast('Shikoyat moderatorga yuborildi'); }} style={{ marginTop: 8 }} />
        )}
      </Sheet>
      <NewGameSheet visible={newGame} chatId={chatId} onClose={() => setNewGame(false)} onDone={() => { setNewGame(false); load(); showToast('🎮 O\'yin boshlandi! +3 ⭐'); }} />
      <Sheet visible={members} onClose={() => setMembers(false)} title={info ? `${info.name} · ${info.members} a'zo` : ''}>
        {!!info?.description && <T v="small" style={{ marginBottom: space(1.5) }}>{info.description}</T>}
        <ScrollView style={{ maxHeight: 380 }}>
          {info?.memberList.map((u) => (
            <Pressable key={u.userId} onPress={() => { setMembers(false); nav.push({ name: 'user', id: u.userId }); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 }}>
              <Avatar user={u} size={38} />
              <View style={{ flex: 1 }}><NameLine user={u} /></View>
              <LevelBadge user={u} small />
            </Pressable>
          ))}
        </ScrollView>
        {info?.type === 'group' && info.joined && (
          <Button title="Guruhdan chiqish" kind="ghost" onPress={async () => { await api(`/social/groups/${chatId}/leave`, { method: 'POST' }).catch(() => {}); setMembers(false); refreshChats(); nav.pop(); }} style={{ marginTop: 8 }} />
        )}
      </Sheet>
      <Toast text={toast} />
    </WideFrame></SafeAreaView>
  );
}

function Bubble({ m, mine, group, showHead, onLong, onReact, onUser }: { m: Msg; mine: boolean; group: boolean; showHead: boolean; onLong: () => void; onReact: (e: string) => void; onUser: () => void }) {
  const reacts = Object.entries(m.reactions || {});
  const onlyImage = !!m.image && !m.text && !m.replyTo && !m.story;
  const body = (
    <>
      {!mine && group && showHead && m.user && <Text style={{ fontFamily: font.semibold, fontSize: 13, color: colorForName(m.user.userId), marginBottom: 2 }}>{m.user.name}</Text>}
      {m.story && (
        <View style={[s.quote, mine && s.quoteMine, { flexDirection: 'row', gap: 8, alignItems: 'center' }]}>
          {m.story.image ? <Image source={{ uri: photoUri(m.story.image) }} style={{ width: 30, height: 44, borderRadius: 6 }} /> : <View style={{ width: 30, height: 44, borderRadius: 6, backgroundColor: m.story.bg }} />}
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: font.semibold, fontSize: 11.5, color: mine ? colors.white : colors.primary }}>Storisga javob</Text>
            {!!m.story.text && <Text numberOfLines={1} style={{ fontSize: 12.5, color: mine ? 'rgba(255,255,255,0.85)' : colors.textMuted, fontFamily: font.regular }}>{m.story.text}</Text>}
          </View>
        </View>
      )}
      {m.replyTo && (
        <View style={[s.quote, mine && s.quoteMine]}>
          <Text style={{ fontFamily: font.semibold, fontSize: 11.5, color: mine ? colors.white : colors.primary }}>{m.replyTo.name}</Text>
          <Text numberOfLines={1} style={{ fontSize: 12.5, color: mine ? 'rgba(255,255,255,0.85)' : colors.textMuted, fontFamily: font.regular }}>{m.replyTo.text}</Text>
        </View>
      )}
      {m.image && <Image source={{ uri: photoUri(m.image) }} style={{ width: 230, height: 230, borderRadius: onlyImage ? 16 : 12, marginBottom: m.text ? 6 : 0 }} />}
      {!!m.text && <Text style={{ fontFamily: font.regular, fontStyle: m.deleted ? 'italic' : 'normal', fontSize: 15.5, lineHeight: 21, color: mine ? colors.white : colors.text }}>{m.text}</Text>}
      <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 3, alignSelf: 'flex-end', marginTop: 2 }, onlyImage && s.imgTime]}>
        {!!m.editedAt && !reacts.length && <Text style={[s.time, mine && { color: 'rgba(255,255,255,0.7)' }]}>tahrirlangan</Text>}
        <Text style={[s.time, (mine || onlyImage) && { color: 'rgba(255,255,255,0.8)' }]}>{hhmm(new Date(m.at))}</Text>
        {mine && <Ionicons name="checkmark-done" size={14} color="rgba(255,255,255,0.85)" />}
      </View>
      {reacts.length > 0 && (
        <Row gap={4} style={{ marginTop: 4, flexWrap: 'wrap' }}>
          {reacts.map(([e, users]) => (
            <Pressable key={e} onPress={() => onReact(e)} style={[s.reactChip, mine && { backgroundColor: 'rgba(255,255,255,0.22)' }]}>
              <Text style={{ fontSize: 13 }}>{e}</Text>
              <Text style={{ fontSize: 11.5, fontFamily: font.semibold, color: mine ? colors.white : colors.primary }}>{users.length}</Text>
            </Pressable>
          ))}
        </Row>
      )}
    </>
  );
  const shape = [s.bubble, mine ? s.mine : s.theirs, !showHead && (mine ? { borderTopRightRadius: 8 } : { borderTopLeftRadius: 8 }), onlyImage && { padding: 3 }];
  return (
    <View style={{ flexDirection: 'row', justifyContent: mine ? 'flex-end' : 'flex-start', alignItems: 'flex-end', gap: 6, marginTop: showHead ? 8 : 1 }}>
      {!mine && group && (showHead ? <Pressable onPress={onUser}><Avatar user={m.user} size={32} /></Pressable> : <View style={{ width: 32 }} />)}
      <Pressable onLongPress={onLong} onPress={Platform.OS === 'web' ? undefined : undefined} delayLongPress={280} style={{ maxWidth: '80%' }}>
        {mine ? (
          <LinearGradient colors={['#93309F', '#6E1B7A']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={shape}>{body}</LinearGradient>
        ) : (
          <View style={shape}>{body}</View>
        )}
      </Pressable>
      {Platform.OS === 'web' && <Pressable onPress={onLong} hitSlop={6} style={s.moreBtn}><Ionicons name="happy-outline" size={16} color={colors.busy} /></Pressable>}
    </View>
  );
}
const NAME_COLORS = ['#C2410C', '#1F5FBF', '#0E7C66', '#B4236B', '#7C2086', '#8A6A1F'];
const colorForName = (id: string) => NAME_COLORS[[...id].reduce((a, c) => a + c.charCodeAt(0), 0) % NAME_COLORS.length];

function GameCard({ game, onAnswer }: { game: Game; mine: boolean; onAnswer: (g: Game, i: number) => void }) {
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((x) => x + 1), 1000);
    return () => clearInterval(t);
  }, []);
  const left = Math.max(0, +new Date(game.endsAt) - Date.now());
  const over = game.over || left === 0;
  return (
    <LinearGradient colors={['#2B0059', '#7C2086']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.game}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Text style={{ color: colors.white, fontFamily: font.bold }}>🎮 Viktorina · +{game.reward}–{game.reward * 2} ⭐</Text>
        <Text style={{ color: 'rgba(255,255,255,0.7)', fontSize: 12, fontFamily: font.medium }}>{over ? 'Tugadi' : `${Math.floor(left / 60000)}:${String(Math.floor((left % 60000) / 1000)).padStart(2, '0')}`}</Text>
      </Row>
      <Text style={{ color: colors.white, fontFamily: font.semibold, fontSize: 16, marginTop: 8 }}>{game.question}</Text>
      <View style={{ gap: 8, marginTop: 12 }}>
        {game.options.map((o, i) => {
          const picked = game.answered === i;
          const right = game.correct === i;
          const bg = right ? '#1E9E5A' : picked ? '#D33A3A' : 'rgba(255,255,255,0.12)';
          return (
            <Pressable key={i} disabled={game.answered !== null || over} onPress={() => onAnswer(game, i)} style={[s.option, { backgroundColor: bg }]}>
              <Text style={{ color: colors.white, fontFamily: font.semibold }}>{String.fromCharCode(65 + i)}. {o}</Text>
              {right && <Ionicons name="checkmark-circle" size={18} color={colors.white} />}
            </Pressable>
          );
        })}
      </View>
      <Text style={{ color: 'rgba(255,255,255,0.7)', fontSize: 12, marginTop: 10, fontFamily: font.regular }}>
        {game.players} ishtirokchi{game.winners.length ? ` · 🏆 ${game.winners.slice(0, 3).map((w) => '@' + w.username).join(', ')}` : ''}
      </Text>
    </LinearGradient>
  );
}

function NewGameSheet({ visible, chatId, onClose, onDone }: { visible: boolean; chatId: string; onClose: () => void; onDone: () => void }) {
  const [q, setQ] = useState('');
  const [opts, setOpts] = useState(['', '', '']);
  const [ans, setAns] = useState(0);
  const [err, setErr] = useState<string | null>(null);
  const go = async (random: boolean) => {
    setErr(null);
    try {
      await api(`/social/chats/${chatId}/games`, { method: 'POST', body: random ? {} : { question: q, options: opts.filter((o) => o.trim()), answer: ans } });
      setQ('');
      setOpts(['', '', '']);
      onDone();
    } catch (e) {
      setErr((e as Error).message);
    }
  };
  return (
    <Sheet visible={visible} onClose={onClose} title="Guruh o'yini">
      <T v="small">Viktorina 30 daqiqa davom etadi. Birinchi to'g'ri javob — ikki baravar yulduz va coin.</T>
      <Button title="Tasodifiy savol bilan boshlash" icon="shuffle" kind="secondary" onPress={() => go(true)} style={{ marginTop: space(2) }} />
      <T v="caption" style={{ marginTop: space(2) }}>Yoki o'z savolingiz:</T>
      <Input placeholder="Savol" value={q} onChangeText={setQ} style={{ marginTop: 8 }} />
      {opts.map((o, i) => (
        <Row key={i} style={{ marginTop: 8 }}>
          <Pressable onPress={() => setAns(i)} hitSlop={6}><Ionicons name={ans === i ? 'radio-button-on' : 'radio-button-off'} size={22} color={colors.primary} /></Pressable>
          <View style={{ flex: 1 }}><Input placeholder={`Javob ${String.fromCharCode(65 + i)}${i === ans ? ' (to\'g\'ri)' : ''}`} value={o} onChangeText={(t) => setOpts(opts.map((x, j) => (j === i ? t : x)))} /></View>
        </Row>
      ))}
      {err && <T v="small" style={{ color: colors.danger, marginTop: 8 }}>{err}</T>}
      <Button title="O'yinni boshlash" icon="game-controller" disabled={q.trim().length < 5 || opts.filter((o) => o.trim()).length < 2 || !opts[ans]?.trim()} onPress={() => go(false)} style={{ marginTop: space(2) }} />
    </Sheet>
  );
}

// =====================================================================================  Lenta
function Feed({ onToast }: { onToast: (t: string) => void }) {
  const { refreshMe } = useSocial();
  const [scope, setScope] = useState<'all' | 'following'>('all');
  const [posts, setPosts] = useState<Post[] | null>(null);
  const [compose, setCompose] = useState(false);
  const [comments, setComments] = useState<Post | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const load = () => api<Post[]>(`/social/feed?scope=${scope}`).then(setPosts).catch(() => setPosts([]));
  useEffect(() => {
    load();
    const iv = setInterval(load, 15000);
    return () => clearInterval(iv);
  }, [scope]);
  const change = (p: Post) => {
    setPosts((l) => l?.map((x) => (x.id === p.id ? p : x)) ?? l);
    if (comments?.id === p.id) setComments(p);
  };
  return (
    <ScrollView contentContainerStyle={{ padding: space(2), gap: space(1.5), paddingBottom: space(4) }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} tintColor={colors.primary} />}>
      <Pressable onPress={() => setCompose(true)} style={s.composeCard}>
        <Ionicons name="create-outline" size={20} color={colors.primary} />
        <T v="small" style={{ flex: 1 }}>Nima yangiliklar? Bugun qayerda ishladingiz?</T>
        <View style={s.plus}><Ionicons name="add" size={18} color={colors.white} /></View>
      </Pressable>
      <Row gap={8}>
        {(['all', 'following'] as const).map((k) => (
          <Pressable key={k} onPress={() => setScope(k)} style={[s.chip, scope === k && s.chipOn]}>
            <T v="smallStrong" style={{ color: scope === k ? colors.white : colors.text }}>{k === 'all' ? 'Hammasi' : 'Obunalarim'}</T>
          </Pressable>
        ))}
      </Row>
      {!posts && <ActivityIndicator color={colors.primary} style={{ marginTop: 30 }} />}
      {posts && posts.length === 0 && <Empty icon="newspaper-outline" title="Lenta bo'sh" text={scope === 'following' ? 'Qiziq odamlarga obuna bo\'ling — ularning postlari shu yerda.' : 'Birinchi postni siz yozing!'} />}
      {posts?.map((p) => <PostCard key={p.id} post={p} onChange={change} onComments={setComments} />)}
      <ComposeSheet visible={compose} onClose={() => setCompose(false)} onDone={(p) => { setCompose(false); setPosts((l) => [p, ...(l ?? [])]); onToast('Post joylandi · +5 ⭐ +3 coin'); refreshMe(); }} />
      <CommentsSheet post={comments} onClose={() => setComments(null)} onChange={change} />
    </ScrollView>
  );
}

function ComposeSheet({ visible, onClose, onDone }: { visible: boolean; onClose: () => void; onDone: (p: Post) => void }) {
  const [text, setText] = useState('');
  const [img, setImg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const post = async () => {
    setBusy(true);
    setErr(null);
    try {
      const p = await api<Post>('/social/posts', { method: 'POST', body: { text, image: img ?? undefined } });
      setText('');
      setImg(null);
      onDone(p);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet visible={visible} onClose={onClose} title="Yangi post">
      <TextInput value={text} onChangeText={setText} placeholder="Fikringiz, tajribangiz, savolingiz…" placeholderTextColor={colors.busy} multiline maxLength={1500} style={[s.postInput, Platform.OS === 'web' && ({ outlineStyle: 'none' } as object)]} />
      {img && (
        <View style={{ marginTop: 10 }}>
          <Image source={{ uri: img }} style={{ width: '100%', height: 180, borderRadius: 12 }} />
          <Pressable onPress={() => setImg(null)} style={s.removeImg}><Ionicons name="close" size={16} color={colors.white} /></Pressable>
        </View>
      )}
      {err && <T v="small" style={{ color: colors.danger, marginTop: 8 }}>{err}</T>}
      <Row style={{ marginTop: space(2) }}>
        <Button title="Rasm" icon="image-outline" kind="secondary" onPress={async () => setImg(await pickImage())} style={{ flex: 1 }} />
        <Button title="Joylash" icon="paper-plane" loading={busy} disabled={text.trim().length < 2 && !img} onPress={post} style={{ flex: 1.4 }} />
      </Row>
    </Sheet>
  );
}

function CommentsSheet({ post, onClose, onChange }: { post: Post | null; onClose: () => void; onChange: (p: Post) => void }) {
  const [text, setText] = useState('');
  const nav = useNav();
  const send = async () => {
    if (!post || !text.trim()) return;
    try {
      onChange(await api<Post>(`/social/posts/${post.id}/comments`, { method: 'POST', body: { text } }));
      setText('');
    } catch {}
  };
  return (
    <Sheet visible={!!post} onClose={onClose} title={`Izohlar · ${post?.comments.length ?? 0}`}>
      <ScrollView style={{ maxHeight: 340 }}>
        {post?.comments.length === 0 && <T v="small">Birinchi izohni yozing</T>}
        {post?.comments.map((c) => (
          <Row key={c.id} style={{ alignItems: 'flex-start', paddingVertical: 8 }} gap={10}>
            <Pressable onPress={() => { onClose(); nav.push({ name: 'user', id: c.user.userId }); }}><Avatar user={c.user} size={32} /></Pressable>
            <View style={{ flex: 1 }}>
              <T v="smallStrong">@{c.user.username} <T v="caption">· {ago(c.at)}</T></T>
              <T v="small" style={{ color: colors.text }}>{c.text}</T>
            </View>
          </Row>
        ))}
      </ScrollView>
      <Row style={{ marginTop: space(1.5) }}>
        <View style={{ flex: 1 }}><Input placeholder="Izoh yozing…" value={text} onChangeText={setText} onSubmitEditing={send} /></View>
        <Pressable onPress={send} style={s.send}><Ionicons name="send" size={18} color={colors.white} /></Pressable>
      </Row>
    </Sheet>
  );
}

// =====================================================================================  Guruhlar
function Groups({ onToast }: { onToast: (t: string) => void }) {
  const nav = useNav();
  const { refreshChats, interests } = useSocial();
  const [list, setList] = useState<Chat[] | null>(null);
  const [q, setQ] = useState('');
  const [create, setCreate] = useState(false);
  const load = () => api<Chat[]>(`/social/groups${q ? `?q=${encodeURIComponent(q)}` : ''}`).then(setList).catch(() => setList([]));
  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [q]);
  const join = async (c: Chat) => {
    await api(`/social/groups/${c.id}/join`, { method: 'POST' }).catch(() => {});
    refreshChats();
    onToast(`${c.name} guruhiga qo'shildingiz`);
    nav.push({ name: 'chat-room', chatId: c.id });
  };
  return (
    <ScrollView contentContainerStyle={{ padding: space(2), gap: space(1.25), paddingBottom: space(4) }} keyboardShouldPersistTaps="handled">
      <Row>
        <View style={{ flex: 1 }}><Input icon="search" placeholder="Guruh qidirish: IT, IELTS, kitob…" value={q} onChangeText={setQ} /></View>
        <Pressable onPress={() => setCreate(true)} style={[s.send, { width: 48, height: 48, borderRadius: 14 }]}><Ionicons name="add" size={24} color={colors.white} /></Pressable>
      </Row>
      <T v="caption">Qiziqishlaringizga mos guruhlar yuqorida</T>
      {!list && <ActivityIndicator color={colors.primary} />}
      {list?.map((c) => (
        <Card key={c.id} onPress={() => nav.push({ name: 'chat-room', chatId: c.id })}>
          <Row gap={12}>
            <GroupAvatar emoji={c.emoji} color={c.color} size={50} />
            <View style={{ flex: 1 }}>
              <Row gap={4}>
                <T v="bodyStrong" numberOfLines={1} style={{ flexShrink: 1 }}>{c.name}</T>
                {c.official && <Ionicons name="checkmark-circle" size={14} color={colors.primary} />}
              </Row>
              <T v="caption" numberOfLines={2}>{c.description}</T>
              <T v="caption" style={{ marginTop: 2, color: colors.primary }}>{c.interest} · {c.members} a'zo{c.call ? ' · 📹 jonli' : ''}</T>
            </View>
            {c.joined ? <Ionicons name="chevron-forward" size={18} color={colors.textMuted} /> : <Button title="Qo'shilish" onPress={() => join(c)} style={{ height: 36, paddingHorizontal: 14 }} />}
          </Row>
        </Card>
      ))}
      <CreateGroupSheet visible={create} interests={interests} onClose={() => setCreate(false)} onDone={(c) => { setCreate(false); refreshChats(); load(); nav.push({ name: 'chat-room', chatId: c.id }); }} />
    </ScrollView>
  );
}

const EMOJIS = ['💬', '💻', '🎨', '🚀', '📚', '🎯', '☕', '🎮', '⚽', '🎵', '📸', '🧠'];
function CreateGroupSheet({ visible, interests, onClose, onDone }: { visible: boolean; interests: string[]; onClose: () => void; onDone: (c: Chat) => void }) {
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const [emoji, setEmoji] = useState('💬');
  const [interest, setInterest] = useState('IT');
  const [err, setErr] = useState<string | null>(null);
  const go = async () => {
    try {
      onDone(await api<Chat>('/social/groups', { method: 'POST', body: { name, description: desc, emoji, interest } }));
      setName('');
      setDesc('');
    } catch (e) {
      setErr((e as Error).message);
    }
  };
  return (
    <Sheet visible={visible} onClose={onClose} title="Yangi guruh">
      <Row style={{ flexWrap: 'wrap' }} gap={6}>
        {EMOJIS.map((e) => (
          <Pressable key={e} onPress={() => setEmoji(e)} style={[s.emoji, emoji === e && { borderColor: colors.primary, backgroundColor: colors.primarySoft }]}><Text style={{ fontSize: 20 }}>{e}</Text></Pressable>
        ))}
      </Row>
      <Input placeholder="Guruh nomi" value={name} onChangeText={setName} style={{ marginTop: 12 }} />
      <Input placeholder="Tavsif (ixtiyoriy)" value={desc} onChangeText={setDesc} style={{ marginTop: 8 }} />
      <T v="caption" style={{ marginTop: 12 }}>Mavzu</T>
      <Row style={{ flexWrap: 'wrap', marginTop: 6 }} gap={6}>
        {interests.map((i) => (
          <Pressable key={i} onPress={() => setInterest(i)} style={[s.chip, interest === i && s.chipOn]}><T v="smallStrong" style={{ color: interest === i ? colors.white : colors.text }}>{i}</T></Pressable>
        ))}
      </Row>
      {err && <T v="small" style={{ color: colors.danger, marginTop: 8 }}>{err}</T>}
      <Button title="Yaratish" disabled={name.trim().length < 3} onPress={go} style={{ marginTop: space(2) }} />
    </Sheet>
  );
}

// =====================================================================================  Reyting
function Leaderboard() {
  const nav = useNav();
  const [data, setData] = useState<{ top: (Brief & { rank: number })[]; me: number } | null>(null);
  useEffect(() => {
    api<{ top: (Brief & { rank: number })[]; me: number }>('/social/leaderboard').then(setData).catch(() => {});
  }, []);
  const medal = ['🥇', '🥈', '🥉'];
  return (
    <ScrollView contentContainerStyle={{ padding: space(2), paddingBottom: space(4) }}>
      <Card style={{ backgroundColor: colors.primarySoft, borderColor: colors.primarySoft }}>
        <T v="bodyStrong">Siz #{data?.me ?? '…'} o'rindasiz</T>
        <T v="small">Yulduz: xabar, post, like, izoh, guruh o'yinlari va joylarga tashrif uchun. Coinlar bilan bepul kirish va obuna to'lovi.</T>
      </Card>
      <View style={{ marginTop: space(2), gap: 8 }}>
        {data?.top.map((u) => (
          <Pressable key={u.userId} onPress={() => nav.push({ name: 'user', id: u.userId })} style={[s.rankRow, u.rank <= 3 && { borderColor: '#F2C94C' }]}>
            <Text style={{ width: 34, fontSize: u.rank <= 3 ? 22 : 15, fontFamily: font.bold, color: colors.textMuted, textAlign: 'center' }}>{medal[u.rank - 1] ?? u.rank}</Text>
            <Avatar user={u} size={42} />
            <View style={{ flex: 1 }}><NameLine user={u} /></View>
            <Row gap={4}><Ionicons name="star" size={16} color="#F2A900" /><T v="bodyStrong">{u.stars}</T></Row>
          </Pressable>
        ))}
      </View>
    </ScrollView>
  );
}

// =====================================================================================  Odamlarni topish
function PeopleSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const nav = useNav();
  const [q, setQ] = useState('');
  const [list, setList] = useState<Profile[]>([]);
  useEffect(() => {
    if (!visible) return;
    const t = setTimeout(() => api<Profile[]>(`/social/users?q=${encodeURIComponent(q)}`).then(setList).catch(() => {}), 250);
    return () => clearTimeout(t);
  }, [q, visible]);
  const follow = async (p: Profile) => {
    const r = await api<Profile>(`/social/users/${p.userId}/follow`, { method: p.isFollowing ? 'DELETE' : 'POST' }).catch(() => null);
    if (r) setList((l) => l.map((x) => (x.userId === p.userId ? { ...x, ...r } : x)));
  };
  return (
    <Sheet visible={visible} onClose={onClose} title="Odamlar">
      <Input icon="at" placeholder="username yoki ism" value={q} onChangeText={setQ} autoCapitalize="none" />
      <T v="caption" style={{ marginTop: 8 }}>{q ? 'Natijalar' : 'Sizga o\'xshash qiziqishli odamlar'}</T>
      <ScrollView style={{ maxHeight: 400, marginTop: 6 }}>
        {list.map((p) => (
          <Row key={p.userId} style={{ paddingVertical: 8 }} gap={10}>
            <Pressable onPress={() => { onClose(); nav.push({ name: 'user', id: p.userId }); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
              <Avatar user={p} size={42} />
              <View style={{ flex: 1 }}>
                <NameLine user={p} />
                {!!p.interests.length && <T v="caption" numberOfLines={1} style={{ color: colors.primary }}>{p.interests.join(' · ')}</T>}
              </View>
            </Pressable>
            <Pressable onPress={() => follow(p)} style={[s.followBtn, p.isFollowing && { backgroundColor: colors.white, borderColor: colors.border }]}>
              <T v="smallStrong" style={{ color: p.isFollowing ? colors.text : colors.white }}>{p.isFollowing ? 'Obunadasiz' : p.followsYou ? 'Javob obuna' : 'Obuna'}</T>
            </Pressable>
          </Row>
        ))}
      </ScrollView>
    </Sheet>
  );
}

// =====================================================================================  Onboarding: username + qiziqishlar
function Onboarding({ me }: { me: Me }) {
  const { interests, setMe, refreshChats } = useSocial();
  const [un, setUn] = useState(me.username);
  const [picked, setPicked] = useState<string[]>(me.interests);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    setErr(null);
    try {
      const r = await api<Profile>('/social/me', { method: 'PATCH', body: { username: un, interests: picked } });
      setMe({ ...me, ...r });
      refreshChats();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet visible onClose={() => {}} title="Hamjamiyatga xush kelibsiz! 👋">
      <T v="small">Username tanlang — boshqalar sizni @username orqali topadi. Qiziqishlaringiz bo'yicha guruhlarga avtomatik qo'shamiz.</T>
      <View style={{ marginTop: space(2) }}>
        <Input icon="at" placeholder="username" value={un} onChangeText={(t) => setUn(t.toLowerCase().replace(/[^a-z0-9_.]/g, ''))} autoCapitalize="none" maxLength={20} />
      </View>
      <T v="caption" style={{ marginTop: space(1.5) }}>Qiziqishlar (bir nechtasini tanlang)</T>
      <Row style={{ flexWrap: 'wrap', marginTop: 8 }} gap={6}>
        {interests.map((i) => {
          const on = picked.includes(i);
          return (
            <Pressable key={i} onPress={() => setPicked(on ? picked.filter((x) => x !== i) : [...picked, i])} style={[s.chip, on && s.chipOn]}>
              <T v="smallStrong" style={{ color: on ? colors.white : colors.text }}>{i}</T>
            </Pressable>
          );
        })}
      </Row>
      {err && <T v="small" style={{ color: colors.danger, marginTop: 8 }}>{err}</T>}
      <Button title="Davom etish" loading={busy} disabled={un.length < 3 || picked.length === 0} onPress={save} style={{ marginTop: space(2.5) }} />
    </Sheet>
  );
}

// =====================================================================================  Profil (boshqa foydalanuvchi yoki o'zim)
export function UserScreen({ id }: { id: string }) {
  const nav = useNav();
  const { me, setMe } = useSocial();
  const [p, setP] = useState<(Profile & { recentPosts: Post[] }) | null>(null);
  const [edit, setEdit] = useState(false);
  const [comments, setComments] = useState<Post | null>(null);
  const load = () => api<Profile & { recentPosts: Post[] }>(`/social/users/${encodeURIComponent(id)}`).then(setP).catch(() => {});
  useEffect(() => {
    load();
  }, [id]);
  if (!p) return <Screen header={<Header title="Profil" />}><ActivityIndicator color={colors.primary} style={{ marginTop: 40 }} /></Screen>;
  const mine = me?.userId === p.userId;
  const follow = async () => {
    const r = await api<Profile>(`/social/users/${p.userId}/follow`, { method: p.isFollowing ? 'DELETE' : 'POST' }).catch(() => null);
    if (r) setP({ ...p, ...r });
  };
  const message = async () => {
    const c = await api<Chat>(`/social/dm/${p.userId}`, { method: 'POST' }).catch(() => null);
    if (c) nav.push({ name: 'chat-room', chatId: c.id });
  };
  const change = (x: Post) => {
    setP({ ...p, recentPosts: p.recentPosts.map((y) => (y.id === x.id ? x : y)) });
    if (comments?.id === x.id) setComments(x);
  };
  return (
    <Screen header={<Header title={`@${p.username}`} />}>
      <View style={{ alignItems: 'center' }}>
        <Avatar user={p} size={96} ring />
        <Row gap={6} style={{ marginTop: space(1.5) }}>
          <T v="h1">{p.name}</T>
          {p.verified && <Ionicons name="checkmark-circle" size={20} color={colors.primary} />}
        </Row>
        <T v="small">@{p.username} · #{p.rank} reytingda</T>
        <View style={{ marginTop: 8 }}><LevelBadge user={p} /></View>
        {!!p.bio && <T style={{ textAlign: 'center', marginTop: 10 }}>{p.bio}</T>}
        {!!p.interests.length && (
          <Row style={{ flexWrap: 'wrap', justifyContent: 'center', marginTop: 10 }} gap={6}>
            {p.interests.map((i) => <View key={i} style={s.tag}><T v="caption" style={{ color: colors.primary }}>{i}</T></View>)}
          </Row>
        )}
      </View>
      <Row style={{ marginTop: space(2.5), justifyContent: 'space-around' }}>
        {[[p.posts, 'post'], [p.followers, 'obunachi'], [p.following, 'obuna'], [p.stars, 'yulduz']].map(([v, l]) => (
          <Pressable key={l as string} style={{ alignItems: 'center' }}>
            <T v="h2">{v}</T>
            <T v="caption">{l}</T>
          </Pressable>
        ))}
      </Row>
      {mine ? (
        <Row style={{ marginTop: space(2) }}>
          <Button title="Profilni tahrirlash" icon="create-outline" kind="secondary" onPress={() => setEdit(true)} style={{ flex: 1 }} />
          <Button title="Coinlar" icon="logo-bitcoin" onPress={() => nav.push({ name: 'coins' })} style={{ flex: 1 }} />
        </Row>
      ) : (
        <Row style={{ marginTop: space(2) }}>
          <Button title={p.isFollowing ? 'Obunadasiz' : p.followsYou ? 'Javob obuna' : 'Obuna bo\'lish'} icon={p.isFollowing ? 'checkmark' : 'person-add-outline'} kind={p.isFollowing ? 'secondary' : 'primary'} onPress={follow} style={{ flex: 1 }} />
          <Button title="Xabar" icon="chatbubble-outline" kind="secondary" onPress={message} style={{ flex: 1 }} />
        </Row>
      )}
      <T v="h2" style={{ marginTop: space(3), marginBottom: space(1.5) }}>Postlar</T>
      <View style={{ gap: space(1.5) }}>
        {p.recentPosts.length === 0 && <T v="small">Hali post yo'q</T>}
        {p.recentPosts.map((x) => <PostCard key={x.id} post={x} onChange={change} onComments={setComments} />)}
      </View>
      {!mine && (
        <Pressable onPress={() => { api('/social/report', { method: 'POST', body: { kind: 'user', id: p.userId, reason: 'Profil shikoyati' } }).catch(() => {}); Alert.alert('Yuborildi', 'Moderator ko\'rib chiqadi'); }} style={{ marginTop: space(3), alignSelf: 'center' }}>
          <T v="caption">Shikoyat qilish</T>
        </Pressable>
      )}
      <CommentsSheet post={comments} onClose={() => setComments(null)} onChange={change} />
      {mine && me && <EditProfileSheet visible={edit} me={me} onClose={() => setEdit(false)} onDone={(m) => { setMe({ ...me, ...m }); setEdit(false); load(); }} />}
    </Screen>
  );
}

function EditProfileSheet({ visible, me, onClose, onDone }: { visible: boolean; me: Me; onClose: () => void; onDone: (p: Profile) => void }) {
  const { interests } = useSocial();
  const [name, setName] = useState(me.name);
  const [un, setUn] = useState(me.username);
  const [bio, setBio] = useState(me.bio);
  const [picked, setPicked] = useState(me.interests);
  const [avatar, setAvatar] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const save = async () => {
    setErr(null);
    try {
      onDone(await api<Profile>('/social/me', { method: 'PATCH', body: { name, username: un, bio, interests: picked, ...(avatar ? { avatar } : {}) } }));
    } catch (e) {
      setErr((e as Error).message);
    }
  };
  return (
    <Sheet visible={visible} onClose={onClose} title="Profil">
      <ScrollView style={{ maxHeight: 520 }} keyboardShouldPersistTaps="handled">
        <Pressable onPress={async () => setAvatar(await pickImage({ square: true, width: 320 }))} style={{ alignSelf: 'center', alignItems: 'center' }}>
          {avatar ? <Image source={{ uri: avatar }} style={{ width: 84, height: 84, borderRadius: 42 }} /> : <Avatar user={me} size={84} />}
          <T v="smallStrong" style={{ color: colors.primary, marginTop: 6 }}>Rasmni o'zgartirish</T>
        </Pressable>
        <Input label="Ism" value={name} onChangeText={setName} />
        <Input label="Username" icon="at" value={un} onChangeText={(t) => setUn(t.toLowerCase().replace(/[^a-z0-9_.]/g, ''))} autoCapitalize="none" style={{ marginTop: 10 }} />
        <Input label="Bio" value={bio} onChangeText={setBio} maxLength={160} style={{ marginTop: 10 }} />
        <Row style={{ flexWrap: 'wrap', marginTop: 12 }} gap={6}>
          {interests.map((i) => {
            const on = picked.includes(i);
            return <Pressable key={i} onPress={() => setPicked(on ? picked.filter((x) => x !== i) : [...picked, i])} style={[s.chip, on && s.chipOn]}><T v="smallStrong" style={{ color: on ? colors.white : colors.text }}>{i}</T></Pressable>;
          })}
        </Row>
        {err && <T v="small" style={{ color: colors.danger, marginTop: 8 }}>{err}</T>}
        <Button title="Saqlash" onPress={save} style={{ marginTop: space(2) }} />
      </ScrollView>
    </Sheet>
  );
}

// =====================================================================================  Coinlar
interface CoinWallet { balance: number; earned: number; spent: number; value: number; maxAbonPct: number; ledger: { id: string; type: string; amount: number; reason: string; at: string }[] }
export function CoinsScreen() {
  const nav = useNav();
  const { me } = useSocial();
  const [w, setW] = useState<CoinWallet | null>(null);
  useEffect(() => {
    api<CoinWallet>('/payment/coins/my').then(setW).catch(() => {});
  }, []);
  const earn: [string, string, string][] = [
    ['business-outline', 'Joyga tashrif (QR skanerlanganda)', '+10 ⭐  +15 coin'],
    ['game-controller-outline', 'Guruh viktorinasida g\'alaba', '+20–40 ⭐ va coin'],
    ['gift-outline', 'Kunlik bonus (ketma-ket kunlar)', '+3–10 coin'],
    ['create-outline', 'Post joylash', '+5 ⭐  +3 coin'],
    ['heart-outline', 'Postingizga like', '+1 ⭐  +1 coin'],
    ['chatbubble-outline', 'Izoh / guruhda xabar', '+1–2 ⭐'],
    ['person-add-outline', 'Yangi obunachi', '+2 ⭐  +1 coin'],
  ];
  return (
    <Screen header={<Header title="Yulduz va coinlar" />}>
      <LinearGradient colors={['#2B0059', '#7C2086', '#D670D1']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.coinHero}>
        <Text style={{ color: 'rgba(255,255,255,0.75)', fontFamily: font.medium }}>Coin balansi</Text>
        <Row gap={8} style={{ alignItems: 'flex-end', marginTop: 4 }}>
          <Text style={{ color: colors.white, fontFamily: font.bold, fontSize: 44, lineHeight: 48 }}>{w?.balance ?? me?.coins ?? 0}</Text>
          <Text style={{ color: colors.white, fontFamily: font.medium, marginBottom: 8 }}>coin</Text>
        </Row>
        <Text style={{ color: 'rgba(255,255,255,0.8)', fontFamily: font.regular }}>≈ {som((w?.balance ?? 0) * (w?.value ?? 500))} · 1 coin = {w?.value ?? 500} so'm</Text>
        <Row gap={8} style={{ marginTop: 14 }}>
          <StatPill icon="star" value={me?.stars ?? 0} label={`yulduz · ${me?.level.name ?? ''}`} color="#F2C94C" />
          <StatPill icon="trending-up" value={w?.earned ?? 0} label="jami yig'ilgan" color={colors.accent} />
        </Row>
      </LinearGradient>

      <T v="h2" style={{ marginTop: space(3), marginBottom: space(1.5) }}>Coinni qayerga ishlatish</T>
      <Card onPress={() => nav.goTab('search', {})}>
        <Row gap={12}>
          <View style={s.coinIcon}><Ionicons name="ticket-outline" size={22} color={colors.primary} /></View>
          <View style={{ flex: 1 }}>
            <T v="bodyStrong">Bepul kirish</T>
            <T v="caption">Istalgan joyni bron qilishda "Coin bilan" to'lovni tanlang</T>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
        </Row>
      </Card>
      <Card onPress={() => nav.push({ name: 'buy' })} style={{ marginTop: 10 }}>
        <Row gap={12}>
          <View style={s.coinIcon}><Ionicons name="card-outline" size={22} color={colors.primary} /></View>
          <View style={{ flex: 1 }}>
            <T v="bodyStrong">Oylik tarif to'lovi</T>
            <T v="caption">Obuna narxining {Math.round((w?.maxAbonPct ?? 0.3) * 100)}% gachasini coin bilan to'lang</T>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
        </Row>
      </Card>

      <T v="h2" style={{ marginTop: space(3), marginBottom: space(1.5) }}>Qanday yig'iladi</T>
      <Card style={{ gap: 12 }}>
        {earn.map(([icon, title, v]) => (
          <Row key={title} gap={10}>
            <Ionicons name={icon as any} size={20} color={colors.primary} />
            <T v="small" style={{ flex: 1, color: colors.text }}>{title}</T>
            <T v="smallStrong" style={{ color: colors.free }}>{v}</T>
          </Row>
        ))}
        <T v="caption">Ijtimoiy faollik uchun kuniga {60} coingacha (spamga qarshi). Tashrif va o'yinlar — cheklovsiz.</T>
      </Card>

      <T v="h2" style={{ marginTop: space(3), marginBottom: space(1.5) }}>Tarix</T>
      <Card>
        {!w?.ledger.length && <T v="small">Hali harakat yo'q</T>}
        {w?.ledger.map((l, i) => (
          <Row key={l.id} style={{ paddingVertical: 10, borderTopWidth: i ? 1 : 0, borderTopColor: colors.border }}>
            <View style={{ flex: 1 }}>
              <T v="smallStrong">{l.reason}</T>
              <T v="caption">{ago(l.at)}</T>
            </View>
            <T v="bodyStrong" style={{ color: l.amount > 0 ? colors.free : colors.danger }}>{l.amount > 0 ? '+' : ''}{l.amount}</T>
          </Row>
        ))}
      </Card>
    </Screen>
  );
}

const s = StyleSheet.create({
  round: { width: 42, height: 42, borderRadius: 21, backgroundColor: colors.white, borderWidth: 1, borderColor: '#ECE6F0', alignItems: 'center', justifyContent: 'center', shadowColor: '#3B1046', shadowOpacity: 0.08, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 2 },
  meCard: { marginTop: space(1.5), borderRadius: 20, padding: 14 },
  daily: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: '#F2C94C', paddingHorizontal: 10, height: 32, borderRadius: 999 },
  chatRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: space(2), paddingVertical: 11 },
  unread: { minWidth: 22, height: 22, borderRadius: 11, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6, marginLeft: 8 },
  liveDot: { position: 'absolute', right: -2, bottom: -2, width: 20, height: 20, borderRadius: 10, backgroundColor: '#E0245E', borderWidth: 2, borderColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  roomHead: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: space(0.5), paddingRight: space(1), paddingVertical: 8, backgroundColor: colors.white, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#DCD5E2' },
  backBtn: { width: 36, height: 40, alignItems: 'center', justifyContent: 'center' },
  headBtn: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primarySoft, marginLeft: 4 },
  callBar: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: space(2), paddingVertical: 9 },
  joinPill: { backgroundColor: colors.white, paddingHorizontal: 12, height: 30, borderRadius: 15, justifyContent: 'center' },
  livePulse: { width: 9, height: 9, borderRadius: 5, backgroundColor: colors.white },
  sys: { alignSelf: 'center', backgroundColor: 'rgba(43,0,89,0.08)', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12, marginVertical: 6, maxWidth: '85%', alignItems: 'center' },
  dateSep: { alignSelf: 'center', backgroundColor: 'rgba(43,0,89,0.28)', paddingHorizontal: 12, paddingVertical: 4, borderRadius: 12, marginVertical: 10 },
  dateSepText: { color: colors.white, fontFamily: font.semibold, fontSize: 12.5 },
  emptyChat: { alignSelf: 'center', alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.85)', padding: 22, borderRadius: 22, marginTop: 60, width: 240 },
  bubble: { paddingHorizontal: 12, paddingTop: 7, paddingBottom: 6, borderRadius: 20 },
  mine: { borderBottomRightRadius: 6 },
  theirs: { backgroundColor: colors.white, borderBottomLeftRadius: 6, shadowColor: '#2B0059', shadowOpacity: 0.07, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 1 },
  time: { fontSize: 11, color: colors.busy, fontFamily: font.regular },
  imgTime: { position: 'absolute', right: 10, bottom: 8, backgroundColor: 'rgba(0,0,0,0.45)', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 8 },
  moreBtn: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', opacity: 0.7 },
  quote: { borderLeftWidth: 3, borderLeftColor: colors.primary, backgroundColor: colors.primarySoft, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4, marginBottom: 6 },
  quoteMine: { backgroundColor: 'rgba(255,255,255,0.16)', borderLeftColor: colors.white },
  reactChip: { flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: colors.primarySoft, paddingHorizontal: 8, height: 24, borderRadius: 12 },
  callCard: { alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.white, borderRadius: 18, padding: 10, paddingRight: 12, marginVertical: 6, width: '82%', shadowColor: '#2B0059', shadowOpacity: 0.08, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 1 },
  callIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  callJoin: { backgroundColor: colors.free, paddingHorizontal: 12, height: 32, borderRadius: 16, justifyContent: 'center' },
  reactBtn: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  replyBar: { backgroundColor: colors.white, paddingHorizontal: space(2), paddingVertical: 8, borderTopWidth: 1, borderTopColor: colors.border, gap: 10 },
  composer: { backgroundColor: colors.white, paddingHorizontal: space(1), paddingVertical: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#DCD5E2', alignItems: 'flex-end' },
  inputPill: { flex: 1, flexDirection: 'row', alignItems: 'flex-end', backgroundColor: '#F4F1F6', borderRadius: 22, borderWidth: 1, borderColor: '#ECE6F0' },
  input: { flex: 1, minHeight: 44, maxHeight: 120, paddingHorizontal: 10, paddingTop: 12, paddingBottom: 11, fontFamily: font.regular, fontSize: 16, color: colors.text },
  send: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  game: { borderRadius: 18, padding: 14, marginVertical: 6, alignSelf: 'stretch' },
  option: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 14, height: 44, borderRadius: 12 },
  composeCard: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.white, borderRadius: radius.card + 4, borderWidth: 1, borderColor: colors.border, padding: 14 },
  plus: { width: 30, height: 30, borderRadius: 15, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  chip: { paddingHorizontal: 14, height: 34, borderRadius: 999, borderWidth: 1, borderColor: colors.border, justifyContent: 'center', backgroundColor: colors.white },
  chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  postInput: { minHeight: 110, borderRadius: 12, borderWidth: 1.5, borderColor: colors.border, padding: 12, fontFamily: font.regular, fontSize: 16, color: colors.text, textAlignVertical: 'top' },
  removeImg: { position: 'absolute', right: 8, top: 8, width: 28, height: 28, borderRadius: 14, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center' },
  emoji: { width: 42, height: 42, borderRadius: 12, borderWidth: 1.5, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  rankRow: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.white, borderRadius: radius.card, borderWidth: 1, borderColor: colors.border, padding: 10 },
  followBtn: { paddingHorizontal: 14, height: 34, borderRadius: 999, backgroundColor: colors.primary, borderWidth: 1, borderColor: colors.primary, justifyContent: 'center' },
  tag: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: colors.primarySoft },
  coinHero: { borderRadius: 22, padding: 18 },
  coinIcon: { width: 44, height: 44, borderRadius: 12, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
});

