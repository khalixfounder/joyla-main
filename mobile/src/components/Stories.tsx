import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Easing, Image, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { api } from '../api';
import { pickImage } from '../logic/images';
import { ago } from '../logic/rules';
import { useNav } from '../store/Nav';
import { Brief, useSocial } from '../store/Social';
import { colors, font } from '../theme';
import { Avatar } from './social';
import { photoUri } from './VenueMedia';

export interface Story { id: string; userId: string; image?: string; text: string; bg: string; at: string; seen: boolean; likes: number; liked: boolean; views?: number }
export interface StoryUser { user: Brief; items: Story[]; allSeen: boolean; mine: boolean }

const DURATION = 5500;
const BGS = ['#7C2086', '#2B0059', '#B4236B', '#0E7C66', '#1F5FBF', '#C2410C', '#16121A'];
const RING = ['#F58529', '#DD2A7B', '#8134AF', '#7C2086'] as const;

/** Telegram/Instagram uslubidagi storislar qatori (Hamjamiyat tepasida) */
export function StoriesBar() {
  const { me } = useSocial();
  const [list, setList] = useState<StoryUser[]>([]);
  const [open, setOpen] = useState<number | null>(null);
  const [compose, setCompose] = useState(false);
  const load = useCallback(() => api<StoryUser[]>('/social/stories').then(setList).catch(() => {}), []);
  useEffect(() => {
    load();
    const t = setInterval(load, 30000);
    return () => clearInterval(t);
  }, [load]);
  const mineIdx = list.findIndex((x) => x.mine);
  const others = list.filter((x) => !x.mine);

  return (
    <>
      <ScrollView horizontal style={{ flexGrow: 0 }} showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 14, paddingHorizontal: 16, paddingVertical: 10 }}>
        <Pressable onPress={() => (mineIdx >= 0 ? setOpen(mineIdx) : setCompose(true))} style={s.item}>
          <View>
            {mineIdx >= 0 ? <Ring seen={false}><Avatar user={me} size={60} /></Ring> : <View style={s.selfWrap}><Avatar user={me} size={60} /></View>}
            <Pressable onPress={() => setCompose(true)} hitSlop={8} style={s.plus}><Ionicons name="add" size={16} color={colors.white} /></Pressable>
          </View>
          <Text style={s.name} numberOfLines={1}>Siz</Text>
        </Pressable>
        {others.map((u) => (
          <Pressable key={u.user.userId} onPress={() => setOpen(list.indexOf(u))} style={s.item}>
            <Ring seen={u.allSeen}><Avatar user={u.user} size={60} /></Ring>
            <Text style={[s.name, !u.allSeen && { color: colors.text, fontFamily: font.semibold }]} numberOfLines={1}>{u.user.staff ? `✓ ${u.user.name}` : u.user.name.split(' ')[0]}</Text>
          </Pressable>
        ))}
      </ScrollView>
      {open !== null && list[open] && <StoryViewer list={list} start={open} onClose={() => { setOpen(null); load(); }} />}
      <StoryComposer visible={compose} onClose={() => setCompose(false)} onDone={() => { setCompose(false); load(); }} />
    </>
  );
}

function Ring({ seen, children }: { seen: boolean; children: React.ReactNode }) {
  if (seen) return <View style={[s.ring, { borderWidth: 2, borderColor: '#D9D4DE', padding: 2 }]}>{children}</View>;
  return (
    <LinearGradient colors={RING} start={{ x: 0, y: 1 }} end={{ x: 1, y: 0 }} style={[s.ring, { padding: 2.5 }]}>
      <View style={{ backgroundColor: colors.white, borderRadius: 40, padding: 2 }}>{children}</View>
    </LinearGradient>
  );
}

// ----------------------------------------------------------------------------- Ko'ruvchi
function StoryViewer({ list, start, onClose }: { list: StoryUser[]; start: number; onClose: () => void }) {
  const nav = useNav();
  const [ui, setUi] = useState(start);
  const [ii, setIi] = useState(() => Math.max(0, list[start].items.findIndex((x) => !x.seen)));
  const [items, setItems] = useState(list[start].items);
  const [paused, setPaused] = useState(false);
  const [reply, setReply] = useState('');
  const [viewers, setViewers] = useState<(Brief & { at: string; liked: boolean })[] | null>(null);
  const [sent, setSent] = useState(false);
  const prog = useRef(new Animated.Value(0)).current;
  const anim = useRef<Animated.CompositeAnimation | null>(null);
  const heart = useRef(new Animated.Value(0)).current;
  const u = list[ui];
  const st = items[ii];

  useEffect(() => { setItems(list[ui].items); }, [ui]);
  // Ko'rildi deb belgilash
  useEffect(() => {
    if (st && !u.mine && !st.seen) api(`/social/stories/${st.id}/view`, { method: 'POST' }).catch(() => {});
  }, [st?.id]);

  const next = () => {
    if (ii < items.length - 1) setIi(ii + 1);
    else if (ui < list.length - 1) { setUi(ui + 1); setIi(0); }
    else onClose();
  };
  const prev = () => {
    if (ii > 0) setIi(ii - 1);
    else if (ui > 0) { const p = ui - 1; setUi(p); setIi(list[p].items.length - 1); }
    else { prog.setValue(0); run(0); }
  };
  const run = (from: number) => {
    anim.current?.stop();
    anim.current = Animated.timing(prog, { toValue: 1, duration: DURATION * (1 - from), easing: Easing.linear, useNativeDriver: false });
    anim.current.start(({ finished }) => finished && next());
  };
  useEffect(() => {
    prog.setValue(0);
    if (!paused) run(0);
    return () => anim.current?.stop();
  }, [ui, ii]);
  useEffect(() => {
    if (paused) anim.current?.stop();
    else run((prog as any)._value ?? 0);
  }, [paused]);

  const like = async () => {
    if (!st || u.mine) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    if (!st.liked) Animated.sequence([Animated.spring(heart, { toValue: 1, useNativeDriver: true, speed: 30 }), Animated.timing(heart, { toValue: 0, duration: 400, delay: 300, useNativeDriver: true })]).start();
    const r = await api<Story>(`/social/stories/${st.id}/like`, { method: 'POST' }).catch(() => null);
    if (r) setItems((x) => x.map((y) => (y.id === r.id ? { ...y, liked: r.liked, likes: r.likes } : y)));
  };
  const sendReply = async () => {
    const t = reply.trim();
    if (!t || !st) return;
    setReply('');
    const r = await api<{ chatId: string }>(`/social/stories/${st.id}/reply`, { method: 'POST', body: { text: t } }).catch(() => null);
    if (r) { setSent(true); setTimeout(() => setSent(false), 1600); }
    setPaused(false);
  };
  const showViewers = async () => {
    setPaused(true);
    setViewers(await api(`/social/stories/${st.id}/viewers`).catch(() => []));
  };
  const remove = async () => {
    await api(`/social/stories/${st.id}`, { method: 'DELETE' }).catch(() => {});
    onClose();
  };
  if (!st) return null;

  return (
    <Modal visible animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: '#000' }}>
        <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom']}>
          <View style={{ flex: 1, borderRadius: 14, overflow: 'hidden', backgroundColor: st.bg }}>
            {st.image ? (
              <>
                <Image source={{ uri: photoUri(st.image) }} style={StyleSheet.absoluteFill} resizeMode="cover" blurRadius={Platform.OS === 'web' ? 0 : 30} />
                <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.35)' }]} />
                <Image source={{ uri: photoUri(st.image) }} style={StyleSheet.absoluteFill} resizeMode="contain" />
                {!!st.text && <View style={s.caption}><Text style={s.captionText}>{st.text}</Text></View>}
              </>
            ) : (
              <LinearGradient colors={[st.bg, shade(st.bg)]} style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center', padding: 32 }]}>
                <Text style={s.bigText}>{st.text}</Text>
              </LinearGradient>
            )}
            <LinearGradient colors={['rgba(0,0,0,0.55)', 'transparent']} style={s.topShade} pointerEvents="none" />
            {/* Tegish zonalari: chap — oldingi, o'ng — keyingi, bosib turish — pauza */}
            <View style={[StyleSheet.absoluteFill, { flexDirection: 'row', top: 70, bottom: 90 }]}>
              <Pressable style={{ flex: 1 }} onPress={prev} onLongPress={() => setPaused(true)} onPressOut={() => paused && !viewers && setPaused(false)} delayLongPress={180} />
              <Pressable style={{ flex: 2 }} onPress={next} onLongPress={() => setPaused(true)} onPressOut={() => paused && !viewers && setPaused(false)} delayLongPress={180} />
            </View>
            <View style={s.bars}>
              {items.map((x, i) => (
                <View key={x.id} style={s.bar}>
                  <Animated.View style={[s.barFill, { width: i < ii ? '100%' : i > ii ? '0%' : prog.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }]} />
                </View>
              ))}
            </View>
            <View style={s.head}>
              <Pressable style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }} onPress={() => { onClose(); nav.push({ name: 'user', id: u.user.userId }); }}>
                <Avatar user={u.user} size={36} />
                <View>
                  <Text style={s.headName}>{u.mine ? 'Sizning storisingiz' : u.user.name}{!u.mine && u.user.staff ? '  ✓' : ''}</Text>
                  <Text style={s.headTime}>{ago(st.at)}</Text>
                </View>
              </Pressable>
              {u.mine && <Pressable accessibilityRole="button" accessibilityLabel="O'chirish" onPress={remove} hitSlop={10} style={s.headBtn}><Ionicons name="trash-outline" size={20} color="#fff" /></Pressable>}
              <Pressable accessibilityRole="button" accessibilityLabel="Yopish" onPress={onClose} hitSlop={10} style={s.headBtn}><Ionicons name="close" size={26} color="#fff" /></Pressable>
            </View>
            <Animated.View pointerEvents="none" style={[s.bigHeart, { opacity: heart, transform: [{ scale: heart.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1.15] }) }] }]}>
              <Ionicons name="heart" size={110} color="#FF3B5C" />
            </Animated.View>
            {sent && <View style={s.sent}><Ionicons name="checkmark-circle" size={18} color="#fff" /><Text style={{ color: '#fff', fontFamily: font.semibold }}>Javob yuborildi</Text></View>}
          </View>
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
            {u.mine ? (
              <Pressable onPress={showViewers} style={s.mineBar}>
                <Ionicons name="eye-outline" size={20} color="#fff" />
                <Text style={{ color: '#fff', fontFamily: font.semibold, fontSize: 15 }}>{st.views ?? 0} kishi ko'rdi</Text>
                <View style={{ flex: 1 }} />
                <Ionicons name="heart" size={18} color="#FF3B5C" />
                <Text style={{ color: '#fff', fontFamily: font.semibold }}>{st.likes}</Text>
              </Pressable>
            ) : (
              u.user.staff ? (
              <View style={[s.replyRow, { justifyContent: 'space-between' }]}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flex: 1 }}>
                  <Ionicons name="shield-checkmark" size={18} color="#fff" />
                  <Text style={{ color: '#fff', fontFamily: font.semibold, fontSize: 14 }} numberOfLines={1}>{u.user.staff === 'admin' ? 'JoySpace rasmiy storisi' : 'Hamkor storisi · joy sahifasidan bron qiling'}</Text>
                </View>
                <Pressable onPress={like} style={s.roundBtn}><Ionicons name={st.liked ? 'heart' : 'heart-outline'} size={28} color={st.liked ? '#FF3B5C' : '#fff'} /></Pressable>
              </View>
              ) : (
              <View style={s.replyRow}>
                <TextInput value={reply} onChangeText={setReply} onFocus={() => setPaused(true)} onBlur={() => !reply && setPaused(false)} onSubmitEditing={sendReply} placeholder={`${u.user.name.split(' ')[0]}ga javob yozing…`} placeholderTextColor="rgba(255,255,255,0.6)" style={s.replyInput} returnKeyType="send" />
                {reply.trim() ? (
                  <Pressable onPress={sendReply} style={s.roundBtn}><Ionicons name="send" size={20} color="#fff" /></Pressable>
                ) : (
                  <Pressable onPress={like} style={s.roundBtn}><Ionicons name={st.liked ? 'heart' : 'heart-outline'} size={28} color={st.liked ? '#FF3B5C' : '#fff'} /></Pressable>
                )}
              </View>
              )
            )}
          </KeyboardAvoidingView>
        </SafeAreaView>
        {viewers && (
          <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' }]} onPress={() => { setViewers(null); setPaused(false); }}>
            <Pressable style={s.viewersSheet}>
              <Text style={{ fontFamily: font.bold, fontSize: 18, marginBottom: 12 }}>Ko'rganlar · {viewers.length}</Text>
              <ScrollView style={{ maxHeight: 360 }}>
                {viewers.length === 0 && <Text style={{ color: colors.textMuted, fontFamily: font.regular }}>Hali hech kim ko'rmadi</Text>}
                {viewers.map((v) => (
                  <View key={v.userId} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 }}>
                    <Avatar user={v} size={40} />
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontFamily: font.semibold, fontSize: 15, color: colors.text }}>{v.name}</Text>
                      <Text style={{ fontFamily: font.regular, fontSize: 12.5, color: colors.textMuted }}>@{v.username} · {ago(v.at)}</Text>
                    </View>
                    {v.liked && <Ionicons name="heart" size={18} color="#FF3B5C" />}
                  </View>
                ))}
              </ScrollView>
            </Pressable>
          </Pressable>
        )}
      </View>
    </Modal>
  );
}

const shade = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => Math.max(0, Math.round(v * 0.55)).toString(16).padStart(2, '0');
  return `#${f(n >> 16)}${f((n >> 8) & 255)}${f(n & 255)}`;
};

// ----------------------------------------------------------------------------- Yaratish
function StoryComposer({ visible, onClose, onDone }: { visible: boolean; onClose: () => void; onDone: () => void }) {
  const [image, setImage] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [bg, setBg] = useState(BGS[0]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [quota, setQuota] = useState<{ used: number; limit: number; free: number; price: number; nextFreeAt: string | null } | null>(null);
  const [coins, setCoins] = useState(0);
  useEffect(() => {
    if (!visible) return;
    api<{ coins: number; storyQuota: typeof quota }>('/social/me').then((m) => { setQuota(m.storyQuota); setCoins(m.coins); }).catch(() => {});
  }, [visible]);
  const paid = !!quota && quota.free === 0;
  const short = paid && coins < quota!.price;
  const reset = () => { setImage(null); setText(''); setErr(null); };
  const publish = async () => {
    setBusy(true);
    setErr(null);
    try {
      await api('/social/stories', { method: 'POST', body: { image: image ?? undefined, text: text.trim(), bg } });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      reset();
      onDone();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: '#000' }}>
        <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom']}>
          <View style={{ flex: 1, borderRadius: 14, overflow: 'hidden', backgroundColor: bg }}>
            {image ? (
              <Image source={{ uri: image }} style={StyleSheet.absoluteFill} resizeMode="cover" />
            ) : (
              <LinearGradient colors={[bg, shade(bg)]} style={StyleSheet.absoluteFill} />
            )}
            <View style={[StyleSheet.absoluteFill, { justifyContent: image ? 'flex-end' : 'center', padding: 24, paddingBottom: image ? 110 : 24 }]}>
              <TextInput value={text} onChangeText={setText} placeholder={image ? 'Izoh qo\'shing…' : 'Nima yangilik?'} placeholderTextColor="rgba(255,255,255,0.6)" multiline maxLength={300}
                style={[image ? s.captionText : s.bigText, image && s.caption, { minHeight: 50 }, Platform.OS === 'web' && ({ outlineStyle: 'none' } as object)]} />
            </View>
            <View style={s.composeHead}>
              <Pressable accessibilityRole="button" accessibilityLabel="Yopish" onPress={() => { reset(); onClose(); }} hitSlop={10} style={s.headBtn}><Ionicons name="close" size={28} color="#fff" /></Pressable>
              <Text style={[s.headName, { flex: 1, textAlign: 'center' }]}>Yangi storis</Text>
              <View style={{ width: 36 }} />
            </View>
            {quota && (
              <View style={s.quota}>
                <Ionicons name={paid ? 'logo-bitcoin' : 'sparkles'} size={14} color="#fff" />
                <Text style={s.quotaText}>
                  {paid
                    ? `Haftalik ${quota.limit} ta bepul storis tugadi · bu storis ${quota.price} coin (sizda ${coins})`
                    : `Bu hafta bepul: ${quota.free} / ${quota.limit} qoldi`}
                </Text>
              </View>
            )}
            {err && <View style={[s.sent, { backgroundColor: 'rgba(211,58,58,0.92)' }]}><Text style={{ color: '#fff', fontFamily: font.semibold }}>{err}</Text></View>}
          </View>
          <View style={s.composeBar}>
            <Pressable onPress={async () => { const img = await pickImage({ width: 1080 }); if (img) setImage(img); }} style={s.tool}>
              <Ionicons name="images" size={22} color="#fff" />
              <Text style={s.toolText}>{image ? 'Boshqa rasm' : 'Galereya'}</Text>
            </Pressable>
            {image ? (
              <Pressable onPress={() => setImage(null)} style={s.tool}><Ionicons name="text" size={22} color="#fff" /><Text style={s.toolText}>Matn</Text></Pressable>
            ) : (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flex: 1, minWidth: 0 }} contentContainerStyle={{ gap: 8, alignItems: 'center', paddingHorizontal: 4, paddingVertical: 4 }}>
                {BGS.map((c) => <Pressable key={c} onPress={() => setBg(c)} style={[s.swatch, { backgroundColor: c }, bg === c && { borderColor: '#fff', transform: [{ scale: 1.12 }] }]} />)}
              </ScrollView>
            )}
            <Pressable onPress={publish} disabled={busy || short || (!image && !text.trim())} style={[s.publish, (busy || short || (!image && !text.trim())) && { opacity: 0.5 }]}>
              {busy ? <ActivityIndicator color={colors.primary} /> : <><Text style={{ fontFamily: font.bold, color: colors.primary, fontSize: 15 }}>{paid ? `Joylash · ${quota!.price} coin` : 'Joylash'}</Text><Ionicons name="arrow-forward" size={18} color={colors.primary} /></>}
            </Pressable>
          </View>
        </SafeAreaView>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  item: { alignItems: 'center', width: 70 },
  ring: { borderRadius: 40 },
  selfWrap: { padding: 4.5 },
  plus: { position: 'absolute', right: 0, bottom: 0, width: 24, height: 24, borderRadius: 12, backgroundColor: colors.primary, borderWidth: 2.5, borderColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  name: { marginTop: 5, fontFamily: font.medium, fontSize: 12, color: colors.textMuted, maxWidth: 70 },
  bars: { position: 'absolute', top: 10, left: 10, right: 10, flexDirection: 'row', gap: 4 },
  bar: { flex: 1, height: 2.5, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.35)', overflow: 'hidden' },
  barFill: { height: '100%', backgroundColor: '#fff' },
  topShade: { position: 'absolute', left: 0, right: 0, top: 0, height: 120 },
  head: { position: 'absolute', top: 22, left: 12, right: 8, flexDirection: 'row', alignItems: 'center', gap: 4 },
  headName: { color: '#fff', fontFamily: font.semibold, fontSize: 15 },
  headTime: { color: 'rgba(255,255,255,0.75)', fontFamily: font.regular, fontSize: 12.5 },
  headBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  bigText: { color: '#fff', fontFamily: font.bold, fontSize: 30, lineHeight: 38, textAlign: 'center', letterSpacing: -0.5 },
  caption: { position: 'absolute', left: 16, right: 16, bottom: 18, padding: 12, borderRadius: 14, backgroundColor: 'rgba(0,0,0,0.45)' },
  captionText: { color: '#fff', fontFamily: font.medium, fontSize: 16, lineHeight: 22, textAlign: 'center' },
  bigHeart: { position: 'absolute', alignSelf: 'center', top: '38%' },
  sent: { position: 'absolute', alignSelf: 'center', top: 74, flexDirection: 'row', gap: 6, alignItems: 'center', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, backgroundColor: 'rgba(20,20,20,0.8)' },
  quota: { position: 'absolute', top: 64, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(0,0,0,0.42)', paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, maxWidth: '92%' },
  quotaText: { color: '#fff', fontFamily: font.semibold, fontSize: 12.5 },
  replyRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 10 },
  replyInput: { flex: 1, height: 46, borderRadius: 23, borderWidth: 1, borderColor: 'rgba(255,255,255,0.45)', paddingHorizontal: 18, color: '#fff', fontFamily: font.medium, fontSize: 15 },
  roundBtn: { width: 46, height: 46, alignItems: 'center', justifyContent: 'center' },
  mineBar: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 18, paddingVertical: 16 },
  viewersSheet: { backgroundColor: colors.white, borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 20, paddingBottom: 34 },
  composeHead: { position: 'absolute', top: 12, left: 8, right: 8, flexDirection: 'row', alignItems: 'center' },
  composeBar: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 12 },
  tool: { alignItems: 'center', gap: 3, minWidth: 56 },
  toolText: { color: '#fff', fontFamily: font.medium, fontSize: 11.5 },
  swatch: { width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: 'transparent' },
  publish: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#fff', paddingHorizontal: 16, height: 44, borderRadius: 22, marginLeft: 'auto', flexShrink: 0 },
});
