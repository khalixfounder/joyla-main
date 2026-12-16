import { Review, Venue } from './types';

// Pilot hamkor: C Space (manzillar cspace.uz dan, 2026-12).
// Xonalar, narxlar va limitlar demo uchun — pilotda hamkor bilan tasdiqlanadi.
const eq = {
  basic: ['Wi-Fi 300 Mbit/s', 'Rozetkalar', 'Choy-qahva'],
  tv: ['Wi-Fi 300 Mbit/s', 'TV ekran', 'Doska', 'Video-aloqa'],
  proj: ['Wi-Fi 300 Mbit/s', 'Proyektor', 'Doska', 'Video-aloqa', 'Printer'],
};

type Opts = Partial<Venue> & { bigRoom?: boolean; hall?: boolean };

function cspace(id: string, name: string, district: string, address: string, landmark: string, lat: number, lng: number, opts: Opts = {}): Venue {
  const rooms: Venue['rooms'] = [
    { id: `${id}-hd`, venueId: id, name: 'Hot desk (Flex)', type: 'hotdesk', capacity: 1, equipment: eq.basic, price: 150000 },
    { id: `${id}-m4`, venueId: id, name: 'Meeting room S', type: 'meeting', capacity: 4, areaM2: 12, equipment: eq.tv, price: 80000 },
    { id: `${id}-m6`, venueId: id, name: 'Meeting room M', type: 'meeting', capacity: 6, areaM2: 18, equipment: eq.tv, price: 100000 },
  ];
  if (opts.bigRoom)
    rooms.push({ id: `${id}-m12`, venueId: id, name: 'Meeting room L', type: 'meeting', capacity: 12, areaM2: 32, equipment: eq.proj, price: 160000 });
  rooms.push({ id: `${id}-of`, venueId: id, name: 'Ofis xonasi (3–5 kishi)', type: 'office', capacity: 5, areaM2: 20, equipment: eq.tv, price: 450000 });
  if (opts.hall)
    rooms.push({ id: `${id}-hall`, venueId: id, name: 'Event zona (40 kishi)', type: 'hall', capacity: 40, areaM2: 90, equipment: eq.proj, price: 400000 });
  const { bigRoom, hall, ...rest } = opts;
  return {
    id,
    partner: 'C Space',
    name,
    district,
    address,
    landmark,
    lat,
    lng,
    hours: '24/7',
    open24: true,
    phone: '+998 88 484 20 22',
    rating: 4.7,
    reviews: 40,
    verified: true,
    source: 'manual',
    autoConfirm: true,
    monthlyLimit: 12,
    features: ['24/7', 'Tinch zona', 'Oshxona', 'Choy va qahva'],
    description:
      'C Space tarmog\'idagi coworking: yorug\' open space, jihozlangan meeting room\'lar va tayyor ofislar. Internet 300 Mbit/s, qabulxona, oshxona.',
    color: '#7C2086',
    rooms,
    ...rest,
  };
}

/** Faol joylar ro'yxati. Ilova ochilganda venue-servisdan yangilanadi (hydrateVenues). */
export const venues: Venue[] = [
  cspace('park', 'C Space Park', 'Mirzo-Ulug\'bek', 'Do\'rmon yo\'li, 1', 'Yangi filial', 41.3485, 69.3335, {
    rating: 4.9, reviews: 18, bigRoom: true, hall: true, color: '#2B0059', autoConfirm: false, monthlyLimit: 8,
    features: ['24/7', 'Event zona', 'Parking', 'Tinch zona'],
    description: 'Eng yangi va katta filial: event zona 40 kishilik, katta meeting room va parking. Tadbir va jamoaviy uchrashuvlar uchun.',
  }),
  cspace('newport', 'C Space Newport', 'Yashnobod', 'Oq yo\'l 3-tor, 14', 'Yangi filial', 41.2905, 69.3205, { rating: 4.8, reviews: 12, bigRoom: true, monthlyLimit: 8 }),
  cspace('chust', 'C Space Chust', 'Mirzo-Ulug\'bek', 'Chust ko\'chasi, 1', '2018-yildan beri', 41.3235, 69.2955, { rating: 4.7, reviews: 96, metro: 'Buyuk Ipak Yo\'li' }),
  cspace('labzak', 'C Space Labzak', 'Shayxontohur', 'Labzak ko\'chasi, 64A', 'Abdulla Qodiriy metro', 41.3268, 69.2665, {
    rating: 4.6, reviews: 71, bigRoom: true, metro: 'Abdulla Qodiriy', autoConfirm: false,
  }),
  cspace('yunusabad', 'C Space Yunusobod', 'Yunusobod', '12-mavze, 20A', 'Yunusobod metro', 41.3655, 69.2875, { rating: 4.6, reviews: 54, metro: 'Yunusobod' }),
  cspace('elbek', 'C Space Elbek', 'Yashnobod', 'Elbek ko\'chasi, 7', 'Mingo\'rik metro', 41.3112, 69.2905, { rating: 4.5, reviews: 38, metro: 'Mingo\'rik' }),
  cspace('aero', 'C Space Aero', 'Mirobod', 'Bobur ko\'chasi, 58A', 'Bobur bog\'i', 41.2905, 69.2575, {
    rating: 4.5, reviews: 29, open24: false, hours: '09:00–18:00', features: ['Tinch zona', 'Face ID kirish'],
  }),
  cspace('beruniy', 'C Space Beruniy', 'Olmazor', 'Muxbir ko\'chasi, 3A', 'Beruniy metro', 41.3445, 69.2065, {
    rating: 4.4, reviews: 22, open24: false, hours: '09:00–18:00', metro: 'Beruniy', features: ['Arzon narx', 'Tinch zona'], monthlyLimit: 16,
  }),
  cspace('muqimiy', 'C Space Muqimiy', 'Chilonzor', 'Chilonzor ko\'chasi, 1-B', 'Novza metro', 41.2925, 69.2235, {
    rating: 4.5, reviews: 31, open24: false, hours: '09:00–18:00', metro: 'Novza',
  }),
  cspace('shevchenko', 'C Space Shevchenko', 'Mirobod', 'T. Shevchenko ko\'chasi, 21', 'Kosmonavtlar metro', 41.3015, 69.2785, {
    rating: 4.8, reviews: 63, bigRoom: true, metro: 'Kosmonavtlar', features: ['24/7', 'Tinch zona', 'Parking'],
  }),
  cspace('swg', 'SWG Minor', 'Shayxontohur', 'Zulfiyaxonim ko\'chasi, 27/29', 'Minor masjidi', 41.3335, 69.2645, { rating: 4.7, reviews: 15 }),
];

// Bir marta ko'rilgan barcha joylar: to'xtatilgan filialdagi eski bron ham ochiladi
const known = new Map<string, Venue>(venues.map((v) => [v.id, v]));

/** Server ro'yxatini qo'llash: massiv joyida yangilanadi, importlar o'zgarishsiz ishlaydi */
export function hydrateVenues(list: Venue[]) {
  if (!Array.isArray(list) || !list.length) return;
  venues.splice(0, venues.length, ...list);
  for (const v of list) known.set(v.id, v);
}

const fallbackVenue = (id: string): Venue => ({ ...venues[0], id, name: 'Joy topilmadi', rooms: [] });
export const venueById = (id: string): Venue => known.get(id) ?? fallbackVenue(id);
export const roomById = (id: string) => {
  for (const v of known.values()) {
    const r = v.rooms.find((x) => x.id === id);
    if (r) return r;
  }
  return { id, venueId: id.split('-')[0], name: 'Xona', type: 'meeting' as const, capacity: 1, equipment: [], price: 0 };
};

// Toshkent markazi (Amir Temur xiyoboni) — masofa uchun demo nuqta
export const userLocation = { lat: 41.3111, lng: 69.2797 };

export function distanceKm(lat: number, lng: number) {
  const R = 6371;
  const dLat = ((lat - userLocation.lat) * Math.PI) / 180;
  const dLng = ((lng - userLocation.lng) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((userLocation.lat * Math.PI) / 180) * Math.cos((lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

const names = ['Dilnoza', 'Jasur', 'Aziz', 'Malika', 'Sardor', 'Nilufar', 'Bekzod', 'Kamola'];
const texts = [
  'Internet tez, xona toza. Meeting room uchrashuvga juda qulay.',
  'Joy yaxshi, faqat cho\'qqi soatlarida biroz shovqin.',
  'QR bilan kirish 10 soniya. Qabulxona xodimlari xushmuomala.',
  'Hot desk qulay, rozetka yetarli. Qahva bepul — katta plyus.',
  'Ofis xonasi jamoamizga to\'g\'ri keldi, proyektor ishladi.',
  'Parking topish qiyin, lekin ichkarisi zo\'r.',
];

/** Demo sharhlar (TZ 13.3: faqat kelgan mijozdan) */
export function seedReviews(venueId: string): Review[] {
  let h = 0;
  for (const c of venueId) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return Array.from({ length: 5 }, (_, i) => ({
    id: `${venueId}-r${i}`,
    venueId,
    author: names[(h + i * 3) % names.length],
    stars: [5, 4, 5, 5, 4][(h + i) % 5],
    text: texts[(h + i) % texts.length],
    at: new Date(2026, 10, 1 + ((h + i * 7) % 28)).toISOString(),
    status: 'published' as const,
  }));
}
