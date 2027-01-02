# tamirHANEm mobil → web2 uyarlama teknik planı

**Durum:** PLAN. Geliştirme Tolga Bey'in **"başla"** onayından sonra başlar; bu adımda kod yazılmadı, canlı istek atılmadı, deploy/push yapılmadı.
**Tarih:** 18 Aralık 2026 · **Hazırlayan:** Yazılım Şefi · **Yürütücü:** Backend Developer + Frontend Developer · **Bağımsız test:** Kalite
**Dayanak:** `docs/mobil-uygulama-haritasi/` (Kalite PASS @ `977794b`), `web2/src` kaynak taraması, `git log`/`git status` @ `977794b` (dal `cloudflare-workers`).
**Sınır:** Bu belge yalnızca kaynak okumaya dayanır (dosya:satır). "Var" olmak bir isteğin canlıda çalıştığını kanıtlamaz; canlıda doğrulanacaklar Bölüm 8'de ayrıdır.

---

## 0. Yönetici özeti

| Konu | Sonuç |
|---|---|
| **Faz 1 tahmini** | **10–19 kişi-gün** (Frontend 7–14 · Backend 3–5 · entegrasyon/inceleme 1–2). Birimler taslaktan: S 1–2, M 2–4, L ≥5 kişi-gün. |
| **En büyük 3 risk** | 1) Kaydedilmemiş iş çakışması: Faz 1'in dosyalarının çoğu Tolga Bey'in 22 değişmiş + 12 izlenmeyen dosyasında. 2) **web2 üretim hedefidir, canlıda çalışan sürümü doğrulanmadı** (`web2/wrangler.jsonc:29`, `:31` yalnız hedefi gösterir) ve Next.js 14 değil, Next 15 + React 19 + Cloudflare Workers. 3) Ödeme (PayTR) ve Socket.io web2'de yok; Strapi kaynağı bu repoda değil. |
| **Başlamak için** | (a) Tolga Bey'in "başla" onayı, (b) kaydedilmemiş işin commit edilmesi, (c) `feat/mobil-web` worktree'si, (d) Backend Developer için Strapi erişimi (Faz 2'den itibaren şema için zorunlu). |

---

## 1. Düzeltilen varsayımlar (bulgular)

Plan yazılmadan önce doğrulanan ve görev tanımındaki ya da haritadaki bazı bilgileri düzelten bulgular:

1. **web2 = Next.js 15.5.29 + React 19.3.1 + OpenNext (Cloudflare Workers).** Görevdeki "Next.js 14" ifadesi kök `package.json`'a (eski Next 14.2.35 uygulaması) aittir; hedef uygulama `web2/`dir. Geçmiş: `c234fc2` (Next 15 + React 19 yükseltme), `b8962d0`, `977794b` (tamirhanem.com'u Worker'dan sunma).
2. **web2 üretim hedefidir.** `web2/wrangler.jsonc:29` (`custom_domain: tamirhanem.com`; `routes` anahtarı `:28`) ve `:31` (`www.tamirhanem.com/*` zone rotası) üretim hedefini gösterir; **canlıda çalışan sürümü kanıtlamaz** (Bölüm 8 madde 6). `PROJECT_CONTEXT.md:67-69` canlı URL'ler web2 rotaları. `npm run deploy` = üretim. Bu yüzden tüm geliştirme ayrı dal/worktree'de, doğrulama yerelde (`npm run dev -p 3333`).
3. **`ISLEV-LISTESI-VE-ONCELIK.md` "Mevcut" sütunu güvenilir değil.** `giris`, `kampanyalar`, `referral`, `sifre-sifirla` dizinlerini "Mevcut" gösteriyor; `web2/src/app` altında bu dizinler yok. Envanter bu belgeye dayanmaz.
4. **Haritanın eski "Web'de kullanılabilirlik" tablosu eskimiş.** `API-VERI-AKISI.md:285-286` `/technicians` ve `/saat-kapatmalari` için "Web'e eklenmeli" diyor; web2'de bugün ikisi de var (`web2/src/app/isletmem/page.tsx:130-146`, `:171-181`).
5. **web2'de Socket.io istemcisi ve PayTR istemci akışı yok.** `web2/src` içinde `socket.io|paytr|WebSocket|EventSource` eşleşmesi 0 dosya. Canlı güncelleme HTTP yoklamasıyla yapılıyor (`web2/src/app/randevu/page.tsx:342-353`, `:415-424`).
6. **Strapi backend kaynağı bu repoda değil.** Yalnız `docs/strapi-collections` altında iki belge var (`vehicle-analyses`, `tire-researches`). Backend Developer şema/rota değişikliğini bu repodan yapamaz; Strapi projesine erişim gerekir.
7. **API ana makine adı tutarsız.** `PROJECT_CONTEXT.md:61` `api.tamirhanem.com`; `web2/src/app/api/mobil/route.ts:1-2` varsayılanı ve `web2/src/app/hata-bildir/page.tsx:56` `api.tamirhanem.net`. Aynı kayıt akışında da bölünmüş: `web2/src/app/api/auth/otp/send/route.ts:5` varsayılanı `api.tamirhanem.com`, `web2/src/app/api/auth/register/route.ts:6` ve `web2/src/app/api/otp/verify-and-register/route.ts:3` varsayılanı `api.tamirhanem.net` (ortam değişkeni ikisini de ezebilir). Hangisinin canlı olduğu doğrulanmadı; Faz 1 öncesi netleştirilmeli.
8. **Kimlik doğrulama deseni sabit:** Strapi JWT'si tarayıcıda `localStorage` (`th_user`), her istekte `Bearer` (`web2/src/lib/mobil.ts:3-20`); sunucu rotaları `jwt + userId` gövdesini `users/me` ile doğrular (`web2/src/app/api/randevu-talebi/route.ts:36-41`); `account` uç noktası `users/me?populate=services` çağrısını yalnız `id` + ilk `service` olarak özetler (`api/mobil/route.ts:24-25`, `:43-45`); **`role` alanı çözülmez, bu kodla rol doğrulaması yapılmaz** (eksik: BE-1).
9. **Oran sınırı iki katmanlı:** Redis (`web2/src/lib/cache/redis`), yoksa izolat başına bellek (`web2/src/lib/rate-limit.ts:19`, `:52`). Workers'ta bellek mağazası örnek başına ayrıdır; OTP gönderim sınırı canlıda doğrulanmalı. `wrangler.jsonc` içinde KV/Durable Object bağlayıcısı yok.
10. **Çalışma ağacı:** `git status` @ `977794b`: 22 değişmiş + 12 izlenmeyen dosya. Bunlar arasında `web2/src/app/api/mobil/`, `isletmem/`, `lib/mobil.ts`, `randevu/page.tsx`, `api/randevu-talebi/route.ts`, `profilim/araclar`, `servis-ara/[id]`, `LoginModal.tsx` var; yani **Faz 1'in zemini** sürmekte olan iş. Bu dosyalara dokunulmadı.

---

## 2. Mimari kararlar (öneri)

| Karar | Seçim | Gerekçe |
|---|---|---|
| Hedef uygulama | `web2` (Next 15 App Router, OpenNext/CF Workers) | Kök Next 14 uygulaması ayrı; dokunulmaz. |
| Katmanlar | Tarayıcı → web2 sunucu rotaları (`/api/...`; doğrulama + oran sınırı) → Strapi (`/api/...`) → Socket.io (Faz 5) | Mevcut desen (`lib/mobil.ts`, `api/mobil`, `api/randevu-talebi`). |
| Sözleşme denetim noktası | `api/mobil/route.ts` yöntem başına allow-list + her özel rota | Yeni Strapi yolu önce Bölüm 6 tablosuna, sonra allow-list'e eklenir (erken sözleşme kontrolü kuralı). |
| Oturum | Mevcut desen korunur (`th_user` JWT + Bearer); sunucu rotaları `users/me` doğrular | Cookie oturumuna geçiş ayrı projedir; SEO/oturum riski Bölüm 7'de. |
| Test düzeneği | Mevcut `node --test` + `ts.transpileModule` + sahte fetch (`web2/scripts/mobile-booking.test.cjs`) temel alınır; `vitest + msw + jsdom` kurulu ama bağlı değil → bileşen testi gerekirse Faz 1'de bağlanır | Yeni altyapı eklememek; en az yeni kod. |
| Dal/worktree | `git worktree add ../tamirhanemcom-mobil-web -b feat/mobil-web <Tolga Bey'in commit'i>` | Kaydedilmemiş işle çakışmayı ve canlı dalda çalışmayı önler. |
| Doğrulama ortamı | Yerel `npm run dev -p 3333` + test Strapi'si (canlı değil) | web2'nin üretim hedefi `web2/wrangler.jsonc:29-31`; canlıda çalışan sürüm doğrulanmadı; canlı ödeme yok. |

---

## 3. Envanter: ilk 20 işlev

**Durum:** VAR = akış ve uç nokta kodda var · KISMİ = bir taraf var, önemli parça eksik · YOK = karşılık yok. Hepsi kaynak taraması; canlı test yapılmadı.
**Kısaltmalar:** `M:` = `docs/mobil-uygulama-haritasi/EKRAN-HARITASI.md` satırı · `A:` = `API-VERI-AKISI.md` satırı · `P` = `web2/src/app/profilim/randevular/page.tsx` · `İ` = `web2/src/app/isletmem/page.tsx` · `R` = `web2/src/app/api/randevu-talebi/route.ts` · `B` = `web2/src/app/api/mobil/route.ts` · `T#n` = `WEB-UYARLAMA-ONCELIK-TASLAGI.md` dosyasındaki n numaralı işlevin kabul koşulu.

| # | İşlev (boyut) | Mobil kanıt | Web2'de bugün | Backend sözleşme (Strapi) | Durum · eksik |
|---|---|---|---|---|---|
| 1 | Giriş, OTP ve işletme rolü (M) | `M:15-16` SignUp/SignIn; `A:11-12` otp/send, otp/verify; `A:217` users/me | `components/shared/LoginModal.tsx:100` (login), `:148` (otp/send), `:182` (register); `api/auth/login/route.ts:22`, `api/auth/otp/send`, `api/auth/register`, `api/auth/create-profile`; `lib/mobil.ts:3-20`; `api/otp/verify-and-register/route.ts:34` (misafir); `B:43-45` | `POST /otp/send`, `/otp/verify` + `/auth/local/register` (`api/auth/register/route.ts:74`, `:97`), `/auth/local`, `POST /web-guest-booking/verify-and-register` (misafir), `GET /users/me?populate=services`; koleksiyon `user`, `otp` | **KISMİ** · `account` yanıtı `role` döndürmüyor (`B:43-45`), işletme rolü doğrulanamıyor (BE-1); süresi dolan OTP'de yeniden giriş, tekrar gönderim sınırı, rol hatasında işlemi kapatma (`T#1`) doğrulanmadı |
| 2 | Servis keşfi ve yakındakiler (S) | `M:14` ServiceTypeSelection | `servis-ara/page.tsx:63` (yol yardım), `:324-330` (il/ilçe varsayılanları), `:453-456`; `api/services/search/route.ts:215` (roadside anahtarları) | `GET /services` (`api/services/search/route.ts:235`; web2 rotası `/api/services/search`) | **VAR** · konum izni yoksa il/ilçe (varsayılan var), zaman aşımında yeniden arama (`T#2`) sınanmalı |
| 3 | Servis detayı (S) | Servis detayı ve inceleme ekranları (`M` servis bölümü) | `servis-ara/[id]/page.tsx:97` (incelemeler), `:505-509` (sekmeler); `api/services/[id]/route.ts:89-96` (çalışma saatleri, olanaklar, 7/24); `api/services/[id]/reviews/route.ts:15` | `GET /services/:id`; `GET /ratings?filters[service][id][$eq]=` (web2 rotası `/api/services/[id]/reviews`) | **VAR** · kapalı/silinmiş serviste randevu bağlantısını kapatma ve yükleme hatası (`T#3`) |
| 4 | Araç seçimi ve araç yönetimi (S) | Vehicles/AddVehicle ekranları | `profilim/araclar/page.tsx:148` (GET), `:249-252` (PUT); `api/user/vehicles`, `api/user/vehicles/[id]`; `R:60-110` (araç bul/oluştur) | `GET/POST/PUT /vehicles` | **VAR** · silinmiş/başkasına ait araç reddi istemci mesajı, başarısız kayıtta form korunması (`T#4`) |
| 5 | Oto yıkama randevusu ve müsait saat (M) | `M:24` CarWashHome | `randevu/page.tsx:335` (ödeme modu), `:433-440` (saat kapatma + `unavailable()`), `:702` (POST), `:1750` (kapalı saat); `R:114-128` (servis, app-config, saat-kapatma), `:142-152` (fiyat), `:184`, `:214-252` (ücretsiz randevu / kart başlatma) | `GET /saat-kapatmalari/servis/:id`, `GET /app-config` (`R:120-128`; servis alt yolu değil), `GET /appointments?filters[service][id][$eq]=` (`api/services/[id]/appointments/route.ts:20`), `POST /appointments` ya da `POST /payment/initialize-card` (`R:241`) | **KISMİ** · incelenen web2 POST rotasında (`R:8-331`) idempotency anahtarı ve kapasite kontrolü yok; yalnız kapatılmış saat çakışması var (`R:162-168`), `slot()` tarih/süre biçimini doğrular (`lib/wash.ts:67-83`); Strapi `/appointments` tarafında kapasite kontrolü **doğrulanmadı**; doluluk GET'i girişsiz (`api/services/[id]/appointments/route.ts:13`); zaman aşımında talebi sorgulama (`T#5`) yok |
| 6 | Servis paneli ve randevu kuyruğu (M) | `M:27` CarWashMyAppointments | `İ:31-38` (veri), `:90` (panel), `:104-111` (kazanç); `api/user/appointments` | `GET /appointments` (işletme sahibi filtresi) | **KISMİ** · panel izlenmeyen dosyalarda (sürmekte olan iş); başka işletmenin kaydına erişim engeli ve boş kuyruk/erişim hatası ayrımı (`T#6`) doğrulanmadı |
| 7 | Çalışma saatleri ve saat kapatma (M) | `M:64-65` EditWorkingHours, SaatKapatma; `A:241-244` | `isletmem/Settings.tsx:191-196` (working_hours formu); `İ:171-181` (kapatma listesi + silme) | `GET/PUT /services/:id`, `/saat-kapatmalari/benim`, `POST/DELETE /saat-kapatmalari/:id` | **VAR** · çakışan kapatma uyarısı ve belirsiz yazmada listeyi yeniden okuma (`T#7`) |
| 8 | Kabul, ret ve tarih önerisi (M) | CarWashMyAppointments karar ekranı | `P:169-170` (Onayla/Reddet), `:303` (yeni tarih iste); allow-list `B:3-6` | `POST /appointments/:id/accept`, `/reject`, `/request-new-date` | **KISMİ** · tarih önerme (karşı teklif) ekranı doğrulanmadı; eski durum/dolu saat reddi (`T#8`) |
| 9 | Randevu takibi, katılım, yeni tarih (M) | Randevu durumu ekranları | `P:35-59` (bitiş durumları), `:157`, `:173-184`, `:240-245` (katılım, gecikme) | `POST /appointments/:id/confirm-attendance`, `/report-delay` | **VAR** · zaman aşımında son bilinen durumun işaretlenmesi (`T#9`) |
| 10 | Teknisyen listesi ve atama (M) | TechnicianManagement (`A:249-252`) | `İ:31-38` (liste), `:130-146` (düzenleme); `P:209-210` (atama) | `GET /technicians/atamalar`, `POST/PUT/DELETE /technicians(/:id)` | **VAR** · başka servise ait teknisyen atanamaz (`T#10`) sunucuda doğrulanmalı |
| 11 | Araç teslim alma ve işlem ilerlemesi (M) | İlerleme güncelleme ekranı | `P:226-235` (teslim aldı, ilerleme), `:251` (araç teslim edildi) | `POST /appointments/:id/vehicle-received`, `/update-progress`, `/vehicle-delivered` | **VAR** · sıra dışı geçiş reddi, tekrar tıklamada tek işlem (`T#11`) |
| 12 | Teslim ve tamamlamayı onaylama (M) | Tamamlama onayı | `P:302-306` (confirm-completion) | `POST /appointments/:id/confirm-completion` | **VAR** · taraflar uyuşmazsa durum kesinleşmez (`T#12`) |
| 13 | İptal, katılmama, sorun bildirimi (M) | İptal/NoShow ekranları | `P:250`, `:264` (no-show), `:321` (sorun), `:341-362` (iptal) | `POST /appointments/:id/customer-no-show`, `/no-show`, `/report-issue`, `/cancel` | **VAR** · ödenmiş kayıt iade bekliyorsa açıkça gösterme (`T#13`) |
| 14 | Kartla ödeme başlatma (L) | `M:37` PaymentScreen | `randevu/page.tsx:342-353` (bekleyen ödeme yoklaması), `:415-424` (yeniden başlatma); `R:214`, `:241-252` | `POST /payment/initialize-card`, `GET /payment/pending/:id` | **KISMİ** · web2'de PayTR iframe/token istemci akışı yok; kapalı sayfa/yeniden tahsilat koruması (`T#14`) |
| 15 | Ödeme sonucu ve durum takibi (L) | OdemeTakipi | `randevu/page.tsx:342-353`, `:415-424`; `profilim/odeme` | `GET /payment/pending/:id`, sağlayıcı bildirimi (Strapi tarafı) | **KISMİ** · sonuç ekranı, gecikmiş/yinelenen bildirimde tek sonuç (`T#15`) doğrulanmadı |
| 16 | Kart/cüzdan iadesi ve mutabakat (L) | İade akışı | `P:284-285` (refund-card, refund-wallet); `R:204-211` (ücretsiz yeniden randevu) | `POST /appointments/:id/refund-card`, `/refund-wallet` | **KISMİ** · yinelenen istekte ikinci iade engeli ve mutabakat görünümü (`T#16`) yok |
| 17 | Cüzdan ve ödeme geçmişi (S) | `M:47` Wallet | `profilim/cuzdanim/page.tsx:45-46`; `api/user/wallet/route.ts:15`; `api/user/transactions/route.ts:19` | `GET /wallets/me`, `/transactions` | **VAR** · servis hatasında sıfır bakiye gösterilmesi (`T#17`) |
| 18 | Bildirim ve güvenli canlı güncelleme (M) | `M:53` NotificationSettings; `M:27` | `profilim/bildirimler/page.tsx:117`, `:148` (notifications-full); Socket.io istemcisi yok | `GET /notifications`, `/notifications-full`; Socket.io 30 olay (`SOCKET-IO-OLAYLARI.md`), `joinRoom {userId, serviceId}` (`scripts/socket.js:42-58`) | **KISMİ** · canlı güncelleme yok (HTTP yoklaması); oda yetkisi doğrulanmadı |
| 19 | Destek talebi ve destek sohbeti (M) | Destek/sohbet ekranları | `hata-bildir/page.tsx:56` (bug-reports); `api/questions` (servise soru) | `POST /bug-reports`, `/questions` | **YOK** · destek sohbeti ekranı ve `message` olayı istemcisi yok |
| 20 | Yol yardım sağlayıcısı ve talep (M) | ServiceTypeSelection / yakındaki servisler | `servis-ara/page.tsx:63`; `api/services/search/route.ts:215`; `api/services/[id]/route.ts:89` (`provides_roadside_assistance`) | `GET /services/search` (yol yardım anahtarları), `/services/:id` | **KISMİ** · keşif var; acil talep/sevk akışı taslakta ertelendi (`T` Ertelenebilirler #5) |

---

## 4. Faz planı

Boyutlar taslaktan (S 1–2, M 2–4, L ≥5 kişi-gün). Her fazın sonunda bağımsız test ve kanıt dosyası zorunlu. **Kişi-günler tahmindir; süre kabulü ya da taahhüdü değildir.** Kabul, test kanıtına bağlıdır.

### Faz 1 — Müşteri dikey dilim (işlev 1, 2, 3, 4, 5; 7'nin yalnız okuma tarafı)

**Kapsam:** kayıt/giriş → servis ara → detay → araç ekle → müsait saat seç → randevu oluştur (ücretsiz mod; ücretli mod yalnız "ödeme başlat" adımına kadar, ödeme Faz 4).
**Süre:** 10–19 kişi-gün (FE 7–14 · BE 3–5 · entegrasyon 1–2).
**Kabul kriteri:** Yeni kullanıcı telefonla kayıt olur, OTP'yi doğrular, rolü doğru çözülür (müşteri / işletme). Servis arar, il/ilçeyle daraltır, detayını görür. Araç ekler ve seçer. Müsait saatleri görür; kapalı ya da dolu saati seçemez; randevu oluşturur. Çift tıklama/yeniden gönderim tek randevu üretir. Ağ hatası veya zaman aşımında doğru durum gösterilir ve kaybedilen veri olmaz. Kapalı/silinmiş serviste randevu yolu kapalıdır.

**Testler:**
- Birim (BE, mevcut düzeneğe ek dosyalar): `api/randevu-talebi` — çift gönderim → tek kayıt; kapalı saat → 4xx + kullanılabilir alternatif; yabancı/silinmiş araç → reddedilir; kapalı servis → reddedilir. `api/auth/otp/send` — sınır aşımında 429.
- Birim (FE): müsait saat hesabı (kapatma + mevcut randevu birleşimi), durum etiketleri, form doğrulama.
- Bağımsız işlevsel (Kalite): kabul maddelerinin her biri için senaryo; yerel web2 + test Strapi'si; ekran kaydı + adım listesi.
- **Kanıt biçimi:** PR (`feat/mobil-web`), `node --test scripts/*.test.cjs` çıktısı, `docs/mobil-uygulama-haritasi/WEB-UYARLAMA-TEST-KANITLARI.md` (bu fazda oluşturulur; senaryo, tarih, kanıt yolu).

### Faz 2 — İşletme operasyonu (işlev 6, 7, 8, 9)
Panel ve kuyruk, çalışma saatleri + saat kapatma (yazma), kabul/ret/tarih önerme, müşteri takibi. 8–16 kişi-gün + entegrasyon 1–2.
**Kabul:** Başka işletmenin kaydı görünmez ve değiştirilemez; eski durum veya dolu saat reddedilir; her işlem sonrası sunucudan yeniden okunur; çakışan kapatma uyarılır.

### Faz 3 — Teslim, tamamlama ve istisnalar (işlev 10, 11, 12, 13)
Teknisyen atama, teslim alma/ilerleme/teslim etme, iki tarafın tamamlama onayı, iptal/no-show/sorun bildirimi. 8–16 kişi-gün + entegrasyon 1–2.
**Kabul:** Sıra dışı durum geçişi reddedilir; tekrar tıklama ikinci işlem oluşturmaz; uyuşmazlıkta durum kesinleşmez; yetkisiz/geç iptal reddedilir; ödenmiş kayıtta iade bekleme durumu görünür.

### Faz 4 — Ödeme ve mutabakat (işlev 14, 15, 16, 17)
PayTR iframe/token istemci akışı, ön provizyon, sonuç ve durum takibi, iade (kart/cüzdan), mutabakat görünümü, cüzdan geçmişi. 16–26+ kişi-gün + entegrasyon 2–3.
**Kabul:** Başlatma hatası ya da sayfa kapanması aynı işlemin durumuna döner; bekleyen işlem çözülmeden yeni tahsilat başlamaz; dönüş kaybolsa da durum sorgulanır; gecikmiş/yinelenen bildirim tek sonuç üretir; yinelenen iade isteği ikinci iade doğurmaz. **Canlı ödeme testi Tolga Bey'in ayrı onayı olmadan yapılmaz.**

### Faz 5 — Bildirim, destek, yol yardım keşfi (işlev 18, 19, 20)
Bildirim listesi + tercihler, HTTP yoklaması ile canlı güncelleme (Socket.io isteğe bağlı ikinci adım), destek talebi ve sohbet, yol yardım sağlayıcı keşfi. 6–12 kişi-gün + entegrasyon 1–2.
**Kabul:** Bağlantı koparsa HTTP ile yeniden eşitleme; çift olay tek kayda düşer; oda erişimi sunucuda doğrulanır; destek erişimi sahibiyle sınırlıdır; gönderim zaman aşımında taslak korunur.

**Toplam (ilk 20):** taslakla uyumlu, yaklaşık 48–89 kişi-gün (taslak 45–84; fark entegrasyon payı).

---

## 5. İş paketleri

### Backend Developer (Faz 1: 3–5 kişi-gün)

| Sıra | Paket | Bağımlılık | Tahmin | Çıktı |
|---|---|---|---|---|
| BE-0 | Sözleşme doğrulama: Bölüm 6'daki uç noktaların istek/yanıt alanları, izin (genel/girişli/işletme sahibi), hata kodları; `api/mobil` allow-list ile karşılaştırma | – | 1 | Sözleşme tablosu doldurulmuş; fark listesi |
| BE-1 | OTP ve oturum: tekrar gönderim sınırı (rate-limit `write` ön ayarı), süresi dolan OTP hata kodu, **rol çözümü** (`account` bugün yalnız `id` + ilk `service` döndürüyor, `api/mobil/route.ts:43-45`; `users/me` yanıtına `role` eklenmeli ya da ayrı uç), hata mesajları | BE-0 | 1–2 | Rota testleri + allow-list güncellemesi |
| BE-2 | Randevu sözleşmesi: çift rezervasyon engeli (idempotency anahtarı ya da sunucu doluluk kontrolü; `R` rotasında bugün yok), kapalı/silinmiş servis ve araç sahipliği doğrulaması, `services/[id]/appointments` doluluk GET'ine giriş şartı (bugün JWT almıyor: `api/services/[id]/appointments/route.ts:13`, `:16`, `:23`) | BE-0 | 1–2 | `api/randevu-talebi` testleri |

### Frontend Developer (Faz 1: 7–14 kişi-gün)

| Sıra | Paket | Bağımlılık | Tahmin | Çıktı |
|---|---|---|---|---|
| FE-1 | Giriş/OTP/rol: süresi dolan OTP'de yeniden giriş, gönderim sayacı, rol hatasında işlemi kapatma, işletme rolünde panele yönlendirme | BE-1 (hata kodları, rol alanı) | 2–4 | `LoginModal` + auth akışı testleri |
| FE-2 | Servis keşfi: il/ilçe fallback, zaman aşımında yeniden arama, yükleniyor/hata/boş durumları | – | 1–2 | `servis-ara` durumları |
| FE-3 | Servis detayı: kapalı/silinmiş serviste randevu kapalı, yükleme hatası | – | 1–2 | `servis-ara/[id]` |
| FE-4 | Araç yönetimi: red mesajları, başarısız kayıtta form korunur, varsayılan araç | – | 1–2 | `profilim/araclar` |
| FE-5 | Randevu + müsait saat: kapatma + doluluk birleşik görünümü, çift gönderim kilidi, zaman aşımında talebi sorgulama, ücretli/ücretsiz dallanma | BE-2, FE-3, FE-4 | 2–4 | `randevu` + `api/randevu-talebi` istemci tarafı |

**Sıra:** BE-0 ile FE-2/3/4 paralel başlar → BE-1 → FE-1 → BE-2 → FE-5 → entegrasyon.
**Entegrasyon ve kod incelemesi (Yazılım Şefi, 1–2 kişi-gün):** ilk taslakta sözleşme kontrolü (Bölüm 6), PR incelemesi, birleşik test koşusu, Kalite'ye test paketi, kanıt dosyası.

### Sonraki fazlar (ayrıntı faz başında açılır)

| Faz | Backend | Frontend |
|---|---|---|
| 2 | Kuyruk filtre ve sahiplik doğrulaması; kabul/ret/tarih önerme durum makinesi; saat kapatma çakışma kontrolü | Panel/kuyruk ekranı, karar diyalogları, tarih önerme formu |
| 3 | Durum geçiş kuralları (sıra dışı geçiş reddi), tekrar işlemlerde tek kayıt (idempotency), iptal/iade bekleme durumu | İlerleme zaman çizelgesi, teslim/tamamlama onay ekranları, iptal ve sorun bildirimi formları |
| 4 | PayTR başlatma/durum/bildirim doğrulama, iade ve mutabakat kayıtları, sağlayıcı yeniden deneme kuralları | Ödeme iframe akışı, sonuç ekranı, iade ve mutabakat görünümü |
| 5 | Bildirim tercihi şeması, oda yetkisi, destek mesajı sözleşmesi | Bildirim listesi, canlı güncelleme, destek sohbeti, sağlayıcı keşfi |

---

## 6. Erken sözleşme kontrolü (Faz 1)

Aşağıdaki tablo BE-0'ın ilk çıktısıdır; kod birleşmeden önce iki katman da bu tabloya yazar. "Doğrulanmadı" = yalnız kaynak/harita bilgisi, canlı istek atılmadı.

| Uç nokta (Strapi) | Kullanan web2 kodu | İstek alanı | Yanıt alanı | İzin | Doğrulama |
|---|---|---|---|---|---|
| `POST /otp/send` | `api/auth/otp/send`, `LoginModal.tsx:148` | telefon | durum, süre | genel | Doğrulanmadı (sınır, süre) |
| `POST /otp/verify`, sonra `POST /auth/local/register` (kayıt) | `api/auth/register/route.ts:74` (`/otp/verify`), `:97` (`/auth/local/register`); istemci `LoginModal.tsx:182` → `/api/auth/register` | telefon, kod, ad, şifre, e-posta (isteğe bağlı) | jwt, user | genel | Doğrulanmadı (süresi dolan kod hata kodu); tekrar kayıt kontrolü `users?filters[phone]` (`api/auth/register/route.ts:85-93`) |
| `POST /web-guest-booking/verify-and-register` (misafir rezervasyonu, ayrı akış) | `api/otp/verify-and-register/route.ts:34`; istek başlığı `X-Web-Form-Token` (`WEB_FORM_TOKEN`, `:7`) | telefon, kod, araç (marka, model, plaka, yıl, yakıt: `:15`, `:27-32`) | doğrulanmadı | genel + web form tokenı | Doğrulanmadı (mobilde karşılığı Faz 1'de değil) |
| `POST /auth/local` | `api/auth/login/route.ts:22` | telefon/şifre | jwt, user | genel | Doğrulanmadı (hesap askıya alma durumu) |
| `GET /users/me?populate=services` | `api/randevu-talebi/route.ts:36-41` (jwt → userId; `R:36` düz `/users/me` çağırır); `populate` yalnız `api/mobil/route.ts:24-25` (`account`), `:43-45` | – (Bearer jwt) | Strapi: id, services…; **web2 `account` yanıtı yalnız `id` + ilk `service`** (`:45`), `role` yok | giriş | **Rol çözümü yok** (`role` alanı BE-1'de eklenir); rol doğrulaması doğrulanmadı |
| `GET /services` | `api/services/search/route.ts:235` (web2 rotası `/api/services/search`; `populate` + `pagination[pageSize]=100`, yol yardım anahtarları `:215`) | il, ilçe, kategori (web2 tarafında) | liste | genel | Doğrulanmadı (sayfalama, zaman aşımı) |
| `GET /services/:id` | `api/services/[id]/route.ts:89-96` | – | çalışma saatleri, olanaklar, 7/24 | genel | Kapalı/silinmiş kayıt davranışı doğrulanmadı |
| `GET /ratings?filters[service][id][$eq]=` | `api/services/[id]/reviews/route.ts:15` (web2 rotası `/api/services/[id]/reviews`; sunucu tokenı `:18`) | servis (yol parametresi) | inceleme listesi | genel | Doğrulanmadı |
| `GET/POST/PUT /vehicles(/:id)` | `api/user/vehicles(/[id])`, `profilim/araclar` | plaka, marka, model | araç | giriş | Başkasına ait araç reddi doğrulanmadı |
| `GET /saat-kapatmalari/servis/:id`, `/benim` | `randevu/page.tsx:433-440`, `İ:171-181` | servis | kapatma listesi | giriş/işletme | Çakışma kuralı doğrulanmadı |
| `GET /appointments?filters[service][id][$eq]=` | `api/services/[id]/appointments/route.ts:20` (web2 rotası `/api/services/[id]/appointments`; etkin durumlar `:8-11`) | servis (yol parametresi) | dolu saatler | **Giriş şartı kodda yok:** `:13` JWT almıyor, Strapi'ye sunucu tokenı ile gidiliyor (`:16`, `:23`) | **Eksik** — Faz 1'de BE-2 ile giriş şartı (ya da BE-0 kararıyla genel erişim + oran sınırı) eklenir |
| `POST /appointments` (kart modunda `POST /payment/initialize-card`) | `R:241-246` | servis, araç, tarih/saat, fiyat | randevu | giriş (jwt + userId, `R:36-41`) | **İncelenen web2 rotasında (`R`) idempotency/kapasite kontrolü yok**; kapatılmış saat kontrolü var (`R:162-168`); Strapi tarafı doğrulanmadı (BE-2) |
| `GET /app-config` (servis alt yolu değil) | `R:120-128`, `randevu/page.tsx:335` | – | paymentMode | genel | Doğrulanmadı |

---

## 7. Riskler

| # | Risk | Etki | Olasılık | Önlem |
|---|---|---|---|---|
| R1 | **Kaydedilmemiş iş çakışması:** Faz 1 dosyalarının çoğu 22 değişmiş + 12 izlenmeyen dosyada; `HEAD`'den kesilen dal bu kodu içermez, aynı iş iki kez yazılır ya da birleşmede çakışır | Yüksek | Yüksek | "Başla" onayı ve commit; worktree commit'ten açılır; Faz 1 yalnız boşlukları kapatır |
| R2 | **Canlı site ve sürüm farkı:** web2 üretim hedefi (`web2/wrangler.jsonc:29-31`; canlıda çalışan sürüm kanıtlanmadı), Next 15/React 19/Workers; belgelerde Next 14; `rate-limit` bellek fallback'i Workers'ta örnek başına | Yüksek | Orta | Deploy yok; yerel doğrulama; OTP sınırı canlıda ölçülür; belge ve köprüler Next 15'e güncellenir |
| R3 | **Ödeme ve Socket.io sıfırdan:** PayTR istemci akışı ve Socket.io istemcisi web2'de yok; Strapi kaynağı repoda değil; 69 şemadan 49'unda alan tablosu eksik | Yüksek | Orta | Faz 4/5 ayrı karar; Backend için Strapi erişimi; şema tabloları BE-0'da tamamlanır |
| R4 | **SEO/oturum çakışması:** `localStorage` JWT, tarayıcıda oturum paylaşmaz; sunucu bileşenleri kullanıcıya özel sayfa önbelleğe alabilir; mevcut site oturumuyle çakışma | Orta | Orta | Kullanıcıya özel veri istemcide kalır; `Cache-Control`/`dynamic` işaretleri gözden geçirilir; cookie oturumu ayrı proje |
| R5 | **Sahte "Mevcut" işaretleri ve eksik şemalar:** `ISLEV-LISTESI` güvenilir değil; `notification-preferences`, `faqs/:id/helpful`, `customer-reviews` şemaları taslakta eksik | Orta | Yüksek | Envanter bu belgedeki kaynak taramasına dayanır; BE-0 fark listesi çıkarır |
| R6 | **Socket.io oda yetkileri:** `joinRoom {userId, serviceId}` istemciye güveniyor olabilir; 30 olayın yarısı doğrulanmamış | Orta | Orta | Faz 5'te sunucu tarafı yetki testi zorunlu |
| R7 | **API ana makine adı tutarsızlığı** (`.com` / `.net`); kayıt akışında bile iki varsayılan: `api/auth/otp/send/route.ts:5` `.com`, `api/auth/register/route.ts:6` `.net` | Orta | Orta | Faz 1 öncesi tek ortam değişkenine indirilir |
| R8 | **Çift rezervasyon / kapasite:** incelenen web2 POST rotasında (`R:8-331`) idempotency ve kapasite kontrolü yok; yalnız kapatılmış saat kontrolü (`R:162-168`); Strapi `/appointments` tarafı doğrulanmadı | Orta | Orta | BE-2 |

---

## 8. Canlıda doğrulanacaklar (canlı test yapılmadı)

1. Strapi rota izinleri: genel / giriş yapmış / işletme sahibi ayrımı (Bölüm 6 "İzin" sütunu).
2. OTP: SMS sağlayıcı, gönderim sınırı, kod süresi, süresi dolan kodun hata kodu; Workers'ta oran sınırının gerçekten paylaşımlı olduğu.
3. Randevu: aynı saate eşzamanlı iki istek, kapalı saat ve kapasite, `services/:id/appointments` doluluk verisinin doğruluğu.
4. Ödeme: PayTR'ın etkin sağlayıcı olduğu, ön provizyon, bildirim imzası, yinelenen bildirim, iadenin fiilen gerçekleşmesi, mutabakat kayıtları.
5. Socket.io: oda katılım yetkisi, istemci/sunucu olay adlarının eşleşmesi, bağlantı kopması sonrası yeniden eşitleme.
6. Canlı web2: hangi alan adı kök uygulamayı, hangisinin web2'yi sunduğu; `PROJECT_CONTEXT.md` ile `wrangler.jsonc` uyumu; canlıda çalışan commit (`wrangler.jsonc:29-31` yalnız hedefi gösterir, sürümü kanıtlamaz).
7. `api.tamirhanem.com` ve `api.tamirhanem.net` farkı; canlı kullanılan `STRAPI_API_URL`.
8. Strapi'de eksik şemalar: `notification-preferences`, `faqs` yararlılık oyu, `customer-reviews` (taslak #24, #35, #36).

---

## 9. Dokunulmayacaklar ve kurallar

- **Deploy/push yok.** `npm run deploy` ve `git push` yalnız Tolga Bey'in ayrı onayıyla.
- **Üretim ve canlı ödeme yok.** PayTR test ortamı dışında ödeme başlatılmaz; canlı ödeme testi ayrı onay ister.
- **Tolga Bey'in kaydedilmemiş dosyalarına dokunulmaz** (22 değişmiş + 12 izlenmeyen). Geliştirme `feat/mobil-web` worktree'sinde.
- **Kök Next 14 uygulaması, `strapi-collections`, mobil kaynak (DietPi250) salt okunur.**
- **Proje kuralları** (`CLAUDE.md`): Türkçe ve açıklayıcı commit mesajları; her değişiklikle test; kalıcı bilgi `notes.md`'ye. `PROJECT_CONTEXT.md:96`: "Her değişiklikten sonra test et."
- **Onay gerektirenler:** sistem ayarı/PATH, bilgisayar ya da OpenBot yeniden başlatma, canlı ödeme, üretim deploy, müşteriye gönderim, geri alınamaz silme.

---

## 10. Başlangıç koşulları ve onaylar

1. **Tolga Bey: "başla" onayı** (Faz 1 kapsamı).
2. **Tolga Bey:** kaydedilmemiş işin `cloudflare-workers` dalına commit edilmesi ya da açıkça askıya alınması (stash) (aksi halde R1).
3. **Yazılım Şefi:** `feat/mobil-web` worktree'si, test düzeneği kararı (vitest bağlansın mı), API ana makine adının netleştirilmesi.
4. **Backend Developer:** Strapi projesine erişim (Faz 2'den itibaren şema değişikliği için zorunlu; Faz 1'de yalnız doğrulama).
5. **Faz 4 öncesi ayrı karar:** ödeme sağlayıcı, ön provizyon, canlı test onayı.
6. **Kalite:** her fazın sonunda bağımsız işlevsel test ve PASS kaydı.

---

## 11. Kanıt biçimi

| Kanıt | Nerede | Biçim |
|---|---|---|
| Kod | PR (`feat/mobil-web` → `cloudflare-workers`) | Değişiklik listesi, inceleme notları |
| Birim testleri | `web2/scripts/*.test.cjs` | `node --test` çıktısı (geçen/kalan sayısı) |
| Bağımsız test | `docs/mobil-uygulama-haritasi/WEB-UYARLAMA-TEST-KANITLARI.md` | Senaryo, tarih, ortam, kanıt yolu (ekran kaydı/yanıt özeti) |
| Sözleşme | Bu belgenin Bölüm 6 tablosu | Uç nokta başına doğrulama durumu |

---

## Ek: okunan kaynaklar

`docs/mobil-uygulama-haritasi/` (README, ILERLEME, ISLEV-LISTESI-VE-ONCELIK, WEB-UYARLAMA-ONCELIK-TASLAGI, EKRAN-HARITASI, API-VERI-AKISI, SOCKET-IO-OLAYLARI, STRAPI-COLLECTION-SHEMALARI) · `CLAUDE.md` · `PROJECT_CONTEXT.md` · `web2/package.json` · `web2/wrangler.jsonc` · `web2/src/app/api/**` · `web2/src/app/{servis-ara,randevu,profilim,isletmem,yardim,hata-bildir}` · `web2/src/lib/{mobil.ts,rate-limit.ts,env.ts}` · `web2/src/components/shared/LoginModal.tsx` · `git log/status` @ `977794b`.

---

## Kalite düzeltmeleri (18.12.2026)

Kaynak: `C:\Users\tolgabrk\OpenBot\Agents\agent-c26ca011-5147-46ff-9de1-960cc4913ad4\web-plan-evidence\RAPOR.md` (FAIL @ `977794b`). Her bulgu kaynak kodda yeniden okundu (satır numaraları çalışma ağacındaki dosyalara göre; `web2/src/app/api/randevu-talebi/route.ts` = `R`, 331 satır), sonra plana işlendi. Bu bölüm yalnız plan düzeltmesidir; işe başlama değildir ("başla" onayı bekleniyor).

| # | Kalite bulgusu | Planda yapılan değişiklik | Kaynak satır (doğrulama) |
|---|---|---|---|
| 1 | `api/auth/otp/verify-and-register` dosyası yok | Bölüm 6'daki yanlış satır silindi; kayıt akışı ve misafir akışı iki ayrı satır oldu; Envanter satır 1'in backend sütunu güncellendi | `web2/src/components/shared/LoginModal.tsx:182` (`/api/auth/register`); `web2/src/app/api/auth/register/route.ts:74` (`/otp/verify`), `:97` (`/auth/local/register`); `web2/src/app/api/otp/verify-and-register/route.ts:34` (`/web-guest-booking/verify-and-register`); `web2/src/app/api/auth/` alt dizinleri: change-password, create-profile, login, otp, profile, register |
| 2 | web2 rotaları ile Strapi yolları karışmış | Bölüm 6'da "Uç nokta (Strapi)" sütunu gerçek Strapi yolunu, "Kullanan web2 kodu" sütunu web2 rotasını gösterir; `search`, `reviews`, `appointments`, `config` satırları düzeltildi; Envanter satır 2, 3 ve 5'in backend sütunları güncellendi | `web2/src/app/api/services/search/route.ts:235` (`/services`); `web2/src/app/api/services/[id]/reviews/route.ts:15` (`/ratings?filters[service][id][$eq]=`); `web2/src/app/api/services/[id]/appointments/route.ts:20` (`/appointments?filters[service][id][$eq]=`); `web2/src/app/api/randevu-talebi/route.ts:120-128` (`app-config`) |
| 3 | Doluluk GET'inde giriş şartı uygulanmıyor | Bölüm 6 "İzin" sütunu "giriş şartı kodda yok", "Doğrulama" sütunu "eksik" oldu; Envanter satır 5'e ve BE-2 iş paketine eklendi | `web2/src/app/api/services/[id]/appointments/route.ts:13` (GET `request`'ten JWT okumuyor), `:16` (`STRAPI_TOKEN`), `:23` (`Bearer ${STRAPI_TOKEN}`) |
| 4 | `account → users/me` rol çözümü yapmıyor | Bölüm 1 madde 8, Envanter satır 1 (VAR → KISMİ), Bölüm 6 `users/me` satırı, BE-1 ve FE-1 bağımlılığı güncellendi | `web2/src/app/api/mobil/route.ts:24-25` (`users/me?populate=services`), `:43-45` (yanıt yalnız `id` + ilk `service`) |
| 5 | "Sunucuda çift kayıt/kapasite yok" iddiası fazla geniş | İddia incelenen web2 POST rotasıyla sınırlandı; Strapi tarafı "doğrulanmadı" (Envanter satır 5, Bölüm 6 `POST /appointments`, R8, BE-2) | `web2/src/app/api/randevu-talebi/route.ts:8-331` (idempotency anahtarı yok), `:162-168` (kapatılmış saat bloğunun tamamı), `:241` (`/appointments` ya da `/payment/initialize-card`); `web2/src/lib/wash.ts:67-83` (`slot()` tam aralığı; dosya 83 satır) |
| 6 | Üretim alan adı ve `.com`/`.net` farkı | Bölüm 1 madde 2 ve 7, R2, R7, Bölüm 8 madde 6 güncellendi: `wrangler.jsonc` hedefi gösterir, canlı sürümü kanıtlamaz; kayıt akışındaki iki varsayılan eklendi | `web2/wrangler.jsonc:28` (`routes` anahtarı), `:29` (`custom_domain: tamirhanem.com`), `:31` (`www.tamirhanem.com/*` zone rotası); `web2/src/app/api/auth/otp/send/route.ts:5` (`.com`); `web2/src/app/api/auth/register/route.ts:6` (`.net`); `web2/src/app/api/otp/verify-and-register/route.ts:3` (`.net`) |
| 7 | Kişi-günler tahmin | Bölüm 4 başına not eklendi: tahmin, süre kabulü ya da taahhüdü değil | – |
| 8 | (2. tur) Özette ve doğrulama ortamı satırında "canlı" kesin ifadesi | Bölüm 0 en büyük risk 2 ve Bölüm 2 doğrulama ortamı satırı: "üretim hedefidir, canlıda çalışan sürümü doğrulanmadı" | `web2/wrangler.jsonc:29` (`custom_domain`), `:31` (www rotası) — yalnız hedef |
| 9 | (2. tur) `lib/wash.ts` atfının üst sınırı dosya uzunluğunu aşıyor (83 satır); kapalı saat bloğu atfı bloğun tamamını kapsamıyor | Tüm atıflar `lib/wash.ts:67-83` ve `R:162-168` yapıldı (Envanter satır 5, Bölüm 6 POST satırı, R8, bu tablonun 5. satırı) | `web2/src/lib/wash.ts` 83 satır, `slot()` `:67-83`; `web2/src/app/api/randevu-talebi/route.ts:162-168` (`closed.data.some(...)` → `fail('Bu saat kapalı…')`) |
| 10 | (2. tur) `wrangler` atıf açıklığı; `:85-93` ve `users/me` satırında dosya/R ayrımı | `routes` anahtarı `:28`, alan adı `:29` ayrı yazıldı (önceki `:29`/`:31` atıfı doğru kaldı); kayıt kontrolüne açık dosya adı; `R:36` düz `/users/me` ile `B:25` `populate` varyantı ayrı gösterildi | `web2/wrangler.jsonc:28-31`; `web2/src/app/api/auth/register/route.ts:85-93`; `web2/src/app/api/randevu-talebi/route.ts:36-41`; `web2/src/app/api/mobil/route.ts:24-25` |

Kontrol komutu (salt okunur, PowerShell): `Get-Content -LiteralPath <dosya> -Encoding UTF8` ile şu satır aralıkları okundu: `LoginModal.tsx` 178-186; `api/auth/register/route.ts` 1-10, 68-100; `api/otp/verify-and-register/route.ts` 1-40; `api/services/search/route.ts` 213-216, 231-237; `api/services/[id]/reviews/route.ts` 10-18; `api/services/[id]/appointments/route.ts` 8-26; `api/randevu-talebi/route.ts` 114-128, 150-166, 239-246; `api/mobil/route.ts` 1-8, 20-26, 41-47; `lib/wash.ts` 65-86; `wrangler.jsonc` 26-33; `api/auth/otp/send/route.ts` 1-8. `Test-Path` ile `api/auth/otp/verify-and-register` yolunun yokluğu doğrulandı.

İkinci tur (Kaynak: `web-plan-evidence-2\RAPOR.md`): `(Get-Content web2/src/lib/wash.ts).Count` = 83; `web2/src/app/api/randevu-talebi/route.ts` 150-170 satırları okundu (kapalı saat bloğu `:162-168`); `wrangler.jsonc:28-31` okundu. Planda eski yanlış atıflar ve özetteki "canlı" kesin ifadeleri kalmadı (Select-String ile arandı).
