# API VERİ AKIŞI
**Proje:** tamirhanem (Expo/React Native → Strapi v4)
**API Host:** `https://api.tamirhanem.net/api`
**Konum:** `Z:\my-strapi-v4-frontend` (frontend) + `Z:\my-strapi-v4-backend` (backend)
**Tarih:** 2026-12-18

## Auth Yöntemleri

| Yöntem | Endpoint | Dosya | Satır |
|---|---|---|---|
| OTP | `POST /otp/send` | SignUp.tsx | 224 |
| OTP | `POST /otp/verify` | SignUp.tsx | 986 |
| Google | `POST /google-auth/login` | useGoogleAuth.ts | 108 |
| Google | `POST /google-auth/register` | useGoogleAuth.ts | 169 |
| Apple | `POST /apple-auth/*` | useAppleAuth.ts | 44 |
| Facebook | `POST /facebook-auth/login` | useFacebookAuth.ts | 102 |
| Facebook | `POST /facebook-auth/register` | useFacebookAuth.ts | 163 |
| Şifre | `POST /users-permissions/connect` | SignIn.tsx | (doğrulanmadı) |
| Guest | `POST /guest-auth/*` | (doğrulanmadı) | - |
| Pattern | `POST /users/set-pattern` | SetPattern.tsx | (doğrulanmadı) |
| JWT | Bearer token (AsyncStorage) | apiClient.ts | 44-48 |

## Strapi Backend Route'ları (250 açık tanım)

`src/api` ve `src/extensions` altındaki açık yöntem/yol tanımları: **239 + 11 = 250**. Strapi’nin otomatik CRUD ve varsayılan eklenti rotaları sayılmadı.

### appointment (42 route)
| Method | Path | Handler | Auth |
|---|---|---|---|
| GET | /appointments | api::appointment.appointment.find | Evet |
| GET | /appointments/my-offer-requests | api::appointment.appointment.myOfferRequests | Evet |
| GET | /appointments/general-pool | api::appointment.appointment.findGeneralPool | Evet |
| POST | /appointments/:id/archive | api::appointment.appointment.archive | Evet |
| POST | /appointments/:id/hide-history | api::appointment.appointment.hideHistory | Evet |
| GET | /appointments/:id | api::appointment.appointment.findOne | Evet |
| POST | /appointments | api::appointment.appointment.create | Evet |
| POST | /appointments/:id/report-issue | api::appointment.appointment.reportIssue | Evet |
| PUT | /appointments/:id | api::appointment.appointment.update | Evet |
| DELETE | /appointments/:id | api::appointment.appointment.delete | Evet |
| POST | /appointments/:id/reject | api::appointment.appointment.reject | Evet |
| POST | /appointments/:id/offer | api::appointment.appointment.offer | Evet |
| POST | /appointments/:id/accept-offer | api::appointment.appointment.acceptOffer | Evet |
| POST | /appointments/:id/reject-offer | api::appointment.appointment.rejectOffer | Evet |
| POST | /appointments/:id/accept | api::appointment.appointment.accept | Evet |
| POST | /appointments/:id/cancel | api::appointment.appointment.cancel | Evet |
| POST | /appointments/:id/matchDate | api::appointment.appointment.matchDate | Evet |
| POST | /appointments/:id/claim-from-pool | api::appointment.appointment.claimFromPool | Evet |
| POST | /appointments/:id/send-offer-from-pool | api::appointment.appointment.sendOfferFromPool | Evet |
| POST | /appointments/:id/accept-pool-offer | api::appointment.appointment.acceptPoolOffer | Evet |
| POST | /appointments/:id/send-reminder | api::appointment.appointment.sendReminder | Evet |
| POST | /appointments/:id/confirm-completion | api::appointment.appointment.confirmCompletion | Evet |
| POST | /appointments/:id/check-location-completion | api::appointment.appointment.checkLocationCompletion | Evet |
| PUT | /appointments/:id/update-progress | api::appointment.appointment.updateProgress | Evet |
| GET | /appointments-odeme-durumu | api::appointment.appointment.odemeDurumuToplu | Evet |
| GET | /appointments/:id/odeme-durumu | api::appointment.appointment.odemeDurumu | Evet |
| POST | /appointments/:id/extend-duration | api::appointment.appointment.extendDuration | Evet |
| POST | /appointments/:id/service-cancel | api::appointment.appointment.serviceCancel | Evet |
| POST | /appointments/:id/no-show | api::appointment.appointment.noShow | Evet |
| POST | /appointments/:id/vehicle-delivered | api::appointment.appointment.vehicleDelivered | Evet |
| POST | /appointments/:id/vehicle-received | api::appointment.appointment.vehicleReceived | Evet |
| POST | /appointments/:id/request-new-date | api::appointment.appointment.requestNewDate | Evet |
| POST | /appointments/:id/customer-no-show | api::appointment.appointment.customerNoShow | Evet |
| POST | /appointments/:id/customer-report-progress | api::appointment.appointment.customerReportProgress | Evet |
| POST | /appointments/:id/report-delay | api::appointment.appointment.reportDelay | Evet |
| POST | /appointments/:id/confirm-attendance | api::appointment.appointment.confirmAttendance | Evet |
| POST | /appointments/:id/refund-wallet | api::appointment.appointment.refundWallet | Evet |
| POST | /appointments/:id/refund-card | api::appointment.appointment.refundCard | Evet |
| PUT | /appointments/:id/matchDate | appointment.matchDate | Evet |
| PUT | /appointments/:id/service-cancel | appointment.serviceCancel | Evet |
| POST | /appointments/:id/refund-wallet | appointment.refundWallet | Evet |
| POST | /appointments/:id/refund-card | appointment.refundCard | Evet |

### support-conversation (14 route)
| Method | Path | Handler |
|---|---|---|
| (detay doğrulanmadı - Z: drive yavaşlığı) | | |

### payment (13 route)
| Method | Path | Handler |
|---|---|---|
| (detay doğrulanmadı) | | |

### service-user-wash-count (12 route)
| Method | Path | Handler |
|---|---|---|
| (detay doğrulanmadı) | | |

### wash-home-campaign (11 route)
| Method | Path | Handler |
|---|---|---|
| (detay doğrulanmadı) | | |

### service (11 route)
| Method | Path | Handler |
|---|---|---|
| GET | /services | api::service.service.find |
| GET | /services/:id | api::service.service.findOne |
| PUT | /services/:id | api::service.service.update |
| (diğerleri doğrulanmadı) | | |

### service-pricing (10 route)
### notification (9 route)
### user-loyalty (7 route)
### wallet (7 route)
### transaction (7 route)
### service-discount (6 route)
### weather (5 route)
### platform-loyalty (4 route)
### push-token (4 route)
### financial-report (4 route)
### vehicle (4 route)
### referral (4 route)
### question (4 route)
### customer-review (4 route)
### saat-kapatma (4 route)
### article (3 route)
### arac-dataveri (3 route)
### web-guest-booking (3 route)
### statistic (3 route)
### kullanici-engeli (3 route)
### legal-document (3 route)
### merchant (3 route)
### google-auth (2 route)
### otp (2 route)
### apple-auth (2 route)
### facebook-auth (2 route)
### password-recovery (2 route)
### cart-item (2 route)
### hizmet-bekleme (2 route)
### kronik-sorun (2 route)
### auth-availability (2 route)
### bolge-bekleme (2 route)
### technician (2 route)
### icerik-bildirimi (1 route)
### servis-islem-gecikmesi (1 route)
### quote (1 route)
### distance-matrix (1 route)
### app-config (1 route)
### campaign (1 route)
### assistant (1 route)
### guest-auth (1 route)
### faq (1 route)
### customer-debt (1 route)

### users-permissions eklenti rotaları (11)

Kaynak dosya:satır konumları `src/extensions/users-permissions/` köküne göredir.

| Yöntem | Yol | Kaynak |
|---|---|---|
| POST | `/auth/change-password` | `routes/auth.js:4` |
| GET | `/users/me/loyalty-status` | `routes/loyalty.js:4` |
| POST | `/users/me/claim-reward` | `routes/loyalty.js:13` |
| POST | `/users/me/generate-reward-token` | `routes/loyalty.js:22` |
| POST | `/users/me/validate-reward-token` | `routes/loyalty.js:31` |
| POST | `/users/set-pattern` | `strapi-server.js:241` |
| POST | `/users/verify-pattern` | `strapi-server.js:253` |
| DELETE | `/users/remove-pattern` | `strapi-server.js:266` |
| GET | `/user-preference` | `strapi-server.js:615` |
| PUT | `/user-preference` | `strapi-server.js:625` |
| DELETE | `/users/delete-account` | `strapi-server.js:662` |

## Frontend → Backend Eşleşmesi

### CarWashHome.tsx (7473 satır)
| Frontend Çağrı | Backend Route | Dosya:Satır |
|---|---|---|
| `apiFetch('/referrals/my-code')` | referral | CarWashHome.tsx:5867 |
| `apiFetch('/services/${id}?populate=*')` | service | CarWashHome.tsx:6270 |
| `apiFetch(url)` (dinamik) | service/campaign | CarWashHome.tsx:6339 |
| `useWashHomeCampaigns` hook | wash-home-campaign | hooks/useWashHomeCampaigns.ts |
| `usePaymentMode` hook | app-config | hooks/usePaymentMode.ts:71 |

### CarWashMyAppointments.tsx (7858 satır)
| Frontend Çağrı | Backend Route | Dosya:Satır |
|---|---|---|
| `apiFetch('/appointments/${id}/archive')` | appointment | CarWashMyAppointments.tsx:419 |
| `apiFetch('/servis-islem-gecikmeleri')` | servis-islem-gecikmesi | CarWashMyAppointments.tsx:651 |
| `apiFetch('/appointments/${id}/send-reminder')` | appointment | CarWashMyAppointments.tsx:742,771 |
| `apiFetch('/services/${id}?populate[working_hours]')` | service | CarWashMyAppointments.tsx:825 |
| `apiFetch('/appointments/${id}/update-progress')` | appointment | CarWashMyAppointments.tsx:2500 |
| `apiFetch('/appointments/${id}/no-show')` | appointment | CarWashMyAppointments.tsx:2634 |
| `apiFetch('/ratings')` | rating | CarWashMyAppointments.tsx:2702 |
| `apiFetch('/customer-reviews')` | customer-review | CarWashMyAppointments.tsx:2857 |
| `apiFetch('/appointments/${id}/matchDate')` | appointment | CarWashMyAppointments.tsx:7838,7870 |

### service-detail.tsx (4228 satır)
| Frontend Çağrı | Backend Route | Dosya:Satır |
|---|---|---|
| (detay doğrulanmadı - büyük dosya) | service, appointment, rating | - |

### Onboarding.tsx (5752 satır)
| Frontend Çağrı | Backend Route | Dosya:Satır |
|---|---|---|
| `fetch('/vehicles/supported-countries')` | vehicle | Onboarding.tsx:1169 |
| `axios.post('/otp/send')` | otp | Onboarding.tsx:1403 |
| `axios.get('/referrals/validate/${code}')` | referral | Onboarding.tsx:1480 |
| `fetch('/upload')` | (Strapi upload) | Onboarding.tsx:1807 |
| `fetch('/users/${id}')` | (Strapi users) | Onboarding.tsx:1819 |
| `axios.post('/otp/verify')` | otp | Onboarding.tsx:2241 |
| `fetch('/vehicles')` | vehicle | Onboarding.tsx:2346 |

### SignUp.tsx (3161 satır)
| Frontend Çağrı | Backend Route | Dosya:Satır |
|---|---|---|
| `axios.post('/otp/send')` | otp | SignUp.tsx:224 |
| `axios.get('/vehicles/check-plate')` | vehicle | SignUp.tsx:339 |
| `axios.get('/arac-dataveri/unique-brands')` | arac-dataveri | SignUp.tsx:517 |
| `axios.get('/arac-dataveri/models/${make}')` | arac-dataveri | SignUp.tsx:541 |
| `fetch('/vehicles')` | vehicle | SignUp.tsx:612 |
| `axios.get('/referrals/validate/${code}')` | referral | SignUp.tsx:692 |
| `axios.post('/otp/verify')` | otp | SignUp.tsx:986 |

### SignIn.tsx (1239 satır)
| Frontend Çağrı | Backend Route | Dosya:Satır |
|---|---|---|
| `fetch('/users/me?populate[services]')` | (Strapi users) | SignIn.tsx:451 |

### ProfileTab.tsx (1424 satır)
| Frontend Çağrı | Backend Route | Dosya:Satır |
|---|---|---|
| `apiFetch('/upload')` | (Strapi upload) | ProfileTab.tsx:456 |
| `apiFetch('/services/${id}')` | service | ProfileTab.tsx:469,509 |
| `apiFetch('/users/${id}')` | (Strapi users) | ProfileTab.tsx:476,516 |

### PastOffers.tsx (2931 satır)
| Frontend Çağrı | Backend Route | Dosya:Satır |
|---|---|---|
| `apiFetch('/appointments')` | appointment | PastOffers.tsx:181 |
| `apiFetch('/appointments/${id}/hide-history')` | appointment | PastOffers.tsx:689 |

### OdemeTakibi.tsx (1252 satır)
| Frontend Çağrı | Backend Route | Dosya:Satır |
|---|---|---|
| `apiFetch('/appointments/${id}/confirm-completion')` | appointment | OdemeTakibi.tsx |
| `apiFetch('/appointments/${id}/send-reminder')` | appointment | OdemeTakibi.tsx:540 |

### SaatKapatma.tsx (293 satır)
| Frontend Çağrı | Backend Route | Dosya:Satır |
|---|---|---|
| `apiFetch('/saat-kapatmalari/benim')` | saat-kapatma | SaatKapatma.tsx:50 |
| `apiFetch('/services/${id}?populate[working_hours]')` | service | SaatKapatma.tsx:51 |
| `apiFetch('/saat-kapatmalari')` | saat-kapatma | SaatKapatma.tsx:92 |
| `apiFetch('/saat-kapatmalari/${id}')` DELETE | saat-kapatma | SaatKapatma.tsx:124 |

### TechnicianManagement.tsx (1244 satır)
| Frontend Çağrı | Backend Route | Dosya:Satır |
|---|---|---|
| `apiFetch('/technicians/atamalar?service=${id}')` | technician | TechnicianManagement.tsx:212 |
| `apiFetch('/technicians/${id}')` PUT | technician | TechnicianManagement.tsx:327 |
| `apiFetch('/technicians')` POST | technician | TechnicianManagement.tsx:336 |
| `apiFetch('/technicians/${id}')` DELETE | technician | TechnicianManagement.tsx:388 |

### QuestionsAndAnswers.tsx (2182 satır)
| Frontend Çağrı | Backend Route | Dosya:Satır |
|---|---|---|
| `apiFetch('/users/me?populate=*')` | (Strapi users) | QuestionsAndAnswers.tsx:263 |
| `apiFetch('/services?populate=ProfilePicture...')` | service | QuestionsAndAnswers.tsx:375 |
| `apiFetch('/questions/ask')` | question | QuestionsAndAnswers.tsx:429 |
| `apiFetch('/questions/${id}/answer')` | question | QuestionsAndAnswers.tsx:482 |

### PrivacySettings.tsx (585 satır)
| Frontend Çağrı | Backend Route | Dosya:Satır |
|---|---|---|
| `apiFetch('/kullanici-engelleri')` | kullanici-engeli | PrivacySettings.tsx:63 |

### Assistant.tsx (1332 satır)
| Frontend Çağrı | Backend Route | Dosya:Satır |
|---|---|---|
| `apiFetch('/assistant/chat')` | assistant | Assistant.tsx:415 |

## Web'de Kullanılabilirlik

| Endpoint | Web (tamirhanem.com) | Not |
|---|---|---|
| /appointments | ✓ Mevcut (web2/src/app/randevu) | Aynı Strapi backend |
| /services | ✓ Mevcut (web2/src/app/servis-ara) | Aynı Strapi backend |
| /otp/* | ✓ Mevcut (web2/src/app/giris) | Aynı Strapi backend |
| /google-auth/* | ✓ Mevcut | OAuth web akışı |
| /wallet | ✓ Mevcut (web2/src/app/profilim/cuzdanim) | Aynı Strapi backend |
| /referrals | ✓ Mevcut | Aynı Strapi backend |
| /assistant/chat | ✓ Mevcut (web2/src/app/ai/sohbet) | Aynı Strapi backend |
| /campaigns | ✓ Mevcut | Aynı Strapi backend |
| /ratings | ✓ Mevcut (web2/src/app/incelemeler) | Aynı Strapi backend |
| /technicians | ✗ Yok | Web'e eklenmeli |
| /saat-kapatmalari | ✗ Yok | Web'e eklenmeli |
| /servis-islem-gecikmeleri | ✗ Yok | Web'e eklenmeli |
| /service-pricings | ✗ Yok | Web'e eklenmeli |
| /wash-home-campaigns | ✗ Yok | Web'e eklenmeli |
| /kullanici-engelleri | ✗ Yok | Web'e eklenmeli |
| /questions/* | ✗ Yok | Web'e eklenmeli |
| /support-conversations | ✗ Yok | Web'e eklenmeli |
| /push-token | N/A | Web Push API farklı |
| /guest-auth | ✓ Mevcut | Aynı Strapi backend |
| /app-config | ✓ Mevcut | Aynı Strapi backend |

## Doğrulanamayanlar
- support-conversation (14 route) detayları
- payment (13 route) detayları
- service-user-wash-count (12 route) detayları
- wash-home-campaign (11 route) detayları
- service-pricing (10 route) detayları
- notification (9 route) detayları
- user-loyalty (7 route) detayları
- wallet (7 route) detayları
- transaction (7 route) detayları
- service-discount (6 route) detayları
- weather (5 route) detayları
- platform-loyalty (4 route) detayları
- push-token (4 route) detayları
- financial-report (4 route) detayları
- vehicle (4 route) detayları
- referral (4 route) detayları
- question (4 route) detayları
- customer-review (4 route) detayları
- saat-kapatma (4 route) detayları
- article (3 route) detayları
- arac-dataveri (3 route) detayları
- web-guest-booking (3 route) detayları
- statistic (3 route) detayları
- kullanici-engeli (3 route) detayları
- legal-document (3 route) detayları
- merchant (3 route) detayları
- google-auth (2 route) detayları
- otp (2 route) detayları
- apple-auth (2 route) detayları
- facebook-auth (2 route) detayları
- password-recovery (2 route) detayları
- cart-item (2 route) detayları
- hizmet-bekleme (2 route) detayları
- kronik-sorun (2 route) detayları
- auth-availability (2 route) detayları
- bolge-bekleme (2 route) detayları
- technician (2 route) detayları
- icerik-bildirimi (1 route) detayları
- servis-islem-gecikmesi (1 route) detayları
- quote (1 route) detayları
- distance-matrix (1 route) detayları
- app-config (1 route) detayları
- campaign (1 route) detayları
- assistant (1 route) detayları
- guest-auth (1 route) detayları
- faq (1 route) detayları
- customer-debt (1 route) detayları
- Socket.io event'leri
- Strapi collection type şemaları (schema.json)