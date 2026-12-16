import { ActionSheetIOS, Alert, Linking, Platform } from 'react-native';

type Target = { lat: number; lng: number; name: string };

/** Navigator ilovasini to'g'ridan-to'g'ri ochadi (1Fit kabi): marshrut manzilgacha avtomatik quriladi */
const apps = (t: Target) => {
  const ll = `${t.lat},${t.lng}`;
  const list: { label: string; url: string }[] = [
    { label: 'Yandex Navigator', url: `yandexnavi://build_route_on_map?lat_to=${t.lat}&lon_to=${t.lng}` },
    { label: 'Yandex Xaritalar', url: `yandexmaps://maps.yandex.ru/?rtext=~${ll}&rtt=auto` },
    {
      label: 'Google Maps',
      url: Platform.OS === 'ios' ? `comgooglemaps://?daddr=${ll}&directionsmode=driving` : `google.navigation:q=${ll}`,
    },
  ];
  if (Platform.OS === 'ios') list.push({ label: 'Apple Xaritalar', url: `maps://?daddr=${ll}&dirflg=d` });
  return list;
};
// Ilova o'rnatilmagan bo'lsa — brauzerdagi Yandex xarita marshruti
const web = (t: Target) => `https://yandex.uz/maps/?rtext=~${t.lat},${t.lng}&rtt=auto`;

async function open(url: string, t: Target) {
  try {
    await Linking.openURL(url);
  } catch {
    Linking.openURL(web(t)).catch(() => {});
  }
}

export function openNavigator(t: Target) {
  if (Platform.OS === 'web') return void Linking.openURL(web(t));
  const list = apps(t);
  if (Platform.OS === 'ios') {
    ActionSheetIOS.showActionSheetWithOptions(
      { title: `${t.name} — yo'l`, options: [...list.map((a) => a.label), 'Bekor qilish'], cancelButtonIndex: list.length },
      (i) => i < list.length && open(list[i].url, t),
    );
    return;
  }
  // Android dialogida ko'pi bilan 3 tugma — uchala navigator, tashqariga bosib yopiladi
  Alert.alert(`${t.name}`, 'Qaysi ilovada yo\'l ko\'rsatilsin?', list.map((a) => ({ text: a.label, onPress: () => open(a.url, t) })), { cancelable: true });
}

// ---------- Yandex Go: taksi chaqirish (manzil avtomatik qo'yiladi) ----------
const YA_TRACK = '1178268795219780156'; // Yandex Go ochiq deeplink kampaniyasi
type From = { lat: number; lng: number };
const q = (t: Target, f?: From) => `${f ? `start-lat=${f.lat}&start-lon=${f.lng}&` : ''}end-lat=${t.lat}&end-lon=${t.lng}&level=Wtaxi&ref=joyla&appmetrica_tracking_id=${YA_TRACK}`;
const taxiDeep = (t: Target, f?: From) => `yandextaxi://route?${q(t, f)}`;
/** Universal havola: telefonda Yandex Go ilovasini ochadi, o'rnatilmagan bo'lsa do'konga yo'naltiradi */
export const taxiWeb = (t: Target, f?: From) => `https://3.redirect.appmetrica.yandex.com/route?${q(t, f)}`;

const isPhoneBrowser = () => typeof navigator !== 'undefined' && /iphone|ipad|ipod|android/i.test(navigator.userAgent);

export async function openTaxi(t: Target, from?: From) {
  if (Platform.OS === 'web') {
    if (isPhoneBrowser()) {
      // Telefondagi brauzer: avval to'g'ridan-to'g'ri Yandex Go ilovasi, ochilmasa — universal havola
      const started = Date.now();
      window.location.href = taxiDeep(t, from);
      setTimeout(() => {
        if (document.visibilityState === 'visible' && Date.now() - started < 2500) window.location.href = taxiWeb(t, from);
      }, 1400);
    } else {
      window.open(taxiWeb(t, from), '_blank');
    }
    return;
  }
  // Ilova: Yandex Go to'g'ridan-to'g'ri (canOpenURL emas — u iOS'da sxema ro'yxatini talab qiladi)
  try {
    await Linking.openURL(taxiDeep(t, from));
  } catch {
    Linking.openURL(taxiWeb(t, from)).catch(() => Alert.alert('Yandex Go', 'Yandex Go ilovasini o\'rnating'));
  }
}
