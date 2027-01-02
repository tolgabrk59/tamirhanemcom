## Sonuç
URL'ler değişmeden Next App Router **route group** ile iki kabuk kurulur:
- `src/app/(public)`: landing chrome (Header mega menü, Sidebar, Footer).
- `src/app/(panel)`: mobil kabuk. 5 sekme mobilde alt bar, desktop'ta sol rail olarak gösterilir. Her ekranın kendi başlık çubuğu vardır.

Auth guard'ı **istemcide** kalır, çünkü JWT localStorage `th_user` içinde (`src/lib/mobil.ts:3-9`). Asıl güvenlik sınırı zaten `/api/*` proxy'lerindeki Bearer kontrolü (`src/app/api/mobil/route.ts:52-57`). Bugün bu ayrımı yapan bir middleware yok (`src/middleware.ts` ve `middleware.ts` yok, doğrulandı). Route group da yok. Kök layout tüm chrome'u her sayfaya basıyor (`src/app/layout.tsx:96-106`).

## 1. Route group yerleşimi (URL'ler değişmez)
**Kökte kalanlar:** `src/app/layout.tsx`, `api/`, `sitemap.ts`, `robots.ts`, `not-found.tsx`, `error.tsx`, `global-error.tsx`, `loading.tsx`.

**Kök layout'ta kalanlar:** html/body, ThemeProvider, IntroModal (mobil Onboarding karşılığı), PushSession, SessionGates. Yeni olarak `AuthHost` eklenir.

**`src/app/(public)/`** landing ve içerik sayfalarını alır:
- `page.tsx`, `ai/`, `arac/`, `arac-degeri/`, `ariza-*`, `bakim-*`, `belirtiler/`, `blog/`, `geri-cagrima/`, `guvenilirlik/`, `hata-bildir/`, `iletisim/`, `incelemeler/`, `karsilastirma/`, `kronik-sorunlar/`, `kurumsal/`, `lastikler/`, `obd/`
- `oto-kiralama/`, `oto-sanayi/`, `oto-sigorta/`, `sarj-istasyonlari/`, `sss/`, `yardim/`, `teklif-al/`, `sifremi-unuttum/`, `ref/`, `api-docs/`
- 11 yasal sayfa
- `(public)/layout.tsx`: Sidebar, Header, `<main>`, Footer, ayrıca `lg:hidden` MobileTabs (mobil tarayıcıda landing'den panele geçiş için).

**`src/app/(panel)/`** mobil 1:1 katmanı alır:
- `hizmet-sec/` (ServiceTypeSelection), `oto-yikama/` (CarWashHome), `randevu/` (CarWashAppointment), `servis-ara/` (CarWashServiceList, nearbyservices, service-detail), `firsatlar/` (Campaigns, AllDiscounts, campaign-detail), `asistan/` (Assistant), `profilim/` (ProfileTab ve (user) ekranları), `isletmem/` (ServisPaneli, OdemeTakibi ve iş ekranları).
- `(panel)/layout.tsx`: server component. `<PanelShell>` sarmalar; guest'i engellemez (mobil paritesi).

Boş `src/app/yikama/` klasörü silinebilir. Sayfası yok; bu doğrulandı.

**SEO:**
- `/oto-yikama`, `/randevu` ve `/servis-ara` sitemap'te (sitemap.ts:10-11,29). Panel layout guest'i bloklamadığı ve sayfalar SSR olmaya devam ettiği için indekslenmeleri değişmez.
- `/profilim` robots'ta disallow (robots.ts:7). `/isletmem` disallow listesine eklenir.
- `(panel)/profilim/layout.tsx` ve `(panel)/isletmem/layout.tsx` içinde `metadata.robots = {index:false}` ayarlanır.

## 2. Kabuk bileşenleri (yeni dosyalar)
- `src/components/layout/AuthHost.tsx`: Header.tsx:138-149'daki `open-login-modal` dinleyicisi ve LoginModal render'ı buraya taşınır. Header yalnız event dispatch eder. Bu adım **zorunlu ön koşul**, aksi halde panel sayfalarında giriş modalı açılmaz.
- `src/lib/panelTabs.ts`: MobileTabs.tsx:58-76'daki öğe dizisinin tek kaynağı. Değişiklikler:
  - Sahibin 5. sekmesi `/profilim` olur (mobil ProfileTab = İşletmem).
  - Kazanç sekmesi `/isletmem/kazanc` olur.
  - Müşteri Home sekmesi koşulsuz `/oto-yikama` olur (mobil Home.tsx:9). Erken yönlendirmeyi ServiceTypeSelection paritesi belirler, sekme değil.
- `src/components/panel/PanelShell.tsx`:
  - `lg` altında MobileTabs (alt bar).
  - `lg` ve üstünde `w-56` sol rail: aynı 5 öğe, aynı ikonlar, aynı rozet (appointmentBadge). Altında yalnızca 'tamirhanem.com' logosu landing'e döner.
  - İçerik kolonu `max-w-5xl`. İki sütunlu desktop düzeni, mobildeki liste ve detay ekranını yan yana gösterebilir ama hiyerarşi aynı kalır.
- `src/components/panel/PanelHeader.tsx`: mobil ekran başlığının karşılığı (geri, başlık, sağ aksiyon). ProfileTab'da zil, NotificationSettings'e gider. Tüm `(panel)` sayfaları başlığını buradan verir.
- MobileTabs.tsx:82'deki desktop regex kaldırılır: panel kabuğunda tab her zaman görünür, public kabukta hep `lg:hidden` kalır. `/ai/sohbet` panelden çıkar.

## 3. Guard mekanizması (istemci, mobil semantiği)
Mobilde login zorunlu bir grup yok. Üç sert kapı var (mapper: (user)/_layout.tsx:14-55, _layout.tsx:334-421, CarWashHome.tsx:804-813). Web karşılıkları:
1. **Guest açık ekranlar** (tabs ve screens: `/hizmet-sec`, `/oto-yikama`, `/servis-ara/**`, `/firsatlar/**`, `/asistan`, `/profilim`, `/profilim/destek`, `/yardim`): sayfa render edilir, aksiyon başına `login()` çağrılır (mobil 'Giriş Gerekli' alert'i, profileMenu.ts:22-27 LOGIN_REQUIRED).
2. **`RequireAccount`** (`src/components/panel/RequireAccount.tsx`): `useAccount().checking` bitene kadar iskelet gösterir. Hesap yoksa LOGIN_REQUIRED kartını gösterir ve `login()` çağırır. `th-auth` gelince sayfa olduğu yerde açılır. `router.replace('/')` kalıbının yerine geçer. Etkilenen dosyalar:
   - profilim/araclar/page.tsx:112
   - bildirimler/page.tsx:82
   - cuzdanim/WalletView.tsx:77
   - degerlendirmeler/page.tsx:102
   - duzenle/page.tsx:82
   - favoriler/page.tsx:12
   - odeme/page.tsx:37-39
   - teklifler/page.tsx:59
   - engellenenler (guard'ı yok, eklenir)
   
   Bileşen `(panel)/profilim/(hesap)/layout.tsx` olarak kullanılır. Bu iç route group da URL'yi değiştirmez; destek ve ana menü onun dışında kalır.
3. **`RequireBusiness`** (`(panel)/isletmem/layout.tsx`): mobil BUSINESS_ROUTES'un aynısı. `account.service` yoksa 'Erişim yok' toast'ı gösterir ve `router.replace('/profilim')` yapar (mobil Redirect ProfileTab). Hesap hiç yoksa önce RequireAccount devreye girer. isletmem/page.tsx:137-148'deki metin kapısının yerini alır.
4. **Oturum sonu ve yeniden onay:** kökteki SessionGates aynen kalır (SessionGates.tsx:36-64).
5. **Middleware:** auth için eklenmez. Sadece legacy URL yönlendirmeleri için `next.config.js` `redirects()` kullanılır (bkz. §5). Edge'de token görünmediği için cookie'siz middleware bir şey koruyamaz.

**Giriş sonrası yönlendirme:** LoginModal.tsx:119-120 korunur (sahip `/isletmem`, müşteri `/` üzerindeyse `/hizmet-sec`). hizmet-sec/page.tsx:177'deki sahip yönlendirmesi karar listesinde.

## 4. Rol ayrımı
Rol veriden türer: `owner = !!account.service`. Bu mobil (`AuthContext.tsx:408`) ve backend (rol yok, `user.services`) ile aynıdır. Tek yardımcıda toplanır: `src/lib/mobil.ts` içine `useRole()`, `{guest|customer|owner, serviceId}` döner. MobileTabs.tsx:25, profilim/page.tsx:154 ve isletmem/page.tsx:23 bunu kullanır. Çoklu işletme seçimi mevcut `setSelected` ve `th-business-change` ile kalır.

## 5. Sahip alt ekranlarını rotaya ayırma (1:1 hiyerarşi)
`(panel)/isletmem/` altında:
- `page.tsx`: yalnız Panel (ServisPaneli: PanelSetup, PanelExtras, PanelDashboard).
- `kazanc/page.tsx`: EarningsView (OdemeTakibi).
- `servis-bilgileri/`, `fiyatlar/`, `imkanlar/`, `calisma-saatleri/`: Settings.tsx bölümleri, sırasıyla bilgiler, fiyatlar, imkanlar ve saatler (Settings.tsx:506).
- `kapali-saatler/`: PanelClosedHours.
- `personel/`: PanelStaff.
- `indirimler/`: Settings.tsx:511 ya da yıkama dışı için ServiceDiscounts.tsx.
- `indirimler/yeni/` ve `indirimler/[id]/`: CreateCarWashCampaign karşılığı.
- `yorumlar/`: BusinessRecords kind=reviews.
- `sorular/`: mevcut.
- `gecmis/`: PastAppointments (sahip).

Her bölüm bileşeni olduğu gibi taşınır, yeni mantık yazılmaz. `profileMenu.ts:68-84` href'leri bu rotalara çevrilir. ServisPaneli hızlı aksiyon linkleri (PanelDashboard) de aynı rotalara gider.

**Eski URL'leri korumak:**
- `next.config.js` `redirects()`:
  - `{source:'/isletmem', has:[{type:'query',key:'bolum',value:'kazanc'}], destination:'/isletmem/kazanc', permanent:false}`
  - `bolum=ayarlar` için hedef `/profilim` (sahip menüsü).
- Hash sunucuya gelmediği için `#bilgiler` gibi anchor'lar `isletmem/page.tsx` içinde küçük bir `useEffect` hash→rota tablosuyla client-side `router.replace` edilir. Bundan sonra MobileTabs.tsx:103-107'deki `location.assign` hack'i kalkar.
- Müşteri tarafı: `/profilim/randevular/gecmis` (PastAppointments), `/profilim/yasal` (LegalPolicies). Eski `#gecmis` ve `#yasal` aynı hash tablosuyla yönlendirilir.

## 6. Veri katmanı (yeni backend yok)
- Tek giriş noktası `src/lib/mobil.ts api()` → `/api/mobil` allow-list (mobil/route.ts:4-150). Bu dosya mobil `utils/apiClient.ts` karşılığıdır: Bearer ekler, 401'de `/account` ile yeniden doğrular ve süre bitmişse `th-session-expired` tetikler.
- Kural: panel sayfası yalnız mobil uç listesindeki bir Strapi yoluna gider. `STRAPI_API_TOKEN` kullanan rotalar mobil eşdeğeri sayılmaz ve panelde kullanılmaz: `api/services/search` ve `[id]` admin token + optional JWT kullanıyor (mapper). Panelde bunların kullanıcı JWT'siyle yolu tercih edilir.
- Store eşlemesi:

| Mobil | Web karşılığı |
|---|---|
| configStore | `useServiceMode` (ServiceMode.tsx:13-60) |
| serviceTypeStore | localStorage `th-service-type-<id>` |
| appointmentBadgeStore | MobileTabs polling (60 sn) + `th-booking` ve `th-inbox-push` olayları |
| notificationStore | useInbox |
| favoriteStore | /api/favorites |
| assistantStore | AssistantChat |
| AsyncStorage `jwt`/`userId`/`isServiceOwner`/`selectedServiceId` | `th_user` + `account.service` + sessionStorage işletme seçimi |

- Socket.io için bugün polling kullanılıyor. Paritede açık fark; karar listesinde.
- Bilinen kırık uçlar (backend kararı olmadan panel bunlara bağlanmamalı):
  - `/remote-configs` 403 (kapali-uclar.js:44).
  - `/web-guest-booking/*` 403 (kapali-uclar.js:46; web2 api/otp/send/route.ts:36, api/otp/verify-and-register/route.ts:34).

## 7. Sıralı geçiş adımları
1. **AuthHost:** `src/components/layout/AuthHost.tsx` (yeni) ve `src/components/layout/Header.tsx` (dinleyici ve modal çıkar). `src/app/layout.tsx`'e AuthHost eklenir.
2. **Route group taşıma:** `git mv` ile §1 listesi. `src/app/(public)/layout.tsx` (yeni) Header, Sidebar, Footer ve sarmalayıcı div'i alır. `src/app/layout.tsx`'ten Sidebar, Header, MobileTabs ve Footer çıkar. Doğrulama: `next build` rota listesi önce ve sonra birebir aynı olmalı. Mevcut `scripts/*.test.cjs` testleri `src/app/...` yolu import ediyorsa güncellenir.
3. **Panel kabuğu:** `src/lib/panelTabs.ts`, `src/components/panel/PanelShell.tsx`, `src/components/panel/PanelHeader.tsx`, `src/app/(panel)/layout.tsx`. `MobileTabs.tsx` panelTabs'tan okur; regex kaldırılır.
4. **Guard'lar:** `src/components/panel/RequireAccount.tsx`, `RequireBusiness.tsx`, `src/app/(panel)/profilim/(hesap)/layout.tsx`, `src/app/(panel)/isletmem/layout.tsx`. §3'teki 9 dosyadaki `router.replace('/')` ve `router.push('/')` kaldırılır.
5. **Sahip rotaları:** `(panel)/isletmem/{kazanc,servis-bilgileri,fiyatlar,imkanlar,calisma-saatleri,kapali-saatler,personel,indirimler,indirimler/yeni,indirimler/[id],yorumlar,gecmis}/page.tsx`. `Settings.tsx` bölüm bileşenlerine bölünür. `isletmem/page.tsx` sadeleşir. `profileMenu.ts` href'leri güncellenir. `next.config.js` redirects ve hash tablosu eklenir.
6. **Sekme hedefleri:** panelTabs'ta sahip İşletmem `/profilim`, Kazanç `/isletmem/kazanc`, müşteri Home `/oto-yikama`. `homeTarget` sadeleşir (MobileTabs.tsx:13-16).
7. **Wash kapısı hizalama ve bayrak ucu:** bkz. wash_gate_impact.
8. **SEO:** `robots.ts`'e `/isletmem`, panel alt layout'larına noindex.
9. **Parite testi:** `src/lib/panelRoutes.ts`, mobil ekran → web rota tablosu (bu matris). `scripts/panel-routes.test.cjs` her mobil ekranın bir rotası olduğunu ve her (panel) rotasının bir mobil ekrana karşılık geldiğini (web-only listesi hariç) assert eder. Mevcut 639 test ve yeni test koşturulur.