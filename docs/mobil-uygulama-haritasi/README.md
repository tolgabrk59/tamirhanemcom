# Mobil Uygulama Haritası
**Proje:** tamirhanem (Expo/React Native → Strapi v4)
**Tarih:** 2026-12-18
**Yazar:** Ters Mühendis (OpenBot)

## Dizin

| Dosya | İçerik |
|---|---|
| [ILERLEME.md](ILERLEME.md) | Keşif aşaması özeti, proje bilgileri, ekran listesi, API endpoint'leri |
| [EKRAN-HARITASI.md](EKRAN-HARITASI.md) | 60 kod dosyası / 53 sayfa adayı, navigasyon yapısı, auth gereksinimleri, native yetenekler |
| [API-VERI-AKISI.md](API-VERI-AKISI.md) | 250 açık Strapi rota tanımı (239 API + 11 eklenti), frontend→backend eşleşmesi, web kullanılabilirlik |
| [ISLEV-LISTESI-VE-ONCELIK.md](ISLEV-LISTESI-VE-ONCELIK.md) | 50 işlev, P0/P1/P2 öncelik matrisi, web uyarlama sırası |
| [_strapi-routes-raw.txt](_strapi-routes-raw.txt) | Ham Strapi route listesi (239 satır) |

## Yöntem

1. **Keşif:** `Z:\my-strapi-v4-frontend` (Expo 54, RN 0.81, expo-router 6) ve `Z:\my-strapi-v4-backend` (Strapi v4) projelerinin dosya yapısı tarandı
2. **Ekran Haritalaması:** `app/` altındaki 60 kod dosyası (59 TSX + `config/api.ts`) envantere alındı; 5 layout ve `+html.tsx` çıkarıldığında 53 sayfa adayı kaldı (boş referral dahil); satır sayıları, import'lar, API çağrıları, navigasyon akışları çıkarıldı
3. **API Eşleşmesi:** Frontend'deki `apiFetch`, `axios`, `fetch` çağrıları ile Strapi backend `routes/*.js` dosyaları karşılaştırıldı
4. **Web Karşılaştırması:** `C:\Users\tolgabrk\projects\tamirhanemcom` (Next.js 14) mevcut sayfaları ile mobil işlevler eşleştirildi
5. **Öncelik Matrisi:** Web'de mevcut/eksik ayrımı yapıldı, P0/P1/P2 önceliklendirme uygulandı

## Kapsam

### Dahil
- `Z:\my-strapi-v4-frontend\app\` (60 kod dosyası, 53 sayfa adayı)
- `Z:\my-strapi-v4-frontend\services\`, `store\`, `hooks\`, `contexts\`, `utils\`
- `Z:\my-strapi-v4-backend\src\api\` (239 açık rota; `src/extensions/` altında 11 ek rota)
- `C:\Users\tolgabrk\projects\tamirhanemcom` (Next.js web projesi, salt okunur karşılaştırma)

### Dışarıda
- Strapi collection type şemaları (schema.json dosyaları)
- Socket.io event'lerinin tam listesi
- Bazı büyük ekranların satır bazlı detaylı API analizi (CarWashHome 7473, CarWashMyAppointments 7858, CarWashAppointment 7905, service-detail 4228)
- Test dosyaları
- node_modules
- Web projesindeki kod değişiklikleri (salt okunur)

## Doğrulanamayanlar

| Konu | Neden |
|---|---|
| support-conversation (14 route) detayları | Z: drive yavaşlığı, arka plan taraması |
| payment (13 route) detayları | Z: drive yavaşlığı |
| service-user-wash-count (12 route) detayları | Z: drive yavaşlığı |
| wash-home-campaign (11 route) detayları | Z: drive yavaşlığı |
| service-pricing (10 route) detayları | Z: drive yavaşlığı |
| notification (9 route) detayları | Z: drive yavaşlığı |
| user-loyalty (7 route) detayları | Z: drive yavaşlığı |
| wallet (7 route) detayları | Z: drive yavaşlığı |
| transaction (7 route) detayları | Z: drive yavaşlığı |
| service-discount (6 route) detayları | Z: drive yavaşlığı |
| weather (5 route) detayları | Z: drive yavaşlığı |
| platform-loyalty (4 route) detayları | Z: drive yavaşlığı |
| push-token (4 route) detayları | Z: drive yavaşlığı |
| financial-report (4 route) detayları | Z: drive yavaşlığı |
| vehicle (4 route) detayları | Z: drive yavaşlığı |
| referral (4 route) detayları | Z: drive yavaşlığı |
| question (4 route) detayları | Z: drive yavaşlığı |
| customer-review (4 route) detayları | Z: drive yavaşlığı |
| saat-kapatma (4 route) detayları | Z: drive yavaşlığı |
| article (3 route) detayları | Z: drive yavaşlığı |
| arac-dataveri (3 route) detayları | Z: drive yavaşlığı |
| web-guest-booking (3 route) detayları | Z: drive yavaşlığı |
| statistic (3 route) detayları | Z: drive yavaşlığı |
| kullanici-engeli (3 route) detayları | Z: drive yavaşlığı |
| legal-document (3 route) detayları | Z: drive yavaşlığı |
| merchant (3 route) detayları | Z: drive yavaşlığı |
| google-auth (2 route) detayları | Z: drive yavaşlığı |
| otp (2 route) detayları | Z: drive yavaşlığı |
| apple-auth (2 route) detayları | Z: drive yavaşlığı |
| facebook-auth (2 route) detayları | Z: drive yavaşlığı |
| password-recovery (2 route) detayları | Z: drive yavaşlığı |
| cart-item (2 route) detayları | Z: drive yavaşlığı |
| hizmet-bekleme (2 route) detayları | Z: drive yavaşlığı |
| kronik-sorun (2 route) detayları | Z: drive yavaşlığı |
| auth-availability (2 route) detayları | Z: drive yavaşlığı |
| bolge-bekleme (2 route) detayları | Z: drive yavaşlığı |
| technician (2 route) detayları | Z: drive yavaşlığı |
| icerik-bildirimi (1 route) detayları | Z: drive yavaşlığı |
| servis-islem-gecikmesi (1 route) detayları | Z: drive yavaşlığı |
| quote (1 route) detayları | Z: drive yavaşlığı |
| distance-matrix (1 route) detayları | Z: drive yavaşlığı |
| app-config (1 route) detayları | Z: drive yavaşlığı |
| campaign (1 route) detayları | Z: drive yavaşlığı |
| assistant (1 route) detayları | Z: drive yavaşlığı |
| guest-auth (1 route) detayları | Z: drive yavaşlığı |
| faq (1 route) detayları | Z: drive yavaşlığı |
| customer-debt (1 route) detayları | Z: drive yavaşlığı |
| Socket.io olay teslimi | 30 backend olay adı kaynakta eşleşti; çalışırken teslimat sınanmadı |
| Strapi alan tabloları | 69 API şeması bulundu; 20 şema için alan adı ve tür tablosu, kalan 49 için tam tablo yok |
| Bazı ekranların tam API çağrı listesi | Büyük dosyalar (7000+ satır) |

## Kabul Kriteri Kontrolü

| Kriter | Durum |
|---|---|
| `app/` dosya envanteri / sayfa adayları | 60 kod dosyası / 53 sayfa adayı |
| Açık backend rota tanımları | 250 (239 API + 11 eklenti); canlı erişilebilirlik ve tüm istemci eşleşmeleri doğrulanmadı |
| Her eşleşme dosya yolu + satır numarası taşır | ✓ (önemli ekranlar için) |
| Bilinmeyen uydurulmaz, "doğrulanmadı" der | ✓ |

## Dosya Yolları

```
C:\Users\tolgabrk\projects\tamirhanemcom\docs\mobil-uygulama-haritasi\
├── README.md
├── ILERLEME.md
├── EKRAN-HARITASI.md
├── API-VERI-AKISI.md
├── ISLEV-LISTESI-VE-ONCELIK.md
└── _strapi-routes-raw.txt
```