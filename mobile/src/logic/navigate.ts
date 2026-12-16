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
const taxiDeep = (t: Target) => `yandextaxi://route?end-lat=${t.lat}&end-lon=${t.lng}&appmetrica_tracking_id=${YA_TRACK}&ref=joyla`;
/** Universal havola: ilova bor bo'lsa ochadi, bo'lmasa App Store / Google Play'ga yo'naltiradi */
export const taxiWeb = (t: Target) => `https://3.redirect.appmetrica.yandex.com/route?end-lat=${t.lat}&end-lon=${t.lng}&ref=joyla&appmetrica_tracking_id=${YA_TRACK}`;

export async function openTaxi(t: Target) {
  if (Platform.OS === 'web') return void Linking.openURL(taxiWeb(t));
  try {
    await Linking.openURL(taxiDeep(t));
  } catch {
    Linking.openURL(taxiWeb(t)).catch(() => Alert.alert('Yandex Go', 'Yandex Go ilovasini o\'rnating'));
  }
}
