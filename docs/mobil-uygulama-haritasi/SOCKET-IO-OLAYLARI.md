# SOCKET.IO OLAYLARI
**Proje:** tamirhanem (Expo/React Native ↔ Strapi v4)
**Tarih:** 2026-12-18

## Bağlantı Yapılandırması

| Parametre | Değer | Dosya |
|---|---|---|
| Host | `https://api.tamirhanem.net` | scripts/socket.js:14 |
| Transports | websocket, polling | scripts/socket.js:15 |
| withCredentials | true | scripts/socket.js:16 |
| reconnection | true (10 deneme) | scripts/socket.js:17-18 |
| reconnectionDelay | 1000ms | scripts/socket.js:19 |
| autoConnect | false (auth sonrası) | scripts/socket.js:20 |
| Auth | JWT (AsyncStorage) | scripts/socket.js:24-28 |

## Oda Katılımı

| Olay | Yön | Payload | Dosya |
|---|---|---|---|
| joinRoom | Client → Server | `{userId, serviceId}` | scripts/socket.js:42-58, CarWashHome.tsx:1218 |

## Client Tarafı (Frontend)

| Olay | Yön | Payload | Ekran | Dosya:Satır |
|---|---|---|---|---|
| connect | Server → Client | socket.id | CarWashHome | CarWashHome.tsx:1236 |
| newNotification | Server → Client | notification object | CarWashHome | CarWashHome.tsx:1237 |
| notificationUpdated | Server → Client | notification object | CarWashHome | CarWashHome.tsx:1238 |
| appointmentUpdated | Server → Client | appointment object | CarWashHome | CarWashHome.tsx:1240 |
| appointment:completed | Server → Client | appointment object | CarWashHome | CarWashHome.tsx:1241 |
| appointment:completionConfirmed | Server → Client | appointment object | CarWashHome | CarWashHome.tsx:1242 |
| appointment:issue_reported | Server → Client | appointment object | CarWashHome | CarWashHome.tsx:1243 |
| appointment:customerNoShow | Server → Client | appointment object | CarWashHome | CarWashHome.tsx:1244 |
| appointment:autoNoShow | Server → Client | appointment object | CarWashHome | CarWashHome.tsx:1245 |
| appointment:updated | Server → Client | appointment object | CarWashHome | CarWashHome.tsx:1239 |

## Server Tarafı (Backend)

### appointment (20 olay)

| Olay | Yön | Tetikleyici | Dosya:Satır |
|---|---|---|---|
| appointment:created | Server → Client | Randevu oluşturuldu | appointment/controllers/appointment.js:2385,2388; appointment/content-types/appointment/lifecycles.js:325 |
| appointment:accepted | Server → Client | Randevu kabul edildi | appointment/controllers/appointment.js:4001 |
| appointment:cancelled | Server → Client | Randevu iptal edildi | appointment/controllers/appointment.js:3346,3350 |
| appointment:claimed | Server → Client | Randevu pool'dan alındı | appointment/controllers/appointment.js:4478 |
| appointment:completed | Server → Client | Randevu tamamlandı | appointment/controllers/appointment.js:4981,4987 |
| appointment:confirmAttendance | Server → Client | Katılım onaylandı | appointment/controllers/appointment.js:6392 |
| appointment:customerClaimedDelivery | Server → Client | Müşteri teslimatı aldı | appointment/controllers/appointment.js:5944,5948 |
| appointment:customerReportProgress | Server → Client | Müşteri ilerleme bildirdi | appointment/controllers/appointment.js:6216,6220 |
| appointment:dateMatched | Server → Client | Tarih eşleşti | appointment/controllers/appointment.js:3778,3782 |
| appointment:issue_reported | Server → Client | Sorun bildirildi | appointment/controllers/appointment.js:6892 |
| appointment:noShow | Server → Client | Gelmedi | appointment/controllers/appointment.js:5614,5620 |
| appointment:offerAccepted | Server → Client | Teklif kabul edildi | appointment/controllers/appointment.js:2692 |
| appointment:offered | Server → Client | Teklif gönderildi | appointment/controllers/appointment.js:2576,2580 |
| appointment:offerRejected | Server → Client | Teklif reddedildi | appointment/controllers/appointment.js:2802 |
| appointment:reportDelay | Server → Client | Gecikme bildirildi | appointment/controllers/appointment.js:6321,6325 |
| appointment:updated | Server → Client | Randevu güncellendi | appointment/controllers/appointment.js:6142,6143 |
| appointment:vehicleReceived | Server → Client | Araç teslim alındı | appointment/controllers/appointment.js:6028,6032 |
| pool:offer-accepted | Server → Client | Pool teklif kabul | appointment/controllers/appointment.js:4729 |
| pool:offer-received | Server → Client | Pool teklif alındı | appointment/controllers/appointment.js:4603 |
| pool:offer-rejected | Server → Client | Pool teklif reddedildi | appointment/controllers/appointment.js:4738 |

### notification (2 event)

| Olay | Yön | Tetikleyici | Dosya:Satır |
|---|---|---|---|
| newNotification | Server → Client | Yeni bildirim | notification/content-types/notification/lifecycles.js:205; appointment/lifecycles/after-update/*.js (genel dizin işaretçisi; kesin satır atfı değil) |
| notificationUpdated | Server → Client | Bildirim güncellendi | notification/content-types/notification/lifecycles.js:316 |

### customer-review (1 event)

| Olay | Yön | Tetikleyici | Dosya:Satır |
|---|---|---|---|
| customer-review:created | Server → Client | Yeni müşteri yorumu | customer-review/controllers/customer-review.js:103 |

### message (1 event)

| Olay | Yön | Tetikleyici | Dosya:Satır |
|---|---|---|---|
| message | Server → Client | Yeni mesaj | message/controllers/message.js:100 |

### rating (1 event)

| Olay | Yön | Tetikleyici | Dosya:Satır |
|---|---|---|---|
| rating:created | Server → Client | Yeni puan | rating/controllers/rating.js:237,240 |

### vehicle (4 event)

| Olay | Yön | Tetikleyici | Dosya:Satır |
|---|---|---|---|
| vehicle:created | Server → Client | Yeni araç | vehicle/controllers/vehicle.js:532 |
| vehicle:deleted | Server → Client | Araç silindi | vehicle/controllers/vehicle.js:664 |
| vehicle:updated | Server → Client | Araç güncellendi | vehicle/controllers/vehicle.js:616 |
| vehicle:verified | Server → Client | Araç doğrulandı | vehicle/controllers/vehicle.js:159 |

### weather (1 event)

| Olay | Yön | Tetikleyici | Dosya:Satır |
|---|---|---|---|
| weather:updated | Server → Client | Hava durumu güncellendi | weather/services/weather.js:297 |

## Özet

| Kategori | Event Sayısı |
|---|---|
| appointment | 20 |
| notification | 2 |
| customer-review | 1 |
| message | 1 |
| rating | 1 |
| vehicle | 4 |
| weather | 1 |
| **Toplam** | **30** |

Toplam, yerel `src/api` kopyasındaki doğrudan `.emit(...)` çağrılarında bulunan 30 farklı olay adını kapsar. İstemci tablosu bu toplama ayrıca eklenmez; 43 kesin dosya:satır atfı wildcard hariçtir.

## Web Karşılığı

| Event | Web'de Kullanılabilirlik | Not |
|---|---|---|
| appointment:* | ✓ WebSocket | Aynı Strapi backend |
| notification* | ✓ WebSocket | Aynı Strapi backend |
| customer-review:created | ✓ WebSocket | Aynı Strapi backend |
| message | ✓ WebSocket | Aynı Strapi backend |
| rating:created | ✓ WebSocket | Aynı Strapi backend |
| vehicle:* | ✓ WebSocket | Aynı Strapi backend |
| weather:updated | ✓ WebSocket | Aynı Strapi backend |
| pool:* | ✓ WebSocket | Aynı Strapi backend |