# JoySpace — mobil ilova (Expo / React Native)

1Fit modelidagi abonement: coworking, meeting room va ofislarni kredit bilan bron qilish. Homiy va birinchi hamkor — C Space.

## Ishga tushirish
```bash
cd mobile
npm install
npx expo start      # telefonda Expo Go bilan QR ni skanerlang
```
- SMS kod: **1234**. To'lovdagi OTP: istalgan 6 ta raqam.
- Hamkor rejimi: Profil → "Hamkor rejimi (demo)".
- Vaqtni oldinga surish: Profil → Sozlamalar → Demo vositalar (+1 soat / +1 kun / +30 kun).

## Abonement modeli (1Fit kabi)
| Tarif | Oyiga | Kredit / 30 kun |
|---|---|---|
| Start | 300 000 | 5 |
| Pro | 600 000 | 12 |
| Business | 1 200 000 | 30 |

Muddat: 1 oy (0%), 3 oy (−10%, 14 kun muzlatish, 1 mehmon, muddatli to'lov), 6 oy (−15%, 21 kun, 2 mehmon), 12 oy (−25%, 30 kun, 2 mehmon).

- Kreditlar har 30 kunda beriladi. Qolgani yana 30 kun amal qiladi.
- Har bir joyga 30 kunda tashrif limiti bor. Bir joyga kuniga 1 ta bron, jami kuniga 2 ta bron.
- Davomat bali: kelsangiz +4, kelmasangiz −15. Bal bir vaqtda nechta faol bron mumkinligini belgilaydi (5, 3 yoki 1).
- Muzlatish kamida 7 kunga. Mehmon pass bor. Tarifni pro-rata ko'tarish mumkin, pasaytirish keyingi davrdan kuchga kiradi.
- Avto-yangilanish bor. 14 kun ichida pulni qaytarish mumkin. Promo kodlar: CSPACE, JOYSPACE10, JOY-XXXX.
- QR kod dinamik, har 30 soniyada yangilanadi. Bekor qilish shkalasi: 24 soatdan oldin to'liq qaytadi, 2 soatdan kam qolganda qaytmaydi.

## Tuzilma
- `src/logic/` — abonement, qoidalar, soat (demo vaqt)
- `src/store/AppStore.tsx` — holat, `sweep()` (muddatlar, no-show, eslatmalar, davr yangilanishi)
- `src/screens/` — Auth, Home, Search, Venue, Booking, Bookings, Abonement, Account, Partner

## Keyingi qadamlar
Backend (NestJS + PostgreSQL), haqiqiy Click/Payme/Uzcard integratsiyasi, Telegram bot, rus/ingliz tarjimalari va hamkor veb-kabineti.
