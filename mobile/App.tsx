import {
  InterTight_400Regular,
  InterTight_500Medium,
  InterTight_600SemiBold,
  InterTight_700Bold,
  useFonts,
} from '@expo-google-fonts/inter-tight';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { IconName } from './src/components/ui';
import { AbonementScreen, BuyScreen, FreezeScreen, HowScreen } from './src/screens/AbonementScreens';
import {
  ChatScreen,
  HelpScreen,
  NotificationsScreen,
  PaymentsScreen,
  PersonalScreen,
  ProfileScreen,
  SavedScreen,
  SettingsScreen,
} from './src/screens/AccountScreens';
import { AuthScreen, SetPasswordScreen, usePasswordCheck } from './src/screens/AuthScreen';
import { BookingScreen } from './src/screens/BookingScreen';
import { BookingDetailScreen, BookingsScreen, ConfirmedScreen, PaymentScreen, ReviewScreen } from './src/screens/BookingScreens';
import { HomeScreen } from './src/screens/HomeScreen';
import { SearchScreen } from './src/screens/SearchScreen';
import { ReviewsScreen, VenueScreen } from './src/screens/VenueScreen';
import { AppProvider, useApp } from './src/store/AppStore';
import { SocialProvider, useSocial } from './src/store/Social';
import { ChatRoomScreen, CoinsScreen, CommunityScreen, UserScreen } from './src/screens/CommunityScreens';
import { CallScreen } from './src/screens/CallScreen';
import { RouteScreen } from './src/screens/RouteScreen';
import { IncomingCall } from './src/components/IncomingCall';
import { FaceScreen } from './src/screens/FaceScreen';
import { NavProvider, Tab, useNav } from './src/store/Nav';
import { colors, font } from './src/theme';

// Web: brauzerning input atrofidagi standart fokus chizig'ini o'chiramiz (fokus konteyner chegarasida ko'rinadi)
if (typeof document !== 'undefined' && !document.getElementById('joyla-web-css')) {
  const st = document.createElement('style');
  st.id = 'joyla-web-css';
  st.textContent = 'input, textarea, select { outline: none !important; box-shadow: none !important; } input:focus, textarea:focus { outline: none !important; }';
  document.head.appendChild(st);
}

type TabDef<K> = { id: K; label: string; icon: IconName; iconActive: IconName };

const clientTabs: TabDef<Tab>[] = [
  { id: 'home', label: 'Asosiy', icon: 'home-outline', iconActive: 'home' },
  { id: 'search', label: 'Qidiruv', icon: 'search-outline', iconActive: 'search' },
  { id: 'bookings', label: 'Bronlar', icon: 'calendar-outline', iconActive: 'calendar' },
  { id: 'community', label: 'Hamjamiyat', icon: 'chatbubbles-outline', iconActive: 'chatbubbles' },
  { id: 'profile', label: 'Profil', icon: 'person-outline', iconActive: 'person' },
];

function TabIcon({ on, icon, iconActive, badge }: { on: boolean; icon: IconName; iconActive: IconName; badge?: number }) {
  const v = useRef(new Animated.Value(on ? 1 : 0)).current;
  useEffect(() => {
    Animated.spring(v, { toValue: on ? 1 : 0, useNativeDriver: true, speed: 18, bounciness: 10 }).start();
  }, [on, v]);
  return (
    <View style={s.tabIconBox}>
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: v, transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }] }]}>
        <LinearGradient colors={['#A23BB0', '#6A1A77']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.tabIconBg} />
      </Animated.View>
      <Ionicons name={on ? iconActive : icon} size={21} color={on ? colors.white : '#7D7486'} />
      {!!badge && (
        <View style={s.badge}>
          <Text style={{ color: colors.white, fontFamily: font.bold, fontSize: 10 }}>{badge > 9 ? '9+' : badge}</Text>
        </View>
      )}
    </View>
  );
}

function TabBar<K extends string>({ items, active, onPress, badges }: { items: TabDef<K>[]; active: K; onPress: (k: K) => void; badges?: Partial<Record<K, number>> }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[s.tabbar, { paddingBottom: Math.max(insets.bottom, 8) }]}>
      <View style={s.tabRow}>
        {items.map((t) => {
          const on = active === t.id;
          return (
            <Pressable
              key={t.id}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              accessibilityLabel={t.label}
              onPress={() => {
                if (!on) Haptics.selectionAsync().catch(() => {});
                onPress(t.id);
              }}
              style={s.tab}
            >
              <TabIcon on={on} icon={t.icon} iconActive={t.iconActive} badge={badges?.[t.id]} />
              <Text style={{ fontFamily: on ? font.semibold : font.medium, fontSize: 11, color: on ? colors.primary : '#7D7486', marginTop: 3 }}>{t.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function Router() {
  const { user, ready, bookings } = useApp();
  const social = useSocial();
  const nav = useNav();
  const pw = usePasswordCheck(user?.need ? user.phone : undefined);
  // Chiqib qayta kirganda (yoki boshqa hisob bilan) ilova "Asosiy"dan boshlanadi
  const who = user?.phone;
  useEffect(() => {
    if (!who) nav.goTab('home');
  }, [who]);

  if (!ready) return <Splash />;
  // Onboarding tugamaguncha (ehtiyoj tanlanmagan) — kirish ekrani
  if (!user || !user.need) return <AuthScreen />;
  if (pw.state !== 'ok') return <SetPasswordScreen mode={pw.state} onDone={pw.done} />;

  const r = nav.route;
  switch (r.name) {
    case 'venue':
      return <VenueScreen venueId={r.venueId} />;
    case 'reviews':
      return <ReviewsScreen venueId={r.venueId} />;
    case 'booking':
      return <BookingScreen roomId={r.roomId} presetStart={r.start} presetHours={r.hours} />;
    case 'payment':
      return <PaymentScreen bookingId={r.bookingId} />;
    case 'confirmed':
      return <ConfirmedScreen bookingId={r.bookingId} />;
    case 'booking-detail':
      return <BookingDetailScreen bookingId={r.bookingId} />;
    case 'review':
      return <ReviewScreen bookingId={r.bookingId} />;
    case 'buy':
      return <BuyScreen tier={r.tier} />;
    case 'freeze':
      return <FreezeScreen />;
    case 'how':
      return <HowScreen />;
    case 'notifications':
      return <NotificationsScreen />;
    case 'chat':
      return <ChatScreen />;
    case 'help':
      return <HelpScreen />;
    case 'settings':
      return <SettingsScreen />;
    case 'personal':
      return <PersonalScreen />;
    case 'saved':
      return <SavedScreen />;
    case 'payments':
      return <PaymentsScreen />;
    case 'arrive':
      return <FaceScreen bookingId={r.bookingId} />;
    case 'chat-room':
      return <ChatRoomScreen chatId={r.chatId} />;
    case 'user':
      return <UserScreen id={r.id} />;
    case 'coins':
      return <CoinsScreen />;
    case 'call':
      return <CallScreen chatId={r.chatId} video={r.video} title={r.title} />;
    case 'route':
      return <RouteScreen venueId={r.venueId} />;
    default: {
      const upcoming = bookings.filter((b) => !b.guest && ['hold', 'pending', 'confirmed', 'checked_in'].includes(b.status)).length;
      return (
        <View style={{ flex: 1 }}>
          <View style={{ flex: 1 }}>
            {nav.tab === 'home' && <HomeScreen />}
            {nav.tab === 'search' && <SearchScreen />}
            {nav.tab === 'bookings' && <BookingsScreen />}
            {nav.tab === 'abonement' && <AbonementScreen />}
            {nav.tab === 'community' && <CommunityScreen />}
            {nav.tab === 'profile' && <ProfileScreen />}
          </View>
          <TabBar items={clientTabs} active={nav.tab} onPress={(t) => nav.goTab(t)} badges={{ bookings: upcoming, community: social.unread }} />
        </View>
      );
    }
  }
}

function Splash() {
  const p = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(p, { toValue: 1, duration: 1400, easing: Easing.inOut(Easing.sin), useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [p]);
  return (
    <View style={{ flex: 1, backgroundColor: colors.primaryDark, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.Text
        style={{ color: colors.white, fontFamily: font.bold, fontSize: 40, letterSpacing: 1, opacity: p.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0.5, 1, 0.5] }), transform: [{ scale: p.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0.96, 1.04, 0.96] }) }] }}
      >
        JoySpace
      </Animated.Text>
      <ActivityIndicator color={colors.accent} style={{ marginTop: 18 }} />
    </View>
  );
}

export default function App() {
  const [loaded] = useFonts({ InterTight_400Regular, InterTight_500Medium, InterTight_600SemiBold, InterTight_700Bold });
  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      {loaded ? (
        <AppProvider>
          <SocialProvider>
            <NavProvider>
              <Router />
              <IncomingCall />
            </NavProvider>
          </SocialProvider>
        </AppProvider>
      ) : (
        <Splash />
      )}
    </SafeAreaProvider>
  );
}

const s = StyleSheet.create({
  // suzuvchi kapsula: oq, yumaloq, yumshoq binafsha soya
  tabbar: { backgroundColor: colors.bg, paddingHorizontal: 12, paddingTop: 6 },
  tabRow: { flexDirection: 'row', width: '100%', maxWidth: 560, alignSelf: 'center', backgroundColor: colors.white, borderRadius: 28, borderWidth: 1, borderColor: '#EEE8F1', paddingVertical: 8, paddingHorizontal: 4, shadowColor: '#3B1046', shadowOpacity: 0.1, shadowRadius: 22, shadowOffset: { width: 0, height: 8 }, elevation: 10 },
  tab: { flex: 1, alignItems: 'center' },
  tabIconBox: { width: 48, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  tabIconBg: { flex: 1, borderRadius: 16, shadowColor: '#6A1A77', shadowOpacity: 0.35, shadowRadius: 6, shadowOffset: { width: 0, height: 3 } },
  badge: { position: 'absolute', top: -5, right: -2, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: '#E5484D', borderWidth: 2, borderColor: colors.white, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3 },
});
