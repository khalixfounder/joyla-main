import './src/webAlert';
import { InterTight_400Regular, InterTight_500Medium, InterTight_600SemiBold, InterTight_700Bold, useFonts } from '@expo-google-fonts/inter-tight';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { ReportsScreen } from './src/screens/Reports';
import { LoginScreen, SetPasswordScreen } from './src/screens/Login';
import { PendingScreen } from './src/screens/Pending';
import { ProfileScreen } from './src/screens/Profile';
import { ApplyScreen } from './src/screens/Apply';
import { BranchesScreen } from './src/screens/Branches';
import { ScanScreen } from './src/screens/Scan';
import { ScheduleScreen } from './src/screens/Schedule';
import { TodayScreen } from './src/screens/Today';
import { SessionProvider, useSession } from './src/store';
import { c, f } from './src/theme';
import { Backdrop, Icon } from './src/ui';

// Web: brauzerning input atrofidagi standart fokus chizig'ini o'chiramiz (fokus konteyner chegarasida ko'rinadi)
if (typeof document !== 'undefined' && !document.getElementById('joyla-web-css')) {
  const st = document.createElement('style');
  st.id = 'joyla-web-css';
  st.textContent = 'input, textarea, select { outline: none !important; box-shadow: none !important; } input:focus, textarea:focus { outline: none !important; }';
  document.head.appendChild(st);
}

type Tab = 'today' | 'scan' | 'schedule' | 'finance' | 'branches' | 'profile';
const tabs: { id: Tab; label: string; icon: Icon; on: Icon }[] = [
  { id: 'today', label: 'Bugun', icon: 'today-outline', on: 'today' },
  { id: 'schedule', label: 'Jadval', icon: 'grid-outline', on: 'grid' },
  { id: 'scan', label: 'Skaner', icon: 'qr-code-outline', on: 'qr-code' },
  { id: 'finance', label: 'Hisobot', icon: 'stats-chart-outline', on: 'stats-chart' },
  { id: 'branches', label: 'Filiallar', icon: 'business-outline', on: 'business' },
  { id: 'profile', label: 'Profil', icon: 'person-circle-outline', on: 'person-circle' },
];

function TabBar({ tab, onChange }: { tab: Tab; onChange: (t: Tab) => void }) {
  const insets = useSafeAreaInsets();
  const [w, setW] = useState(0);
  const x = useRef(new Animated.Value(0)).current;
  const idx = tabs.findIndex((t) => t.id === tab);
  useEffect(() => {
    Animated.spring(x, { toValue: idx * (w / tabs.length), useNativeDriver: true, speed: 18, bounciness: 8 }).start();
  }, [idx, w]);
  return (
    <View style={[s.barWrap, { bottom: Math.max(insets.bottom, 12) }]}>
      <View style={s.bar} onLayout={(e) => setW(e.nativeEvent.layout.width - 12)}>
        {w > 0 && <Animated.View style={[s.pill, { width: w / tabs.length, transform: [{ translateX: x }] }]} />}
        {tabs.map((t) => {
          const on = t.id === tab;
          const scan = t.id === 'scan';
          return (
            <Pressable key={t.id} style={s.tab} onPress={() => { Haptics.selectionAsync(); onChange(t.id); }}>
              <Ionicons name={on ? t.on : t.icon} size={scan ? 24 : 21} color={on ? c.plum : c.muted} />
              <Text style={{ fontFamily: on ? f.s : f.m, fontSize: 10.5, color: on ? c.plum : c.dim, marginTop: 3 }}>{t.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function Main() {
  const { ready, loaded, user, venue, venues } = useSession();
  const [tab, setTab] = useState<Tab>('today');
  const fade = useRef(new Animated.Value(1)).current;
  const go = (t: Tab) => {
    if (t === tab) return;
    Animated.timing(fade, { toValue: 0, duration: 120, useNativeDriver: true }).start(() => {
      setTab(t);
      Animated.timing(fade, { toValue: 1, duration: 260, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
    });
  };
  if (!ready) return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator color={c.orchid} /></View>;
  if (!user) return <LoginScreen />;
  if (user.mustChangePassword || user.hasPassword === false) return <SetPasswordScreen />;
  if (user.status === 'draft' || user.status === 'rejected') return <ApplyScreen />;
  if (user.status === 'pending' || (loaded && venues.length === 0)) return <PendingScreen />;
  if (!venue) return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator color={c.orchid} /></View>;
  return (
    <View style={{ flex: 1 }}>
      <Animated.View style={{ flex: 1, opacity: fade, transform: [{ translateY: fade.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }] }}>
        {tab === 'today' && <TodayScreen />}
        {tab === 'scan' && <ScanScreen />}
        {tab === 'schedule' && <ScheduleScreen />}
        {tab === 'finance' && <ReportsScreen />}
        {tab === 'branches' && <BranchesScreen />}
        {tab === 'profile' && <ProfileScreen />}
      </Animated.View>
      <TabBar tab={tab} onChange={go} />
    </View>
  );
}

export default function App() {
  const [loaded] = useFonts({ InterTight_400Regular, InterTight_500Medium, InterTight_600SemiBold, InterTight_700Bold });
  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <View style={{ flex: 1, backgroundColor: c.bg, overflow: 'hidden' }}>
        <Backdrop />
        {loaded ? <SessionProvider><Main /></SessionProvider> : null}
      </View>
    </SafeAreaProvider>
  );
}

const s = StyleSheet.create({
  barWrap: { position: 'absolute', left: 16, right: 16, maxWidth: 620, marginHorizontal: 'auto', borderRadius: 28, overflow: 'hidden', borderWidth: 1, borderColor: c.line, shadowColor: '#16121A', shadowOpacity: 0.08, shadowRadius: 30, shadowOffset: { width: 0, height: 10 } },
  bar: { flexDirection: 'row', padding: 6, backgroundColor: c.white },
  pill: { position: 'absolute', top: 6, bottom: 6, left: 6, borderRadius: 22, backgroundColor: c.plumSoft },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 9 },
});
