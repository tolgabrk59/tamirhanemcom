# Expo Web fizibilitesi · tamirHANEm

**18.12.2026 | Karar: Mevcut mobil kopya yayınlanabilir değil.** Değiştirilmemiş kaynak ve yalnız Lottie bağımlılığı eklenen geçici kopya export üretmedi. İki derleme engeli gözlendi; beş ayrı işlev engeli kaynakta saptandı. Üretim için web2, hızlı bir ürün içi web pilotu için sınırlı Expo denemesi önerilir.

## Kaynak ve kapsam

DietPi250 `/mnt/dietpi_userdata/web/mobil` salt okunur alınarak `%TEMP%/th-rnweb.3R0ltU/source` altında incelendi. Expo SDK 53, Router 5; uygulama sürümü `app.json:5` (2.0.0), npm paket sürümü `package.json:4` (1.0.0). Metro + statik HTML: `app.json:62–65`. Z: kopyası SDK 54 / Router 6 olduğundan kullanılmadı. Arşivler, önceden olan dist, hesap dosyaları ve gizli yapılandırmalar kopyalanmadı. Mobil istemci `app/config/api.ts:6–7` içinde .net adresine işaret ediyor; görevde belirtilen .com ile eşdeğerlik doğrulanmadı.

## Tekrarlanabilir deneme

Node 24.15.0, npm 11.16.0; geçici kopya ve geçici npm önbelleği. İlk girişimden önce dist yoktu. npm kurulum betikleri çalıştırılmadı, Expo hesabına giriş yapılmadı. Aşağıdaki loglar `%TEMP%/th-rnweb.3R0ltU/` altında; süre ve çıkış kodları ilgili `*.result` dosyalarından alındı (ctx filtresinden geçti).

| Komut | Çıkış | Süre | Sonuç / log |
|---|---:|---:|---|
| `npm install --ignore-scripts --no-audit --no-fund` | 0 | 57 sn | 1.323 paket; Tailwind peer uyarısı, eski paket uyarıları; install.log |
| `npx --no-install expo export --platform web` | 1 | 61 sn | SSR paketi: Lottie’nin web girişinde @lottiefiles/dotlottie-react bulunamadı; export.log |
| `npm install --no-save --package-lock=false --ignore-scripts --no-audit --no-fund @lottiefiles/dotlottie-react@0.13.5` | 1 | 19 sn | npm yeniden çözümlemede Lottie 7.5.2 seçti; bu sürüm React ≥19.2 istiyor, kaynak React 19.0.0; retry-install.log |
| `npm install --no-save --ignore-scripts --no-audit --no-fund lottie-react-native@7.3.4 @lottiefiles/dotlottie-react@0.13.5` | 0 | 4 sn | Kurulu Lottie sürümü sabitlendi; iki paket eklendi; pinned-install.log |
| `npx --no-install expo export --platform web` | 1 | 13 sn | react-native-maps, tarayıcı paketine native codegenNativeCommands çekti; pinned-export.log |

**Çıktı:** 0 dosya / 0 bayt. Sunulacak export oluşmadığı için yerel sayfa yükleme ve 3–5 ekran görüntüsü aşamasına geçilmedi. Ürün kaynaklarına shim, taklit ekran veya kod değişikliği uygulanmadı.

## Blokerler ve kabul ölçütü

| Paket | Kanıt | Web değişikliği ve kabul ölçütü |
|---|---|---|
| Lottie | `node_modules/lottie-react-native/lib/commonjs/LottieView/index.web.js:9`; `app/(auth)/Onboarding.tsx:47` | Web eş bağımlılığını sabitle veya tarayıcı oynatıcı kullan; temiz kurulum ve export geçsin, animasyon oynasın. |
| Harita | `node_modules/react-native-maps/lib/MapMarkerNativeComponent.js:7`; `app/(screens)/nearbyservices.tsx:27`, `components/home/EVChargingSection.tsx:19` | Harita adaptörünü iki ekrana bağla. `components/MapView.web.js:102–105` tek başına işaretçi çizmez. Servis/şarj listesi, işaretçi ve konum reddi sınansın. |
| Google | `hooks/useGoogleAuth.ts:10,62`; `node_modules/@react-native-google-signin/google-signin/src/signIn/GoogleSignin.web.ts:11,18–26` | Tarayıcı OAuth ve geri dönüş; kayıt/giriş ve hata yolları test ortamında geçsin. |
| Facebook | `hooks/useFacebookAuth.ts:64`; `node_modules/react-native-fbsdk-next/src/FBLoginManager.ts:25,82` | Tarayıcı OAuth veya açıkça kapsam dışı; geri dönüş ve hesap eşleşmesi doğrulansın. |
| Kart ödeme | `app/(screens)/PaymentScreen.tsx:14,266–291`; `node_modules/react-native-webview/src/WebView.tsx:14–21` | Sağlayıcının belgeli tarayıcı ödeme yönlendirmesi; test ortamında 3DS, iptal ve dönüş durumları doğrulansın. |
| Tarih seçimi | `app/(auth)/AddVehiclePostRegister.tsx:21`; `node_modules/@react-native-community/datetimepicker/src/datetimepicker.js:11–15` | HTML tarih alanı veya web denetimi; klavye erişimi, tarih seçimi ve saat dilimi sınansın. |
| Push bildirim | `components/PushNotificationHandler.tsx:431–448`; `node_modules/expo-notifications/build/getDevicePushTokenAsync.web.js:13–29` | Service worker ve VAPID veya yalnız uygulama içi bildirim; izin ret, yeni kayıt ve alım sınansın. |

Sayım **7**: 2 deneyde görülmüş derleme engeli + 5 mevcut uygulama akışının kaynakta görülen web eşdeğerlik engeli. Listede native veya koşullu görünen her paket yayın engeli sayılmadı. Özellikle Android sistem çubuğu çağrısı `app/_layout.tsx:170–183` ile platforma bağlıdır.

## Bağımlılık envanteri

90 uygulama ve 18 geliştirme bağımlılığı. “Web” tarayıcıya uygun paket, “RN Web / doğrulanacak” eşleme veya tarayıcı uyarlaması beklenen paket, “native / koşullu” hedef web akışı için kullanımı ayrıca doğrulanacak paket demektir. Sınıflar tarayıcıda test geçti anlamına gelmez. Dosya:satırlar bu geçici mobil kopyaya göredir.

| Paket | Sınıf | İşlev | Kaynak |
|---|---|---|---|
| `@babel/plugin-transform-class-properties` | Derleme / tarayıcı dışı | Araç, yapılandırma veya sunucu yardımcı paketi | `package.json:19` |
| `@babel/plugin-transform-private-methods` | Derleme / tarayıcı dışı | Araç, yapılandırma veya sunucu yardımcı paketi | `package.json:20` |
| `@babel/plugin-transform-private-property-in-object` | Derleme / tarayıcı dışı | Araç, yapılandırma veya sunucu yardımcı paketi | `package.json:21` |
| `@expo/metro-runtime` | Derleme / tarayıcı dışı | Araç, yapılandırma veya sunucu yardımcı paketi | `package.json:22` |
| `@expo/vector-icons` | RN Web / doğrulanacak | Yazı tipi ve simge | `package.json:23`, `app/(auth)/AddVehiclePostRegister.tsx:15` |
| `@googlemaps/react-wrapper` | Web | Tarayıcı haritası; mevcut web bileşeni tüm ekranları kapsamıyor | `package.json:24`, `components/MapView.web.js:2` |
| `@gorhom/bottom-sheet` | RN Web / doğrulanacak | Diyalog/panel | `package.json:25`, `app/(tabs)/CarWashMyAppointments.tsx:51` |
| `@lottiefiles/react-lottie-player` | Web | Animasyon | `package.json:26` |
| `@react-native-async-storage/async-storage` | RN Web / doğrulanacak | Yerel oturum; tarayıcı depolama davranışı sınanmadı | `package.json:27`, `app/(auth)/AddVehiclePostRegister.tsx:20` |
| `@react-native-community/checkbox` | Native / koşullu | Doğrudan import bulunmadı; eşdeğerlik kanıtlanmadı | `package.json:28` |
| `@react-native-community/datetimepicker` | Bloker | Araç ekleme ve onboarding; web dalı boş | `package.json:29`, `app/(auth)/AddVehiclePostRegister.tsx:21` |
| `@react-native-google-signin/google-signin` | Bloker | Google girişi; kurulu web dalı işlevsiz | `package.json:30`, `hooks/useGoogleAuth.ts:2` |
| `@react-native-masked-view/masked-view` | RN Web / doğrulanacak | Maskeleme; web dalı görsel eşdeğer değil | `package.json:31`, `app/(auth)/ServiceTypeSelection.tsx:24` |
| `@react-native-picker/picker` | RN Web / doğrulanacak | Seçim denetimi | `package.json:32`, `components/homePage/SearchSection.tsx:10` |
| `@react-navigation/bottom-tabs` | RN Web / doğrulanacak | Gezinme ve sekmeler | `package.json:33` |
| `@react-navigation/native` | RN Web / doğrulanacak | Gezinme ve sekmeler | `package.json:34`, `app/(tabs)/Home.tsx:52` |
| `@react-navigation/stack` | RN Web / doğrulanacak | Gezinme ve sekmeler | `package.json:35` |
| `@shopify/flash-list` | RN Web / doğrulanacak | Liste | `package.json:36`, `app/(tabs)/CarWashHome.tsx:93` |
| `@strapi/provider-email-nodemailer` | Derleme / tarayıcı dışı | Araç, yapılandırma veya sunucu yardımcı paketi | `package.json:37` |
| `@types/react-native` | Derleme / tarayıcı dışı | Tip tanımı | `package.json:38` |
| `axios` | Web | Uygulama yardımcı paketi; örnek kullanım yanda | `package.json:39`, `app/(auth)/CompleteGoogleProfile.tsx:25` |
| `clean-css` | Derleme / tarayıcı dışı | Araç, yapılandırma veya sunucu yardımcı paketi | `package.json:40` |
| `expo` | Derleme / tarayıcı dışı | Araç, yapılandırma veya sunucu yardımcı paketi | `package.json:41` |
| `expo-audio` | RN Web / doğrulanacak | Ses; izin ve oynatma sınanmadı | `package.json:42`, `utils/media/LegacyAudio.ts:7` |
| `expo-auth-session` | RN Web / doğrulanacak | Tarayıcı OAuth, kayıtlı geri dönüş adresi gerekir | `package.json:43` |
| `expo-av` | RN Web / doğrulanacak | Randevu sesi; otomatik oynatma sınanmadı | `package.json:44`, `app/(screens)/CreateAppointment.tsx:54` |
| `expo-blur` | RN Web / doğrulanacak | Uygulama yardımcı paketi; örnek kullanım yanda | `package.json:45`, `app/(auth)/ServiceTypeSelection.tsx:50` |
| `expo-checkbox` | RN Web / doğrulanacak | Uygulama yardımcı paketi; örnek kullanım yanda | `package.json:46`, `app/(screens)/CreateCampaign.tsx:24` |
| `expo-constants` | RN Web / doğrulanacak | Uygulama yardımcı paketi; örnek kullanım yanda | `package.json:47`, `components/PushNotificationHandler.tsx:5` |
| `expo-crypto` | RN Web / doğrulanacak | Doğrudan import bulunmadı; eşdeğerlik kanıtlanmadı | `package.json:48` |
| `expo-dev-client` | Native / koşullu | Doğrudan import bulunmadı; eşdeğerlik kanıtlanmadı | `package.json:49` |
| `expo-device` | RN Web / doğrulanacak | Uygulama yardımcı paketi; örnek kullanım yanda | `package.json:50`, `components/ExpoPushTestComponent.tsx:4` |
| `expo-font` | RN Web / doğrulanacak | Yazı tipi ve simge | `package.json:51`, `app/_layout.tsx:12` |
| `expo-haptics` | Native / koşullu | Uygulama yardımcı paketi; örnek kullanım yanda | `package.json:52`, `components/PushNotificationHandler.tsx:90` |
| `expo-image` | RN Web / doğrulanacak | Görsel işleme | `package.json:53`, `app/(tabs)/_layout.tsx:13` |
| `expo-image-picker` | RN Web / doğrulanacak | Kamera/galeri; kullanıcı hareketi ve tarayıcı yeteneği gerekir | `package.json:54`, `app/(auth)/Onboarding.tsx:49` |
| `expo-linear-gradient` | RN Web / doğrulanacak | Uygulama yardımcı paketi; örnek kullanım yanda | `package.json:55`, `app/(auth)/AddVehiclePostRegister.tsx:18` |
| `expo-linking` | RN Web / doğrulanacak | Uygulama yardımcı paketi; örnek kullanım yanda | `package.json:56`, `app/(auth)/Onboarding.tsx:26` |
| `expo-location` | RN Web / doğrulanacak | Tarayıcı konumu; güvenli bağlam ve izin gerekir | `package.json:57`, `app/(auth)/Onboarding.tsx:25` |
| `expo-navigation-bar` | Native / koşullu | Gezinme ve sekmeler | `package.json:58`, `app/_layout.tsx:15` |
| `expo-notifications` | Bloker | Ana sayfa ve kök bildirim akışı; native push web ayarlarını karşılamıyor | `package.json:59`, `app/(tabs)/Home.tsx:51` |
| `expo-router` | RN Web / doğrulanacak | Navigasyon ve statik rota üretimi | `package.json:60`, `app/(auth)/AddVehiclePostRegister.tsx:16` |
| `expo-splash-screen` | Native / koşullu | Uygulama yardımcı paketi; örnek kullanım yanda | `package.json:61`, `app/index.tsx:5` |
| `expo-status-bar` | RN Web / doğrulanacak | Ekran çerçevesi | `package.json:62` |
| `expo-symbols` | Native / koşullu | Doğrudan import bulunmadı; eşdeğerlik kanıtlanmadı | `package.json:63` |
| `expo-system-ui` | Native / koşullu | Ekran çerçevesi | `package.json:64` |
| `expo-video` | RN Web / doğrulanacak | Video; tarayıcı medya davranışı sınanmadı | `package.json:65`, `utils/media/LegacyVideo.tsx:9` |
| `expo-web-browser` | RN Web / doğrulanacak | Tarayıcı penceresi ve dönüş akışı | `package.json:66` |
| `fs-extra` | Derleme / tarayıcı dışı | Araç, yapılandırma veya sunucu yardımcı paketi | `package.json:67` |
| `haversine-distance` | Web | Doğrudan import bulunmadı; eşdeğerlik kanıtlanmadı | `package.json:68` |
| `html-minifier-terser` | Derleme / tarayıcı dışı | Araç, yapılandırma veya sunucu yardımcı paketi | `package.json:69` |
| `javascript-obfuscator` | Derleme / tarayıcı dışı | Araç, yapılandırma veya sunucu yardımcı paketi | `package.json:70` |
| `lodash` | Web | Doğrudan import bulunmadı; eşdeğerlik kanıtlanmadı | `package.json:71` |
| `lottie-react-native` | Bloker | Onboarding animasyonu; eksik web eşi ilk export’u durdurdu | `package.json:72`, `app/(auth)/Onboarding.tsx:47` |
| `lottie-web` | Web | Animasyon | `package.json:73` |
| `metro-config` | Derleme / tarayıcı dışı | Araç, yapılandırma veya sunucu yardımcı paketi | `package.json:74` |
| `moment` | Web | Uygulama yardımcı paketi; örnek kullanım yanda | `package.json:75`, `app/(screens)/CarWashAppointment.tsx:20` |
| `nativewind` | Derleme / tarayıcı dışı | Araç, yapılandırma veya sunucu yardımcı paketi | `package.json:76` |
| `react` | Web | Uygulama yardımcı paketi; örnek kullanım yanda | `package.json:77`, `app/(auth)/AddVehiclePostRegister.tsx:1` |
| `react-dom` | Web | Doğrudan import bulunmadı; eşdeğerlik kanıtlanmadı | `package.json:78` |
| `react-native` | RN Web / doğrulanacak | Ekran bileşenleri; yalnız RN Web’in eşlediği API’ler | `package.json:79`, `app/(auth)/AddVehiclePostRegister.tsx:14` |
| `react-native-calendars` | RN Web / doğrulanacak | Tarih ve takvim | `package.json:80`, `app/(auth)/Onboarding.tsx:44` |
| `react-native-collapsible-tab-view` | Native / koşullu | Gezinme ve sekmeler | `package.json:81` |
| `react-native-confetti-cannon` | RN Web / doğrulanacak | Animasyon | `package.json:82`, `app/(screens)/service-detail.tsx:43` |
| `react-native-date-picker` | Native / koşullu | Seçim denetimi | `package.json:83` |
| `react-native-dropdown-picker` | RN Web / doğrulanacak | Seçim denetimi | `package.json:84`, `app/(screens)/Cart.tsx:25` |
| `react-native-fbsdk-next` | Bloker | Facebook girişi; native LoginManager | `package.json:85`, `hooks/useFacebookAuth.ts:6` |
| `react-native-gesture-handler` | RN Web / doğrulanacak | Dokunma/hareket | `package.json:86`, `app/(auth)/Pattern.tsx:29` |
| `react-native-maps` | Bloker | Yakın servisler ve EV şarj haritası; ikinci export’u durdurdu | `package.json:87`, `app/(screens)/nearbyservices.tsx:27` |
| `react-native-modal` | RN Web / doğrulanacak | Diyalog/panel | `package.json:88` |
| `react-native-modern-datepicker` | RN Web / doğrulanacak | Seçim denetimi | `package.json:89` |
| `react-native-pager-view` | Native / koşullu | Gezinme ve sekmeler | `package.json:90` |
| `react-native-ratings` | RN Web / doğrulanacak | Doğrudan import bulunmadı; eşdeğerlik kanıtlanmadı | `package.json:91` |
| `react-native-reanimated` | RN Web / doğrulanacak | Animasyon | `package.json:92`, `app/(auth)/AddVehiclePostRegister.tsx:19` |
| `react-native-reanimated-carousel` | RN Web / doğrulanacak | Kaydırmalı kartlar | `package.json:93`, `components/home/HomeComponents.tsx:45` |
| `react-native-safe-area-context` | RN Web / doğrulanacak | Ekran çerçevesi | `package.json:94`, `app/(auth)/AddVehiclePostRegister.tsx:17` |
| `react-native-screens` | RN Web / doğrulanacak | Navigasyon ekran desteği | `package.json:95` |
| `react-native-select-dropdown` | RN Web / doğrulanacak | Uygulama yardımcı paketi; örnek kullanım yanda | `package.json:96`, `components/DropDown.tsx:1` |
| `react-native-snap-carousel` | RN Web / doğrulanacak | Kaydırmalı kartlar | `package.json:97` |
| `react-native-svg` | RN Web / doğrulanacak | Vektör grafik | `package.json:98`, `app/(auth)/Onboarding.tsx:46` |
| `react-native-swiper` | RN Web / doğrulanacak | Kaydırmalı kartlar | `package.json:99` |
| `react-native-tab-view` | RN Web / doğrulanacak | Gezinme ve sekmeler | `package.json:100` |
| `react-native-ui-datepicker` | RN Web / doğrulanacak | Seçim denetimi | `package.json:101` |
| `react-native-uuid` | RN Web / doğrulanacak | Doğrudan import bulunmadı; eşdeğerlik kanıtlanmadı | `package.json:102` |
| `react-native-view-shot` | RN Web / doğrulanacak | Doğrudan import bulunmadı; eşdeğerlik kanıtlanmadı | `package.json:103` |
| `react-native-web` | Web | Doğrudan import bulunmadı; eşdeğerlik kanıtlanmadı | `package.json:104` |
| `react-native-webview` | Bloker | Kart ödeme ve 3-D Secure; web dalı işlevsiz | `package.json:105`, `app/(screens)/PaymentScreen.tsx:14` |
| `socket.io-client` | Web | Canlı sohbet/randevu; bağlanma ve yeniden bağlanma sınanmadı | `package.json:106`, `app/(screens)/ChatBox.tsx:1` |
| `tailwindcss` | Derleme / tarayıcı dışı | Araç, yapılandırma veya sunucu yardımcı paketi | `package.json:107` |
| `zustand` | Web | Uygulama yardımcı paketi; örnek kullanım yanda | `package.json:108`, `store/appointmentBadgeStore.ts:1` |
| `@babel/core` | Derleme / test | Derleme aracı | `package.json:111` |
| `@expo/metro-config` | Derleme / test | Derleme aracı | `package.json:112` |
| `@react-native-community/cli` | Derleme / test | Derleme aracı | `package.json:113` |
| `@types/jest` | Derleme / test | Tip denetimi | `package.json:114` |
| `@types/react` | Derleme / test | Tip denetimi | `package.json:115` |
| `@types/react-native-check-box` | Derleme / test | Tip denetimi | `package.json:116` |
| `@types/react-native-snap-carousel` | Derleme / test | Tip denetimi | `package.json:117` |
| `@types/react-test-renderer` | Derleme / test | Tip denetimi | `package.json:118` |
| `babel-plugin-module-resolver` | Derleme / test | Derleme aracı | `package.json:119` |
| `babel-plugin-transform-remove-console` | Derleme / test | Derleme aracı | `package.json:120` |
| `babel-preset-expo` | Derleme / test | Derleme aracı | `package.json:121` |
| `jest` | Derleme / test | Test | `package.json:15` |
| `jest-expo` | Derleme / test | Test | `package.json:123` |
| `metro-react-native-babel-preset` | Derleme / test | Derleme aracı | `package.json:124` |
| `metro-react-native-babel-transformer` | Derleme / test | Derleme aracı | `package.json:125` |
| `react-test-renderer` | Derleme / test | Test | `package.json:126` |
| `sharp` | Derleme / test | Node görsel işleme | `package.json:127` |
| `typescript` | Derleme / test | Tip denetimi | `package.json:128` |

## Expo Web ve web2

| Ölçüt | Expo Web | web2 / Next.js 14 |
|---|---|---|
| İlk 20 işlev | Planlama tahmini **36–69 kişi-gün**: export ve platform ayrımı 5–9, temel işlev/oturum/sosyal giriş 10–18, harita/ödeme/bildirim 13–25, tarayıcı-test ve site bağlantısı 8–17. Mevcut ekranların yeniden kullanımı varsayılır. | Platform Ops tahmini **45–84 kişi-gün**; kaynak: [öncelik taslağı](WEB-UYARLAMA-ONCELIK-TASLAGI.md#neden-bu-sıra-ve-ne-kadar-iş), satır 73. |
| Alternatif parçalar | Lottie web eşi, tarayıcı harita/OAuth/ödeme, HTML tarih ve web push. Yedi bilinen engel; sayı artabilir. | Mevcut web oturumu, bileşen ve rotalar; 20 işlevin web uygulaması ve kabul testleri gerekir. |
| SEO ve mevcut site | Export geçerse statik HTML mümkün; dinamik rota, metadata, canonical, indekslenebilir içerik ve mevcut siteyle oturum geçişi doğrulanmadı. | Mevcut alan adı ve rota düzenine daha doğal uyum. SEO yine her açık sayfa için doğrulanmalı. |
| Kullanım önerisi | **5–9 kişi-günlük teknik pilot**: yalnız giriş/servis keşfi, yazma işlemi yok. Temiz export ve tarayıcı yükleme geçmeden daha büyük yatırım kararı alınmasın. | Ana sitede SEO, mevcut gezinme ve tek oturum öncelikliyse bu yol seçilsin. |

Tahminler teklif veya takvim taahhüdü değildir. Canlı API/CORS, .net/.com alan adı kararı, sosyal sağlayıcı ayarları, test ödemesi, Web Push, Socket.io teslimatı/yeniden bağlanma, konum, kamera, galeri, saklama, erişilebilirlik ve tarayıcılar arası çalışma doğrulanmadı. Canlı ortama istek, yayın veya kod değişikliği yapılmadı.
