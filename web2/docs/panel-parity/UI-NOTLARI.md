# Arayüz notları

Kullanıcı kararı (2026-12-24): arayüz geliştirmesi EN SON yapılır; önce backend entegrasyonu ve mobille aynı sistem işleri biter.
Kaynak: canlı sitede (`339f92c`, Worker `70436028`) yeni müşteri hesabıyla gezinti, Chrome, 390×844 ve 1366×900, açık tema.
Görüntüler: `output/playwright/ui-notlari/` (git dışı).
Görsel maddeler bir inceleme görüşüdür. Uygulamadan önce mobil ekranla karşılaştır: mobilde de aynıysa değişiklik kullanıcı kararıdır.

## A. İşlev hataları (arayüz turunu beklemez)

| # | Hata | Kanıt / kök neden | Durum |
|---|---|---|---|
| F1 | Yerel tarayıcı testleri canlı Redis'e yazıyor. 24 Aralık 17:21–18:21 arasında canlıda kategori listesi boş kaldı, web'den yıkama randevusunda hizmet seçilemedi. | Redis `categories` kaydı 17:21:09'da boş yazılmış; o sırada `auth-lifecycle.browser.cjs` koşuyordu. `.env.local` canlı Upstash'i gösteriyor. 26 `*.browser.cjs` dosyasında `UPSTASH_*` temizliği geçmiyor (bir kısmı başka testin içinden çağrılıyor olabilir). Kayıt süresi dolunca 18:21'de düzeldi. | **kapandı 2026-12-24 (af8f1a7):** scripts/_env.cjs Next başlatan tarayıcı testlerinde canlı anahtarları boşaltıyor (scripts/_env.test.cjs 6/6). |
| F2 | Boş liste geçerli veri gibi önbelleğe alınıyor, 1 saat kalıyor. | `api/categories/route.ts`, `cache-manager.ts`. Bayat kayıt 30. dakikadan sonra da yenilenmedi; arka plan yenilemesi Workers'ta yanıt bitince kesiliyor olabilir (doğrulanmadı). | **kapandı 2026-12-24 (af8f1a7):** boş liste Redis yazılmıyor, önbellekte yok sayılıyor, no-store (scripts/cache-rules.test.cjs). Bayat kaydın 30. dk yenilenmesi ölçülmedi. |
| F3 | Servis sayfasında seçilen tarih ve saat randevuda kayboluyor. Adreste duruyor, 4. adımda alanlar boş. | `randevu/page.tsx:1747`: model seçimi `resetBookingTimes()` çağırıyor. Yeni müşteri modeli hep seçtiği için her seferinde silinir. | **kapandı 2026-12-24 (af8f1a7):** randevu/page.tsx:789-1010 tarih+saat araç ve ilk hizmet seçiminde korunuyor (booking-steps.test.cjs). |
| F4 | Model yılı 2025'te bitiyor, 2026 araç seçilemiyor. | `randevu/page.tsx:52`, sabit `2025 - i`. | **kapandı 2026-12-24 (af8f1a7):** vehicleRules.modelYears, Ekim'den itibaren yıl+1 (1985'e kadar). |
| F5 | Ana sayfada "Filtre Bakım" reklam görseli kırık göründü (403). | Sonraki denemelerde aynı adres 200 döndü; aralıklı, neden bilinmiyor. | izlenecek |
| F6 | `service-flags` her sayfada 503 üretiyor, konsol hata doluyor. | Bilinen durum (D2). | bilinen |

## B. Arayüz notları

### Randevu (`/randevu`) — en çok iş burada
1. İlk ekranın yaklaşık 330 px'i başlık, açıklama ve adım çubuğuna gidiyor; her adımda yineleniyor. Kısa başlık ve ince ilerleme çubuğu yeter.
2. Adım başlığı odaklanınca kalın siyah çerçeve çıkıyor; hata gibi duruyor. Odak kalsın, çerçeve programlı odakta görünmesin.
3. Bekleyen adım numaraları beyaz üstünde neredeyse görünmüyor.
4. Kasa Tipi düğmeleri ile "Plaka" etiketi bitişik; "Plaka" etiketi diğerlerinden büyük.
5. Hizmetler açılır listeden tek tek ekleniyor ("1 hizmet seçildi — ekle..."). Fiyatlı, çoklu seçimli kartlar daha anlaşılır.
6. İşletme zaten seçiliyken 3. adım yine şehir, ilçe ve liste gösteriyor. "Parlak Oto Yıkama · Değiştir" özeti yeter.
7. Seçili kartta 240 ₺, alttaki özette tarih seçilene kadar 300 ₺ yazıyor. "İndirim tarih seçilince uygulanır" denmeli.
8. İndirim seçimi 3., 4. ve 5. adımda üç kez çıkıyor.
9. "Pazartesi, Salı, … Pazar günü 00:00 - 23:59" yerine yalnız "Her gün, tüm gün".
10. Saat, 26 seçenekli açılır liste; servis sayfasındaki saat ızgarası burada da kullanılmalı.
11. Onay ekranı çok uzun (yaklaşık 2770 px): özet, alternatif tarih, indirim, ödeme ve sözleşme ayrışmıyor. Alternatif tarih kapalı gelsin.
12. Onayda tarih "2026-12-25 11:00"; "25 Aralık Cuma, 11:00" olmalı.
13. Müdavim ilerleme çubuğu boşken gri kalın bir blok; boş olduğu anlaşılmıyor.
14. Tarih adımında ingiliz anahtarı simgesi var; takvim olmalı.
15. Açılır listelerde ok işareti yok, metin kutusu gibi duruyor.
16. "Motorsiklet" yazımı "Motosiklet" olmalı.

### Ana sayfa (`/oto-yikama`)
17. Reklam bandı Flaş İndirimler ve hizmetlerden önce geliyor; masaüstünde ilk bakışta üç reklam görülüyor.
18. "Bölgenizdeki işletmeler ekleniyor" kartı yeni müşteriye ilk ekranda boşluk hissi veriyor; hizmet listesinin altına inebilir.
19. Hediye balonu "Tümünü Gör" bağlantısının üstüne biniyor.
20. Masaüstünde Hizmetler gri tarayıcı kaydırma çubuğuyla kayıyor, adlar kesiliyor; 15 hizmet ızgaraya sığar.
21. Masaüstünde iki kartlı bölümlerin sağı boş.

### Fırsatlar, Randevular, Profil, Servis Ara
22. Fırsatlar "Aktif Kampanya Bulunmuyor" derken ana sayfada %20 indirimler var. En azından `/firsatlar/indirimler`e belirgin geçiş konmalı.
23. Randevular'da süzgeçlerin altında kalın gri kaydırma çubuğu var; gizlenmeli.
24. Randevular'ın boş hâli düz yazı. Araçlarım ve Cüzdan'daki gibi simge ve "Randevu Al" düğmesi olmalı.
25. "Yenile" ayrı satır kaplıyor; Cüzdan'daki gibi başlıkta simge olabilir.
26. Profil'de iki çan simgesi üst üste; ayrıca "Bildirimler" ve "Gelen Bildirimler" aynı simgeli iki satır.
27. Profil'de telefon "5350321755"; "0535 032 17 55" biçimi okunur.
28. Masaüstü Profil'de sol sütunda büyük boşluk kalıyor.
29. Servis Ara mobilde yedi alan ve altı süzgeçle açılıyor, sonuç yok. Yakındaki servisler hazır gelmeli, süzgeçler pencerede durmalı.
30. Servis Ara'da "Konumumu otomatik tespit et" ve "Konumumu kullan" aynı işi iki kez sunuyor.

### Genel
31. Alt çubuktaki asistan düğmesi içeriğin ortasını kapatıyor (menü satırı, fiyat, kart metni).
32. Panel sayfalarında uzun yasal alt bilgi içerikten çok yer kaplıyor; tek satıra inebilir (yasal zorunluluk kontrol edilmeli).
33. Sarı üstüne beyaz ve açık krem üstüne sarı metinlerde karşıtlık düşük görünüyor; ölçülmedi.
    - 2026-12-25, işletme paneli "Bugünün akışı" kart etiketi ölçüldü (`PanelFlow.tsx`, mürekkep `#353535`, degradenin açık/koyu ucu): SAATİ GELDİ 8,51/5,71; SIRADAKİ 9,59/7,73; ŞİMDİ 7,36/4,43 (sınırın altı). ŞİMDİ etiketi `text-sky-950` oldu: 8,32/5,01. Etiketin `dark:` sınıfı yok, iki temada aynı. Mobil beyaz yazar (ŞİMDİ 1,67/2,77); web bilerek ayrılır.

### İyi olanlar (korunsun)
Servis ayrıntısı, Cüzdan, Araçlarım boş hâli, saat ızgarası ve kayıt sonrası karşılama ekranı.


### B durumu (2026-12-26)

Kodla doğrulanabilenler dosya:satır ile; "doğrulanamadı" görsel/etkileşim maddesidir, tarayıcı ölçümü ister. B22 ve B27: kullanıcı kararı bekliyor (2026-12-26'da soruldu, henüz yanıt yok); öneri "mobil de aynı, değişmesin".

| # | Durum | Kanıt |
|---|---|---|
| 1 | doğrulanamadı (görsel) | Başlık/adım çubuğu yüksekliği tarayıcı ölçümü ister; kod taramasıyla kanıtlanmaz. |
| 2 | uygulandı | randevu/page.tsx:1459,1857,2306 başlıklar `outline-none` (programlı odakta çerçeve yok). |
| 3 | doğrulanamadı (görsel) | Bekleyen adım numarasının karşıtlığı ölçülmedi. |
| 4 | doğrulanamadı (görsel) | Kasa Tipi / Plaka etiketi bitişikliği ölçülmedi. |
| 5 | doğrulanamadı (etkileşim) | Hizmet ekleme listesi; tarayıcı gerekir. |
| 6 | doğrulanamadı (etkileşim) | 3. adım şehir/ilçe davranışı; tarayıcı gerekir. |
| 7 | uygulandı | randevu/page.tsx:1600 "İndirim tarih seçilince…" notu. |
| 8 | doğrulanamadı (etkileşim) | İndirim seçiminin 3/4/5. adımda yinelenmesi; tarayıcı gerekir. |
| 9 | uygulandı | BookingControls.tsx:50-52 "Her gün" / hafta içi / hafta sonu özeti. |
| 10 | uygulandı | randevu/page.tsx:2257 Saat ızgarası `grid grid-cols-3 sm:grid-cols-4` (açılır liste değil). |
| 11 | kısmen | Alternatif tarih kapalı `<details>` (randevu/page.tsx:2460); onay ekranı uzunluğu ölçülmedi. |
| 12 | uygulandı | Onayda tarih "25 Aralık Cuma, 11:00" biçiminde: lib/wash.ts:148-152 `appointmentLabel` (tr-TR gün + ay + hafta içi; mobil dayjs "D MMMM dddd", CarWashAppointment.tsx:5510). Kullanım: randevu/page.tsx:1482 adım özeti, :2421 onay ekranı, :2458 alternatif tarihler. Test: booking-ui-parity.test.cjs:36-41. — 2026-12-26 doğrulandı; önceki "şüphe" notu yalnız `longDate` adını arıyordu, işi yapan `appointmentLabel`. |
| 13 | doğrulanamadı (görsel) | Müdavim çubuğu boş hâli ölçülmedi. |
| 14 | uygulandı | randevu/page.tsx:2418 Tarih adımında `Calendar` ikonu; `Wrench` yalnız Hizmetler (:2387). |
| 15 | uygulandı | globals.css:695-704: `[data-panel] select.appearance-none:not(:has(~ svg))` okunu arka plan SVG olarak çizer (kendi ikonunu çizen servis-ara hariç). randevu/page.tsx:1757-2039 arası 8 select `appearance-none` ile. 2026-12-26: kalan tek istisna "Alternatif saat" (page.tsx:2465; yerel ok koyu zeminde kaybolur) da `appearance-none` yaptı; artık sayfadaki 9 selectin tamamı kuralda. Test: ui-notes-b.test.cjs B15 (2 test). Tarayıcıda görsel ölçüm yapılmadı. |
| 16 | yapılacak | "Motorsiklet" hâlâ var (randevu/page.tsx:306,1737,1740); "Motosiklet" 0; mobil kaynakta kelime geçmiyor (0). |
| 17 | mobil aynı (kısmen) | Mobil de StoriesSection kategorilerden önce (CarWashHome.tsx:2657 < :2816); SponsorBanner sırası mobilde doğrulanmadı (oto-yikama/page.tsx:200-203). |
| 18 | yapılacak | RegionAlert hâlâ Categories ten önce (oto-yikama/page.tsx:201 < :203; metin MobileExtras.tsx:114,144). |
| 19 | doğrulanamadı (görsel) | Hediye Yıkama penceresi HomeCards.tsx:550; binme görsel. |
| 20 | doğrulanamadı (görsel) | Masaüstü hizmet ızgarası/kaydırma ölçülmedi. |
| 21 | doğrulanamadı (görsel) | Masaüstü iki kartlı bölümler ölçülmedi. |
| 22 | karar verildi (2026-12-26): değişmez | Mobilde de yok (Campaigns.tsx:542 boş hâl bağlantısız); öneri değişmesin — kullanıcı henüz yanıtlamadı. |
| 23 | uygulandı | AppointmentList.tsx:1789 `[scrollbar-width:none]` (kaydırma çubuğu gizli). |
| 24 | kısmen | Boş hâl başlığı var (AppointmentList.tsx:1732); simge ve "Randevu Al" düğmesi kodla doğrulanmadı. |
| 25 | uygulandı (cüzdan) / kısmen | WalletView.tsx:224 başlıkta Yenile simgesi; CampaignList.tsx:53 konumu doğrulanmadı. |
| 26 | uygulandı (kısmen) | DİĞERde "Gelen Bildirimler" kendi simgesiyle (profileMenu.ts:59-62); iki çan (titleBell) doğrulanmadı. |
| 27 | karar verildi (2026-12-26): değişmez | Mobil de ham rakam (ProfileTab.tsx:657); öneri değişmesin — kullanıcı henüz yanıtlamadı. |
| 28 | doğrulanamadı (görsel) | Masaüstü Profil sol sütun ölçülmedi. |
| 29 | doğrulanamadı (etkileşim) | Servis Ara açılış süzgeçleri; tarayıcı gerekir. |
| 30 | doğrulanamadı (etkileşim) | İki konum düğmesi; tarayıcı gerekir. |
| 31 | istisna | Kullanıcı kararı 2026-12-26: alt çubuk kök rotalarda kalır (SCREEN-STATUS "Kullanıcı kararları ve alt çubuk"). |
| 32 | istisna | Kullanıcı kararı 2026-12-26: panel alt bilgisi kalır. |
| 33 | kısmen uygulandı / istisna | PanelFlow ŞİMDİ etiketi ölçülüp koyulaştırıldı (yukarıda 2026-12-25); kalan düşük karşıtlık "koyulaştırılan yazılar" istisnasında. |

## C. Bakılmayanlar
Koyu tema, işletme paneli, asistan sohbeti, dolu randevu/ödeme ekranları, masaüstü `/randevu`, gerçek telefon.
