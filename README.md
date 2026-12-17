# JoySpace — ish joyi uchun bitta ilova

1Fit uslubidagi kirish-abonementli kovorking bron platformasi. Homiy va birinchi hamkor: C Space.

## Arxitektura

```
 mijoz ilovasi (mobile/, Expo)   hamkor ilovasi (partner/, Expo)   admin panel (admin/, Vite web)
              \                            |                            /
               └──────────────── API gateway :8090 /api/* ─────────────┘
                     │        │          │           │          │          │
                   auth     venue     booking     payment     notify     social
                   :4001    :4002     :4003       :4004       :4005      :4006
                  (har biri alohida jarayon va alohida bazaga ega: <servis>/data/db.json)
```

- Servislar bir-birining bazasiga tegmaydi. Ular faqat `/internal/*` HTTP chaqiruvlari orqali gaplashadi (`x-internal-key` kaliti bilan). Gateway bu yo'llarni tashqaridan yopib qo'yadi.
- Pul faqat **payment** servisida yuradi:
  - provayderlar: Click, Payme, Uzcard, Humo, Alif, Uzum;
  - imzolangan webhooklar, idempotentlik, qaytarishlar;
  - hamkorga ulush va bank orqali to'lovlar.
- **notify** servisi hodisalarni yig'adi, hamkor va admin panelga jonli (SSE) yuboradi.
- **social** servisi — hamjamiyat: profillar (@username), qiziqish guruhlari, shaxsiy chatlar, lenta, layk/izoh, obuna, viktorinalar, yulduzlar.

## Biznes model (1Fit uslubi)

- **Mijoz:** ro'yxatdan o'tadi va tarif tanlaydi (Start / Pro / Business). To'lovdan keyin kirishlar barcha joylarda ishlaydi: coworking, kutubxona, kafe-coworking.
- **Bron to'liq onlayn:** joy va vaqt tanlanadi, kirish yechiladi va bron darhol tasdiqlanadi. Hamkor bronni tasdiqlamaydi, kirishda faqat QR kodni skanerlaydi.
- **Vaqt filtri:** kun, soat va davomiylik tanlanadi. Boshqa mijozlar band qilgan vaqtlar va hamkor yopgan vaqtlar natijadan avtomatik chiqariladi.
- **Admin har bir joy uchun boshqaradi:**
  - rasmlar;
  - ma'lumotlar;
  - joy turi;
  - narxlar;
  - zona chegirmasi (0–50%, kirish mijoz foydasiga pastga yaxlitlanadi).

## Asosiy oqimlar

- **Ro'yxatdan o'tish:** telefon → SMS kod → "Kim sifatida davom etasiz?" (mijoz yoki hamkor).
- **Xarita:** filiallar haqiqiy xaritada (OpenStreetMap / CARTO plitkalari) rasm bilan ko'rinadi. Bosilsa — joy kartasi, bron va **Yandex Go** orqali taksi chaqirish.
- **Bron soatlari:** hamkor har filial uchun "soat nechidan nechigacha" va dam olish kunlarini belgilaydi; server shu oraliqdan tashqaridagi bronni rad etadi.
- **Eslatma:** bron boshlanishidan 30 daqiqa oldin push (server) va telefonda mahalliy bildirishnoma.
- **Kirish:** mijoz joyga keladi → "Keldim" → old kamerada selfi (face-control) → QR ochiladi → hamkor skanerlaydi, profil rasmi va selfini yonma-yon ko'rib "Qabul qilish" ni bosadi → tashrif hisoblanadi (+10 ⭐, +15 coin).
- **Hamkor filiallari:** hamkor ilovadan 2-, 3-, 4-... filial qo'shadi (rasm, manzil, joylashuv, xonalar, jadval). Admin "Joylar" bo'limida tekshirib faollashtiradi.
- **Hamjamiyat:** Telegram uslubidagi guruhlar (javob, reaksiya, rasm, video qo'ng'iroq), lenta (post, ❤️, izoh), obuna, reyting, guruh viktorinalari.
- **Coinlar:** faollik uchun beriladi (kuniga ijtimoiy faollikdan 60 tagacha). 1 coin = 500 so'm: bepul kirish (bron) yoki abonementning 30% gacha qismi uchun sarflanadi.

## Ishga tushirish

```bash
cd services && npm start        # 6 servis + gateway (http://localhost:8090/api/health)
cd services && npm test         # end-to-end test (alohida portlarda, vaqtinchalik baza bilan)
cd services && node demo/mijoz-yoli.mjs   # ko'rgazma: yangi mijoz noldan → tarif → to'lov → vaqt filtri → bron → QR

cd admin   && npm install && npm run dev      # http://localhost:5173
cd partner && npm install && npx expo start   # Expo Go'da oching
cd mobile  && npm install && npx expo start
```

Ixtiyoriy env:

| O'zgaruvchi | Servis | Ma'nosi |
|---|---|---|
| `FACE_REQUIRED=0` | booking | QR uchun "Keldim" + selfini majburiy qilmaslik (standart: majburiy) |
| `FACE_API_URL` | booking | Yuzni avtomatik solishtirish servisi (`POST {reference, probe}` → `{match, score}`). Berilmasa, hamkor rasmlarni ko'z bilan solishtiradi |
| `VIDEO_BASE_URL` | social | Guruh video qo'ng'irog'i uchun Jitsi server (standart: `https://meet.ffmuc.net`) |

Telefondan ulanganda ilovalar API manzilini Expo host IP'sidan o'zi oladi. Boshqa manzil kerak bo'lsa: `EXPO_PUBLIC_API_URL=http://IP:8090/api`. Admin panel uchun: `VITE_API=...`.

## Demo kirish

Mijoz va hamkor SMS kod bilan kiradi (demo kod **1234**). Admin esa raqam va parol bilan kiradi.

| Panel | Telefon |
|---|---|
| Mijoz | istalgan raqam (yangi raqam — yangi hisob) |
| Hamkor (C Space, 11 filial) | +998 90 111 22 33 |
| Hamkor kassiri (Chust) | +998 90 111 22 44 |
| Admin | +998 88 930 40 30, parol `123456` (`ADMIN_PHONE` / `ADMIN_PASSWORD`; parolni unutsangiz: `ADMIN_PASSWORD_RESET=1` bilan bir marta ishga tushiring) |

Karta to'lovining SMS kodi: istalgan 6 raqam. `000000` kiritilsa, rad etilgan to'lov simulyatsiya qilinadi.
