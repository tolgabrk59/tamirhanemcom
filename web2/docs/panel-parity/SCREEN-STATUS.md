# Ekran durum eki (mobil ↔ Web2)

Üretim: 2026-12-22, salt-okunur denetim (workflow wf_cb83ad50-2b7). Kaynak veri: raw/audit.json. Durum: done = mobille eşleşiyor; partial = var ama eksik/farklı; missing = yok; web-only = mobilde yok.

Bu dosya bir anlık görüntüdür. Güncel durum PANEL_PARITY_PLAN.md §8 ilerleme tablosundadır; bir ekranı bitirdiğinde orayı güncelle.

## Özet

| # | Mobil ekran | Web2 | Durum | Efor | Kalan madde | Uç noktalar aynı mı |
|---|---|---|---|---|---|---|
| E01 | CreateCampaign (app/(screens)/CreateCampaign.tsx) | - (none) | missing | M | 6 | no — mobile POST /campaigns (+ GET brands, upload for campai |
| E02 | Pattern / SetPattern (app/(auth)/Pattern.tsx, SetPattern.tsx) | - (none) | missing | M | 3 | no. Mobile POST users/set-pattern (SetPattern.tsx:75); web u |
| E03 | (user)/_layout BUSINESS_ROUTES role gate (app/(user)/_layout.tsx:14-55) | /isletmem text gate (src/app/isletmem/page.tsx:136-146) | partial | S | 4 | yes. Both decide from the account's services (mobile AuthCon |
| E04 | AddVehiclePostRegister | LoginModal welcome step -> /profilim/araclar?ekle=1 | partial | M | 4 | Partly. Mobile calls GET /arac-dataveri/unique-brands, GET / |
| E05 | AllDiscounts (app/(screens)/AllDiscounts.tsx) | /firsatlar#tum-indirimler (src/app/firsatlar/AllDiscounts.tsx inside firsatlar/page.tsx:10 | partial | S | 5 | Mostly. Both use /wash-home-campaigns/services-with-campaign |
| E06 | Assistant | /asistan (src/app/asistan/page.tsx -> components/AssistantChat.tsx) | partial | S | 3 | yes: POST /assistant/chat (Web2 through /api/assistant). Web |
| E07 | Campaigns (customer Fırsatlar) (app/(tabs)/Campaigns.tsx) | /firsatlar (src/app/firsatlar/page.tsx, CampaignList.tsx, AllDiscounts.tsx, kampanya/[id]) | partial | S | 6 | yes for the list. Mobile GET /campaigns?populate[campaign_im |
| E08 | CarWashAppointment (booking wizard) | /randevu | partial | L | 5 | Mostly. Shared: platform-loyalty/my-status, platform-loyalty |
| E09 | CarWashDiscounts | /isletmem?bolum=ayarlar#indirimler | partial | M | 7 | Yes. Both use GET wash-home-campaigns?filters[service][id][$ |
| E10 | CarWashHome (customer) (app/(tabs)/CarWashHome.tsx) | /oto-yikama | partial | M | 6 | partial. The sections use /api/home (src/lib/homeRules.ts),  |
| E11 | CarWashMyAppointments / MyAppointment | /profilim/randevular | partial | L | 5 | Yes for the actions. Every mobile appointments/:id/<action>  |
| E12 | CarWashServiceList | /servis-ara?tip=car_wash&hizmet=<key> | partial | M | 5 | mostly: /services/car-wash matches. Mobile /service-discount |
| E13 | CompleteGoogleProfile (app/(auth)/CompleteGoogleProfile.tsx) | LoginModal social step -> src/components/shared/SocialRegistration.tsx + POST /api/auth/so | partial | S | 5 | yes — POST {provider}-auth/login, {provider}-auth/register,  |
| E14 | CreateCarWashCampaign | inline 'Yeni kampanya' / 'Kampanya düzenle' section in /isletmem?bolum=ayarlar (Settings.t | partial | M | 6 | yes: GET/POST /wash-home-campaigns/my-service, PUT /wash-hom |
| E15 | EditCarWashPricing (app/(user)/EditCarWashPricing.tsx) | /isletmem?bolum=ayarlar#fiyatlar (src/app/isletmem/Settings.tsx:436-495) | partial | M | 8 | yes. GET and PUT /services/:id with the car_wash_pricing pay |
| E16 | EditProfile | /profilim/duzenle | partial | M | 7 | mostly: Web2 proxies use /users/me, /users/:id, /otp/*, /upl |
| E17 | EditServiceAmenities (app/(user)/EditServiceAmenities.tsx) | /isletmem?bolum=ayarlar#imkanlar (src/app/isletmem/Settings.tsx:17-29, 496-504) | partial | S | 8 | Yes. GET /services/:id and PUT /services/:id {data:{…boolean |
| E18 | EditServiceProfile | /isletmem?bolum=ayarlar#bilgiler (src/app/isletmem/Settings.tsx) | partial | M | 7 | yes: /users/me?populate=service (session service), /services |
| E19 | EditWorkingHours (app/(user)/EditWorkingHours.tsx) | /isletmem?bolum=ayarlar#saatler (WorkingHours in src/app/isletmem/Settings.tsx:46-95, rend | partial | S | 7 | yes. GET services/:id (mobile adds ?populate[working_hours][ |
| E20 | LegalPolicies | /profilim#yasal | partial | S | 4 | N/A mostly. Mobile uses bundled constants, and documents.ts  |
| E21 | MyVehicles (app/(user)/MyVehicles.tsx) | /profilim/araclar (src/app/profilim/araclar/page.tsx, lib/vehicleRules.ts) | partial | S | 4 | yes, through proxies. /vehicles?populate=*, POST/PUT/DELETE  |
| E22 | nearbyservices (app/(screens)/nearbyservices.tsx) | /servis-ara?tip=car_wash&sirala=yakinlik (src/app/servis-ara/page.tsx + components/service | partial | M | 9 | yes in effect. Same Strapi /services query and the 3142 cate |
| E23 | OdemeTakibi as the owner Kazanç tab (app/(tabs)/Campaigns.tsx:568-570; app/(user)/OdemeTakibi.tsx) | /isletmem?bolum=kazanc (src/app/isletmem/page.tsx:242-322 EarningsView, EarningsPending.ts | partial | M | 8 | Mostly. Mobile: GET /appointments?serviceId=, GET /randevu-h |
| E24 | Onboarding (app/(auth)/Onboarding.tsx) | IntroModal (src/components/shared/IntroModal.tsx, not a route) + LoginModal register tab + | partial | M | 6 | partial. Intro: web GET service-flags (IntroModal.tsx:352);  |
| E25 | PastAppointments (app/(user)/PastAppointments.tsx + components/pastAppointments/GecmisRandevuParcalari.tsx) | /profilim/randevular#gecmis (Geçmiş tab of src/app/profilim/randevular/AppointmentList.tsx | partial | M | 6 | mostly yes — appointments (includeArchived, service_type car |
| E26 | PastOffers | /profilim/teklifler?gecmis=1 | partial | M | 6 | Partly. Shared: GET /appointments and POST /appointments/:id |
| E27 | PaymentHistory (app/(user)/PaymentHistory.tsx) | /profilim/odeme/gecmis | partial | S | 5 | yes. Both use Strapi /transactions (mobile utils/walletApi.t |
| E28 | PaymentScreen / PaymentResult | /randevu CardPayment + /api/payment/status | partial | M | 6 | Partly. Shared: GET /payment/pending/:id, GET /appointments/ |
| E29 | PrivacySettings (app/(user)/PrivacySettings.tsx) | /profilim/gizlilik (+ /profilim/engellenenler) | partial | S | 4 | mostly yes — user-consents GET/POST, users/delete-account DE |
| E30 | ProfileTab (customer menu) (app/(tabs)/ProfileTab.tsx:693-789) | /profilim (src/app/profilim/page.tsx + src/lib/profileMenu.ts) | partial | M | 8 | Menu: yes (no endpoints). Avatar upload: no. Mobile uses POS |
| E31 | ProfileTab (owner İşletmem menu) (app/(tabs)/ProfileTab.tsx:277-322, 726-762) | /profilim (owner) + /isletmem?bolum=ayarlar#… | partial | M | 7 | yes for the menu. It is static navigation; the data comes fr |
| E32 | QuestionsAndAnswers (app/(user)/QuestionsAndAnswers.tsx) | /profilim/sorular, /isletmem/sorular (both render src/components/shared/Questions.tsx) | partial | S | 8 | yes for the core calls (my-questions, service-questions, ask |
| E33 | Root _layout + index (splash, checkInitialRoute) | / (landing) + LoginModal.finishLogin -> /hizmet-sec / /isletmem; IntroModal | partial | S | 4 | yes for login: both call account/users/me with services to d |
| E34 | SaatKapatma (app/(user)/SaatKapatma.tsx) | /isletmem?bolum=ayarlar#kapali | partial | M | 8 | yes. Both use GET saat-kapatmalari/benim (web adds ?service= |
| E35 | service-detail (app/(screens)/service-detail.tsx) | /servis-ara/[id] (src/app/servis-ara/[id]/page.tsx + components/service-search/ServiceCamp | partial | L | 7 | mostly yes — services/:id (populate gallery, ProfilePicture, |
| E36 | ServiceDiscounts (non-wash) (app/(user)/ServiceDiscounts.tsx) | /isletmem?bolum=ayarlar#indirimler (src/app/isletmem/ServiceDiscounts.tsx, used when servi | partial | M | 10 | mostly. service-discounts GET (filters[service][id]) and POS |
| E37 | ServiceRating (app/(user)/ServiceRating.tsx) | /isletmem?bolum=ayarlar#yorumlar (src/app/isletmem/BusinessRecords.tsx kind='reviews', pag | partial | S | 7 | Partly. Mobile: GET /services/:id?populate=ProfilePicture an |
| E38 | ServiceTypeSelection (app/(auth)/ServiceTypeSelection.tsx) | /hizmet-sec (src/app/hizmet-sec/page.tsx) | partial | S | 6 | Partly. Both use hizmet-bekleme (GET/POST), service-flags (t |
| E39 | ServisPaneli (owner Panel tab, components/servisPaneli/ServisPaneli.tsx + BugununAkisi/DonemMenusu/OneriKarti/IsletmeKurulumu/HazirKutlama) | /isletmem?bolum=panel (src/app/isletmem/page.tsx + PanelDashboard.tsx, PanelSetup.tsx, Pan | partial | M | 10 | mostly yes — services/:id, appointments (selected service),  |
| E40 | SignIn (app/(auth)/SignIn.tsx) | LoginModal (open-login-modal event), src/components/shared/LoginModal.tsx | partial | S | 8 | Partial. Login: mobile AuthContext login hits Strapi /auth/l |
| E41 | SignUp (app/(auth)/SignUp.tsx) | LoginModal register tab + /api/auth/register, /api/auth/otp/send, /api/auth/referral | partial | M | 7 | yes. Both use otp/send, otp/verify, auth/local/register, ref |
| E42 | Tab bar, 5 tabs with role labels (app/(tabs)/_layout.tsx:252-279, 636-654) | MobileTabs (src/components/layout/MobileTabs.tsx) | partial | M | 6 | Yes for the badge (appointments by serviceId plus socket joi |
| E43 | TechnicianManagement (app/(user)/TechnicianManagement.tsx) | /isletmem?bolum=ayarlar#personel (src/app/isletmem/PanelStaff.tsx inside page.tsx:200-206) | partial | S | 5 | yes — GET technicians (service filter, createdAt:desc, popul |
| E44 | TopRated (app/(screens)/TopRated.tsx) | /servis-ara?tip=car_wash&sirala=puan (linked from src/app/oto-yikama/page.tsx:275) | partial | M | 9 | No. Mobile: GET /services?populate=ProfilePicture,categories |
| E45 | UserRating | /profilim/degerlendirmeler | partial | S | 4 | yes for Strapi collections (/ratings, /likes with the same p |
| E46 | Wallet (app/(user)/Wallet.tsx) | /profilim/cuzdanim (src/app/profilim/cuzdanim/WalletView.tsx) | partial | S | 3 | Yes. Mobile: GET /wallets/me, GET /transactions?pagination[p |
| E47 | Notifications inbox (mobile NotificationModal, components/homePage/modal/NotificationModal.tsx opened from CarWashHome and ServisPaneli bell) | /profilim/bildirimler (src/app/profilim/bildirimler/page.tsx + lib/useInbox.ts + api/user/ | web-only | S | 4 | yes for writes (PUT notifications/mark-as-read, DELETE notif |
| E48 | campaign-detail (app/(screens)/campaign-detail.tsx) | /firsatlar/kampanya/[id] | done | S | 2 | Not exactly identical, but this is acceptable. Mobile makes  |
| E49 | FavoriteServices (app/(user)/FavoriteServices.tsx → components/favorites/FavoriteServicesPanel.tsx) | /profilim/favoriler (src/app/profilim/favoriler/page.tsx + FavoritePanel.tsx) | done | S | 3 | yes. Both use GET /favorites?populate[service][populate][0]= |
| E50 | ForgetPassword | /sifremi-unuttum | done | S | 1 | yes: /password-recovery/send-otp (send and resend) and /pass |
| E51 | HelpCenter (app/(user)/HelpCenter.tsx) | /yardim (src/app/yardim/page.tsx + src/lib/helpFaq.ts) | done | S | 2 | yes. Both are static content with no API calls. |
| E52 | Home (redirect) (app/(tabs)/Home.tsx:9) | MobileTabs homeTarget (src/components/layout/MobileTabs.tsx:13-16) | done | S | 2 | yes. homeTarget calls no endpoint. The badge uses /api/user/ |
| E53 | NotificationSettings (app/(user)/NotificationSettings.tsx) | /profilim/tercihler (src/app/profilim/tercihler/page.tsx, lib/prefsRules.ts) | done | S | 3 | Yes. GET and PUT /notifications/preferences on both sides (m |
| E54 | ref/[code] (app/ref/[code].tsx) | /ref/[code] | done | S | 1 | yes. This page makes no request of its own on either side. T |
| E55 | Support (app/(user)/Support.tsx) | /profilim/destek | done | S | 3 | yes. They are the same Strapi support-conversations endpoint |

## Ekran ayrıntıları

### E01 — CreateCampaign (app/(screens)/CreateCampaign.tsx)

- **Web2:** - (none)
- **Durum / efor:** missing / M
- **Hazır olanlar (kanıt):** Nothing implemented: no POST campaigns anywhere in Web2 src (grep: only GET /api/campaigns, /api/campaigns/[id], wash-home-campaigns). Handoff 2026-12-21 (lines ~1149-1154) records that the screen exists in mobile but is effectively unreachable: CreateCampaignButton is rendered only when isServiceOwner (Campaigns.tsx:296-347,474) while the tab gate CampaignsKapisi renders OdemeTakibi for owners (Campaigns.tsx:568-570), so owners never see that header button; no other router.push to /(screens)/CreateCampaign exists (grep). Strapi create also applies a per-business 7-day quota and 10-credit rule. Owner wash discounts (CarWashDiscounts/CreateCarWashCampaign) are a separate flow already ported in Settings.tsx (business-campaigns, wash-home-campaigns/my-service; live create/edit/toggle of campaign 56 on 2026-12-19).
- **Uç noktalar:** no — mobile POST /campaigns (+ GET brands, upload for campaign_image); Web2 has none for creation.
- **Duyarlı düzen:** single-column form (readable max width ~max-w-2xl) on tablet/desktop, optional two-column field rows (dates, discount/code) at lg. Web2 today: no route.
- **Kalanlar:**
  - [ ] Decision needed first: mobile entry point is dead (Campaigns.tsx:568-570 vs :474); porting would ADD a reachable flow the app does not expose — confirm with user before building — 2026-12-25 karar: B: E01 taşınmaz (P14)
  - [ ] If ported: form 'Kampanya Oluştur' with title (required), description (required), code (e.g. KIŞ2025), discount % (number), start/end date (end > start, max duration rule), visibility Servis Özel / Genel (VISIBILITY_OPTIONS :106-115), campaign image picker, target vehicle brands (required for brand-targeted campaigns, :1058-1072), validation alerts :1004-1080 — 2026-12-25 karar: B: E01 taşınmaz (P14)
  - [ ] POST /campaigns with payload as mobile :1081-1107, success 'Kampanya başarıyla oluşturuldu.' and error 'Kampanya Oluşturulamadı' (:1109-1121) — 2026-12-25 karar: B: E01 taşınmaz (P14)
  - [ ] Brand list from GET (CreateCampaign.tsx:796) — same vehicle catalog Web2 already has (lib/cache/vehicle-data.ts) — 2026-12-25 karar: B: E01 taşınmaz (P14)
  - [ ] Proxy allowlist: /api/mobil would need POST campaigns (and media upload) — currently not allowed — 2026-12-25 karar: B: E01 taşınmaz (P14)
  - [ ] Credit/quota rule (10 credits, 7-day per business) must be surfaced; not verified live on mobile either — 2026-12-25 karar: B: E01 taşınmaz (P14)

### E02 — Pattern / SetPattern (app/(auth)/Pattern.tsx, SetPattern.tsx)

- **Web2:** - (none)
- **Durum / efor:** missing / M
- **Hazır olanlar (kanıt):** This was excluded on purpose and the exclusion is documented. WEB2_AGENT_HANDOFF.md:98 says 'Native only, not ported: pattern lock'. WEB2_REVIEW_FOR_AGENT.md:97 says users/set-pattern (device pattern lock) is the only one of the 165 mobile endpoints with no web equivalent. A grep of web2/src for set-pattern or pattern lock finds nothing.
- **Uç noktalar:** no. Mobile POST users/set-pattern (SetPattern.tsx:75); web uses none.
- **Duyarlı düzen:** n/a. If it is ever built: a single centered card (max-w-sm) on every breakpoint.
- **Kalanlar:**
  - [ ] SetPattern.tsx 'Çiz-Gir Kurulumu' (:623): draw the pattern, confirm it (Devam Et / Geri / Kaydet, :817-860) and POST /users/set-pattern (:75). — 2026-12-25 karar: B: D8: taşınmaz
  - [ ] Pattern.tsx 'Çiz-Gir ile Giriş' (:744): asks for the pattern again after the app was in the background (backgroundTime/lastActiveTime :246-349), falls back to 'Şifre ile Giriş' (:960-1104), and stores patternVerified / patternVerifiedAt locally. — 2026-12-25 karar: B: D8: taşınmaz
  - [ ] Product decision needed: either mark these screens as permanently native-only in the parity matrix, or build a web equivalent (re-lock after idle plus a password fallback). A literal port is not useful because the pattern is a device-local lock. — 2026-12-25 karar: B: D8 kararı 2026-12-22

### E03 — (user)/_layout BUSINESS_ROUTES role gate (app/(user)/_layout.tsx:14-55)

- **Web2:** /isletmem text gate (src/app/isletmem/page.tsx:136-146)
- **Durum / efor:** partial / S
- **Hazır olanlar (kanıt):** All 11 mobile BUSINESS_ROUTES (EditServiceProfile, EditCarWashPricing, EditWorkingHours, EditServiceAmenities, CarWashDiscounts, CreateCarWashCampaign, ServiceRating, OdemeTakibi, TechnicianManagement, ServiceDiscounts, SaatKapatma) map to sections of the single /isletmem page (profileMenu.ts:69-86), so one gate covers them. A non-owner (account without service) cannot see any business section: page.tsx:136 returns early when !s. Business-selection storage is validated per account (handoff WEB2_AGENT_HANDOFF.md:46,171; scripts/business-selection.test.cjs).
- **Uç noktalar:** yes. Both decide from the account's services (mobile AuthContext isServiceOwner; web /users/me?populate=services through api('account'), api/mobil/route.ts:257-258). No extra endpoint.
- **Duyarlı düzen:** Not a layout screen. The gate state should be a centred spinner or alert on every width. The /isletmem panel itself is max-w-6xl with a 2-column dashboard on lg (handoff line 245). Today at 1366 px the non-owner state is an unstyled p-8 text line at the top left.
- **Kalanlar:**
  - [x] Behaviour differs. Mobile shows the alert 'Erişim yok – Bu sayfa yalnız işletme hesapları içindir.' and redirects to /(tabs)/ProfileTab (_layout.tsx:48-55). Web shows only the plain text 'İşletme hesabı gerekiyor.' and stays on /isletmem (page.tsx:136-145). Fix: AppAlert with the same text plus router.replace('/profilim').
  - [x] No loading state: mobile shows an ActivityIndicator while !isInitialized (_layout.tsx:45-50). Web checks !s without useAccount().checking (mobil.ts:61,133), so while the account loads, an owner briefly sees 'İşletme hesabı gerekiyor.' and a 'Giriş yap' button. Gate on `checking` first.
  - [x] A guest with no token saw the text and a 'Giriş yap' button (page.tsx:140-143). Today: src/app/(panel)/isletmem/layout.tsx:7 wraps the page in RequireAccount with guest=<BusinessOnly />; BusinessOnly.tsx:14-23 sends a visitor without a session to /profilim?erisim=yok and shows 'Erişim yok' on the way, RequireBusiness.tsx:16-21 does the same for an account without a business, and /profilim/page.tsx:121 shows 'Erişim yok / Bu sayfa yalnız işletme hesapları içindir.' — the mobile (user) gate (_layout.tsx:44-55). — 2026-12-25 karar: misafir hesabı web'de OLACAK (th_guest, src/lib/mobil.ts ensureGuest; misafir hiçbir zaman th_user değildir); /isletmem'de misafire LoginRequired kartı yok, mobil gibi yönlendirme + uyarı (BusinessOnly)
  - [ ] No server-side or middleware gate (no src/middleware.ts). Gating is client-only, the same as mobile, so not strictly a parity gap; data access still relies on Strapi permissions. — 2026-12-25 karar: B: istemci kapısı, middleware yok (PLAN §4.5, D10)

### E04 — AddVehiclePostRegister

- **Web2:** LoginModal welcome step -> /profilim/araclar?ekle=1
- **Durum / efor:** partial / M
- **Hazır olanlar (kanıt):** The welcome step exists: LoginModal.tsx:570-589 has 'Aracımı Ekle' -> closeWelcome(true) -> /profilim/araclar?ekle=1 (LoginModal.tsx:520-525) and 'Şimdilik Geç' -> /hizmet-sec. araclar/page.tsx:232-237 opens the add modal with postRegister=true. The validation messages are the same as mobile: vehicleRules.ts:108-116 postRegisterError copies AddVehiclePostRegister.tsx:221-245 exactly (marka/model/yıl, plaka, kilometre, yakıt, digits only). In car-wash mode the plate check is skipped (araclar/page.tsx:347). Plate upper-casing matches mobile toUpperCase (araclar:843 plateUpper; WEB2_REVIEW_FOR_AGENT.md:137). Handoff line 102-103 (Worker Vehicles/Auth, ekle=1) and scripts/vehicle-rules.test.cjs cover this.
- **Uç noktalar:** Partly. Mobile calls GET /arac-dataveri/unique-brands, GET /arac-dataveri/models/:brand and POST /vehicles. Web2 calls /api/user/vehicles/catalog, which has the bundled mobile brand list (79 brands per the handoff), plus /api/user/vehicles/countries, and POST /api/user/vehicles, which proxies POST /vehicles. Brand and model requests go through Web2's own catalog proxy, so I could not confirm 1:1 that it uses the arac-dataveri endpoints.
- **Duyarlı düzen:** Should be single-column (readable max width ~max-w-lg form card). Today at 1366px the form is the garage modal over the /profilim/araclar page; the page itself is a max-w-3xl column.
- **Kalanlar:**
  - [x] The flow ends in a different place. On mobile, saving or 'Şimdilik Atla' goes to router.replace('/(auth)/ServiceTypeSelection') (AddVehiclePostRegister.tsx:104,215,288). On Web2, after a save the user stays on /profilim/araclar with a success, preference or verify prompt (araclar/page.tsx:404-414). Only skipping the welcome step on '/' goes to /hizmet-sec.
  - [x] Web2 has no screen built for this step. It reuses the generic garage 'Araç Ekle' modal, which adds fields mobile does not have here: photo, chassis/VIN, foreign plate/country, package. It is missing the mobile hero 'Aracınızı Ekleyin' plus subtitle (AddVehiclePostRegister.tsx:320-323), the Marka/Model/Yıl progress pills with delete buttons (329-377), the 'Kaydet ve Devam Et' primary button (574) and the 'Şimdilik Atla' link inside the form (591).
  - [ ] The entry point is different. Mobile only reaches this screen from CompleteGoogleProfile.tsx:417 (Google profile completion). Web2 shows the welcome and add-vehicle step after every registration (LoginModal.tsx:316). — 2026-12-25 karar: B: tek form (şartname E04-5 web uyarlama)
  - [x] Mobile sends inspection_date with today as the default, plus last_maintenance_mileage defaulting to 0 (254-263). I did not confirm that the Web2 post-register payload defaults are identical (vehiclePayload in araclar:397).

### E05 — AllDiscounts (app/(screens)/AllDiscounts.tsx)

- **Web2:** /firsatlar#tum-indirimler (src/app/firsatlar/AllDiscounts.tsx inside firsatlar/page.tsx:106)
- **Durum / efor:** partial / S
- **Hazır olanlar (kanıt):** Filter chips Tümü / İlk Yıkama / Müdavim / Fırsat Saati / Hizmet İndirimi, ranges Tüm İndirimler / %10-25 / %25-50 / %50+, and sorts En Yüksek İndirim / En Yüksek Puan / En Yakın are identical (campaignRules.ts:231-248 vs AllDiscounts.tsx:150-169). The Servis / Max İndirim / Kampanya stats, card badge 'İNDİRİM', 'N FIRSAT', 'Detaylar', empty state 'İndirim Bulunamadı' + 'Filtreleri Temizle', and the detail sheet with 'Kullanım Koşulları', 'Geçerli Hizmetler' and 'Randevu Al' are all present (web AllDiscounts.tsx:91-175; DiscountPanel.tsx:72-106). A card links to the service detail page (/servis-ara/:id ≈ mobile service-detail at 483-491). Handoff: WEB2_AGENT_HANDOFF.md:1031,1042,1156,1161-1162. Tests: scripts/campaign-rules.test.cjs, discounts.browser.cjs, discount-rights.test.cjs.
- **Uç noktalar:** Mostly. Both use /wash-home-campaigns/services-with-campaigns (web proxy: api/campaigns/wash-services/route.ts:10) and /service-user-wash-counts/my-loyalty-progress. Difference: mobile uses per-service /service-user-wash-counts/my-status/:id in the detail modal, web uses aggregated service-user-wash-counts/my-all-service-stats. Mobile also calls /services/:id?populate=* before navigating; web links straight to /servis-ara/:id, which loads its own data.
- **Duyarlı düzen:** Card grid: 2 columns on phone (like mobile), 3 on md, 4 on lg. Today Web2 already uses grid-cols-2 md:grid-cols-3 lg:grid-cols-4 (web AllDiscounts.tsx:150) inside a max-w-4xl page (firsatlar/page.tsx:69), so at 1366 px it is a 4-column grid in about 896 px. Widen to max-w-6xl for desktop.
- **Kalanlar:**
  - [x] Title differs. Mobile GlobalHeader shows 'İndirimli Yıkamalar' with subtitle 'Kampanyalı oto yıkamalar' (AllDiscounts.tsx:561-562). Web h2 is 'Tüm İndirimler' with the subtitle merged in (web AllDiscounts.tsx:86-87).
  - [x] Mobile is its own screen with a funnel button that opens a 'Sıralama' bottom sheet (AllDiscounts.tsx:563-574,604-650). Web uses a native <select> labelled 'Sıralama' (web AllDiscounts.tsx:119-137) inside a section of /firsatlar, with no standalone route.
  - [x] Refresh: mobile uses pull-to-refresh (onRefresh at 470-473). Web has an extra 'Yenile' / 'Tekrar dene' button (web:89). Acceptable equivalent.
  - [x] Rating sort: mobile sorts by b.rating (AllDiscounts.tsx:458-460). Web treats rawRating as 0 when reviewCount is 0 (campaignRules.ts:263). Small behaviour difference; check that the mobile `rating` field is already 0 when there are no reviews. — 2026-12-25: yapıldı (src/lib/campaignRules.ts:250; kartta puan değişmedi) — 2026-12-25 bilinçli fark: mobil puansız işletmeye kartta da 4,5 yazar (app/(screens)/AllDiscounts.tsx:337 parseFloat(item.rating) || 4.5, kart :747); web uydurma puan göstermez (ratingLabel → "Yeni", src/lib/discovery.ts:59-61), yalnız sıralama anahtarı aynıdır (campaignRules.ts:249-250)
  - [x] Detail-sheet eligibility: mobile fetches /service-user-wash-counts/my-status/:id per business when the sheet opens (AllDiscounts.tsx:858). Web builds ctx once from my-all-service-stats (useWashRewards.ts:35; firsatlar/page.tsx:34-37). The endpoint differs, and the result could differ if a per-service status is not in the aggregate.

### E06 — Assistant

- **Web2:** /asistan (src/app/asistan/page.tsx -> components/AssistantChat.tsx)
- **Durum / efor:** partial / S
- **Hazır olanlar (kanıt):** Same /assistant/chat bridge via /api/assistant. Login dialog texts match ('Giriş Yapmanız Gerekiyor', 'TamirHanem AI Asistan özelliğini...', Giriş Yap/İptal). AI consent dialog. Greeting text ASSISTANT_GREETING matches Assistant.tsx:185. 6 quick messages with the same text/message pairs (assistantRules.ts:15-22 vs Assistant.tsx:134-145). Max 4 media, HEIC/HEIF passed through, 1000-char limit, 300 ms quick-send timer, input locked while converting. Evidence: WEB2_AGENT_HANDOFF.md:105 (lead browser-checked the real customer, 'Cüzdanım' answered with the real balance), :206 (HEIC; video refused, and the upstream ignores video anyway), :1205 and :1238 (account switch clears state, conversion lock); WEB2_REVIEW_FOR_AGENT.md:34 (work/asistan/browser.cjs, scripts/assistant-rules.test.cjs).
- **Uç noktalar:** yes: POST /assistant/chat (Web2 through /api/assistant). Web2 also reads /api/auth/profile for the phone/consent check, which mobile takes from AuthContext.
- **Duyarlı düzen:** single-column (readable max width): max-w-2xl centered chat, messages max-w-[85%], scroll area max-h-[60vh]. Fine at 1366; optionally widen to max-w-3xl on lg.
- **Kalanlar:**
  - [x] Quick-message rule differs. Mobile (Assistant.tsx:134-145) always shows 6 chips and swaps texts by selectedType: non-wash gets 'Aktif kampanyalar' / 'Yakın servisler' / 'Favorilerim' with generic messages. Web2 quickMessages(washOpen) (assistantRules.ts:25-27) removes chips 3-5 when the wash flag is closed and has no generic variants.
  - [x] Quick-message presentation: mobile uses a popup panel 'Hızlı Mesajlar' with subtitle 'Aşağıdaki seçeneklerden birini seçebilirsiniz', a close button and an icon grid (Assistant.tsx:679-735), opened from the tab bar. Web2 shows inline pill chips under the chat (AssistantChat.tsx:298-301) with no title or icons.
  - [ ] Mobile picker shows a video tile ('Video' placeholder, Assistant.tsx:560-563, 623-625). Web2 refuses video/audio. Already documented as equivalent because the upstream ignores them; keep that as an accepted difference. — 2026-12-25 karar: B: ses/video seçimi üst taraf tarafından yok sayılıyor

### E07 — Campaigns (customer Fırsatlar) (app/(tabs)/Campaigns.tsx)

- **Web2:** /firsatlar (src/app/firsatlar/page.tsx, CampaignList.tsx, AllDiscounts.tsx, kampanya/[id])
- **Durum / efor:** partial / S
- **Hazır olanlar (kanıt):** The core list matches. Header 'Tamirhanem Fırsatları' / 'Kaçırılmayacak Kampanyalar' (Campaigns.tsx:470-471 = CampaignList.tsx:43-44). The 4 chips Tümü / Son Günler / En Yüksek İndirim / En Yeni (:365-368 = campaignRules.ts:101-106) sort the same way (:371-390 = campaignRules.ts:109-112). Both empty states, 'Aktif Kampanya Bulunmuyor' and 'Sonuç Bulunamadı' (:542-544), use CAMPAIGN_EMPTY. The card matches: % badge, campaign_category, 'Son Günler', title, description, end date (Campaigns.tsx:162-260 = CampaignList.tsx:68-83). Expired campaigns are filtered out and the car-wash category 3142 filter is applied (:434-451 = campaignRules.visibleCampaigns:97-99). A tap goes to the detail page (/firsatlar/kampanya/[id]). For a business owner the tab becomes 'Kazanç' (Campaigns.tsx:568-570 = MobileTabs.tsx:67-68 → /isletmem?bolum=kazanc). Tests: campaign-rules.test.cjs, general-campaigns.test.cjs / .browser.cjs; handoff:1149-1151.
- **Uç noktalar:** yes for the list. Mobile GET /campaigns?populate[campaign_image]&populate[service]...&populate[services]...&sort=createdAt:desc plus filters[service_type_filter][$eq]=type (Campaigns.tsx:408-411, serviceTypeFilter.ts:25-35). Web /api/campaigns?tip= calls the same path with the same filter (api/campaigns/route.ts:16-19). Web extras: service-discounts/active, service-user-wash-counts/my-loyalty-progress, /api/campaigns/wash-services.
- **Duyarlı düzen:** Phone: one column of cards. Tablet/desktop: grid-2 (sm:grid-cols-2) inside max-w-4xl; AllDiscounts uses grid-2/3/4. At 1366 px Web2 shows a 2-column campaign grid in a max-w-4xl column, which is acceptable.
- **Kalanlar:**
  - [x] Web stacks blocks that the mobile Fırsatlar tab does not have: Müdavim progress, gift wash, the sign-in card (page.tsx:73-101), AllDiscounts 'Tüm İndirimler' (page.tsx:105) and 'Genel indirimler' from service-discounts/active (page.tsx:106-122). Either move them to their mobile homes (home / all-discounts screens) or record them as accepted web extras.
  - [x] GuestBanner is missing (Campaigns.tsx:478).
  - [x] Chip icons are missing (grid / flame / pricetag / sparkles, :365-368). Web chips are text only.
  - [ ] Web adds a 'Yenile' button (CampaignList.tsx:46). Mobile uses pull-to-refresh (:552-553). This is acceptable, but note it. — 2026-12-25 karar: B: yenile düğmesi = çekerek yenileme (P14-16)
  - [ ] CreateCampaignButton in the header for service owners (Campaigns.tsx:316-345, 474) is not on /firsatlar. It is effectively unreachable on mobile too, because owners get OdemeTakibi. Confirm and drop it from the matrix. — 2026-12-25 karar: B: E01 taşınmaz (P14-17); sahip mobilde de bu bileşene ulaşmıyor
  - [x] Web's page h1 is 'Fırsatlar' (page.tsx:69) on top of the mobile header text. This duplicates the title.

### E08 — CarWashAppointment (booking wizard)

- **Web2:** /randevu
- **Durum / efor:** partial / L
- **Hazır olanlar (kanıt):** Large parts of the business rules are ported, with handoff evidence. Done: time grid with 30-minute steps, closing time, 60-minute lead and midnight handling (handoff 66, 766 citing CarWashAppointment.tsx 2204-2209/2312-2325/2433-2525); up to 3 alternative times; limit of 4 pending requests; wallet balance; happy hours; first wash and loyalty via service-user-wash-counts/my-status and platform-loyalty (randevu/page.tsx api calls); locked or free telafi rebook flow (handoff 140); campaign entry with steps Araç Seçimi/Hizmetler/Tarih/Saat/Onay (page.tsx:1723-1727, which matches mobile stepTitles 1508-1512 for the campaign/compact flow); card path through POST /payment/initialize-card (randevu-talebi/route.ts:297; handoff 811); vehicle and campaign rules (handoff 1137, 945). Tests: scripts/mobile-booking.test.cjs, booking-category.test.cjs/.browser.cjs, wash-gate-booking.test.cjs, discount-rights.test.cjs, telafi.test.cjs.
- **Uç noktalar:** Mostly. Shared: platform-loyalty/my-status, platform-loyalty/eligible-services, service-user-wash-counts/my-status/:id and my-all-service-stats, saat-kapatmalari/servis/:id, services/:id, wash-home-campaigns/grouped, the vehicles list, POST /appointments and /payment/initialize-card (through /api/randevu-talebi). Different: mobile GET /services/car-wash vs Web2 /api/services/search, and the mobile pending-appointments GET runs server-side inside randevu-talebi.
- **Duyarlı düzen:** Should be single-column wizard (max-w-3xl) with a sticky summary sidebar at lg (two columns: steps plus a price summary). Today at 1366px it is a section-container max-w-3xl column (page.tsx:1594, 1799) with no side summary.
- **Kalanlar:**
  - [x] Adımlar mobil sırasında: `src/lib/bookingSteps.ts` (3/4/5 adım; ara numara yok). Telefon/kod/üyelik adımları kaldırıldı (D9); misafire mobil metinli 'Giriş Gerekli' penceresi (`BookingControls.tsx`). Kanıt: `scripts/booking-steps.test.cjs`, `scripts/booking-steps.browser.cjs` (390/820/1366).
  - [x] Kilitli telafi (geç iptal) 3 adım: Araç Seçimi, Tarih/Saat, Onay. No-show ücretsiz hakkı mobil kaynakta kilitsiz sayıldığı için 4 adım (CarWashAppointment.tsx:1505-1511, 274).
  - [x] Sabit servis akışı: çok hizmetli kampanya ve no-show → 4 adım; tek hizmetli kampanya ve servis ayrıntısı bağlantısı → 3 adım. Ayrıntı bağlantısında adım sayısı hizmet listesi yüklenene kadar 5 görünür (kısa süreli fark; mobilde baştan sabit).
  - [x] Bilinçli fark: yıkama listesi web'de `/api/services/search` üzerinden aynı `/services/car-wash` ucunu okur (route `mobileList` dalı); yol mesafesi `/api/services/distance` ile gelir. Karttan randevuya aktarım `provider-list` ve `booking-steps` problarında sınanıyor.
  - [x] Fiyat seçenekleri radyo kart listesi: müdavim ilerleme/kilit nedeni, fırsat saati aralığı, hediye sayısı, 'İndirimsiz · Standart fiyat' (`BookingControls.tsx` PriceOptions). İstek gövdesi değişmedi. lg+ sağda yapışkan fiyat özeti.

### E09 — CarWashDiscounts

- **Web2:** /isletmem?bolum=ayarlar#indirimler
- **Durum / efor:** partial / M
- **Hazır olanlar (kanıt):** Same data and actions. The list comes from business-campaigns/:id, which the proxy maps to the mobile query wash-home-campaigns?filters[service][id][$eq]=:id&populate=* with an ownership check (api/mobil/route.ts:194-219). Toggle uses PATCH wash-home-campaigns/my-service/:id/toggle-active and delete uses DELETE wash-home-campaigns/my-service/:id (Settings.tsx:535-544; mobil allowlist lines 8-9). The status rule Pasif/Süresi Doldu/Aktif in businessRules.ts:25-28 matches mobile 211-215. Each card shows title, 'Açıklama yok' fallback, the %/TL value, 'Son gün' dd MMM, the thumbnail or first story image, and views/clicks/conversions, with Düzenle/Durdur|Başlat/Sil buttons (Settings.tsx:514-546). Non-car-wash businesses get ServiceDiscounts.tsx. Menu entry: profileMenu.ts:84. Tests: scripts/service-discounts.test.cjs, service-discounts.browser.cjs, discounts.browser.cjs. The handoff (WEB2_REVIEW 874) notes there is no full visual acceptance evidence.
- **Uç noktalar:** Yes. Both use GET wash-home-campaigns?filters[service][id][$eq]=:id&populate=* (Web2 through the business-campaigns/:id proxy), PATCH wash-home-campaigns/my-service/:id/toggle-active and DELETE wash-home-campaigns/my-service/:id.
- **Duyarlı düzen:** Should be grid-2 (md) / grid-3 (xl) campaign cards inside the business panel, with a create button in the header. Today it is a section inside the Settings column, which has max-w-3xl inside the max-w-6xl owner panel (isletmem/page.tsx:148, 195), with stacked cards in one column.
- **Kalanlar:**
  - [x] Mobile has a separate screen 'Servis İndirimlerim' / 'İndirimlerinizi yönetin' (CarWashDiscounts.tsx:380). Web2 has an unstyled <h2>Servis indirimleri</h2> section inside Settings (Settings.tsx:511).
  - [x] The empty state is missing: 'Henüz indirim yok', the subtitle and an 'İndirim Oluştur' button (394-400).
  - [x] The create flow is different. Mobile has a FAB that opens the separate CreateCarWashCampaign screen (200-203, 409). Web2 has an inline <select> of type plus a 'Yeni kampanya' button and an inline editor (Settings.tsx:549).
  - [x] Mobile shows the delete confirmation in its own modal ('İndirimi Sil', with the quoted title, İptal/Sil at 428-445). Web2 uses the browser's native confirm() (Settings.tsx:137-138, 540).
  - [x] The result modals ('Durduruldu' warning, 'Aktif Edildi' success, 'Başarılı', 'Hata' with a 'Tamam' button) are replaced by a plain status line with shortened copy (Settings.tsx:537, 542). Mobile copy: 'İndirim başarıyla aktifleştirildi. Müşterileriniz artık bu indirimi görebilir.'
  - [x] Card visuals: there is no type chip with icon and colour (CAMPAIGN_TYPE_INFO subtitle), no gradient discount pill ('%X İNDİRİM' / 'TL İNDİRİM') and no stat icons. The buttons have no classes (Settings.tsx:534-544). The legacy type 'discount' is labelled 'Eski indirim' on Web2, while mobile uses the typeInfo subtitle.
  - [x] There is no pull-to-refresh equivalent and no refresh on focus (mobile uses useFocusEffect at 109-118).

### E10 — CarWashHome (customer) (app/(tabs)/CarWashHome.tsx)

- **Web2:** /oto-yikama
- **Durum / efor:** partial / M
- **Hazır olanlar (kanıt):** Web2 src/app/oto-yikama/page.tsx:257-293 follows the mobile sections order (CarWashHome.tsx:2612-2626): LiveAppointment, WeatherCard (signed-in users only, as on mobile), RegionAlert (mobile BolgeHaberKarti), FlashStories (stories, with a viewer and 'Randevu Al', FlashStories.tsx:111-280), Categories, DiscountedWashes, ServiceRow 'En Beğenilenler', ServiceRow 'En Yakın Servisler', Favorites, ReferralCard (with the mobile modal: code, stats, share, 'Nasıl Çalışır?', HomeCards.tsx:481-610), Reviews, Tips, LoyaltyBubble with the 'Hediye Yıkama' modal (HomeCards.tsx:400-470, mobile :3253-3440), GuestBanner, ConnectionError with retry (mobile :597-631). Business accounts are redirected to /isletmem (page.tsx:52-55). Handoff line 106 (Worker Home H6-H12, H20-H25, checked in the browser with live data) and scripts home-rules.test.cjs, wash-entry.test.cjs, wash-entry.browser.cjs and wash-gate-booking.test.cjs.
- **Uç noktalar:** partial. The sections use /api/home (src/lib/homeRules.ts), with the same Strapi services, campaigns, rounds, favourites, reviews and tips sources. Web has no request for the mobile hero slider data (/home-page-sliders) or for the EV chargers on the home screen (web has /api/ev-chargers only on /sarj-istasyonlari).
- **Duyarlı düzen:** Phone: a single-column feed with horizontally scrolling card rows (ResponsiveRow mobileItemClassName). Tablet/desktop: a grid (ResponsiveRow md:grid-cols-2 lg:grid-cols-4) inside section-container. At 1366px Web2 already shows a wide grid layout, not a narrow column. That part is good.
- **Kalanlar:**
  - [x] The hero slider (UltraModernFullScreenSlider, mobile 'hero' section CarWashHome.tsx:2639-2640, sponsor slider) is missing. Web has its own hero and search block instead (page.tsx:204-255). Handoff :106 says 'Not ported: sponsor slider'.
  - [x] The EV charging section on the home screen is missing (EVChargingSection, mobile :2710-2715). Web has a separate /sarj-istasyonlari page, but nothing on /oto-yikama. Handoff :106 says 'EV section on home' was not ported.
  - [x] Section order differs. Mobile: live → weather → hero → stories(+region) → categories → discounted → topRated → nearby → favorites → evCharging → referral → reviews → tips. Web also shows HomeTutorial before LiveAppointment and puts RegionAlert as a separate block (page.tsx:267-271). Check whether HomeTutorial exists on mobile. — 2026-12-25 karar: C: ürün rehberi birebirliği doğrulanamadı — 2026-12-25: yapıldı (src/app/(panel)/oto-yikama/HomeTutorial.tsx:9-19,79: adımlar ve metinler mobil components/tutorial/HomeTutorial.tsx:121-195 ile aynı; nokta ve asistan metni düzeltildi, scripts/step3-visual.test.cjs:86)
  - [x] Web adds blocks after the mobile content that mobile does not have: steps ('Konum Seçin…'), benefits ('Profesyonel Ekipman…') and popular cities (page.tsx:25-37 and :295-360). These are web-only SEO marketing blocks. Decide whether to hide them in the signed-in panel.
  - [x] Mobile has notification and favourite modals in the header (CarWashHome.tsx:3218-3235). Web only has FavoritesTrigger (page.tsx:214). Notifications go through the global header. Check this.
  - [x] Check that the eligibility-aware 'Randevu Al' rules of the CAMPAIGN INFO MODAL (mobile :2949-3215: type badge, value, conditions, applicable services, expiry date) and DiscountDetailOverlay (:2941) are 1:1 in the DiscountedWashes details. I only verified this partially.

### E11 — CarWashMyAppointments / MyAppointment

- **Web2:** /profilim/randevular
- **Durum / efor:** partial / L
- **Hazır olanlar (kanıt):** Every mobile appointment action endpoint is proxied and used in AppointmentList.tsx: accept, reject, matchDate, send-reminder, vehicle-received, vehicle-delivered, update-progress, service-cancel, request-new-date, report-issue, report-delay, no-show, customer-no-show, customer-report-progress, confirm-completion, confirm-attendance, cancel, archive, hide-history, ratings, customer-reviews (RatingDialog.tsx), servis-islem-gecikmeleri. The allowlist is api/mobil/route.ts:6. The owner filters are the mobile list in the same order: panelRules.ts:209 matches CarWashMyAppointments.tsx:470-480. MyAppointment is only a redirect on mobile (MyAppointment.tsx:14), and Web2 handles the ?appointmentId deep link (WEB2_AGENT_HANDOFF: CarWashAppointment 328-346 vs AppointmentList 279-298). Also already in place: commission_amount net price, the automatic 30-minute delay report, the pastnote 'Not Ekle', CustomerTrust and the review batches (handoff lines 47, 51, 84, 616). Tests: scripts/appointment-rules.test.cjs, noshow-visibility.test.cjs, telafi.test.cjs, damage-report.browser.cjs.
- **Uç noktalar:** Yes for the actions. Every mobile appointments/:id/<action> call is in the api/mobil POST allowlist and used by AppointmentList. The list is read through /api/user/appointments, an aggregating proxy, instead of the direct Strapi GET /appointments used on mobile.
- **Duyarlı düzen:** Should be list+detail on desktop (list column plus a detail pane), or a grid-2 of cards from md upward; phone stays a single list. Today it uses AccountPage max-w-3xl (AccountPage.tsx:30): one centred 768px column at 1366px with full-width cards.
- **Kalanlar:**
  - [x] The tab and filter structure is different. Mobile customer view has one row of chips: Tümü, Yaklaşan, Onaylı, Red/İptal, Geçmiş (CarWashMyAppointments.tsx:397-403). Web2 has a top tab bar Aktif / Geçmiş / Tümü / (Teklifler) plus chips Yaklaşan / Onaylı / Red/İptal / Tamamlanan (AppointmentList.tsx:1456; panelRules.ts:210). Web2 adds 'Aktif' and 'Tamamlanan', which do not exist on mobile, and Geçmiş is a tab instead of a chip.
  - [x] Owner view: mobile has 'Tümü' as the first chip with the 8 status chips after it. Web2 puts Tümü in the top tab bar and adds an extra 'Aktif' tab (AppointmentList.tsx:1456-1471).
  - [x] The Geçmiş sub-filters (Tümü/Tamamlanan/Puan bekleyen/İptal, grouped by month, AppointmentList.tsx:767-779) are merged in from mobile PastAppointments. On mobile the CarWashMyAppointments 'past' chip is a flat list.
  - [x] The buttons use plain classes: action buttons are rendered through a generic button() helper (e.g. AppointmentList.tsx:1359). Mobile action-button styling, icons and result modals (showResultModal, e.g. 'Arşivlendi' at CarWashMyAppointments.tsx:431) are not reproduced one-to-one. I did not verify this element by element across all 8411 mobile lines. — 2026-12-25: yapıldı (src/lib/appointmentResult.ts:35, src/app/(panel)/profilim/randevular/AppointmentList.tsx:691,933,1148; yalnız sonuç penceresi, düğme stili ve ikonlar kapsam dışı)
  - [ ] The handoff records no real side-by-side browser comparison ('Real browser comparison pending', WEB2_AGENT_HANDOFF.md:51). — 2026-12-25 karar: Ş: mobil uygulamayla yan yana karşılaştırma kaydı yok

### E12 — CarWashServiceList

- **Web2:** /servis-ara?tip=car_wash&hizmet=<key>
- **Durum / efor:** partial / M
- **Hazır olanlar (kanıt):** Data and rules carried over: logged-in wash list uses Strapi /services/car-wash (api/services/search/route.ts:312, optional vehicleType); sort options rating/distance/discount (servis-ara/page.tsx:1051-1064); hizmet key filter offersWashKey (page.tsx:711-723); road distance (/distance-matrix via api/services/distance); favorites; 'Tekrar Dene' error state (page.tsx:1133). Evidence: WEB2_AGENT_HANDOFF.md:1125-1131 (CarWashServiceList.tsx 260-435 and 470-620 compared; scripts/road-distance.test.cjs and scripts/search.browser.cjs; Chrome 390/1366 twice; Node 578/578; build 127/127).
- **Uç noktalar:** mostly: /services/car-wash matches. Mobile /service-discounts (car_wash, active) is not seen in Web2 servis-ara; to be verified. Web2 adds /distance-matrix through its own route, which mobile also uses via nearby helpers.
- **Duyarlı düzen:** grid-N: Web2 already uses grid-cols-1 sm:2 lg:3 xl:4 cards with a grid/list toggle (page.tsx:1193). At 1366 that is 3 columns under a large hero/search form. When opened in wash-link mode, the hero should collapse to the mobile-style compact header.
- **Kalanlar:**
  - [x] Header: mobile title comes from the params (title/categoryName/sort): 'Oto Yıkama Servisleri', 'En Beğenilenler', 'En Yakın Servisler', or the service name such as 'Dış Yıkama', plus a count subtitle (CarWashServiceList.tsx:100, 672-673). Web2 shows the generic search hero (h1 at page.tsx:801) and a large 7-column search form (page.tsx:814-817) above the list.
  - [x] Sort control: mobile has a 'Sırala:' chip row (Puan | Yakınlık | İndirim), with İndirim as a toggle that shows the discounted count (CarWashServiceList.tsx:390-435, 650, 724). Web2 uses a <select> labelled 'Puana Göre/Yakınlık/İndirim' (page.tsx:1051-1064).
  - [x] Empty discount state: mobile shows 'İndirimli Servis Bulunamadı' / 'Yakınınızda oto yıkama servisi henüz bulunmamaktadır.' plus a 'Tüm Servisleri Göster' button that clears the discount toggle (CarWashServiceList.tsx:632-644). Web2 has no such button or text.
  - [x] Discount source: mobile loads active /service-discounts?filters[service_type]=car_wash (CarWashServiceList.tsx:188) to set hasDiscount. Not verified that Web2's discount filter uses the same collection; check api/services/search.
  - [x] The favorite toast 'Favorilere eklendi!' / 'Favori güncellenemedi' was not seen in servis-ara/page.tsx. It may live in useServiceFavorites; verify.

### E13 — CompleteGoogleProfile (app/(auth)/CompleteGoogleProfile.tsx)

- **Web2:** LoginModal social step -> src/components/shared/SocialRegistration.tsx + POST /api/auth/social (NOT /api/auth/create-profile)
- **Durum / efor:** partial / S
- **Hazır olanlar (kanıt):** Flow matches mobile: first social login isNewUser -> 'Profili Tamamla' form (SocialRegistration.tsx: title/subtitle per provider, 'Hesap bilgilerinizi tamamlayın', Kullanıcı Adı min 5 + Telefon 5XX, live availability 500 ms like mobile useUsernameAvailability/usePhoneAvailability CompleteGoogleProfile.tsx:197-204, 4 consents terms+kvkk required / explicit+marketing optional = mobile :142-147, canContinue rule = :200-204, OTP send /otp/send then 6-digit OTP step = :221-333, agreements payload {service:terms&&kvkk,explicit,marketing} = :348-383). Proxy src/app/api/auth/social/route.ts:20-25 posts to the same Strapi endpoints as mobile hooks (google-auth/register useGoogleAuth.ts:169, facebook-auth/register useFacebookAuth.ts:163, apple-auth/register with kayitBileti). After success LoginModal.tsx:316-323 shows welcome step with 'Aracımı Ekle' -> /profilim/araclar?ekle=1 (mobile router.replace AddVehiclePostRegister :417). Tests: scripts/social-registration.browser.cjs (3 providers x 390/1366, stale-session guard), scripts/apple-social.test.cjs, social-error.test.cjs, apple-login.browser.cjs. Note: /api/auth/create-profile is an unrelated booking lead auto-register (called from randevu/page.tsx:1522) and is NOT part of this screen.
- **Uç noktalar:** yes — POST {provider}-auth/login, {provider}-auth/register, otp/send, auth availability checks identical; Web2 adds own proxy /api/auth/social and /api/auth/availability. /api/auth/create-profile (users-customers POST with server token) is NOT a mobile endpoint and not used by this flow.
- **Duyarlı düzen:** modal: phone = full-width sheet; tablet/desktop = centered dialog max-w-md is appropriate (auth form). Web2 today at 1366: centered max-w-md modal (LoginModal.tsx:547) — OK.
- **Kalanlar:**
  - [x] Identity card missing: mobile shows provider avatar (picture), fullName ('Google/Facebook/Apple Kullanıcısı' fallback) and email above the form (CompleteGoogleProfile.tsx ~464-466); Web2 proxy drops googleProfile/facebookProfile from the isNewUser reply (api/auth/social/route.ts:33-39) so SocialRegistration cannot render it
  - [x] Phone field lacks the '+90' prefix box and 5XX XXX XX XX live formatting (mobile :524-530 formatPhoneNumber); web input is raw digits
  - [ ] Consent texts open web pages in a new tab (/kullanim-sartlari, /kvkk, /acik-riza, /etk) instead of mobile in-screen policy sheet (openPolicySheet :180-191) — acceptable web adaptation but differs — 2026-12-25 karar: B: onay metinleri gerçek yasal sayfalara açılıyor (web uyarlama)
  - [ ] Mobile 'Kayıt Başarılı! Hesabınız oluşturuldu, yönlendiriliyorsunuz...' feedback modal (:390-395) replaced by welcome step text — 2026-12-25 karar: Ş: hoş geldin adımı 1,5 s Kayıt Başarılı yerine; §7 kararı yok
  - [ ] Rendered inside a max-w-md modal, not a full screen route; no live real Google/Facebook/Apple OAuth verified (handoff: only mocked SDKs) — 2026-12-25 karar: Ş: ayrı rota yok (telefonda tam ekran); gerçek OAuth canlıda doğrulanmadı

### E14 — CreateCarWashCampaign

- **Web2:** inline 'Yeni kampanya' / 'Kampanya düzenle' section in /isletmem?bolum=ayarlar (Settings.tsx:250-282, 518-549)
- **Durum / efor:** partial / M
- **Hazır olanlar (kanıt):** The matrix says 'missing', but the form exists. Settings.tsx:250-282 creates and edits campaigns against /wash-home-campaigns/my-service[/:id] (Settings.tsx:113), the same endpoint as mobile. CAMPAIGN_TYPES first_wash/loyalty/happy_hours/vip_package with labels İlk Yıkama/Müdavim/Fırsat Saati/Genel İndirim (businessRules.ts:1-6, same as mobile). Title upper-case, max 35; description max 80; terms; percentage/fixed; dates; services max 3 (vip all); loyalty 'Kaçıncı yıkamada indirim?'; happy-hours days and times (HH:mm:ss.SSS); story: 10 WebP backgrounds, overlay #5A5A5A/#FFFFFF and font white/dark (same payload as mobile 798-800), custom upload (5 MB), 9:16 preview, price summary. validateCampaign (businessRules.ts:85-107) mirrors mobile messages, including the rule that a fixed discount must be below the total. Evidence: WEB2_AGENT_HANDOFF.md:15 and :780 (local-day date handling vs mobile 533-562, 772-820; no image upload before confirmation).
- **Uç noktalar:** yes: GET/POST /wash-home-campaigns/my-service, PUT /wash-home-campaigns/my-service/:id, /upload for the custom story image (Web2 via /api/mobil?path=story-upload); payload keys match, including story_overlay_color #5A5A5A/#FFFFFF
- **Duyarlı düzen:** Web2 today: a single-column <section> form at the full width of the max-w-6xl panel; story background grid-cols-5, preview max-w-[240px]. Target: list+detail or a 2-column editor at lg (form left, sticky 9:16 story preview and price summary right); single column at phone width.
- **Kalanlar:**
  - [x] Type info modal missing: on first selection of each type mobile shows a modal with a gradient icon, CAMPAIGN_TYPE_INFO subtitle and description, a 'Bir daha hatırlatma' checkbox and 'Anladım', persisted as dismissedCampaignTypeInfos (CreateCarWashCampaign.tsx:500-509, 1380-1425).
  - [x] 'İndirim Hazırlığı' progress card (done/total plus a bar, 889-895) missing.
  - [x] Notice missing when online payment is off: 'Online ödeme kapalıyken indirimler randevu fiyatını bilgilendirme amaçlı gösterir; tahsilat serviste yapılır.' (879-884).
  - [x] Type picker: mobile uses a 2x2 gradient card grid 'İndirim Türü'. Web2 uses a <select> and a separate type select plus 'Yeni kampanya' button (Settings.tsx:278-280, 549).
  - [x] Section structure and labels: mobile sections are 'Temel Bilgiler' ('İndirim Başlığı *', hint "Story'de görünecek ana başlık (büyük harf)"), 'Geçerli Hizmetler' (chips), 'İndirim Ayarları' (Yüzde/Sabit Tutar segmented control, live 'Seçilen hizmetlerin toplam fiyatı:' and 'İndirimli fiyat:'), 'Müdavim Ayarları', 'Fırsat Saati Ayarları' (day chips Pzt..Paz, Başlangıç/Bitiş), 'Tarih Aralığı' (BAŞLANGIÇ/BİTİŞ, 'Tarihi Seç'), 'Story Görünümü *' (Otomatik 'Arka plan ve stil seç' / Yükle 'Kendi görselini ekle' / Temizle) and 'Şartlar ve Koşullar'. Web2 is a flat form with unlabeled discount select/value inputs and checkbox lists. Its story editor is inline rather than the DiscountImageGenerator modal.
  - [x] Navigation: mobile opens it as its own screen (params.campaignId for edit). Web2 shows it above the list in the same section with no route or deep link. Consider a ?kampanya=<id|yeni> param.

### E15 — EditCarWashPricing (app/(user)/EditCarWashPricing.tsx)

- **Web2:** /isletmem?bolum=ayarlar#fiyatlar (src/app/isletmem/Settings.tsx:436-495)
- **Durum / efor:** partial / M
- **Hazır olanlar (kanıt):** Business rules and the endpoint match. GET and PUT /services/:id with {data:{car_wash_pricing}} (mobile :185, 406-417 = Settings.tsx:112, 228). 'Tümüne uygula' copies the otomobil price to all 4 types after a confirm (:365-397 = pricingForAll and the confirm text at :227). Removing a service asks with the same sentence, '…Bu hizmet için girilen tüm fiyatlar silinecek.' (:251 = :226). price > 0 sets active (:323), and the save status shows 'Kaydediliyor…'. Evidence: WEB2_REVIEW_FOR_AGENT.md:598 (single-row save, drafts cleared only for the affected service, edits kept on error or cancel) and :158 (PanelSetup links to #fiyatlar).
- **Uç noktalar:** yes. GET and PUT /services/:id with the car_wash_pricing payload.
- **Duyarlı düzen:** Phone: one column of service cards, each with a 2x2 vehicle grid. Tablet/desktop: grid-2 of service cards with a 4-across vehicle row. At 1366 px Web2 shows a <details> section with a 3-column row grid (name / price / min) in the owner panel (max-w-6xl container, Settings column max-w-3xl at isletmem/page.tsx:195).
- **Kalanlar:**
  - [x] Layout paradigm differs. Mobile shows a card per wash service with a checkbox (select/deselect), an icon, the subtitle 'N araç tipinde fiyat girildi' / 'Fiyat girilmemiş' / 'Hizmeti eklemek için tıklayın', and an expand chevron (:479-531). Web shows one vehicle-type <select> above a flat table of every service (Settings.tsx:440-487).
  - [x] Mobile has a 2x2 vehicle-type grid per service with emoji icon, label, price and duration ('N dk'), or 'Fiyat Ekle' (:546-586). This is missing on web.
  - [x] Edit modal (Fiyat, Süre 'dk', İptal / Kaydet, :688-740) is replaced by inline inputs. Validation toasts 'Fiyat negatif olamaz' and 'Süre 1 dk veya daha fazla olmalı' (:305-311) rely on min attributes only. Check the error text.
  - [x] Auto-save: mobile saves right after each modal save and debounces 800 ms on removal (:400-457, header Kaydet :434). Web needs an explicit 'Fiyatı kaydet' or the form Kaydet.
  - [x] Header 'Hizmetler ve Fiyatlar' with the subtitle '<n> hizmet seçili' (:606-607). Web has the summary title only.
  - [x] Confirm modal 'Tümüne Uygula' with Vazgeç / Uygula (:766-788). Web uses a generic confirm question.
  - [x] 'Önce otomobil fiyatını girin' guard (:368-370): web only shows the button when otomobil has a price or draft. Verify the message.
  - [x] Web 'Sil' versus mobile unticking the checkbox ('Kaldır').

### E16 — EditProfile

- **Web2:** /profilim/duzenle
- **Durum / efor:** partial / M
- **Hazır olanlar (kanıt):** Web2 src/app/profilim/duzenle/page.tsx (958 lines): 'Kişisel Bilgiler' with username, name, surname, phone, e-mail, date of birth, address and gender (default 'Kadın', GENDERS from profileRules); avatar upload/remove through /api/user/avatar (Strapi /upload + /users/:id); phone change OTP 'Yeni Numaranızı Doğrulayın' / 'Doğrula ve Kaydet' / 'Kodu tekrar gönder' through /api/profile/verify (Strapi /otp/*); session race guards. Evidence: WEB2_AGENT_HANDOFF.md:1015 (work/profile-race-tests/save-race.cjs proved stale PUT; fixed with AbortController and JWT identity check), :1026 (Chrome recheck), :104 (worker profile batch), :262 (390/1366 screenshots).
- **Uç noktalar:** mostly: Web2 proxies use /users/me, /users/:id, /otp/*, /upload (api/auth/profile, api/profile/verify, api/user/avatar). /users/delete-account is not called from this route (it is in gizlilik). /auth/change-password is a web addition.
- **Duyarlı düzen:** single-column (readable max width) with a 2-column field grid: max-w-3xl, lg:grid-cols-2 fields, lg:pl-16 for the side rail. Fine at 1366.
- **Kalanlar:**
  - [x] Address map picker missing: mobile has 'Haritadan Seç' -> 'Konum Seç' modal with 'Harita yükleniyor...' and 'Konumu Onayla' (EditProfile.tsx address block and map modal). Web2 has only a textarea (duzenle/page.tsx:720-721).
  - [x] Account deletion is not on this screen: mobile shows 'Hesabımı kalıcı olarak sil' -> 'Hesabınızı Silmek İstediğinize Emin Misiniz?' -> 'Hesabımı Sil' (POST /users/delete-account) inside EditProfile. Web2 moved it to /profilim/gizlilik. Add a link or button at the bottom of /profilim/duzenle so the screen matches.
  - [ ] Web2 adds a 'Şifre Değiştir' section (page.tsx:744-750, /api/auth/change-password) that does not exist in mobile EditProfile. Decide whether to keep it (web extra) or move it to match mobile's menu. — 2026-12-25 karar: B: E16-03: tut, en altta kapalı bölüm
  - [x] Avatar hint differs: mobile 'Profil Fotoğrafı' heading and 'En iyi sonuç için 1:1 oranında fotoğraf seçin'. Web2 shows 'Fotoğraf Yükle/Fotoğrafı Değiştir' with no 1:1 hint.
  - [ ] Date of birth: mobile has a 'Doğum Tarihi Seçin' modal with Gün/Ay(Turkish month names)/Yıl and Vazgeç/Seç. Web2 uses a native <input type=date> (page.tsx:709). Acceptable on web; note it. — 2026-12-25 karar: B: doğum tarihi yerel tarih girişi (web uyarlama)
  - [x] Success dialog: mobile 'Başarılı!' / 'Profil bilgileriniz başarıyla güncellendi.' / 'Harika!'. Check that the Web2 toast text matches.
  - [x] Phone change with password identity: mobile sends current_password in the PUT when kimlik.mod==='password' (EditProfile.tsx:560, 648-650). Not verified in the Web2 profile route.

### E17 — EditServiceAmenities (app/(user)/EditServiceAmenities.tsx)

- **Web2:** /isletmem?bolum=ayarlar#imkanlar (src/app/isletmem/Settings.tsx:17-29, 496-504)
- **Durum / efor:** partial / S
- **Hazır olanlar (kanıt):** The same Strapi boolean fields are read from services/:id and written with PUT services/:id: has_waiting_room, has_tea_coffee, has_wifi, has_tv, has_ac, has_toilet, has_parking, accepts_online_payment, accepts_credit_card, has_valet_service, accepts_walk_in (Settings.tsx:17-29). The section title is 'Servis İmkanları' (Settings.tsx:498). is_open_24_7 is editable, but under Çalışma Saatleri (Settings.tsx:72).
- **Uç noktalar:** Yes. GET /services/:id and PUT /services/:id {data:{…booleans}} on both sides (mobile 250 and 302; web Settings.tsx:112 and 137 through api/mobil, PUT allowlist services/:id). Web sends 11 keys and mobile sends 12 (is_open_24_7 goes through the hours form).
- **Duyarlı düzen:** Phone: single column of grouped toggle rows. Tablet/desktop: grid-3, one column per category group. Today at 1366px it is a flat list inside the max-w-3xl settings column (page.tsx:195).
- **Kalanlar:**
  - [x] is_open_24_7 '7/24 Açık' belongs in the amenity list under 'Hizmet Özellikleri' in mobile (157-158). Web moved it to WorkingHours (Settings.tsx:72), so the count is 11 instead of 12.
  - [x] Category grouping with headers and icons, 'Konfor & Olanaklar' / 'Ödeme Seçenekleri' / 'Hizmet Özellikleri' (mobile 164-168, 506-510), is missing. Web shows a flat checkbox list.
  - [x] Labels differ from mobile (76-158): 'Çay / Kahve İkramı' vs 'Çay ve kahve', 'Ücretsiz WiFi' vs 'Wi-Fi', 'Online Ödeme' vs 'Online ödeme', 'Kredi Kartı' vs 'Kredi kartı', 'Vale / Gel-Al Hizmeti' vs 'Vale', 'Randevusuz Müşteri' vs 'Randevusuz kabul', 'Bekleme Salonu' vs 'Bekleme salonu'. The per-amenity descriptions and icons are also missing.
  - [x] The subtitle counter 'N / 12 aktif' (mobile 516) is missing.
  - [x] Quick actions 'Tümünü Aç' / 'Tümünü Kapat' with a confirmation modal (mobile 530-548, 610-640) are missing.
  - [x] The info card 'Müşterilerinize sunduğunuz imkanları işaretleyin. Aktif imkanlar servis detay sayfanızda görünecektir.' (mobile 551-555) is missing.
  - [x] Save model: mobile auto-saves each toggle (debounced) with a 'Kaydediliyor… / Kaydedildi / Kaydetme hatası' toast (mobile 298-335). Web uses a submit form with a confirm dialog 'Değişiklikleri kaydetmek istiyor musunuz?' (Settings.tsx:137).
  - [x] Mobile is a separate screen with a back button and pull-to-refresh. Web embeds it as a section in the long İşletmem settings page.

### E18 — EditServiceProfile

- **Web2:** /isletmem?bolum=ayarlar#bilgiler (src/app/isletmem/Settings.tsx)
- **Durum / efor:** partial / M
- **Hazır olanlar (kanıt):** Settings.tsx:283-365 'Servis Bilgileri' form: name, address, latitude/longitude, 'Konumumu kullan' (geolocation), phone with hint '532 123 45 67', car_wash categories (/api/categories filtered to category_type car_wash, like mobile /categories?filters[category_type]=car_wash), 'Randevu kabul ediyorum' = available toggle with a confirm, geocode before save (/api/geocode). Cover photo upload/remove (ProfilePicture via /upload then PUT services/:id, 367-395). 'Hizmetler ve Fiyatlar' (438+) and 'Servis İmkanları' (498+) sections inline. Evidence: WEB2_AGENT_HANDOFF.md:128 (P24 geocoding matches mobile geocode-before-'Konum gerekli', live GET /api/geocode), :15 and the panel regression logs.
- **Uç noktalar:** yes: /users/me?populate=service (session service), /services/:id PUT (name, location, phone, latitude, longitude, available, categories, ProfilePicture), /upload, /categories car_wash. Web2 adds /api/geocode (Nominatim), a web-only helper.
- **Duyarlı düzen:** single-column stacked <details> accordions inside the panel's max-w-6xl container (isletmem/page.tsx:148); fields are full-width. At 1366 the forms stretch very wide. Target: a 2-column layout (lg:grid-cols-2, info form left and photo/map right) or a readable max-w-3xl per section.
- **Kalanlar:**
  - [x] Structure differs: mobile is a 'Profil Sayfası' card list with tap-to-edit modals: 'Servis Adını Düzenle', 'Telefon Numarasını Düzenle' (with the hint 'Türkiye telefon numarası formatında giriniz (532 123 45 67)'), 'Adres Düzenle'. Each has İptal/Kaydet (EditServiceProfile.tsx:202, 674 and the modals). Web2 is a single flat <details> form.
  - [x] Map picker missing: mobile 'Adres Düzenle' has 'Haritadan Seç' and 'Mevcut Konum', plus a 'Konum Seç' map with the hint 'Haritaya dokunarak konum seçin'. Web2 exposes raw Enlem/Boylam number inputs (Settings.tsx:295-299). Replace them with a Leaflet map picker (Leaflet is already a dependency via ServiceMap).
  - [x] Category picker: mobile 'Hizmetleri Seç' modal with chips, 'Tamam' and 'Kaldır'. Web2 uses inline checkboxes under 'Hizmet kategorileri'.
  - [x] 'Müsaitlik' row: mobile uses a labelled switch row (EditServiceProfile.tsx:871). Web2 uses the checkbox 'Randevu kabul ediyorum'. The label text differs.
  - [x] 'Hizmetler ve Fiyatlar' / 'Sunduğunuz hizmetleri seçin ve fiyatlandırın' and 'Servis İmkanları' / 'WiFi, otopark, çay/kahve ve diğer özellikler' are nav rows to EditCarWashPricing / EditServiceAmenities on mobile (891, 915). Web2 inlines them as sections. Keep the subtitles and row order to match.
  - [x] Profile photo hint: mobile 'Profil fotoğrafınızı güncellemek için kamera simgesine dokunun' with a camera icon on the avatar. Web2 shows 'Kapak fotoğrafı' as a 4:3 image grid.
  - [ ] Mobile save payload also sends price and rating (unchanged values). Confirm that profilePayload preserves them or that they are intentionally omitted. — 2026-12-25 karar: B: price/rating gönderilmiyor (businessRules karar yorumu)

### E19 — EditWorkingHours (app/(user)/EditWorkingHours.tsx)

- **Web2:** /isletmem?bolum=ayarlar#saatler (WorkingHours in src/app/isletmem/Settings.tsx:46-95, rendered at 506-509)
- **Durum / efor:** partial / S
- **Hazır olanlar (kanıt):** Same data model and rules: is_open_24_7 toggle; per day open, close and closed for Pazartesi to Pazar; 'Pazartesi saatlerini tüm günlere uygula'; validation messages 'En az bir gün açık olmalı — aksi halde hiç randevu alamazsınız.', '{gün} için saat biçimi geçersiz.', '{gün}: açılış ve kapanış aynı olamaz.'; payload {open:'HH:MM:00.000', close, closed} and nulls for closed days; 09:00–18:00 default; PUT services/:id with {data} (EditWorkingHours.tsx:69,145-195 vs businessRules.ts:160-169 and Settings.tsx:46-66,137-145). Handoff: WEB2_AGENT_HANDOFF.md:961-963 (apply-to-all, hiding fields for closed days and 7/24, inline error), 350-352 (setup pass, 7/24 save verified at 390 and 1366). Tests: scripts/business-settings.test.cjs.
- **Uç noktalar:** yes. GET services/:id (mobile adds ?populate[working_hours][populate]=*; web api('services/'+id) through the proxy, populate not verified) and PUT services/:id {data:{is_open_24_7, working_hours}}.
- **Duyarlı düzen:** Phone: single-column form like mobile. Tablet and desktop: the working-hours card in a max-w-2xl column, or a 2-column layout with the settings section nav on the left and the form on the right; day rows as one line each (day | switch | open – close). Today at 1366 px Web2 stacks every Settings section full width inside max-w-6xl (page.tsx:146), with each <details> panel about 1150 px wide and plain unstyled checkboxes. Too wide and visually bare.
- **Kalanlar:**
  - [x] Not a standalone screen. It is a collapsed <details> accordion inside the long Settings page (Settings.tsx:506-509). Mobile is a dedicated screen with the GlobalHeader 'Çalışma Saatleri' and subtitle 'Randevu alınabilecek saatler' (EditWorkingHours.tsx:218). The subtitle is missing.
  - [x] Missing warning box when hours were never set: 'Çalışma saatleriniz tanımlı değil. Tanımlanana kadar bu servise randevu alınamaz.' (EditWorkingHours.tsx:221-229). Web shows the same warning only on the Panel dashboard (panelRules.ts:325-330, PanelDashboard.tsx:66), not in the hours form.
  - [x] 7/24 row: mobile has a Switch with the title '7/24 Açık' and subtitle 'Her gün, tüm saatlerde randevu alınabilir' (EditWorkingHours.tsx:232-245). Web has a bare checkbox '7/24 açık' with no subtitle (Settings.tsx:75).
  - [x] Day row: mobile uses a Switch whose ON state means open (value=!closed), shows a 'Kapalı' label when closed, and puts open – close inline (EditWorkingHours.tsx:254-300). Web uses a checkbox whose meaning is inverted ('Kapalı' checked = closed) and two time inputs in a 2-column grid below (Settings.tsx:79-87).
  - [x] Web-only hint 'En az bir gün açık olmalı. Gece yarısını aşan saatler desteklenir (örn. 22:00 – 01:00).' (Settings.tsx:77). Not on mobile.
  - [x] Save flow differs. Web asks with a native browser confirm() 'Değişiklikleri kaydetmek istiyor musunuz?' before saving (Settings.tsx:138-139) and shows a generic 'Kaydedildi' status. Mobile saves directly, then shows AppAlert 'Kaydedildi – Çalışma saatleriniz güncellendi.' with 'Tamam' → back (EditWorkingHours.tsx:196-200). Errors: mobile alert 'Eksik Bilgi' on press; web disables Kaydet and shows an inline alert (handoff documents this as intended).
  - [x] Load-failure message 'Çalışma saatleri yüklenemedi.' (EditWorkingHours.tsx:133) has no dedicated equivalent in the web hours form.

### E20 — LegalPolicies

- **Web2:** /profilim#yasal
- **Durum / efor:** partial / S
- **Hazır olanlar (kanıt):** The content blocks are the same: 'Yasal Dokümanlar Merkezi' info text, the same 7 documents in the same order (profileMenu.ts:8-16 = mobile constants/legal/documents.ts slugs), the 'Sürüm X • YYYY-MM-DD' meta line, and the 'İletişim ve Hak Kullanımı' block with the same destek/kvkk e-mails and MERSİS (profilim/page.tsx:275-307 vs LegalPolicies.tsx:62-120). Versions come from /api/legal/versions (route.ts, 'as listed on mobile LegalPolicies'). Guests can open it (profileMenu.ts:19). Test: scripts/legal-rules.test.cjs.
- **Uç noktalar:** N/A mostly. Mobile uses bundled constants, and documents.ts references API_BASE /legal/:slug. Web2 uses /api/legal/versions (Strapi legal metas). The data sources are equivalent; it is not a 1:1 call. — 2026-12-25 bilinçli not: yasal sürüm/tarih API'den gelir (/api/legal/versions, yasal/page.tsx:27); API düşerse veya yanıt verene kadar sabit değerden gelir (yasal/page.tsx:24-30, profileMenu.ts legalMeta), mobille aynı (LegalPolicies.tsx:16-18,95 sabit listeden okur)
- **Duyarlı düzen:** Should be single-column (readable max width, max-w-3xl), with an in-panel document reader (dialog or right pane at lg). Today it is an accordion inside the /profilim max-w-3xl column at 1366px, and links leave the panel.
- **Kalanlar:**
  - [x] Mobile has a separate screen with a GlobalHeader 'Yasal Dokümanlar' / 'Sözleşme ve politika metinleri' and a back button (LegalPolicies.tsx:48-52). Web2 uses an inline accordion row inside /profilim (profilim/page.tsx:273-310) with no dedicated route and no subtitle.
  - [x] Tapping a document on mobile opens the LegalModal in-screen (LegalPolicies.tsx:86, 123-129). Web2 leaves the panel and goes to public pages (/kullanim-sartlari, /kvkk, /gizlilik, /acik-riza, /mesafeli-satis-sozlesmesi, /iptal-iade, /etk).
  - [x] The per-document icons (SLUG_ICONS: document-text, shield-checkmark, lock-closed, hand-right, car, return-up-back, mail; LegalPolicies.tsx:30-38) and the contact-row icons are missing.
  - [x] Mobile always shows version and date from bundled constants. Web2 hides them if /api/legal/versions fails (profilim/page.tsx:290). — 2026-12-25: yapıldı (src/lib/profileMenu.ts:13,23, src/app/(panel)/profilim/yasal/page.tsx:55)

### E21 — MyVehicles (app/(user)/MyVehicles.tsx)

- **Web2:** /profilim/araclar (src/app/profilim/araclar/page.tsx, lib/vehicleRules.ts)
- **Durum / efor:** partial / S
- **Hazır olanlar (kanıt):** Almost complete. Header 'Araçlarım' / 'Garajını yönet' with 'Araç Ekle' (:1152-1153 = page.tsx:589-598). Empty-state copy is identical (:1175-1176 = :615-616). The add/edit form has photo, brand/model/package, plate with Yabancı Plaka and country, Kilometre, Muayene Tarihi, Son Bakım Km, Şase No (VIN) and Yakıt Türü (:1234-1403 = :724-911). The dialogs use the same text: 'Aracı Sil?', 'Araç Eklendi' (Sonra / Doğrula), 'Plaka Zaten Kayıtlı' (Vazgeç / Devam Et) and 'Araç Eklendi!' (vehicleRules.ts TEXT:11-33; page.tsx:944-997). Registration upload ('Aracı Doğrula', handoff:93 A2). The user-preference show_only_my_vehicle_content prompt (:404 = :426). Package requests ignore stale responses (handoff:322). Turkish İ/ı plate uppercasing (review:137). vehicle-rules.test.cjs.
- **Uç noktalar:** yes, through proxies. /vehicles?populate=*, POST/PUT/DELETE /vehicles/:id, the plate check, /vehicles/supported-countries, arac-dataveri unique-brands / models / paketler (web /api/user/vehicles/catalog), /upload + PUT for the image (web /api/user/vehicles/:id/image), registration upload, and PUT /user-preference. Mapping confirmed in WEB2_REVIEW_FOR_AGENT.md:97.
- **Duyarlı düzen:** Phone: one column of vehicle cards. Tablet/desktop: grid-2 inside max-w-3xl, with forms in a centered max-w-md modal. At 1366 px Web2 shows md:grid-cols-2 in max-w-3xl (page.tsx:561, 619). Acceptable; could widen to max-w-5xl with lg:grid-cols-3.
- **Kalanlar:**
  - [ ] The plate notice and the link 'Araç size aitse bize ulaşın →' to Support are missing. Mobile shows them when plateNotice is set (MyVehicles.tsx:1340-1349 → /(user)/Support); web shows only plateError (page.tsx:853). Add the notice and a link to /profilim/destek. — 2026-12-25 karar: B: plaka bildirimi mobilde ulaşılmayan kod
  - [x] Image source sheet 'Araç Fotoğrafı': Galeriden Seç / Fotoğraf Çek / Fotoğrafı Kaldır / İptal (:1626-1681). Web has a file input and 'Fotoğrafı Kaldır'. Add capture="environment" or a second camera input so 'Fotoğraf Çek' works on phones.
  - [x] Field labels: mobile uses uppercase section labels (ARAÇ FOTOĞRAFI, MARKA & MODEL, PLAKA BİLGİSİ…); web uses title case. Cosmetic only.
  - [x] Web card shows 'Doğrulandı/Bekliyor' and mileage, fuel and inspection date. Verify it shows the same fields as the mobile card.

### E22 — nearbyservices (app/(screens)/nearbyservices.tsx)

- **Web2:** /servis-ara?tip=car_wash&sirala=yakinlik (src/app/servis-ara/page.tsx + components/service-search/ServiceMap.tsx)
- **Durum / efor:** partial / M
- **Hazır olanlar (kanıt):** The data and rules match. With sirala=yakinlik the web search route calls Strapi /services?populate ProfilePicture,categories,supported_vehicles with filters[categories][id][$eq]=3142 (api/services/search/route.ts:313-314 = nearbyservices.tsx:382-387). Road distance and drive time come from useRoadDistances/driveTime (= fetchDriveDurations :441-477). Location opt-in (page.tsx:519, 'Konumumu kullan' :1081 = konumuAc :573). The map bounds skip outliers over 30 km (ServiceMap.tsx:65-66 = :531-538). The card shows starting price, amenities, 'Yol tarifi' and a Randevu link with tip (page.tsx:135-160). Entry point from /oto-yikama 'En Yakın Servisler' (page.tsx:278). Visual check at 390 px: handoff:131. Share-button fix: handoff:217.
- **Uç noktalar:** yes in effect. Same Strapi /services query and the 3142 category filter, called through the /api/services/search proxy. Road distances go through the web road-distance proxy instead of the mobile yolMesafeleriniAl Google proxy, so check that it is the same upstream.
- **Duyarlı düzen:** Phone: one column with the mobile card. Tablet: grid-2. Desktop: list+map (map sticky on the right, cards grid-2 on the left) instead of the inline map above the grid. At 1366 px Web2 shows a full-width inline map, then a grid of up to 4 columns (sm:2 / lg:3 / xl:4; page.tsx:1193).
- **Kalanlar:**
  - [x] Web reuses the general search page: hero, search form, city/district/category/brand (page.tsx:801-1110). Mobile nearbyservices is a dedicated list with header '<n> oto yıkama bulundu' and a map icon (nearbyservices.tsx:853-868).
  - [x] Mini map preview card 'Haritada görüntüle' / '<n> oto yıkama · en yakını X km', which opens a full-screen 'Harita' modal (:777-811, 871-908). Web renders ServiceMap inline (page.tsx:1143).
  - [x] Sort: mobile has 3 chips, 'En yakın' / 'En yüksek puan' / 'En uygun fiyat' (:85-89, 827-844). Web has a 5-option select (rating / reviews / distance / price / discount; discovery.ts:66) and defaults to rating, not 'yakin'.
  - [x] Rank badge on the first card ('En yakın' / 'En yüksek puan' / 'En uygun', :611-620, 642-647) is missing.
  - [x] The 3 info boxes Mesafe / Sürüş / Puan (:688-718), the big distance box on the cover ('X km · ≈N dk sürüş', :677-682) and the rating or 'Yeni' glass badge are not laid out as on mobile.
  - [x] Price wording: mobile shows 'BAŞLANGIÇ FİYATI' or 'Serviste belirlenir' (:723-727); web shows 'Başlangıç …' or 'Fiyat serviste belirlenir' (page.tsx:144).
  - [x] Buttons: mobile 'Randevu Al →' uses booking-state shortLabel, plus 'Yol' (:741-765). Web says 'Yol tarifi'. Check that the bookable/badge text from getServiceBookingInfo is reused.
  - [x] Location banner copy: mobile 'Mesafeleri görmek için dokunun' / 'Konumunuz bulunuyor…' (:813-824); web 'Konumunuz otomatik tespit edildi' / 'Konumumu otomatik tespit et'.
  - [x] Ornek isletme badge (:668).

### E23 — OdemeTakibi as the owner Kazanç tab (app/(tabs)/Campaigns.tsx:568-570; app/(user)/OdemeTakibi.tsx)

- **Web2:** /isletmem?bolum=kazanc (src/app/isletmem/page.tsx:242-322 EarningsView, EarningsPending.tsx, BusinessRecords.tsx)
- **Durum / efor:** partial / M
- **Hazır olanlar (kanıt):** Payment-mode gate: lead_gen shows the same 'Ödeme Takibi' disabled text as mobile 846-855 (page.tsx:296-300). The error state retries. Pending appointments card list: EarningsPending.tsx follows BekleyenKart, with the 'Müşteriye Hatırlat' modal, SMS/push text, Gönder/Vazgeç and the 'Hatırlatma Gönderildi' success state (EarningsPending.tsx:132-246). The settlement history keeps the mobile kayitDurumu labels and scenario labels (earningsRules SCENARIO_LABELS, SettlementCard), the per-row 'Ödeme durumu' sheet and 'Randevuyu aç'. Totals for Toplam Hakediş / Aktarım Bekleyen / Aktarılan / Platform komisyonu are present (BusinessRecords.tsx:68). It refreshes on focus, like mobile useFocusEffect (handoff 938). Evidence: WEB2_REVIEW_FOR_AGENT.md:1077-1082 compares against usePaymentMode, OdemeTakibiKartlari 325-376 and Strapi komisyonOrani. Tests: scripts/business-earnings.test.cjs, general-campaigns.browser.cjs, notification-panel.browser.cjs.
- **Uç noktalar:** Mostly. Mobile: GET /appointments?serviceId=, GET /randevu-hesaplasmalari?…, PUT /appointments/:id/confirm-completion, POST /appointments/:id/send-reminder, app-config (usePaymentMode). Web: /api/user/appointments?serviceId= (proxy), business-settlements/:id/:page mapped in api/mobil/route.ts:257 to randevu-hesaplasmalari?filters[servis][id]… (same collection), POST appointments/:id/send-reminder (same), app-config (same). Diff: confirm-completion is POST in web and PUT in mobile. Web adds /api/user/appointments?history=1 for the brüt block.
- **Duyarlı düzen:** Phone: a single column with the segmented tabs. Tablet/desktop: a list+detail or grid-2 layout (summary tiles in a 4-up row, Bekleyen and Geçmiş side by side). Today at 1366px EarningsView is a max-w-3xl panel inside the max-w-6xl container (page.tsx:148, 292), so it is a narrow left-aligned column.
- **Kalanlar:**
  - [x] Segmented tabs Özet / Bekleyen / Geçmiş with count badges (mobile TABS 237-240 and renderTabBar ~570-590) are missing. Web stacks Bekleyen Hakediş and Mali Hesaplaşmalar in one scroll.
  - [x] The Özet tab OzetHero (beklenen kazanç, bekleyen adet, 'iptalde en az' minimum guarantee, toplam hakediş, aktarılan, bekleyen aktarım; mobile 597-607, calcEarnings) is missing in web.
  - [x] The 'Kazanç Özeti' 4-tile grid with icons (Toplam Hakediş, Aktarım Bekleyen, Aktarılan, Platform Payı; mobile 611-633) is rendered as a plain text 2-column list inside the settlements section (BusinessRecords.tsx:68). It also adds web-only 'Toplam tahsilat' and 'İade', and labels 'Platform komisyonu' where mobile says 'Platform Payı'.
  - [x] The quick-peek card 'N Bekleyen Randevu · Detaylar için tıklayın' that switches to the Bekleyen tab (mobile 636-659) is missing.
  - [x] Mobile empty states 'Bekleyen randevu yok / Onaylanmış randevularınız burada görünecek' and 'Henüz hesaplaşma kaydı yok / Tamamlanan randevularınız burada görünecek' (669-710): web shows 'Bekleyen randevu yok.' and 'Kayıt bulunamadı.'.
  - [ ] Web-only additions not in mobile: the 'Kazançları yenile' button (page.tsx:293), the 'Ödenmiş ve tamamlanmış randevular … ₺ brüt' block (page.tsx:307-319), and the settlement status filter <select> (BusinessRecords.tsx). Decide whether to keep or remove them for 1:1. — 2026-12-25 karar: B: brüt blok kaldırıldı; süzgeç çipleri 2026-12-24 kararı; yenile = çekerek yenileme
  - [x] Header: mobile GlobalHeader 'Kazanç' with subtitle 'Kazanç ve alacak takibi' (862). Web shows the business name plus a Panel/Kazanç/İşletmem pill switcher (page.tsx:149-164).
  - [ ] Confirm-completion verb: mobile uses PUT /appointments/:id/confirm-completion (504-506). Web EarningsPending.tsx:91 sends POST. The handoff says the action was removed for Onaylandı, but the code path still exists, so verify the verb against Strapi. — 2026-12-25 karar: B: backend yalnız POST tanımlıyor; web doğru fiili kullanıyor
- **2026-12-24 — Geçmiş sekmesi, dört düzeltme (commit edilmedi):** (1) Kalemi olmayan satırın açıklaması: iptal/iade/red → "Randevu iptal ya da iade edildi; bu randevudan hakediş doğmadı", diğerleri → "Bu randevudan hakediş doğmadı" (earningsRules.ts settlementStatus). (2) Şeritte ham kod yok: scenarioLabel — iade_kart, iade_cuzdan, iptal_free_rebooking etiketli; bilinmeyen kod "Diğer işlem"; boş "Tamamlandı". (3) Tümü/Bekleyen/Ödenen/Ödeme yok süzgeçleri (adetli, aria-pressed, 44 px) ve onar kartlık "Daha fazla göster (N)"; sınıf karttaki durumla aynı kaynaktan (settlementView/settlementGroup), taşıyıcı satır tüm satırlar üzerinden. (4) İşletme penceresinde ödeme yoksa (kapandi / iade_* / telafi_kok, kesinti payı yok) tutar, kanal rozeti ve döküm gizlenir (paymentStatus.ts ownerHasNoPayment); müşteri penceresi aynı. Kanıt: scripts/business-earnings.test.cjs, payment-status.test.cjs, business-panel-screens.test.cjs; `node scripts/inbox.browser.cjs --selection --earnings` 390/820/1366.
  - [x] 2026-12-24 — Yenileme (pencere her odaklandığında) listeyi artık sökmez (kazanc/page.tsx useList `done`/`failed`, `kept`): (A) özet hiç okunamamışken fallback görünümü yeni özet yanıtına kadar ekranda kalır, işletme değişince taşınmaz; (B) satırlar turun özetinden önce gelirse önceki turun satırları özet sonuçlanana kadar gösterilir, "Durum güncellenemedi" yalnız o turun özeti başarısız olunca çıkar. Kanıt: business-panel-screens.test.cjs "history without a summary…" ve "history reread, rows before the summary…"; prob `--selection --earnings` (holdSummary adımları).
  - [x] 2026-12-24 — Bağımsız inceleme sonrası: açık "Ödeme durumu" penceresi ve açık detaylar artık kart kimliğiyle Settlements'ta tutulur, pencere listede bir kez çizilir; yenileme kartı kaydırsa ya da süzgeçten düşürse de kapanmaz, görünen son kart kimliğiyle ekranda kalır, pencere kapanınca odak kartın düğmesine, düğme yoksa etkin süzgece gider (BusinessRecords.tsx). Kalemi olan ödenmemiş satır tutarı 0 olsa da "Bekleyen" sayılır (earningsRules.ts settlementGroup). Özet okumasının 20 sn sınırı ve fallback'te bekletilen satırlardan gelen toplamlar testli.
  - [x] Özet yokken iptal satırı, satırda pay yazsa da "Ödeme yok" altında sayılır (settlementGroup `row.durum === 'iptal'`): 2026-12-24'te bilinçli karar olarak onaylandı, değiştirilmeyecek.
  - [x] 2026-12-24 — İkinci inceleme sonrası (BusinessRecords.tsx, Settlements): (1) "Ödeme durumu" penceresi `space-y-4` kutusunun dışına alındı (EarningsPending ile aynı tuzak: aralık kuralı pencerenin mt-auto/sm:my-auto sınıflarını eziyordu); 390'da alta yapışır, 820/1366'da dikey ortalanır, prob konumu ölçer. (2) Ekrandaki kartların kimlikleri tutulur (`seen`); son kart silinse ya da süzgeçten çıksa da üstündekiler kalır, "Daha fazla göster" ekrandakine on ekler, süzgeç değişince sıfırlanır. (3) Açık pencere, satırı dururken randevusu (`visit`) boş gelirse seçimini bırakır; sonraki yenilemede kendiliğinden açılmaz.

### E24 — Onboarding (app/(auth)/Onboarding.tsx)

- **Web2:** IntroModal (src/components/shared/IntroModal.tsx, not a route) + LoginModal register tab + /profilim/araclar?ekle=1
- **Durum / efor:** partial / M
- **Hazır olanlar (kanıt):** The 5 intro slides match the mobile copy word for word. Features: mobile Onboarding.tsx:102-105 = IntroModal.tsx:136-139. How it works: :109-112 = :183-186. Campaigns: :117-120 = :228-231. Last slide is 'Hemen Başla' with the same description (:329 = IntroModal:288). 'Geç' skips as a guest (mobile handleSkipSlide:1861-1878 sets isGuestMode and goes to ServiceTypeSelection; web finish('guest') at :414 sends you to /hizmet-sec). The 'Zaten hesabın var mı? Giriş yap' link (mobile :3435-3439 = IntroModal:494-495) was added on 2026-12-19 (WEB2_AGENT_HANDOFF.md:206-209). The current step is resumed (mobile AsyncStorage onboardingStep :1603/:1746; web tamirhanem-intro-step :362/:431). Slides are gated by service flags (service-flags, intro-flags.test.cjs and intro-flags.browser.cjs). Dot buttons have a11y labels (handoff:243).
- **Uç noktalar:** partial. Intro: web GET service-flags (IntroModal.tsx:352); mobile reads service type locally. Sign-up and vehicle endpoints (/auth/local/register, /upload, /users/:id, /vehicles, /vehicles/supported-countries, arac-dataveri/*) are called from LoginModal and /profilim/araclar, not from the intro. Not checked line by line in this audit.
- **Duyarlı düzen:** modal: on phones a full-width card (w-[calc(100%-1.5rem)]); on tablet/desktop a centered dialog of max-w-md. This is right for an intro modal. At 1366 px Web2 already shows a centered max-w-md dialog (IntroModal.tsx:436).
- **Kalanlar:**
  - [ ] Mobile keeps sign-up inside the onboarding as slide index 5 (Onboarding.tsx:2054-2210, 3096-3439): first/last name, username (min 5), password + confirm, phone, birth date (calculateAge, required :2104), gender, a profile photo (Fotoğraf Ekle :3279, POST /upload then PUT /users/:id :1807-1819) and 6 legal consents (:3353-3395). Web leaves the deck and opens the LoginModal register tab instead (IntroModal.tsx:415). Check that every field and consent exists in LoginModal. — 2026-12-25 karar: C: kayıt onboarding içinde değil (cinsiyet, fotoğraf, 6 onay eksik)
  - [ ] Mobile slide 6 adds the vehicle inside the onboarding: Marka, Model, Yıl, Plaka with Yabancı Plaka and country, Kilometre, Son Bakım Km, Muayene, Yakıt and 'Kaydet ve Bitir', with 'Daha sonra ekleyeceğim' (Onboarding.tsx:3560-3807; POST /vehicles :2346, arac-dataveri/unique-brands :2409). Web sends you to a separate page, /profilim/araclar?ekle=1 (handoff:103). — 2026-12-25 karar: C: araç ekleme onboarding içinde satır içi değil
  - [ ] The 'Kayıt tamamlandı! / Bir sonraki adıma yönlendiriliyorsun' success state (Onboarding.tsx:4006-4007) and the 'Hesap Gerekli' warning modal ('Şimdilik Geç' / 'Hesap Oluştur', :3886-3910) are missing. — 2026-12-25 karar: B: Hesap Gerekli penceresi: web uyarlama (E24-5)
  - [ ] Location consent prompt ('Vazgeç' / 'Manuel Adres Girerim' / 'İzin Veriyorum', Onboarding.tsx:1675-1697) is not in IntroModal. — 2026-12-25 karar: B: konum izni istemi kapalı (E24-6)
  - [ ] Slide labels differ. Mobile slide 1 title is 'Yolculuğumuz' with Aktif/Yakında service badges and 'Oto Yıkama şimdi aktif!' (:300, 2696-2769). Mobile roadmap reads 'Hızlı Kayıt / Araç Ekle / Hazır Başla!' (:2929-2960); web reads 'Hazırsın!' (IntroModal.tsx:273). Mobile has a single primary 'İlerle' button; web has per-slide CTAs (Keşfet / Devam Et / Anladım). — 2026-12-25 karar: B: İlerle yalnız kullanılmayan varyantta (E24-10)
  - [x] Social sign-in buttons (Google / Apple / Facebook) sit on the mobile register slide (:3456-3473). On web they exist only inside LoginModal, and Apple is not configured for web (handoff:209).

### E25 — PastAppointments (app/(user)/PastAppointments.tsx + components/pastAppointments/GecmisRandevuParcalari.tsx)

- **Web2:** /profilim/randevular#gecmis (Geçmiş tab of src/app/profilim/randevular/AppointmentList.tsx)
- **Durum / efor:** partial / M
- **Hazır olanlar (kanıt):** Business rules ported and evidenced: filters Tümü/Tamamlanan/Puan bekleyen/İptal with counts, month headings, 'Tekrar Al' with 'Yeniden Randevu' confirm opening /randevu?serviceId&hizmet=keys (GecmisRandevuParcalari.tsx:432, PastAppointments.tsx:792-811), rating dialog with HIZLI_ETIKETLER Zamanında/Özenli iş/Güler yüzlü/Temiz alan/Fiyat uygun sent as 'tags. comment' (:446), visit-history inclusion by matched slot end in Turkey time (panelRules.inVisitHistory), role-scoped hide via appointments/:id/hide-history 'Geçmişten kaldır' (AppointmentList.tsx:1359 vs PastAppointments.tsx:444), past note PUT (mobile :399; Strapi rejects pastnote for both, documented), rating eligibility only for Tamamlandı (rating.js 169). Evidence: handoff 2026-12-19 P17, 2026-12-21 'Geçmiş randevular ve puan kontrolü' (work/visit-history/verify.sh Chrome 390/1366, live deneme 38/23/21/15, grok 37/22/15) and 'Tekrar Al' (43 records serviceKeys), scripts/business-panel.test.cjs; Node 398/398.
- **Uç noktalar:** mostly yes — appointments (includeArchived, service_type car_wash, populate user/service/vehicle), appointments/:id (note), appointments/:id/hide-history, ratings POST. Web2 goes via /api/user/appointments?history=1 and /api/user/ratings?scope=appointments (server-side ownership check) instead of direct Strapi query strings.
- **Duyarlı düzen:** list: phone single column; tablet/desktop summary panel on top or as left sticky column + cards in grid-2 (receipt cards) inside max-w-5xl. Web2 today at 1366: AccountPage max-w-3xl single narrow column (components/account/AccountPage.tsx:29-30) — a phone-like column on desktop.
- **Kalanlar:**
  - [x] Summary panel missing: OzetPaneli 'Yıkama karnen' / owner 'Servis karnesi' with 'İlk randevu: MMMM YYYY', count (yıkama/işlem), total (harcama/ciro), third stat and 'En sık: <service> · N kez' (GecmisRandevuParcalari.tsx:110-185) — no equivalent in Web2 (grep 'karne' / 'En sık' empty)
  - [x] Header texts: mobile title 'Geçmiş Randevular' / owner 'Servis Geçmişi', subtitle 'Tamamlanan işlemleriniz' / 'Tamamlanan müşteri işlemleri' (PastAppointments.tsx:620-621); Web2 shows generic 'Randevular' page with tabs (AppointmentList.tsx:1450)
  - [x] Receipt-style card (FisKarti :271-440): date block DD/MMM + time, TR plate badge, service chips +N, struck price for cancelled, 'N/5' / 'Puanlandı' pill — verify Web2 card shows the same fields in the history tab — 2026-12-25 karar: C: fiş tarzı kart yok (DD/MMM blok, TR plaka, +N çip, iptalde üstü çizili fiyat) — 2026-12-25: yapıldı (src/app/(panel)/profilim/randevular/FisKarti.tsx:19-117, src/lib/fisKarti.ts, AppointmentList.tsx:1583-1584,1647-1653; puanlama, Tekrar Al, geçmişten kaldırma ve PaymentStrip aynı actions bloğunda :1229; inceleme: sr-only tam tarih FisKarti.tsx:42, +N arkasındaki hizmetler sr-only :85, uzun durum başlığı title :52, durum ve tarih yazı rengi src/lib/fisKarti.ts:69-77, ödeme ve iade etiketi :50, kompakt düğmeler AppointmentList.tsx:1651-1652; tarayıcıda ölçüm scripts/step3-shots.browser.cjs:112-126); inceleme 2 (2026-12-25): rozet metni mobil STATUS_CONFIG etiketi (carwashStatus.ts:60-174 → src/lib/fisKarti.ts DURUM_ETIKET/durumEtiketi); bilinmeyen durumda web ham durumu gösterir, mobil "TAMAMLANDI" yazar (GecmisRandevuParcalari.tsx:286) — bilinçli fark; durum başına mobil renk (:287, DURUM_RENK/DURUM_YAZI, 14 ton iki temada >=4,5); adres satırı kisaAdres birebir (:60-66, 325-332; FisKarti.tsx adres-satir; AppointmentList.tsx serviceAddress, api/user/appointments/route.ts:295); fotoğraf yedeği mavi #5FB3F9 disk + beyaz ikon (:317-319, 547)
  - [x] Delete confirm dialog title 'Randevuyu Kaldır' / 'Kaldır' (:744-764) vs Web2 'Geçmişten kaldır' wording
  - [x] Empty filter text 'Bu filtrede randevu yok.' and empty-state CTA 'Randevu Oluştur' (:607,654)
  - [x] Mobile is a standalone screen reached from Profile 'Geçmiş Randevularım' (ProfileTab.tsx:713); Web2 merges it into a tab and keeps web-only 'Tümü' tab — acceptable but the hash route should open the Geçmiş tab with summary panel

### E26 — PastOffers

- **Web2:** /profilim/teklifler?gecmis=1
- **Durum / efor:** partial / M
- **Hazır olanlar (kanıt):** Web2 uses the same data rule as mobile PastOffers.tsx:177-215 (offerPrice present, status 'Onaylandı', matchedDate end in the past): /api/user/offers?gecmis=1 reads /appointments and /users/me (offers/route.ts:23-45; handoff 1087). Per-item and bulk hide use POST appointments/:id/hide-history {scope:'user'} (useOfferHistory.ts:38), matching mobile 655-700. Rebook goes to /randevu?serviceId&categoryId&fromPastOffers=true (teklifler/page.tsx:131-135). The detail view (OfferInfo) includes the pastnote. The rating is read through /api/user/ratings?scope=offer. The owner side is handled inside AppointmentList through the offers tab (AppointmentList.tsx:1483-1509). The profile menu shows 'Geçmiş Tekliflerim' outside car-wash mode (profileMenu.ts:107).
- **Uç noktalar:** yes on the web side. Shared: GET /appointments, POST /appointments/:id/hide-history, the GET /ratings check and POST /ratings (/api/user/ratings, rating flow below). The note goes as PUT appointment-note/:id {data:{pastnote}} (teklifler/page.tsx:192); the completion date and the paid amount as one field per PUT through the same path (saveOfferField, lib/pastOffer.ts:180-191); the proxy (api/mobil/route.ts:258-295) maps all three to Strapi PUT /appointments/:id. — 2026-12-25 karar: teklifte tamamlanma tarihi ve ödenen tutar web'de OLACAK. Not: backend kopyası bu alanları ve pastnote'u 400 ile reddediyor (appointment.js:3383-3390: ALLOWED_FIELDS = ['note','vehicleCondition'] → 400 FIELDS_NOT_ALLOWED); canlı doğrulanmadı.
- **Duyarlı düzen:** Should be grid-2 cards at sm+ with a detail dialog, or list+detail at lg. Today it is a max-w-3xl column with grid-cols-1 sm:grid-cols-2 cards (teklifler/page.tsx:139, 186) and a max-w-md dialog for detail. That layout is acceptable.
- **Kalanlar:**
  - [x] The 'Değerlendir' rating flow is missing: the modal with stars and 'Yorumunuz (Opsiyonel)', POST /ratings, and the 'Değerlendirme Kaydedildi!' success modal (PastOffers.tsx:470-546, 1600-1705). Web2 only displays the rating read-only, or 'Randevu tamamlandıktan sonra değerlendirebilirsiniz.' (teklifler/page.tsx:87-91).
  - [x] 'Not Ekle / Düzenle' editing of pastnote (PUT /appointments/:id, PastOffers.tsx:547, 1190-1200) is missing on the teklifler page. The note is only displayed.
  - [x] The owner-only edits: completion date with a Gün/Ay/Yıl picker ('Tamamlanma Tarihi', teklifler/page.tsx:205-219, 447; completedDateParts/completedDateInput, lib/pastOffer.ts:136-155; PastOffers.tsx:728, 1941-2056) and the payment amount ('Ödenecek Tutar', :230-238, 464; paymentAmountInput :157; PastOffers.tsx:826). — 2026-12-25 karar: tamamlanma tarihi ve ödenen tutar web'de OLACAK (eski C kararı kalktı), düğmeler duruyor. Backend kopyası bu alanları ve pastnote'u 400 ile reddediyor (appointment.js:3383-3390), canlı doğrulanmadı; ret sayfada 'Güncelleme başarısız: …' olarak görünür (offerUpdateError, pastOffer.ts:172-174).
  - [x] The confirm modals are replaced with native confirm()/alert() (teklifler/page.tsx:132-133): 'Yeniden Randevu Al' with Servis/Hizmet rows (1789-1828), 'Randevuyu Sil' (1845) and 'Tüm Geçmişi Sil' / 'Hepsini Sil' (1895-1923). Hide also runs without any confirmation.
  - [x] Header and copy differ. Mobile: 'Geçmiş Teklifler' / 'Aldığınız ve verdiğiniz teklifler'; Web2: 'Geçmiş Tekliflerim' / 'Randevu saati geçmiş onaylı teklifler'. Empty state, mobile: 'Geçmiş Teklif Yok' + 'Yeni Randevu Oluştur'; Web2: 'Geçmiş teklifiniz yok' + 'Yeni Randevu Al'. — 2026-12-25: yapıldı (src/app/(panel)/profilim/(hesap)/teklifler/page.tsx:207)
  - [x] The card and detail sections differ. Mobile cards show 'Teklif Fiyatı', 'Randevu', 'Tutar', 'Puan'/'Değerlendirildi' and an expandable detail with Genel Bilgiler / Araç Bilgileri / Tarih Bilgileri / Ek Bilgiler (1098-1565). I did not verify that OfferInfo reproduces all of those labels.

### E27 — PaymentHistory (app/(user)/PaymentHistory.tsx)

- **Web2:** /profilim/odeme/gecmis
- **Durum / efor:** partial / S
- **Hazır olanlar (kanıt):** Web2 src/app/profilim/odeme/gecmis/page.tsx → WalletView historyOnly (src/app/profilim/cuzdanim/WalletView.tsx). It has the same title 'Ödeme Geçmişi' / 'Tüm ödeme işlemleriniz' (:138), the lead-gen closed screen 'Geçmiş Ödemelerim' with the same text (:146 = mobile :222-229), the yellow gradient 'Toplam İşlem N ödeme işlemi bulundu' card (:163 = mobile :298-306), the 'İşlem Geçmişi' title, the empty state 'Henüz Ödeme Yok' with the same text (:167), 'Randevu #id' (:185), reason hiding for 'Manuel…' notes (:182 = mobile :348), uppercase status badges (:191 = mobile :368), the loading text 'Ödeme geçmişi yükleniyor...' (:196), retry (:144), pageSize=100 like mobile fetchTransactions(1,100) (:91). Tests: scripts/wallet.test.cjs, wallet-rules.test.cjs.
- **Uç noktalar:** yes. Both use Strapi /transactions (mobile utils/walletApi.ts:85 fetchTransactions(1,100); web /api/user/transactions → STRAPI /transactions?pagination[pageSize]=100&sort=createdAt:desc, src/app/api/user/transactions/route.ts:20). The lead-gen check also matches (paymentMode config).
- **Duyarlı düzen:** single-column list (readable max width). On tablet/desktop the list could also be a 2-column grid of transaction cards or a table. Web2 today is a max-w-3xl column at 1366px (WalletView.tsx:135), narrow but readable.
- **Kalanlar:**
  - [x] Web has extra filter chips that mobile does not have: Tümü/Giriş/Çıkış/Blokeli/Bekleyen (WalletView.tsx:165-166, also shown in historyOnly). Mobile PaymentHistory.tsx:308-380 has no filters.
  - [x] Web has an extra summary panel: 'Yüklenen N işlemde tamamlanan hareketler · Giriş X · Çıkış Y' (WalletView.tsx:159-162, not limited to historyOnly).
  - [x] Web has extra 'Cüzdanım' and 'Ödeme yöntemleri' links (WalletView.tsx:141-144). Mobile has no such links.
  - [x] Mobile shows a large 'Bir Hata Oluştu' error screen with an icon and a gradient 'Tekrar Dene' button (mobile :248-270). Web has a one-line alert with an underlined 'Tekrar dene' (:144).
  - [ ] Mobile has a 'Geri' back button with no refresh button; web has a header refresh button (RefreshCw, :139), standing in for pull-to-refresh. Acceptable. — 2026-12-25 karar: B: yenile = çekerek yenileme

### E28 — PaymentScreen / PaymentResult

- **Web2:** /randevu CardPayment + /api/payment/status
- **Durum / efor:** partial / M
- **Hazır olanlar (kanıt):** CardPayment.tsx and lib/paymentReturn.ts reproduce the verification logic. Polling runs 1s x30 (paymentReturn.ts:3-4), the same as mobile waitForBookingPayment. A booking counts as successful only once the appointment's payment_status is paid (or awaiting_completion, per PaymentResult.tsx:65); see handoff 608-609. The result titles match mobile PaymentResult.tsx:142: 'Ödeme Başarılı!', 'Ödeme Doğrulanıyor', 'Ödeme Doğrulanamadı', 'İade Talebi Alındı', 'Ödeme İnceleniyor', failed (paymentReturn.ts:63-78). Buttons match too: 'Durumu Tekrar Kontrol Et', 'Randevu ekranına dön', 'Tekrar Dene', 'Randevularıma Git', 'Ana Sayfaya Dön', and 'Randevu No #' (CardPayment.tsx:103-111). The 'Ödenecek Tutar' line and the legal sentence are present. /api/payment/status reads /payment/pending/:id and the caller's own /appointments/:id (status/route.ts:16-52), matching mobile PaymentScreen:204-211. Tests: scripts/payment-return.test.cjs, payment-status.test.cjs, payment-timeout.test.cjs. Live: NomuPay attempts #27-#30 all ended at the bank; only the failed callback was verified (handoff 804).
- **Uç noktalar** — Kartta `POST /payment/initialize-card`, `GET /payment/pending/:id` ve `GET /appointments/:id` kullanılıyor. Mobil ve Web2 yıkama randevusunda cüzdan seçilirse doğrudan `POST /appointments` çağırıyor. Mobilin eski `POST /payment/initialize` yolu Web2 akışında kullanılmıyor.
- **Duyarlı düzen:** Should be single-column centred card (max-w-xl) on all widths; that is acceptable for a payment and result screen. Today it is a max-w-xl glass card at 1366px (CardPayment.tsx:91), which is fine.
- **Kalanlar:**
  - [x] NomuPay formu artık `/randevu` içinde iframe'de açılıyor (`CardPayment.tsx`, `PaymentScreens.tsx`); 'Güvenli Ödeme' / '3D Secure ile korunur' metni özet kartında. Yeni sekme yalnız yedek bağlantı. Gerçek NomuPay formuyla denenmedi (2026-12-23).
  - [x] Çıkış uyarısı: form açıkken `beforeunload` ve geri düğmesinde mobil metinli 'Ödeme Ekranından Çık' penceresi. Sonuç geldikten sonra uyarı yok.
  - [x] Yıkama randevusunda cüzdan akışı kaynak üzerinden doğrulandı. `CarWashAppointment.tsx` 3866, 3909–3943 yalnız kartı `PaymentScreen` ekranına taşır. Cüzdanda `randevu-talebi/route.ts` 267–303 ile aynı şekilde `/appointments` çağrılır. Strapi kopyasında `api/appointment/controllers/appointment.js` 924–937 ve 1830–1876 bakiye koşulunu kontrol edip hizmet tutarını atomik düşer. İkinci bir `/payment/wallet` çağrısı eklenmedi. Canlı bakiye hareketi denenmedi.
  - [x] 'Sorun mu yaşıyorsunuz? Destek Alın' bağlantısı sonuç ekranlarında var.
  - [ ] Web2 adds an 'Ödeme Geçmişi' link that mobile PaymentResult does not have (CardPayment.tsx:110). It is acceptable as web-only, but it is a difference. — 2026-12-25 karar: B: Ödeme Geçmişi web özel, kalır (Q14)
  - [ ] `ENTEGRASYON.md` 118–121, 22 Aralık 2026 Chrome denemesinde gerçek kartla ödeme, 3D, randevu oluşumu ve sonuç mesajının doğrulandığını kaydediyor. Q6 gereği bu kanıtla geliştirmeye geçildi. Yeni Web2 sürümünde canlı ödeme ve randevu durumunun yansıması ayrıca denenmedi. — 2026-12-25 karar: Ş: gerçek kart ödemesi canlıda doğrulanmadı

### E29 — PrivacySettings (app/(user)/PrivacySettings.tsx)

- **Web2:** /profilim/gizlilik (+ /profilim/engellenenler)
- **Durum / efor:** partial / S
- **Hazır olanlar (kanıt):** Same sections and order: header 'Gizlilik ve Veri' / 'KVKK haklarınızı buradan yönetin' (gizlilik/page.tsx:205 vs mobile :251-252), info 'KVKK Haklarınız', 'Açık Rıza Tercihlerim' with 'Asistan (Yapay Zekâ)' toggle (src/lib/aiConsent.ts) and 'Ticari Elektronik İleti (ETK)' (:212-224 vs :278-297), 'Hizmet Gereği İşlenen Veriler' Konum/Profil Fotoğrafı/Yurt Dışı Aktarım (:238-247 vs :348-379), 'KVKK Hakları' Verilerimi İndir / Yasal Dokümanlar / KVKK Başvuru / İtiraz / Hesabımı Sil with confirmation and deletion texts (:251-284 vs :388-478), marketing consent POST user-consents with mobile payload (:118 vs :120-131), DELETE users/delete-account (:170 vs :212). Blocked list GET/DELETE kullanici-engelleri (engellenenler/page.tsx:13,42 vs :63). Evidence: handoff 2026-12-19 Worker Profile P13-P16 (live consent save/restore, export scoped), WEB2_REVIEW_FOR_AGENT.md:78 work/account/browser.cjs 16/16 and browser2.cjs (AI consent + marketing PUT/POST).
- **Uç noktalar:** mostly yes — user-consents GET/POST, users/delete-account DELETE, kullanici-engelleri GET/DELETE same. Differences: Web2 reads privacy-profile (gizlilik/page.tsx:78) and /api/user/export instead of mobile users/me?populate=* + appointments + user-consents direct reads.
- **Duyarlı düzen:** single-column settings (readable max width ~max-w-3xl) is correct for tablet/desktop; optionally two-column sections at xl. Web2 today at 1366: AccountPage max-w-3xl centered column — acceptable for a settings screen.
- **Kalanlar:**
  - [x] 'Engellenen Kullanıcılar' is an inline list with per-row 'Kaldır' on mobile (PrivacySettings.tsx:306-345); Web2 shows only a link row to a separate page /profilim/engellenenler (gizlilik/page.tsx:232-233)
  - [x] Data export: mobile builds the JSON client-side from users/me?populate=*, appointments (limit 100, vehicle+service) and user-consents (:148-156); Web2 calls its own /api/user/export (gizlilik/page.tsx:140) — verify field-for-field same content
  - [ ] Mobile location-consent handling (location_consent_manual / clearing cached location, :105-116) has no web equivalent (browser geolocation permission) — document as native-only — 2026-12-25 karar: B: konum izni kaydı native-only (E29-03)
  - [x] Web2 adds an extra 'KVKK aydınlatma metni' link and footer KVKK Kurulu complaint note (:275,291) — web extra, keep or remove per decision

### E30 — ProfileTab (customer menu) (app/(tabs)/ProfileTab.tsx:693-789)

- **Web2:** /profilim (src/app/profilim/page.tsx + src/lib/profileMenu.ts)
- **Durum / efor:** partial / M
- **Hazır olanlar (kanıt):** The menus match item for item. Customer: GENEL (Profili Düzenle, Araçlarım, TamirHanem Cüzdan only when payments are on) and GEÇMİŞ VE FAVORİLER (Favori [Oto Yıkama] Servislerim, Geçmiş Ödemelerim only when payments are on, Geçmiş Randevularım, Geçmiş Tekliflerim only outside car_wash, Yorum ve Beğenilerim, Soru ve Yanıtlarım). Shared: AYARLAR VE DESTEK (Bildirimler, Yardım Merkezi, Bize Ulaşın, Gizlilik ve Veri (KVKK), Yasal Dokümanlar). Owner: İŞLETME and MÜŞTERİLER follow the mobile arrays at 291-322 (profileMenu.ts:63-114 vs ProfileTab.tsx:693-789). Also matching: the guest banner, guest login-required prompt, ÇIKIŞ YAP plus confirm dialog (page.tsx:118-143,320-326 vs ProfileTab.tsx:782-830) and subtitle logic 'Oto Yıkama Servisi' / phone / 'Standart Üye' / 'Giriş yapın ve avantajları keşfedin' (page.tsx:158 vs 655-660). Handoff: WEB2_AGENT_HANDOFF.md:222, WEB2_REVIEW_FOR_AGENT.md:37 (checked by code comparison only).
- **Uç noktalar:** Menu: yes (no endpoints). Avatar upload: no. Mobile uses POST /upload plus PUT /users/:id or /services/:id from ProfileTab; web has no upload on /profilim. Web-only calls: /api/user/stats, /api/mobil?path=app-config (paymentMode, equivalent to mobile hidePaymentMenus), /api/legal/versions.
- **Duyarlı düzen:** Phone: single column like mobile. Tablet and desktop: header card spanning the full width, then menu sections in a 2-column grid (GENEL + GEÇMİŞ left, AYARLAR right) at about max-w-5xl. Today at 1366 px Web2 renders one centred max-w-3xl (768 px) column with lg:pl-16 (page.tsx:164-165), i.e. a narrow phone-like column.
- **Kalanlar:**
  - [x] Header block differs. Mobile has a curved yellow gradient header with back button, title 'Profilim' / 'İşletmem', subtitle 'Hesabınız ve ayarlarınız' / 'İşletme bilgileri ve ayarlar', and a notification-settings bell button (ProfileTab.tsx:594-622). Web has a card with a letter avatar and a Crown badge, and no title, subtitle or bell (page.tsx:168-191).
  - [x] Avatar: mobile shows the real photo (user avatar or service ProfilePicture), and tapping it opens the profile-image modal: camera or gallery → POST /upload → PUT /users/:id {avatar} or PUT /services/:id {ProfilePicture} (ProfileTab.tsx:624-651,443-490). Web shows a letter-only avatar with no tap action (page.tsx:174-176). The avatar can only be edited at /profilim/duzenle.
  - [x] Web-only stats tiles RANDEVU / TAMAMLANAN / PUAN / BAKİYE and E-POSTA / TELEFON cards (page.tsx:194-228; handoff 1005 says they were kept deliberately). Not on mobile.
  - [x] Web-only ServiceModePicker (page.tsx:231) and web-only 'DİĞER' section (profileMenu.ts:47-60). Not on mobile.
  - [x] Missing for owners: the 'Çalışma saatleriniz tanımlı değil — Tanımlanana kadar servisinize randevu alınamaz. Ayarlamak için dokunun.' banner above the sections, linking to EditWorkingHours (ProfileTab.tsx:670-690).
  - [x] 'Yasal Dokümanlar' is an inline accordion on web (page.tsx:273-310). Mobile pushes the separate /(user)/LegalPolicies screen (ProfileTab.tsx:779).
  - [x] Missing footer: brand signature with logo, 'Tamirhanem' and app version (ProfileTab.tsx:800-806).
  - [ ] Missing 'Çevrimdışı Mod' badge (ProfileTab.tsx:661-665); low priority on web. — 2026-12-25 karar: B: web çevrimdışı önbellek almıyor (E30-16)

### E31 — ProfileTab (owner İşletmem menu) (app/(tabs)/ProfileTab.tsx:277-322, 726-762)

- **Web2:** /profilim (owner) + /isletmem?bolum=ayarlar#…
- **Durum / efor:** partial / M
- **Hazır olanlar (kanıt):** Web2 src/lib/profileMenu.ts:66-90 matches the mobile settingsList (ProfileTab.tsx:291-320) one to one. İŞLETME: Servis Bilgileri, Hizmetler ve Fiyatlar (wash only), Servis İmkanları, Çalışma Saatleri, Kapalı Saatler (wash only), Personel/Teknisyen Yönetimi. MÜŞTERİLER: Geçmiş Randevular, Geçmiş Servis Teklifleri (non-wash only), Servis İndirimleri, Müşteri Yorumları, Soru ve Yanıtlarım. AYARLAR VE DESTEK has the same 5 items (profileMenu.ts:35-44). The anchor targets exist: Settings.tsx:196 (details id=bilgiler/fiyatlar/imkanlar via form()), :506 saatler, :511 and ServiceDiscounts.tsx:264 indirimler, isletmem/page.tsx:197 yorumlar, :200 personel, :207 kapali. The owner subtitle 'Oto Yıkama Servisi' matches (profilim/page.tsx:158 = mobile :656). ÇIKIŞ YAP with a confirm dialog (profileMenu.ts:28-32). Test: scripts/profile-menu.test.cjs.
- **Uç noktalar:** yes for the menu. It is static navigation; the data comes from users/me?populate=services as on mobile. The working-hours warning on mobile reads the service's working_hours. Web /profilim does not make this request.
- **Duyarlı düzen:** Phone: a single column of menu cards. Tablet/desktop: a grid-2 of sections (İŞLETME | MÜŞTERİLER, with AYARLAR VE DESTEK below) or list+detail (menu on the left, the selected /isletmem section on the right). At 1366px Web2 today is a single max-w-3xl column centred on the page (profilim/page.tsx:164-165), effectively a narrow phone column.
- **Kalanlar:**
  - [x] The working-hours warning banner is missing on the owner profile: 'Çalışma saatleriniz tanımlı değil — Tanımlanana kadar servisinize randevu alınamaz. Ayarlamak için dokunun.' (mobile ProfileTab.tsx:672-688). Web shows a similar warning only on the /isletmem dashboard (panelRules.ts:330, PanelDashboard.tsx:27).
  - [x] The header title and subtitle are missing: 'İşletmem' / 'İşletme bilgileri ve ayarlar' (mobile :613-614). Web shows a name card instead (profilim/page.tsx:168-190).
  - [x] The header notification-settings bell button is missing (mobile :616-618 → NotificationSettings).
  - [x] Avatar photo with the camera badge and the profile photo modal is missing (mobile :624-646). Web shows only the initial letter (profilim/page.tsx:174-176).
  - [ ] Web has extra blocks that mobile does not have: RANDEVU/TAMAMLANAN/PUAN/BAKİYE stats (profilim/page.tsx:193-206), e-mail and phone cards (:209-228), the 'DİĞER' web-only section (profileMenu.ts:47-62, which for owners includes Profili Düzenle, Randevularım, Gelen Bildirimler, Engellenen kullanıcılar, İletişim) and a ServiceModePicker that also appears for owners (:230). Decide whether to keep these as web-only features. — 2026-12-25 karar: B: istatistik ve e-posta/tel kartları, ServiceModePicker, sahipte DİĞER kaldırıldı (E30-03, E31-06)
  - [x] Mobile opens a separate screen for each menu item. Web opens a <details> accordion section on /isletmem?bolum=ayarlar (Settings.tsx:196). The flow is different: each item lands on an anchor on one long page.
  - [ ] The 'Çevrimdışı Mod' badge and the version signature are missing (mobile :658-662 and :800+). — 2026-12-25 karar: C: Çevrimdışı Mod rozeti yok (sürüm imzası var)

### E32 — QuestionsAndAnswers (app/(user)/QuestionsAndAnswers.tsx)

- **Web2:** /profilim/sorular, /isletmem/sorular (both render src/components/shared/Questions.tsx)
- **Durum / efor:** partial / S
- **Hazır olanlar (kanıt):** Endpoints and the role switch match: questions/service-questions for owners and questions/my-questions for customers (mobile :322 = Questions.tsx:56), POST questions/ask (:429 = :101) and PUT questions/:id/answer (:482 = :100). Search placeholder 'Soru, servis veya müşteri ara...' is identical (:927 = :125). Filters Tümü / Yanıtlananlar / Bekleyenler (:941-943 = :12). Status 'Yanıtlandı' / 'Bekliyor' and the answer block 'Yanıt'. Ask flow: service search ('Servis ara...') plus 'Sorunuzu detaylı bir şekilde yazın...'. Ask is gated to wash mode (questionCatalog). question-rules.test.cjs; dead-control crawl covered /profilim/sorular and /isletmem/sorular (handoff:216).
- **Uç noktalar:** yes for the core calls (my-questions, service-questions, ask, answer). Mobile-only header-card calls are missing on web: /users/me?populate=* and /services/:id?populate=ProfilePicture.
- **Duyarlı düzen:** single-column (readable max width). The list stays one column; on desktop the Profil Özeti and stats could sit in a left side column (list+detail, 1/3 + 2/3). At 1366 px Web2 renders a single max-w-3xl column (AccountPage.tsx:30).
- **Kalanlar:**
  - [x] Yıkama dışı modda mobil hizmet kataloğunu `/services?...pageSize=1000` listesinden okur; Web2'de bu yol `/api/mobil` izin listesinde yok. Mevcut mobil ucu izin listesine ekle (yeni backend değil).
- [x] Title: mobile 'Soru ve Yanıtlarım' with subtitle 'Oto yıkama soru ve yanıtlarınız' or 'Tüm soru ve yanıtlarınız' (:841). Web uses 'Sorular ve Yanıtlar' with a different subtitle (Questions.tsx:119).
  - [x] The 'Profil Özeti' card is missing (:880-918): the service ProfilePicture or user avatar, the display name, 'Servisime Gelen Sorular' or 'Sorularım ve Yanıtlarım', and a stats row Soru / Yanıtlandı / Bekliyor. Web shows counts only inside the filter chips. Mobile also calls /users/me?populate=* and /services/:id?populate=ProfilePicture (:263-274), which web does not.
  - [x] The 'Ara ve Filtrele' section card title and the search clear (x) button are missing (:922, 932-936).
  - [x] Mobile has a FAB 'Soru Sor' (:1029); web puts the button in the header and adds a 'Yenile' button.
  - [x] Ask modal: mobile has 'Servis Seçin:' and 'Sorunuzu yazın:' labels, a separate 'Servis Seç' sheet, and 'Vazgeç' / 'Gönder' (:1042-1143). Web has 'İptal' / 'Soruyu Gönder' and an inline list.
  - [x] Answer modal: mobile has 'Soru Yanıtla', 'Detaylı yanıtınız müşteriye bildirim olarak iletilir', a 'Soru' chip, the 'Yanıtınız' label, placeholder 'Soruya detaylı, profesyonel bir yanıt yazın...', and 'Vazgeç' / 'Yanıtı Gönder' (:1205-1274). Web has 'Yanıtla', 'Yanıtınızı yazın...' and 'İptal'.
  - [x] Mobile shows a 'Bir Hata Oluştu' / 'Tekrar Dene' error state (:819-823); web shows an inline alert with no retry button besides Yenile.
  - [x] Service catalog for asking: mobile /services?populate=ProfilePicture&pagination[pageSize]=1000&sort=name:asc plus the type filter (:375). Web uses questionCatalog(). Confirm it is the same query.

### E33 — Root _layout + index (splash, checkInitialRoute)

- **Web2:** / (landing) + LoginModal.finishLogin -> /hizmet-sec | /isletmem; IntroModal
- **Durum / efor:** partial / S
- **Hazır olanlar (kanıt):** Mobile app/_layout.tsx:250-293 and app/index.tsx:11-32: authenticated (jwt+userId+userType=authenticated) -> ServiceTypeSelection; not seen onboarding -> Onboarding; seen but guest -> ServiceTypeSelection. SignIn.tsx:470-571: owner with 1 service -> service-type tab (CarWashHome), several -> service picker modal, customer -> ServiceTypeSelection. Web2 matches the post-login part: LoginModal.tsx:112-133 resolveLogin/finishLogin -> loginBusiness auto-select or a business choice list (LoginModal.tsx:565) -> /isletmem, customer on bare / -> /hizmet-sec; IntroModal.tsx:335-417 = mobile Onboarding (seen flag, step resume, service-flags deck, guest -> /hizmet-sec, login/register opens the modal). Handoff 2026-12-19 'intro last slide' entry has Chrome evidence (seen flag stored, login modal opened). /hizmet-sec page.tsx:177 sends owners to /isletmem.
- **Uç noktalar:** yes for login: both call account/users/me with services to decide business selection (Web2 api('account') -> /users/me). Startup routing uses no endpoint in either app (local storage only).
- **Duyarlı düzen:** other: the startup decision is routing only, with no layout. `/` is a full-width marketing landing at 1366 px. /hizmet-sec uses responsive cards (min-h-36 md:min-h-44).
- **Kalanlar:**
  - [x] Web2 `/` (src/app/page.tsx:12-27) always shows the marketing landing (Hero, Categories, ... CTA). It does not do the mobile startup redirect: when a session already exists, `/` should send customers to /hizmet-sec and owners to /isletmem (mobile _layout.tsx:276-280, index.tsx:21-23). Today only a fresh login on bare `/` redirects (LoginModal.tsx:120).
  - [ ] An anonymous visitor who has already seen the intro gets the landing page. Mobile sends that visitor to ServiceTypeSelection (_layout.tsx:287-289). If the landing page stays for SEO, mark this as an intended web difference. — 2026-12-25 karar: B: landing yalnız misafire (D3b)
  - [x] Mobile's stored-session check requires userType==='authenticated' and does not treat a guest token as logged in. Web2 today: th_user is written only at sign-in/sign-up (LoginModal finishLogin, the OTP and social registrations); a guest JWT lives in th_guest and is never a session — token() reads th_user only (src/lib/mobil.ts; scripts/guest-quota.test.cjs). — 2026-12-25 karar: misafir hesabı web'de OLACAK (th_guest, ensureGuest; 7 gün geçerli, sonraki etkileşimde yenilenir)
  - [ ] No splash/ActivityIndicator equivalent (index.tsx:44-48). That is acceptable on web, but confirm it is intentional. — 2026-12-25 karar: B: ilk boyama sayfanın kendisi (E33-11)

### E34 — SaatKapatma (app/(user)/SaatKapatma.tsx)

- **Web2:** /isletmem?bolum=ayarlar#kapali
- **Durum / efor:** partial / M
- **Hazır olanlar (kanıt):** Web2 src/app/isletmem/PanelClosedHours.tsx and isletmem/page.tsx:53, 100-108 and 207-220 match these business rules: 30 days ahead (nextDays), the working-hours range of the chosen day (dayRange: 24/7, isOpen=false → 'Bu gün çalışma saatlerinizde kapalı görünüyor; zaten randevu alınamaz.', default 08:00-20:00, close<=open → 24:00, mobile :52-62), start and end options in 30-minute steps (end > start), 'Tüm günü kapat', a 120-character note, the button text 'HH:MM–HH:MM arasını kapat' / 'Saat aralığı seçin', grouping by date, 'Kapalı saatleriniz', the empty text, blockLabel ('#id numaralı randevu için' / note / 'Elle kapatıldı'), the 'Aç' confirm with the same question text, the zatenKapali notice. Endpoints: saat-kapatmalari/benim, POST saat-kapatmalari, DELETE saat-kapatmalari/:id, and service working_hours. The list is not shown empty before the hours and closure records load (handoff :771 / review :579 compares mobile :47-133 and :151-263). Test: scripts/business-panel.test.cjs (panelRules).
- **Uç noktalar:** yes. Both use GET saat-kapatmalari/benim (web adds ?service=id), POST saat-kapatmalari {tarih, baslangic, bitis, aciklama}, DELETE saat-kapatmalari/:id, and GET services/:id with working_hours.
- **Duyarlı düzen:** On tablet/desktop a grid-2: the 'Saat kapat' form on the left, the 'Kapalı saatleriniz' list on the right. The day chips can be a wrapping 7-column calendar grid. On phone: chip rows as on mobile. At 1366px Web2 today is a single max-w-3xl column inside the max-w-6xl panel (isletmem/page.tsx:148 and :195) that uses selects.
- **Kalanlar:**
  - [x] Day picker: mobile uses horizontal day chips (day name, date and month, selected in yellow, a red dot on days with closures, SaatKapatma.tsx:152-166). Web uses a <select> with a ' · kapalı saat var' suffix (PanelClosedHours.tsx:26-41).
  - [x] Start and end: mobile uses horizontal rows of time chips (:171-192). Web uses <select> dropdowns (:61-84). End is not hidden until a start is chosen; it is only disabled.
  - [x] The info card text differs. Mobile: 'Saatleriniz, siz kapatmadıkça randevuya açıktır. Kapattığınız aralığa müşteriler randevu alamaz; mevcut randevularınız etkilenmez.' (:140-145). Web: 'Kapattığınız saatlerde yeni randevu alınamaz. Mevcut randevularınız etkilenmez.' (:24) and it has no yellow info-card style.
  - [x] The section title 'Saat kapat' and the card frame are missing (mobile :147). The header 'Kapalı Saatler' / 'Randevu alınmayacak saatler' subtitle is missing (:136).
  - [x] The note label and placeholder differ. Mobile: 'Not (isteğe bağlı, yalnız siz görürsünüz)' with 'Örn. telefonla gelen müşteri, öğle arası' (:194-202). Web: 'Açıklama (isteğe bağlı)' (:98).
  - [x] The success message differs. Mobile: '<D MMMM dddd> HH–HH arasına randevu alınamaz.' with the title 'Saat kapatıldı' (:93-98). Web shows a generic 'Saat kapatıldı.' (page.tsx:107-108). The error titles 'Kapatılamadı'/'Açılamadı' also differ.
  - [x] List rows: mobile uses a card per day with a lock icon, the time and a subtitle on two lines, and a separate 'Aç' button (:226-247). Web shows a single-line <p> with an underlined 'Aç' (PanelClosedHours.tsx:107-118). The empty state's green icon card is also missing (:213-221).
  - [x] Route: mobile has a separate screen. Web has a section inside the /isletmem?bolum=ayarlar page (#kapali). Accepted, but there is no own back/header flow.

### E35 — service-detail (app/(screens)/service-detail.tsx)

- **Web2:** /servis-ara/[id] (src/app/servis-ara/[id]/page.tsx + components/service-search/ServiceCampaigns.tsx, BookingAccess.tsx)
- **Durum / efor:** partial / L
- **Hazır olanlar (kanıt):** Behaviour parity work credited: booking state like getServiceBookingInfo, ornek_isletme badge/note, hours label, Soru Sor modal via questions/ask (page.tsx:1184-1222 vs mobile :2011-2068), reviews with author block and Bildir/Engelle via icerik-bildirimleri, gallery, wash-home campaigns filtered to the business with eligibility hints and click tracking POST wash-home-campaigns/:id/click (page.tsx:205-215,364; mobile :373), general Kampanyalar window with Bearer like mobile :376 (ServiceCampaigns.tsx, handoff 2026-12-21), favourite check/toggle with token (page.tsx:231-320 vs :515-640), 'Randevu Oluşturulamıyor' + 'Hesap Değiştir' for owner accounts (BookingAccess.tsx:27,38 vs :2102-2129), api/services/[id] populate fix for working_hours/gallery (handoff 2026-12-19). Tests: scripts/service-detail.test.cjs, service-detail-wash.test.cjs, discovery.test.cjs, discovery.browser.cjs, inbox.browser.cjs --general-campaigns (390/1366).
- **Uç noktalar:** mostly yes — services/:id (populate gallery, ProfilePicture, categories, working_hours), ratings by service, wash-home-campaigns/grouped, campaigns (Bearer), favorites GET/POST/DELETE, questions/ask, wash-home-campaigns/:id/click. Web2 goes through its own /api/services/[id], /api/favorites, /api/campaigns proxies; mobile only fetches service/ratings/campaigns when a token exists (:374-376) while Web2 serves guests too (web-only SEO page, keep).
- **Duyarlı düzen:** list+detail / grid-3: phone single column with mobile tab order; tablet 2 columns; desktop main content col-span-2 + sticky side card (booking, hours, location). Web2 today at 1366: section-container max-w-7xl with lg:grid-cols-3 (page.tsx:501) — wide layout already present; content/tab mapping is what diverges.
- **Kalanlar:**
  - [x] Tab structure differs: mobile tabs Genel Bakış / Hizmetler / Yorumlar / Fotoğraflar (service-detail.tsx:1166-1200); Web2 tabs Hizmetler / İmkanlar / Yorumlar / Hakkında (page.tsx:762-764) and Fotoğraflar is a separate always-visible card (:745)
  - [x] Genel Bakış tab content missing as a unit: rating summary box jumping to reviews (:1277), 'Popüler hizmetler' with 'Tüm fiyatlar ›' (:1310-1325), 'Olanaklar' 12-item amenity grid (:1256-1267,1338), 'Konum' with mini map + 'Yol tarifi' (:1355-1384), 'Çalışma saatleri' incl. 'Her gün' collapse (:1395-1399), 'Müşteriler ne diyor?' review teaser (:1419-1420)
  - [x] Hero quick-action row missing: 'Tüm Markalar' vehicle badge scrolling to vehicles section, 'Yol Tarifi', 'Kampanyalar' buttons (:1095-1140); Web2 has Randevu Al / Soru Sor / Favori / Paylaş button grid (page.tsx:573-597, Paylaş is web-only)
  - [x] Hizmetler tab extras missing: 'Hizmet Alanları' and 'Desteklenen Araçlar' ('Servis tüm araç markalarına hizmet veriyor' / 'Desteklenen araç bilgisi bulunmuyor') sections (:1576-1623); price list header 'Oto Yıkama Fiyat Listesi' + 'KDV Dahil' badge (:1451,1545) vs Web2 'Fiyat Listesi (KDV dahil)' (:694)
  - [x] 'Mevcut İndirimler' discount picker sheet before booking with 'EN UYGUN' badge and 'Devam Et' (service-detail.tsx:2160-2490) not present; Web2 shows 'Aktif Kampanyalar' list with per-campaign 'Randevu Al' links (page.tsx:611-652)
  - [x] Campaign detail sheet (Açıklama / Katılım Şartları / Geçerli Hizmetler / Tamam, :2381-2431) — Web2 uses /firsatlar/kampanya/[id] page instead; verify same fields
  - [x] 'Onaylı' verified badge (:1053) not found in Web2 detail

### E36 — ServiceDiscounts (non-wash) (app/(user)/ServiceDiscounts.tsx)

- **Web2:** /isletmem?bolum=ayarlar#indirimler (src/app/isletmem/ServiceDiscounts.tsx, used when service_type !== 'car_wash', Settings.tsx:510)
- **Durum / efor:** partial / M
- **Hazır olanlar (kanıt):** CRUD and rules match. List filtered by service (mobile :283 = proxy route.ts:137), POST/PUT/DELETE service-discounts (:363/426/454 = ServiceDiscounts.tsx:246-248). Status Pasif / Yakında / Süresi Doldu / Aktif (:553-556 = :56-61). Card shows title, %/TL value, 'Öne çıkan', dates and 'N görüntüleme · N tıklama' (:559-646 = :276-284). Form fields: title, description, category search, discount type, value, original price with the 'İndirimli Fiyat' preview, start/end, GEÇERLİ ARAÇLAR all / service_vehicles / custom, then brand → model (:887-1227 = :164-210). Evidence: 53/53 API and 9/9 UI tests (service-discounts.test.cjs, service-discounts.browser.cjs). WEB2_REVIEW_FOR_AGENT.md:874 says the real business Chrome run was not completed, so there is no full visual acceptance.
- **Uç noktalar:** mostly. service-discounts GET (filters[service][id]) and POST/PUT/DELETE match through /api/user/service-discounts with an ownership check. Catalog differences: categories populate=icon vs fields=name; arac-datasi (mobile) vs arac-dataveri (web).
- **Duyarlı düzen:** Phone: one column of discount cards with the form as a full-screen sheet. Tablet/desktop: grid-2 of cards, with the editor as a side panel or a centered max-w-2xl dialog. At 1366 px Web2 renders a single-column section inside the Settings column (max-w-3xl), with the editor inline above the list.
- **Kalanlar:**
  - [x] Header: mobile 'Servis İndirimlerim' / 'İndirimlerinizi yönetin' (:699). Web uses an h2 'Servis indirimleri'.
  - [x] Stats row Toplam / Aktif / Görüntüleme (:706-720) is missing.
  - [x] Empty state: mobile 'Henüz indirim eklenmemiş' / 'Sağ alttaki butona basarak başlayın' with a FAB (:742-743). Web says 'Henüz indirim oluşturmadınız.' and has a header 'Yeni indirim' button.
  - [x] Delete: mobile shows the modal 'İndirimi Sil?' / 'Bu işlem geri alınamaz. Devam etmek istiyor musunuz?' with Vazgeç / Sil (:1284-1291). Web uses window.confirm with different text (ServiceDiscounts.tsx:240).
  - [x] Success messages: mobile 'İndirim başarıyla oluşturuldu!' / '…güncellendi!' / 'İndirim silindi.' (:379/442/464). Web says 'İndirim kaydedildi.'
  - [x] Brand and model pickers: mobile has bottom sheets 'Marka Seç' ('İndirim geçerli olacak markaları seçin') and 'Model Ayarla' ('Her marka için model seçin veya tüm modelleri bırakın', 'veya belirli modeller seçin', Tamam) (:1305-1546). Web uses an inline checkbox list.
  - [x] Form labels: mobile uses uppercase labels with '*' (İNDİRİM BAŞLIĞI *, KATEGORİ *, İNDİRİM TİPİ *) and placeholders 'Örn: Yaz Kampanyası', 'İndirim detaylarını yazın...', 'Örn: 500', 'Kategori ara...'. Web uses plain labels with no placeholders.
  - [x] Validation copy differs. Mobile: 'Lütfen başlık, kategori ve indirim değerini doldurunuz.' Web: 'Başlık ve geçerli bir kategori seçimi gerekli.'
  - [x] Endpoint name: mobile calls arac-datasi/unique-brands and arac-datasi/models/:brand (:226, 246); the web proxy calls arac-dataveri/* (route.ts:132). Confirm which Strapi route is live; the mobile one may be a typo.
  - [ ] Mobile categories use /categories?populate=icon (:212); web uses /categories?fields[0]=name (route.ts:125), so there is no icon. — 2026-12-25 karar: B: kategori ikonu mobilde de çizilmiyor (E36-12)

### E37 — ServiceRating (app/(user)/ServiceRating.tsx)

- **Web2:** /isletmem?bolum=ayarlar#yorumlar (src/app/isletmem/BusinessRecords.tsx kind='reviews', page.tsx:197-199)
- **Durum / efor:** partial / S
- **Hazır olanlar (kanıt):** The 'Müşteri Yorumları' title matches (mobile 401, BusinessRecords.tsx:68). Average /5, total count and 5→1 per-star counts are computed from the same ratings collection. Each review shows the reviewer name (name+surname, falling back to username), value/5, comment and date. Owner notifications of type 'rating' deep-link to #yorumlar (lib/notification-actions.ts:64). The handoff notes that the PanelDashboard 'Tüm yorumlar' link and the numeric average/distribution are kept (review chunk 'Yorumlar ve Sorular'). Tests: scripts/review-checks.test.cjs, rating-rules.test.cjs, profile-menu.test.cjs.
- **Uç noktalar:** Partly. Mobile: GET /services/:id?populate=ProfilePicture and GET /ratings?filters[service][id][$eq]=:id&populate[user][populate][0]=avatar&populate[appointment][populate][user][populate][0]=avatar&sort=createdAt… (141-152). Web: business-reviews/:id/:page mapped in api/mobil/route.ts:257 to ratings?filters[service][id][$eq]=…&populate[user] (name, surname, username, avatar)&sort=id:desc&pageSize=100 (same collection). Diff: web does not populate appointment.user for the name and avatar fallback, sorts by id instead of createdAt, and fetches no service header. Web adds POST kullanici-engelleri and the report endpoint.
- **Duyarlı düzen:** Phone: single column (service card, stats, then the list). Tablet/desktop: list+detail or a stats sidebar beside a grid-2 review list. Today at 1366px it is one panel inside the max-w-3xl İşletmem settings column (page.tsx:195-199).
- **Kalanlar:**
  - [x] Header 'Servis Değerlendirme' / 'Hizmet puanlaması' (mobile 492) is missing. Web embeds this as a section of İşletmem.
  - [x] Service info card with photo, name and map-marker location (mobile 328-356) is missing.
  - [x] Stats block: mobile shows the large average via formatRatingValue, rounded star icons, 'N Değerlendirme' and gradient distribution bars '5 ⭐ ▓▓ (n)' (357-398). Web shows text lines 'Ortalama: x.x/5', 'N yorum', 'n / 5: k' (BusinessRecords.tsx:68).
  - [x] Review card: mobile has an avatar image or gradient initial, a date+time stamp (dd.MM.yyyy HH:mm) and a 5-star row (227-300). Web has no avatar or stars and shows the date only (createdAt.slice(0,10)).
  - [x] Reviewer name fallback: mobile falls back to appointment.user, display_name, firstName and the email prefix (232-243). Web personName uses only name/surname/username, then 'Müşteri'.
  - [ ] Empty state 'Henüz Değerlendirme Yok' and error 'Tekrar Dene' (mobile 413, 469): web shows 'Kayıt bulunamadı.'. — 2026-12-25 karar: B: yıldız süzgeci kaldırıldı (mobilde yok)
  - [x] Web-only additions not in mobile ServiceRating: the star filter <select>, ReportReview and 'Kullanıcıyı engelle' (POST kullanici-engelleri). Confirm whether mobile exposes these elsewhere (for example on the review moderation screen) before keeping them.

### E38 — ServiceTypeSelection (app/(auth)/ServiceTypeSelection.tsx)

- **Web2:** /hizmet-sec (src/app/hizmet-sec/page.tsx)
- **Durum / efor:** partial / S
- **Hazır olanlar (kanıt):** The business logic matches. The grid order is the same as mobile ORDERED_SERVICE_TYPES (mobile 593-595): car_wash as the large card with check and AKTIF badge, then industrial/roadside, then car_rental/insurance/all. Disabled types get a 'Yakında' badge and open the waitlist; mobile POST /hizmet-bekleme at 2371 maps to web ServiceWaitlist. Search results use the same groups (mobile 1931-1961 = web page.tsx:111-136: Hizmet türleri, Oto yıkama hizmetleri, Servisler, Randevularım, Araçlarım, Kampanyalar). The selection is re-verified before saving (page.tsx:152-178, refresh plus outageModes). The slider goes to Fırsatlar, or to Kazanç for owners; this matches mobile 330, where router.push('/(tabs)/Campaigns') opens Kazanç for an owner. Handoff evidence: WEB2_AGENT_HANDOFF.md:1201 and 1229 and WEB2_REVIEW_FOR_AGENT.md:1037 compare against mobile 217-285, 1302-1680 and 1687-1734. Tests: scripts/selection.test.cjs, selection.browser.cjs, business-selection.test.cjs.
- **Uç noktalar:** Partly. Both use hizmet-bekleme (GET/POST), service-flags (through useServiceMode) and assistant/chat (through AssistantChat). The slider and search data go through Web2 aggregation proxies (/api/home?kind=slides|categories|directory|search|rounds, /api/user/appointments, /api/user/vehicles, /api/campaigns). I did not trace each proxy to the exact mobile Strapi query in this audit; the handoff says they were compared.
- **Duyarlı düzen:** Single column with a readable max width on phones. On tablet and desktop the 3-column service grid should be able to widen (for example 4-6 columns, or the slider beside the grid). At 1366px Web2 renders a narrow max-w-3xl (768px) centered column (page.tsx:179) with the bottom tab bar still visible, so it looks like a phone column.
- **Kalanlar:**
  - [x] Header: mobile 2085-2100 shows a logo, 'Merhaba 👋' and 'Hangi hizmeti arıyorsunuz?'. Web page.tsx:181 shows only the h1 'Hizmet seç'.
  - [x] Assistant entry: mobile 2103-2130 has a Lottie bot icon with a 'Nasıl yardımcı olabilirim?' welcome tooltip and an inline floating bubble (2190-2290) that calls /assistant/chat and routes actions (1773-1870). Web page.tsx:182 and 222 use a text 'Asistan' button that opens a Modal with AssistantChat. The bubble and tooltip are missing.
  - [x] Background: mobile 2150 wraps the slider and grid in an ImageBackground (typeback.png). Web has none. — 2026-12-25 karar: C: typeback.png arka plan deseni yok (şartname E38-5 açık) — 2026-12-25: yapıldı (src/app/(panel)/hizmet-sec/page.tsx:213-214, public/typeback.webp 1024x1024 66 KB; yalnız Hizmetlerimiz bölümünün arkasında)
  - [ ] Slider: mobile PremiumSlider has parallax and full width. Web Slider is a rounded card; acceptable, but the visuals differ. — 2026-12-25 karar: B: slider görünümü (E38-8)
  - [x] Search placeholder casing differs: mobile 2136 'Hizmet, Servis veya Kampanya Ara...', web page.tsx:187 'Hizmet, servis veya kampanya ara'.
  - [x] The main card subtitle 'Premium Parlaklık' is hard-coded in web page.tsx:211. Check it against the mobile SERVICE_TYPE_CONFIGS subtitle.

### E39 — ServisPaneli (owner Panel tab, components/servisPaneli/ServisPaneli.tsx + BugununAkisi/DonemMenusu/OneriKarti/IsletmeKurulumu/HazirKutlama)

- **Web2:** /isletmem?bolum=panel (src/app/isletmem/page.tsx + PanelDashboard.tsx, PanelSetup.tsx, PanelExtras.tsx)
- **Durum / efor:** partial / M
- **Hazır olanlar (kanıt):** Business logic is largely ported: setup gate like IsletmeKurulumu (page.tsx:170-172 PanelSetup, ServisPaneli.tsx:590-594), completion celebration (page.tsx:121-135,176 vs HazirKutlama :920), suggestions card with per-service hide key panel_oneri_gizli_<id> (PanelExtras.tsx:41 vs ServisPaneli.tsx:486,740-748), warnings saat/fiyat/foto (PanelDashboard.tsx:83-91 vs :398-411), embedded 'Şimdi yapılacaklar' list = real appointment cards limited to 5 (AppointmentList.tsx:1434; handoff 2026-12-21 'gomuluListe'), Bugünün akışı with closed-hour rows, next/due/ongoing tags, tomorrow/week remaining (PanelDashboard.tsx:99-167 vs BugununAkisi), hakediş period remembered in panel_hakedis_donem (PanelDashboard.tsx:25,44-55 vs DonemMenusu), six quick actions in mobile order with same hints and question badge 9+ (PanelDashboard.tsx:71-78,219-230 vs :570-577), rating avg + 5..1 distribution + latest review + 'Tüm yorumlar' (:188-216 vs :849-897), 'Sayfam nasıl görünüyor?' (:236-244 vs :901-914). Evidence: handoff 2026-12-20 'İşletme paneli kısayolları' (work/quick-owner/verify.cjs grok 390/1366), scripts/business-panel.test.cjs, business-selection.test.cjs; 351->640 node tests.
- **Uç noktalar:** mostly yes — services/:id, appointments (selected service), saat-kapatmalari, business-settlements, business-reviews/ratings, questions unanswered count, technicians same as mobile via /api/mobil. Differences: panel bell list mobile GET /notifications (ServisPaneli.tsx:221) vs Web2 global /api/user/notifications-full; available toggle PUT services/:id only reachable from Settings in Web2.
- **Duyarlı düzen:** dashboard grid: phone single column like mobile; tablet grid-2; desktop grid-2/3 (summary strip 3-up, flow + list wide, earnings/satisfaction/quick actions side by side). Web2 today at 1366: max-w-6xl container with lg:grid-cols-2 (page.tsx:148, PanelDashboard.tsx:82) — wide layout already, but header/summary strip missing so top of page is a bare title + tab pills.
- **Kalanlar:**
  - [x] Header block missing: mobile yellow gradient header with logo, 'SERVİS PANELİ' label, business name, rating chip ('4,8 · N yorum'), open/closed chip with closing time 'Açık · 18:00', and bell with unread badge (9+) opening NotificationModal in place (ServisPaneli.tsx:608-654, 922-929); Web2 shows only <h1>{name}</h1> (page.tsx:149)
  - [x] Summary strip missing: three glass cards Bugün N randevu / Sizi bekleyen N işlem / {dönem} hakediş with inline period dropdown (ServisPaneli.tsx:657-690); Web2 puts Bugün/Sizi bekleyen inside the flow card (PanelDashboard.tsx:104-107) and the period as a <select> inside the Hakediş card (:173-182)
  - [x] 'Randevuya açık/kapalı' switch card with confirm and PUT services/:id {available} (ServisPaneli.tsx:413-444, 692-710) is not on the panel; it exists only in Settings (Settings.tsx:336)
  - [x] Kazanç card incomplete: mobile big 'Aktarım bekleyen' + '{dönem} hakediş' + 'Beklenen (N onaylı)' expected earnings from Onaylandı/İşlem Başladı/Araç Hazır with commission or 10% fallback (ServisPaneli.tsx:540-546, 791-821); Web2 Hakediş card has period + pending transfer only, no 'Beklenen (N onaylı)' (PanelDashboard.tsx:168-187); card title 'Hakediş' vs mobile 'Kazanç'
  - [x] Block order differs: mobile = warnings, Öneriler, Şimdi yapılacaklar, Bugünün akışı, Kazanç, Hızlı işlemler, Müşteri memnuniyeti, Sayfam; Web2 = PanelExtras(Öneriler) before warnings, then list, flow, Hakediş, Müşteri memnuniyeti, Hızlı işlemler (PanelDashboard.tsx:168-235)
  - [x] Web2 adds 'Personel ve saatleri düzenle (N)' link in quick actions (PanelDashboard.tsx:231-234) — not on mobile panel (keep only if user wants web extra)
  - [x] Rating-star rendering: mobile 5 star icons per latest review (:875-879), Web2 '★'.repeat and percent column (:205,209)
  - [x] Empty states differ: mobile 'Bekleyen işlem yok' card (:760-770) and 'Henüz yorum yok' explanatory card (:886-894); Web2 plain 'Henüz yorum yok.'
  - [x] Pull-to-refresh / 'Panel hazırlanıyor…' loading text (:714-718) vs 'Randevular yükleniyor…'
  - [x] 'Sayfam nasıl görünüyor?' opens /servis-ara/[id] (web) vs service-detail with preview params — OK, but mobile shows business logo thumbnail (:903-907)

### E40 — SignIn (app/(auth)/SignIn.tsx)

- **Web2:** LoginModal (open-login-modal event), src/components/shared/LoginModal.tsx
- **Durum / efor:** partial / S
- **Hazır olanlar (kanıt):** Same login fields and labels: 'Kullanıcı Adı'/'Kullanıcı adınızı girin', 'Şifre'/'••••••••', 'Şifremi Unuttum', 'Giriş Yap', 'Hesabın yok mu? Kayıt Ol' (mobile SignIn.tsx:621-694,721,786-788; web LoginModal.tsx:666-691,720-722,739-762). The mobile error mapping (blocked / not confirmed / too many / not found) is reproduced word for word in src/lib/authRules.ts:175-178 (mobile SignIn.tsx:407-418). Google, Facebook and Apple are present through SocialLogin.tsx:47-62, posting to /api/auth/social (LoginModal.tsx:300). Choosing between several businesses matches SignIn.tsx:447-512: one business is auto-selected, a stale saved choice reopens 'Servisinizi Seçin', a session-change guard exists, and an owner lands on /isletmem (LoginModal.tsx:112-132,558-569). Handoff evidence: WEB2_AGENT_HANDOFF.md:41,146,171; scripts/auth-lifecycle.browser.cjs, apple-login.browser.cjs, apple-social.test.cjs (untracked).
- **Uç noktalar:** Partial. Login: mobile AuthContext login hits Strapi /auth/local; web uses the /api/auth/login proxy, same Strapi target (not traced into the proxy). Social: /api/auth/social for Google/Facebook/Apple, equivalent. Service discovery: mobile /users/me?populate[services][populate]=ProfilePicture; web /users/me?populate=services (no ProfilePicture), which is a difference.
- **Duyarlı düzen:** Modal dialog: full-screen sheet on phone, centred max-w-md (448 px) dialog on tablet and desktop. Today Web2 renders a fixed inset-0 overlay with a max-w-md card at every width (LoginModal.tsx:530,547). At 1366 px this is a centred 448 px card, which is correct for an auth modal. On phone it should go full-bleed like the mobile screen.
- **Kalanlar:**
  - [x] The service picker shows only the name (LoginModal.tsx:562-568). Mobile also shows the ProfilePicture thumbnail or a business icon, the service-type icon and label, the location line and a chevron (SignIn.tsx:825-880). The /api/mobil 'account' path only asks for users/me?populate=services (api/mobil/route.ts:257-258), so ProfilePicture is never fetched.
  - [ ] After login a customer goes to /hizmet-sec only when the modal was opened on '/', otherwise stays on the page (LoginModal.tsx:119-120). Mobile always goes to ServiceTypeSelection (SignIn.tsx:501,508). This difference is intentional but undocumented. — 2026-12-25 karar: B: giriş sonrası hedef loginDestination (D3, web uyarlama)
  - [x] There is no 'Misafir olarak devam et' button (mobile SignIn.tsx:795, handleGuestContinue:566-569 → ServiceTypeSelection). On web only the modal's X closes it.
  - [ ] Missing success feedback: mobile shows 'Giriş Yapılıyor...' and then 'Giriş Başarılı! Hoş geldiniz, yönlendiriliyorsunuz...' for 1.2 s (SignIn.tsx:371-396). Web closes at once. — 2026-12-25 karar: B: başarı geri bildirimi düğme ilerlemesi (E40-6)
  - [ ] Missing network-error modal: mobile 'Bağlantı Hatası – İnternet bağlantınızı kontrol edip tekrar deneyin.' with 'Tekrar Dene' (SignIn.tsx:433-440,960). Not verified whether LOGIN_NETWORK_ERROR has the same text. — 2026-12-25 karar: B: ağ hatası penceresi bilinçli yapılmadı (E40-7)
  - [ ] Web-only 'Beni Hatırla' checkbox (LoginModal.tsx:709-716) is not on mobile. — 2026-12-25 karar: B: Beni Hatırla kaldırıldı (E40-8 önerisi)
  - [x] Mobile has separate SignIn and SignUp screens with the header 'Giriş Yap / Hesabınıza güvenle erişin' (SignIn.tsx:577-578). Web uses one modal with Giriş Yap / Kayıt Ol tabs (LoginModal.tsx:606-635). The structure differs, which is acceptable for web, but the subtitle is missing.
  - [ ] Mobile hides Facebook on iOS (SignIn.tsx:767). Web always shows it, which is fine for web; just noting it. — 2026-12-25 karar: B: Facebook iOS kısıtı native (E40-9)

### E41 — SignUp (app/(auth)/SignUp.tsx)

- **Web2:** LoginModal register tab + /api/auth/register, /api/auth/otp/send, /api/auth/referral
- **Durum / efor:** partial / M
- **Hazır olanlar (kanıt):** Web2 src/components/shared/LoginModal.tsx:143-523 and :768-990 already has the same fields as mobile: Ad/Soyad, username (min 5), phone 5XX, optional e-mail, birth date with the 18+ rule, password and repeat (min 6), all 4 consents (terms and kvkk required, explicit and marketing optional, :945-980, same as mobile SignUp.tsx:162-167), referral code with debounced live check and the 'X sizi davet etti!' message (:836-855, mobile :1318-1350), OTP step with resend (:984-990), and a welcome step with 'Aracımı Ekle' (:570-590). The endpoints match: register/route.ts:121 otp/verify, :133 auth/local/register (temp e-mail like mobile :100), :178 referrals/apply; otp/send/route.ts:23; referral/route.ts:14 referrals/validate/:code (mobile :692). Social login is in the register tab (:979). Handoff lines 92-103 (A1 A6-A11 A15-A19) and the scripts auth-rules.test.cjs, auth-lifecycle.browser.cjs, apple-social.test.cjs and apple-login.browser.cjs cover it.
- **Uç noktalar:** yes. Both use otp/send, otp/verify, auth/local/register, referrals/validate/:code and referrals/apply (on mobile apply runs via AuthContext; on web from register/route.ts:178). The post-registration vehicle step differs: mobile calls vehicles/check-plate and POST vehicles directly, web does this on the /profilim/araclar page.
- **Duyarlı düzen:** modal. Phone: full width. Tablet/desktop: a centred single-column card at max-w-md is acceptable for a sign-up form. Web today uses the same max-w-md, max-h-[92vh] scrolling modal at every width (LoginModal.tsx:547), so it is readable at 1366px. A wider layout is not required.
- **Kalanlar:**
  - [x] The form order is different. Mobile SignUp.tsx:1155-1360 goes Ad+Soyad row → Kullanıcı adı → Şifre+Şifre tekrar row → Telefon → 'Opsiyonel bilgiler ekle' toggle (photo, e-mail, referral) → Doğum Tarihi* → consents. Web LoginModal.tsx:836-980 puts the referral input first, always shows it, and goes Ad/Soyad → Kullanıcı Adı → Telefon → E-posta → Doğum → Şifre → Şifre Tekrar.
  - [x] The 'Opsiyonel bilgiler ekle / gizle' collapsible (mobile :1271-1285) is missing. Web always shows e-mail and referral.
  - [ ] Web has no profile photo picker ('Fotoğraf Ekle', mobile :1289-1300) during sign-up. — 2026-12-25 karar: B: mobilde seçilen fotoğraf yüklenmiyor (E41-3, web uyarlama)
  - [ ] Web adds a role chooser that mobile does not have ('Araç sahibiyim / Hizmet sağlayıcıyım' plus the 'Servis Başvurusu Yap' link, LoginModal.tsx:777-830). Decide whether to keep it as a web-only feature or remove it. — 2026-12-25 karar: B: rol seçici webden kaldırıldı
  - [x] Mobile has a 'Yeni Hesap Oluşturun' title with the logo (mobile :1150). Web uses tabs.
  - [ ] After sign-up, mobile opens an inline add-vehicle sheet: make, model, year and fuel pickers, plate with /vehicles/check-plate, km, POST /vehicles (mobile :314-660). Web redirects to /profilim/araclar?ekle=1 instead (LoginModal.tsx:523). The result is the same, but the flow is not 1:1. — 2026-12-25 karar: C: kayıt sonrası satır içi araç ekleme sayfası yok; ayrı sayfaya gidiyor
  - [x] Mobile has a placeholder-style input with an inline error under each field ('Ad en az 2 karakter olmalı', 'Şifreler eşleşmiyor', mobile :1185-1250). Web shows a single error at the top. Check this.

### E42 — Tab bar, 5 tabs with role labels (app/(tabs)/_layout.tsx:252-279, 636-654)

- **Web2:** MobileTabs (src/components/layout/MobileTabs.tsx)
- **Durum / efor:** partial / M
- **Hazır olanlar (kanıt):** Same 5 slots in the same order: Home, MyAppointment, Assistant (center), Campaigns, ProfileTab. Customer labels match mobile LABEL_MAP (Ana Sayfa / Randevular / Fırsatlar / Profil). Owner labels match ISLETME_LABEL_MAP (Panel / Randevular / Kazanç / İşletmem), MobileTabs.tsx:59-74. Owner icons follow the mobile grid/calendar/wallet/storefront set (LayoutGrid/CalendarDays/Wallet/Store). The appointment badge is capped at 99+ like mobile 141-146; it uses /api/user/appointments, a socket (appointmentEvents) and a 60s poll (handoff 390/447). The Kazanç tab opens the earnings view, as mobile Campaigns.tsx:568-570 swaps to OdemeTakibi for owners. Home goes to /oto-yikama or /hizmet-sec depending on car_wash being enabled (homeTarget), matching mobile 395-400. Tests: scripts/wash-entry.test.cjs and wash-entry.browser.cjs cover homeTarget.
- **Uç noktalar:** Yes for the badge (appointments by serviceId plus socket joinRoom against api.tamirhanem.net). The tab bar itself has no other endpoints.
- **Duyarlı düzen:** Phone: bottom bar like mobile. Tablet/desktop: should move to a side rail or top navigation and not a bottom bar. Today at 1366px the bar stays fixed at the bottom on panel paths (regex at MobileTabs.tsx:80-82), offset by lg:left-16, inside a centered max-w-3xl grid. It is hidden on other paths.
- **Kalanlar:**
  - [x] Center tab label: mobile RotatingBorderButton 237-244 shows 'TamirAsistan', and 'Hazır Mesajlar' when already on the assistant screen. Web MobileTabs.tsx:66 shows 'Asistan'.
  - [x] Center tab behaviour on the assistant page: mobile 383-391 toggles the quick-messages panel (setQuickMessagesOpen) instead of navigating. Web always links to /asistan.
  - [x] Center button visual: mobile uses an animated robot WebP with a rotating airound.webp border inside a yellow ring, on an SVG gradient bar with a center notch curve (mobile 300-330). Web uses a plain yellow circle with the lucide Bot icon on a flat bar. — 2026-12-25 karar: C: dönen airound çerçevesi yok, düz sarı daire (mobil app/(tabs)/_layout.tsx:206-219) — 2026-12-25: yapıldı (src/components/layout/MobileTabs.tsx:204-214, public/airound.webp mobil dosyası + public/airound-still.webp ilk kare; prefers-reduced-motion altında sabit kare, CSS dönüşü yok); airound.webp kurulu sharp 0.35.6 ile yeniden sıkıştırıldı: 1.142.394 → 669.196 B (-%41,4; 384 kare, gecikmeler ve loop aynı, alfa korundu, q30/alfa kayıpsız). <250 KB hedefi sharp ile ulaşılamadı: her 2. kare 343 KB (12 fps), q15 544 KB (yaylar belirgin incelir), küçük tuval daha büyük kodluyor; 1366 px'te çubuk gizliyken dosya indirilmiyor (scripts/step3-shots.browser.cjs E42)
  - [x] Active state: mobile draws a 64px active circle background behind the focused tab (circleBackground) and scales the icon. Web only colors the icon text-brand-500.
  - [x] Customer Randevular in car_wash mode: mobile 375-378 routes to CarWashMyAppointments. Web always uses /profilim/randevular. Probably equivalent, but verify that the wash-specific list is the one rendered.
  - [x] The owner İşletmem tab goes to /isletmem?bolum=ayarlar (web). Mobile ProfileTab for an owner is a profile/business hub screen (ProfileTab.tsx:236, activeIsServiceOwner). This mapping needs a separate parity check of the ProfileTab owner content.

### E43 — TechnicianManagement (app/(user)/TechnicianManagement.tsx)

- **Web2:** /isletmem?bolum=ayarlar#personel (src/app/isletmem/PanelStaff.tsx inside page.tsx:200-206)
- **Durum / efor:** partial / S
- **Hazır olanlar (kanıt):** Rules and endpoints ported: title 'Personel' for car_wash vs 'Teknisyen Yönetimi' (PanelStaff.tsx:61 vs mobile :654-655, ProfileTab.tsx:300-301), age 18-80 and experience 0-50 required only for non-wash, name trimmed/non-empty, phone sent only if digits, specialization clearable, staffPayload with selected service id on POST/PUT (lib/panelRules.ts), delete with single history-explaining confirm (deleteWarning), per-person 'Bu ay N iş · toplam M' via technicians/atamalar (staffSummary vs mobile :212, :493), GET technicians createdAt:desc populate=* limit 100. Entry from appointment assignment 'Personeli yönet' (AppointmentList, mirrors PersonelAtama.tsx:189). Evidence: handoff 2026-12-21 'İşletme personel ve teknisyen yönetimi' (work/staff-sync, Chrome 390/1366 grok, POST/PUT/DELETE intercepted, Node 400/400) and 2026-12-19 live create/edit/delete of technician 8.
- **Uç noktalar:** yes — GET technicians (service filter, createdAt:desc, populate, limit 100), GET technicians/atamalar?service=, POST technicians, PUT technicians/:id, DELETE technicians/:id, all via /api/mobil with selected service.
- **Duyarlı düzen:** list: phone single column cards; tablet grid-2, desktop grid-3 staff cards with modal/side-sheet form. Web2 today at 1366: inside max-w-3xl settings column (page.tsx:195), plain stacked rows.
- **Kalanlar:**
  - [x] UI pattern differs: mobile card list (avatar, detail rows with icons, 'Düzenlemek için dokunun' :519) + add/edit modal + FAB '+' (:~660-760); Web2 renders inline rows with text buttons 'Düzenle'/'Sil' and an always-open add form at the bottom (PanelStaff.tsx:63-85)
  - [x] Empty state: mobile icon + 'Henüz Personel/Teknisyen Yok' + CTA 'Personel Ekle' (:~540-575); Web2 plain 'Henüz personel eklenmedi.'
  - [x] Loading 'Personel yükleniyor...' and error card with 'Tekrar Dene' (:~595-629) — Web2 relies on page-level status
  - [x] Form labels: mobile 'Adı ve Soyadı', 'Yaş *', 'Tecrübe (Yıl) *', placeholders '25', '5', 'İç temizlik, pasta cila, vb.' / 'Elektrik, Tesisat, vb.', phone '+90 555 123 45 67', modal 'İptal' (:776-846); Web2 'Ad soyad', 'Görev (isteğe bağlı)', 'Uzmanlık alanı', 'Telefon (isteğe bağlı)'
  - [x] Standalone route: mobile own screen reachable from Profile menu and PersonelAtama with ?personel=1; Web2 is a section buried in the İşletmem settings page after Settings and reviews

### E44 — TopRated (app/(screens)/TopRated.tsx)

- **Web2:** /servis-ara?tip=car_wash&sirala=puan (linked from src/app/oto-yikama/page.tsx:275)
- **Durum / efor:** partial / M
- **Hazır olanlar (kanıt):** The ranking rule is ported: lib/discovery.ts:46-77 adilPuan is a Bayesian average with m=3, and the general mean is weighted by review count over rated services only (mobile 181-185, 233). SORT_PARAMS maps puan to rating. The servis-ara cards have 'Yol tarifi' (page.tsx:151), the booking badge (bookingBadge) and a starting price (startingPrice). Tests: scripts/discovery.test.cjs, discovery.browser.cjs, search.browser.cjs.
- **Uç noktalar:** No. Mobile: GET /services?populate=ProfilePicture,categories,supported_vehicles&pagination[pageSize]=100&filters[categories][id][$eq]=3142 plus GET /ratings?filters[service][service_type][$eq]=car_wash&sort=createdAt:desc&pagination[pageSize]=100 (128-129), used for the distribution and last review. Web: /api/services/search, which calls Strapi /services/car-wash or /services?populate… (api/services/search/route.ts:312-313). There is no ratings fetch, so the distribution and last-review data are not available.
- **Duyarlı düzen:** Phone: single column (podium, chips, then the card list). Tablet/desktop: podium full width with a grid-2/grid-3 card grid below. Today at 1366px servis-ara renders the generic search page with a 7-column filter form and a 1/2/3/4-column result grid (page.tsx:815, 1193). It is wide, but it is not the TopRated screen.
- **Kalanlar:**
  - [x] There is no dedicated 'En Beğenilenler' screen. Mobile header 'En Beğenilenler' / 'Müşteri puanlarına göre' (475); web shows the generic 'Servis Ara' hero (servis-ara/page.tsx:801-806) with the full filter form.
  - [x] The podium block 'Bu dönemin en beğenilenleri' / 'Puan ve yorum sayısı birlikte değerlendirilir' (Kursu 277-330: top-3 in 2-1-3 order, crown, medal colors, step heights) is missing.
  - [x] The filter chips Tümü / 4★ ve üzeri / Çok yorum / Yakın (FILTRELER 71-76, 448-470), with Yakın disabled when location is unknown, are missing. Web has a generic sort select.
  - [x] Rank badge per card ('1. Altın' medal for top 3, 'N. sırada' after that) and the 'Yeni servis' badge for unrated services (mobile 330-352) are missing.
  - [x] Unrated services listed after the rated ones only under Tümü, with 'Henüz değerlendirme yok — ilk yorumu siz yapın' (234, 243, 401-404): missing.
  - [x] Per-card rating block with the large score, stars, 'N değerlendirme' and 5→1 distribution bars (mobile 375-398): missing.
  - [x] Last-review quote box (text, stars, person · relative date, 'Randevu sonrası' verified tag; mobile 405-420): missing. It needs ratings data per service.
  - [x] Price label 'BAŞLANGIÇ FİYATI' and the 'Serviste belirlenir' fallback (428-429): verify the web card text.
  - [x] Empty state 'Bu filtreye uyan servis yok' and error 'Servisler yüklenemedi…' with 'Tekrar dene' (476-497): not mirrored.

### E45 — UserRating

- **Web2:** /profilim/degerlendirmeler
- **Durum / efor:** partial / S
- **Hazır olanlar (kanıt):** Web2 degerlendirmeler/page.tsx: stats Değerlendirme / Ortalama / Beğeni (152-163), 'Görüntüle' header and tabs 'Değerlendirme (n)' gold / 'Beğeni (n)' red (183-201), review cards with a 'Yorum' block, 'Veriler Yükleniyor...', 'Bir Hata Oluştu' + 'Tekrar Dene', refresh button. Proxy api/user/likes/route.ts:23-37 queries /ratings and /likes with filters[user][id], populate service,service.ProfilePicture(,appointment), sort createdAt:desc; likes 404 -> empty list like mobile. Evidence: WEB2_AGENT_HANDOFF.md:104 (Beğeni tab is empty because Strapi has no /likes, as on mobile), :262 (390/1366 screenshots).
- **Uç noktalar:** yes for Strapi collections (/ratings, /likes with the same populate/sort). Web2 does not call /users/me?populate=avatar,service,service.ProfilePicture for the profile summary. The service_type filter is unconditional in Web2.
- **Duyarlı düzen:** single-column header + grid-2 cards: max-w-3xl, review cards grid-cols-1 md:grid-cols-2 (page.tsx:220). Acceptable at 1366; could widen to max-w-5xl with lg:grid-cols-3.
- **Kalanlar:**
  - [x] The 'Profil Özeti' card head is missing: mobile shows the title 'Profil Özeti', the user's avatar (users/me?populate=avatar) or a default avatar, the display name (name surname / fullName / username / 'Kullanıcı') and the subtitle 'Değerlendirme ve Beğeniler' (UserRating.tsx:494-513). Web2 has a page title 'Yorum ve Beğenilerim' / 'Oto yıkama değerlendirmeleriniz' instead (page.tsx:129-130).
  - [x] Service-type filter rule differs: mobile adds filters[service][service_type][$eq]=car_wash only when selectedType is car_wash (UserRating.tsx:172-175). The Web2 proxy always forces car_wash (likes/route.ts:33, 49). A non-wash customer would see no industrial ratings.
  - [x] Web2 adds a 5→1 star distribution bar block (page.tsx:166-182) that is not on mobile. Remove it or keep it as a web extra.
  - [x] Mobile average shows '0,0' when there are no ratings (formatRatingValue). Verify that Web2 formatAverage gives the same output.

### E46 — Wallet (app/(user)/Wallet.tsx)

- **Web2:** /profilim/cuzdanim (src/app/profilim/cuzdanim/WalletView.tsx)
- **Durum / efor:** partial / S
- **Hazır olanlar (kanıt):** Same header 'Cüzdan' / 'Kredi ve işlemleriniz' (mobile 181-182, web WalletView h1). The lead-gen gate shows the same text, 'TamirHanem Cüzdan' + 'Cüzdan özelliği şu anda kapalı…' (mobile 124-128). The balance card 'Cüzdan Kredisi' shows the total plus the expiry line or the 'Platform kredisi; nakde çevrilemez…' line (mobile 207-219). The Kullanılabilir / Blokeli (Güvence) tiles match (231-243). The 'Telafi Randevu Kredisi' card with 'Son kullanma' links to the appointment (263-280). 'İşlem Geçmişi' rows have the CREDIT +green / DEBIT -red / held or guarantee blue colors, icon, title, subtitle, date and status badge (mobile 310-360, lib/walletRules). Empty state 'Henüz İşlem Yok' and loading 'Cüzdan yükleniyor...' match. It refreshes on focus, like useFocusEffect. Evidence: WEB2_REVIEW_FOR_AGENT.md:753 (Wallet.tsx 83-120), handoff 221 (390/1366 screenshots). Tests: scripts/wallet.test.cjs, wallet-rules.test.cjs, telafi.test.cjs, telafi-transfer.test.cjs.
- **Uç noktalar:** Yes. Mobile: GET /wallets/me, GET /transactions?pagination[page]=1&pagination[pageSize]=50&sort=createdAt:desc, and GET /appointments?populate[service]…&filters[hidden_by_user][$ne]=true (aktifUcretsizHakBul). Web: /api/user/wallet → /wallets/me, /api/user/transactions → /transactions (same params, pageSize 50), /api/user/telafi → users/me plus the appointments query, and app-config for the payment mode.
- **Duyarlı düzen:** Phone: single column like mobile. Tablet/desktop: grid-2 (balance, tiles and telafi on the left, transaction list on the right) or a readable 3xl column plus a wider list. Today at 1366px Web2 renders a single max-w-3xl centered column (WalletView root div).
- **Kalanlar:**
  - [x] Web-only additions not in mobile: 'Ödeme geçmişi' / 'Ödeme yöntemleri' links (WalletView header row), the 'Giriş / Çıkış' completed-movement totals panel, the filter chips Tümü/Giriş/Çıkış/Blokeli/Bekleyen, the 'Daha fazla göster' pagination, the per-row 'Randevu #id' link, and the header refresh button. Remove these or approve them as web-only for 1:1.
  - [x] Mobile shows a separate 'Blokeli' label under the amount for HELD rows (mobile 356-358). Web shows only the status badge.
  - [x] Mobile error state: 'Bir Hata Oluştu' + 'Tekrar Dene' full-screen (161-169). Web shows an inline 'Bazı bilgiler yüklenemedi…' alert.

### E47 — Notifications inbox (mobile NotificationModal, components/homePage/modal/NotificationModal.tsx opened from CarWashHome and ServisPaneli bell)

- **Web2:** /profilim/bildirimler (src/app/profilim/bildirimler/page.tsx + lib/useInbox.ts + api/user/notifications-full)
- **Durum / efor:** web-only / S
- **Hazır olanlar (kanıt):** Web page replaces the mobile modal with the same functions: list sorted newest, unread count text, select mode 'Seç' -> 'Okundu işaretle' / 'Seçilenleri sil', 'Tümünü Oku', delete all with confirm, single read/delete, role-aware navigation to appointments/questions/campaigns (page.tsx:133-269 vs NotificationModal.tsx:184-402,610-698). Writes go to the same Strapi endpoints: PUT notifications/mark-as-read and DELETE notifications/:id (api/user/notifications-full/route.ts:68-69 vs modal :184,204,233,259,298,339); preferences filter like notificationStore.ts:131. Header bell on desktop and mobile links here with unread badge capped 99+. Evidence: handoff 2026-12-19 'Notification inbox and appointment navigation' + 'preference fallback' (Chrome 390/1366, deneme 98 / grok 99+), handoff ~401 (owner bell -> inbox page kept intentionally), scripts/inbox.browser.cjs, notification-panel.browser.cjs; 317+ node tests.
- **Uç noktalar:** yes for writes (PUT notifications/mark-as-read, DELETE notifications/:id) and reads (notifications, notifications/preferences); Web2 wraps them in /api/user/notifications-full (GET/PUT/DELETE) with recipient checks.
- **Duyarlı düzen:** phone: full-screen list like the modal; tablet/desktop: list in max-w-3xl or a right-side drawer/popover from the bell (list+detail optional). Web2 today at 1366: centered max-w-3xl single column page (page.tsx:107) — acceptable; a header popover would be closer to the mobile modal.
- **Kalanlar:**
  - [x] Owner panel bell missing on /isletmem header: mobile ServisPaneli bell opens the modal over the panel with '9+' cap (ServisPaneli.tsx:642-652); Web2 only has the global Header bell (99+) linking away to /profilim/bildirimler
  - [x] Mobile clamps title/description to 2 lines with expand/collapse per item (toggleExpand NotificationModal.tsx:277, :521-545); Web2 shows full text, no 'devamını gör'
  - [ ] Web2 adds filter chips (Tümü/Okunmamış/Ödeme/Mesaj/type) (page.tsx:50-102) — web-only extra, keep or drop per decision — 2026-12-25 karar: B: bildirim süzgeç çipleri kaldırıldı, tek liste (E47-05)
  - [ ] Mobile reads GET /notifications directly; Web2 merges notifications + users/me + preferences server-side and caps at 100 rows ('Son 100 bildirim gösteriliyor', page.tsx:157) — 2026-12-25 karar: B: sunucu birleştirmesi + 100 sınırı korundu (E47-08)

### E48 — campaign-detail (app/(screens)/campaign-detail.tsx)

- **Web2:** /firsatlar/kampanya/[id]
- **Durum / efor:** done / S
- **Hazır olanlar (kanıt):** Web2 src/app/firsatlar/kampanya/[id]/page.tsx:111-178 has the same blocks in the same order as mobile campaign-detail.tsx:196-400: header 'Kampanya Detayı' / 'Fırsatlar' + Paylaş (navigator.share, copies as a fallback, cancel is silent, like mobile :150-157); a 180/192px hero image with a gradient fallback, the campaign_category badge ('Kampanya' fallback), the remaining-days countdown with the urgent colour (<=3 days) and the %discount badge; the title and description block; Başlangıç/Bitiş dates (long tr-TR format); 'Kampanya Şartları' with **bold** parsing (termsParts = mobile renderFormattedText :55-75); the 'Geçerli Servisler' service card (logo, name, address, links to the service detail page, as in mobile handleGoToService); the 'Randevu Al' CTA (booking with serviceId and campaign, as in mobile handleMakeAppointment :159-175). It also handles the wash-mode gate and the 'Kampanya bilgisi okunamadı' error with a 'Fırsatlara dön' link. Handoff line 107 (Worker Campaigns H14-H17, checked in the browser by the lead) and scripts campaign-rules.test.cjs, general-campaigns.test.cjs and general-campaigns.browser.cjs.
- **Uç noktalar:** Not exactly identical, but this is acceptable. Mobile makes no fetch: the campaign object arrives through AsyncStorage 'selectedCampaign' or a route param (:96-110). A web deep link needs the data, so it uses GET /api/campaigns/[id] → Strapi campaigns/:id (page.tsx:43). The booking target is the same service/booking flow.
- **Duyarlı düzen:** single-column (readable max width). On tablet/desktop an optional 2 columns: hero and description on the left; dates, terms, service card and a sticky CTA on the right. Web2 today shows a centred max-w-2xl (672px) column at 1366px. It is readable, but there is a lot of empty space.
- **Kalanlar:**
  - [ ] Minor: mobile shows the %discount badge at the bottom right of the hero (mobile :255-262). Web shows it at the top right (page.tsx:124-126). This is only a visual difference. — 2026-12-25 karar: B: rozet konumu eşleşiyor (P14-13)
  - [x] Desktop layout: everything sits in one max-w-2xl column (page.tsx:111). A wider layout is optional.

### E49 — FavoriteServices (app/(user)/FavoriteServices.tsx → components/favorites/FavoriteServicesPanel.tsx)

- **Web2:** /profilim/favoriler (src/app/profilim/favoriler/page.tsx + FavoritePanel.tsx)
- **Durum / efor:** done / S
- **Hazır olanlar (kanıt):** Titles match: 'Favori Oto Yıkama Servisleri' / 'Favori Servisler' with subtitle 'Beğendiğiniz oto yıkama servisleri' / 'Beğendiğiniz servisler' (FavoriteServices.tsx:38-40 vs FavoritePanel.tsx:82,141-142). Also matching: search placeholder (531 vs 162), summary 'favori yıkama/servis · ortalama puan · en yakını' (555-569 vs 166-169), 'Mesafeleri görmek için konumu aç' (575 vs 172), sort chips yakın / puan / fiyat with fiyat only for wash (463-465 vs 21,174), card with photo plus rating or 'Yeni', name, district, distance, 'N yorum', price or 'Fiyat serviste belirlenir', Google Maps directions link, 'Randevu Al' (255-335 vs 183-209), remove confirm 'Favorilerden Çıkar' with the same two lines (510-512 vs 36-47), and the loading, error 'Tekrar Dene', empty 'Servisleri Keşfet' and 'Arama Sonucu Bulunamadı'/'Aramayı Temizle' states. The panel is shared with the home modal, as on mobile (FavoritesTrigger at 228-241). Handoff: WEB2_AGENT_HANDOFF.md:1112-1118. Tests: scripts/favorites.test.cjs, favorites.browser.cjs.
- **Uç noktalar:** yes. Both use GET /favorites?populate[service][populate][0]=ProfilePicture&populate[service][populate][1]=categories and DELETE /favorites/:id (mobile FavoriteServicesPanel.tsx:136,174; web lib/favoriteApi.ts:75-76,96 via /api/user/favorites). The web-only /api/user/favorites/distance goes to central /distance-matrix.
- **Duyarlı düzen:** Phone: single-column card list like mobile. Tablet: 2-column card grid. Desktop: 2–3 column grid with the search, summary and sort row across the top, at about max-w-6xl. Today at 1366 px Web2 renders one centred max-w-3xl (768 px) list column (FavoritePanel.tsx:135; page wrapper page.tsx:16), i.e. a narrow phone column.
- **Kalanlar:**
  - [x] Price wording nit: mobile shows '{price}'den başlayan' (FavoriteServicesPanel.tsx:311-313). Web shows 'Başlangıç fiyatı' above the amount (FavoritePanel.tsx:204-205). — 2026-12-25: yapıldı (src/app/(panel)/profilim/favoriler/FavoritePanel.tsx:204)
  - [ ] Web-only refresh icon button (FavoritePanel.tsx:144-146). Mobile uses pull-to-refresh, so this is an equivalent. — 2026-12-25 karar: B: yenile düğmesi = çekerek yenileme
  - [x] Desktop layout: the list is a single max-w-3xl column (FavoritePanel.tsx:135); see the responsive rule.

### E50 — ForgetPassword

- **Web2:** /sifremi-unuttum
- **Durum / efor:** done / S
- **Hazır olanlar (kanıt):** Mobile (auth)/ForgetPassword.tsx:140-290 has 4 steps: username + phone (+90, 10 digits) -> POST /password-recovery/send-otp; 6-digit code with timer and 'Tekrar Gönder'; new password (min 6, match checklist 'En az 6 karakter' / 'Şifreler eşleşiyor') -> POST /password-recovery/reset; success 'Şifreniz Değiştirildi!' + 'Giriş Yap'; back between steps clears fields. Web2 src/app/sifremi-unuttum/page.tsx:43-167 has the same 4 steps, labels, checklist, resend gated by otpClock, and back logic (step 1 history.back or opens login, step 2 clears code, step 3 clears passwords). Proxy src/app/api/auth/recovery/route.ts:13-26 forwards only send-otp/reset to Strapi /password-recovery/<action> with redirect:'error'. Evidence: WEB2_AGENT_HANDOFF.md:40 (route added, tsc), :307 (one real send-otp to deneme returned 200 success=true and opened step 2), :316 (Back button and two independent visibility toggles added after the mobile comparison), :262 (card moved below the fixed header, 390/1366 screenshots).
- **Uç noktalar:** yes: /password-recovery/send-otp (send and resend) and /password-recovery/reset, same body fields username/phone (+code/password)
- **Duyarlı düzen:** single-column (readable max width): max-w-md centered card at every width. Correct for an auth form; Web2 already does this at 1366.
- **Kalanlar:**
  - [x] Cosmetic only: mobile shows the timer as a badge with an icon (ForgetPassword.tsx:482-486); Web2 shows text. Mobile has no '1-4' step indicator; Web2 adds one (page.tsx:125). Optional alignment. — 2026-12-25: yapıldı (src/app/(public)/sifremi-unuttum/page.tsx:144; adım noktaları kaldı: mobilde de var (ForgetPassword.tsx:296-323, 739), satırdaki "Mobile has no 1-4 step indicator" tespiti yanlış)

### E51 — HelpCenter (app/(user)/HelpCenter.tsx)

- **Web2:** /yardim (src/app/yardim/page.tsx + src/lib/helpFaq.ts)
- **Durum / efor:** done / S
- **Hazır olanlar (kanıt):** Hero 'Oto Yıkama Yardım Merkezi' with the subtitle 'Randevu, ödeme, hizmetler ve daha fazlası hakkında sıkça sorulan sorular' and stats N Soru / N Kategori / Yazılı Destek (HelpCenter.tsx:326-343 vs page.tsx:60-68). 'Sıkça Sorulan Sorular' accordion with 5 categories in mobile order and a count badge (HelpCenter.tsx:60-190,235-270,354-358 vs page.tsx:90-130). CTA 'Aradığınızı bulamadınız mı?' → 'Bize Ulaşın' → Support (/profilim/destek) (366-382 vs 141-154). Test scripts/help-faq.test.cjs:7-9 asserts 21 questions in the 5 mobile groups, with mobile answer texts word for word.
- **Uç noktalar:** yes. Both are static content with no API calls.
- **Duyarlı düzen:** Single column at a readable max width (max-w-3xl) for the FAQ accordion on every width, which suits text-heavy content. Today at 1366 px Web2 shows the hero at section-container width and the FAQ at max-w-3xl (page.tsx:91), which is correct.
- **Kalanlar:**
  - [x] Category icons and colours are missing: mobile shows a coloured icon per category (HelpCenter.tsx:243-253); web shows title plus badge only (page.tsx:102-103). Cosmetic. — 2026-12-25: yapıldı (src/components/help/HelpContent.tsx:42,208, src/lib/helpFaq.ts:10; yalnız panelde)
  - [ ] Web-only additions: search box (page.tsx:71-83) and the 'Hızlı Erişim' grid with SSS, İletişim, Servis Bul, Hakkımızda, OBD, Araç Analizi, Blog, Gizlilik (page.tsx:22-31,160-184). Not on mobile. These are acceptable public-site extras but go beyond 1:1. — 2026-12-25 karar: B: public /yardim web katmanı (D4a); panelde arama kutusu duruyor

### E52 — Home (redirect) (app/(tabs)/Home.tsx:9)

- **Web2:** MobileTabs homeTarget (src/components/layout/MobileTabs.tsx:13-16)
- **Durum / efor:** done / S
- **Hazır olanlar (kanıt):** Mobile Home always redirects to /(tabs)/CarWashHome (Home.tsx:9). The tab press also sends car_wash to CarWashHome ((tabs)/_layout.tsx:386-393). An owner sees ServisPaneli there (CarWashHome.tsx:8000-8002). Web homeTarget gives '/oto-yikama' for a customer while flags are pending or wash is enabled, and '/isletmem' for an owner (MobileTabs.tsx:13-16). The tab labels match the mobile maps: customer Ana Sayfa/Randevular/Asistan/Fırsatlar/Profil, owner Panel/Randevular/Kazanç/İşletmem ((tabs)/_layout.tsx:259-278 vs MobileTabs.tsx:62-81). The appointment badge is scoped to the selected business. Test: scripts/wash-entry.test.cjs:38-45 asserts every homeTarget branch; scripts/wash-entry.browser.cjs covers the landing.
- **Uç noktalar:** yes. homeTarget calls no endpoint. The badge uses /api/user/appointments(?serviceId=), the same data as mobile useAppointmentBadgeStore (internal source not traced). service-flags is web-only.
- **Duyarlı düzen:** Bottom tab bar on phone and tablet. On desktop (lg) the left rail (lg:left-16) and a centred bar with max-w-3xl. Today at 1366 px the bar stays visible on panel routes (regex at MobileTabs.tsx:85-87) and is hidden elsewhere. Acceptable.
- **Kalanlar:**
  - [ ] Web-only branch: when the service-flags endpoint marks car_wash off, a customer goes to /hizmet-sec (MobileTabs.tsx:15). Mobile has no service-flags concept (grep found no enabledModes or service-flags in mobile app/components/utils), so this cannot be compared. Keep it and document it as web-only. — 2026-12-25 karar: B: service-flags dalı kaldırıldı (D1a)
  - [ ] Owner tabs 0, 3 and 4 use location.assign, a full reload (MobileTabs.tsx:93-97). Mobile switches tabs in place. This is only a UX difference. — 2026-12-25 karar: B: location.assign kaldırıldı; sekmeler yerinde değişir (P17)

### E53 — NotificationSettings (app/(user)/NotificationSettings.tsx)

- **Web2:** /profilim/tercihler (src/app/profilim/tercihler/page.tsx, lib/prefsRules.ts)
- **Durum / efor:** done / S
- **Hazır olanlar (kanıt):** Header 'Bildirim Ayarları' with subtitle 'Oto yıkama bildirimlerinizi yönetin' or 'Bildirimleri yönetin' (mobile 540, web page.tsx:30, 105-111). The master card has the same texts, 'Bildirimler Açık/Kapalı' and 'Tüm bildirimlerinizi alabilirsiniz / Hiçbir bildirim almayacaksınız' (mobile 330-339, web 117-119). 'Bildirim Kategorileri' heading. Categories are expandable cards with a category switch and sub-switches; subs are disabled when the category is off. Category lists: owners get the business list (Randevu Bildirimleri, Kazanç ve Geri Bildirim), and customers lose spare_parts in car_wash mode (mobile 366-374 = prefsRules.ts:89-92). All toggles default to on (defaultPrefs). Handoff 36 and 300 and review 802-803. Tests: scripts/prefs-rules.test.cjs, notification-panel.browser.cjs.
- **Uç noktalar:** Yes. GET and PUT /notifications/preferences on both sides (mobile 401 and 457; web page.tsx:45 and 72, through the api/mobil allowlist). Web adds browser-push/key for web push.
- **Duyarlı düzen:** A single readable column is acceptable for a settings list (max-w-3xl). Optionally use a grid-2 of category cards on desktop. Today at 1366px it renders an AccountPage max-w-3xl centered column (AccountPage.tsx:30) with lg:pl-16 for the sidebar.
- **Kalanlar:**
  - [x] Edge case: mobile isCarWash = selectedType==='car_wash', so with no type selected the customer sees spare_parts. Web page.tsx:29 passes `!mode.type || wash`, which hides spare_parts when no type is selected. Align this. — 2026-12-25: yapıldı (src/app/(panel)/profilim/(hesap)/tercihler/page.tsx:29)
  - [ ] The web-only BrowserPush block 'Tarayıcı bildirimlerini aç' (page.tsx:112) is not in mobile. This is a platform-justified addition; keep it, but note it. — 2026-12-25 karar: B: BrowserPush web özel, kalır (D7)
  - [x] Visuals: the mobile master card is a golden gradient with an animated bell, and category cards have icons. Web uses plain panels (cosmetic only). — 2026-12-25 karar: C: altın gradient, animasyonlu zil, kategori ikonları yok — 2026-12-25: yapıldı (src/app/(panel)/profilim/(hesap)/tercihler/page.tsx:18-25,127-130,162-163; altın gradient üzerinde koyu metin: #1A1A1A on #FFD32E 12.11:1, on #FFC507 10.97:1; mobildeki beyaz üstüne altın 1.59:1 kopyalanmadı, scripts/step3-visual.test.cjs:356; globals.css:647-649 label kuralı yüzünden gri çıkan başlık label üzerinde inline renkle düzeltildi page.tsx:128-130, tarayıcıda hesaplanan rgb(26,26,26) 10.97:1 açık ve koyu temada, kapalı kart rgb(255,255,255) 4.83:1, scripts/step3-shots.browser.cjs:189-190)

### E54 — ref/[code] (app/ref/[code].tsx)

- **Web2:** /ref/[code]
- **Durum / efor:** done / S
- **Hazır olanlar (kanıt):** Web2 src/app/ref/[code]/page.tsx stores the code in uppercase (cleanReferralCode) in localStorage under REFERRAL_STORAGE_KEY (mobile AsyncStorage 'pending_referral_code'), redirects to '/' and opens the sign-up form (open-login-modal tab=register, where the referral field is pre-filled and validated live). This equals mobile router.replace('/(auth)/SignUp', {mode:'signup', ref}). It shows the same 'Davet kontrol ediliyor...' text with a spinner (mobile :38-43). Handoff lines 92-93 and 103 (A1 '/ref/[code] deep link prefills and validates the referral code', Worker Auth) and scripts auth-rules.test.cjs.
- **Uç noktalar:** yes. This page makes no request of its own on either side. The code is checked by the form via referrals/validate/:code (web /api/auth/referral).
- **Duyarlı düzen:** other: a centred loading screen (min-h-[60vh] flex center). It is the same at every width and needs no extra layout.
- **Kalanlar:**
  - [ ] Small difference: web drops codes shorter than REFERRAL_MIN and only redirects to '/' (page.tsx:18). Mobile stores any non-empty code and opens SignUp. Validation still happens in the form, so this is an acceptable difference. — 2026-12-25 karar: B: kısa kodlar formda da geçersiz (kabul fark)

### E55 — Support (app/(user)/Support.tsx)

- **Web2:** /profilim/destek
- **Durum / efor:** done / S
- **Hazır olanlar (kanıt):** Web2 src/app/profilim/destek/page.tsx has the same 6 categories with the same ids, titles and subtitles (:10-15 = mobile :44-87), the same three views categories→conversations→chat, and the same header titles and subtitles: 'Bize Ulaşın'/'Destek Merkezi', category title / 'N konuşma', conversation title / 'Canlı Destek' (:184-187 = mobile :763-781). Also matching: 'Size Nasıl Yardımcı Olabiliriz?'; per-category waiting and unread badges (:219-220); '+ Yeni'; 'Henüz konuşma yok' + 'Konuşma Başlat'; unread bold text and counter; status line 'Yanıt geldi'/'Yanıt bekleniyor' (:281); 'Mesajınızı yazın...' maxLength 1000 (:313-314); the 'Konuşmayı Sil' confirm and the 'Silinemedi' error (:130-143 = mobile :515-527); the 'Giriş Gerekli' guard. The endpoints are the same: support-conversations/my, /category/:id, /:id, /:id/read PUT, /start POST {category,message}, /:id/message POST, /:id DELETE (:50-174 = mobile :189-302). Handoff line 36 (2026-12-18 support batch, proxy allowlist).
- **Uç noktalar:** yes. They are the same Strapi support-conversations endpoints (web through the authenticated /api/mobil proxy allowlist).
- **Duyarlı düzen:** list+detail. On tablet/desktop: categories and conversation list on the left, chat on the right. On phone: the 3-step stack as on mobile. Web2 today uses AccountPage max-w-3xl (src/components/account/AccountPage.tsx:30). Categories are md:grid-cols-2 (page.tsx:207), but chat and the list are a single narrow column at 1366px.
- **Kalanlar:**
  - [ ] Mobile deletes a conversation with a long press. Web uses an explicit 'Sil' button (page.tsx:266). This is a reasonable web adaptation and does not block parity. — 2026-12-25 karar: B: uzun basma yerine Sil düğmesi (web uyarlama)
  - [ ] Desktop: the chat view is a single max-w-3xl column. list+detail is recommended (see responsive_rule). — 2026-12-25 karar: B: masaüstü geniş düzen; list+detail önerisi
  - [ ] Handoff :36 says 'Real account tests pending'. I found no browser test of the live support flow (no support*.browser.cjs in scripts). — 2026-12-25 karar: Ş: destek akışı için tarayıcı testi yok (test kapsamı)

## P19 denetimi (2026-12-25)

Ölçüm: 42 rota (+4 lead_gen durumu) × 390/820/1366, sahte Strapi, izole derleme (%TEMP%\p19, p19s5.browser.cjs; ölçüm derlemesi copy6 `lRFvN1UAPDGQ6ZjH7oREK`; copy7 `sLwrdgnJ5scz0izXJJ3Zj` yalnız PanelPage alt satır renk sınıfı ile ayrışır, 138'lik ölçüm copy7'de yinelenmedi; copy8 `aEzWyoigmKvOtELpN4AOx` ikinci tur — iki alt satır ve bir test betiği ile ayrışır, 138'lik ölçüm copy8'de de yinelenmedi). Sonuç: 138/138, taşma 0, scrollX 0, pageerror 0, HTTP≥400 0; hata 0 — tek kayıt: /servis-ara/[id] yorum isteği 3 genişlikte ERR_ABORTED oldu, hemen ardından ikinci istek başarılı; geçen uzak istek 0 (denemeler test ortamında engellendi); uzun veriyle (uzun işletme adı, adres, müşteri adı, 6 haneli tutar, uzun yorum; fixtures-long.cjs) 138/138, taşma 0; her rotada tek h1.

| Rota | 390 | 820 | 1366 | Hata | Uzun veri (390/820/1366) | Bulunan fark | Durum |
| /oto-yikama | ok | ok | ok | yok | taşma yok | P19-5: "En Beğenilenler" zaten çıkıyordu (ölçüm metni); "İndirimli Yıkamalar" fixture eksikliğiydi (kind=discounted boştu) — fixture düzeltildi, bölüm çıkıyor; 390/820/1366 görüntülendi. | fixture düzeltildi |
| /hizmet-sec | ok | ok | ok | yok | taşma yok | Başlık farkı (UI-NOTLARI B.1 / ölçüm B.1) — kapsam dışı, başka ajan. | kapsam dışı |
| /servis-ara | ok | ok | ok | yok | taşma yok | Harita yok, form farklı (ölçüm B.9) — kapsam dışı. | kapsam dışı |
| /servis-ara/[id] | ok | ok | ok | yok | taşma yok | P19-4: "Servis Detayı" / "Hizmet bilgileri ve randevu" başlığı eklendi (mobil service-detail.tsx:934); işletme adı kapakta h2, tek h1. | düzeltilti |
| /randevu | ok | ok | ok | yok | taşma yok | P19-1: başlık "Randevu Al"+cümle → "Oto Yıkama Randevusu" + "Adım N/M" (mobil CarWashAppointment.tsx:8013-8015); gizli adımda (index < 0) "Adım 1/N" yazmıyor, alt satır boş; P19-2: seçili araç adı 1,51 → 8,6; bekleyen adım numarası 2,75 → 5,5; etiket 2,71 → 6,9; "Geri" 1,59 (ölçüm) → 6,9 (hesap, ölçüm değil; globals.css .btn-ghost). Koyulaştırılan metinler bilinçli fark: mobil sarı/soluk (CarWashAppointment.tsx:4250, 8109), web okunurluk için ayrışır; kullanıcı kararı bekliyor. | düzeltildi |
| /asistan | ok | ok | ok | yok | taşma yok | Hazır mesaj çipleri (ölçüm B.10) — kapsam dışı. | kapsam dışı |
| /firsatlar | ok | ok | ok | yok | taşma yok |  | fark yok |
| /firsatlar/indirimler | ok | ok | ok | yok | taşma yok |  | fark yok |
| /firsatlar/kampanya/[id] | ok | ok | ok | yok | taşma yok |  | fark yok |
| /isletmem | ok | ok | ok | yok | taşma yok | Kurulum kartı (ölçüm B.12) — kapsam dışı. | kapsam dışı |
| /isletmem/servis-bilgileri | ok | ok | ok | yok | taşma yok |  | fark yok |
| /isletmem/calisma-saatleri | ok | ok | ok | yok | taşma yok |  | fark yok |
| /isletmem/fiyatlar | ok | ok | ok | yok | taşma yok |  | fark yok |
| /isletmem/imkanlar | ok | ok | ok | yok | taşma yok |  | fark yok |
| /isletmem/indirimler | ok | ok | ok | yok | taşma yok |  | fark yok |
| /isletmem/indirimler/yeni | ok | ok | ok | yok | taşma yok |  | fark yok |
| /isletmem/indirimler/[id] | ok | ok | ok | yok | taşma yok |  | fark yok |
| /isletmem/kapali-saatler | ok | ok | ok | yok | taşma yok |  | fark yok |
| /isletmem/kazanc | ok | ok | ok | yok | taşma yok |  | fark yok |
| /isletmem/personel | ok | ok | ok | yok | taşma yok |  | fark yok |
| /isletmem/sorular | ok | ok | ok | yok | taşma yok |  | fark yok |
| /isletmem/yorumlar | ok | ok | ok | yok | taşma yok |  | fark yok |
| /profilim | ok | ok | ok | yok | taşma yok | P19-5: "Geçmiş Tekliflerim" ve "Favori Servislerim" müşteri seçimi car_wash verilmediği için çıkıyordu; seçim verilince "Favori Oto Yıkama Servislerim" ve teklif satırı gizli (profileMenu.ts:67-68,107,110). | fixture düzeltildi |
| /profilim/randevular | ok | ok | ok | yok | taşma yok | P19-3: müşteri başlığı "Randevular" → "Randevularım" / "Oto Yıkama" (mobil CarWashMyAppointments.tsx:8021-8023; koşulsuz — hizmet türü seçilmemiş müşteri de "Oto Yıkama" okur); işletme "Randevular" / "İşletmenizin randevuları" aynı; sekme etiketi "Randevular" aynı. | düzeltildi |
| /profilim/randevular/gecmis | ok | ok | ok | yok | taşma yok |  | fark yok |
| /profilim/(hesap)/araclar | ok | ok | ok | yok | taşma yok |  | fark yok |
| /profilim/(hesap)/odeme | ok | ok | ok | yok | taşma yok |  | fark yok |
| /profilim/(hesap)/odeme/gecmis | ok | ok | ok | yok | taşma yok |  | fark yok |
| /profilim/(hesap)/cuzdanim | ok | ok | ok | yok | taşma yok |  | fark yok |
| /profilim/(hesap)/degerlendirmeler | ok | ok | ok | yok | taşma yok |  | fark yok |
| /profilim/(hesap)/engellenenler | ok | ok | ok | yok | taşma yok |  | fark yok |
| /profilim/(hesap)/favoriler | ok | ok | ok | yok | taşma yok | P19-5: başlık "Favori Servisler" / "Beğendiğiniz servisler" idi; car_wash seçimiyle "Favori Oto Yıkama Servisleri" / "Beğendiğiniz oto yıkama servisleri" (FavoritePanel.tsx:84; mobil FavoriteServices.tsx:40). | fixture düzeltildi |
| /profilim/(hesap)/gizlilik | ok | ok | ok | yok | taşma yok |  | fark yok |
| /profilim/(hesap)/bildirimler | ok | ok | ok | yok | taşma yok |  | fark yok |
| /profilim/(hesap)/tercihler | ok | ok | ok | yok | taşma yok |  | fark yok |
| /profilim/(hesap)/duzenle | ok | ok | ok | yok | taşma yok | P19-7: mobil alanları web'de var: Kullanıcı Adı duzenle/page.tsx:573-575 (salt okunur), E-posta Adresi :596-597, Cinsiyet :628-636 (Kadın/Erkek/Diğer, profileRules.ts:1); mobil EditProfile.tsx:790, 837, 892. | doğrulandı |
| /profilim/(hesap)/sorular | ok | ok | ok | yok | taşma yok |  | fark yok |
| /profilim/(hesap)/teklifler | ok | ok | ok | yok | taşma yok | P19: başlık kipe göre "Teklif Taleplerim" / "Geçmiş Teklifler" (teklifler/page.tsx:264); tamamlanma tarihi, ödenen tutar ve not düğmeleri sayfada (:184-238, 439-466). — 2026-12-25 karar: bu alanlar web'de OLACAK; backend kopyası alanları ve pastnote'u 400 ile reddediyor (appointment.js:3383-3390), canlı doğrulanmadı. | kaynağa göre düzeltildi (tarayıcı ölçümü yok) |
| /profilim/destek | ok | ok | ok | yok | taşma yok |  | fark yok |
| /profilim/yardim | ok | ok | ok | yok | taşma yok |  | fark yok |
| /profilim/yasal | ok | ok | ok | yok | taşma yok |  | fark yok |
| /profilim/yasal/[slug] | ok | ok | ok | yok | taşma yok |  | fark yok |
| /profilim/(hesap)/odeme/gecmis [lead_gen] | ok | ok | ok | yok | taşma yok |  | fark yok |
| /profilim/(hesap)/cuzdanim [lead_gen] | ok | ok | ok | yok | taşma yok |  | fark yok |
| /isletmem/kazanc [lead_gen] | ok | ok | ok | yok | taşma yok |  | fark yok |
| /profilim [lead_gen] | ok | ok | ok | yok | taşma yok | P19-5: "Geçmiş Tekliflerim" ve "Favori Servislerim" müşteri seçimi car_wash verilmediği için çıkıyordu; seçim verilince "Favori Oto Yıkama Servislerim" ve teklif satırı gizli (profileMenu.ts:67-68,107,110). | fixture düzeltildi |

Ölçüm özeti (measure.json):

- after: {"measured":138,"failures":0,"overflow":0,"scrollX":0,"pageerror":0,"bad":0,"seconds":162,"buildId":"lRFvN1UAPDGQ6ZjH7oREK"}
- uzun veri: {"measured":138,"failures":0,"overflow":0,"scrollX":0,"pageerror":0,"bad":0,"seconds":162,"buildId":"lRFvN1UAPDGQ6ZjH7oREK"}
- h1≠1 (after): []
- h1≠1 (uzun veri): []

### Düzeltilen gerçek farklar (kırmızı → yeşil, scripts/p19-parity.test.cjs)

- **P19-1 /randevu başlığı** — `src/app/(panel)/randevu/page.tsx:1591` PanelPage `title`/`subtitle`; mobil `app/(screens)/CarWashAppointment.tsx:8013-8015` ("Oto Yıkama Randevusu" / "Adım N/M"). Eski: dev hero "Randevu Al" + cümle (AnimatedSection). Yeni: kısa panel başlığı + "Adım N/M" (N/M görünür adımlardan). İkinci tur (inceleme bulgusu): `index < 0` iken (giriş modunun gizlediği adım, örn. sabit girişin işletme adımı) alt satır boş (`subtitle={index < 0 ? '' : ...}`); önceki `Math.max(index, 0) + 1` bu durumda yanlışlıkla "Adım 1/N" yazıyordu. Oto yıkama dışı tür: mobilde aktif randevu ekranı yok (`app/(tabs)/MyAppointment.tsx:8-15` yönlendirme) → "Randevu Al" kısa düzende korundu. Telafi/kampanya h1'leri (`:1505`, `:1514`) aynı.
- **P19-2 /randevu karşıtlığı** — aynı dosyada 10 sarı metin `text-brand-500` → `text-amber-900 dark:text-brand-500` (`:1477, 1581, 1641, 1643, 1653, 1668, 1669, 1707, 1720, 1935, 2092, 2283, 2339`; toplam 13); adım çubuğu `:1596-1597` (`position <= index` → `bg-brand-500 text-mobile-ink`, diğerleri `bg-th-overlay/10 text-th-fg`; `disabled:opacity-60` → `disabled:cursor-default`); `src/app/globals.css:174-176` `.light [data-panel] .btn-ghost { color: rgb(var(--th-fg)) }`. Ölçülen (tarayıcı, 390, açık tema): seçili araç adı 1,51 → 8,62; bekleyen adım numarası 2,75 → 5,53; bekleyen adım etiketi 2,71 → 6,90; "Geri" 1,59 (ölçülen) → 6,90 (ölçüm değil, hesap: #5A5A5A on #FFFFFF, `scripts/p19-parity.test.cjs` WCAG formülü); seçili hizmet çipi "Dış Yıkama"/"×" 1,51 → düşük listede değil; aktif adım numarası 4,35 → düşük listede değil. Kalan: pasif "Devam Et" 2,49 (devre dışı düğme, WCAG 1.4.3 muaf, dokunulmadı). Bilinçli fark: koyulaştırılan metinler mobilde sarı/soluk (`CarWashAppointment.tsx:4250, 8109`), web okunurluk için ayrışır; kullanıcı kararı bekliyor.
- **P19-3 /profilim/randevular** — `AppointmentList.tsx:1840` (ikinci tur; ilk tur `:19, 385-386, 1843`): müşteri "Randevularım" / "Oto Yıkama" koşulsuz — mobil `app/(tabs)/CarWashMyAppointments.tsx:8021-8023` koşulsuz; ilk tur hizmet türü seçilmemiş müşteriye "Randevularınızı buradan yönetin" yazdırıyordu. Yalnız bunun için eklenen `useStoredServiceType` importu ile `mode`/`wash` satırları geri alındı. İşletme "Randevular" / "İşletmenizin randevuları" aynı; sekme etiketi "Randevular" aynı (`src/lib/panelTabs.ts`).
- **P19-4 /servis-ara/[id]** — `src/app/(panel)/servis-ara/[id]/page.tsx:498` PanelPage `title="Servis Detayı" subtitle="Hizmet bilgileri ve randevu"` (mobil `app/(screens)/service-detail.tsx:934`); işletme adı kapakta h2 (`:516`), sayfada tek h1.
- **P19-6 panel kartlarında hover titremesi** — `src/app/globals.css:617` `[data-panel] .glass-card:hover { transform: none; }` (`:613`'teki 2 px kaldırma yalnız panelde kapalı; public aynı). Kök neden: `.glass-card:hover` kartı 2 px kaldırıyor, alt kenarda duran fare altından çıkıyor, kart düşüyor, tekrar hover — sonsuz salınım (copy5, 1366: top 202/204, hover true/false; `page.mouse.move(0,0)` ile sabit 204; childList mutasyonu 0, yani remount değil). Başlık kısalınca kart yukarı kaydı ve `inbox --discounts` probunun önceki tıklamadan kalan fare konumu kenara denk geldi (`discounts.browser.cjs:221` "Devam Et" tıklaması 9 sn zaman aşımı). Diğer kaldırmalar yalnız düğmelerde (`.btn-gold` 313/622, `.btn-ghost` 342), büyük kapsayıcı yok. Yeni probe `scripts/glass-hover.browser.cjs` (fare kartın alt kenarında 1,5 sn; `scripts/run-probes.sh` listesinde, paket 80 → 81).
- **P19-7 PanelPage alt satırı** — `src/components/panel/PanelPage.tsx:87` `text-th-fg-muted` → `text-th-fg-sub` (`AccountPage.tsx:54` ile aynı). Ölçülen: açık tema "Adım N/5" 2,45 → düşük listede değil (WCAG: #6B7280 on #FAFBFC 4,66); koyu tema düşük listede değil (#94A3B8 on #0A0A12 7,69) — `contrast-after7-light.log`, `contrast-after7-dark.log`.

### Ölçüm verisinden çıkan maddeler (fixture düzeltildi, ürün değişmedi)

- **P19-5** — "Geçmiş Tekliflerim" menüsü, "Favori Servislerim", cüzdan/ödeme menüleri (`src/lib/profileMenu.ts:67-68, 101, 107-110`), favoriler başlığı (`FavoritePanel.tsx:84`), "İndirimli Yıkamalar" (`HomeFeed.tsx:79-89`): sahte veri müşteri seçimi (car_wash) ve indirimli işletme listesi vermediği için çıkıyordu. Fixture düzeltildi (`fixtures-s5.cjs`: DISCOUNTED, `th-service-type-<id>`='car_wash'); car_wash seçiminde "Favori Oto Yıkama Servislerim", teklif satırı gizli, "İndirimli Yıkamalar" + "En Beğenilenler" (`oto-yikama/page.tsx:206`) çıkıyor; lead_gen'de `/profilim` Cüzdan/Geçmiş Ödemeler gizli. Görüntüler: `out-after6\shots` (oto-yikama, profilim, profilim-favoriler, profilim-lead_gen × 390/820/1366).
- **P19-7 /profilim/duzenle** — mobil alanları web'de var: Kullanıcı Adı `duzenle/page.tsx:573-575` (salt okunur), E-posta Adresi `:596-597`, Cinsiyet `:628-636` (`src/lib/profileRules.ts:1`; mobil `app/(user)/EditProfile.tsx:790, 837, 892`). Değişiklik yok.
- **Uzun veri** — 42 rota üç genişlikte uzun veriyle ölçüldü: taşma 0 (`out-long6`). Kırpılanlar bilinçli: ödeme geçmişi mağaza adı (üç nokta) ve yorum önizlemesi (line-clamp); düzeltme yok.

### Eski beklentisi değişen testler (eski → yeni, neden)

- `scripts/service-detail-view.test.cjs:117-122` — eski: h1 = işletme adı, sayfa başlığı yok; yeni: PanelPage props `['Servis Detayı', 'Hizmet bilgileri ve randevu']`, sayfa kendi h1'ini çizmez, işletme adı h2. Neden: P19-4, tek h1 panel başlığı.
- `scripts/service-entry.browser.cjs` — `:1145` işletme adı `level: 1` → `level: 2`; `:1528, 1652, 1662, 1665, 1676` `h1(işletme adı)` → `heading(işletme adı)`; `:1530-1532` eklendi: `h1('Servis Detayı')`, sayfada tam olarak 1 h1, alt satır "Hizmet bilgileri ve randevu". Hata durumları (`:1672` "Servis bilgileri yüklenemedi", `:1679` "Servis Bulunamadı") h1 olarak aynı. Gerçek hata gizlemiyor: yeni beklenti eskisinden sıkı (başlık metni + tek h1 + alt satır + işletme adı görünür h2). Kırmızı: copy5 `service-entry` FAIL (level-1 işletme adı bulunamadı); yeşil: copy5 tekil exit 0 (219 s).
- `scripts/panel-subroutes.test.cjs:223-224` — eski: müşteri "Randevular" / "Randevularınızı buradan yönetin"; yeni: "Randevularım" / "Oto Yıkama", localStorage stub'ı HEAD hâlinde (`getItem: () => null`, yani seçim yokken de "Oto Yıkama"; ilk turun `th-service-type-14`='car_wash' stub'ı geri alındı). Neden: P19-3 koşulsuz. İlk turun `scripts/noshow-visibility.test.cjs` ServiceMode stub'ı (`useStoredServiceType`) da geri alındı; dosyanın P19 değişikliği kalmadı.

### Komutlar ve sonuçlar

- web2 (son hâl): `node --test scripts/*.test.cjs` → 1504/1504 (35 s); `npx.cmd tsc --noEmit` → 0 hata; `npm.cmd run lint` → 0 hata/uyarı.
- copy7: `tools/setup-copy.ps1 -Name copy7` (59 dosya; src 444 / scripts 134 / public 30, web2 ile birebir), `npm run build` → BUILD_ID `sLwrdgnJ5scz0izXJJ3Zj` (80 s).
- copy8 (ikinci tur): `tools/setup-copy.ps1 -Name copy8` (59 dosya; src 444 / scripts 134 / public 30, web2 ile içerik birebir — CRLF→LF normalize sonrası 0 fark; HEAD'den gelen dosyalar arşivde LF, çalışma kopyasında CRLF), `npm run build` → BUILD_ID `aEzWyoigmKvOtELpN4AOx` (64 s).
- glass-hover: kırmızı copy5 1366 (`tops 202/204`, hover true/false) → yeşil copy6 ve copy7 390/820/1366 (`tops` tek değer, hover hep true, transform none).
- TAM paket (ikinci tur): `tools/probes.sh copy8 p19-probes8` → **81/82** ok, FAIL 1 (`result-window`), INVALID 0, "SOME PROBES FAILED", exit 123, 1083 sn (logs\p19-probes8.txt). 82/82 değil; paket, test betiği düzeltmesinden sonra yinelenmedi (yalnız test betiği değişti, aşağıda).
- result-window (copy8 paketindeki tek FAIL): kök neden testte yarış — `scripts/result-window.browser.cjs` `reread()` sayaç `reads.list`'i tetikten (`th-appointment-refresh` olayı) SONRA okuyordu; okuma o arada biterse artış kaçırılıyor (hata kaydı: liste "Tümü (1)"e inmiş, odak `article#appointment-33`; "the list was read again", :111/:172). Düzeltme: `reread(trigger)` — sayaç tetikten ÖNCE, tetik çalışır, sonra beklenir; iki çağrı (B, C) aynı biçimde; iddia ve süreler gevşetilmedi, sabit bekleme eklenmedi. Aynı desen başka probe'da yok: `appointments-list.browser.cjs:297, 431, 591`, `selection.browser.cjs:628`, `service-discounts.browser.cjs:361` `waitForResponse`'u tetikten önce kuruyor. Kanıt (copy8, `%TEMP%\p19\rw8`): eski hâl + tetik ile sayaç okuması arasına 400 ms → 3/3 "the list was read again" ile düştü; yeni hâl + tetikten sonra 400 ms → 3/3 geçti; geçici kod kaldırıldı. Düzeltilmiş betik copy8'e kopyalandı (web2 ile bayt bayt aynı): 10 ardışık koşu 10/10 (85 sn), 4 paralel yük × 3 tur 12/12 (42 sn; paralel kopyalar yalnız çıktı klasörü ile ayrışır).
- TAM paket (ilk tur): `tools/probes.sh copy7 p19-probes7` → 82/82 ok (liste 81 + glass-hover), FAIL 0, INVALID 0, "ALL PROBES PASSED", exit 0, 1014 sn (logs\p19-probes7.txt; service-entry 233 s, inbox--discounts 31 s, glass-hover 20 s, booking-steps 390/820/1366 ok). Sandbox içindeki deneme (p19-probes6.txt) playwright önbelleğine erişilemediği için 82/82 "Cannot find module" ile düştü; sayılmaz.
- İlk paket (copy5, düzeltmelerden önce): 79 ok / 2 FAIL (`service-entry` → beklenti güncellendi; `inbox--discounts` → P19-6 hover düzeltmesi), exit 123.

### Görüntüler

`%TEMP%\p19\out-after6\shots`, `out-long6\shots` (46 rota × 3 genişlik), `contrast-shots-before`, `contrast-shots-after7-light`, `contrast-shots-after7-dark` (randevu 1–3. adımlar), `hover-shots\hover-edge-1366.png`, `copy7\output\playwright\glass-hover\`, `copy8\output\playwright\result-window*` (tekil koşular; `-p1..p4` paralel kopyalar).

### Sınırlar

- /randevu 4.–5. adım (Tarih/Saat, Onay) tarayıcı kontrast ölçümüne fixture'da tarih/saat seçimi olmadığı için girilmedi; ölçüm 1.–3. adımlarda.
- Pasif "Devam Et" 2,49 (açık tema) dokunulmadı; koyu temada tarayıcı tarayıcısı gradyan zemini okumadığı için 1,03 bildirir (artefakt; görüntüde soluk altın zemin üzerine koyu metin, pasif düğme).
- Ölçümde "kapsam dışı" satırlar UI-NOTLARI B'nin diğer maddeleri (başka ajan).
- copy8'in paket sonucu 81/82 + düzeltilen `result-window` testinin tekil koşularıdır (10 ardışık, 4 paralel × 3 tur); 82/82 olarak okunmamalı. copy8'de 138'lik ölçüm (p19s5.browser.cjs) koşulmadı.
- Koyulaştırılan metinler (P19-2) bilinçli fark: mobil sarı/soluk (`CarWashAppointment.tsx:4250, 8109`), web okunurluk için ayrışır; kullanıcı kararı bekliyor.

## Eşitleme turu kapanışı (2026-12-26)

Commit edilmedi, canlıda değil. Kural: mobilde olup web'de olmayan özellik, buton ve API kalmaz.

- Giriş penceresi: işletme seçici X, arka plan ve Escape ile kapanır, kapatınca oturum yazılmaz; geç gelen hesap yanıtı eski seçiciyi açmaz (`LoginModal.tsx`).
- Onay metinleri ekranda açılır (`LegalReader.tsx`; mobil `LegalModal.tsx`). Metin yüklenemezse ya da sürüm uyuşmazsa yeni sekme bağlantısı kalır.
- Tanıtım: her slaytta tek "İlerle" ve "Geç", "Geri" yok (mobil `Onboarding.tsx:3002-3023`).
- `/hizmet-sec`: oval slider ve mobil kart ölçüleri; 390x844'te altı kart ilk ekrana sığar.
- Bildirim zili: odak pencere kalktıktan sonra döner; hesap ya da işletme değişince açık pencere kapanır (`NotificationBell.tsx`, `PanelHero.tsx`).
- Kampanya uygunluğu tıklama anındaki oturumla sorulur (`DiscountPanel.tsx`, `useCampaignGate.ts`).

Doğrulama: birim 1617/1617, tsc 0, lint temiz; temiz kopya copy13 (BUILD_ID `AvTgFvNlw_LZUtSqqXdLC`) TAM tarayıcı paketi 82/82; bağımsız kapanış incelemesi "yayına uygun". Kopyadan sonra yalnız `scripts/p19-auth-parity.test.cjs` değişti (gerçek saate bağlı bekleme test denetimine alındı).

Bilinen sınırlar:
- Teklifte tamamlanma tarihi, ödenen tutar ve not: backend kopyası `400 FIELDS_NOT_ALLOWED` döndürür (`appointment.js:3383-3389`); canlı doğrulanmadı.
- Misafir oturumu kotası IP başına 10 / 10 dk ve toplam 120 / saat (`guest-auth.js:9-10`); web ziyaretçileri tek IP sayılabilir.

### Kullanıcı kararları ve alt çubuk (2026-12-26)

- Alt çubuk 1024 pikselin altında yalnız sekme köklerinde: `/oto-yikama`, `/profilim/randevular`, `/asistan`, `/firsatlar`, `/profilim`, `/isletmem`; işletme hesabında ayrıca `/isletmem/kazanc` (`panelTabs.ts` `isTabBarPath`; mobil `(tabs)/_layout.tsx:636-650`, `Campaigns.tsx:570`). Alt sayfalardaki sabit kutular ekranın altına oturur.
- Panel alt bilgisi telefonda da kalır (mobilde yok, kullanıcı kararı).
- Giriş sonrası hedef bugünkü gibi kalır.
- Web'de fazladan olan "Şifre Değiştir", kazanç süzgeci ve yardım araması kalır.

- Canlı bağlantı (socket) her panel sayfasında tek ve açık; çubuksuz sayfada yalnız rozet isteği atlanır (`PanelNav.tsx`).

Doğrulama: birim 1629/1629, tsc 0, lint temiz; temiz kopya copy16 (BUILD_ID `KAC8gnRFup28UdBW1mAu_`) TAM tarayıcı paketi 82/82; bağımsız inceleme "yayına uygun".

Bilinen sınır: socket art arda 10 başarısız denemeden sonra yeniden bağlanmayı bırakır; sayfa yenilenince ya da hesap değişince yeniden kurulur (`appointmentEvents.ts`, önceden var).
