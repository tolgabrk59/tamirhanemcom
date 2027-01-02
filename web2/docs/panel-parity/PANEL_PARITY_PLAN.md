# TamirHanem Web2 — Public landing + mobil 1:1 panel planı

> **Başka bir ajan bu işi devralıyorsa buradan başla.** Bu dosya tek giriş noktasıdır; sohbet geçmişine ihtiyaç yoktur.
> Oluşturma: 2026-12-22. Son güncelleme: 2026-12-22. Durumu §8 ilerleme tablosu taşır.

## 0. Yeni ajan için başlangıç (sırayla yap)

1. Bu dosyayı baştan sona oku.
2. Kuralları (§1) ezberle. İhlal = iş geçersiz.
3. §7 açık kararlarına bak: **karar bekleyen bir pakete başlama.** Kararı kullanıcıya sor.
4. §8 ilerleme tablosunda `bekliyor` durumundaki, bağımlılıkları `bitti` olan **ilk** paketi seç. Satırını `devam (<ajan adı>, <tarih>)` yap.
5. Paketin §6'daki tanımını, ilgili ekranların `SCREEN-STATUS.md` ayrıntılarını ve gerekirse `DESIGN-SYSTEM.md`'yi oku.
6. Yalnız paketin dosya beyaz listesini değiştir. Liste dışına çıkman gerekiyorsa dur ve bu dosyaya not düş.
7. §5 doğrulama komutlarının hepsini koştur. Çıktı özetini §8 satırına kanıt olarak yaz (komut + sonuç sayısı).
8. Bitirdiğin ekranların `SCREEN-STATUS.md` maddelerini `[x]` yap; §8 satırını `bitti` yap; `WEB2_AGENT_HANDOFF.md`'ye kısa bir girdi ekle.

Ek belgeler (aynı klasör):
- `SCREEN-STATUS.md` — 55 mobil ekranın Web2 durumu, kanıtı ve kalan maddeleri (303 madde). E01…E55 kimlikleri.
- `DESIGN-SYSTEM.md` — mobil ↔ Web2 tasarım token farkları, sayfaların bugünkü genişlikleri.
- `raw/` — denetim ham verisi (maps, design, critique, audit, design-system JSON) ve ilk mimari taslak. Sadece kanıt aramak için.

## 1. Kurallar (değişmez)

- **Strapi backend ve mobil uygulama salt-okunur.** Dosya değiştirme, restart, migration yok.
- **Kesin yasak (kullanıcı, 2026-12-23):** backend'de ve mobil uygulamada hiçbir değişiklik yapılmaz. Web'deki bir özellik bunu gerektiriyorsa yapılmaz, kullanıcıya bildirilir.
- **Commit yok, deploy yok, backend restart yok.** Commit/deploy kararı kullanıcınındır.
- **Yeni backend uç noktası, yeni veri modeli yok.** Panel yalnız mobilin zaten kullandığı Strapi yollarını, aynı gövde/alanlarla tüketir.
- Token, JWT, `.env`, tarayıcı profili, SSH anahtarı kopyalama/yazdırma yok. Raporlarda `[REDACTED]`.
- Bağımlılık kurma (`npm install`) yok; gerekiyorsa dur ve sor.
- Mevcut commit edilmemiş değişiklikleri koru: `git checkout`, `git restore`, `git stash`, `git reset` kullanma.
- Paralel ajanlar aynı ağaçta çalışabilir: yalnız kendi beyaz listendeki dosyaları düzenle.
- Commit mesajı yazılacaksa Türkçe.

## 2. Kaynaklar ve yollar

| Ne | Yol |
|---|---|
| Web2 (bu proje, Next.js 15 App Router, Tailwind, TS) | `C:\Users\tolgabrk\projects\tamirhanemcom\web2` |
| Mobil referans (Expo/expo-router, salt-okunur) | `Z:\my-strapi-v4-frontend` |
| Backend referans (Strapi v4, salt-okunur) | `Z:\my-strapi-v4-backend` |
| Önceki iş kaydı | `web2/WEB2_AGENT_HANDOFF.md`, `web2/WEB2_REVIEW_FOR_AGENT.md`, `web2/TAMIRHANEM_SESSION_TRANSFER.md` |
| Eski uyarlama planı / ekran haritası | `C:\Users\tolgabrk\projects\tamirhanemcom\docs\mobil-uygulama-haritasi\` (WEB-UYARLAMA-TEKNIK-PLAN.md, EKRAN-HARITASI.md, ILERLEME.md) |
| Yerel test sunucusu | `node node_modules\next\dist\bin\next start -H 127.0.0.1 -p 3444` (build sonrası) |

## 3. Hedef

Web2 iki katmandan oluşur:

1. **Public landing (web'e özel):** `/`, içerik ve tanıtım sayfaları, yasal sayfalar, blog, araç araçları. Mobilden fazla menü ve bölüm içerebilir. SEO için sunucuda render edilir.
2. **Panel (mobil 1:1):** giriş sonrası ve misafir olarak açılan uygulama ekranları. Menüler, alt menüler, butonlar, formlar, içerik blokları, sıra, akış ve iş kuralları mobil ile birebir aynı; aynı API uçları ve veri akışı.

**Duyarlılık kuralı (kullanıcı şartı):** panel telefonda mobil uygulamayla aynı görünür. Tablet ve masaüstünde dar telefon sütunu **olmaz**; tasarım dili (renk, tipografi, bileşen dili, menü hiyerarşisi) korunarak genişliği kullanan düzene geçer. İçerik ve akış aynı kalır, yalnız yerleşim genişler.

## 4. Mimari

### 4.1 Mevcut durum (2026-12-22 denetimi)

- 55 mobil ekranın 8'i `done`, 44'ü `partial`, 2'si `missing`, 1'i `web-only` (ayrıntı `SCREEN-STATUS.md`). Önceki oturumlarda çok iş yapıldı; paketler yalnız kalanları kapsar.
- Route group yok, middleware yok. Kök layout (`src/app/layout.tsx:96-106`) Sidebar/Header/MobileTabs/Footer'ı her sayfaya basıyor.
- Oturum istemcide: `localStorage.th_user` (`src/lib/mobil.ts:3-20`), `th-auth` olayı. Asıl güvenlik sınırı `/api/*` proxy'lerindeki Bearer/401 kontrolü (`src/app/api/mobil/route.ts`).
- Panel sayfalarının çoğu masaüstünde `max-w-2xl…3xl` dar sütun; ayrıca çift kabuk boşluğu var (kök layout + AccountPage'in ikinci `pt-20 lg:pl-16`'sı). `DESIGN-SYSTEM.md`.
- İşletme ekranları mobilde ayrı ekranlar; Web2'de tek `/isletmem` sayfasında `?bolum=…#anchor`.

### 4.2 Mobilin gezinme modeli (referans)

- Kök Stack + gruplar: `(auth)` 9 ekran, `(tabs)` 5 görünür sekme, `(screens)` 10, `(user)` 25, `ref/[code]`.
- **Girişi zorunlu tutan grup yok.** Misafir sekmeleri görür; işlem yapınca "Giriş Gerekli" uyarısı SignIn'e götürür (ör. `ProfileTab.tsx:329-341`). Misafire `POST /guest-auth/login` ile misafir JWT'si verilir.
- Üç sert kapı: (1) `(user)/_layout.tsx:14-55` BUSINESS_ROUTES — sahip olmayanı ProfileTab'a atar; (2) desen kilidi `_layout.tsx:334-421`; (3) CarWashHome onboarding geri dönüşü `CarWashHome.tsx:804-813`.
- Rol veriden türer: `isServiceOwner = !!user.service` (`AuthContext.tsx:408`). Backend'de ayrı rol yok.
- Sekmeler — müşteri: Ana Sayfa, Randevular, (orta) TamirAsistan, Fırsatlar, Profil. Sahip: Panel, Randevular, TamirAsistan, Kazanç, İşletmem (`(tabs)/_layout.tsx:252-279, 636-654`).
- Yıkama bayrağı yalnız `(auth)/ServiceTypeSelection.tsx`'te uygulanır (kart "Yakında"). Diğer ekranlar bayrağa bakmaz.

### 4.3 Hedef dizin yapısı (URL'ler değişmez)

```
src/app/
  layout.tsx                 # html/body, ThemeProvider, IntroModal, PushSession, SessionGates, AuthHost (yeni)
  not-found.tsx error.tsx loading.tsx global-error.tsx sitemap.ts robots.ts api/   # kökte kalır
  (public)/
    layout.tsx               # Header (mega menü), Sidebar, Footer, lg:hidden MobileTabs
    page.tsx  ai/ arac/ arac-degeri/ ariza-*/ bakim-*/ belirtiler/ blog/ geri-cagrima/ guvenilirlik/
    hata-bildir/ iletisim/ incelemeler/ karsilastirma/ kronik-sorunlar/ kurumsal/ lastikler/ obd/
    oto-kiralama/ oto-sanayi/ oto-sigorta/ sarj-istasyonlari/ sss/ yardim/ teklif-al/ sifremi-unuttum/ ref/ api-docs/
    + 11 yasal sayfa
  (panel)/
    layout.tsx               # <PanelShell> — misafiri engellemez
    hizmet-sec/ oto-yikama/ randevu/ servis-ara/ firsatlar/ asistan/
    profilim/
      page.tsx destek/ ...           # misafire açık
      (hesap)/layout.tsx             # <RequireAccount>
      (hesap)/araclar duzenle cuzdanim favoriler degerlendirmeler bildirimler odeme teklifler gizlilik engellenenler ...
      randevular/ randevular/gecmis/ yasal/
    isletmem/
      layout.tsx             # <RequireAccount><RequireBusiness><BusinessProvider>
      page.tsx (Panel) kazanc/ servis-bilgileri/ fiyatlar/ imkanlar/ calisma-saatleri/ kapali-saatler/
      personel/ indirimler/ indirimler/yeni/ indirimler/[id]/ yorumlar/ sorular/
```

Boş `src/app/yikama/` klasörü silinebilir (sayfası yok).

### 4.4 Kabuk bileşenleri

| Dosya | Görev |
|---|---|
| `src/components/layout/AuthHost.tsx` | Header'daki `open-login-modal` dinleyicisi + LoginModal + `setThUser`/`introRegistration` state'i buraya taşınır (Header.tsx:138-160). Header yalnız olay gönderir. `servis-ara/[id]`'deki yerel giriş modalı `login()` olayına çevrilir. **Route group taşımadan önce zorunlu.** |
| `src/lib/panelTabs.ts` | Sekme öğelerinin tek kaynağı (rol → 5 öğe, ikon, etiket, href, rozet). Sahip İşletmem → `/profilim`, Kazanç → `/isletmem/kazanc`, müşteri Ana Sayfa → `/oto-yikama` (mobil Home.tsx:9). |
| `src/components/panel/PanelShell.tsx` | `<lg`: alt sekme çubuğu (MobileTabs). `≥lg`: sol ray (aynı 5 öğe, aynı sıra/ikon/rozet). Rol yüklenirken etiketsiz iskelet. Alt kısımda landing'e dönüş logosu ve yasal bağlantılar. |
| `src/components/panel/PanelHeader.tsx` | Mobil ekran başlığı karşılığı: geri, başlık, sağ aksiyon. |
| `src/components/panel/PanelPage.tsx` | Sayfa kapsayıcı sözleşmesi (§4.7). Sayfalar kendi `pt-20 lg:pl-16`'sını kaldırır. |
| `src/components/panel/RequireAccount.tsx` | 3 dal: `checking` → iskelet; `error` → "Hesap bilgileri alınamadı" + tekrar dene + çıkış; `account==null && !error` → "Giriş Gerekli" kartı + `login()`. Render sırasında localStorage okumaz, yalnız `useAccount` state'i. `th-auth` gelince sayfa yerinde açılır. |
| `src/components/panel/RequireBusiness.tsx` | `account.service` yoksa "Erişim yok" bildirimi + `router.replace('/profilim')`. Yalnız UX'tir; güvenlik backend'dedir. |
| `src/lib/mobil.ts` `useRole()` | `{ role: 'guest'|'customer'|'owner', serviceId }` — MobileTabs, profilim, isletmem kullanır. |
| `src/app/(panel)/isletmem/BusinessProvider.tsx` | `isletmem/page.tsx`'teki ortak veri ve `refresh/save/reset`, seçili işletme, generation buraya taşınır; alt rotalar context'ten okur. Uçlar değişmez. |

### 4.5 Giriş kontrolü (mobil semantiği)

- Middleware ile auth **yapılmaz** (token localStorage'da; edge göremez). `next.config` `redirects()` yalnız sunucuya gelen eski query URL'leri için; hash'li eski URL'ler istemci tablosuyla.
- Misafire açık panel ekranları: `/hizmet-sec`, `/oto-yikama`, `/servis-ara/**`, `/firsatlar/**`, `/asistan`, `/profilim`, `/profilim/destek`, `/yardim`. İşlem başına `login()`.
- Hesap ekranları `(hesap)` grubunda `RequireAccount` ile. Bugün `router.replace('/')`/`push('/')` yapan 10 dosya: `profilim/araclar/page.tsx:112`, `bildirimler/page.tsx:82`, `cuzdanim/WalletView.tsx:77`, `degerlendirmeler/page.tsx:102`, `duzenle/page.tsx:82`, `favoriler/page.tsx:12`, `odeme/page.tsx:37-39`, `teklifler/page.tsx:59`, `gizlilik` (goHome), `engellenenler` (guard yok, eklenir).
- Giriş sonrası: `LoginModal.finishLogin` sahibi yalnız `!location.pathname.startsWith('/isletmem') && !startsWith('/profilim')` ise `/isletmem`'e götürür; müşteri `/` üzerindeyse `/hizmet-sec`.
- SessionGates (oturum sonu, yeniden onay) kökte aynen kalır.

### 4.6 Veri katmanı

- Tek giriş: `src/lib/mobil.ts api()` → `/api/mobil` izin listesi (mobil `utils/apiClient.ts` karşılığı).
- Yeni çağrı eklenmez. `STRAPI_API_TOKEN` kullanan mevcut proxy'ler (`api/services/search`, `api/services/[id]`, `api/auth/register`) mobilin aynı Strapi yolunu public/JWT ile çağırdığı uç uç doğrulanana kadar kalır; doğrulanınca JWT yoluna geçirilir (paket P13 notu).
- Store eşlemesi: configStore → `useServiceMode`; serviceTypeStore → `th-service-type-<id>`; appointmentBadgeStore → MobileTabs polling + `th-booking`/`th-inbox-push`; notificationStore → useInbox; favoriteStore → `/api/favorites`; assistantStore → AssistantChat.
- Bilinen kırık uçlar (kararsız bağlanma): `/remote-configs` 403 (`kapali-uclar.js:44`), mobil `/configs` 404 (koleksiyon yok), `/web-guest-booking/*` 403 (`kapali-uclar.js:46`).
- Socket.io: Web2 polling kullanıyor (karar D6).

### 4.7 Duyarlı düzen sözleşmesi

Kırılımlar (`tailwind.config.ts` `screens`): `xs 475`, `md 768`, `lg 1024`, `xl 1280`, `2xl 1536`. Özel `tablet: 900px` kaldırılır ya da kullanımları md/lg'ye taşınır.

| Ekran | Kural |
|---|---|
| Telefon `<768` | Mobil 1:1. Tek sütun, `px-4`, kart radius 16, buton radius 12 ve `min-h-11`, alt sekme çubuğu, üst sarı bar. |
| Tablet `768–1023` | Alt sekme çubuğu kalır; kart listeleri 2 sütun; formlar `max-w-2xl`. |
| Masaüstü `≥1024` | Sol ray (alt çubuk gizli); içerik alanı `max-w-6xl`; liste ekranları 2–3 sütun ızgara; liste+detay ekranları yan yana (servis-ara, randevular, kampanyalar); formlar okunur genişlikte (`max-w-2xl`) ama sayfa genişliği kullanır (yan özet/yardım kolonu). |

`PanelPage` API önerisi: `<PanelPage title variant="list|grid|form|split" aside?>`. Her ekranın varyantı `SCREEN-STATUS.md` "Duyarlı düzen" satırında.

Token tekilleştirme (`DESIGN-SYSTEM.md`): marka sarısı `#FFC507` (Web2 global `brand-500 #FBC91D`), metin/arka plan renkleri, yazı tipi, ikon seti, tanımsız `gold` sınıfları (`profilim/page.tsx:166-176`), sekme çubuğu renkleri, dark mode. Mobil tasarım çizgisi esastır.

**Kabul:** her panel paketinde 390, 820, 1366 px tarayıcı ekran görüntüsü; 1366'da içerik dar telefon sütununa sıkışmışsa paket geçmez.

## 5. Doğrulama komutları (her pakette)

Web2 kökünde (`C:\Users\tolgabrk\projects\tamirhanemcom\web2`):

```sh
node --test scripts/*.test.cjs                                   # 2026-12-23 temel: 1004/1004 (P10 ve P17 sonrası)
npx tsc --noEmit --incremental false -p tsconfig.json            # exit 0 (PowerShell'de npx.cmd)
npx eslint --no-cache src                                        # exit 0, 0 uyarı
node node_modules/next/dist/bin/next build                       # 2026-12-22 temel: 129/129 sayfa
```

Tarayıcı probları (Playwright projede yok; npx önbelleğindeki 1.65.1 kullanılır):

```sh
NODE_PATH='C:/Users/tolgabrk/AppData/Local/npm-cache/_npx/d5f53378fa9dd74d/node_modules' node scripts/<ad>.browser.cjs
```

Build başka ajanlarla çakışmasın diye izole kopyada alınabilir (önceki örnek: `%TEMP%\web2-final-*`, `node_modules` sembolik link).

**Tüm problar tek komutla:** `NODE_PATH=... bash scripts/run-probes.sh <build alınmış kopya> [<Apple env'iyle build alınmış kopya>]`. Aynı anda 4 prob koşar (`JOBS` ile değişir), aşağıdaki modül problarını sürücüyle çağırır, boş günlüğü FAIL sayar. Günlükler `<kopya>/probe-logs/`. İkinci kopya verilmezse yalnız Apple senaryoları atlanır.

**Apple girişi kapsam dışı (kullanıcı kararı, 2026-12-22):** şimdilik çalışmayacak, mevcut kodu silinmez. `auth-lifecycle` ve `social-registration` artık Apple env'i olmadan da koşar: Apple senaryoları atlanır, düğmenin görünmediği doğrulanır, telefon/e-posta/Google/Facebook senaryoları aynen denenir. İkinci (Apple env'li) build yalnız Apple yeniden açılınca gerekir.

**DİKKAT (2026-12-22):** şu problar yalnız modüldür, tek başına `node scripts/<ad>.browser.cjs` hiçbir şey çalıştırmadan exit 0 verir: compare-cars, waitlist-concurrency, selection, discovery, stories, discounts, general-campaigns, provider-list, search, favorites, notification-panel. Sürücüyle koştur: `node scripts/inbox.browser.cjs --compare-cars|--waitlist-concurrency|--selection|--discovery|--stories|--discounts|--general-campaigns|--providers|--search|--favorites|--panel|--profile-reloads|--rollover`. Bu yüzden 2026-12-22 öncesi "22/22 prob" kayıtlarında bu 11'i gerçekte koşmamıştı. Apple senaryoları için hem build hem prob ortamında `NEXT_PUBLIC_APPLE_CLIENT_ID=org.example.web NEXT_PUBLIC_APPLE_REDIRECT_URI=https://example.org/auth/apple` gerekir. Günlük dosyası boşsa prob koşmamıştır.

## 6. İş paketleri

Her paket tek ajana verilebilir. "Dosyalar" = beyaz liste (yeni dosyalar dahil). Paketlerin hepsinde §5 komutları ve, panel ekranı değiştiyse, 390/820/1366 ekran görüntüsü kabul ölçütüdür.

### Temel (sırayla)

**P01 — Test yolu yardımcısı** · bağımlılık: yok · efor S
- Amaç: 27 test dosyası `src/app/...` yollarını doğrudan okuyor; route group taşıması bunları kırar.
- Dosyalar: `scripts/_paths.cjs` (yeni, `appPath('profilim/…')` route group'ları tarayıp çözer), `scripts/*.test.cjs` ve `scripts/*.browser.cjs` içindeki doğrudan `src/app/` yolları.
- Kabul: taşımadan önce 791/791; yardımcı hem bugünkü hem `(public)/(panel)` yerleşimini çözer (birim testi).

**P02 — AuthHost** · bağımlılık: yok · efor S
- Dosyalar: `src/components/layout/AuthHost.tsx` (yeni), `src/components/layout/Header.tsx`, `src/app/layout.tsx`, `src/app/servis-ara/[id]/page.tsx` (yerel modal → `login()`), ilgili test.
- Kabul: Header'sız bir sayfada `open-login-modal` modalı açar; giriş/kayıt/sosyal/işletme seçimi aynı çalışır (mevcut LoginModal probları).

**P03 — Route group taşıma** · bağımlılık: P01, P02 · efor M
- Dosyalar: `git mv` ile §4.3 listesi; `src/app/(public)/layout.tsx`, `src/app/(panel)/layout.tsx` (geçici: bugünkü chrome'u koruyan sarmalayıcı), `src/app/layout.tsx`, `src/app/not-found.tsx` (PublicChrome sarmalayıcı), `src/app/robots.ts` (`/isletmem` disallow).
- Dikkat: `loading.tsx` ve `error.tsx` iki gruba iner (kökte kalan `loading.tsx` grup layout'unun üstünde durduğu için menüsüz bekleme ekranı gösterir); kök `error.tsx` yalnız layout hataları için kalır. Taşıma `git mv` ile değil düz `mv` ile (kaydedilmemiş değişiklikler). Yedek: `C:\Users\tolgabrk\projects\_yedek\web2-p03-oncesi-20261222`.
- Kabul: `next build` rota listesi taşıma öncesi/sonrası birebir aynı (diff ekle); tüm testler ve 22 prob geçer; 404 sayfası chrome'lu.

**P04 — Tasarım token tekilleştirme** · bağımlılık: P03 · efor M
- Dosyalar: `tailwind.config.ts`, `src/app/globals.css`, `src/lib/mobil.ts` (panel/mobileButton/field), `src/app/profilim/page.tsx` (gold), `src/components/account/AccountPage.tsx` ve çift boşluklu 7 profilim sayfası (yalnız kabuk sınıfları).
- Kapsam kararı (2026-12-22): mobil palet global temaya değil `.light [data-panel]` kapsamına yazılır, public site aynı kalır. Poppins yalnız panelde. Dark mode web'e özel ek, lucide ikonlar kalır. Sekme çubuğu/üst bar renkleri ve genişlikler P05'te. Yedek: `C:\Users\tolgabrk\projects\_yedek\web2-p04-oncesi-20261222`.
- Kabul: `DESIGN-SYSTEM.md` "hayır" satırları kapanır ya da gerekçesi yazılır; public landing görünümü bozulmaz (landing ekran görüntüsü önce/sonra).

**P05 — Panel kabuğu ve duyarlı düzen** · bağımlılık: P03, P04 · efor M
- Dosyalar: `src/lib/panelTabs.ts`, `src/components/panel/{PanelShell,PanelHeader,PanelPage}.tsx`, `src/app/(panel)/layout.tsx`, `src/components/layout/MobileTabs.tsx` (panelTabs'tan okur; masaüstü regex'i kalkar; `/ai/sohbet` panelden çıkar), `src/lib/mobil.ts` (`useRole`).
- Kapsam kararı (2026-12-22): panelde public Header/Sidebar/Footer görünmez; yerine PanelShell + PanelHeader. Poppins ile 1366'da işletme hesabında public menü iki satıra kırılıyordu, bu değişiklikle kalkar. Kazanç/İşletmem adresleri P07'ye kadar `?bolum=` kalır. Ekran içi ayrıntılı düzen P10–P17'de. Yedek: `C:\Users\tolgabrk\projects\_yedek\web2-p05-oncesi-20261222`.
- Hydration (ölçüldü 2026-12-22): `<main>` içindeki sayfa Suspense sınırı olmadan sıcak önbellekte React #418 veriyordu (P04 2/280, P05 12/280 yükleme; sınır eklenince 0/480). `<main><Suspense>{children}</Suspense></main>` yapısı PanelShell ve SiteChrome'da korunmalı.
- Kabul: 390'da mobil alt çubuk, 1366'da sol ray; rol yüklenirken yanlış etiket görünmez; sahip/müşteri sekme etiketleri mobil ile aynı.

**P06 — Guard'lar** · bağımlılık: P05 · efor M
- Dosyalar: `src/components/panel/{RequireAccount,RequireBusiness}.tsx`, `src/app/(panel)/profilim/(hesap)/layout.tsx` + 10 dosyanın taşınması/yönlendirme kaldırma (§4.5), `src/app/(panel)/isletmem/layout.tsx`, `src/components/shared/LoginModal.tsx` (yönlendirme koşulu), testler (`scripts/panel-guards.test.cjs`), müşteri JWT'siyle sahip uçlarının 403 döndüğünü gösteren test (business-settlements, business-reviews, saat-kapatmalari/benim, technicians/atamalar?service=).
- Denetim (2026-12-22, `raw/p05-p06-guards.json`, `raw/p06-backend.json`): `technicians?service=` müşteride 403 değil, 200 ve boş liste döner; `services/:id` ve `my-service` okumalarındaki 200 sahiplik kanıtı değildir. Rol yalnız `account.service` ile belirlenir.
- `(hesap)` altına: araclar, duzenle, cuzdanim, favoriler, degerlendirmeler, bildirimler, odeme (+gecmis), teklifler, gizlilik, engellenenler, tercihler, sorular. Dışarıda: profilim, destek, randevular. favoriler ve teklifler için yalnız `page.tsx` taşınır.
- Dikkat: gizlilikte `th-auth` "Tamam"a kadar geciktirilir ("Hesabınız Silindi" görünsün); WalletView `if(!jwt) return` olur; "Erişim yok" bildirimi yönlendirmeden sonra da görünür; işletme girişinde LoginModal bulunduğu sayfayı kaybetmez.
- Karar (2026-12-23): `profilim/page.tsx` çıkıştaki `/` yönlendirmesi de kalkar, misafir görünümünde kalıp giriş penceresi açılır (mobil çıkışta SignIn açar). Müşteri JWT testinde ölçüt: 403, yalnız `technicians?service=` için 200 + boş liste. Yedek: `C:\Users\tolgabrk\projects\_yedek\web2-p06-oncesi-20261223`.
- Kabul: misafir hesap ekranında "Giriş Gerekli" görür, girişten sonra aynı sayfada kalır; müşteri `/isletmem/*` açınca `/profilim`; `/account` hatasında yeniden dene kartı.

### Rota hiyerarşisi

**P07 — İşletme alt rotaları** · bağımlılık: P06 · efor L
- Dosyalar: `src/app/(panel)/isletmem/**` (BusinessProvider, §4.3 alt rotaları), `isletmem/Settings.tsx` bölümlere bölünür (yeni mantık yok), `src/lib/profileMenu.ts:63-90` href'leri, PanelDashboard hızlı aksiyon linkleri, `?bolum=` yazan tüm `history.pushState/replaceState` kullanımları, `isletmem/page.tsx` istemci eski-URL tablosu (`bolum`/hash → rota), `next.config` redirect yalnız `bolum=kazanc`.
- **Şartname ve kararlar (2026-12-23): `raw/p07-p08-spec.json`** (`review` bölümü `audits` ile çelişirse `review` geçerlidir; tam dosya listesi `review` F2). Sıra: önce P08, sonra P07.
- Plandan sapmalar: `next.config` yönlendirmesi eklenmez (sorgu hedefe taşınıyor, hash sunucuya gelmiyor; eski adres tablosu tek yerde, `isletmem/page.tsx`). Sağlayıcı ince tutulur: yalnız hesap, `service`, tek kilit, tek bildirim, `save`, işletme değiştirme; listeleri her rota kendi yükler. İşletme seçici tüm bölüm rotalarında kalır. Taslak deposu eklenmez. `Settings.tsx` silinir. Bölüm rotalarında geçmiş yoksa Geri `/profilim`'e gider. Zil: Kazanç ve bölüm rotalarında panel yerine `/profilim/bildirimler` bağlantısı olur (mobil gibi).
- Dokunulmaz, kullanıcıya bildirilir: backend kapalı saatlerde `?service=` değerini yok sayıp sahibin ilk işletmesini kullanıyor (çok işletmeli hesapta yanlış işletme kapanabilir; yayındaki sürümde doğrulanmadı).
- Kabul: kodda `?bolum=` kullanımı sıfır (grep testi); eski URL'ler doğru rotaya iner; Kazanç sekmesi `location.assign` hack'i kalkar; SCREEN-STATUS E03, E09, E14, E15, E17, E18, E19, E23, E31, E34, E36, E37, E39, E43 rota maddeleri kapanır.

- Dosya listesine sonradan eklenen: `src/components/panel/useGoBack.ts` (geçmiş yoksa `push` yerine `replace`; tüm panel sayfalarını etkiler).
- Bilinen sınırlar: (1) liste yeni sekmede açılıp Düzenle → Geri yapılırsa listedeki ikinci Geri etkisizdir (`history.length` 2 kalır, geride sayfa yoktur; önceden de vardı). (2) Kampanya önizleme başlığı seçilen yazı rengini almaz (önceden de vardı; P16). (3) İmkânlar "1 / 12 aktif" der, sayfada 11 kutu var; 12. öğe 7/24 (P16'da mobille kıyaslanmalı). (4) Durdurulmuş kampanyayı düzenlemek onu yeniden başlatır (mobille aynı).

**P08 — Müşteri alt rotaları** · bağımlılık: P06 · efor S
- Dosyalar: `src/app/(panel)/profilim/randevular/gecmis/` (PastAppointments, rol AppointmentList kapsamıyla — sahip için ayrı rota yok), `src/app/(panel)/profilim/yasal/` (LegalPolicies), `#gecmis`/`#yasal` istemci tablosu, `profileMenu.ts`.
- Şartname: `raw/p07-p08-spec.json` (`customer` + `review` F1). `/profilim/yasal/[slug]` de bu pakette (D4). `/profilim/yardim` P15'e, `#teklifler` P13'e kalır. Yedek: `C:\Users\tolgabrk\projects\_yedek\web2-p08-oncesi-20261223`.
- Kabul: E20, E25 rota maddeleri kapanır.

**P09 — Yıkama kapısı hizalama** · bağımlılık: **D1 kararı** · efor M
- D1 "mobil gibi" ise: kapı yalnız `/hizmet-sec`'te kalır. Kaldırılacak yerler: `oto-yikama/page.tsx:58` (WashClosed), `firsatlar/page.tsx`, `CampaignList.tsx`, `AllDiscounts.tsx`, `firsatlar/kampanya/[id]/page.tsx`, `FavoritePanel.tsx` + `favoriteRules.ts`, `AppointmentList.tsx:359,1409`, `randevu/page.tsx` (washClosed/telafiClosed/hediye/kampanya/ön seçim), `servis-ara/page.tsx` (activeWashKey), `servis-ara/[id]/page.tsx`, `ServiceCampaigns.tsx`, `ServiceDetailPanel.tsx`, `Questions.tsx` + `questionRules.ts`, `AssistantChat.tsx` + `assistantRules.ts` (mobil: 6 çip her zaman, yıkama dışı modda genel metinler — Assistant.tsx:134-145), `MobileTabs.tsx` homeTarget, ilgili testler.
- Kabul: mobil karşılaştırma tablosu (`raw/` değil, bu paketin notu) her yüzey için MATCH; testler güncel.
- Kalan gözlem (P11'de kontrol): `src/app/oto-yikama/MobileExtras.tsx:146` hâlâ `service-flags` okuyor — yıkama kapısı değil, "Yakında açılacak hizmetler" bekleme listesi; mobil CarWashHome karşılığı ile kıyaslanmalı. `randevu` tip seçicisi (`typeAllowed`) bayrağa bağlı kalır (mobil ServiceTypeSelection karşılığı).

### Ekran paritesi (kalan maddeler `SCREEN-STATUS.md`'de)

| Paket | Kapsam (E kimlikleri) | Bağımlılık | Efor |
|---|---|---|---|
| **P10 — Giriş ve başlangıç akışları** | E24 Onboarding, E33 kök yönlendirme (D3), E38 ServiceTypeSelection, E40 SignIn, E41 SignUp, E13 CompleteGoogleProfile, E04 AddVehiclePostRegister | P06, D3, D5 | M |
| **P11 — Müşteri ana sayfa ve arama** | E10 CarWashHome, E12 CarWashServiceList, E22 nearbyservices, E44 TopRated, E35 service-detail | P05 (P09 önerilir) | L |
| **P12 — Rezervasyon ve ödeme** | E08 CarWashAppointment, E28 PaymentScreen/Result. **Kart ödeme ekranı onaylı web tasarımına göre yeniden yapılır** — bkz. P12-ÖDEME notu aşağıda | P05, D9 | L |
| **P13 — Randevular** | E11 CarWashMyAppointments, E25 PastAppointments, E26 PastOffers; admin-token proxy doğrulaması (§4.6) | P08, D6 | L |
| **P14 — Fırsatlar ve kampanyalar** | E07 Campaigns, E05 AllDiscounts, E48 campaign-detail (veri akışı notu); E01 CreateCampaign → taşınmaz (mobilde erişilemez) | P05 | M |
| **P15 — Müşteri profil ekranları** | E30 ProfileTab müşteri, E16 EditProfile, E21 MyVehicles, E46 Wallet, E27 PaymentHistory, E45 UserRating, E29 PrivacySettings, E32 QuestionsAndAnswers, E06 Assistant, E47 bildirimler (D7) | P06 | M |
| **P16 — İşletme ekranları içeriği** | E39 ServisPaneli, E23 OdemeTakibi, E31 İşletmem menüsü, E18, E15, E17, E19, E34, E43, E09, E14, E36, E37, E03 içerik maddeleri | P07 | L |
| **P17 — Sekme çubuğu ve rozetler** | E42 tab bar (renk, orta buton, rozet), E52 Home | P05 | S |
| **P18 — Parite rota testi** | `src/lib/panelRoutes.ts` (mobil ekran → web rota tablosu), `scripts/panel-routes.test.cjs`: her mobil ekranın rotası var, her `(panel)` rotası bir mobil ekrana karşılık gelir (web-only listesi hariç) | P07, P08 | S |
| **P19 — Son duyarlı denetim** | Tüm panel rotalarında 390/820/1366 ekran görüntüsü, `DESIGN-SYSTEM.md` dar sayfa listesi sıfırlanır | P10–P17 | M |

**P12-ÖDEME — Web kart ödeme akışı (onaylı tasarım, 2026-12-22)**
- Kaynak (salt-okunur): `Z:\my-strapi-v4-frontend\web-odeme-tasarimi\ENTEGRASYON.md` (sunucuda `/home/dietpi/my-strapi-v4-frontend/web-odeme-tasarimi/`), çalışan taslak `odeme-tasarim.html` (tek dosya, ~47 KB), logolar `tamirhanem.png`, `nomupay.png` (değiştirilmez). Taslaktaki "Önizleme" kutusu gerçek sayfaya girmez.
- Bugün: `src/app/randevu/CardPayment.tsx` NomuPay linkini yeni sekmede açıp dönüşte `/api/payment/status` yokluyor (`src/lib/paymentReturn.ts`). Yeni akış:
  1. Başlatma aynı: `/api/randevu-talebi` → Strapi `POST /payment/initialize-card` → `paymentData.redirectUrl`. Yönlendirme yerine **iframe** (`allow="payment"`).
  2. Kırpma: `.nomuKutu` 468px, iframe 684px / `margin-top:-190px`; iframe'in ikinci `load`'unda (3D/SMS ya da form hatası) `.tam` sınıfı → kırpma kalkar (720px). Ölçüler masaüstü (~560px kart); **mobil genişlikte ayrıca ölçülmeli**.
  3. Sonuç: `message` olayı, yalnız `e.origin === 'https://api.tamirhanem.net'` ve `data.kaynak === 'tamirhanem-odeme'`; `durum: basarili|basarisiz|iade`, `randevuId`, `mesaj`. Bir kez işlenir. **Ödeme kanıtı değildir** → sonuçtan sonra mevcut `/api/payment/status?appointment=` doğrulaması korunur.
  4. Ekranlar: Ödeme (sol "Kart ile ödeme" + iframe, sağ sipariş özeti) → İşleniyor (bulanık perde, halka, 3 aşama) → Onaylandı (rozet, tutar, "işletmenin onayı bekleniyor" 3 adım, sağda banka kartı + fiş) / Tamamlanamadı (kırmızı rozet, banka mesajı, öneriler, "Tekrar Dene"). `body[data-durum]` = `odeme|isleniyor|basarili|basarisiz`. Halka sonuç rengine dönüp rozete uçar (`bitir()`).
  5. Kart son 4 hane ve banka adı henüz gelmiyor: numara `•••• •••• •••• ••••`, banka "BANKA KARTI", fişte "Kart" satırı yok. İlk 6 hane asla gösterilmez. Banka / Visa / Mastercard / Troy logosu yok, düz yazı.
- Tasarım kuralları: siyah ve `#3F3F46` yok; koyu `#5A5A5A`, ikincil `#64748B`, sarı `#FFC107` / `#FFD84D`; konfeti yok; `prefers-reduced-motion`.
- PCI: kendi kart input'umuz YAPILMAZ; kart alanları yalnız NomuPay iframe'inde.
- Çerçeve izni olan kökenler (backend `src/api/payment/controllers/payment.js` → `ODEME_CERCEVE_KOKENLERI`): `tamirhanem.com`, `www.tamirhanem.com`, `tamirhanem.net`, `www.tamirhanem.net`, `http://localhost:3000`. Yerel prob başka port kullanıyorsa (ör. build kopyası) sonuç sayfası iframe'de açılmaz → testler `:3000`'de koşar ya da postMessage taklit edilir.
- **Q6 kararı (2026-12-23)** — P12 geliştirmesinde `/home/dietpi/my-strapi-v4-frontend/web-odeme-tasarimi/ENTEGRASYON.md` esas alınır. 118–119. satırlar 22 Aralık'ta Chrome'da 10 TL'lik gerçek kart denemesinde form ve 3D adımının çerçevede çalıştığını, ödemenin onaylandığını, randevunun oluştuğunu ve üst sayfaya `postMessage` ulaştığını bildiriyor. Yeni bir ödeme başlatılmadı. Bu kayıt o günkü denemeyi kapsıyor. Güncel canlı sürüm, Safari, gerçek mobil görünüm ve 3D geçişinde kırpmanın kalkması bağımsız doğrulanmadı.
- **Sonucun doğrulanması** — Belgenin 82–99. satırlarındaki `tamirhanem-odeme` mesajı yalnız etkin ödeme çerçevesinden ve `https://api.tamirhanem.net` kökeninden bir kez kabul edilir. 21 Aralık tarihli `Z:` kopyasında `payment.js` 276–290, 1091 ve 1226. satırlarda `client:'web'` için HTTP 303 ile `WEB_URL/randevu?odeme=<pendingId>` dönüşü var. Uyumluluk için bu sayfanın bildirimi de yalnız izinli kökenden, etkin çerçeveden ve eşleşen ödeme numarasıyla kabul edilir. Mesajlar yalnızca sunucudan kontrolü tetikler. Mesaj gelmezse açık formda durum düzenli sorgulanır. Başarı için bekleyen kaydın tüketilmiş olması ve o kayda bağlı, kullanıcıya ait randevunun ödeme durumunun sunucuda doğrulanması gerekir.
- Kabul: 390/820/1366 ekran görüntüsü 4 ekran için; postMessage köken/kaynak filtresi + tek işleme birim testi; başarısız → "Tekrar Dene" yeni `initialize-card`; mevcut `paymentReturn` testleri geçer.

Ekran paketlerinde yöntem: `SCREEN-STATUS.md`'deki her `[ ]` madde için mobil dosya:satır'ı oku, Web2'de aynı öğeyi aynı yerde ve aynı uçla uygula, maddeyi `[x]` yap. Bir madde bilinçli fark olarak kalacaksa gerekçesini maddenin yanına yaz ve §7'ye karar olarak ekle.

## 7. Açık kararlar (kullanıcıdan)

| # | Soru | Seçenekler | Öneri | Durum |
|---|---|---|---|---|
| D1 | Panelde yıkama bayrağı kapıları | (a) mobil gibi yalnız `/hizmet-sec`'te; (b) Web2'deki sıkı kapılar kalsın | (a) — 1:1 ilkesi. Canlıda bayrak okunamadığı için görünür fark yok. | **karar: (a), 2026-12-22** |
| D2 | Bayrak uç noktası (mobil `/configs` 404, Web2 `/remote-configs` 403) | (a) dokunma, ikisi de varsayılan "yalnız yıkama"; (b) backend'de `remote-configs` find'ı public aç + mobil yolunu düzelt | (a) şimdilik; (b) backend+mobil değişikliği, ayrı onay | **karar: öneri kabul, 2026-12-22** |
| D3 | Oturumu açık kullanıcı `/`'e gelirse | (a) landing gösterilsin (SEO, web farkı); (b) mobil gibi `/hizmet-sec` / `/isletmem`'e yönlendir | (a) — landing web'e özel katman | **karar: (b), 2026-12-22** — oturumu açık müşteri `/hizmet-sec`, sahip `/isletmem`; landing yalnız misafire. Yönlendirme istemcide (token localStorage), `/` SSR çıktısı SEO için aynen kalır (P10). Not: P10 sonrası girişli kullanıcıda paneldeki "Normal Site" ve logo bağlantıları (`/`) geri panele döner; P10'da bu bağlantılar girişliyken gizlenir ya da rol ana sayfasına gider. |
| D4 | Yardım ve yasal sayfalar panelden açılınca | (a) panel kabuğunda aynı bileşen (`/profilim/yardim`, `/profilim/yasal/[slug]`, canonical public URL); (b) public kabuğa geçiş bilinçli fark | (a) | **karar: öneri kabul, 2026-12-22** |
| D5 | Oturumu açık sahip `/hizmet-sec`'e gelirse | (a) mobil gibi hub gösterilsin; (b) bugünkü `/isletmem` yönlendirmesi kalsın | (b) — sonuç aynı ekran | **karar: öneri kabul, 2026-12-22** |
| D6 | Gerçek zamanlı güncelleme | (a) polling (bugün); (b) mobil gibi Socket.io | önce (a), parite bitince (b) | **karar: öneri kabul, 2026-12-22** |
| D7 | Web-only panel öğeleri (DİĞER menüsü, `/profilim/odeme`, `/profilim/bildirimler`, `/profilim/engellenenler`) | (a) kalsın; (b) mobil karşılığına katlansın | bildirimler rotası kalsın (push tıklaması buraya gidiyor, `th-push.js`); engellenenler PrivacySettings içine; odeme kullanıcı kararı (P5) | **karar: öneri kabul, 2026-12-22** |
| D8 | Desen kilidi (Pattern/SetPattern) | (a) taşınmaz; (b) taşınır | (a) — mobilde SetPattern'e giriş linki yok | **karar: öneri kabul, 2026-12-22** |
| D9 | Web misafir OTP randevu akışı (`/web-guest-booking` 403) | (a) kaldır/gizle; (b) backend'de aç | (a) — mobilde yok, uç kapalı | **uygulandı 2026-12-23**: `/randevu` telefon/OTP/üyelik adımlarını kullanmıyor; misafire 'Giriş Gerekli' penceresi. OTP ve create-profile route dosyaları duruyor. |
| D10 | Guard mekanizması | (a) istemci (mobil gibi); (b) cookie'ye taşıyıp middleware | (a) — cookie ayrı proje | önerildi |

**P15/P16 karar maddeleri (2026-12-23, komutan; şartname `raw/p15-p16-spec.json`)** — ölçüt: kullanıcının "mobil ile aynı" kuralı; istisna, bir işlevin web'deki tek yolunu silmek, güvenliği düşürmek ya da yanlış bilgi göstermek. Hepsi geri alınabilir, kullanıcı değiştirebilir.

| Madde | Uygulanacak |
|---|---|
| E30-03 profil istatistik ve E-POSTA/TELEFON kartları | Kaldır (mobilde yok; puan hep boş) |
| E30-07 "Ödeme Yöntemleri" | **Kullanıcı kararı Q14 (2026-12-23): kaldır.** Menü satırı ve `/profilim/odeme` sayfası kalkar, eski adres `/profilim/odeme/gecmis`'e yönlenir; ödeme geçmişi kalır (P15-A) |
| E16-03 Şifre Değiştir | Tut, en altta kapalı bölüm |
| E16-01 adres araması başarısızsa | Bant mobil gibi 'Seçilen konum' yazar; onay, kullanıcının yazdığı dolu adresi bu metinle ezmez (yanlış bilgi istisnası, 2026-12-24) |
| E16-10 e-posta değişikliğinde kod doğrulaması | Tut (güvenlik); boş e-posta doğrulama penceresi açmamalı |
| E46-08 "Yarın PSP onayı…" metni | Taşıma (geçersiz tarih sözü) |
| E31-06 işletme sahibinin kişisel bilgileri | Tut, AYARLAR'da tek satır |
| E18-03 hizmet kategorileri | Tut, "Hizmetleri Seç" penceresiyle |
| E18-08 galeri yönetimi | Tut (tek fotoğraf silme yolu) |
| E36-15 "onay için gönderilecektir" metni | Gösterme (backend hemen yayımlıyor) |
| E37-08 yorumlarda Bildir / Engelle | Tut, tek bileşende (ReportReview) |

Sıra: P15-A/B/C/D paralel → P15 doğrulama → P16-1 → P16-2/3/4 paralel. P15 ve P16 aynı anda yürümez: `profilim/page.tsx`, `profileMenu.ts`, `api/geocode`, `api/mobil` ortak. P16, P15'in fotoğraf penceresini ve konum seçicisini yeniden kullanır, ikincisini yazmaz.
Karar verilince satırı güncelle: "Durum" sütununa `karar: (a), <tarih>` yaz.

**2026-12-26 tazeleme:** D2 — `service-flags` 503 / `remote-configs` 403 hâlâ açık (engel; SCREEN-STATUS "Kararlar ve engeller"). D3 — misafir landingde kalır, oturum açık `/hizmet-sec` (`HomeRedirect.tsx:18-20`); kullanıcı kararı 2026-12-26: giriş sonrası hedef aynı. D7 — DİĞER yalnız müşteride (`profileMenu.ts:58-62`), `/profilim/odeme` Q14 ile kalktı, `/profilim/bildirimler` ve engellenenler duruyor. D8 — desen kilidi kalıcı istisna (E02, 3 madde). D10 — istemci kapısı doğrulandı (`src/middleware.ts` yok; `isletmem/layout.tsx:7` RequireAccount → RequireBusiness); cookie/middleware projesi açılmadı.

## 8. İlerleme tablosu

**Sürekli hedef (kullanıcı talimatı, 2026-12-23):** iş, aşağıdaki hedef bitene kadar yeni talimat beklemeden paket paket sürer.
- Sıra: P13 kabulü → P15 ve P16 → P18 → P19. P15/P16 şartnamesi P13 testleri sürerken çıkarılır (`raw/p15-p16-spec.json`); uygulama P13 kabulünden sonra başlar.
- Her paketin kabulü: temiz kopyada birim, tsc, eslint, build ve tam `run-probes.sh`; 390/820/1366 görüntüleri; bağımsız inceleme; bu tabloda kanıt satırı.
- Durma koşulları: yalnız kullanıcının verebileceği karar, yıkıcı işlem, ek maliyet, canlıya yazma. Commit ve deploy yapılmaz.

| Paket | Durum | Ajan / tarih | Kanıt (komut + sonuç) |
|---|---|---|---|
| Denetim + plan | bitti | Claude (commander), 2026-12-22 | 3 salt-okunur workflow (wf_7e591d5a-992, wf_684cb96f-82e, wf_cb83ad50-2b7); `SCREEN-STATUS.md` 55 ekran |
| Yıkama kapısı turu (P09 öncesi iş) | bitti | Claude + GLM backend ajanları, 2026-12-22 | 790/790 test, tsc/eslint 0, build 129/129, 22/22 prob. D1 kararına göre P09'da kısmen geri alınabilir. |
| P01 | bitti | GLM backend ajanı + Claude incelemesi, 2026-12-22 | `scripts/_paths.cjs`; 801/801 test (düz yerleşim), ajanın gruplu kopyasında da 801/801. Assert ve test sayıları eski dosyalarda aynı. |
| P02 | bitti | GLM backend ajanı + Claude incelemesi, 2026-12-22 | 807/807 test, tsc/eslint 0, build 129/129. `run-probes.sh` 42 parçanın 41'inde geçti; kalan `providers` test yarışıydı, düzeltilip 5/5 geçti (site kodu değişmedi). Bu turda bulunan site hatası da giderildi: `/servis-ara` listesi hızlı sayfa+süzgeç değişiminde boş kalıyordu (yük altında 6/6 geçti). Canlıda denenmedi, commit/deploy yok. |
| P03 | bitti | GLM backend ajanı + Claude incelemesi, 2026-12-22 | 813/813 test, tsc/eslint 0, build 129/129. Taşınan dosyalar yedekle bayt bayt aynı; rota listesi 163 = 163, fark yok. Eski ve yeni build 82 adreste 390 ve 1366 genişlikte karşılaştırıldı (başlık, bağlantı, metin, main ölçüsü, header/footer sayısı): fark yok. Gruplar arası geçişte menü kaybolmuyor. `run-probes.sh`: 42 parçanın 41'i turda geçti; `booking-category` çıktı klasörü eksikliğinden düştü, prob düzeltilip geçti. Canlıda denenmedi, commit/deploy yok. |
| P04 | bitti | GLM backend ajanı + Claude incelemesi, 2026-12-22 | 824/824 test, eslint 0, tsc (.next dışı) 0, build 129/129. Public sayfalar: 94 karşılaştırmada hesaplanan stiller aynı; 8 yasal sayfanın 16 karşılaştırması eski build'in önbelleğinde uyarı metni kaldığı için ölçülemedi. Panel 390/820/1366'da Poppins, #5A5A5A metin, yatay taşma yok. `run-probes.sh`: 42 parçanın 39'u turda geçti; `service-discounts`, `search`, `discounts` test tarafındaki zamanlama hatalarından düştü (sahte sunucu gizlenen kaydı saklamıyordu; 22.30 sonrası bugün için saat kalmıyor; kapanan sayfanın bayrak isteği), düzeltilip geçti. Bilinen: işletme hesabında 1366'da public menü iki satıra kırılıyor, P05'te menü panelden kalkıyor. |
| P05 | bitti | GLM backend ajanı (3 tur) + Claude incelemesi, 2026-12-23 | 863/863 test, eslint 0, tsc (.next dışı) 0, build 129/129, `run-probes.sh` 42/42. Hydration: 1200 yüklemede 0 sayfa hatası. 390/820/1366 tarayıcı kontrolü: yatay taşma yok, sayfa başına tek geri düğmesi, doğrudan bağlantıda Geri üst sayfaya gider. Prob değişiklikleri: `auth-host`, `discovery`, `inbox` panel kabuğuna uyarlandı; `service-discounts` arka plan yenilemesinde kaybolan tıklamayı yineler. O probda daha önce bir kez görülen sayfa hatasının nedeni bulunamadı, sonraki 36/36 koşuda yinelenmedi. Sonraya kalan: `/profilim/sorular` başlığı 390'da kısalıyor (P15); `(panel)/error.tsx` ve `loading.tsx` metinlerinde Türkçe karakter eksik; AppointmentList arka plan yenilemesinde düğmeler kısa süre kilitleniyor (P13). |
| P06 | bitti | Claude Opus 5.6 backend ajanı + Claude incelemesi, 2026-12-23 | 877/877 test, eslint 0, tsc (.next dışı) 0, build 129/129, rota listesi 163 = 163. Yeni prob `panel-guards` (guest/login/state × 390/820/1366) 9/9; aynı prob P05 derlemesinde beklendiği gibi düştü. `run-probes.sh`: 51 parçanın 50'si turda geçti; `industrial-search` ana sayfa yüklenirken konum kutusunun iki kopyasını (biri gizli) gördü. P04 ve P06 derlemelerinde 240 yüklemede yinelenmedi, kesin nedeni bulunamadı; prob artık kutu teke inene kadar bekliyor (kalıcı kopyada düşer), sonra 4/4 geçti. |
| P07 | bitti | Claude Opus 5.6 backend ajanı + Claude incelemesi, 2026-12-23 | 932/932 test, eslint 0, tsc (.next dışı) 0, build başarılı, rota 166 → 177. Tarayıcı: 61 parçanın tamamı geçti (sahte API ile; `panel-guards business` eski adresler, `forms` gerçek kayıtla form doldurma, kayıt sürerken ayrılma, geçmişsiz Geri, Kapat). Bağımsız incelemede 8 bulgu çıktı, hepsi düzeltildi. Bildirilen backend hatası: kapalı saatlerde `?service=` yok sayılıyor. |
| P08 | bitti | Claude Opus 5.6 backend ajanı + Claude incelemesi, 2026-12-23 | 888/888 test, eslint 0, tsc (.next dışı) 0, build başarılı, rota 163 → 166 (gecmis, yasal, yasal/[slug]). Tarayıcı: 55 parçanın 51'i ilk turda geçti. Kalan dördünde hata testteydi, düzeltilip yalnız onlar yeniden koşturuldu ve geçti: `panel-guards pages` (işletme profilinde sahip adı yok; sahte sunucu boş yasal belge döndürüyordu), `rebook-transfer` (yenileyince Geçmiş sekmesi kapanır), `industrial-search` (aşağıdaki çift kutu gözlemi). 390/820/1366 görüntüleri incelendi. Özet paneli, fiş kartı ve pencereler P13'te. |
| P09 | bitti | GLM backend ajanları (A–E) + Claude, 2026-12-22 | 791/791 test, tsc/eslint 0, build 129/129, tek başına koşan problar geçti (wash-entry 390 ve 1366 dahil); sürücü gerektiren 11 prob o turda koşmamıştı (bkz. §5 DİKKAT). Canlıda denenmedi, commit/deploy yok. |
| P10 | bitti | A, B: Claude Opus 5.6 backend; C, D, E: frontend ajanları; F (tarayıcı testleri): Claude Opus 5.6 backend ajanları + Claude, 2026-12-23 | Şartname: `raw/p10-p17-spec.json` (`review` geçerli). Yedek: `C:\Users\tolgabrk\projects\_yedek\web2-p10-oncesi-20261223`. 1004/1004 test, tsc/eslint 0, build 177 rota. Tarayıcı: 64 parçanın 63'ü tam koşuda geçti; `panel-guards home 1366` davet bağlantısında `/` geçişini beklemeyen test yüzünden düştü, test düzeltildi ve `home` grubu üç genişlikte 6/6 geçti. Bağımsız incelemede 4 bulgu çıktı, düzeltildi: giriş penceresinde odak, `?ekle=1`de Escape, geçmiş muayene tarihi, gizliyken gelen asistan yanıtı. Ayrıca düzeltildi: `/hizmet-sec` bandı telefonda tek sıra (altı kart ilk ekrana sığar); araçlar ve profil düzenlemede pencereler üst başlığın ve alt çubuğun altında kalıyordu (`animate-fade-in` sarmalayıcısı katman bağlamı oluşturuyor; pencereler artık onun dışında). |
| P11 | bitti | Claude Opus 5.6 backend + frontend (never-stuck) ajanları, 2026-12-23 | Şartname `raw/p11-p14-spec.json`. Yedek `_yedek/web2-p11-p14-oncesi-20261223`. 1095/1095 birim, tsc (kaynak) ve eslint 0, build başarılı, tarayıcı 64/64 (4 paralel). Bağımsız kabul incelemesi: misafir derin link testi ve favori adı eksiği giderildi. Commit/deploy yok. |
| P12 | bitti | Frontend (never-stuck) ajanı + Claude, 2026-12-23 | E28 ödeme ekranı ve E08 sihirbaz adımları. Temiz kopya: 1128/1128 birim, tsc/eslint 0, build 149/149. Tam tarayıcı takımı 70/70 (4 paralel), koşudan sonra kaynak değişmedi. Yedekler: `_yedek/web2-p12-oncesi-20261223`, `_yedek/web2-p12-asama1-20261223`. **Yayın öncesi açık:** gerçek NomuPay formu, Safari ve gerçek telefon bu sürümle denenmedi. Commit/deploy yok. |
| P13 | bitti | Frontend (never-stuck) ajanları + bağımsız inceleme + Claude, 2026-12-24 | **Kabul (2026-12-24):** temiz kopya `%TEMP%\p13p15-kabul-3`: 1238/1238 birim, lint/tsc/build 0, tam `run-probes.sh` 80/80 (JOBS=4, 1006 sn, sahte API). Koşu sırasında yalnız `service-discounts.browser.cjs` sırası gelmeden düzeltilmiş sürümle değiştirildi; src değişmedi. Kopyada P16-1 var, P16-4 ekranları yok. Canlıda denenmedi, commit/deploy yok. Yedek `_yedek/web2-p13-ara-20261223`. **Q10:** mobil ile aynı: listede 'Geçmiş' filtresi, ayrıca Profil'den açılan ayrı geçmiş sayfası (mobilde ikisi de var, ProfileTab.tsx:713). **Q11:** tarih/tutar düzenlemesi istendi; backend kopyası `PUT /appointments/:id` için yalnız `note` ve `vehicleCondition` kabul ediyor (appointment.js:3383), Q13 deneme sonucuna bağlı. **Q12:** masaüstünde liste + ayrıntı iki kolon (web'e özel). **Q13:** kullanıcı not kaydını telefonda deneyecek. **İnceleme (2026-12-23): düzeltme sonrası kabul, güvenlik bulgusu 0.** Düzeltiliyor: yıkama süzgeci (sanayi sahibi süzülmez, tüm kayıtları tek servise ait), arka plan yenilemesinin düğmeleri kilitlemesi, gerçekçi olmayan iki test, düşük öncelikli arayüz maddeleri (hepsi 2026-12-24'te kapandı). **§4.6 kararı:** `api/services/[id]` ve `api/services/search` genel listesi sunucu anahtarıyla kalır; iki rota misafire de açık, mobil işletme ayrıntısını yalnız girişliyken istiyor ve misafir erişimi canlı istek olmadan doğrulanamaz. P18'e taşındı. **Süzgeç kararı:** müşteri ve yıkama işletmesi listesi yalnız yıkama kayıtlarını gösterir (`panelRules.ts listVisits`), mobilde de başka ekran yok. Canlıda yalnız oto yıkama açık (`WEB2_AGENT_HANDOFF.md:991`). **Başka hizmet türü açılmadan önce** müşterinin yıkama dışı randevularını göreceği bir liste gerekir. |
| P14 | bitti | Claude Opus 5.6 backend + frontend (never-stuck) ajanları, 2026-12-23 | Şartname `raw/p11-p14-spec.json`. Canlıda yayında kampanya yok: `/campaigns/:id` gerçek kayıtla denenmedi. Yedek `_yedek/web2-p11-p14-oncesi-20261223`. 1095/1095 birim, tsc (kaynak) ve eslint 0, build başarılı, tarayıcı 64/64 (4 paralel). Bağımsız kabul incelemesi: misafir derin link testi ve favori adı eksiği giderildi. Commit/deploy yok. |
| P15 | bitti | 9 salt okunur ajan (şartname), frontend ajanları A–D, bağımsız inceleme + Claude, 2026-12-24 | **Kabul (2026-12-24):** temiz kopya `%TEMP%\p13p15-kabul-3`: 1238/1238 birim, lint/tsc/build 0, tam `run-probes.sh` 80/80 (JOBS=4, 1006 sn, sahte API). Koşu sırasında yalnız `service-discounts.browser.cjs` sırası gelmeden düzeltilmiş sürümle değiştirildi; src değişmedi. Kopyada P16-1 var, P16-4 ekranları yok. Canlıda denenmedi, commit/deploy yok. `raw/p15-p16-spec.json`: 71 açık madde + 3 ek, 4 iş paketi. Yedek `_yedek/web2-p15-p16-oncesi-20261223`. Uygulama 2026-12-23'te P13 düzeltmesiyle paralel başladı (dosyalar ayrık): A `38cdc3ec`, B `30c64813`, C `528b367b`, D `29fe2d0e`. Ortak testler yalnız A'da; B/C'nin istediği test değişiklikleri A'ya iletilecek. P13 ve P15 aynı temiz kopyada birlikte doğrulanacak. B (20 madde), C (19) ve D (13) teslim edildi; kalıcı problar `vehicles-wallet`, `ratings-questions` ve `inbox --assistant`. A da teslim edildi. **2026-12-24:** P13 + P15 birlikte çalışma ağacında 1216/1216 birim, tsc/eslint 0. Temiz kopya `%TEMP%\p13p15-kabul-1224`: build ve tam `run-probes.sh` koşuyor (`probes-summary.log`); kaynak özeti `%TEMP%\p13p15-kabul-1224.hash`. Bağımsız inceleme: B/C/D `153878da` (kota kesintisinden sürüyor), P13 kapanışı + A `068716ce`. İnceleme sonucu: C kabul; B, D, A ve P13 düzeltme sonrası kabul. Düzeltenler: B/D `4d3c5743`, P13 + A yeni frontend #3 ajanı. Yüksek önemde bulgu yok; likes rotasında sızıntı yok (backend süzgece uyuyor). |
| P16 | bitti | aynı, 2026-12-23; P16-1 frontend `e6d078b3`, 2026-12-24 | 121 açık madde + 2 ek, 4 iş paketi (P16-1 önce). Yedek `_yedek/web2-p16-oncesi-20261224`. P16-1, P15 incelemesiyle paralel: `panel-guards.browser.cjs` ve `panel-shell.test.cjs` inceleme bitene kadar kapalı. **P16-1 bitti (2026-12-24):** 1238/1238 birim, tsc/eslint/build 0, `panel-guards` business+forms 6/6; diff komutan tarafından okundu. Ara kopya `_yedek/web2-p16-1-bitti-20261224`. API: `save({done:{title,message,tone},errorTitle})`, `BottomSheet`, `ServiceGate` metin props, `profileFieldPayload`, `formatPhoneDisplay`. P16-4 aynı ajanda: 46 maddenin A aşaması teslim edildi, komutan incelemesi 17 düzeltme istedi (A2 sürüyor), sonra tarayıcı (B). **P16-4 kabul (2026-12-24):** diff komutan tarafından okundu; ajan raporu: temiz kopya `%TEMP%\p16-4-kabul-b3` 1256/1256 birim, build/tsc/lint 0, `panel-guards` business+forms 6/6. `service-discounts` ilk koşuda 820'de bir kez düştü (sahte sunucuya kaçan `notifications-full` isteği), sonraki 6 koşu geçti; neden kesin değil, tam koşuda izlenecek. Kayıtlı story stili web'de korunur (mobil hatası kopyalanmaz). P16-3 (42 madde) kodu ve görselleri kabul edildi (ajan raporu: yalıtılmış kopyada 1273/1273, build/tsc/lint 0; görüntüler `%TEMP%\p163\goruntu-son`). Devam işi `9c4a11c6`'te: `legacyRedirects` tablosunun teste taşınması (ortak ağaçta 2 kırmızı test, P18 kaynaklı), randevu kartı durum yazısı karşıtlığı, 44 px dokunma alanları. Bağımsız inceleme bitti (2 ajan, salt okunur, tarayıcısız): engelleyici/önemli P16 hatası yok. Düzelttirilen küçük bulgular, `9c4a11c6`: onay penceresi, yorum engelleme ve hatırlatma sonrası klavye odağı. `7bec03a3`: Müdavim yıkama sayısı 2–10 (backend şeması), galeri 30 sınırının yüklemeden önce kontrolü, indirim tutarlarında binlik ayraç, radyo gruplarında ok tuşları, imkânlar son kayıt mesajının yanlış işletmede görünmesi. P16 henüz kapanmadı; ağaçta tam koşu yapılmadı. **E23-06:** web'e özgü brüt kazanç bloğu ve süzgeç kaldırıldı (mobilde yok); `WEB2_AGENT_HANDOFF.md:1277`'deki "Web brüt geçmişi korunur" kaydının yerine geçer. P16-2 (33 madde) kodu ve görselleri kabul edildi (ajan raporu: `%TEMP%\p16-2-kabul-b2` 1269/1269, build/tsc/lint 0); son küçük düzeltmeler ve `panel-guards.browser.cjs` forms bölümünün birleştirilmesi `7bec03a3`'te sürüyor; bilinçli farklar: binlik ayraçlı fiyat ("12.345,00") web'de doğru okunur (mobil 12,345 kaydeder), okuma hatasında varsayılan saatlerle form açılmaz. **Mobille ortak sorun:** kayıtlı konumu olan işletme adresi elle değiştirirse eski koordinat kalır (`EditServiceProfile.tsx:457`); iki uygulamada birlikte düzeltilmeli. P13/P15 kabulünden sonra P16-2 ve P16-3 paralel başladı (2026-12-24); yedek `_yedek/web2-p16-2-3-oncesi-20261224` (P16-4'ün ara hâlini içerir). `panel-guards.browser.cjs`, `panel-shell.test.cjs` ve `service-discounts.browser.cjs` üç paketin önerileriyle sonda tek elden güncellenir. | **Kabul — P16 bitti (2026-12-25):** Devam işlerinin kodda olduğu doğrulandı: `legacyRedirects` `scripts/panel-routes.test.cjs:13`, Müdavim yıkama sayısı 2–10 `businessRules.ts:103`, galeri 30 `servis-bilgileri/page.tsx:303`, ok tuşları `PanelClosedHours.tsx:34`, imkân mesajı `imkanlar/page.tsx:82`, odak dönüşü (AppAlert, BottomSheet, ReportReview), 44 px. Randevu kartı etiketi: ŞİMDİ yazısı mavi degradenin koyu ucunda 4,43:1 idi, `text-sky-950` ile 5,01:1 (`PanelFlow.tsx`, test `E39-13b`). Temiz LF kopya `%TEMP%\p16-final-1225`: 1441/1441 birim, tsc/eslint 0, build 0, tam `run-probes.sh` **80/80** (JOBS=4, 962 sn). Önceki iki koşu 79/80 idi: (1) `panel-guards-home-390` sahibin `/isletmem` geçişi 10 sn'yi aştı; kodda yarış bulunamadı, 9 süreçte 648 adımda 0 takılma, 15 süreçte 3 adım 12,8–14,3 sn sonra geldi; süre uzatılmadı. (2) çift arama kutusu: kök neden kanıtlandı, ürün düzeltmesi açık (aşağıdaki not).
| P17 | bitti | Claude Opus 5.6 backend ajanı + Claude incelemesi, 2026-12-23 | P10 ile aynı şartname, yedek ve doğrulama. Bilinçli fark: public çubukta kısa "Asistan" etiketi. Bilinen sınır: rozet yalnız yıkama randevularını sayar (mobil gibi), liste henüz süzülmez (P13); backend `find` kategorileri döndürmediği için karma hizmetli işletmede rozet fazla sayabilir. |
| P18 | bitti | frontend `e6d078b3` → backend `33e21ca4` (GLM-5.4), 2026-12-24 | **Rota tablosu ve testi bitti (2026-12-24):** `src/lib/panelRoutes.ts`, `scripts/panel-routes.test.cjs`; 55 mobil ekran (46 rota, 7 bileşen, 2 taşınmayan), 42 `(panel)` sayfası (40 ekran, 2 yalnız yönlendirme), eksik rota yok. Açık kalan: aşağıdaki anahtar maddesi. P13'ten devralınan §4.6 maddesi: **Kullanıcı kararı (2026-12-24): "mobilde nasılsa aynı işleyiş olsun".** Mobil (`service-detail.tsx:372`, `TopRated.tsx:127`, `AuthContext.tsx:504-537`) sunucu anahtarı kullanmıyor: ayrıntı kullanıcının JWT'siyle, liste JWT varsa onunla yoksa kimliksiz, kayıt kimliksiz + yeni kullanıcının JWT'si. `api/services/[id]` ve `api/services/search` genel listesi buna geçiriliyor (backend `[backend] Servis rotaları mobildeki gibi anahtarsız`, Fable 5.2). `api/auth/register` çağrıları zaten mobille aynı; anahtar yalnız SMS kodu tüketilmeden önceki "kayıtlı mı" ön kontrolünde, kullanıcıya soruldu. **Canlıya alma kapısı:** Strapi'nin kimliksiz role bu iki uca izin verdiği canlıda doğrulanmadı; deploy öncesi iki kimliksiz GET şart (başlıksız, `curl -g`): (1) `https://api.tamirhanem.net/api/services/<ID>?populate[working_hours][populate]=*&populate[ProfilePicture]=*&populate[gallery]=*&populate[categories]=*&populate[discounts]=*`, (2) `https://api.tamirhanem.net/api/services?populate[0]=ProfilePicture&populate[1]=categories&populate[2]=supported_vehicles&populate[3..9]=working_hours.<gün>&populate[10]=campaigns&populate[11]=campaigns.campaign_image&pagination[pageSize]=100&sort=rating:desc` (tam metin `search/route.ts` içinde). Yalnız 200 yetmez: `categories`, `working_hours`, `ProfilePicture`, `gallery`, `campaigns` dolu gelmeli; backend kopyası yanıtı çağıranın rolüne göre süzüyor. **Uygulandı (2026-12-24, ajan raporu):** iki rota anahtarsız, `servis-ara/[id]/page.tsx:167` ve `randevu/page.tsx:648` oturum başlığını iletiyor; temiz kopya `%TEMP%\p18-anahtar\kopya2` 1358/1358 birim, tsc/eslint/build 0, `service-entry`, `booking-category`, `booking-steps` (3 genişlik), `inbox --selection` geçti. Bağımsız inceleme `237db0ab`'te. **Canlı kapısı geçti (2026-12-24, kullanıcı onayıyla, yalnız GET):** iki kimliksiz servis okuması 200 (kate­gori, profil fotoğrafı, galeri, kampanyalar dolu; çalışma saatleri 14 servisin 11'inde boş, veri mi süzgeç mi ayrılmadı; `discounts` oturumsuz gelmiyor). **Kayıt ön kontrolü (kullanıcı kararı: kaldır, sonra 'fail-closed olmalı'):** `api/auth/register` artık `auth/check-phone|check-username`'i kimliksiz sorar; `available` dışı her yanıt 503 `CHECK_UNREACHABLE`, `otp/verify` çağrılmaz. Canlıda `auth/check-phone?value=` ve `check-username?value=` 200. Kalan açık: 'müsait' yanıtından sonra aynı numarayla ikinci kayıt, yalnız Strapi kayıt ucunda benzersizlikle kapanır. **Misafir görünürlük (kullanıcı: 'oturumsuz kullanıcı saatleri, kampanyaları, indirimleri görebilmeli'):** `?serviceId=` kampanya listesi misafire açık; saat ızgarası mobil/tablet'te, `pendingSlot` ile girişten sonra `/randevu`; müdavim kartında 'Giriş yap'; `service-discounts/service/:id` (`api/mobil` allowlist) + `ServiceDiscountList`. Canlıda uç 200 (boş veri). |
| Hakediş | bitti | frontend `49f13a03` (Fable 5.2) → `1f690a5e` (GLM-5.4), 2026-12-24 | Kaynak: `Z:\my-strapi-v4-frontend\web-hakedis-degisikligi\HAKEDIS.md` (24 Aralık 2026) + `mobil-karsiliklari\`. Hakediş artık `GET randevu-hesaplasmalari/ozet?servisId=<id>&kalemler=1` ucundan; `servis_payi` toplanmaz (`panelRules.ts earnings`, `earningsRules.ts settlementTotals/settlementStatus` değişir). Panel: dönem = `kazanilan.*`, tek tutar `bekleyen.toplam`. Kazanç: toplam/bekleyen/aktarılan + NomuPay/IBAN satırları; geçmiş rozetleri kalemden; kalemi olmayan kayıt 0. Özet hatasında eski hesaba düşülmez (belgenin tercihi, mobilden bilinçli fark). **2026-12-24 (frontend):** karar değişti, "mobildeki gibi": özet hatasında Kazanç ekranı kayıtların eski toplamı ve rozetlerine düşer, uyarı yok (OdemeTakibi 481-520); panel uyarı kutusunu kaldırdı, özet yoksa 0 (ServisPaneli 392-394). Uyarı kutusu başlığın hemen altına, sekmelerin üstüne taşındı. `api/user/check-phone` sunucu anahtarsız, yalnız evet/hayır. Kanıt: izole kopya build/tsc/lint 0, 1405/1405 birim, Chrome `--selection --earnings` 390/820/1366, `panel-guards forms`, `--general-campaigns`, `auth-lifecycle signup`; `output/playwright/hakedis-fallback/`. Commit/deploy yok. `Z:\my-strapi-v4-backend` kopyasında özet ucu yok (kopya eski): sözleşme yalnız belgeden. P16-3'ün kazanç kabulü bu işle yeniden doğrulanacak. **Kabul (2026-12-24):** birleşik QA koşusu `%TEMP%\web2-birlesik-1224`: 1405/1405 birim, tsc/eslint 0, build OK, 1146 dosyada SHA-256 farkı 0; `business-earnings` + `selection` + `business-panel` 5 tekrar 98/98 sabit, `--selection --earnings` 390/820/1366 geçti. Ağaçta `a7d6ab3`'te, canlıda Worker `04d06d66`. Canlıda gerçek hakediş özeti okunmadı. |
| P19 (eski kayıt) | kapandı, alttaki satıra bak | | **2026-12-24 yayın:** `a7d6ab3` + `e5485c7` (RatingDialog gecikmeli `close` düzeltmesi), Worker `04d06d66`, BUILD_ID `xQbw8RaekOlq39VkXvVM8` yerel ve canlıda aynı, build + deploy 253.8 sn. Canlı: `/` 200 (3.38 s), `/servis-ara/2` 200 (0.19 s), `/api/auth/availability` 200 (1.79 s), `/api/mobil?path=service-discounts/service/2` 200 (0.47 s). Doğrulanmayanlar: gerçek kayıt ve SMS, canlıda özet ucu, kart ödemesi. `get /BUILD_ID`'nin herkese açık olup olmadığı denetlenmedi. P16'nın son hâli tek tam `run-probes.sh` koşusundan geçmedi; birleşik koşuda `auth-lifecycle edits` 10/11 idi (E4 test sabiti, `2d0c5b56`'de düzeltildi, yalnız o grup yeniden koşuldu). |
| P19 | bitti | frontend ajanı + bağımsız inceleme, 2026-12-26 (tazeleme; eski satır yukarıda) | **2026-12-26:** commit `1379e2b` canlıda, Worker `92a3498e`, geri dönüş `1c993f84`; üstündeki değişiklikler `7f5ec5e` ile yayınlandı (tanıtım düğmeleri, asistan videosu, Alternatif saat oku, Tekrar Dene); önceki yayın 1379e2b'de tanıtımın tek "İlerle" düğmesi hatalı, düzeltme `7f5ec5e` ile yayınlandı (Worker `93e19641`). Birim: `node --test scripts/*.test.cjs` 1653/1653, 0 fail (son kod); tsc 0, lint temiz. Tam tarayıcı paketi 82/82, temiz kopya copy20, BUILD_ID `CN4NWslDtlzo26Hi36D4h` (son kodla koşuldu). Bağımsız inceleme kararı: "yayına uygun". Doğrulanamayanlar: canlıda giriş/misafir akışı, gerçek OAuth, uzun kesintide socket. |
| Eşitleme (s6) | bitti | frontend/QA ajanları + bağımsız inceleme, 2026-12-26 | commit `7f5ec5e` canlıda, Worker `93e19641`, geri dönüş `92a3498e`. Birim 1653/1653, tsc 0, lint temiz; tam tarayıcı paketi 82/82 (copy20, BUILD_ID `CN4NWslDtlzo26Hi36D4h`); bağımsız inceleme "yayına uygun". Kararlar ve engeller: SCREEN-STATUS.md "Kararlar ve engeller (2026-12-26)". |


**Eşitleme turu (2026-12-26):** SCREEN-STATUS'daki 61 açık madde commit `1379e2b` koduyla tek tek karşılaştırıldı (her maddede dosya:satır kanıtı). Sonuç: 54 kapandı — mobil aynı 23 (ölü kod ya da mobilde de aynı davranış), uygulandı 11, web uyarlama 6 (yenile düğmesi, yerel tarih girişi, Sil düğmesi), karar/istisna 11 (kullanıcı kararı: Şifre Değiştir, kazanç süzgeci, yardım araması, BrowserPush, Ödeme Geçmişi; D3b landing; D8), son turda kapanan 3 (E06 asistan videosu — AssistantChat.tsx/assistantRules.ts, `7f5ec5e`; E24 cinsiyet alanı — mobilde de yok; E24-6 konum istemi — mobilde ölü kod). 7 açık: E02 desen kilidi ×3 (istisna), E11/E13/E28/E55 ×4 (canlıda gerçek hesap/kart isteyen doğrulama: yan yana karşılaştırma, OAuth, kart ödemesi, destek akışı). Madde metni yanlış çıkanlar: E48 rozet konumu (mobil de üst/sağ, `campaign-detail.tsx:267`), E21 plaka bildirimi (mobilde hiç set edilmiyor, `MyVehicles.tsx:347-386`).

Paralel çalışma: P01 ve P02 birlikte; önce P08 sonra P07 (ortak dosyalar); P10–P17 kendi beyaz listeleri çakışmadıkça birlikte (ortak dosyalar: `profileMenu.ts`, `MobileTabs.tsx`, `mobil.ts` — bunları aynı anda yalnız bir paket değiştirir).

**Landing gözlemi (2026-12-23; ölçüldü 2026-12-25, karar: `(public)/loading.tsx` KALIR):** Ön üretilen 101 HTML'in 66'sında sayfa içeriği `<div hidden id="S:n">` içinde gelir, `$RC`/`$RV` betiği yerine taşır. Neden `loading.tsx` değil: dosya silinmiş derlemede de sayı 66'dır; askıdaki sınır bu kez SiteChrome/PanelShell'in `<main><Suspense>`'i olur, tek fark `<main>`'in spinner yerine boş gelmesidir. Ölçüm (`/`, CPU ×4, 1,6 Mbit + 150 ms, 16 yükleme, medyan/p90 ms; var → yok): 390 px FCP 832/852 → 824/892, LCP 4852/4984 → 4876/5180, hero kutusu 1304/1528 → 1295/1436; 1366 px FCP 820/944 → 832/900, LCP 4084/4380 → 4152/4280, hero kutusu 1355/1658 → 1366/1411. Fark ölçüm gürültüsü içinde; kaldırmak hız kazandırmıyor. JavaScript kapalıyken ana sayfa içeriği iki derlemede de görünmez (var: yalnız "Yükleniyor...", yok: boş `<main>`). LCP'yi `loading.tsx` değil hero belirler: metni `opacity:0` ile gelir, hydration'dan sonra görünür (390 px: hydration 3913 ms, hero metni 4071 ms). Açık (paket atanmadı): Hero'nun başlangıç opaklığı ve ön üretimde içeriğin neden akışla geldiği.

**Çift arama kutusu (2026-12-23; kök neden kanıtlandı 2026-12-25, ürün düzeltmesi 2026-12-26'da `1379e2b` ile yayınlandı):** Geçici; kullanıcı iki kutu görmez. İz (yük altında, 820 px): t=78 ms tek kopya gizli `S:1` içinde; t=442 ms ikinci kopya `<main>` içinde, React'in kendi çizdiği; t=464 ms `S:1` silinir. Birlikte yaşam 22 ms; iki kopyanın birlikte göründüğü kare 0; kalıcı kopya 0 (144 ziyaret + 192 ayrı açılış). Neden: sayfa sınırı askıdayken (`$RV` ilk boyamadan sonra 300 ms'ye kadar bekler) SessionGates'in `TutorialReady` bağlam değeri false → true olur; React askıdaki sınırı hydrate edemez, içeriği istemcide baştan çizer; gizli kopya `$RV` çalışana kadar belgede kalır. Kanıt: `$RV` 2 sn geciktirilince 12/12 açılışta çift kopya (`loading.tsx` var 12/12, yok 12/12); bağlam değeri sabitlenince 0/12. Doğal sıklık: var 1/72, yok 0/72 (ayırt edilemez). Yan etki: o açılışlarda sunucu HTML'i atılır, sayfa istemcide yeniden çizilir. Ürün düzeltmesi `src/components/SessionGates.tsx`'tedir (değeri bağlam yerine abonelikle dağıtmak); atanmadı. `panel-guards` HOME adımları da artık `industrial-search` gibi tek VE görünür kopya bekler; kalıcı kopya 10 sn sonra testi düşürür (zorlanmış yarışla sınandı: 1,5 sn gecikme geçer, hiç açılmayan kopya düşer).

**2026-12-26 düzeltme (çift arama kutusu):** ürün düzeltmesi uygulandı — `src/components/SessionGates.tsx:25-40` değeri bağlam yerine `useSyncExternalStore` deposuyla dağıtıyor (sunucu HTML'i korunur; commit `1379e2b`); `panel-guards` HOME adımı tek VE görünür kopyayı bekler (82/82 içinde). Bu turda yeniden ölçüm yapılmadı (canlı istek yasak).

**Test önbelleği:** yasal sayfalar 5 dakikada bir yenilenir ve build kopyasında `.next/server/route-cache` altında saklanır. Sahte sunucusu boş belge döndüren bir koşu sonraki koşuya 5 dakika boyunca "yüklenemedi" ekranı bırakır.

## 9. Deploy öncesi kontrol listesi

- Yasal sayfalar: `getActiveLegalDocument` (`src/lib/legal.ts`) çalışma anında Strapi hatasında istisna atar, böylece ISR son iyi sayfayı korur. OpenNext yapılandırmasında kalıcı önbellek yok (`defineCloudflareConfig()`); bu yüzden Workers'ta koruma ancak R2 incremental cache açılınca çalışır (`NEXT_INC_CACHE_R2_BUCKET` bağlaması + `r2IncrementalCache`). Açılmazsa kesintide uyarı yerine hata ekranı görünür. Bucket oluşturmak kullanıcı onayı ister.

**2026-12-27 eşitleme turu (commit'siz, HEAD `285e95e` üstünde 37 dosya; canlıda DEĞİL):** Tek ajan sırayla kapatıldı, her adımdan sonra komutan diff'i okudu.
#4b randevu metinleri, tıklanabilir indirim kartı, destek "Yenile"/"Geri", indirme hata metni; #2b servis arama boş sayfa, puansız "Yeni", harita seçim vurgusu, çoklu kategori yardım, yasal sürüm satırı; #3b işletme indirim/personel ekranları; #5b işletme onay metinleri, müşteri durum kutuları, değerlendirme ve hasar bildirimi;
#6 favori bildirimi (servis adıyla), tarih seçimi "Tercih" etiketi, gecikme cümlesi büyük harf; #7 "Gecikme bildiriminiz aktif" kutusu (üç aşama, `appointmentRules.ts` `delayNotice`), favori hata metni; #8 gecikmeli kartta "+N dk" satırı, favori hata yedeği (`favoriteApi.ts`).
Bildirim ekranları (tercihler + gelen kutusu) mobil kaynakla karşılaştırıldı: eksik/yanlış metin yok.

**Son doğrulama (20:37, #8 sonrası, temiz kopyada):** birim 1714/1714, tsc 0, lint temiz, derleme başarılı, tarayıcı paketi 82/82. Tarayıcıda görülmedi: yeni kutuların ve "+N dk" satırının görsel hâli.

**Hâlâ açık (karar bekliyor, bkz. bölüm 7):** (1) "Yayınla" onayı; (2) sorun bildirildikten sonra "Tamamla" düğmesi (web gizli, mobil açık); (3) durum rozetleri ("Beklemede" → "Talep Alındı", ~11 test dosyası); (4) müşteri kartı "Tercihiniz"/"Alternatif N" etiketi ve yıldız ikonu; (5) sanayi için "Kampanya Oluştur" ekranı (yeni sayfa + `api/mobil` izni).
**Küçük, bilerek yapılmadı:** saniyeli geri sayım (web dakika adımı), "İşlem Bekliyor" + gecikme kartında "+N dk" (web'de o kutu yok). **Backend engeli:** `/api/mobil?path=service-flags` 503 — `/remote-configs` canlıda kapalı; web güvenli varsayılanla çalışır.
## 10. Bilinen riskler

- Route group taşıması büyük diff üretir; P03'ten önce kullanıcı mevcut değişiklikleri commit etmek isteyebilir (commit kararı kullanıcının).
- `/servis-ara`, `/oto-yikama`, `/randevu` sitemap'te; panel misafiri engellemediği ve SSR sürdüğü için indeks değişmez. `/profilim`, `/isletmem` noindex.
- Kart ödemesi, Google/Facebook OAuth uçtan uca canlıda doğrulanmadı (handoff açık maddeleri). Kart ödemesi iframe'e taşınacak (P12-ÖDEME); Safari üçüncü taraf çerez davranışı açık risk.
- Mobil `campaign-detail` veriyi route parametresinden alır, Web2 `/campaigns/:id` çağırır (derin link için gerekli) — public okunabildiği doğrulanmalı (P14).
