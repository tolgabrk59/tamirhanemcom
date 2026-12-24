# Tasarım dili ve duyarlı düzen envanteri

Üretim: 2026-12-22, salt-okunur (kod okuması; ekran görüntüsü alınmadı). Kaynak: raw/design-system.json.

## Tasarım token karşılaştırması

"Web2" sütunu P04 öncesi denetim değeridir; güncel durum son sütunda. Panel değerleri `.light [data-panel]` kapsamında, public site değişmedi.

| Token | Mobil | Web2 | Eşleşiyor |
|---|---|---|---|
| Ana marka sarısı | #FFC507 (app/(tabs)/ProfileTab.tsx:64 COLORS.primary; (tabs)/_layout.tsx:55 iconYellow); kaynak kodda 178+44 kez kullanılıyor | --brand-500 251 201 29 = #FBC91D (src/app/globals.css:40,48) -> brand-500, btn-gold, text-gold, Sidebar bg-brand-500 (Sidebar.tsx:171,218,384); mobil.ts:136-138 ise sabit #FFC507 kullanıyor | evet (P04, panelde) |
| Marka gradyanı (header/tab bar) | #FFD32E -> #FFC507 ((tabs)/_layout.tsx:49-50, ProfileTab.tsx:66-67) | gold-gradient #FBC91D->#e6b519->#c99a0e (tailwind.config.ts:55); btn-gold var(--brand)->var(--brand-dark) (globals.css:255) | kısmen: panelde btn-gold düz #FFC507 (P04); üst bar/sekme gradyanı P05'te eklendi |
| Ana metin rengi | #5A5A5A (ProfileTab.tsx:70; kaynakta 567 kez); koyu buton/merkez sekme #5A5A5A | th-fg light = 15 23 42 (#0F172A) (globals.css:85); mobileButton metni #353535 (mobil.ts:136) | evet (P04, panelde) |
| İkincil / üçüncül metin | #6B7280 / #9CA3AF (ProfileTab.tsx:71-72) | th-fg-sub 71 85 105 (#475569) / th-fg-muted 148 163 184 (#94A3B8) (globals.css:86-87) | evet (P04, panelde) |
| Sayfa arka planı | #FAFBFC (ProfileTab.tsx:68); handoff #FAFAFA diyor (WEB2_AGENT_HANDOFF.md:112) | th-bg light 248 250 252 = #F8FAFC (globals.css:83); --surface #f8fafc (globals.css:96) | evet (P04, panelde) |
| Kart yüzeyi | #FFFFFF, radius scale(16), shadow 0/4 opacity .04 r10, elevation 2 (ProfileTab.tsx:1147-1154) | panel: bg-white rounded-2xl (16px) shadow-[0_8px_24px_rgba(90,90,90,0.06)] (mobil.ts:137); th-bg-alt #FFFFFF (globals.css:84) | evet |
| Kart / input kenarlığı | #F3F4F6 (ProfileTab.tsx:73); diğer ekranlarda #E5E7EB / #E2E8F0 | panel border #E7E7E7, field border #E3E3E3 (mobil.ts:137-138); th-border = siyah + opaklık (globals.css:90); --input-border #e2e8f0 (globals.css:109) | evet (P04, `mobile-line`/`mobile-field`) |
| Buton | Sarı #FFC507 dolgu, koyu metin, radius 12 (en sık radius: 51 kez) | mobileButton: min-h-11 px-4 rounded-xl (12px) bg-[#FFC507] text-[#353535] font-semibold (mobil.ts:135-136); ayrıca btn-gold (globals.css:252, px-8 py-4 gradyan) ve components/ui/Button.tsx (src/app'te 0 kullanım) | evet |
| Input | radius 12-14, beyaz zemin | field: rounded-xl bg-white p-3 border #E3E3E3 focus #FFC507 ring/20 (mobil.ts:138); paralel --input-* değişkenleri ve .input-dark (globals.css:59-63,108-112,375) | evet |
| Menü satırı ikon kutusu | 36x36, radius 10, bg #FFFBEB (ProfileTab.tsx:1172-1176); satır padding 16, metin 15 | AccountPage başlık ikonu w-10 h-10 (40px) rounded-xl (12px) bg-brand-500/15 (AccountPage.tsx:43) | evet (P04, 36px / radius 10) |
| Tehlike rengi | #EF4444 / bg #FEF2F2 (ProfileTab.tsx:74-75, 1125, 1192) | Tailwind red-500/red-600 sınıfları; ortak token yok | evet |
| Yazı tipi | Poppins (Regular/Medium/SemiBold/Bold..., app/_layout.tsx:544-553) | Inter (body) + Plus Jakarta Sans (display) (src/app/layout.tsx:5,12,21; tailwind.config.ts fontFamily; globals.css:16,151) | evet (P04, yalnız panel) |
| Font ölçeği | 12/13/14 en sık, 15-16 gövde, 20 başlık (headerScaleFont(20) ProfileTab.tsx:1025); scale = width/375 | text-sm/xs; AccountPage h1 text-2xl font-extrabold (AccountPage.tsx:47), profilim h1 text-xl font-black | açık: ekran paketlerinde (P10–P17) |
| Radius ölçeği | 12 (51), 999 (31), 14 (30), 20 (26), 10 (25), 16 (24), 24 (18) | rounded-xl 12, rounded-2xl 16, rounded-full; ek 4xl=2rem (tailwind.config.ts) | evet |
| İkon seti | @expo/vector-icons Ionicons + MaterialCommunityIcons (+ az MaterialIcons/Feather) | lucide-react (AccountPage.tsx:4, MobileTabs vb.) | bilinçli fark: lucide kalır |
| Dark mode | Yok (app/ ve components/ içinde useColorScheme/dark yok; sabit açık palet) | class tabanlı dark/light toggle, varsayılan light (tailwind.config.ts darkMode:'class'; layout.tsx:87; ThemeProvider.tsx:23-30; globals.css:24 :root,.dark) | bilinçli fark: web'e özel ek |
| Alt sekme çubuğu | Sarı gradyan zemin #FFD32E->#FFC507, aktif zemin rgba(255,255,255,.35), ikon aktif #5A5A5A / pasif #7A7A7A, merkez buton bg #5A5A5A + ikon #FFC507 + sarı çerçeve, yükseklik 65 ((tabs)/_layout.tsx:46-63,683-690) | bg-th-bg (beyaz) border-t, aktif text-brand-500, merkez bg-[#FFC507] text-[#353535] (renk ters), h-16 (MobileTabs.tsx:81,109,114) | evet (P05, panelde) |
| Üst header | Sarı gradyan header, başlık 20 #5A5A5A, ikon butonu rgba(255,255,255,.25) radius 20 (ProfileTab.tsx:1005-1040) | Mobil üst bar bg-brand-500 (#FBC91D) (Sidebar.tsx:171); masaüstünde w-16 sarı sol ray (Sidebar.tsx:384) | evet (P05, panelde) |
| Tanımsız 'gold' rengi | - | profilim/page.tsx:166-176 bg-gold/15, border-gold/40, from-gold/5 kullanıyor ama tailwind.config.ts'de 'gold' rengi yok; yalnızca .text-gold gradyan-metin sınıfı var (globals.css:244). Bu sınıflar CSS üretmiyor (kod okumasıyla; derleme çıktısında doğrulanmadı) | evet (P04, brand-500) |

## Panel sayfalarının P05 öncesi genişliği

Aşağıdaki tablo denetim anını gösterir. P05 sonrası genişlikleri `PanelPage` belirler (`src/components/panel/PanelPage.tsx`).

| Rota | Kapsayıcı | Masaüstünde dar mı |
|---|---|---|
| /profilim | src/app/profilim/page.tsx:164-165 'min-h-screen pt-20 pb-24 lg:pb-8 lg:pl-16' > 'max-w-3xl mx-auto px-4 py-6'; istatistik grid-cols-2 sm:grid-cols-4 (194) | **evet** |
| /profilim/randevular, /destek, /engellenenler, /gizlilik, /tercihler (AccountPage) | src/components/account/AccountPage.tsx:29-30 section 'pt-20 pb-24 lg:pb-8 lg:pl-16' > 'max-w-3xl mx-auto px-4 py-6'; AppointmentList embedded lg:col-span-2 (1434) üst grid olmadan anlamsız | **evet** |
| /profilim/araclar, /bildirimler, /degerlendirmeler, /duzenle, /odeme, /teklifler | Her biri kendi 'min-h-screen bg-th-bg pt-20 pb-24 lg:pb-8 lg:pl-16' + 'max-w-3xl mx-auto px-4 py-6' (araclar:560-561, bildirimler:106-107, degerlendirmeler:114-115, duzenle:551-552, odeme:53-54, teklifler:138-139); iç gridler md:grid-cols-2 / lg:grid-cols-2 | **evet** |
| /profilim/cuzdanim | src/app/profilim/cuzdanim/WalletView.tsx:135 'mx-auto max-w-3xl space-y-5 px-4 pb-24 pt-8' | **evet** |
| /profilim/favoriler | src/app/profilim/favoriler/FavoritePanel.tsx:135 'mx-auto max-w-3xl px-4' | **evet** |
| /profilim/sorular | src/components/shared/Questions.tsx:16 'mx-auto max-w-2xl space-y-3 p-4' | **evet** |
| /isletmem | src/app/isletmem/page.tsx:148 'max-w-6xl mx-auto p-4 lg:py-8' (geniş) ama alt bölümler 195 'max-w-3xl' ve 292 panel+' max-w-3xl'; PanelDashboard lg:grid-cols-2 (PanelDashboard.tsx:82) | hayır |
| /randevu | src/app/randevu/page.tsx:1594 ve 1799 'section-container max-w-3xl mx-auto px-4 sm:px-6 lg:px-8' (section-container'ın max-w-7xl'i max-w-3xl ile eziliyor); iç sm:grid-cols-2/3 | **evet** |
| /firsatlar | src/app/firsatlar/page.tsx:69 'max-w-4xl mx-auto space-y-4 p-4'; AllDiscounts md:grid-cols-3 lg:grid-cols-4 (AllDiscounts.tsx:150) 896px içinde sıkışıyor | **evet** |
| /firsatlar/kampanya/[id] | src/app/firsatlar/kampanya/[id]/page.tsx:55,69,111 'max-w-2xl mx-auto' | **evet** |
| /servis-ara | section-container (= mx-auto max-w-7xl px-4 sm:px-6 lg:px-8, globals.css:318-319) page.tsx:798,812,1116; sonuç grid sm:2 lg:3 xl:4 (1193) | hayır |
| /servis-ara/[id] | src/app/servis-ara/[id]/page.tsx:501 'section-container grid lg:grid-cols-3 gap-8' + lg:col-span-2 | hayır |
| /oto-yikama | src/app/oto-yikama/page.tsx:201,205 'min-h-screen pt-24' + section-container (max-w-7xl); gridler sm:2 lg:3 / md:2 lg:4 (233,304) | hayır |
| /hizmet-sec | src/app/hizmet-sec/page.tsx:179 'mx-auto max-w-3xl px-4 pt-4 space-y-4 pb-28' | **evet** |
| /asistan | src/components/AssistantChat.tsx:254-255 'min-h-screen pt-24 pb-10' > 'max-w-2xl mx-auto px-4 space-y-4' | **evet** |
| Panel rotalarında alt sekme (global) | src/components/layout/MobileTabs.tsx:81-88 fixed bottom lg:left-16, panel rotalarında masaüstünde de görünür; iç 'grid grid-cols-5 max-w-3xl mx-auto' -> masaüstünde telefon tab bar'ı | **evet** |

## Öneri (denetimden)

Sonuç: Panel sayfalarının çoğu masaüstünde 768px (max-w-3xl) veya daha dar tek sütun olarak açılıyor; token tarafında mobil.ts mobil paleti doğru taşıyor ama global tema (brand-500 #FBC91D, th-fg #0F172A, Inter/Jakarta, lucide, dark mode, beyaz tab bar) mobilden ayrışıyor. Kanıt: kod okuması (grep/sed, dosya:satır yukarıda). Build/ekran görüntüsü alınmadı (görev salt okunur).

Önceki işin hakkı: WEB2_AGENT_HANDOFF.md:118-131 mobil paleti mobil.ts'deki panel/mobileButton/field sınıflarına taşıdı (#FFC507, beyaz kart, #E7E7E7, yumuşak gölge) ve light'ı varsayılan yaptı. :221 ve :251-252 390 ve 1366 px'te taşma/404 olmadığını, AccountPage ortak kabuğunu ve 7 sayfanın ona geçtiğini belgeliyor. :245 /isletmem'e lg 2 sütunlu PanelDashboard ekledi. Bu yüzden 390px parite büyük ölçüde hazır; eksik olan tablet ve masaüstü düzeni ile token tekilleştirme.

Koddan bulunan kusurlar (görsel olarak doğrulanmadı):
1. Çift kabuk ofseti. Kök layout zaten 'lg:pl-16 pt-14 lg:pt-16 pb-[4rem+safe]' veriyor (src/app/layout.tsx:102). AccountPage.tsx:29 ve 7 profilim sayfası (profilim/page.tsx:164, araclar:560, bildirimler:106, degerlendirmeler:114, duzenle:551, odeme:53, teklifler:138) bunun üstüne 'pt-20 ... lg:pl-16' ekliyor. Sonuç: masaüstünde sol boşluk 128px, üstte yaklaşık 136px. Alt boşluk da çift: pb-24 üstüne kök pb-16.
2. AppointmentList embedded modda lg:col-span-2 kullanıyor (AppointmentList.tsx:1434), ama içinde bulunduğu max-w-3xl kabukta grid yok.
3. profilim/page.tsx:166-176'daki bg-gold/15, border-gold/40 ve from-gold/5 sınıfları tanımsız bir 'gold' rengine bağlı, yani CSS üretmiyorlar.
4. MobileTabs panel rotalarında masaüstünde de gösteriliyor (MobileTabs.tsx:82-84) ve 'max-w-3xl mx-auto' ile ortalanıyor. Masaüstünde telefon tab bar'ı kalıyor. Renkleri de mobile göre ters: mobilde sarı gradyan zemin ve #5A5A5A merkez buton var.
5. Sayfa sayfa farklı genişlikler: 2xl (asistan, sorular, kampanya), 3xl (profilim, randevu, hizmet-sec, cüzdan, favoriler), 4xl (fırsatlar), 6xl (isletmem), 7xl (servis-ara, oto-yikama). Ortak bir sözleşme yok.

Kırılım kuralları (tailwind.config.ts screens: mevcut 'xs' 475 ve 'tablet' 900 yerine). Öneri: screens: { xs:'475px', md:'768px', lg:'1024px', xl:'1280px', '2xl':'1536px' } bırakılsın; 'tablet: 900px' kaldırılsın ya da kullanımları md/lg'ye taşınsın.
- Telefon (<768, temel stiller): mobil 1:1. Tek sütun, px-4 (mobil scale(16-20)), kart radius 16, buton radius 12 ve min-h-11. Alt MobileTabs görünür, üst sarı bar görünür, sol ray yok. İçerik tam genişlik, max-w yok. Modallar alttan açılan sayfa (bottom sheet) olur, mobil AltPencere gibi.
- Tablet (md: 768-1279): MobileTabs görünür kalır (dokunmatik). İçerik max-w-[960px] px-6. Liste/kart ızgaraları md:grid-cols-2. Detay sayfaları tek sütun kalır, ama ana form ile özet kartı md:grid-cols-[1fr_320px] olarak yan yana gelebilir. Menü listeleri (profilim) 2 sütun kart. Modallar ortada açılır, max-w-lg.
- Masaüstü (xl: >=1280): sol w-16 ray (Sidebar) ve gerçek iki/üç bölmeli düzen. MobileTabs xl:hidden olmalı (panel rotaları dahil); gezinme sol raydan ve sayfa içi alt menü sütunundan yapılır. İçerik max-w-[1200px] (xl) / max-w-[1360px] (2xl), px-8. Desen: profilim ve isletmem için sol alt-menü sütunu (280px, mobilin ProfileTab menüsü aynen) + içerik; randevu sihirbazı için adımlar + sağda yapışkan özet (360px); listeler xl:grid-cols-3. Tasarım dili aynı kalır: aynı kart, buton ve renk tokenları, yalnızca yerleşim genişler.

Ortak bileşen API'si (src/components/account/PanelShell.tsx, AccountPage'in yerine; AccountPage geriye uyum için PanelPage'e yönlendiren ince sarmalayıcı olarak kalır):

type PanelWidth = 'form' | 'list' | 'full'   // form: md max-w-2xl, xl max-w-3xl (tek form, sohbet); list: max-w-[960px] / xl max-w-[1200px]; full: xl max-w-[1360px] (harita, servis-ara)
<PanelShell nav={<PanelNav items={profileMenu} />} navPosition="side" >  // yalnızca xl'de 280px sol sütun; <xl'de gizli (telefonda menü ayrı sayfa, mobil gibi)
  <PanelPage title subtitle icon back onBack actions width="list" aside={<Summary/>} asideSticky>
    <PanelSection title cols={{ base:1, md:2, xl:3 }}>...</PanelSection>
  </PanelPage>
</PanelShell>

Kurallar:
- PanelShell kendi dikey/yatay ofsetini EKLEMEZ, kök layout'un pt-14/lg:pt-16 ve lg:pl-16 değerlerine güvenir (çift ofset böylece kalkar). Yalnızca 'mx-auto w-full px-4 md:px-6 xl:px-8 py-4 md:py-6' ve width haritasını uygular.
- aside: <md altta akar; md:grid-cols-[minmax(0,1fr)_320px] ve xl:grid-cols-[minmax(0,1fr)_360px] ile yan yana, xl'de sticky top-20.
- PanelSection cols prop'u statik sınıf haritası ile verilir (purge güvenli): {1:'grid-cols-1',2:'md:grid-cols-2',3:'xl:grid-cols-3'}.
- data-account-panel ve data-owner-panel öznitelikleri korunur (globals.css override'ları bunlara bağlı).
- Token tekilleştirme (ayrı bir PR): globals.css light'ta --brand-500 = 255 197 7 (#FFC507), --brand-400 = 255 211 46 (#FFD32E), th-fg = 90 90 90 (#5A5A5A), th-fg-sub = #6B7280, th-fg-muted = #9CA3AF, th-bg = #FAFBFC, th-border temel #F3F4F6/#E7E7E7. tailwind colors'a 'gold: rgb(var(--brand-500)/<alpha-value>)' eklenir ya da gold/* kullanımları brand-500/*'e çevrilir. mobil.ts'deki sabit hex'ler bu değişkenlere bağlanır (bg-brand-500 text-th-fg). Poppins next/font ile yüklenip panel kökünde font-body olarak kullanılır (yalnızca [data-account-panel], [data-owner-panel] ve MobileTabs; pazarlama sayfaları Inter/Jakarta'da kalabilir). MobileTabs zemini from-[#FFD32E] to-[#FFC507] gradyan olur; ikonlar #5A5A5A/#7A7A7A, merkez buton bg #5A5A5A + ikon #FFC507 + sarı çerçeve. Dark mode panel rotalarında ya kapatılır ya da 'web-only' diye belgelenir, çünkü mobilde karşılığı yok. İkon seti: lucide'de Ionicons'a görsel olarak en yakın eşler kullanılır; birebir isterse @expo/vector-icons'un web SVG'leri (react-icons/io5 + react-icons/md ile MaterialCommunity eşleri) değerlendirilebilir. Bu bir bağımlılık kararı, onay gerektirir.

Uygulama sırası: (1) PanelShell/PanelPage ve çift ofset temizliği: AccountPage ve 7 profilim sayfası, cüzdan, favoriler, Questions, hizmet-sec, randevu, asistan, firsatlar, kampanya. (2) MobileTabs için xl:hidden ve renk paritesi. (3) Token tekilleştirme ve gold düzeltmesi. (4) Profilim ve isletmem xl alt-menü sütunu (profileMenu.ts'den). Her adım 390, 820 ve 1366/1440 px Chrome ekran görüntüsü ile doğrulanır; mevcut work/*/verify.cjs betikleri 390/1366 için yeniden koşturulur ve 820 eklenir.

Atlananlar / sınırlar: Build, dev server ve ekran görüntüsü alınmadı (salt okunur görev). Çift ofset ve gold sınıfı bulguları kod okumasına dayanıyor, piksel olarak ölçülmedi. Mobilde merkezi bir theme dosyası yok: tokenlar ekran başına COLORS sabitlerinden ve kaynak sıklık sayımından (Z: sürücüsü üzerinde grep) çıkarıldı. global.css yalnızca tailwind direktifleri içeriyor, nativewind tailwind.config bulunamadı.
