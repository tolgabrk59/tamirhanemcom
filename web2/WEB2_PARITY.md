# Tamirhanem mobil ve Web2 karşılaştırması — 18 Aralık 2026

Mobilde 53 ekran dosyası, 1157 etkileşim özelliği ve 336 çağrı bulundu. Web2 tarafında 79 sayfa, 505 etkileşim özelliği ve 261 çağrı bulundu. Sayılar benzersiz buton veya uç nokta sayısı değildir. Web sunucusu çağrıları da dahildir.

Her proje kökünde node scripts/parity-inventory.cjs ile yenilenir. Strapi docs/MOBILE_INVENTORY.json ve Web2 WEB2_INVENTORY.json içindeki files dizisinde dosya, events içinde satır, olay ve işleyici, calls içinde satır, yöntem, fonksiyon ve ifade yer alır. Dinamik yöntemler, ortak bileşenler ve dolaylı çağrılar elle izlenmelidir. Eşleştirmeler adaydır. Görsel veya işlevsel eşitlik kanıtı değildir.

| Mobil dosya | Web2 adayı | Kontrol |
|---|---|---|
| frontend/app/(auth)/AddVehiclePostRegister.tsx | src/app/profilim/araclar/page.tsx | Rol, görünüm, işlem ve API testi bekliyor |
| frontend/app/(auth)/CompleteGoogleProfile.tsx | SocialLogin | Rol, görünüm, işlem ve API testi bekliyor |
| frontend/app/(auth)/ForgetPassword.tsx | src/app/sifremi-unuttum/page.tsx | Rol, görünüm, işlem ve API testi bekliyor |
| frontend/app/(auth)/Onboarding.tsx | ? | Doğrudan karşılık bulunamadı |
| frontend/app/(auth)/Pattern.tsx | ? | Doğrudan karşılık bulunamadı |
| frontend/app/(auth)/ServiceTypeSelection.tsx | ? | Doğrudan karşılık bulunamadı |
| frontend/app/(auth)/SetPattern.tsx | ? | Doğrudan karşılık bulunamadı |
| frontend/app/(auth)/SignIn.tsx | LoginModal | Rol, görünüm, işlem ve API testi bekliyor |
| frontend/app/(auth)/SignUp.tsx | LoginModal | Rol, görünüm, işlem ve API testi bekliyor |
| frontend/app/(screens)/AllDiscounts.tsx | src/app/firsatlar/page.tsx | Rol, görünüm, işlem ve API testi bekliyor |
| frontend/app/(screens)/CarWashAppointment.tsx | src/app/randevu/page.tsx | Rol, görünüm, işlem ve API testi bekliyor |
| frontend/app/(screens)/CarWashServiceList.tsx | src/app/oto-yikama/page.tsx | Rol, görünüm, işlem ve API testi bekliyor |
| frontend/app/(screens)/CreateCampaign.tsx | src/app/isletmem/page.tsx | Rol, görünüm, işlem ve API testi bekliyor |
| frontend/app/(screens)/PaymentResult.tsx | src/app/profilim/odeme/page.tsx | Rol, görünüm, işlem ve API testi bekliyor |
| frontend/app/(screens)/PaymentScreen.tsx | src/app/profilim/odeme/page.tsx | Rol, görünüm, işlem ve API testi bekliyor |
| frontend/app/(screens)/TopRated.tsx | src/app/servis-ara/page.tsx | Rol, görünüm, işlem ve API testi bekliyor |
| frontend/app/(screens)/campaign-detail.tsx | src/app/firsatlar/page.tsx | Rol, görünüm, işlem ve API testi bekliyor |
| frontend/app/(screens)/nearbyservices.tsx | src/app/servis-ara/page.tsx | Rol, görünüm, işlem ve API testi bekliyor |
| frontend/app/(screens)/service-detail.tsx | src/app/servis-ara/[id]/page.tsx | Rol, görünüm, işlem ve API testi bekliyor |
| frontend/app/(tabs)/Assistant.tsx | src/app/ai/sohbet/page.tsx | Rol, görünüm, işlem ve API testi bekliyor |
| frontend/app/(tabs)/Campaigns.tsx | src/app/firsatlar/page.tsx | Rol, görünüm, işlem ve API testi bekliyor |
| frontend/app/(tabs)/CarWashHome.tsx | src/app/oto-yikama/page.tsx | Rol, görünüm, işlem ve API testi bekliyor |
| frontend/app/(tabs)/CarWashMyAppointments.tsx | src/app/profilim/randevular/page.tsx | Rol, görünüm, işlem ve API testi bekliyor |
| frontend/app/(tabs)/Home.tsx | src/app/page.tsx | Rol, görünüm, işlem ve API testi bekliyor |
| frontend/app/(tabs)/MyAppointment.tsx | src/app/profilim/randevular/page.tsx | Rol, görünüm, işlem ve API testi bekliyor |
| frontend/app/(tabs)/ProfileTab.tsx | src/app/profilim/page.tsx | Rol, görünüm, işlem ve API testi bekliyor |
| frontend/app/(user)/CarWashDiscounts.tsx | src/app/isletmem/page.tsx | Rol, görünüm, işlem ve API testi bekliyor |
| frontend/app/(user)/CreateCarWashCampaign.tsx | src/app/isletmem/page.tsx | Rol, görünüm, işlem ve API testi bekliyor |
| frontend/app/(user)/EditCarWashPricing.tsx | src/app/isletmem/page.tsx | Rol, görünüm, işlem ve API testi bekliyor |
| frontend/app/(user)/EditProfile.tsx | src/app/profilim/duzenle/page.tsx | Rol, görünüm, işlem ve API testi bekliyor |
| frontend/app/(user)/EditServiceAmenities.tsx | src/app/isletmem/page.tsx | Rol, görünüm, işlem ve API testi bekliyor |
| frontend/app/(user)/EditServiceProfile.tsx | src/app/isletmem/page.tsx | Rol, görünüm, işlem ve API testi bekliyor |
| frontend/app/(user)/EditWorkingHours.tsx | src/app/isletmem/page.tsx | Rol, görünüm, işlem ve API testi bekliyor |
| frontend/app/(user)/FavoriteServices.tsx | src/app/profilim/favoriler/page.tsx | Rol, görünüm, işlem ve API testi bekliyor |
| frontend/app/(user)/HelpCenter.tsx | src/app/yardim/page.tsx | Rol, görünüm, işlem ve API testi bekliyor |
| frontend/app/(user)/LegalPolicies.tsx | src/app/kvkk/page.tsx | Rol, görünüm, işlem ve API testi bekliyor |
| frontend/app/(user)/MyVehicles.tsx | src/app/profilim/araclar/page.tsx | Rol, görünüm, işlem ve API testi bekliyor |
| frontend/app/(user)/NotificationSettings.tsx | src/app/profilim/tercihler/page.tsx | Rol, görünüm, işlem ve API testi bekliyor |
| frontend/app/(user)/OdemeTakibi.tsx | src/app/isletmem/page.tsx | Rol, görünüm, işlem ve API testi bekliyor |
| frontend/app/(user)/PastAppointments.tsx | src/app/profilim/randevular/page.tsx | Rol, görünüm, işlem ve API testi bekliyor |
| frontend/app/(user)/PastOffers.tsx | src/app/profilim/teklifler/page.tsx | Rol, görünüm, işlem ve API testi bekliyor |
| frontend/app/(user)/PaymentHistory.tsx | src/app/profilim/odeme/page.tsx | Rol, görünüm, işlem ve API testi bekliyor |
| frontend/app/(user)/PrivacySettings.tsx | src/app/profilim/gizlilik/page.tsx | Rol, görünüm, işlem ve API testi bekliyor |
| frontend/app/(user)/QuestionsAndAnswers.tsx | src/app/profilim/sorular/page.tsx | Rol, görünüm, işlem ve API testi bekliyor |
| frontend/app/(user)/SaatKapatma.tsx | src/app/isletmem/page.tsx | Rol, görünüm, işlem ve API testi bekliyor |
| frontend/app/(user)/ServiceDiscounts.tsx | src/app/isletmem/page.tsx | Rol, görünüm, işlem ve API testi bekliyor |
| frontend/app/(user)/ServiceRating.tsx | src/app/profilim/degerlendirmeler/page.tsx | Rol, görünüm, işlem ve API testi bekliyor |
| frontend/app/(user)/Support.tsx | src/app/profilim/destek/page.tsx | Rol, görünüm, işlem ve API testi bekliyor |
| frontend/app/(user)/TechnicianManagement.tsx | src/app/isletmem/page.tsx | Rol, görünüm, işlem ve API testi bekliyor |
| frontend/app/(user)/UserRating.tsx | src/app/isletmem/page.tsx | Rol, görünüm, işlem ve API testi bekliyor |
| frontend/app/(user)/Wallet.tsx | src/app/profilim/cuzdanim/page.tsx | Rol, görünüm, işlem ve API testi bekliyor |
| frontend/app/index.tsx | src/app/page.tsx | Rol, görünüm, işlem ve API testi bekliyor |
| frontend/app/ref/[code].tsx | ? | Doğrudan karşılık bulunamadı |

## Öncelikli doğrulama

- Müşteri, işletme ve personel girişleri ile yönlendirme, başka işletmenin kayıtlarına erişim ve yetki değişikliği.
- Test ortamında ödeme, no-show, telafi, iptal ve iade durumları. Gerçek tahsilat yapılmadı.
- Mobil customer-profile/batch, referrals, bolge-bekleme ve hizmet-bekleme çağrılarının Web2 içindeki karşılığı doğrudan bulunamadı. Vekil rotalar ve dinamik çağrılar ayrıca doğrulanmalı.
- 100 üzeri randevu, engelleme sonrası servis yorumları, raporlama ve yetki kapsamı. Servis detayına ID ile sayfalama eklendi. Canlı test bekliyor.
- Google ve Facebook alan adı, OTP ve Apple desteği. Web özel sayfaları korunacak.

## Web2 ile ayrıca karşılaştırılacak mobil çağrılar

| Mobil kaynak ve satır | İşlem | API |
|---|---|---|
| Onboarding.tsx 1480 ve SignUp.tsx 692 | Davet kodu doğrulama | GET referrals/validate/{code} |
| CarWashHome.tsx 5867 | Kendi davet kodum | GET referrals/my-code |
| ServiceTypeSelection.tsx 963 ve 2371 | Hizmet bekleme listesi | GET ve POST hizmet-bekleme |
| BolgeHaberKarti.tsx 122 ve 164 | Bölge bildirim talebi | GET bolge-bekleme/durum ve POST bolge-bekleme |
| CarWashMyAppointments.tsx 1380 | İşletme için toplu müşteri puanları | GET customer-profile/batch |

## Test kapsamı

20 Web2 testi ve 7 Strapi ile mobil testi geçti. Sahte API yanıtlarıyla doğrulama yapıldı. Mobil cihaz derlemesi, gerçek ödeme, SMS, OAuth, canlı yetki testi veya yayın yapılmadı.

## 18 Aralık 2026 güncellemesi

Web2 taraması 79 sayfa, 514 etkileşim ve 276 çağrı. Oto yıkama sayfasına davet kodu, hizmet ve bölge bekleme listeleri eklendi. Standart kayıt kod doğrulama ve uygulama içeriyor. Bildirim tercihleri sayfasında Web Push aboneliği var. 24 web ve 12 backend/mobil testi geçti. Gerçek cihaz teslimatı ve işletme müşteri puanı karşılaştırması bekliyor.

2026-12-18: Customer trust badge and expandable metrics in Web2 appointment cards. Both web business views pass serviceId to /appointments. Customer-profile batch proxy returns only summary fields. Strapi user-loyalty uses plural services, selected-service ownership and appointment checks. Mobile and web batch 50 unique customer IDs. 27 web tests, 15 backend/mobile tests, Next 110/110 exit 0, 3 lint warnings (two generation refs and img). Inventories updated. No live account test, mobile build, restart or deploy. Verify after Strapi rollout with two businesses and >50 customers. Web uses inline summary, mobile full review modal still differs.
2026-12-18: USER DIRECTIVE mobile frontend is READ ONLY. Adapt Web2 to mobile, preserve web-only menus. Prior mobile edits in CarWashMyAppointments.tsx and utils/reviewGroups.ts remain untouched. Web2 CustomerTrust dialog and owner customer name added, scoped review detail proxy returns latest comment/count/average. Web 29 tests pass and Next build exit 0. No mobile or backend code changes this turn. No deployment. Real browser comparison pending; spending absent from API.
2026-12-18: User requested mobile rollback. Reversed CarWashMyAppointments.tsx edits from recorded source, removed reviewGroups.ts and its dedicated test. TSX syntax verified. No Git baseline or device build. Mobile remains READ ONLY. Web2 and backend app code unchanged.
2026-12-18: Web2 only. RatingDialog replaces select with role-specific stars, 500-character comment and optional payment report. Appointment cards show given and received scores. Owner received scores use scoped appointment-ratings proxy in groups of 20. Previously given owner scores require customer-reviews/batch. Inventory refreshed. 33 web tests pass, production build exit 0 110/110 with three existing warnings. No live review submission, browser visual check or deployment. Mobile read only and Strapi code unchanged.
2026-12-18: Web2 notification center uses description/date, PUT notifications/mark-as-read with notificationId and DELETE notifications/id. Added selection, bounded operations with partial failure handling, refresh, payment/message filters and destination routing including appointment focus. Bulk limited to latest 100 returned by Strapi. 36 web tests passed, Next build exit 0 with 3 warnings. No live mutations, browser verification or deployment. Mobile and Strapi code unchanged.
2026-12-18: Web2 only. WalletView and /profilim/odeme/gecmis use paymentMode, separate available/held/total and next expiry, direction-aware history with 50/100 pagination, related appointments, filters and loaded settled totals. Existing disabled top-up controls retained. Removed hard-coded 0 points. Mobile telafi card still pending. 40 web tests incl scripts/wallet.test.cjs passed, Next 111/111 exit 0. No real transactions, deployment or device UI verification. Mobile and backend code unchanged.
