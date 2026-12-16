import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { useRef, useState } from 'react';
import { Animated, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { api } from '../api';
import { ago } from '../logic/rules';
import { useNav } from '../store/Nav';
import { Brief, Post } from '../store/Social';
import { colors, font, radius } from '../theme';
import { Row, T } from './ui';
import { photoUri } from './VenueMedia';

const PALETTE = ['#7C2086', '#2B0059', '#B4236C', '#1F5FA8', '#0E7C66', '#8A6A1F', '#5B3DB5', '#C2342C'];
export const colorFor = (id: string) => {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return PALETTE[h % PALETTE.length];
};
const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('') || '?';

export function Avatar({ user, size = 40, ring }: { user: { userId: string; name: string; avatar?: string } | null; size?: number; ring?: boolean }) {
  if (!user) return <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: colors.busySoft }} />;
  const inner = user.avatar ? (
    <Image source={{ uri: photoUri(user.avatar) }} style={{ width: size, height: size, borderRadius: size / 2 }} />
  ) : (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: colorFor(user.userId), alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: colors.white, fontFamily: font.bold, fontSize: size * 0.38 }}>{initials(user.name)}</Text>
    </View>
  );
  if (!ring) return inner;
  return <View style={{ padding: 2, borderRadius: size, borderWidth: 2, borderColor: colors.accent }}>{inner}</View>;
}

export function GroupAvatar({ emoji, color, size = 48 }: { emoji?: string; color?: string; size?: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: (color ?? colors.primary) + '1F', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: (color ?? colors.primary) + '33' }}>
      <Text style={{ fontSize: size * 0.45 }}>{emoji ?? '💬'}</Text>
    </View>
  );
}

const levelColors = ['#8E8794', '#1E9E5A', '#C98A00', '#7C2086', '#D33A3A'];
export function LevelBadge({ user, small }: { user: Brief; small?: boolean }) {
  const c = levelColors[user.level.index] ?? colors.primary;
  return (
    <View style={[s.level, { backgroundColor: c + '1A', borderColor: c + '40' }, small && { height: 18, paddingHorizontal: 6 }]}>
      <Ionicons name="star" size={small ? 9 : 11} color={c} />
      <Text style={{ fontFamily: font.semibold, fontSize: small ? 10 : 11, color: c }}>{user.stars} · {user.level.name}</Text>
    </View>
  );
}

export function NameLine({ user, onPress }: { user: Brief; onPress?: () => void }) {
  return (
    <Pressable onPress={onPress} style={{ flexShrink: 1 }}>
      <Row gap={4}>
        <T v="smallStrong" numberOfLines={1} style={{ flexShrink: 1 }}>{user.name}</T>
        {user.verified && <Ionicons name="checkmark-circle" size={14} color={colors.primary} />}
      </Row>
      <T v="caption" numberOfLines={1}>@{user.username}</T>
    </Pressable>
  );
}

/** Lenta posti: like (yurak animatsiyasi), izohlar, muallif profiliga o'tish */
export function PostCard({ post, onChange, onComments }: { post: Post; onChange: (p: Post) => void; onComments: (p: Post) => void }) {
  const nav = useNav();
  const heart = useRef(new Animated.Value(1)).current;
  const big = useRef(new Animated.Value(0)).current;
  const lastTap = useRef(0);
  const [busy, setBusy] = useState(false);
  const like = async (force?: boolean) => {
    if (busy || (force && post.liked)) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    Animated.sequence([Animated.spring(heart, { toValue: 1.35, useNativeDriver: true, speed: 50 }), Animated.spring(heart, { toValue: 1, useNativeDriver: true, speed: 20 })]).start();
    onChange({ ...post, liked: !post.liked, likes: post.likes + (post.liked ? -1 : 1) });
    setBusy(true);
    try {
      onChange(await api<Post>(`/social/posts/${post.id}/like`, { method: 'POST' }));
    } catch {
      onChange(post);
    } finally {
      setBusy(false);
    }
  };
  const doubleTap = () => {
    const t = Date.now();
    if (t - lastTap.current < 300) {
      big.setValue(0);
      Animated.sequence([Animated.spring(big, { toValue: 1, useNativeDriver: true, speed: 18, bounciness: 14 }), Animated.delay(400), Animated.timing(big, { toValue: 0, duration: 200, useNativeDriver: true })]).start();
      like(true);
    }
    lastTap.current = t;
  };
  const open = () => nav.push({ name: 'user', id: post.user.userId });
  return (
    <View style={s.post}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Row gap={10} style={{ flex: 1 }}>
          <Pressable onPress={open}><Avatar user={post.user} size={40} /></Pressable>
          <View style={{ flex: 1 }}>
            <NameLine user={post.user} onPress={open} />
          </View>
        </Row>
        <View style={{ alignItems: 'flex-end', gap: 4 }}>
          <LevelBadge user={post.user} small />
          <T v="caption">{ago(post.at)}</T>
        </View>
      </Row>
      <Pressable onPress={doubleTap}>
        {!!post.text && <T style={{ marginTop: 10 }}>{post.text}</T>}
        {post.image && <Image source={{ uri: photoUri(post.image) }} style={s.postImg} resizeMode="cover" />}
        <Animated.View pointerEvents="none" style={[s.bigHeart, { opacity: big, transform: [{ scale: big.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1.2] }) }] }]}>
          <Ionicons name="heart" size={90} color="#fff" />
        </Animated.View>
      </Pressable>
      <Row gap={18} style={{ marginTop: 12 }}>
        <Pressable onPress={() => like()} hitSlop={8}>
          <Row gap={6}>
            <Animated.View style={{ transform: [{ scale: heart }] }}>
              <Ionicons name={post.liked ? 'heart' : 'heart-outline'} size={22} color={post.liked ? '#E0245E' : colors.text} />
            </Animated.View>
            <T v="smallStrong">{post.likes}</T>
          </Row>
        </Pressable>
        <Pressable onPress={() => onComments(post)} hitSlop={8}>
          <Row gap={6}>
            <Ionicons name="chatbubble-outline" size={20} color={colors.text} />
            <T v="smallStrong">{post.comments.length}</T>
          </Row>
        </Pressable>
      </Row>
      {post.comments.slice(-2).map((c) => (
        <T key={c.id} v="small" numberOfLines={2} style={{ marginTop: 6, color: colors.text }}>
          <T v="smallStrong">@{c.user.username} </T>
          {c.text}
        </T>
      ))}
    </View>
  );
}

export function StatPill({ icon, value, label, color, onPress }: { icon: keyof typeof Ionicons.glyphMap; value: string | number; label: string; color: string; onPress?: () => void }) {
  return (
    <Pressable onPress={onPress} style={[s.stat, { flex: 1 }]}>
      <Row gap={6}>
        <Ionicons name={icon} size={16} color={color} />
        <Text style={{ fontFamily: font.bold, fontSize: 20, color: colors.white }}>{value}</Text>
      </Row>
      <Text style={{ fontFamily: font.medium, fontSize: 11.5, color: 'rgba(255,255,255,0.7)', marginTop: 2 }}>{label}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  level: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 22, paddingHorizontal: 8, borderRadius: 999, borderWidth: 1, alignSelf: 'flex-start' },
  post: { backgroundColor: colors.white, borderRadius: radius.card + 4, padding: 14, borderWidth: 1, borderColor: colors.border },
  postImg: { width: '100%', aspectRatio: 1.25, borderRadius: 12, marginTop: 10, backgroundColor: colors.busySoft },
  bigHeart: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  stat: { backgroundColor: 'rgba(255,255,255,0.1)', borderRadius: 14, padding: 12, borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' },
});
