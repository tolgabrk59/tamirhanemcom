# STRAPI API DETAYLARI
**Proje:** tamirhanem (Strapi v4)
**Tarih:** 2026-12-18
**Toplam route:** 239
**Toplam API:** 80+

## API Listesi (Route Sayısı ile)

| # | API Adı | Route Sayısı | Content Type | Dosya |
|---|---|---|---|---|
| 1 | appointment | 42 | ✓ | api/appointment/routes/appointment.js |
| 2 | support-conversation | 14 | ✓ | api/support-conversation/routes/support-conversation.js |
| 3 | payment | 13 | ✗ (custom) | api/payment/routes/payment.js |
| 4 | service-user-wash-count | 12 | ✓ | api/service-user-wash-count/routes/service-user-wash-count.js |
| 5 | wash-home-campaign | 11 | ✓ | api/wash-home-campaign/routes/wash-home-campaign.js |
| 6 | service | 11 | ✓ | api/service/routes/service.js |
| 7 | service-pricing | 10 | ✓ | api/service-pricing/routes/service-pricing.js |
| 8 | notification | 9 | ✓ | api/notification/routes/notification.js |
| 9 | user-loyalty | 7 | ✓ | api/user-loyalty/routes/user-loyalty.js |
| 10 | wallet | 7 | ✓ | api/wallet/routes/wallet.js |
| 11 | transaction | 7 | ✓ | api/transaction/routes/transaction.js |
| 12 | service-discount | 6 | ✓ | api/service-discount/routes/service-discount.js |
| 13 | weather | 5 | ✓ | api/weather/routes/weather.js |
| 14 | platform-loyalty | 4 | ✗ (custom) | api/platform-loyalty/routes/platform-loyalty.js |
| 15 | push-token | 4 | ✓ | api/push-token/routes/push-token.js |
| 16 | financial-report | 4 | ✓ | api/financial-report/routes/financial-report.js |
| 17 | vehicle | 4 | ✓ | api/vehicle/routes/vehicle.js |
| 18 | referral | 4 | ✓ | api/referral/routes/referral.js |
| 19 | question | 4 | ✓ | api/question/routes/question.js |
| 20 | customer-review | 4 | ✓ | api/customer-review/routes/customer-review.js |
| 21 | saat-kapatma | 4 | ✓ | api/saat-kapatma/routes/saat-kapatma.js |
| 22 | article | 3 | ✓ | api/article/routes/article.js |
| 23 | arac-dataveri | 3 | ✓ | api/arac-dataveri/routes/arac-dataveri.js |
| 24 | web-guest-booking | 3 | ✗ (custom) | api/web-guest-booking/routes/web-guest-booking.js |
| 25 | statistic | 3 | ✗ (custom) | api/statistic/routes/statistic.js |
| 26 | kullanici-engeli | 3 | ✓ | api/kullanici-engeli/routes/kullanici-engeli.js |
| 27 | legal-document | 3 | ✓ | api/legal-document/routes/legal-document.js |
| 28 | merchant | 3 | ✓ | api/merchant/routes/merchant.js |
| 29 | google-auth | 2 | ✗ (custom) | api/google-auth/routes/google-auth.js |
| 30 | otp | 2 | ✗ (custom) | api/otp/routes/otp.js |
| 31 | apple-auth | 2 | ✗ (custom) | api/apple-auth/routes/apple-auth.js |
| 32 | facebook-auth | 2 | ✗ (custom) | api/facebook-auth/routes/facebook-auth.js |
| 33 | password-recovery | 2 | ✗ (custom) | api/password-recovery/routes/password-recovery.js |
| 34 | cart-item | 2 | ✓ | api/cart-item/routes/cart-item.js |
| 35 | hizmet-bekleme | 2 | ✓ | api/hizmet-bekleme/routes/hizmet-bekleme.js |
| 36 | kronik-sorun | 2 | ✓ | api/kronik-sorun/routes/kronik-sorun.js |
| 37 | auth-availability | 2 | ✗ (custom) | api/auth-availability/routes/auth-availability.js |
| 38 | bolge-bekleme | 2 | ✓ | api/bolge-bekleme/routes/bolge-bekleme.js |
| 39 | technician | 2 | ✓ | api/technician/routes/technician.js |
| 40 | icerik-bildirimi | 1 | ✓ | api/icerik-bildirimi/routes/icerik-bildirimi.js |
| 41 | servis-islem-gecikmesi | 1 | ✓ | api/servis-islem-gecikmesi/routes/servis-islem-gecikmesi.js |
| 42 | quote | 1 | ✓ | api/quote/routes/quote.js |
| 43 | distance-matrix | 1 | ✗ (custom) | api/distance-matrix/routes/distance-matrix.js |
| 44 | app-config | 1 | ✗ (custom) | api/app-config/routes/app-config.js |
| 45 | campaign | 1 | ✓ | api/campaign/routes/campaign.js |
| 46 | assistant | 1 | ✗ (custom) | api/assistant/routes/assistant.js |
| 47 | guest-auth | 1 | ✗ (custom) | api/guest-auth/routes/guest-auth.js |
| 48 | faq | 1 | ✓ | api/faq/routes/faq.js |
| 49 | customer-debt | 1 | ✓ | api/customer-debt/routes/customer-debt.js |

## Custom API'ler (Content Type Yok)

Bu API'ler Strapi content type değil, custom controller/service ile çalışır:

| API | Route | Handler | Auth |
|---|---|---|---|
| payment | POST /payment/initialize | payment.initialize | Evet |
| payment | POST /payment/initialize-card | payment.initializeCard | Evet |
| payment | POST /payment/wallet | payment.walletPayment | Evet |
| payment | POST /payment/callback | payment.callback | Hayır |
| payment | GET /payment/callback/success | payment.callbackSuccess | Hayır |
| payment | POST /payment/callback/success | payment.callbackSuccess | Hayır |
| payment | GET /payment/callback/fail | payment.callbackFail | Hayır |
| payment | POST /payment/callback/fail | payment.callbackFail | Hayır |
| payment | POST /payment/webhook | payment.webhook | Hayır |
| payment | POST /payment/refund | payment.refund | Evet |
| payment | GET /payment/pending/:pendingId | payment.status | Evet |
| payment | GET /payment/status/:id | payment.status | Evet |
| payment | GET /payment/provider | payment.provider | Hayır |
| platform-loyalty | GET /platform-loyalty/my-status | platform-loyalty.getMyStatus | Evet |
| platform-loyalty | GET /platform-loyalty/eligible-services | platform-loyalty.getEligibleServices | Hayır |
| platform-loyalty | POST /platform-loyalty/use-reward | platform-loyalty.useReward | Evet |
| platform-loyalty | POST /platform-loyalty/cancel-reward | platform-loyalty.cancelReward | Evet |
| web-guest-booking | POST /web-guest-booking/send-otp | web-guest-booking.sendOtp | Hayır |
| web-guest-booking | POST /web-guest-booking/verify-and-register | web-guest-booking.verifyAndRegister | Hayır |
| web-guest-booking | GET /web-guest-booking/check | web-guest-booking.check | Hayır |
| statistic | GET /statistics/dashboard | statistic.getDashboardStats | Evet |
| statistic | GET /statistics/revenue-chart | statistic.getRevenueChart | Evet |
| statistic | GET /statistics/appointments-chart | statistic.getAppointmentsChart | Evet |
| google-auth | POST /google-auth/login | google-auth.login | Hayır |
| google-auth | POST /google-auth/register | google-auth.register | Hayır |
| otp | POST /otp/send | otp.send | Hayır |
| otp | POST /otp/verify | otp.verify | Hayır |
| apple-auth | POST /apple-auth/login | apple-auth.login | Hayır |
| apple-auth | POST /apple-auth/register | apple-auth.register | Hayır |
| facebook-auth | POST /facebook-auth/login | facebook-auth.login | Hayır |
| facebook-auth | POST /facebook-auth/register | facebook-auth.register | Hayır |
| password-recovery | POST /password-recovery/send-otp | password-recovery.sendOTP | Hayır |
| password-recovery | POST /password-recovery/reset | password-recovery.reset | Hayır |
| auth-availability | GET /auth/check-username | auth-availability.checkUsername | Hayır |
| auth-availability | GET /auth/check-phone | auth-availability.checkPhone | Hayır |
| distance-matrix | GET /distance-matrix | distance-matrix.calculate | Hayır |
| app-config | GET /app-config | app-config.getConfig | Hayır |
| assistant | POST /assistant/chat | assistant.chat | Evet |
| guest-auth | POST /guest-auth/login | guest-auth.login | Hayır |

## Doğrulanamayanlar

| Konu | Neden |
|---|---|
| Bazı route'ların istek/yanıt alanları | Controller kodu okunmadı |
| Bazı route'ların auth gereksinimleri | Route dosyasında auth config yok |
| Strapi built-in API'ler (users-permissions, upload) | Custom değil, Strapi core |