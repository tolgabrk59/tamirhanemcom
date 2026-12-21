# EKRAN HARİTASI
**Proje:** tamirhanem (Expo 54 / React Native 0.81 / expo-router 6)
**Konum:** `Z:\my-strapi-v4-frontend\app\`
**Envanter:** 60 kod dosyası (59 TSX + `config/api.ts`); 53 sayfa adayı (5 `_layout.tsx` ve `+html.tsx` hariç; boş `ref/[code].tsx` dahil).
**Tarih:** 2026-12-18

## Navigasyon Yapısı

```
_layout.tsx (root)
├── index.tsx → redirect
├── (auth)
│   ├── Onboarding.tsx
│   ├── ServiceTypeSelection.tsx
│   ├── SignUp.tsx
│   ├── SignIn.tsx
│   ├── ForgetPassword.tsx
│   ├── SetPattern.tsx
│   ├── Pattern.tsx
│   ├── CompleteGoogleProfile.tsx
│   └── AddVehiclePostRegister.tsx
├── (tabs) ← auth guard
│   ├── _layout.tsx (Tab.Navigator)
│   ├── Home.tsx → redirect CarWashHome
│   ├── CarWashHome.tsx
│   ├── MyAppointment.tsx → redirect
│   ├── CarWashMyAppointments.tsx
│   ├── Assistant.tsx
│   ├── Campaigns.tsx
│   └── ProfileTab.tsx
├── (screens) ← stack
│   ├── _layout.tsx
│   ├── service-detail.tsx
│   ├── nearbyservices.tsx
│   ├── CarWashAppointment.tsx
│   ├── CarWashServiceList.tsx
│   ├── PaymentScreen.tsx
│   ├── PaymentResult.tsx
│   ├── AllDiscounts.tsx
│   ├── TopRated.tsx
│   ├── campaign-detail.tsx
│   └── CreateCampaign.tsx
├── (user) ← stack
│   ├── _layout.tsx
│   ├── EditProfile.tsx
│   ├── MyVehicles.tsx
│   ├── Wallet.tsx
│   ├── PaymentHistory.tsx
│   ├── OdemeTakibi.tsx
│   ├── PastAppointments.tsx
│   ├── PastOffers.tsx
│   ├── FavoriteServices.tsx
│   ├── NotificationSettings.tsx
│   ├── PrivacySettings.tsx
│   ├── LegalPolicies.tsx
│   ├── HelpCenter.tsx
│   ├── Support.tsx
│   ├── QuestionsAndAnswers.tsx
│   ├── ServiceRating.tsx
│   ├── UserRating.tsx
│   ├── TechnicianManagement.tsx
│   ├── EditServiceProfile.tsx
│   ├── EditServiceAmenities.tsx
│   ├── EditWorkingHours.tsx
│   ├── SaatKapatma.tsx
│   ├── ServiceDiscounts.tsx
│   ├── CarWashDiscounts.tsx
│   ├── CreateCarWashCampaign.tsx
│   └── EditCarWashPricing.tsx
└── ref
    ├── _layout.tsx
    └── [code].tsx (boş)
```

## Ekran Detayları

### (auth) - 9 sayfa adayı

| # | Dosya | Satır | Amaç | Auth | Giriş | Çıkış | Native |
|---|---|---|---|---|---|---|---|
| 1 | Onboarding.tsx | 5752 | İlk açılış, kayıt akışı, araç ekleme, referral | Yok | Splash | → ServiceTypeSelection, → SignUp, → SignIn | Kamera, Konum, Google/Apple/FB auth, OTP |
| 2 | ServiceTypeSelection.tsx | 2922 | Hizmet tipi seçimi (sanayi, oto yıkama, çekici, kiralama) | Yok | ← Onboarding | → SignUp, → SignIn, → (tabs) | - |
| 3 | SignUp.tsx | 3161 | Kullanıcı kaydı (OTP, Google, Facebook) | OTP/Google/FB | ← ServiceTypeSelection | → SetPattern, → (tabs) | Google Sign-In, Facebook Login, OTP |
| 4 | SignIn.tsx | 1239 | Giriş (şifre, Google, Apple, Facebook) | Şifre/OAuth | ← Onboarding | → Pattern, → (tabs) | Google, Apple, Facebook auth |
| 5 | ForgetPassword.tsx | 974 | Şifre sıfırlama (OTP) | OTP | ← SignIn | → SignIn | OTP |
| 6 | SetPattern.tsx | 1076 | Pattern PIN ayarlama | Kayıtlı | ← SignUp | → (tabs) | Biyometrik (FaceID/TouchID) |
| 7 | Pattern.tsx | 1473 | Pattern ile giriş | Pattern | ← SignIn | → (tabs) | Biyometrik |
| 8 | CompleteGoogleProfile.tsx | 1093 | Google kayıt sonrası profil tamamlama | Google | ← Google auth | → SetPattern | - |
| 9 | AddVehiclePostRegister.tsx | 759 | Kayıt sonrası araç ekleme | Kayıtlı | ← SignUp | → (tabs) | - |

### (tabs) - 7 sayfa adayı + 1 layout

| # | Dosya | Satır | Amaç | Auth | Giriş | Çıkış | Native |
|---|---|---|---|---|---|---|---|
| 10 | _layout.tsx | 786 | Tab navigasyonu (5 tab) | Evet | Root | - | Socket.io, Badge |
| 11 | Home.tsx | 9 | Redirect → CarWashHome | Evet | Tab | → CarWashHome | - |
| 12 | CarWashHome.tsx | 7473 | Ana sayfa: servis listesi, kampanya, stories, harita, arama | Evet/Guest | Tab | → service-detail, → nearbyservices, → CarWashAppointment, → AllDiscounts, → TopRated, → Campaigns | Konum, Harita, Push, Clipboard, Lottie |
| 13 | MyAppointment.tsx | 14 | Redirect (boş) | Evet | Tab | - | - |
| 14 | CarWashMyAppointments.tsx | 7858 | Randevu yönetimi (servis paneli): aktif, geçmiş, teklif, ilerleme | Evet (servis) | Tab | → PastAppointments, → PastOffers, → OdemeTakibi, → SaatKapatma | Push, Socket.io, Konum |
| 15 | Assistant.tsx | 1332 | AI asistan sohbet | Evet | Tab | - | - |
| 16 | Campaigns.tsx | 529 | Kampanya listesi | Evet/Guest | Tab | → campaign-detail | - |
| 17 | ProfileTab.tsx | 1424 | Profil: kullanıcı/servis bilgisi, menü | Evet | Tab | → EditProfile, → MyVehicles, → Wallet, → PaymentHistory, → NotificationSettings, → PrivacySettings, → LegalPolicies, → HelpCenter, → Support, → FavoriteServices, → ServiceRating, → UserRating, → TechnicianManagement, → EditServiceProfile, → EditServiceAmenities, → EditWorkingHours, → ServiceDiscounts, → CarWashDiscounts, → CreateCarWashCampaign, → EditCarWashPricing, → PastAppointments, → PastOffers, → QuestionsAndAnswers, → CreateCampaign | Kamera, Upload |

### (screens) - 10 sayfa adayı + 1 layout

| # | Dosya | Satır | Amaç | Auth | Giriş | Çıkış | Native |
|---|---|---|---|---|---|---|---|
| 18 | _layout.tsx | 50 | Stack navigasyon | - | - | - | - |
| 19 | service-detail.tsx | 4228 | Servis detay: hizmetler, yorumlar, randevu, harita | Evet/Guest | ← CarWashHome, ← nearbyservices | → CarWashAppointment, → PaymentScreen | Harita, Konum, Push |
| 20 | nearbyservices.tsx | 1433 | Yakındaki servisler (harita) | Evet/Guest | ← CarWashHome | → service-detail | Harita, Konum |
| 21 | CarWashAppointment.tsx | 7905 | Oto yıkama randevu akışı: tarih, saat, ödeme | Evet | ← service-detail, ← CarWashHome | → PaymentScreen, → PaymentResult | Konum, Push |
| 22 | CarWashServiceList.tsx | 1222 | Oto yıkama servis listesi | Evet/Guest | ← CarWashHome | → service-detail | - |
| 23 | PaymentScreen.tsx | 557 | Ödeme ekranı (kart, cüzdan) | Evet | ← CarWashAppointment | → PaymentResult | - |
| 24 | PaymentResult.tsx | 338 | Ödeme sonucu | Evet | ← PaymentScreen | → CarWashHome | - |
| 25 | AllDiscounts.tsx | 1991 | Tüm indirimler | Evet/Guest | ← CarWashHome | → service-detail | - |
| 26 | TopRated.tsx | 607 | En yüksek puanlı servisler | Evet/Guest | ← CarWashHome | → service-detail | - |
| 27 | campaign-detail.tsx | 380 | Kampanya detay | Evet/Guest | ← Campaigns | → service-detail | - |
| 28 | CreateCampaign.tsx | 1538 | Kampanya oluşturma (servis) | Evet (servis) | ← ProfileTab | → CarWashHome | Kamera, Upload |

### (user) - 25 sayfa adayı + 1 layout

| # | Dosya | Satır | Amaç | Auth | Giriş | Çıkış | Native |
|---|---|---|---|---|---|---|---|
| 29 | _layout.tsx | 53 | Stack navigasyon | - | - | - | - |
| 30 | EditProfile.tsx | 1591 | Profil düzenleme (ad, telefon, avatar) | Evet | ← ProfileTab | → ProfileTab | Kamera, Upload |
| 31 | MyVehicles.tsx | 2124 | Araç yönetimi (ekle, düzenle, sil) | Evet | ← ProfileTab | → ProfileTab | - |
| 32 | Wallet.tsx | 593 | Cüzdan (bakiye, işlem geçmişi) | Evet | ← ProfileTab | → PaymentHistory | - |
| 33 | PaymentHistory.tsx | 553 | Ödeme geçmişi | Evet | ← ProfileTab, ← Wallet | - | - |
| 34 | OdemeTakibi.tsx | 1252 | Ödeme takibi (servis) | Evet (servis) | ← CarWashMyAppointments | - | - |
| 35 | PastAppointments.tsx | 1356 | Geçmiş randevular | Evet | ← ProfileTab, ← CarWashMyAppointments | - | - |
| 36 | PastOffers.tsx | 2931 | Geçmiş teklifler (servis) | Evet (servis) | ← ProfileTab, ← CarWashMyAppointments | - | - |
| 37 | FavoriteServices.tsx | 45 | Favori servisler | Evet | ← ProfileTab | → service-detail | - |
| 38 | NotificationSettings.tsx | 751 | Bildirim ayarları | Evet | ← ProfileTab | - | Push |
| 39 | PrivacySettings.tsx | 585 | Gizlilik ayarları, kullanıcı engelleme | Evet | ← ProfileTab | - | - |
| 40 | LegalPolicies.tsx | 237 | Yasal politikalar (KVKK, kullanım şartları) | Evet | ← ProfileTab | - | - |
| 41 | HelpCenter.tsx | 607 | Yardım merkezi (SSS) | Evet | ← ProfileTab | → Support | - |
| 42 | Support.tsx | 1142 | Destek (konuşma, ticket) | Evet | ← ProfileTab, ← HelpCenter | - | - |
| 43 | QuestionsAndAnswers.tsx | 2182 | Soru-cevap (servis soruları) | Evet | ← ProfileTab | - | - |
| 44 | ServiceRating.tsx | 851 | Servis puanlama | Evet | ← ProfileTab | - | - |
| 45 | UserRating.tsx | 897 | Kullanıcı puanlama | Evet | ← ProfileTab | - | - |
| 46 | TechnicianManagement.tsx | 1244 | Teknisyen yönetimi (servis) | Evet (servis) | ← ProfileTab | - | - |
| 47 | EditServiceProfile.tsx | 1717 | Servis profili düzenleme | Evet (servis) | ← ProfileTab | - | Kamera, Upload |
| 48 | EditServiceAmenities.tsx | 1028 | Servis olanakları düzenleme | Evet (servis) | ← ProfileTab | - | - |
| 49 | EditWorkingHours.tsx | 416 | Çalışma saatleri | Evet (servis) | ← ProfileTab | - | - |
| 50 | SaatKapatma.tsx | 293 | Saat kapatma (servis) | Evet (servis) | ← CarWashMyAppointments | - | - |
| 51 | ServiceDiscounts.tsx | 2608 | Servis indirimleri | Evet (servis) | ← ProfileTab | - | - |
| 52 | CarWashDiscounts.tsx | 740 | Oto yıkama indirimleri | Evet (servis) | ← ProfileTab | - | - |
| 53 | CreateCarWashCampaign.tsx | 1695 | Oto yıkama kampanyası oluşturma | Evet (servis) | ← ProfileTab | - | Kamera, Upload |
| 54 | EditCarWashPricing.tsx | 1205 | Oto yıkama fiyatlandırma | Evet (servis) | ← ProfileTab | - | - |

### Diğer - 6 dosya (2 sayfa adayı + 4 yardımcı dosya)

| # | Dosya | Satır | Amaç | Auth | Giriş | Çıkış | Native |
|---|---|---|---|---|---|---|---|
| 55 | _layout.tsx | 604 | Root layout: auth guard, splash, stack | - | App start | → (auth) veya (tabs) | Push, Socket.io |
| 56 | index.tsx | 46 | Giriş noktası: redirect | - | App start | → (auth)/Onboarding veya (tabs) | - |
| 57 | +html.tsx | 35 | HTML template | - | - | - | - |
| 58 | ref/[code].tsx | 0 | Referral kod sayfası (boş) | - | Deep link | - | Deep link |
| 59 | ref/_layout.tsx | 21 | Referral layout | - | - | - | - |
| 60 | config/api.ts | 5 | API_BASE tanımı | - | - | - | - |

## Özet

| Kategori | Kod dosyası | Sayfa adayı | Toplam Satır |
|---|---:|---:|---:|
| (auth) | 9 | 9 | 18.452 |
| (tabs) | 8 | 7 | 19.834 |
| (screens) | 11 | 10 | 19.610 |
| (user) | 26 | 25 | 27.658 |
| Diğer | 6 | 2 | 705 |
| **Toplam** | **60** | **53** | **~86.259** |

## Auth Gereksinimleri

- **Guest (misafir):** CarWashHome, service-detail, nearbyservices, Campaigns, AllDiscounts, TopRated, CarWashServiceList, campaign-detail
- **Kayıtlı kullanıcı:** Tüm (tabs), (user) ekranları
- **Servis (işletme):** CarWashMyAppointments, OdemeTakibi, PastOffers, TechnicianManagement, EditServiceProfile, EditServiceAmenities, EditWorkingHours, SaatKapatma, ServiceDiscounts, CarWashDiscounts, CreateCarWashCampaign, EditCarWashPricing, CreateCampaign, QuestionsAndAnswers

## Native Yetenek Kullanımı

| Yetenek | Ekranlar |
|---|---|
| Push Notification | _layout, CarWashHome, CarWashMyAppointments, NotificationSettings, service-detail, CarWashAppointment |
| Konum (GPS) | CarWashHome, service-detail, nearbyservices, CarWashAppointment |
| Harita | CarWashHome, service-detail, nearbyservices |
| Kamera/Galeri | Onboarding, EditProfile, EditServiceProfile, CreateCampaign, CreateCarWashCampaign |
| Google Sign-In | Onboarding, SignUp, SignIn |
| Apple Sign-In | SignIn |
| Facebook Login | Onboarding, SignUp, SignIn |
| Biyometrik/Pattern | SetPattern, Pattern |
| Socket.io | _layout, CarWashHome, CarWashMyAppointments |
| Clipboard | CarWashHome |
| Lottie | CarWashHome |
| Deep Link | ref/[code] |
| Secure Store | AuthContext (JWT) |
| AsyncStorage | Tüm ekranlar (state) |