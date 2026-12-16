import * as Location from 'expo-location';
import { Platform } from 'react-native';
import { userLocation } from '../data/venues';

export type LatLng = { lat: number; lng: number };

/** Foydalanuvchining haqiqiy joylashuvi (ruxsat bo'lmasa — shahar markazi) */
export async function currentLocation(): Promise<{ pos: LatLng; real: boolean }> {
  try {
    if (Platform.OS === 'web') {
      if (typeof navigator === 'undefined' || !navigator.geolocation) return { pos: userLocation, real: false };
      return await new Promise((res) =>
        navigator.geolocation.getCurrentPosition(
          (p) => res({ pos: { lat: p.coords.latitude, lng: p.coords.longitude }, real: true }),
          () => res({ pos: userLocation, real: false }),
          { timeout: 8000, maximumAge: 60000, enableHighAccuracy: true },
        ),
      );
    }
    const perm = await Location.requestForegroundPermissionsAsync();
    if (!perm.granted) return { pos: userLocation, real: false };
    const p = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
    return { pos: { lat: p.coords.latitude, lng: p.coords.longitude }, real: true };
  } catch {
    return { pos: userLocation, real: false };
  }
}

/** Joylashuvni kuzatish (navigatsiya rejimi). Qaytaradi: to'xtatish funksiyasi */
export function watchLocation(cb: (p: LatLng, heading: number | null, speed: number | null) => void): () => void {
  if (Platform.OS === 'web') {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return () => {};
    const id = navigator.geolocation.watchPosition(
      (p) => cb({ lat: p.coords.latitude, lng: p.coords.longitude }, p.coords.heading ?? null, p.coords.speed ?? null),
      () => {},
      { enableHighAccuracy: true, maximumAge: 2000, timeout: 15000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  }
  let sub: Location.LocationSubscription | null = null;
  let stopped = false;
  Location.requestForegroundPermissionsAsync()
    .then((perm) => {
      if (!perm.granted || stopped) return;
      return Location.watchPositionAsync({ accuracy: Location.Accuracy.BestForNavigation, distanceInterval: 5, timeInterval: 2000 }, (p) =>
        cb({ lat: p.coords.latitude, lng: p.coords.longitude }, p.coords.heading ?? null, p.coords.speed ?? null),
      ).then((s) => (stopped ? s.remove() : (sub = s)));
    })
    .catch(() => {});
  return () => { stopped = true; sub?.remove(); };
}

/** Ikki nuqta orasidagi masofa (metr) */
export function distM(a: LatLng, b: LatLng) {
  const R = 6371e3, rad = Math.PI / 180;
  return 2 * R * Math.asin(Math.sqrt(Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lng - a.lng) * rad) / 2) ** 2));
}
export function bearing(a: LatLng, b: LatLng) {
  const rad = Math.PI / 180;
  const y = Math.sin((b.lng - a.lng) * rad) * Math.cos(b.lat * rad);
  const x = Math.cos(a.lat * rad) * Math.sin(b.lat * rad) - Math.sin(a.lat * rad) * Math.cos(b.lat * rad) * Math.cos((b.lng - a.lng) * rad);
  return ((Math.atan2(y, x) / rad) + 360) % 360;
}

export type RouteMode = 'car' | 'foot';
/** Navigatsiya ko'rsatmasi: qayerda, nima qilish kerak */
export interface RouteStep { at: LatLng; text: string; street: string; turn: number | null; kind: 'depart' | 'arrive' | 'turn' | 'round' | 'uturn' }
export interface RouteInfo { points: LatLng[]; distance: number; duration: number; steps: RouteStep[] }

const MOD: Record<string, [string, number]> = {
  left: ['chapga', -90], right: ["o'ngga", 90], 'slight left': ['biroz chapga', -40], 'slight right': ["biroz o'ngga", 40],
  'sharp left': ['keskin chapga', -135], 'sharp right': ["keskin o'ngga", 135], straight: ["to'g'riga", 0], uturn: ['orqaga', 180],
};
type OsrmStep = { name?: string; maneuver: { type: string; modifier?: string; exit?: number; location: [number, number] } };
function stepOf(st: OsrmStep): RouteStep {
  const { type, modifier, exit, location } = st.maneuver;
  const [word, turn] = MOD[modifier ?? 'straight'] ?? MOD.straight;
  const street = st.name || '';
  const at = { lat: location[1], lng: location[0] };
  if (type === 'depart') return { at, street, turn: 0, kind: 'depart', text: street ? `${street} bo'ylab yuring` : "Yo'lga chiqing" };
  if (type === 'arrive') return { at, street, turn: null, kind: 'arrive', text: 'Manzilga yetib kelasiz' };
  if (type === 'roundabout' || type === 'rotary' || type === 'roundabout turn')
    return { at, street, turn, kind: 'round', text: exit ? `Aylanmada ${exit}-chiqishdan chiqing` : 'Aylanmadan o\'ting' };
  if (modifier === 'uturn') return { at, street, turn: 180, kind: 'uturn', text: 'Orqaga qayriling' };
  const W = word[0].toUpperCase() + word.slice(1);
  const text =
    type === 'fork' ? `Ayrilishda ${word} yuring`
    : type === 'end of road' ? `Yo'l oxirida ${word} buriling`
    : type === 'merge' ? `${W} qo'shiling`
    : type === 'on ramp' || type === 'off ramp' ? `${W} chiqish yo'liga o'ting`
    : (type === 'continue' || type === 'new name') && (!modifier || modifier === 'straight') ? "To'g'riga yuring"
    : turn === 0 ? "To'g'riga yuring" : `${W} buriling`;
  return { at, street, turn, kind: 'turn', text };
}

/** Yo'l (OSRM, OpenStreetMap). Mashina uchun muqobil yo'llar ham. Internet bo'lmasa — to'g'ri chiziq va taxminiy vaqt */
export async function fetchRoutes(from: LatLng, to: LatLng, mode: RouteMode): Promise<RouteInfo[]> {
  const prof = mode === 'car' ? 'routed-car/route/v1/driving' : 'routed-foot/route/v1/foot';
  try {
    const r = await fetch(`https://routing.openstreetmap.de/${prof}/${from.lng},${from.lat};${to.lng},${to.lat}?overview=full&geometries=geojson&steps=true${mode === 'car' ? '&alternatives=2' : ''}`);
    const j = await r.json();
    const rs = (j.routes ?? []) as { geometry: { coordinates: [number, number][] }; distance: number; duration: number; legs?: { steps: OsrmStep[] }[] }[];
    if (!rs.length) throw new Error('no route');
    return rs.map((rt) => ({
      points: rt.geometry.coordinates.map(([lng, lat]) => ({ lat, lng })),
      distance: rt.distance,
      duration: rt.duration,
      steps: (rt.legs?.[0]?.steps ?? []).map(stepOf),
    }));
  } catch {
    const d = distM(from, to) * 1.3;
    return [{ points: [from, to], distance: d, duration: d / (mode === 'car' ? 8 : 1.3), steps: [{ at: to, street: '', turn: null, kind: 'arrive', text: 'Manzilga yetib kelasiz' }] }];
  }
}
export const fetchRoute = async (from: LatLng, to: LatLng, mode: RouteMode) => (await fetchRoutes(from, to, mode))[0];
