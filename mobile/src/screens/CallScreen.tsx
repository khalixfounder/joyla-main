import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useRef } from 'react';
import { Platform, Pressable, StatusBar, StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { API, getToken } from '../api';
import { useNav } from '../store/Nav';
import { useSocial } from '../store/Social';

/** Ilova ichidagi video/audio qo'ng'iroq (WebRTC). Sahifa social-servisdan keladi — boshqa ilovaga chiqilmaydi. */
export function CallScreen({ chatId, video, title }: { chatId: string; video: boolean; title?: string }) {
  const nav = useNav();
  const { me, refreshChats } = useSocial();
  const closed = useRef(false);
  const params = new URLSearchParams({ t: getToken() ?? '', video: video ? '1' : '0', name: me?.name ?? '', avatar: me?.avatar ?? '', title: title ?? '' });
  const url = `${API}/social/call/${encodeURIComponent(chatId)}#${params.toString()}`;

  const done = () => {
    if (closed.current) return;
    closed.current = true;
    refreshChats();
    setTimeout(() => nav.pop(), 1300);
  };

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const h = (e: MessageEvent) => e.data?.type === 'joyla-call-ended' && done();
    window.addEventListener('message', h);
    return () => window.removeEventListener('message', h);
  }, []);

  return (
    <View style={{ flex: 1, backgroundColor: '#0E0A12' }}>
      <StatusBar barStyle="light-content" />
      {Platform.OS === 'web' ? (
        React.createElement('iframe', {
          src: url,
          allow: 'camera; microphone; autoplay; fullscreen; display-capture',
          style: { border: 0, width: '100%', height: '100%', background: '#0E0A12' },
          title: "Qo'ng'iroq",
        })
      ) : (
        <WebView
          source={{ uri: url }}
          style={{ flex: 1, backgroundColor: '#0E0A12' }}
          originWhitelist={['*']}
          javaScriptEnabled
          allowsInlineMediaPlayback
          mediaPlaybackRequiresUserAction={false}
          mediaCapturePermissionGrantType="grant"
          onMessage={(e) => { try { if (JSON.parse(e.nativeEvent.data).type === 'joyla-call-ended') done(); } catch {} }}
        />
      )}
      <Pressable accessibilityRole="button" onPress={() => { closed.current = true; nav.pop(); }} hitSlop={12} style={s.min} accessibilityLabel="Kichraytirish">
        <Ionicons name="chevron-down" size={24} color="#fff" />
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  min: { position: 'absolute', top: Platform.OS === 'web' ? 14 : 52, left: 12, width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center' },
});
