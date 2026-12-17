export type RoomType = 'hotdesk' | 'meeting' | 'office' | 'hall' | 'daypass';
export type VenueKind = 'coworking' | 'office' | 'library' | 'cafe' | 'choyxona' | 'sport';
export type Need = 'solo' | 'team' | 'meeting' | 'event';
export type Lang = 'uz' | 'ru' | 'en';

export interface Room {
  id: string;
  venueId: string;
  name: string;
  type: RoomType;
  capacity: number;
  areaM2?: number;
  equipment: string[];
  /** so'mda: meeting/hall uchun 1 soat, qolganlari uchun 1 kun */
  price: number;
  /** Hot desk / o'quv zali: bir vaqtda nechta odam */
  seats?: number;
  active?: boolean;
}

export interface Review {
  id: string;
  venueId: string;
  author: string;
  stars: number;
  text: string;
  at: string;
  mine?: boolean;
  status?: 'moderation' | 'published';
  quality?: number;
  clean?: number;
  internet?: number;
}

export interface Venue {
  id: string;
  partner: string;
  name: string;
  district: string;
  address: string;
  landmark: string;
  metro?: string;
  lat: number;
  lng: number;
  hours: string;
  open24: boolean;
  phone: string;
  rating: number;
  reviews: number;
  verified: boolean;
  /** Bandlik manbasi (TZ 6.3) */
  source: 'manual' | 'excel' | 'calendar';
  /** Avtomatik tasdiq yoqilganmi (TZ 6.4-5). Yo'q bo'lsa hamkor 15 daqiqada tasdiqlaydi */
  autoConfirm: boolean;
  /** Abonement bo'yicha bir davrda (30 kun) shu joyga maksimal tashrif (1Fit modeli) */
  monthlyLimit: number;
  features: string[];
  description: string;
  color: string;
  rooms: Room[];
  /** Joy turi: coworking, kutubxona, kafe-coworking */
  kind?: VenueKind;
  /** Admin belgilagan zona chegirmasi, 0–50% */
  discount?: number;
  /** Rasmlar (API ga nisbiy yo'l), birinchisi muqova */
  photos?: string[];
  /** Hamkor belgilagan bron soatlari (soat) va yopiq hafta kunlari (0 = yakshanba) */
  bookFrom?: number;
  bookTo?: number;
  closedDays?: number[];
}

export type BookingStatus =
  | 'hold' // to'lov kutilmoqda, 15 daqiqa saqlanadi (TZ 5.3, 11.2)
  | 'pending' // hamkor tasdig'i kutilmoqda (TZ 6.4)
  | 'confirmed'
  | 'checked_in'
  | 'completed'
  | 'no_show'
  | 'cancelled'
  | 'rejected'
  | 'expired';

export interface LotUse {
  lotId: string;
  amount: number;
}

export interface Booking {
  id: string;
  number: number;
  venueId: string;
  roomId: string;
  start: string;
  end: string;
  status: BookingStatus;
  payment: 'credit' | 'card' | 'coins';
  credits: number;
  amount: number;
  /** Chegirmasiz narx va obuna chegirmasi (%) */
  fullAmount?: number;
  discount?: number;
  member?: boolean;
  coins?: number;
  /** "Keldim" + face-control o'tgan vaqt — shundan keyin QR ochiladi */
  arrivedAt?: string;
  face?: { status: string; method?: string; enrolled?: boolean };
  lots?: LotUse[];
  createdAt: string;
  holdUntil?: string;
  pendingUntil?: string;
  checkedInAt?: string;
  cancelledBy?: 'client' | 'partner' | 'system';
  rejectReason?: string;
  refundCredits?: number;
  refundAmount?: number;
  reviewed?: boolean;
  remind24?: boolean;
  remind2?: boolean;
  manual?: boolean;
  guest?: boolean;
}

export type TierId = 'joyla';

export interface Tier {
  id: TierId;
  name: string;
  monthPrice: number;
  credits: number;
  perks: string[];
}

export interface Duration {
  months: 1 | 3 | 6 | 12;
  discount: number; // %
  freezeDays: number;
  guestPasses: number;
  installment: boolean;
  label: string;
}

/** 1Fit uslubidagi abonement: tarif × muddat. Kirishlar har 30 kunda yangilanadi. */
export interface Abonement {
  id: string;
  tier: TierId;
  months: Duration['months'];
  start: string;
  end: string;
  periodStart: string;
  periodEnd: string;
  autoRenew: boolean;
  freezeDaysLeft: number;
  frozenFrom?: string;
  frozenUntil?: string;
  guestPassesLeft: number;
  paid: number;
  total: number;
  installment?: { provider: string; monthly: number; paidMonths: number; months: number };
  nextTier?: TierId;
}

/** Kirish "lot"lari: har biri o'z muddati bilan. Sarf eng tez yonadigandan (TZ 9.3) */
export interface CreditLot {
  id: string;
  amount: number;
  remaining: number;
  expiresAt: string;
  source: 'period' | 'upgrade' | 'refund' | 'bonus';
}

export type LedgerType = 'grant' | 'spend' | 'refund' | 'expire' | 'carry';

export interface LedgerEntry {
  id: string;
  type: LedgerType;
  amount: number;
  note: string;
  bookingId?: string;
  at: string;
}

export interface Payment {
  id: string;
  amount: number;
  provider: string;
  purpose: string;
  status: 'success' | 'failed' | 'refunded';
  at: string;
  idempotencyKey: string;
}

export interface Notice {
  id: string;
  title: string;
  body: string;
  at: string;
  read: boolean;
  kind: 'booking' | 'payment' | 'credit' | 'abonement' | 'system' | 'support';
  bookingId?: string;
}

export interface ChatMsg {
  id: string;
  from: 'me' | 'bot' | 'operator';
  text: string;
  at: string;
  /** AI yordamchi taklif qilgan tugmalar (ekranga o'tish) */
  actions?: { label: string; icon: string; to?: { name: string; [k: string]: unknown }; tab?: 'search' | 'bookings' }[];
}

export interface Settings {
  lang: Lang;
  notifTelegram: boolean;
  notifSms: boolean;
  notifEmail: boolean;
  marketing: boolean;
  shareContact: boolean;
}

export interface User {
  phone: string;
  name: string;
  city: string;
  email?: string;
  avatar?: string;
  need?: Need;
  promoCode: string;
}

export interface PartnerBlock {
  id: string;
  roomId: string;
  start: string;
  end: string;
  reason: string;
}

export interface SavedCard {
  id: string;
  mask: string;
  brand: 'Uzcard' | 'Humo' | 'Visa';
  exp?: string;
}
