import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { api } from '../api';
import { useNav } from '../store/Nav';
import { useSocial } from '../store/Social';
import { font } from '../theme';
import { Avatar } from './social';

/** Telegram kabi kiruvchi qo'ng'iroq oynasi (shaxsiy chatda boshqa odam qo'ng'iroq qilganda) */
export function IncomingCall() {
  const { me, chats, refreshChats } = useSocial();
  const nav = useNav();
  const [dismissed, setDismissed] = useState<string[]>([]);
  const pulse = useRef(new Animated.Value(0)).current;
  const inCall = nav.route.name === 'call';
  const c = !inCall && me ? chats.find((x) => x.type === 'direct' && x.call && x.call.participants > 0 && x.call.startedBy.userId !== me.userId && !x.call.people?.some((p) => p.userId === me.userId) && !dismissed.includes(x.call.id)) : undefined;

  useEffect(() => {
    if (!c) return;
    const loop = Animated.loop(Animated.timing(pulse, { toValue: 1, duration: 1600, easing: Easing.out(Easing.quad), useNativeDriver: true }));
    loop.start();
    const buzz = setInterval(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {}), 2000);
    return () => { loop.stop(); clearInterval(buzz); };
  }, [c?.call?.id]);

  if (!c || !c.call) return null;
  const call = c.call;
  const accept = () => {
    setDismissed((d) => [...d, call.id]);
    nav.push({ name: 'call', chatId: c.id, video: call.video, title: c.name });
  };
  const decline = async () => {
    setDismissed((d) => [...d, call.id]);
    await api(`/social/chats/${c.id}/call`, { method: 'DELETE' }).catch(() => {});
    refreshChats();
  };
  const ring = (d: number) => ({ opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.5 - d * 0.15, 0] }), transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.7 + d * 0.3] }) }] });

  return (
    <Modal visible transparent animationType="fade" onRequestClose={decline}>
      <LinearGradient colors={['#2B0059', '#140A1D']} style={s.wrap}>
        <Text style={s.kicker}>{call.video ? 'JoySpace · video qo\'ng\'iroq' : 'JoySpace · audio qo\'ng\'iroq'}</Text>
        <View style={{ alignItems: 'center', justifyContent: 'center', marginTop: 70 }}>
          <Animated.View style={[s.ring, ring(0)]} />
          <Animated.View style={[s.ring, ring(1)]} />
          <Avatar user={c.peer} size={128} />
        </View>
        <Text style={s.name}>{c.name}</Text>
        <Text style={s.sub}>sizga qo'ng'iroq qilyapti…</Text>
        <View style={s.actions}>
          <View style={{ alignItems: 'center' }}>
            <Pressable onPress={decline} style={[s.btn, { backgroundColor: '#E5484D' }]}><Ionicons name="call" size={30} color="#fff" style={{ transform: [{ rotate: '135deg' }] }} /></Pressable>
            <Text style={s.cap}>Rad etish</Text>
          </View>
          <View style={{ alignItems: 'center' }}>
            <Pressable onPress={accept} style={[s.btn, { backgroundColor: '#30B45A' }]}><Ionicons name={call.video ? 'videocam' : 'call'} size={30} color="#fff" /></Pressable>
            <Text style={s.cap}>Qabul qilish</Text>
          </View>
        </View>
      </LinearGradient>
    </Modal>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, alignItems: 'center', paddingTop: 90 },
  kicker: { color: 'rgba(255,255,255,0.7)', fontFamily: font.medium, fontSize: 14 },
  ring: { position: 'absolute', width: 128, height: 128, borderRadius: 64, backgroundColor: '#D670D1' },
  name: { color: '#fff', fontFamily: font.bold, fontSize: 30, marginTop: 36, letterSpacing: -0.5 },
  sub: { color: 'rgba(255,255,255,0.7)', fontFamily: font.regular, fontSize: 16, marginTop: 6 },
  actions: { position: 'absolute', bottom: 80, left: 0, right: 0, flexDirection: 'row', justifyContent: 'space-evenly' },
  btn: { width: 76, height: 76, borderRadius: 38, alignItems: 'center', justifyContent: 'center' },
  cap: { color: '#fff', fontFamily: font.medium, fontSize: 13, marginTop: 10 },
});
