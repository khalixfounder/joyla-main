import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import type { Booking } from '../data/types';
import { venueById } from '../data/venues';

// Telefonda mahalliy bildirishnoma: bron boshlanishidan 30 daqiqa oldin (internet bo'lmasa ham keladi).
// Webda mavjud emas — u yerda server bildirishnomasi va ilova ichidagi eslatma ishlaydi.
type N = typeof import('expo-notifications');
let mod: N | null = null;
let ready: Promise<boolean> | null = null;
const KEY = 'joyla.reminders.v1';

async function init(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    mod = await import('expo-notifications');
    mod.setNotificationHandler({ handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }) });
    const cur = await mod.getPermissionsAsync();
    const ok = cur.granted || (await mod.requestPermissionsAsync()).granted;
    if (ok && Platform.OS === 'android') await mod.setNotificationChannelAsync('bookings', { name: 'Bron eslatmalari', importance: mod.AndroidImportance.HIGH });
    return ok;
  } catch {
    return false;
  }
}

/** Tasdiqlangan bronlar uchun eslatmalarni rejalashtiradi, bekor qilinganlarini o'chiradi */
export async function syncBookingReminders(bookings: Booking[]) {
  ready ??= init();
  if (!(await ready) || !mod) return;
  const map: Record<string, string> = JSON.parse((await AsyncStorage.getItem(KEY)) || '{}');
  const want = bookings.filter((b) => b.status === 'confirmed' && +new Date(b.start) - 30 * 60e3 > Date.now() + 5000);
  const wantIds = new Set(want.map((b) => b.id));
  for (const [id, nid] of Object.entries(map)) {
    if (!wantIds.has(id)) {
      await mod.cancelScheduledNotificationAsync(nid).catch(() => {});
      delete map[id];
    }
  }
  for (const b of want) {
    if (map[b.id]) continue;
    const v = venueById(b.venueId);
    const start = new Date(b.start);
    const hm = `${String(start.getHours()).padStart(2, '0')}:${String(start.getMinutes()).padStart(2, '0')}`;
    map[b.id] = await mod.scheduleNotificationAsync({
      content: { title: '⏰ 30 daqiqadan keyin bron', body: `${v.name}, ${hm}. Yetib kelgach ilovada "Keldim" ni bosing.`, data: { bookingId: b.id } },
      trigger: { type: mod.SchedulableTriggerInputTypes.DATE, date: new Date(+start - 30 * 60e3), channelId: 'bookings' },
    });
  }
  await AsyncStorage.setItem(KEY, JSON.stringify(map));
}
