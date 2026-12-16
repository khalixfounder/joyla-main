# Joyla — ish joyi uchun bitta ilova

1Fit uslubidagi kredit-abonementli kovorking bron platformasi. Homiy va birinchi hamkor: C Space.

## Arxitektura

```
 mijoz ilovasi (mobile/, Expo)   hamkor ilovasi (partner/, Expo)   admin panel (admin/, Vite web)
              \                            |                            /
               └──────────────── API gateway :8090 /api/* ─────────────┘
                     │        │          │           │          │
                   auth     venue     booking     payment     notify
                   :4001    :4002     :4003       :4004       :4005
                  (har biri alohida jarayon va alohida bazaga ega: <servis>/data/db.json)
```

- Servislar bir-birining bazasiga tegmaydi. Ular faqat `/internal/*` HTTP chaqiruvlari orqali gaplashadi (`x-internal-key` kaliti bilan). Gateway bu yo'llarni tashqaridan yopib qo'yadi.
- Pul faqat **payment** servisida yuradi:
  - provayderlar: Click, Payme, Uzcard, Humo, Alif, Uzum;
  - imzolangan webhooklar, idempotentlik, qaytarishlar;
  - hamkorga ulush va bank orqali to'lovlar.
- **notify** servisi hodisalarni yig'adi, hamkor va admin panelga jonli (SSE) yuboradi.

## Biznes model (1Fit uslubi)

- **Mijoz:** ro'yxatdan o'tadi va tarif tanlaydi (Start / Pro / Business). To'lovdan keyin kreditlar barcha joylarda ishlaydi: coworking, kutubxona, kafe-coworking.
- **Bron to'liq onlayn:** joy va vaqt tanlanadi, kredit yechiladi va bron darhol tasdiqlanadi. Hamkor bronni tasdiqlamaydi, kirishda faqat QR kodni skanerlaydi.
- **Vaqt filtri:** kun, soat va davomiylik tanlanadi. Boshqa mijozlar band qilgan vaqtlar va hamkor yopgan vaqtlar natijadan avtomatik chiqariladi.
- **Admin har bir joy uchun boshqaradi:**
  - rasmlar;
  - ma'lumotlar;
  - joy turi;
  - narxlar;
  - zona chegirmasi (0–50%, kredit mijoz foydasiga pastga yaxlitlanadi).

## Ishga tushirish

```bash
cd services && npm start        # 5 servis + gateway (http://localhost:8090/api/health)
cd services && npm test         # end-to-end test (alohida portlarda, vaqtinchalik baza bilan)
cd services && node demo/mijoz-yoli.mjs   # ko'rgazma: yangi mijoz noldan → tarif → to'lov → vaqt filtri → bron → QR

cd admin   && npm install && npm run dev      # http://localhost:5173
cd partner && npm install && npx expo start   # Expo Go'da oching
cd mobile  && npm install && npx expo start
```

Telefondan ulanganda ilovalar API manzilini Expo host IP'sidan o'zi oladi. Boshqa manzil kerak bo'lsa: `EXPO_PUBLIC_API_URL=http://IP:8090/api`. Admin panel uchun: `VITE_API=...`.

## Demo kirish

Mijoz va hamkor SMS kod bilan kiradi (demo kod **1234**). Admin esa raqam va parol bilan kiradi.

| Panel | Telefon |
|---|---|
| Mijoz | istalgan raqam (yangi raqam — yangi hisob) |
| Hamkor (C Space, 11 filial) | +998 90 111 22 33 |
| Hamkor kassiri (Chust) | +998 90 111 22 44 |
| Admin | +998 88 930 40 30, parol `123456` (`ADMIN_PHONE` / `ADMIN_PASSWORD` env orqali o'zgartiriladi) |

Karta to'lovining SMS kodi: istalgan 6 raqam. `000000` kiritilsa, rad etilgan to'lov simulyatsiya qilinadi.
