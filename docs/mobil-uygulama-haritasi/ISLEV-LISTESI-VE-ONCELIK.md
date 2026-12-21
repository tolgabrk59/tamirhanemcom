# İŞLEV LİSTESİ VE ÖNCELİK
**Proje:** tamirhanem.com web uyarlama
**Kaynak:** Mobil uygulama (Expo/React Native) işlev analizi
**Tarih:** 2026-12-18

## Öncelik Matrisi

### 🔴 Olmazsa Olmaz (P0) - Web'de Zaten Var veya Kritik

| # | İşlev | Mobil Ekran | Web Karşılığı | Durum |
|---|---|---|---|---|
| 1 | Kullanıcı Girişi (OTP) | SignIn, SignUp | web2/src/app/giris | ✓ Mevcut |
| 2 | Google/Apple/Facebook Auth | SignIn, SignUp | web2/src/app/giris | ✓ Mevcut |
| 3 | Ana Sayfa (Servis Listesi) | CarWashHome | web2/src/app/page.tsx | ✓ Mevcut |
| 4 | Servis Detay | service-detail | web2/src/app/servis-ara/[id] | ✓ Mevcut |
| 5 | Randevu Alma | CarWashAppointment | web2/src/app/randevu | ✓ Mevcut |
| 6 | Randevu Yönetimi | CarWashMyAppointments | web2/src/app/profilim/randevular | ✓ Mevcut |
| 7 | Ödeme | PaymentScreen | web2/src/app/profilim/odeme | ✓ Mevcut |
| 8 | Cüzdan | Wallet | web2/src/app/profilim/cuzdanim | ✓ Mevcut |
| 9 | Profil | ProfileTab, EditProfile | web2/src/app/profilim | ✓ Mevcut |
| 10 | Araç Yönetimi | MyVehicles | web2/src/app/profilim/araclar | ✓ Mevcut |
| 11 | Kampanya Listesi | Campaigns | web2/src/app/kampanyalar | ✓ Mevcut |
| 12 | AI Asistan | Assistant | web2/src/app/ai/sohbet | ✓ Mevcut |
| 13 | Yakındaki Servisler | nearbyservices | web2/src/app/servis-ara | ✓ Mevcut (harita) |
| 14 | İncelemeler/Puanlar | ServiceRating, UserRating | web2/src/app/incelemeler | ✓ Mevcut |
| 15 | Favoriler | FavoriteServices | web2/src/app/profilim/favoriler | ✓ Mevcut |
| 16 | Bildirim Ayarları | NotificationSettings | web2/src/app/profilim/bildirimler | ✓ Mevcut |
| 17 | Geçmiş Randevular | PastAppointments | web2/src/app/profilim/randevular | ✓ Mevcut |
| 18 | Ödeme Geçmişi | PaymentHistory | web2/src/app/profilim/odeme | ✓ Mevcut |
| 19 | Referral | Onboarding, CarWashHome | web2/src/app/referral | ✓ Mevcut |
| 20 | Şifre Sıfırlama | ForgetPassword | web2/src/app/sifre-sifirla | ✓ Mevcut |

### 🟡 Olmalı (P1) - Web'de Eksik, Eklenmeli

| # | İşlev | Mobil Ekran | Web Karşılığı | Not |
|---|---|---|---|---|
| 21 | Teknisyen Yönetimi | TechnicianManagement | /profilim/teknisyenler | Servis paneli |
| 22 | Saat Kapatma | SaatKapatma | /profilim/saat-kapatma | Servis paneli |
| 23 | Servis İşlem Gecikmesi | CarWashMyAppointments | /profilim/islem-gecikmesi | Servis paneli |
| 24 | Servis Fiyatlandırma | EditCarWashPricing | /profilim/fiyatlandirma | Servis paneli |
| 25 | Servis Olanakları | EditServiceAmenities | /profilim/olanaklar | Servis paneli |
| 26 | Çalışma Saatleri | EditWorkingHours | /profilim/calisma-saatleri | Servis paneli |
| 27 | Servis Profili Düzenleme | EditServiceProfile | /profilim/servis-profili | Servis paneli |
| 28 | Servis İndirimleri | ServiceDiscounts | /profilim/indirimler | Servis paneli |
| 29 | Oto Yıkama İndirimleri | CarWashDiscounts | /profilim/oto-yikama-indirimleri | Servis paneli |
| 30 | Kampanya Oluşturma | CreateCampaign, CreateCarWashCampaign | /profilim/kampanya-olustur | Servis paneli |
| 31 | Soru-Cevap | QuestionsAndAnswers | /profilim/sorular | Servis paneli |
| 32 | Destek/Ticket | Support, HelpCenter | /yardim | Kısmen mevcut |
| 33 | Geçmiş Teklifler | PastOffers | /profilim/teklifler | ✓ Mevcut |
| 34 | Ödeme Takibi (Servis) | OdemeTakibi | /profilim/odeme-takibi | Servis paneli |
| 35 | Kullanıcı Engelleme | PrivacySettings | /profilim/gizlilik | Kısmen mevcut |
| 36 | Yasal Politikalar | LegalPolicies | /kvkk, /kullanim-sartlari | ✓ Mevcut |
| 37 | Gizlilik Ayarları | PrivacySettings | /profilim/gizlilik | Kısmen mevcut |

### 🟢 Sonraya (P2) - Web'de Karşılığı Zor veya Düşük Öncelik

| # | İşlev | Mobil Ekran | Web Karşılığı | Not |
|---|---|---|---|---|
| 38 | Pattern PIN | SetPattern, Pattern | WebAuthn | Web'de sınırlı |
| 39 | Push Notification | Tüm ekranlar | Web Push API | Tarayıcı bağımlı |
| 40 | Biyometrik Giriş | Pattern | WebAuthn | Web'de sınırlı |
| 41 | Stories | CarWashHome | Web carousel | Farklı UX |
| 42 | Lottie Animasyonlar | CarWashHome | Lottie-web | Görsel |
| 43 | Deep Link | ref/[code] | URL routing | ✓ Mevcut |
| 44 | Offline Mod | AsyncStorage | IndexedDB | Sınırlı |
| 45 | Haptics | Tüm ekranlar | Yok | Web'de karşılığı yok |
| 46 | Socket.io Real-time | CarWashMyAppointments | WebSocket | Kısmen mevcut |
| 47 | Araç Karşılaştırma | (doğrulanmadı) | /karsilastirma | ✓ Mevcut |
| 48 | OBK Kodları | (doğrulanmadı) | /obd | ✓ Mevcut |
| 49 | Kronik Sorunlar | (doğrulanmadı) | /kronik-sorunlar | ✓ Mevcut |
| 50 | Şarj İstasyonları | (doğrulanmadı) | /sarj-istasyonlari | ✓ Mevcut |

## Native'e Bağımlı İşlevler ve Web Karşılıkları

| Native Yetenek | Web Karşılığı | Kısıtlama |
|---|---|---|
| Push Notification | Web Push API (Service Worker) | Tarayıcı izni gerekli, iOS Safari sınırlı |
| Biyometrik/Pattern | WebAuthn (FaceID/TouchID) | Sınırlı tarayıcı desteği |
| Kamera/Galeri | `<input type="file" capture>` | Dosya boyutu limiti |
| Konum (GPS) | `navigator.geolocation` | Tarayıcı izni gerekli |
| Harita | Leaflet/Mapbox/Google Maps JS API | API key gerekli |
| Google Sign-In | Google Identity Services (GIS) | ✓ Tam destek |
| Apple Sign-In | Apple OAuth | ✓ Tam destek |
| Facebook Login | Facebook Login SDK | ✓ Tam destek |
| Clipboard | `navigator.clipboard` | ✓ Tam destek |
| Secure Store | `localStorage`/`sessionStorage`/cookie | XSS riski |
| Socket.io | WebSocket | ✓ Tam destek |
| Lottie | lottie-web | ✓ Tam destek |
| Offline Storage | IndexedDB/localStorage | Boyut limiti |
| Deep Link | URL routing | ✓ Tam destek |
| AppState | `visibilitychange` event | ✓ Tam destek |

## Mevcut Web Projesi Karşılaştırması

### Web'de Zaten Olanlar (tamirhanem.com / web2)
- Ana sayfa, servis arama, servis detay
- Randevu alma ve yönetimi
- Ödeme (kart, cüzdan)
- Cüzdan ve ödeme geçmişi
- Profil ve araç yönetimi
- Kampanya listesi
- AI asistan (sohbet, arıza tespit)
- İncelemeler ve puanlar
- Favoriler
- Bildirim ayarları
- Geçmiş randevular ve teklifler
- Referral sistemi
- Şifre sıfırlama
- KVKK, kullanım şartları
- OBD kodları
- Kronik sorunlar
- Şarj istasyonları
- Araç karşılaştırma
- Arıza rehberi, bakım takvimi
- Oto kiralama, oto sigorta, oto sanayi
- Fiyat hesaplama
- Geri çağırma
- 2.el parça

### Web'de Eksik Olanlar (Mobil'de Var)
- **Servis paneli** (teknisyen yönetimi, saat kapatma, işlem gecikmesi, fiyatlandırma, olanaklar, çalışma saatleri, servis profili)
- **Servis indirimleri ve kampanya oluşturma**
- **Soru-cevap sistemi**
- **Destek/ticket sistemi** (kısmen mevcut)
- **Kullanıcı engelleme** (kısmen mevcut)
- **Ödeme takibi (servis)**
- **Stories** (web carousel olarak)
- **Real-time bildirimler** (WebSocket)

## Önerilen Web Uyarlama Sırası

### Faz 1: Servis Paneli (P1)
1. Teknisyen Yönetimi
2. Çalışma Saatleri
3. Servis Profili Düzenleme
4. Servis Olanakları
5. Saat Kapatma
6. Servis Fiyatlandırma

### Faz 2: Servis İşlevleri (P1)
7. Servis İndirimleri
8. Oto Yıkama İndirimleri
9. Kampanya Oluşturma
10. Soru-Cevap
11. Ödeme Takibi
12. Servis İşlem Gecikmesi

### Faz 3: Kullanıcı İşlevleri (P1)
13. Destek/Ticket
14. Kullanıcı Engelleme
15. Gizlilik Ayarları

### Faz 4: Geliştirmeler (P2)
16. Stories (carousel)
17. Web Push Notification
18. Real-time bildirimler (WebSocket)
19. Offline mod (IndexedDB)

## Doğrulanamayanlar
- Bazı mobil ekranların tam API çağrı listesi (büyük dosyalar)
- Strapi collection type şemaları
- Socket.io event'lerinin tam listesi
- Web projesindeki bazı sayfaların tam işlev kapsamı